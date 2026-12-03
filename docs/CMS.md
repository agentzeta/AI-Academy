# CMS: roles, workflow and rules

The CMS UI lives at `/admin/`, and the API is `/api/v1/cms` (see `backend/openapi.yaml`). The workflow logic is in `backend/src/modules/cms/workflow.ts` and is mirrored in `assets/js/cms.js`.

## Roles

| Role | Can |
|---|---|
| Author | Create drafts, edit drafts and entries with changes requested, submit for review |
| Editor | Everything an author can, plus edit entries in review, request changes, approve, restore archived entries, view the audit log |
| Publisher | Everything an editor can, plus publish, schedule, unschedule, unpublish, archive, and edit approved or live entries |
| Admin | Everything, including approving their own work and managing users |

Staff accounts require two-factor sign-in in production.

## Workflow

```
DRAFT ─submit→ IN_REVIEW ─approve→ APPROVED ─publish→ PUBLISHED
  ↑               │                   └─schedule→ SCHEDULED ─(time arrives)→ PUBLISHED
  │        request_changes (note required)
  └─submit─ CHANGES_REQUESTED
PUBLISHED ─unpublish→ DRAFT      DRAFT/APPROVED/PUBLISHED ─archive→ ARCHIVED ─restore→ DRAFT
```

- **Four-eyes rule:** the person who submitted an entry can't approve it. Admins are exempt.
- **Live content stays live while you edit.** Saving a published entry creates a new working revision and moves the entry to draft. The published revision keeps serving until the new one is published.
- **Optimistic concurrency:** each save sends the `version` it started from. If someone else saved in the meantime, you get a 409 and are asked to reload.
- **Scheduling:** a delayed job publishes the entry at the scheduled time. A one-minute sweep is a safety net in case a job is lost.
- **Site rebuild:** publishing, unpublishing or archiving triggers a GitHub `repository_dispatch` (`cms-publish`), which redeploys the static site.

## Content rules (enforced on approve, publish and schedule)

1. **Testimonials** need written consent on file (`consent: true`).
2. **Outcome claims** (placement percentages, salary figures, "guaranteed job") need an `evidenceUrl` that links the supporting data.
3. **Meta descriptions** can be at most 160 characters. SEO titles are capped at 70.
4. **Slugs** use lowercase letters, numbers and single hyphens, and must be unique per type and locale.
5. **Media** requires alt text and is uploaded to S3 through a five-minute signed URL. It is scanned before use.

## Audit

Every create, edit, transition and media upload writes to `AuditLog`. The application's database role can insert and read audit rows but can't change or delete them (`backend/prisma/sql/audit_grants.sql`). Audit rows are kept for 7 years.

## Locales

Entries exist per locale (`en`, `hi`, `ta`, `te`). Translations share a `translationKey`. The public API takes `?locale=`.
