/* Seeds curriculum (from the website's curriculum.json), programs and first staff accounts.
   Run: SEED_ADMIN_EMAIL=you@aiacademy.in SEED_ADMIN_PASSWORD='…' npm run db:seed */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import argon2 from "argon2";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
type Curriculum = { parts: { n: number; name: string; tagline: string; weeks: number }[]; modules: { n: number; part: number; title: string; days: number; objectives: string[]; assessment: string[]; sessions: string[]; schedule: string[]; capstone: boolean }[] };
const data = JSON.parse(readFileSync(fileURLToPath(new URL("../../assets/data/curriculum.json", import.meta.url)), "utf8")) as Curriculum;

async function main() {
  for (const p of data.parts) await prisma.part.upsert({ where: { number: p.n }, create: { number: p.n, name: p.name, tagline: p.tagline, weeks: p.weeks }, update: { name: p.name, tagline: p.tagline, weeks: p.weeks } });
  for (const m of data.modules) {
    await prisma.module.upsert({ where: { number: m.n }, create: { number: m.n, partNumber: m.part, title: m.title, days: m.days, objectives: m.objectives, assessment: m.assessment, isCapstone: m.capstone }, update: { title: m.title, days: m.days, objectives: m.objectives, assessment: m.assessment, isCapstone: m.capstone } });
    const lessons = m.sessions.length ? m.sessions : m.schedule.map(s => s.replace(/^Day [\d-]+: /, ""));
    for (const [i, title] of lessons.entries()) await prisma.lesson.upsert({ where: { moduleNumber_position: { moduleNumber: m.n, position: i } }, create: { moduleNumber: m.n, position: i, title }, update: { title } });
  }
  const all = data.modules.map(m => m.n);
  const programs = [
    { slug: "foundation", name: "Foundation", summary: "For final-year students and fresh graduates who want a strong start.", durationWeeks: 6, priceInrPaise: 30_000_00, moduleNumbers: all.filter(n => n <= 10) },
    { slug: "full", name: "Full Program", summary: "For graduates and IT professionals moving into AI-heavy roles.", durationWeeks: 16, priceInrPaise: 75_000_00, moduleNumbers: all },
    { slug: "executive", name: "Executive", summary: "For managers and founders leading AI adoption.", durationWeeks: 8, priceInrPaise: 1_50_000_00, moduleNumbers: [1, 3, 4, 9, 15, 17, 21, 22, 25, 31, 44, 45, 49] }
  ];
  for (const p of programs) await prisma.program.upsert({ where: { slug: p.slug }, create: p, update: p });

  const email = process.env.SEED_ADMIN_EMAIL, password = process.env.SEED_ADMIN_PASSWORD;
  if (email && password) {
    if (password.length < 16) throw new Error("SEED_ADMIN_PASSWORD must be at least 16 characters");
    await prisma.user.upsert({ where: { email }, create: { email, passwordHash: await argon2.hash(password, { type: argon2.argon2id }), role: "ADMIN", cmsRole: "ADMIN", emailVerifiedAt: new Date(), profile: { create: { firstName: "Admin", publicSlug: "STAFF-0001" } } }, update: {} });
  }
  console.log(`Seeded ${data.parts.length} parts, ${data.modules.length} modules, ${programs.length} programs${email ? ", admin user" : ""}.`);
}
main().finally(() => prisma.$disconnect());
