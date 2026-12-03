import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { ah, ok } from "../../lib/http.js";
import { forbidden, notFound } from "../../lib/errors.js";
import { authenticate } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";

export const learningRouter = Router();

/* Public catalogue */
learningRouter.get("/programs", ah(async (_req, res) => {
  const programs = await prisma.program.findMany({ where: { active: true }, orderBy: { priceInrPaise: "asc" } });
  res.set("Cache-Control", "public, max-age=300");
  ok(res, programs.map(p => ({ ...p, priceInr: p.priceInrPaise / 100 })));
}));
learningRouter.get("/curriculum", ah(async (_req, res) => {
  res.set("Cache-Control", "public, max-age=300");
  ok(res, await prisma.part.findMany({ orderBy: { number: "asc" }, include: { modules: { orderBy: { number: "asc" } } } }));
}));
learningRouter.get("/modules/:n", validate({ params: z.object({ n: z.coerce.number().int().min(1).max(50) }) }), ah(async (req, res) => {
  const m = await prisma.module.findUnique({ where: { number: Number(req.params.n) }, include: { lessons: { orderBy: { position: "asc" } }, assignments: { select: { id: true, title: true, kind: true } } } });
  if (!m) throw notFound("That module");
  ok(res, m);
}));

/* Learner progress */
learningRouter.use(authenticate);

async function activeEnrollment(userId: string) {
  const e = await prisma.enrollment.findFirst({ where: { userId, status: "ACTIVE" }, include: { program: true }, orderBy: { createdAt: "desc" } });
  if (!e) throw forbidden("You don't have an active enrollment. Complete payment or contact support.");
  return e;
}

learningRouter.post("/lessons/:id/complete", validate({ params: z.object({ id: z.string().uuid() }) }), ah(async (req, res) => {
  const enr = await activeEnrollment(req.user!.id);
  const lesson = await prisma.lesson.findUnique({ where: { id: req.params.id }, include: { module: { include: { lessons: { select: { id: true } } } } } });
  if (!lesson) throw notFound("That lesson");
  if (!enr.program.moduleNumbers.includes(lesson.moduleNumber)) throw forbidden("This lesson isn't part of your program.");
  await prisma.lessonCompletion.upsert({ where: { userId_lessonId: { userId: req.user!.id, lessonId: lesson.id } }, create: { userId: req.user!.id, lessonId: lesson.id }, update: {} });
  const done = await prisma.lessonCompletion.count({ where: { userId: req.user!.id, lessonId: { in: lesson.module.lessons.map(l => l.id) } } });
  const percent = Math.round((done / lesson.module.lessons.length) * 100);
  const progress = await prisma.moduleProgress.upsert({
    where: { enrollmentId_moduleNumber: { enrollmentId: enr.id, moduleNumber: lesson.moduleNumber } },
    create: { enrollmentId: enr.id, moduleNumber: lesson.moduleNumber, percent, startedAt: new Date(), completedAt: percent === 100 ? new Date() : null },
    update: { percent, completedAt: percent === 100 ? new Date() : null }
  });
  ok(res, progress);
}));

learningRouter.get("/me/progress", ah(async (req, res) => {
  const enr = await activeEnrollment(req.user!.id);
  const progress = await prisma.moduleProgress.findMany({ where: { enrollmentId: enr.id } });
  const total = enr.program.moduleNumbers.length || 1;
  ok(res, { program: enr.program.name, overall: Math.round(progress.reduce((a, p) => a + p.percent, 0) / total), modules: progress });
}));
