import { Queue } from "bullmq";
import { bullConnection } from "../lib/redis.js";

const opts = { connection: bullConnection, defaultJobOptions: { attempts: 3, backoff: { type: "exponential" as const, delay: 10_000 }, removeOnComplete: 1000, removeOnFail: 5000 } };

export const queues = {
  grading: new Queue("grading", opts),
  cms: new Queue("cms", opts),
  email: new Queue("email", opts)
};
