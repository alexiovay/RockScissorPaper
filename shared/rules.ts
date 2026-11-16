export const MOVES = ['rock', 'paper', 'scissors'] as const;

export type Move = (typeof MOVES)[number];
export type Outcome = 'win' | 'lose' | 'draw';

/** Each move and the move it defeats. */
const DEFEATS: Readonly<Record<Move, Move>> = {
  rock: 'scissors',
  paper: 'rock',
  scissors: 'paper',
};

/** Each move and the move that defeats it. */
const DEFEATED_BY: Readonly<Record<Move, Move>> = {
  rock: 'paper',
  paper: 'scissors',
  scissors: 'rock',
};

/** The outcome from the point of view of the player who played `mine`. */
export function decide(mine: Move, theirs: Move): Outcome {
  if (mine === theirs) return 'draw';
  return DEFEATS[mine] === theirs ? 'win' : 'lose';
}

/** The move that beats `move`. */
export function counterTo(move: Move): Move {
  return DEFEATED_BY[move];
}

/** The same round seen from the other side of the table. */
export function opposite(outcome: Outcome): Outcome {
  if (outcome === 'win') return 'lose';
  if (outcome === 'lose') return 'win';
  return 'draw';
}

/** Picks a move with `random`, which must return a number in [0, 1). */
export function randomMove(random: () => number): Move {
  const move = MOVES[Math.floor(random() * MOVES.length)];
  if (move === undefined) throw new RangeError('random() must return a number in [0, 1)');
  return move;
}
