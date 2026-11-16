import { randomBytes, randomUUID } from 'node:crypto';
import type { JoinRequest, MatchState, MatchView } from '../shared/protocol';
import { decide, type Move, type Outcome } from '../shared/rules';
import { AppError } from './errors';

/**
 * Matchmaking and match state, kept in memory and free of HTTP concerns.
 *
 * The server is the only authority: it hides the opponent's move until both
 * players have committed, decides the round, and a move cannot be changed
 * once it is in. Identity is a random session token, never the display name,
 * so nobody can act on behalf of another player by typing their name.
 */

export interface Player {
  readonly id: string;
  readonly token: string;
  name: string;
  country: string | undefined;
  lastSeen: number;
  matchId: string | null;
}

interface Seat {
  readonly id: string;
  readonly name: string;
  readonly country: string | undefined;
}

type MatchStatus = 'waiting' | 'playing' | 'finished' | 'abandoned';

interface Match {
  readonly id: string;
  readonly host: Seat;
  guest: Seat | null;
  status: MatchStatus;
  readonly moves: Map<string, Move>;
}

export interface MatchResult {
  readonly players: readonly { name: string; country: string | undefined; outcome: Outcome }[];
}

export interface MatchServiceOptions {
  now?: () => number;
  idleTimeoutMs?: number;
}

type ChangeListener = (playerIds: readonly string[]) => void;
type ResultListener = (result: MatchResult) => void;

export class MatchService {
  readonly #players = new Map<string, Player>();
  readonly #idsByToken = new Map<string, string>();
  readonly #matches = new Map<string, Match>();
  readonly #changeListeners = new Set<ChangeListener>();
  readonly #resultListeners = new Set<ResultListener>();
  readonly #now: () => number;
  readonly #idleTimeoutMs: number;
  #revision = 0;

  constructor(options: MatchServiceOptions = {}) {
    this.#now = options.now ?? Date.now;
    this.#idleTimeoutMs = options.idleTimeoutMs ?? 15 * 60_000;
  }

  /** Called with the ids of every player whose view changed. */
  onChange(listener: ChangeListener): () => void {
    this.#changeListeners.add(listener);
    return () => this.#changeListeners.delete(listener);
  }

  /** Called once per finished match. */
  onResult(listener: ResultListener): () => void {
    this.#resultListeners.add(listener);
    return () => this.#resultListeners.delete(listener);
  }

  /**
   * Puts the player into a match. A live session is reused, so "play again"
   * after a finished round is just another join.
   */
  join(token: string | undefined, request: JoinRequest): Player {
    const existing = token === undefined ? undefined : this.#findByToken(token);
    this.#assertNameFree(request.name, existing?.id);

    const player = existing ?? this.#createPlayer();
    player.name = request.name;
    player.country = request.country;
    player.lastSeen = this.#now();

    const current = this.#matchOf(player);
    if (current?.status === 'waiting' || current?.status === 'playing') return player;
    const changed = this.#release(player);

    const open = this.#findOpenMatch(player.id);
    if (open) {
      open.guest = seatOf(player);
      open.status = 'playing';
      player.matchId = open.id;
      changed.push(open.host.id, player.id);
    } else {
      const match: Match = {
        id: randomUUID(),
        host: seatOf(player),
        guest: null,
        status: 'waiting',
        moves: new Map(),
      };
      this.#matches.set(match.id, match);
      player.matchId = match.id;
      changed.push(player.id);
    }

    this.#emit(changed);
    return player;
  }

  /** Commits a move. The opponent only learns that a move was made, not which. */
  move(playerId: string, move: Move): void {
    const player = this.#requirePlayer(playerId);
    const match = this.#matchOf(player);
    if (match?.status !== 'playing' || match.guest === null) {
      throw new AppError('not_in_match', 'There is no round to play right now.');
    }
    if (match.moves.has(player.id)) {
      throw new AppError('already_moved', 'Your move is already in.');
    }

    match.moves.set(player.id, move);
    if (match.moves.size === 2) this.#finish(match, match.guest);
    this.#emit([match.host.id, match.guest.id]);
  }

  /** Ends the session. An opponent mid-round sees the match as abandoned. */
  leave(token: string | undefined): void {
    const player = token === undefined ? undefined : this.#findByToken(token);
    if (!player) return;
    this.#remove(player);
  }

