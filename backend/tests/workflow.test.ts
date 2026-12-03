import { describe, expect, it } from "vitest";
import { availableActions, canEdit, canTransition, statusAfterEdit } from "../src/modules/cms/workflow.js";

describe("CMS workflow", () => {
  it("lets an author submit a draft", () => {
    expect(canTransition({ action: "submit", status: "DRAFT", role: "AUTHOR" })).toEqual({ ok: true, to: "IN_REVIEW" });
  });
  it("stops an author from approving", () => {
    const r = canTransition({ action: "approve", status: "IN_REVIEW", role: "AUTHOR" });
    expect(r.ok).toBe(false); if (!r.ok) expect(r.code).toBe("FORBIDDEN");
  });
  it("requires a note to request changes", () => {
    const r = canTransition({ action: "request_changes", status: "IN_REVIEW", role: "EDITOR" });
    expect(r.ok).toBe(false); if (!r.ok) expect(r.code).toBe("NOTE_REQUIRED");
  });
  it("blocks self-approval except for admins", () => {
    expect(canTransition({ action: "approve", status: "IN_REVIEW", role: "EDITOR", actorId: "a", lastSubmitterId: "a" }).ok).toBe(false);
    expect(canTransition({ action: "approve", status: "IN_REVIEW", role: "ADMIN", actorId: "a", lastSubmitterId: "a" }).ok).toBe(true);
  });
  it("requires a future date to schedule", () => {
    const now = new Date("2027-01-01T00:00:00Z");
    expect(canTransition({ action: "schedule", status: "APPROVED", role: "PUBLISHER", publishAt: new Date("2026-12-31T00:00:00Z"), now }).ok).toBe(false);
    expect(canTransition({ action: "schedule", status: "APPROVED", role: "PUBLISHER", publishAt: new Date("2027-01-02T00:00:00Z"), now })).toEqual({ ok: true, to: "SCHEDULED" });
  });
  it("rejects transitions from the wrong state", () => {
    const r = canTransition({ action: "publish", status: "DRAFT", role: "ADMIN" });
    expect(r.ok).toBe(false); if (!r.ok) expect(r.code).toBe("INVALID_STATE");
  });
  it("returns edits of live content to draft", () => {
    expect(statusAfterEdit("PUBLISHED")).toBe("DRAFT");
    expect(statusAfterEdit("IN_REVIEW")).toBe("IN_REVIEW");
  });
  it("controls who can edit at each stage", () => {
    expect(canEdit("IN_REVIEW", "AUTHOR")).toBe(false);
    expect(canEdit("IN_REVIEW", "EDITOR")).toBe(true);
    expect(canEdit("ARCHIVED", "ADMIN")).toBe(false);
  });
  it("lists actions by role", () => {
    expect(availableActions("APPROVED", "PUBLISHER").sort()).toEqual(["archive", "publish", "schedule"]);
    expect(availableActions("APPROVED", "EDITOR")).toEqual([]);
  });
});
