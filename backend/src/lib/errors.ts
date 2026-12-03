/** Errors carry a stable machine code, an HTTP status and a message written for the person who will read it. */
export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: Record<string, string[]>
  ) { super(message); }
}

export const badRequest = (message: string, details?: Record<string, string[]>) => new AppError(400, "BAD_REQUEST", message, details);
export const unauthorized = (message = "Sign in to continue.") => new AppError(401, "UNAUTHORIZED", message);
export const forbidden = (message = "You don't have permission to do that.") => new AppError(403, "FORBIDDEN", message);
export const notFound = (what = "That item") => new AppError(404, "NOT_FOUND", `${what} wasn't found.`);
export const conflict = (message: string) => new AppError(409, "CONFLICT", message);
export const tooMany = (message: string) => new AppError(429, "RATE_LIMITED", message);
export const unavailable = (message: string) => new AppError(503, "UNAVAILABLE", message);
