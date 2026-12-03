import type { NextFunction, Request, Response } from "express";
import { type ZodTypeAny, z } from "zod";
import { badRequest } from "../lib/errors.js";

/** Validates and replaces req.body / req.query / req.params with parsed (typed, stripped) values. */
export const validate = (schemas: { body?: ZodTypeAny; query?: ZodTypeAny; params?: ZodTypeAny }) =>
  (req: Request, _res: Response, next: NextFunction) => {
    for (const part of ["params", "query", "body"] as const) {
      const s = schemas[part]; if (!s) continue;
      const r = s.safeParse(req[part]);
      if (!r.success) {
        const details: Record<string, string[]> = {};
        for (const i of r.error.issues) (details[i.path.join(".") || part] ??= []).push(i.message);
        return next(badRequest("Some fields need attention.", details));
      }
      // Express 4: query is a getter-backed object; assign properties instead of replacing
      if (part === "query") Object.assign(req.query, r.data); else (req as unknown as Record<string, unknown>)[part] = r.data;
    }
    next();
  };

export const uuidParam = z.object({ id: z.string().uuid() });
