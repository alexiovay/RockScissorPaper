import { describe, expect, it } from 'vitest';
import { initialReactionState, reactionReducer, type ReactionAction, type ReactionState } from './reaction';

const run = (...actions: ReactionAction[]): ReactionState => actions.reduce(reactionReducer, initialReactionState);

describe('reactionReducer', () => {
  it('starts a numbered round showing the target', () => {
    expect(run({ type: 'start', target: 'rock' })).toEqual({ phase: 'reveal', round: 1, target: 'rock' });
  });

  it('scores a counter as a win', () => {
    expect(run({ type: 'start', target: 'rock' }, { type: 'play', move: 'paper' })).toMatchObject({
      phase: 'result',
      played: 'paper',
      outcome: 'win',
    });
  });

  it('scores running out of time as a loss', () => {
    expect(run({ type: 'start', target: 'rock' }, { type: 'timeout', round: 1 })).toMatchObject({
      phase: 'result',
      played: null,
      outcome: 'lose',
    });
  });

  it('ignores a late timer from an earlier round', () => {
    const state = run({ type: 'start', target: 'rock' }, { type: 'start', target: 'paper' }, { type: 'timeout', round: 1 });
    expect(state).toEqual({ phase: 'reveal', round: 2, target: 'paper' });
  });

  it('takes only the first move of a round', () => {
    const state = run({ type: 'start', target: 'rock' }, { type: 'play', move: 'paper' }, { type: 'play', move: 'scissors' });
    expect(state).toMatchObject({ played: 'paper', outcome: 'win' });
  });

  it('ignores moves and timers while stopped', () => {
    const stopped = run({ type: 'start', target: 'rock' }, { type: 'stop' });
    expect(reactionReducer(stopped, { type: 'play', move: 'paper' })).toBe(stopped);
    expect(reactionReducer(stopped, { type: 'timeout', round: 1 })).toBe(stopped);
  });
});
