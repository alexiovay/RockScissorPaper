import { describe, expect, it } from 'vitest';
import { AppError } from './errors';
import { MatchService, type MatchResult } from './matchmaking';

function setup() {
  let time = 0;
  const service = new MatchService({ now: () => time, idleTimeoutMs: 1_000 });
  const results: MatchResult[] = [];
  service.onResult((result) => results.push(result));
  return {
    service,
    results,
    advance: (ms: number) => {
      time += ms;
    },
  };
}

function pair(service: MatchService) {
  const ann = service.join(undefined, { name: 'Ann', country: 'DE' });
  const ben = service.join(undefined, { name: 'Ben' });
  return { ann, ben };
}

const view = (service: MatchService, playerId: string) => service.stateFor(playerId)?.view;

describe('MatchService', () => {
  it('puts the first player in a queue and pairs the second one with them', () => {
    const { service } = setup();
    const ann = service.join(undefined, { name: 'Ann' });
    expect(view(service, ann.id)).toEqual({ status: 'waiting' });

    const ben = service.join(undefined, { name: 'Ben', country: 'TH' });
    expect(view(service, ann.id)).toMatchObject({ status: 'playing', opponent: { name: 'Ben', country: 'TH' } });
    expect(view(service, ben.id)).toMatchObject({ status: 'playing', opponent: { name: 'Ann' } });
  });

  it('never reveals the opponent move before both are in', () => {
    const { service } = setup();
    const { ann, ben } = pair(service);
    service.move(ann.id, 'rock');

    expect(view(service, ben.id)).toEqual({
      status: 'playing',
      opponent: { name: 'Ann', country: 'DE' },
      myMove: null,
      opponentHasMoved: true,
    });
    expect(JSON.stringify(service.stateFor(ben.id))).not.toContain('rock');
  });

  it('decides the round once both moved and reports it once', () => {
    const { service, results } = setup();
    const { ann, ben } = pair(service);
    service.move(ann.id, 'rock');
    service.move(ben.id, 'scissors');

    expect(view(service, ann.id)).toMatchObject({ status: 'finished', outcome: 'win', opponentMove: 'scissors' });
    expect(view(service, ben.id)).toMatchObject({ status: 'finished', outcome: 'lose', opponentMove: 'rock' });
    expect(results).toEqual([
      {
        players: [
          { name: 'Ann', country: 'DE', outcome: 'win' },
          { name: 'Ben', country: undefined, outcome: 'lose' },
        ],
      },
    ]);
  });

  it('locks a move once it is in', () => {
    const { service } = setup();
    const { ann } = pair(service);
    service.move(ann.id, 'rock');
    expect(() => service.move(ann.id, 'paper')).toThrow(expect.objectContaining({ code: 'already_moved' }));
  });

  it('rejects a move while still waiting for an opponent', () => {
    const { service } = setup();
    const ann = service.join(undefined, { name: 'Ann' });
    expect(() => service.move(ann.id, 'rock')).toThrow(AppError);
  });

  it('keeps names unique among active players, ignoring case', () => {
    const { service } = setup();
    service.join(undefined, { name: 'Ann' });
    expect(() => service.join(undefined, { name: 'ANN' })).toThrow(expect.objectContaining({ code: 'name_taken' }));
  });

  it('reuses the session for a rematch and pairs the two again', () => {
    const { service } = setup();
    const { ann, ben } = pair(service);
    service.move(ann.id, 'rock');
    service.move(ben.id, 'rock');

    expect(service.join(ann.token, { name: 'Ann' }).id).toBe(ann.id);
    expect(view(service, ben.id)).toMatchObject({ status: 'finished', outcome: 'draw' });

    service.join(ben.token, { name: 'Ben' });
    expect(view(service, ann.id)).toMatchObject({ status: 'playing', myMove: null, opponentHasMoved: false });
  });

  it('tells the opponent when a player leaves mid-round', () => {
    const { service } = setup();
    const { ann, ben } = pair(service);
    service.leave(ann.token);

    expect(view(service, ben.id)).toEqual({ status: 'abandoned', opponent: { name: 'Ann', country: 'DE' } });
    expect(() => service.requireSession(ann.token)).toThrow(expect.objectContaining({ code: 'no_session' }));
  });

  it('sweeps idle players but keeps those that are still connected', () => {
    const { service, advance } = setup();
    const { ann, ben } = pair(service);
    advance(600);
    service.touch(ben.id);
    advance(600);
    service.sweep();

    expect(service.touch(ann.id)).toBe(false);
    expect(view(service, ben.id)).toMatchObject({ status: 'abandoned' });
  });

  it('notifies exactly the players whose view changed, with a growing revision', () => {
    const { service } = setup();
    const changes: string[][] = [];
    service.onChange((ids) => changes.push([...ids]));
    const { ann, ben } = pair(service);
    const before = service.stateFor(ann.id)?.revision ?? 0;
    service.move(ann.id, 'paper');

    expect(changes).toEqual([[ann.id], [ann.id, ben.id], [ann.id, ben.id]]);
    expect(service.stateFor(ann.id)?.revision).toBeGreaterThan(before);
  });
});
