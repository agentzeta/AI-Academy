export interface ChatMessage { role: "user" | "assistant"; content: string }
export interface CompletionRequest { model: string; system: string; messages: ChatMessage[]; maxTokens: number; temperature?: number; signal?: AbortSignal }
export interface CompletionResult { text: string; inputTokens: number; outputTokens: number; model: string }
export interface Provider {
  name: "anthropic" | "openai" | "google";
  available(): boolean;
  complete(req: CompletionRequest): Promise<CompletionResult>;
  /** Yields text deltas; returns usage when done. */
  stream(req: CompletionRequest): AsyncGenerator<string, Omit<CompletionResult, "text">>;
}
