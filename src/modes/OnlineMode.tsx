import { useState, type FormEvent } from 'react';
import { z } from 'zod';
import { playerNameSchema, type MatchView } from '../../shared/protocol';
import { MovePad } from '../components/MovePad';
import { RoundResult } from '../components/RoundResult';
import { useMoveHotkeys } from '../hooks/useMoveHotkeys';
import { useOnlineMatch } from '../hooks/useOnlineMatch';
import { useSessionState } from '../hooks/useSessionState';
import { flagOf } from '../lib/browser';

export function OnlineMode() {
  const { state, join, playAgain, move, leave } = useOnlineMatch();
  const view = state.connection === 'online' ? state.match.view : null;
  const canMove = view?.status === 'playing' && view.myMove === null;
  useMoveHotkeys((picked) => void move(picked), canMove);

  if (state.connection !== 'online' || !view) {
    return <JoinForm onJoin={join} joining={state.connection === 'joining'} error={state.connection === 'offline' ? state.error : null} />;
  }

  return (
    <div className="mode">
      <p className="mode-intro">{headline(view)}</p>

      <MovePad
        onPick={(picked) => void move(picked)}
        picked={view.status === 'playing' || view.status === 'finished' ? view.myMove : null}
        disabled={!canMove}
      />

      <RoundResult
        duel={view.status === 'finished' ? { mine: view.myMove, theirs: view.opponentMove, outcome: view.outcome } : null}
        hint={hint(view)}
      />

      {state.error && (
        <p className="error" role="alert">
          {state.error}
        </p>
      )}

      <div className="actions">
        {(view.status === 'finished' || view.status === 'abandoned') && (
          <button type="button" className="primary" onClick={() => void playAgain()}>
            {view.status === 'finished' ? 'Play again' : 'Find a new opponent'}
          </button>
        )}
        <button type="button" className="link-button" onClick={() => void leave()}>
          Leave
        </button>
      </div>
    </div>
  );
}

function JoinForm({ onJoin, joining, error }: { onJoin: (name: string) => Promise<void>; joining: boolean; error: string | null }) {
  const [name, setName] = useSessionState('rps.name', '', z.string().max(20));
  const [invalid, setInvalid] = useState<string | null>(null);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = playerNameSchema.safeParse(name);
    if (!parsed.success) {
      setInvalid(parsed.error.issues[0]?.message ?? 'Check your name.');
      return;
    }
    setInvalid(null);
    void onJoin(parsed.data);
  };

  const message = invalid ?? error;

  return (
    <form className="mode join" onSubmit={submit} noValidate>
      <p className="mode-intro">Play a live round against another person. Moves stay hidden until both of you have picked.</p>
      <label htmlFor="player-name">Your name</label>
      <div className="join-row">
        <input
          id="player-name"
          name="name"
          autoComplete="nickname"
          maxLength={20}
          value={name}
          onChange={(event) => setName(event.target.value)}
          aria-invalid={invalid !== null}
          aria-describedby={message ? 'join-message' : 'join-note'}
        />
        <button type="submit" className="primary" disabled={joining}>
          {joining ? 'Joining' : 'Find opponent'}
        </button>
      </div>
      {message ? (
        <p id="join-message" className="error" role="alert">
          {message}
        </p>
      ) : (
        <p id="join-note" className="note">
          Others see your name and a flag guessed from your browser language. Nothing else is sent.
        </p>
      )}
    </form>
  );
}

function opponentLabel(view: MatchView): string {
  if (view.status === 'waiting') return '';
  return `${flagOf(view.opponent.country)} ${view.opponent.name}`.trim();
}

function headline(view: MatchView): string {
  switch (view.status) {
    case 'waiting':
      return 'Looking for an opponent. Open a second window to play yourself.';
    case 'playing':
    case 'finished':
      return `You against ${opponentLabel(view)}`;
    case 'abandoned':
      return `${opponentLabel(view)} left the match.`;
  }
}

function hint(view: MatchView): string {
  switch (view.status) {
    case 'waiting':
      return 'Waiting for someone to join.';
    case 'playing':
      if (view.myMove) return `Locked in. Waiting for ${view.opponent.name}.`;
      return view.opponentHasMoved ? `${view.opponent.name} has picked. Your move!` : 'Pick your move.';
    case 'finished':
      return '';
    case 'abandoned':
      return 'This round does not count.';
  }
}
