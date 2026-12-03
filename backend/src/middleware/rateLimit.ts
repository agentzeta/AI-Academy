import { rateLimit, type Options } from "express-rate-limit";
import { RedisStore, type RedisReply } from "rate-limit-redis";
import { redis } from "../lib/redis.js";

const store = (prefix: string) => new RedisStore({
  prefix: `rl:${prefix}:`,
  sendCommand: (...args: string[]) => redis.call(args[0]!, ...args.slice(1)) as Promise<RedisReply>
});

const base = (prefix: string, opts: Partial<Options>) => rateLimit({
  standardHeaders: "draft-7", legacyHeaders: false, store: store(prefix),
  keyGenerator: (req) => req.user?.id ?? req.ip ?? "anon",
  handler: (_req, res) => res.status(429).json({ success: false, error: { code: "RATE_LIMITED", message: "Too many requests. Wait a minute and try again." } }),
  ...opts
});

export const globalLimiter = base("global", { windowMs: 60_000, limit: 300 });
export const authLimiter = base("auth", { windowMs: 15 * 60_000, limit: 20, keyGenerator: (req) => req.ip ?? "anon" });
export const formLimiter = base("form", { windowMs: 60 * 60_000, limit: 5, keyGenerator: (req) => req.ip ?? "anon" });
export const aiLimiter = base("ai", { windowMs: 60_000, limit: 20 });
