import argon2 from "argon2";
import { randomUUID } from "node:crypto";
import { authenticator } from "otplib";
import type { User } from "@prisma/client";
import { env } from "../../config/env.js";
import { prisma } from "../../lib/prisma.js";
import { decrypt, randomToken, sha256 } from "../../lib/crypto.js";
import { AppError, conflict, unauthorized } from "../../lib/errors.js";
import { signAccessToken } from "../../middleware/auth.js";

const ARGON = { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const; // OWASP 2024 minimum
const MAX_FAILS = 5;
// A real hash for a password nobody has, so unknown-email logins take the same time as wrong passwords.
const DUMMY_HASH = argon2.hash(randomToken(16), ARGON);

export const publicUser = (u: User) => ({ id: u.id, email: u.email, role: u.role, cmsRole: u.cmsRole, emailVerified: !!u.emailVerifiedAt });

export async function register(input: { email: string; password: string; firstName: string; lastName?: string }) {
  const exists = await prisma.user.findUnique({ where: { email: input.email } });
  if (exists) throw conflict("An account with this email already exists. Sign in or reset your password.");
  const passwordHash = await argon2.hash(input.password, ARGON);
  const count = await prisma.profile.count();
  return prisma.user.create({
    data: {
      email: input.email, passwordHash, role: "LEARNER",
      profile: { create: { firstName: input.firstName, lastName: input.lastName, publicSlug: `A-${String(count + 1).padStart(4, "0")}` } }
    }
  });
}

export async function verifyCredentials(email: string, password: string, totp?: string) {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.passwordHash || user.status !== "ACTIVE") {
    await argon2.verify(await DUMMY_HASH, password).catch(() => false);
    throw unauthorized("That email and password don't match. Check them and try again.");
  }
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    const mins = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60_000);
    throw new AppError(423, "LOCKED", `Too many failed attempts. Try again in ${mins} minute${mins === 1 ? "" : "s"}, or reset your password.`);
  }
  const good = await argon2.verify(user.passwordHash, password);
  if (!good) {
    const fails = user.failedLogins + 1;
    const lock = fails >= MAX_FAILS ? new Date(Date.now() + Math.min(60, 2 ** (fails - MAX_FAILS)) * 60_000) : null;
    await prisma.user.update({ where: { id: user.id }, data: { failedLogins: fails, lockedUntil: lock } });
    throw unauthorized("That email and password don't match. Check them and try again.");
  }
  const staff = user.role !== "LEARNER" || user.cmsRole !== "NONE";
  if (user.totpSecret) {
    if (!totp) throw new AppError(401, "TOTP_REQUIRED", "Enter the 6-digit code from your authenticator app.");
    if (!authenticator.check(totp, decrypt(user.totpSecret))) throw unauthorized("That code didn't work. Codes change every 30 seconds.");
  } else if (staff && env.NODE_ENV === "production") {
    throw new AppError(403, "TOTP_SETUP_REQUIRED", "Staff accounts need two-factor sign-in. Set it up from the link in your invite email.");
  }
  if (argon2.needsRehash(user.passwordHash, ARGON)) {
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await argon2.hash(password, ARGON) } });
  }
  return prisma.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() } });
}

/** Issues an access token and a new refresh token in a (new or existing) token family. */
export async function issueTokens(user: User, meta: { ip?: string; userAgent?: string }, familyId: string = randomUUID()) {
  const refreshToken = randomToken(48);
  await prisma.session.create({
    data: {
      userId: user.id, familyId, tokenHash: sha256(refreshToken), ip: meta.ip ? sha256(meta.ip).slice(0, 16) : undefined,
      userAgent: meta.userAgent?.slice(0, 200), expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86_400_000)
    }
  });
  const accessToken = await signAccessToken({ id: user.id, email: user.email, role: user.role, cmsRole: user.cmsRole });
  return { accessToken, refreshToken };
}

/** Rotation with reuse detection: presenting an already-rotated token revokes the whole family. */
export async function rotate(refreshToken: string, meta: { ip?: string; userAgent?: string }) {
  const s = await prisma.session.findUnique({ where: { tokenHash: sha256(refreshToken) }, include: { user: true } });
  if (!s) throw unauthorized();
  if (s.rotatedAt || s.revokedAt) {
    await prisma.session.updateMany({ where: { familyId: s.familyId, revokedAt: null }, data: { revokedAt: new Date() } });
    throw unauthorized("For your security, you've been signed out everywhere. Sign in again.");
  }
  if (s.expiresAt < new Date() || s.user.status !== "ACTIVE") throw unauthorized();
  await prisma.session.update({ where: { id: s.id }, data: { rotatedAt: new Date() } });
  return { user: s.user, ...(await issueTokens(s.user, meta, s.familyId)) };
}

export async function revoke(refreshToken: string) {
  const s = await prisma.session.findUnique({ where: { tokenHash: sha256(refreshToken) } });
  if (s) await prisma.session.updateMany({ where: { familyId: s.familyId }, data: { revokedAt: new Date() } });
}
