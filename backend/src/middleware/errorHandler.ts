import type { NextFunction, Request, Response } from "express";
import { Prisma } from "@prisma/client";
import { AppError } from "../lib/errors.js";
import { logger } from "../lib/logger.js";

export function notFoundHandler(req: Request, res: Response) {
  res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: `No endpoint at ${req.method} ${req.path}.` } });
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) {
    return res.status(err.status).json({ success: false, error: { code: err.code, message: err.message, ...(err.details ? { details: err.details } : {}) } });
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") return res.status(409).json({ success: false, error: { code: "CONFLICT", message: "Something with those details already exists." } });
    if (err.code === "P2025") return res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "That item wasn't found." } });
  }
  if (err instanceof SyntaxError && "body" in err) {
    return res.status(400).json({ success: false, error: { code: "BAD_JSON", message: "The request body isn't valid JSON." } });
  }
  logger.error({ err, requestId: req.requestId, path: req.path }, "unhandled error");
  res.status(500).json({ success: false, error: { code: "INTERNAL", message: `Something went wrong on our side. Reference: ${req.requestId}` } });
}
