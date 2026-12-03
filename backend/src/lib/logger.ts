import { pino } from "pino";
import { env, isProd } from "../config/env.js";

/** Structured JSON logger. Secrets and personal data are redacted at the source. */
export const logger = pino({
  level: env.LOG_LEVEL,
  base: { service: "ai-academy-api" },
  redact: {
    paths: [
      "req.headers.authorization", "req.headers.cookie", "res.headers['set-cookie']",
      "*.password", "*.passwordHash", "*.token", "*.refreshToken", "*.totpSecret", "*.phone", "*.email"
    ],
    censor: "[redacted]"
  },
  ...(isProd ? {} : { transport: { target: "pino-pretty", options: { colorize: true } } })
});
