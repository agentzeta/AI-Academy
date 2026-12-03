import { z } from "zod";

const slug = z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and single hyphens.").max(80);
const md = z.string().max(100_000);

/** Field schemas per content type. Unknown fields are stripped. */
export const CONTENT_TYPES = {
  page:        z.object({ title: z.string().trim().min(1).max(150), slug: slug.or(z.literal("")), summary: z.string().max(400).optional(), body: md.min(1) }),
  post:        z.object({ title: z.string().trim().min(1).max(150), slug, summary: z.string().trim().min(1).max(400), tags: z.string().max(300).optional(), body: md.min(1), coverAssetId: z.string().uuid().optional() }),
  program:     z.object({ title: z.string().trim().min(1).max(120), slug, weeks: z.coerce.number().int().min(1).max(52), price_inr: z.coerce.number().int().min(0).max(10_000_000), summary: z.string().trim().min(1).max(400), body: md.optional() }),
  module:      z.object({ title: z.string().trim().min(1).max(150), number: z.coerce.number().int().min(1).max(50), days: z.coerce.number().int().min(1).max(15), summary: z.string().trim().min(1).max(400), body: md.optional() }),
  lesson:      z.object({ title: z.string().trim().min(1).max(150), module: z.coerce.number().int().min(1).max(50), position: z.coerce.number().int().min(0), body: md.min(1), videoAssetId: z.string().uuid().optional() }),
  faq:         z.object({ title: z.string().trim().min(1).max(200), body: md.min(1).max(4000), order: z.coerce.number().int().optional() }),
  testimonial: z.object({ title: z.string().trim().min(1).max(100), role: z.string().trim().min(1).max(150), body: z.string().trim().min(1).max(600), consent: z.boolean() })
} as const;
export type ContentType = keyof typeof CONTENT_TYPES;
export const CONTENT_TYPE_KEYS = Object.keys(CONTENT_TYPES) as [ContentType, ...ContentType[]];

export const seoSchema = z.object({ title: z.string().max(70).default(""), description: z.string().max(170).default("") }).default({});

/** Claims about outcomes need linked evidence before publication (PRD rule C-10). */
const OUTCOME_CLAIM = /\b\d{2,3}\s?%\s*(placement|placed|hired|employment|job)|\bguaranteed? (placement|job)|\b(average|median) (salary|package|ctc)\b/i;

export function publishBlockers(type: ContentType, data: Record<string, unknown>, seo: { description?: string }, evidenceUrl?: string | null): string[] {
  const out: string[] = [];
  if (type === "testimonial" && data.consent !== true) out.push("Testimonials can't be published without written consent on file.");
  const text = Object.values(data).filter(v => typeof v === "string").join(" ");
  if (OUTCOME_CLAIM.test(text) && !evidenceUrl) out.push("This entry makes an outcome claim (placement rate, salary or a guarantee). Link the evidence document before publishing.");
  if ((seo.description ?? "").length > 160) out.push("Meta description is longer than 160 characters.");
  return out;
}
