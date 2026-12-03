import { Router } from "express";
import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env } from "../../config/env.js";
import { prisma } from "../../lib/prisma.js";
import { ah, ok, pageParams } from "../../lib/http.js";
import { notFound } from "../../lib/errors.js";
import { audit } from "../../lib/audit.js";
import { authenticate, requireCms } from "../../middleware/auth.js";
import { uuidParam, validate } from "../../middleware/validate.js";
import { CONTENT_TYPE_KEYS, seoSchema } from "./content-types.js";
import { availableActions, TRANSITIONS, type Action } from "./workflow.js";
import * as svc from "./cms.service.js";

const LOCALES = ["en", "hi", "ta", "te"] as const;
const s3 = new S3Client({ region: env.AWS_REGION });

export const cmsRouter = Router();

/* ───────────── Public delivery API (published revisions only, cacheable) ───────────── */
cmsRouter.get("/public/:type", validate({ params: z.object({ type: z.enum(CONTENT_TYPE_KEYS) }), query: z.object({ locale: z.enum(LOCALES).default("en") }) }), ah(async (req, res) => {
  const entries = await prisma.cmsEntry.findMany({ where: { type: req.params.type, locale: String(req.query.locale), status: "PUBLISHED", publishedRevisionId: { not: null } }, orderBy: { publishedAt: "desc" }, take: 200 });
  const revs = await prisma.cmsRevision.findMany({ where: { id: { in: entries.map(e => e.publishedRevisionId!) } } });
  const byId = new Map(revs.map(r => [r.id, r]));
  const items = entries.map(e => ({ id: e.id, slug: e.slug, locale: e.locale, publishedAt: e.publishedAt, data: byId.get(e.publishedRevisionId!)?.data, seo: byId.get(e.publishedRevisionId!)?.seo }));
  const etag = `"${createHash("sha1").update(JSON.stringify(items)).digest("base64url")}"`;
  res.set({ "Cache-Control": "public, max-age=60, stale-while-revalidate=600", ETag: etag });
  if (req.get("if-none-match") === etag) return res.status(304).end();
  ok(res, items);
}));

cmsRouter.get("/public/:type/:slug", validate({ params: z.object({ type: z.enum(CONTENT_TYPE_KEYS), slug: z.string().max(80) }), query: z.object({ locale: z.enum(LOCALES).default("en") }) }), ah(async (req, res) => {
  const e = await prisma.cmsEntry.findFirst({ where: { type: req.params.type, slug: req.params.slug, locale: String(req.query.locale), status: "PUBLISHED" } });
  if (!e?.publishedRevisionId) throw notFound("That page");
  const r = await prisma.cmsRevision.findUniqueOrThrow({ where: { id: e.publishedRevisionId } });
  res.set("Cache-Control", "public, max-age=60, stale-while-revalidate=600");
  ok(res, { id: e.id, slug: e.slug, locale: e.locale, publishedAt: e.publishedAt, data: r.data, seo: r.seo });
}));

/* ───────────── Editorial API ───────────── */
cmsRouter.use(authenticate, requireCms("AUTHOR"));

cmsRouter.get("/entries", validate({ query: z.object({ type: z.enum(CONTENT_TYPE_KEYS), status: z.string().optional(), locale: z.enum(LOCALES).optional(), q: z.string().max(100).optional(), page: z.coerce.number().optional(), limit: z.coerce.number().optional() }) }), ah(async (req, res) => {
  const { skip, take, page, limit } = pageParams(req.query);
  const where = { type: String(req.query.type), ...(req.query.status ? { status: String(req.query.status).toUpperCase() as never } : {}), ...(req.query.locale ? { locale: String(req.query.locale) } : {}) };
  const [rows, total] = await Promise.all([prisma.cmsEntry.findMany({ where, skip, take, orderBy: { updatedAt: "desc" } }), prisma.cmsEntry.count({ where })]);
  const revs = await prisma.cmsRevision.findMany({ where: { id: { in: rows.map(r => r.workingRevisionId!).filter(Boolean) } }, select: { id: true, data: true, authorId: true } });
  const m = new Map(revs.map(r => [r.id, r]));
  const q = req.query.q ? String(req.query.q).toLowerCase() : "";
  const items = rows.map(r => ({ ...r, data: m.get(r.workingRevisionId ?? "")?.data ?? {} })).filter(r => !q || JSON.stringify(r.data).toLowerCase().includes(q));
  ok(res, items, { page, limit, total });
}));

