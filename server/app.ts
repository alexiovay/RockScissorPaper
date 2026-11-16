import express, { type ErrorRequestHandler, type Request } from 'express';
import { ZodError } from 'zod';
import { joinRequestSchema, moveRequestSchema } from '../shared/protocol';
import { AppError } from './errors';
import type { EventHub } from './events';
import type { LeaderboardStore } from './leaderboard';
import type { MatchService } from './matchmaking';
import { rateLimit } from './rateLimit';

export const SESSION_COOKIE = 'rps_session';
const SESSION_MAX_AGE_MS = 24 * 60 * 60_000;
const HEARTBEAT_MS = 25_000;

export interface AppDependencies {
  matches: MatchService;
  leaderboard: LeaderboardStore;
  hub: EventHub;
  /** Built frontend to serve next to the API, so one process is the whole app. */
  staticDir?: string | undefined;
  secureCookies?: boolean;
}

export function createApp({ matches, leaderboard, hub, staticDir, secureCookies = false }: AppDependencies) {
  const app = express();
  app.disable('x-powered-by');

  const api = express.Router();
  api.use(express.json({ limit: '1kb' }));

  api.get('/health', (_req, res) => {
    res.json({ ok: true });
  });

  api.post('/match/join', rateLimit({ windowMs: 60_000, max: 30 }), (req, res) => {
    const request = joinRequestSchema.parse(req.body);
    const player = matches.join(readSessionToken(req), request);
    // httpOnly: page scripts never see the token. SameSite=Strict: no other site can play for you.
    res.cookie(SESSION_COOKIE, player.token, {
      httpOnly: true,
      sameSite: 'strict',
      secure: secureCookies,
      path: '/api',
      maxAge: SESSION_MAX_AGE_MS,
    });
    res.json(matches.stateFor(player.id));
  });

  api.post('/match/move', (req, res) => {
    const { move } = moveRequestSchema.parse(req.body);
    const player = matches.requireSession(readSessionToken(req));
    matches.move(player.id, move);
    res.json(matches.stateFor(player.id));
  });

  api.post('/match/leave', (req, res) => {
    matches.leave(readSessionToken(req));
    res.clearCookie(SESSION_COOKIE, { path: '/api' });
    res.status(204).end();
  });

  api.get('/match/events', (req, res) => {
    const player = matches.requireSession(readSessionToken(req));

    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    const remove = hub.add(player.id, res);
    const initial = matches.stateFor(player.id);
    if (initial) res.write(`event: state\ndata: ${JSON.stringify(initial)}\n\n`);

    // The open stream is what keeps a session alive; the comment line keeps proxies from closing it.
    const heartbeat = setInterval(() => {
      if (matches.touch(player.id)) res.write(': ping\n\n');
      else res.end();
    }, HEARTBEAT_MS);

    req.on('close', () => {
      clearInterval(heartbeat);
      remove();
    });
  });

  api.get('/leaderboard', (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json(leaderboard.snapshot());
  });

  api.use((_req, _res, next) => {
    next(new AppError('not_found', 'No such endpoint.'));
  });
  api.use(errorHandler);

  app.use('/api', api);
  if (staticDir) app.use(express.static(staticDir, { maxAge: '1h' }));

  return app;
}

function readSessionToken(req: Request): string | undefined {
  for (const pair of req.headers.cookie?.split(';') ?? []) {
    const separator = pair.indexOf('=');
    if (separator !== -1 && pair.slice(0, separator).trim() === SESSION_COOKIE) {
      return decodeURIComponent(pair.slice(separator + 1).trim());
    }
  }
  return undefined;
}

const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, _next) => {
  if (error instanceof AppError) {
    res.status(error.status).json({ error: error.code, message: error.message });
    return;
  }
  if (error instanceof ZodError) {
    res.status(400).json({ error: 'invalid_request', message: error.issues[0]?.message ?? 'Invalid request.' });
    return;
  }
  if (isClientError(error)) {
    // Thrown by the JSON body parser: malformed or oversized bodies.
    res.status(error.status).json({ error: 'invalid_request', message: 'The request body could not be read.' });
    return;
  }
  console.error(error);
  res.status(500).json({ error: 'internal', message: 'Something went wrong on our side.' });
};

function isClientError(error: unknown): error is { status: number } {
  return (
    typeof error === 'object' &&
    error !== null &&
    'status' in error &&
    typeof error.status === 'number' &&
    error.status >= 400 &&
    error.status < 500
  );
}
