/** USD per million tokens. Update when providers change prices; unknown models are logged at cost 0 and alerted on. */
export const PRICES: Record<string, { in: number; out: number }> = {
  "claude-sonnet-5-5": { in: 3, out: 15 },
  "claude-haiku-5-5": { in: 1, out: 5 },
  "gpt-4.1": { in: 2, out: 8 },
  "gemini-2.5-flash": { in: 0.3, out: 2.5 }
};

export function costMicros(model: string, inputTokens: number, outputTokens: number): bigint {
  const p = PRICES[model] ?? Object.entries(PRICES).find(([k]) => model.startsWith(k))?.[1];
  if (!p) return 0n;
  return BigInt(Math.round(inputTokens * p.in + outputTokens * p.out)); // tokens × $/M = micro-dollars
}
