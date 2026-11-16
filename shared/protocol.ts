/**
 * The wire format between browser and server. Both sides validate against
 * these schemas, so a malformed request or response fails loudly at the
 * boundary instead of somewhere inside the game.
 */
import { z } from 'zod';
import { MOVES } from './rules';

export const moveSchema = z.enum(MOVES);
export const outcomeSchema = z.enum(['win', 'lose', 'draw']);
export const countrySchema = z.string().regex(/^[A-Z]{2}$/, 'ISO 3166 alpha-2 country code');

export const playerNameSchema = z
  .string()
  .trim()
  .min(2, 'Use at least 2 characters.')
  .max(20, 'Use at most 20 characters.')
  .regex(/^[\p{L}\p{N}][\p{L}\p{N} _-]*$/u, 'Use letters, digits, spaces, _ or -.');

export const joinRequestSchema = z.object({
  name: playerNameSchema,
  country: countrySchema.optional(),
});

export const moveRequestSchema = z.object({ move: moveSchema });

const opponentSchema = z.object({
  name: z.string(),
  country: countrySchema.optional(),
});

export const matchViewSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('waiting') }),
  z.object({
    status: z.literal('playing'),
    opponent: opponentSchema,
    myMove: moveSchema.nullable(),
    opponentHasMoved: z.boolean(),
  }),
  z.object({
    status: z.literal('finished'),
    opponent: opponentSchema,
    myMove: moveSchema,
    opponentMove: moveSchema,
    outcome: outcomeSchema,
  }),
  z.object({ status: z.literal('abandoned'), opponent: opponentSchema }),
]);

/**
 * A view plus a revision that only ever grows. Responses and pushed events can
 * arrive out of order; the client keeps whichever state is newest.
 */
export const matchStateSchema = z.object({
  revision: z.number().int().nonnegative(),
  view: matchViewSchema,
});

export const PERIODS = ['day', 'week', 'month', 'all'] as const;

const leaderboardRowSchema = z.object({
  name: z.string(),
  country: countrySchema.optional(),
  wins: z.number().int().nonnegative(),
  draws: z.number().int().nonnegative(),
  losses: z.number().int().nonnegative(),
  points: z.number().int().nonnegative(),
});

export const leaderboardSchema = z.object({
  day: z.array(leaderboardRowSchema),
  week: z.array(leaderboardRowSchema),
  month: z.array(leaderboardRowSchema),
  all: z.array(leaderboardRowSchema),
});

export const apiErrorSchema = z.object({ error: z.string(), message: z.string() });

export type JoinRequest = z.infer<typeof joinRequestSchema>;
export type Opponent = z.infer<typeof opponentSchema>;
export type MatchView = z.infer<typeof matchViewSchema>;
export type MatchState = z.infer<typeof matchStateSchema>;
export type Period = (typeof PERIODS)[number];
export type LeaderboardRow = z.infer<typeof leaderboardRowSchema>;
export type Leaderboard = z.infer<typeof leaderboardSchema>;
