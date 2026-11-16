import { z } from 'zod';
import type { Leaderboard, LeaderboardRow } from '../shared/protocol';
import type { Outcome } from '../shared/rules';

const DAY_MS = 86_400_000;
const KEEP_DAYS = 30;
const POINTS = { win: 3, draw: 1, lose: 0 } as const;

const tallySchema = z.object({
  wins: z.number().int().nonnegative(),
  draws: z.number().int().nonnegative(),
  losses: z.number().int().nonnegative(),
});

const snapshotSchema = z.object({
  version: z.literal(1),
  countries: z.record(z.string(), z.string()),
  allTime: z.record(z.string(), tallySchema),
  days: z.record(z.string(), z.record(z.string(), tallySchema)),
});

type Tally = z.infer<typeof tallySchema>;
type Tallies = Map<string, Tally>;
export type LeaderboardSnapshot = z.infer<typeof snapshotSchema>;

/**
 * Results aggregated per UTC day instead of one row per game, so memory and
 * the snapshot on disk stay bounded no matter how many games are played:
 * the rolling windows only ever touch the last 30 day buckets.
 */
export class LeaderboardStore {
  readonly #days = new Map<number, Tallies>();
  readonly #allTime: Tallies = new Map();
  readonly #countries = new Map<string, string>();
  readonly #now: () => number;

  constructor(now: () => number = Date.now) {
    this.#now = now;
  }

  static fromJSON(data: unknown, now?: () => number): LeaderboardStore {
    const snapshot = snapshotSchema.parse(data);
    const store = new LeaderboardStore(now);
    for (const [name, country] of Object.entries(snapshot.countries)) store.#countries.set(name, country);
    for (const [name, tally] of Object.entries(snapshot.allTime)) store.#allTime.set(name, { ...tally });
    for (const [day, tallies] of Object.entries(snapshot.days)) {
      store.#days.set(Number(day), new Map(Object.entries(tallies).map(([name, tally]) => [name, { ...tally }])));
    }
    store.#prune();
    return store;
  }

  record(name: string, country: string | undefined, outcome: Outcome): void {
    const today = this.#today();
    let bucket = this.#days.get(today);
    if (!bucket) {
      bucket = new Map();
      this.#days.set(today, bucket);
      this.#prune();
    }
    addTo(bucket, name, outcome);
    addTo(this.#allTime, name, outcome);
    if (country) this.#countries.set(name, country);
  }

  /** Top players for today (UTC), the last 7 and 30 days, and all time. */
  snapshot(limit = 10): Leaderboard {
    return {
      day: this.#rank(this.#window(1), limit),
      week: this.#rank(this.#window(7), limit),
      month: this.#rank(this.#window(30), limit),
      all: this.#rank(this.#allTime, limit),
    };
  }

  toJSON(): LeaderboardSnapshot {
    return {
      version: 1,
      countries: Object.fromEntries(this.#countries),
      allTime: Object.fromEntries(this.#allTime),
      days: Object.fromEntries([...this.#days].map(([day, tallies]) => [String(day), Object.fromEntries(tallies)])),
    };
  }

  #window(days: number): Tallies {
    const today = this.#today();
    const merged: Tallies = new Map();
    for (let day = today - days + 1; day <= today; day += 1) {
      for (const [name, tally] of this.#days.get(day) ?? []) {
        const sum = merged.get(name) ?? { wins: 0, draws: 0, losses: 0 };
        merged.set(name, {
          wins: sum.wins + tally.wins,
          draws: sum.draws + tally.draws,
          losses: sum.losses + tally.losses,
        });
      }
    }
    return merged;
  }

  #rank(tallies: Tallies, limit: number): LeaderboardRow[] {
    return [...tallies]
      .map(([name, tally]): LeaderboardRow => {
        const country = this.#countries.get(name);
        return {
          name,
          ...(country ? { country } : {}),
          ...tally,
          points: tally.wins * POINTS.win + tally.draws * POINTS.draw,
        };
      })
      .sort((a, b) => b.points - a.points || b.wins - a.wins || a.name.localeCompare(b.name))
      .slice(0, limit);
  }

  #prune(): void {
    const oldest = this.#today() - KEEP_DAYS + 1;
    for (const day of this.#days.keys()) {
      if (day < oldest) this.#days.delete(day);
    }
  }

  #today(): number {
    return Math.floor(this.#now() / DAY_MS);
  }
}

function addTo(tallies: Tallies, name: string, outcome: Outcome): void {
  const tally = tallies.get(name) ?? { wins: 0, draws: 0, losses: 0 };
  if (outcome === 'win') tally.wins += 1;
  else if (outcome === 'draw') tally.draws += 1;
  else tally.losses += 1;
  tallies.set(name, tally);
}
