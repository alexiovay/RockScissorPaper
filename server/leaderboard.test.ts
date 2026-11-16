import { describe, expect, it } from 'vitest';
import { LeaderboardStore } from './leaderboard';

const DAY = 86_400_000;

function setup() {
  let time = 100 * DAY;
  const store = new LeaderboardStore(() => time);
  return {
    store,
    advanceDays: (days: number) => {
      time += days * DAY;
    },
  };
}

describe('LeaderboardStore', () => {
  it('ranks by points (win 3, draw 1), then wins, then name', () => {
    const { store } = setup();
    store.record('Cat', undefined, 'draw');
    store.record('Cat', undefined, 'draw');
    store.record('Cat', undefined, 'draw');
    store.record('Ann', 'DE', 'win');
    store.record('Bob', undefined, 'win');
    store.record('Bob', undefined, 'lose');

    expect(store.snapshot().all.map((row) => [row.name, row.points])).toEqual([
      ['Ann', 3],
      ['Bob', 3],
      ['Cat', 3],
    ]);
    expect(store.snapshot().all[0]).toEqual({ name: 'Ann', country: 'DE', wins: 1, draws: 0, losses: 0, points: 3 });
  });

  it('keeps rolling day, week and month windows apart from all time', () => {
    const { store, advanceDays } = setup();
    store.record('Ann', undefined, 'win');
    advanceDays(3);
    store.record('Ann', undefined, 'win');

    const { day, week, month, all } = store.snapshot();
    expect(day[0]?.wins).toBe(1);
    expect(week[0]?.wins).toBe(2);
    expect(month[0]?.wins).toBe(2);
    expect(all[0]?.wins).toBe(2);

    advanceDays(30);
    store.record('Ben', undefined, 'win');
    expect(store.snapshot().month.map((row) => row.name)).toEqual(['Ben']);
    expect(store.snapshot().all.map((row) => row.name)).toEqual(['Ann', 'Ben']);
  });

  it('drops day buckets older than the longest window', () => {
    const { store, advanceDays } = setup();
    store.record('Ann', undefined, 'win');
    advanceDays(31);
    store.record('Ben', undefined, 'win');
    expect(Object.keys(store.toJSON().days)).toHaveLength(1);
  });

  it('survives a round trip through its snapshot', () => {
    const { store } = setup();
    store.record('Ann', 'TH', 'win');
    store.record('Ben', undefined, 'lose');

    const restored = LeaderboardStore.fromJSON(JSON.parse(JSON.stringify(store.toJSON())), () => 100 * DAY);
    expect(restored.snapshot()).toEqual(store.snapshot());
  });

  it('refuses a snapshot it does not understand', () => {
    expect(() => LeaderboardStore.fromJSON({ version: 2 })).toThrow();
  });
});
