# AI Academy by AK (v1)

> **This is v1, kept as the original snapshot.** Active development, the pastel redesign, pricing, the builders page and all bug fixes from the December 2026 code review are in **[agentzeta/Ai-Academy-V2](https://github.com/agentzeta/Ai-Academy-V2)**. Don't deploy this backend: see `docs/CODE-REVIEW.md` in v2 for issues fixed there.


The website, learner app, CMS and backend for **AI Academy by AK**, a 16-week, cohort-based program that teaches people to do excellent work alongside AI.

**Live site:** https://agentzeta.github.io/AI-Academy/

| Path | What it is |
|---|---|
| `index.html`, `curriculum.html`, `enterprise.html`, `privacy.html`, `terms.html`, `404.html` | Public website. Static HTML/CSS/JS with no build step, ready for GitHub Pages or any CDN. |
| `app.html` | Learner app (learner, facilitator and hiring-partner views). It runs in demo mode until a backend is configured. |
| `admin/` | CMS with an editorial workflow (draft → review → approve → publish/schedule), revisions, SEO checks and an audit log. |
| `assets/` | CSS, JS, curriculum data (`assets/data/curriculum.json`, all 50 modules) and brand assets (logo, mark, favicon, OG image). |
| `backend/` | API, CMS service and workers: Node 20, TypeScript, Express, Prisma/PostgreSQL, Redis/BullMQ. |
| `docs/PRD.md` | Product requirements, including enterprise, security, privacy (DPDP), accessibility and performance criteria. |
| `docs/CMS.md` | CMS roles, workflow and content rules. |
| `docs/DEPLOYMENT.md` | How to deploy the site and the backend. |

## Run the website locally

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

## Connect the website to the backend

In `assets/js/config.js`, set `apiBase` to your API origin, e.g. `"https://api.aiacademy.in"`. Then add the site's origin to `CORS_ORIGINS` in the backend's environment. Forms, the tutor, the playground and the CMS switch from demo mode to live mode automatically.

## Backend quick start

```bash
cd backend
cp .env.example .env        # fill in secrets
docker compose up --build   # Postgres, Redis, Mailpit, API, worker
npx prisma migrate dev && npm run db:seed
```

See `backend/README.md` for details.

## Brand

- **Mark:** an "A" whose right leg is the stem of a "K", with a marigold spark at the apex: AI Academy, by AK.
- **Colours:** peacock `#0E4A52`, marigold `#E39B2D`, ink `#0F1E24`, paper `#F4F6F1`, sage `#9BB3AD`.
- **Type:** Bricolage Grotesque for interface and headings, Literata for reading text.