const createBody = z.object({ type: z.enum(CONTENT_TYPE_KEYS), locale: z.enum(LOCALES).default("en"), data: z.record(z.unknown()), seo: seoSchema, evidenceUrl: z.string().url().optional(), translationKey: z.string().uuid().optional() });
cmsRouter.post("/entries", validate({ body: createBody }), ah(async (req, res) => ok(res, await svc.createEntry(req, req.body), undefined, 201)));

cmsRouter.get("/entries/:id", validate({ params: uuidParam }), ah(async (req, res) => {
  const e = await svc.getEntry(req.params.id!);
  ok(res, { ...e, actions: availableActions(e.status, req.user!.cmsRole) });
}));

cmsRouter.patch("/entries/:id", validate({ params: uuidParam, body: z.object({ data: z.record(z.unknown()), seo: seoSchema.optional(), locale: z.enum(LOCALES).optional(), evidenceUrl: z.string().url().nullable().optional(), version: z.number().int() }) }),
  ah(async (req, res) => ok(res, await svc.updateEntry(req, req.params.id!, req.body))));

cmsRouter.post("/entries/:id/transitions/:action", validate({ params: z.object({ id: z.string().uuid(), action: z.enum(Object.keys(TRANSITIONS) as [Action, ...Action[]]) }), body: z.object({ note: z.string().max(2000).optional(), publishAt: z.string().datetime().optional() }) }),
  ah(async (req, res) => ok(res, await svc.transition(req, req.params.id!, req.params.action as Action, req.body))));

cmsRouter.post("/entries/:id/revisions/:revId/restore", validate({ params: z.object({ id: z.string().uuid(), revId: z.string().uuid() }), body: z.object({ version: z.number().int() }) }), ah(async (req, res) => {
  const rev = await prisma.cmsRevision.findFirst({ where: { id: req.params.revId, entryId: req.params.id } });
  if (!rev) throw notFound("That revision");
  ok(res, await svc.updateEntry(req, req.params.id!, { data: rev.data, seo: rev.seo as { title?: string; description?: string }, version: req.body.version }));
}));

cmsRouter.get("/audit", requireCms("EDITOR"), ah(async (req, res) => {
  const { skip, take, page, limit } = pageParams(req.query);
  const rows = await prisma.auditLog.findMany({ where: { entity: { startsWith: "cms" } }, orderBy: { at: "desc" }, skip, take });
  ok(res, rows.map(r => ({ at: r.at, who: r.actorEmail ?? "system", action: r.action, entityId: r.entityId })), { page, limit });
}));

const MIME = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/svg+xml", "video/mp4", "application/pdf"] as const;
cmsRouter.post("/media/upload-url", validate({ body: z.object({ mime: z.enum(MIME), bytes: z.number().int().positive().max(50 * 1024 * 1024, "Files can be up to 50 MB."), alt: z.string().trim().min(3, "Describe the image for people who can't see it.").max(300), filename: z.string().max(200) }) }), ah(async (req, res) => {
  const ext = req.body.filename.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "bin";
  const key = `cms/${new Date().toISOString().slice(0, 7)}/${randomUUID()}.${ext}`;
  const url = await getSignedUrl(s3, new PutObjectCommand({ Bucket: env.S3_UPLOAD_BUCKET, Key: key, ContentType: req.body.mime, ContentLength: req.body.bytes }), { expiresIn: 300 });
  const asset = await prisma.mediaAsset.create({ data: { key, mime: req.body.mime, bytes: req.body.bytes, alt: req.body.alt, uploadedById: req.user!.id } });
  await audit(req, "cms.media.upload", "media_asset", asset.id);
  ok(res, { assetId: asset.id, uploadUrl: url, expiresIn: 300 }, undefined, 201);
}));
