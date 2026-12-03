import type { NextFunction, Request, Response } from "express";
import { jwtVerify, SignJWT } from "jose";
import type { CmsRole, Role } from "@prisma/client";
import { env } from "../config/env.js";
import { forbidden, unauthorized } from "../lib/errors.js";

export interface AuthUser { id: string; email: string; role: Role; cmsRole: CmsRole }
declare global { namespace Express { interface Request { user?: AuthUser; requestId: string } } }

const secret = new TextEncoder().encode(env.JWT_ACCESS_SECRET);
const AUDIENCE = "ai-academy";

export async function signAccessToken(u: AuthUser) {
  return new SignJWT({ email: u.email, role: u.role, cms: u.cmsRole })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(u.id).setIssuer(env.JWT_ISSUER).setAudience(AUDIENCE)
    .setIssuedAt().setExpirationTime(env.ACCESS_TOKEN_TTL)
    .sign(secret);
}

async function readUser(req: Request): Promise<AuthUser | undefined> {
  const h = req.headers.authorization;
  if (!h?.startsWith("Bearer ")) return undefined;
  try {
    const { payload } = await jwtVerify(h.slice(7), secret, { issuer: env.JWT_ISSUER, audience: AUDIENCE, algorithms: ["HS256"] });
    return { id: String(payload.sub), email: String(payload.email), role: payload.role as Role, cmsRole: payload.cms as CmsRole };
  } catch { return undefined; }
}

/** Requires a valid access token. */
export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  const u = await readUser(req);
  if (!u) return next(unauthorized("Your session has expired. Sign in again."));
  req.user = u; next();
}

/** Attaches the user if a token is present, otherwise continues anonymously. */
export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  req.user = await readUser(req); next();
}

export const requireRole = (...roles: Role[]) => (req: Request, _res: Response, next: NextFunction) => {
  if (!req.user) return next(unauthorized());
  if (req.user.role !== "ADMIN" && !roles.includes(req.user.role)) return next(forbidden());
  next();
};

const CMS_RANK: Record<CmsRole, number> = { NONE: 0, AUTHOR: 1, EDITOR: 2, PUBLISHER: 3, ADMIN: 4 };
export const cmsRank = (r: CmsRole) => CMS_RANK[r];
export const requireCms = (min: Exclude<CmsRole, "NONE">) => (req: Request, _res: Response, next: NextFunction) => {
  if (!req.user) return next(unauthorized());
  if (CMS_RANK[req.user.cmsRole] < CMS_RANK[min]) return next(forbidden(`This needs the ${min.toLowerCase()} role in the CMS.`));
  next();
};
