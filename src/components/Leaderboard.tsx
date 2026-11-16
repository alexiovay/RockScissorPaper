import { useEffect, useState } from 'react';
import type { Leaderboard as LeaderboardData, Period } from '../../shared/protocol';
import { api } from '../lib/api';
import { flagOf } from '../lib/browser';
import { Tabs } from './Tabs';

const PERIOD_TABS: readonly { id: Period; label: string }[] = [
  { id: 'day', label: 'Today' },
  { id: 'week', label: '7 days' },
  { id: 'month', label: '30 days' },
  { id: 'all', label: 'All time' },
];

const REFRESH_MS = 15_000;
const SKELETON_ROWS = 5;

export function Leaderboard() {
  const [period, setPeriod] = useState<Period>('week');
  const [data, setData] = useState<LeaderboardData | null>(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let controller: AbortController | undefined;

    const load = async () => {
      // A hidden tab does not need fresh numbers; it refreshes when it comes back.
      if (document.visibilityState !== 'visible') return;
      controller?.abort();
      controller = new AbortController();
      try {
        setData(await api.leaderboard(controller.signal));
        setUnavailable(false);
      } catch (error) {
        if (!(error instanceof DOMException && error.name === 'AbortError')) setUnavailable(true);
      }
    };

    const refresh = () => void load();
    refresh();
    const timer = setInterval(refresh, REFRESH_MS);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
      controller?.abort();
    };
  }, []);

  const rows = data?.[period];

  return (
    <section className="leaderboard" aria-labelledby="leaderboard-title">
      <h2 id="leaderboard-title">Online leaderboard</h2>
      <Tabs label="Period" tabs={PERIOD_TABS} selected={period} onSelect={setPeriod} panelId="leaderboard-panel" />

      <div id="leaderboard-panel" role="tabpanel">
        {unavailable && !data ? (
          <p className="hint">The leaderboard is offline right now.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">Player</th>
                <th scope="col">W</th>
                <th scope="col">D</th>
                <th scope="col">L</th>
                <th scope="col">Points</th>
              </tr>
            </thead>
            <tbody aria-busy={rows === undefined}>
              {rows === undefined &&
                Array.from({ length: SKELETON_ROWS }, (_, index) => (
                  <tr key={index} className="skeleton" aria-hidden="true">
                    <td colSpan={6}>&nbsp;</td>
                  </tr>
                ))}
              {rows?.length === 0 && (
                <tr>
                  <td colSpan={6} className="hint">
                    No online games in this period yet.
                  </td>
                </tr>
              )}
              {rows?.map((row, index) => (
                <tr key={row.name}>
                  <td>{index + 1}</td>
                  <td>
                    {row.country && <span className="flag">{flagOf(row.country)}</span>} {row.name}
                  </td>
                  <td>{row.wins}</td>
                  <td>{row.draws}</td>
                  <td>{row.losses}</td>
                  <td>{row.points}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
