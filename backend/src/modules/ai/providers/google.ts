import { GoogleGenerativeAI } from "@google/generative-ai";
import { env } from "../../../config/env.js";
import type { ChatMessage, Provider } from "./types.js";

const client = env.GOOGLE_AI_API_KEY ? new GoogleGenerativeAI(env.GOOGLE_AI_API_KEY) : null;
const toContents = (m: ChatMessage[]) => m.map(x => ({ role: x.role === "assistant" ? "model" : "user", parts: [{ text: x.content }] }));

export const google: Provider = {
  name: "google",
  available: () => !!client,
  async complete({ model, system, messages, maxTokens, temperature, signal }) {
    const m = client!.getGenerativeModel({ model, systemInstruction: system, generationConfig: { maxOutputTokens: maxTokens, temperature } });
    const r = await m.generateContent({ contents: toContents(messages) }, { signal });
    const u = r.response.usageMetadata;
    return { text: r.response.text(), inputTokens: u?.promptTokenCount ?? 0, outputTokens: u?.candidatesTokenCount ?? 0, model };
  },
  async *stream({ model, system, messages, maxTokens, temperature, signal }) {
    const m = client!.getGenerativeModel({ model, systemInstruction: system, generationConfig: { maxOutputTokens: maxTokens, temperature } });
    const r = await m.generateContentStream({ contents: toContents(messages) }, { signal });
    for await (const c of r.stream) { const t = c.text(); if (t) yield t; }
    const u = (await r.response).usageMetadata;
    return { inputTokens: u?.promptTokenCount ?? 0, outputTokens: u?.candidatesTokenCount ?? 0, model };
  }
};