  /** Removes players that have not been seen within the idle timeout. */
  sweep(): void {
    const cutoff = this.#now() - this.#idleTimeoutMs;
    for (const player of [...this.#players.values()]) {
      if (player.lastSeen < cutoff) this.#remove(player);
    }
  }

  /** Resolves a session token, or throws `no_session`. */
  requireSession(token: string | undefined): Player {
    const player = token === undefined ? undefined : this.#findByToken(token);
    if (!player) throw new AppError('no_session', 'Join a match first.');
    player.lastSeen = this.#now();
    return player;
  }

  /** Keeps a session alive. Returns false once the player is gone. */
  touch(playerId: string): boolean {
    const player = this.#players.get(playerId);
    if (player) player.lastSeen = this.#now();
    return player !== undefined;
  }

  /** What `playerId` is allowed to see, or null when they are not in a match. */
  stateFor(playerId: string): MatchState | null {
    const view = this.#viewFor(playerId);
    return view && { revision: this.#revision, view };
  }

  #viewFor(playerId: string): MatchView | null {
    const player = this.#players.get(playerId);
    const match = player && this.#matchOf(player);
    if (!match) return null;

    const guest = match.guest;
    if (match.status === 'waiting' || guest === null) return { status: 'waiting' };

    const me = match.host.id === playerId ? match.host : guest;
    const them = me === match.host ? guest : match.host;
    const opponent = them.country ? { name: them.name, country: them.country } : { name: them.name };

    switch (match.status) {
      case 'playing':
        return {
          status: 'playing',
          opponent,
          myMove: match.moves.get(me.id) ?? null,
          opponentHasMoved: match.moves.has(them.id),
        };
      case 'finished': {
        const myMove = match.moves.get(me.id);
        const opponentMove = match.moves.get(them.id);
        if (!myMove || !opponentMove) throw new Error(`Match ${match.id} finished without both moves`);
        return { status: 'finished', opponent, myMove, opponentMove, outcome: decide(myMove, opponentMove) };
      }
      case 'abandoned':
        return { status: 'abandoned', opponent };
    }
  }

  #finish(match: Match, guest: Seat): void {
    const hostMove = match.moves.get(match.host.id);
    const guestMove = match.moves.get(guest.id);
    if (!hostMove || !guestMove) return;

    match.status = 'finished';
    const result: MatchResult = {
      players: [
        { name: match.host.name, country: match.host.country, outcome: decide(hostMove, guestMove) },
        { name: guest.name, country: guest.country, outcome: decide(guestMove, hostMove) },
      ],
    };
    for (const listener of this.#resultListeners) listener(result);
  }

  #remove(player: Player): void {
    const changed = this.#release(player);
    this.#players.delete(player.id);
    this.#idsByToken.delete(player.token);
    this.#emit(changed);
  }

  /**
   * Takes the player out of their current match and returns who else needs to
   * hear about it. A match is deleted once no player points at it any more.
   */
  #release(player: Player): string[] {
    const match = this.#matchOf(player);
    player.matchId = null;
    if (!match) return [];

    const other = match.host.id === player.id ? match.guest : match.host;
    const changed: string[] = [];
    if (match.status === 'playing' && other) {
      match.status = 'abandoned';
      changed.push(other.id);
    }
    if (!other || this.#players.get(other.id)?.matchId !== match.id) {
      this.#matches.delete(match.id);
    }
    return changed;
  }

  #createPlayer(): Player {
    const player: Player = {
      id: randomUUID(),
      token: randomBytes(32).toString('base64url'),
      name: '',
      country: undefined,
      lastSeen: this.#now(),
      matchId: null,
    };
    this.#players.set(player.id, player);
    this.#idsByToken.set(player.token, player.id);
    return player;
  }

  #assertNameFree(name: string, ownId: string | undefined): void {
    const wanted = name.toLocaleLowerCase();
    for (const player of this.#players.values()) {
      if (player.id !== ownId && player.name.toLocaleLowerCase() === wanted) {
        throw new AppError('name_taken', `"${name}" is playing right now. Pick another name.`);
      }
    }
  }

  #findOpenMatch(playerId: string): Match | undefined {
    for (const match of this.#matches.values()) {
      if (match.status === 'waiting' && match.host.id !== playerId) return match;
    }
    return undefined;
  }

  #findByToken(token: string): Player | undefined {
    const id = this.#idsByToken.get(token);
    return id === undefined ? undefined : this.#players.get(id);
  }

  #requirePlayer(playerId: string): Player {
    const player = this.#players.get(playerId);
    if (!player) throw new AppError('no_session', 'Join a match first.');
    return player;
  }

  #matchOf(player: Player): Match | undefined {
    return player.matchId === null ? undefined : this.#matches.get(player.matchId);
  }

  #emit(playerIds: readonly string[]): void {
    this.#revision += 1;
    if (playerIds.length === 0) return;
    for (const listener of this.#changeListeners) listener(playerIds);
  }
}

function seatOf(player: Player): Seat {
  return { id: player.id, name: player.name, country: player.country };
}
