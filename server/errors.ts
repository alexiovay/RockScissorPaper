const STATUS = {
  invalid_request: 400,
  no_session: 401,
  not_found: 404,
  name_taken: 409,
  not_in_match: 409,
  already_moved: 409,
  too_many_requests: 429,
} as const;

export type ErrorCode = keyof typeof STATUS;

/** An expected failure with a stable code the client can branch on. */
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = STATUS[code];
  }
}
