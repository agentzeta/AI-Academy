/**
 * CMS editorial workflow — pure state machine, shared rules with the CMS UI (assets/js/cms.js).
 *
 *   DRAFT ──submit──▶ IN_REVIEW ──approve──▶ APPROVED ──publish──▶ PUBLISHED
 *     ▲                  │                     │  └──schedule──▶ SCHEDULED ──(worker)──▶ PUBLISHED
 *     │          request_changes               │                   │
 *     │                  ▼                     │              unschedule ──▶ APPROVED
 *     └──submit── CHANGES_REQUESTED            └──archive──▶ ARCHIVED ──restore──▶ DRAFT
 *   PUBLISHED ──unpublish──▶ DRAFT ;  PUBLISHED ──archive──▶ ARCHIVED
 */
export type CmsStatus = "DRAFT" | "IN_REVIEW" | "CHANGES_REQUESTED" | "APPROVED" | "SCHEDULED" | "PUBLISHED" | "ARCHIVED";
export type CmsRole = "NONE" | "AUTHOR" | "EDITOR" | "PUBLISHER" | "ADMIN";
export type Action = "submit" | "request_changes" | "approve" | "publish" | "schedule" | "unschedule" | "unpublish" | "archive" | "restore";

export const RANK: Record<CmsRole, number> = { NONE: 0, AUTHOR: 1, EDITOR: 2, PUBLISHER: 3, ADMIN: 4 };

export const TRANSITIONS: Record<Action, { from: CmsStatus[]; to: CmsStatus; min: Exclude<CmsRole, "NONE">; needsNote?: boolean; needsDate?: boolean }> = {
  submit:          { from: ["DRAFT", "CHANGES_REQUESTED"], to: "IN_REVIEW", min: "AUTHOR" },
  request_changes: { from: ["IN_REVIEW"], to: "CHANGES_REQUESTED", min: "EDITOR", needsNote: true },
  approve:         { from: ["IN_REVIEW"], to: "APPROVED", min: "EDITOR" },
  publish:         { from: ["APPROVED"], to: "PUBLISHED", min: "PUBLISHER" },
  schedule:        { from: ["APPROVED"], to: "SCHEDULED", min: "PUBLISHER", needsDate: true },
  unschedule:      { from: ["SCHEDULED"], to: "APPROVED", min: "PUBLISHER" },
  unpublish:       { from: ["PUBLISHED"], to: "DRAFT", min: "PUBLISHER" },
  archive:         { from: ["DRAFT", "PUBLISHED", "APPROVED"], to: "ARCHIVED", min: "PUBLISHER" },
  restore:         { from: ["ARCHIVED"], to: "DRAFT", min: "EDITOR" }
};

/** Minimum role that may edit an entry's content in a given status. */
export const EDIT_MIN: Record<CmsStatus, number> = { DRAFT: 1, CHANGES_REQUESTED: 1, IN_REVIEW: 2, APPROVED: 3, SCHEDULED: 3, PUBLISHED: 3, ARCHIVED: 99 };

export type Check = { ok: true; to: CmsStatus } | { ok: false; code: "FORBIDDEN" | "INVALID_STATE" | "NOTE_REQUIRED" | "DATE_REQUIRED" | "SELF_APPROVAL"; message: string };

export function canTransition(input: { action: Action; status: CmsStatus; role: CmsRole; note?: string; publishAt?: Date; now?: Date; actorId?: string; lastSubmitterId?: string }): Check {
  const t = TRANSITIONS[input.action];
  if (RANK[input.role] < RANK[t.min]) return { ok: false, code: "FORBIDDEN", message: `“${input.action.replace("_", " ")}” needs the ${t.min.toLowerCase()} role.` };
  if (!t.from.includes(input.status)) return { ok: false, code: "INVALID_STATE", message: `You can't ${input.action.replace("_", " ")} an entry that is ${input.status.toLowerCase().replace("_", " ")}.` };
  if (t.needsNote && !input.note?.trim()) return { ok: false, code: "NOTE_REQUIRED", message: "Add a note saying what needs to change." };
  if (t.needsDate && (!input.publishAt || input.publishAt <= (input.now ?? new Date()))) return { ok: false, code: "DATE_REQUIRED", message: "Choose a publish time in the future." };
  // Four-eyes rule: the person who submitted can't approve their own work (admins exempt)
  if (input.action === "approve" && input.role !== "ADMIN" && input.actorId && input.actorId === input.lastSubmitterId)
    return { ok: false, code: "SELF_APPROVAL", message: "Someone other than the author needs to approve this." };
  return { ok: true, to: t.to };
}

export const canEdit = (status: CmsStatus, role: CmsRole) => RANK[role] >= EDIT_MIN[status];
/** Editing a published or scheduled entry creates a new working revision and returns it to draft; the live revision stays up. */
export const statusAfterEdit = (status: CmsStatus): CmsStatus => (["PUBLISHED", "SCHEDULED", "APPROVED"].includes(status) ? "DRAFT" : status);
export const availableActions = (status: CmsStatus, role: CmsRole) =>
  (Object.keys(TRANSITIONS) as Action[]).filter(a => TRANSITIONS[a].from.includes(status) && RANK[role] >= RANK[TRANSITIONS[a].min]);
