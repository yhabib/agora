/** Error codes returned by the Agora API (see docs/API.md). */
export type AgoraApiErrorCode =
  | "bad_request"
  | "invalid_key"
  | "invalid_token"
  | "origin_not_allowed"
  | "project_archived"
  | "not_found"
  | "method_not_allowed"
  | "payload_too_large"
  | "rate_limited";

/** Error codes raised by the client itself, without a server answer. */
export type AgoraClientErrorCode =
  /** No stored token for this thread and none was passed. */
  | "no_token"
  /** fetch() failed: offline, DNS, CORS, TLS… */
  | "network_error"
  /** The request took longer than `timeoutMs`. */
  | "timeout"
  /** The caller's AbortSignal fired. */
  | "aborted"
  /** The server answered with something that isn't the documented JSON. */
  | "invalid_response"
  /** A non-2xx status without a recognizable error body. */
  | "http_error";

export type AgoraErrorCode = AgoraApiErrorCode | AgoraClientErrorCode;

const STATUS_CODES: Record<number, AgoraApiErrorCode> = {
  400: "bad_request",
  401: "invalid_key",
  403: "origin_not_allowed",
  404: "not_found",
  405: "method_not_allowed",
  413: "payload_too_large",
  429: "rate_limited",
};

export class AgoraError extends Error {
  override readonly name = "AgoraError";
  /** API error code (e.g. `"rate_limited"`) or client code (e.g. `"timeout"`). */
  readonly code: AgoraErrorCode;
  /** HTTP status, or 0 when no response was received. */
  readonly status: number;

  constructor(code: AgoraErrorCode, message: string, status = 0, options?: { cause?: unknown }) {
    super(message);
    this.code = code;
    this.status = status;
    if (options && "cause" in options) {
      (this as { cause?: unknown }).cause = options.cause;
    }
  }

  /** True for errors worth retrying later (offline, timeout, rate limit, 5xx). */
  get retryable(): boolean {
    return (
      this.code === "network_error" ||
      this.code === "timeout" ||
      this.code === "rate_limited" ||
      this.status >= 500
    );
  }

  /** @internal Build an error from a non-2xx response body. */
  static fromResponse(status: number, body: unknown): AgoraError {
    const err = (body as { error?: { code?: unknown; message?: unknown } } | null)?.error;
    if (err && typeof err.code === "string") {
      const message = typeof err.message === "string" && err.message ? err.message : err.code;
      return new AgoraError(err.code as AgoraErrorCode, message, status);
    }
    const code = STATUS_CODES[status] ?? "http_error";
    return new AgoraError(code, `HTTP ${status}`, status);
  }
}

export function isAgoraError(value: unknown): value is AgoraError {
  return value instanceof AgoraError;
}
