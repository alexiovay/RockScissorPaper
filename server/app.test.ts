import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from './app';
import { EventHub } from './events';
import { LeaderboardStore } from './leaderboard';
import { MatchService } from './matchmaking';

let server: Server;
let base: string;

beforeEach(async () => {
  const matches = new MatchService();
  const leaderboard = new LeaderboardStore();
  matches.onResult(({ players }) => {
    for (const { name, country, outcome } of players) leaderboard.record(name, country, outcome);
  });
  const app = createApp({ matches, leaderboard, hub: new EventHub() });
  server = await new Promise<Server>((resolve) => {
    const listening = app.listen(0, () => resolve(listening));
  });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});

afterEach(async () => {
  await new Promise((resolve) => server.close(resolve));
});

/** A browser stand-in that keeps its session cookie between requests. */
function client() {
  let cookie = '';
  return async (path: string, body?: unknown) => {
    const res = await fetch(`${base}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) cookie = setCookie.split(';')[0] ?? '';
    return res;
  };
}

describe('HTTP API', () => {
  it('plays a full round between two clients and updates the leaderboard', async () => {
    const ann = client();
    const ben = client();

    expect(await (await ann('/match/join', { name: 'Ann', country: 'DE' })).json()).toMatchObject({
      view: { status: 'waiting' },
    });
    expect(await (await ben('/match/join', { name: 'Ben' })).json()).toMatchObject({
      view: { status: 'playing', opponent: { name: 'Ann', country: 'DE' } },
    });

    await ann('/match/move', { move: 'paper' });
    const finished = await (await ben('/match/move', { move: 'rock' })).json();
    expect(finished).toMatchObject({ view: { status: 'finished', outcome: 'lose', opponentMove: 'paper' } });

    const board = await (await fetch(`${base}/leaderboard`)).json();
    expect(board.all[0]).toMatchObject({ name: 'Ann', wins: 1, points: 3 });
  });

  it('sets the session cookie httpOnly and SameSite=Strict', async () => {
    const res = await fetch(`${base}/match/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Ann' }),
    });
    const cookie = res.headers.get('set-cookie') ?? '';
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Strict/i);
  });

  it('rejects a move without a session', async () => {
    const res = await client()('/match/move', { move: 'rock' });
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ error: 'no_session' });
  });

  it.each([
    [{ name: 'A' }, 'at least 2'],
    [{ name: '<script>' }, 'letters, digits'],
    [{ name: 'Ann', country: 'Germany' }, 'country code'],
  ])('validates the join request %j', async (body, message) => {
    const res = await client()('/match/join', body);
    expect(res.status).toBe(400);
    expect((await res.json()).message.toLowerCase()).toContain(message.toLowerCase());
  });

  it('rejects a move that is not rock, paper or scissors', async () => {
    const ann = client();
    await ann('/match/join', { name: 'Ann' });
    const res = await ann('/match/move', { move: 'lizard' });
    expect(res.status).toBe(400);
  });

  it('answers malformed JSON with a 400, not a 500', async () => {
    const res = await fetch(`${base}/match/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"name":',
    });
    expect(res.status).toBe(400);
  });
});
