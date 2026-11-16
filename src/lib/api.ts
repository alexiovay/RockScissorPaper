import {
  apiErrorSchema,
  leaderboardSchema,
  matchStateSchema,
  type JoinRequest,
  type Leaderboard,
  type MatchState,
} from '../../shared/protocol';
import type { Move } from '../../shared/rules';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

async function post(path: string, body?: unknown): Promise<Response> {
  const res = await fetch(`/api${path}`, {
    method: 'POST',
    credentials: 'same-origin',
    ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  if (!res.ok) throw await toApiError(res);
  return res;
}

async function toApiError(res: Response): Promise<ApiError> {
  const parsed = apiErrorSchema.safeParse(await res.json().catch(() => null));
  return parsed.success
    ? new ApiError(res.status, parsed.data.error, parsed.data.message)
    : new ApiError(res.status, 'http_error', `The server answered ${res.status}.`);
}

export const api = {
  async join(request: JoinRequest): Promise<MatchState> {
    return matchStateSchema.parse(await (await post('/match/join', request)).json());
  },

  async move(move: Move): Promise<MatchState> {
    return matchStateSchema.parse(await (await post('/match/move', { move })).json());
  },

  async leave(): Promise<void> {
    await post('/match/leave');
  },

  /** Fire-and-forget leave that still gets out while the tab is closing. */
  leaveOnUnload(): void {
    navigator.sendBeacon('/api/match/leave');
  },

  async leaderboard(signal?: AbortSignal): Promise<Leaderboard> {
    const res = await fetch('/api/leaderboard', signal ? { signal } : {});
    if (!res.ok) throw await toApiError(res);
    return leaderboardSchema.parse(await res.json());
  },

  events(): EventSource {
    return new EventSource('/api/match/events');
  },
};

export function messageOf(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof TypeError) return 'The game server cannot be reached.';
  return 'Something went wrong. Please try again.';
}
