/** Lightweight pre-checks. Provider-side safety systems still apply; this adds platform-specific rules. */
const SELF_HARM = /\b(kill myself|suicide|end my life|self[- ]harm|want to die|आत्महत्या)\b/i;
const MAX_CHARS = 8_000;

export type Screen = { action: "allow" } | { action: "crisis"; reply: string } | { action: "reject"; message: string };

export function screenInput(text: string): Screen {
  if (text.length > MAX_CHARS) return { action: "reject", message: `Messages can be up to ${MAX_CHARS.toLocaleString("en-IN")} characters. Shorten it or attach a file in your submission instead.` };
  if (SELF_HARM.test(text)) return {
    action: "crisis",
    reply: "I'm really sorry you're feeling this way. You don't have to handle it alone. In India you can call Tele-MANAS on 14416 (free, 24/7, many languages). If you're in immediate danger, call 112. I've also let your facilitator know you may want a check-in, without sharing what you wrote. I'm here if you want to keep talking."
  };
  return { action: "allow" };
}
