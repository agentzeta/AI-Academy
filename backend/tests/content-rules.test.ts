import { describe, expect, it } from "vitest";
import { publishBlockers } from "../src/modules/cms/content-types.js";

describe("content publishing rules", () => {
  it("blocks testimonials without consent", () => {
    expect(publishBlockers("testimonial", { title: "A", role: "B", body: "Great", consent: false }, {})).toHaveLength(1);
  });
  it("blocks unevidenced outcome claims", () => {
    expect(publishBlockers("page", { title: "Home", body: "92% placement rate!" }, {})).toHaveLength(1);
    expect(publishBlockers("page", { title: "Home", body: "92% placement rate!" }, {}, "https://aiacademy.in/outcomes/cohort-1.pdf")).toHaveLength(0);
  });
  it("allows ordinary copy", () => {
    expect(publishBlockers("post", { title: "Why no grades", body: "Portfolios show process." }, { description: "Short." })).toEqual([]);
  });
});
