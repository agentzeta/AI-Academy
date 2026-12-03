import { Redis } from "ioredis";
import { env } from "../config/env.js";

/** Shared connection for cache and rate limits. BullMQ creates its own connections from the same URL. */
export const redis = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null, enableReadyCheck: true, lazyConnect: false });
export const bullConnection = { url: env.REDIS_URL };
