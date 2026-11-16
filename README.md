# Rock Paper Scissors

[![CI](https://github.com/alexiovay/RockScissorPaper/actions/workflows/ci.yml/badge.svg)](https://github.com/alexiovay/RockScissorPaper/actions/workflows/ci.yml)

Rock Paper Scissors against the computer, against the clock, or live against
another person. I first wrote it for a job interview in 2019; this is a full
rewrite in 2026, done the way I would build a small production service today.

![Three modes on a phone: against the computer, reaction, online](docs/screenshot.png)

[Open in StackBlitz](https://stackblitz.com/github/alexiovay/RockScissorPaper) to run it in the browser, or locally:

```bash
npm install
npm run dev      # API on :3001, app on :5173 with /api proxied
```

## Modes

| Mode | What happens |
|---|---|
| Vs computer | The computer picks with `crypto.getRandomValues`, so there is no pattern to exploit. |
| Reaction | The computer shows its move first and you have two seconds to beat it. |
| Online | Matchmaking against another person, moves pushed live, plus a daily, weekly, monthly and all-time leaderboard. |

Keyboard: `Q` rock, `W` paper, `E` scissors. Tabs follow the WAI-ARIA pattern (arrow keys), results are announced to screen readers.

## How it is built

```
shared/   rules and the wire protocol (zod), used by browser and server
server/   Express API: matchmaking, leaderboard, Server-Sent Events
src/      React 19 app: one component per mode, logic in hooks and reducers
```

**The server is the only authority.** It decides every round, hides the
opponent's move until both are in, and locks a move once it is made. A client
can only say which move it plays, never what the result is.

**Identity is a session, not a name.** Joining returns a random 256-bit token
in an `httpOnly`, `SameSite=Strict` cookie. Typing someone else's name does not
let you play as them, page scripts never see the token, and other sites cannot
send moves on your behalf.

**Every boundary is validated.** Requests and responses share one set of zod
schemas. The server answers malformed input with a 400 and a message, never a
500, and caps request bodies at 1 KB. Joining is rate limited per IP.

**Push instead of polling.** Moves reach the other player over Server-Sent
Events the moment they happen. Each state carries a revision, so a late HTTP
response can never overwrite a newer pushed state. The UI shows your pick
immediately and rolls it back only if the server rejects it.

**State machines for timing.** Reaction mode is a pure reducer; timers can only
request a transition, and a timer from an earlier round is ignored by design.
Each round is scored exactly once.

**Bounded storage.** The leaderboard aggregates results per UTC day instead of
storing every game, keeps 30 days of buckets plus all-time totals, and writes a
debounced snapshot atomically (temp file and rename), so a crash never leaves a
half-written file.

**Privacy.** Only a display name and a country flag leave the browser. The
flag comes from the browser language (`de-DE` becomes Germany) rather than a
third-party geo-IP lookup.

## Scripts

| Command | |
|---|---|
| `npm run dev` | API and app with hot reload |
| `npm run check` | type check, lint and tests, as CI runs them |
| `npm run build && npm start` | production: one Node process serves API and app on `PORT` (default 3001) |

`LEADERBOARD_FILE` sets where the leaderboard snapshot is written (default `data/leaderboard.json`).

## Trade-offs

Matches live in memory, which is right for a single process and keeps the
code small. Running several instances would need the match state in Redis and
the event fan-out over its pub/sub; `MatchService` and `EventHub` are the two
seams where that would plug in.
