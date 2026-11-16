import { describe, expect, it } from 'vitest';
import { MOVES, counterTo, decide, opposite, randomMove } from './rules';

describe('decide', () => {
  it.each([
    ['rock', 'scissors', 'win'],
    ['rock', 'paper', 'lose'],
    ['paper', 'rock', 'win'],
    ['paper', 'scissors', 'lose'],
    ['scissors', 'paper', 'win'],
    ['scissors', 'rock', 'lose'],
  ] as const)('%s against %s is a %s', (mine, theirs, outcome) => {
    expect(decide(mine, theirs)).toBe(outcome);
  });

  it.each(MOVES)('%s against itself is a draw', (move) => {
    expect(decide(move, move)).toBe('draw');
  });

  it('is symmetric: one side wins exactly when the other loses', () => {
    for (const a of MOVES) {
      for (const b of MOVES) {
        expect(decide(b, a)).toBe(opposite(decide(a, b)));
      }
    }
  });
});

describe('counterTo', () => {
  it.each(MOVES)('returns the move that beats %s', (move) => {
    expect(decide(counterTo(move), move)).toBe('win');
  });
});

describe('randomMove', () => {
  it('maps the whole [0, 1) range onto the three moves', () => {
    expect(randomMove(() => 0)).toBe('rock');
    expect(randomMove(() => 0.34)).toBe('paper');
    expect(randomMove(() => 0.999_999)).toBe('scissors');
  });

  it('rejects a generator that breaks its contract', () => {
    expect(() => randomMove(() => 1)).toThrow(RangeError);
  });
});
