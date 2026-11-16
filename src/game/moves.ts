import { z } from 'zod';
import type { Move, Outcome } from '../../shared/rules';

export const MOVE_GLYPH: Readonly<Record<Move, string>> = { rock: '✊', paper: '✋', scissors: '✌️' };
export const MOVE_LABEL: Readonly<Record<Move, string>> = { rock: 'Rock', paper: 'Paper', scissors: 'Scissors' };
export const MOVE_KEY: Readonly<Record<Move, string>> = { rock: 'Q', paper: 'W', scissors: 'E' };
export const OUTCOME_LABEL: Readonly<Record<Outcome, string>> = { win: 'You win', lose: 'You lose', draw: 'Draw' };

/** One finished round. `mine` is null when the player ran out of time. */
export interface Duel {
  mine: Move | null;
  theirs: Move;
  outcome: Outcome;
}

export const scoreSchema = z.object({
  wins: z.number().int().nonnegative(),
  draws: z.number().int().nonnegative(),
  losses: z.number().int().nonnegative(),
});

export type Score = z.infer<typeof scoreSchema>;

export const EMPTY_SCORE: Score = { wins: 0, draws: 0, losses: 0 };

export function addOutcome(score: Score, outcome: Outcome): Score {
  switch (outcome) {
    case 'win':
      return { ...score, wins: score.wins + 1 };
    case 'draw':
      return { ...score, draws: score.draws + 1 };
    case 'lose':
      return { ...score, losses: score.losses + 1 };
  }
}
