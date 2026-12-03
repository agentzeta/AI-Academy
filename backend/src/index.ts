import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { logger } from "./lib/logger.js";
import { prisma } from "./lib/prisma.js";
import { redis } from "./lib/redis.js";

const server = createApp().listen(env.PORT, () => logger.info({ port: env.PORT }, "API listening"));
server.keepAliveTimeout = 65_000; // longer than typical LB idle timeout
server.headersTimeout = 66_000;

let shuttingDown = false;
async function shutdown(signal: string) {
  if (shuttingDown) return; shuttingDown = true;
  logger.info({ signal }, "draining connections");
  server.close(async () => { await Promise.allSettled([prisma.$disconnect(), redis.quit()]); process.exit(0); });
  setTimeout(() => process.exit(1), 25_000).unref();
}
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("unhandledRejection", (err) => logger.error({ err }, "unhandled rejection"));
