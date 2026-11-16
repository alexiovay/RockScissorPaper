import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app';
import { EventHub } from './events';
import { LeaderboardStore } from './leaderboard';
import { MatchService } from './matchmaking';
import { createSaver, readJson, writeJsonAtomic } from './persistence';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.PORT ?? 3001);
const leaderboardFile = process.env.LEADERBOARD_FILE ?? path.join(root, 'data', 'leaderboard.json');
const distDir = path.join(root, 'dist');

const leaderboard = await loadLeaderboard(leaderboardFile);
const saver = createSaver(() => writeJsonAtomic(leaderboardFile, leaderboard.toJSON()), 2_000);
const matches = new MatchService();
const hub = new EventHub();

matches.onResult(({ players }) => {
  for (const { name, country, outcome } of players) leaderboard.record(name, country, outcome);
  saver.schedule();
});

matches.onChange((playerIds) => {
  for (const id of playerIds) {
    const state = matches.stateFor(id);
    if (state) hub.send(id, 'state', state);
  }
});

const sweeper = setInterval(() => matches.sweep(), 60_000);

const app = createApp({
  matches,
  leaderboard,
  hub,
  staticDir: existsSync(distDir) ? distDir : undefined,
  secureCookies: process.env.NODE_ENV === 'production',
});

const server = app.listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`);
});

async function shutdown(signal: string): Promise<void> {
  console.log(`${signal} received, saving and shutting down`);
  clearInterval(sweeper);
  hub.closeAll();
  server.close();
  await saver.flush();
  process.exit(0);
}

process.once('SIGINT', (signal) => void shutdown(signal));
process.once('SIGTERM', (signal) => void shutdown(signal));

async function loadLeaderboard(file: string): Promise<LeaderboardStore> {
  const data = await readJson(file);
  if (data === undefined) return new LeaderboardStore();
  try {
    return LeaderboardStore.fromJSON(data);
  } catch (error) {
    console.error(`Ignoring unreadable leaderboard snapshot at ${file}`, error);
    return new LeaderboardStore();
  }
}
