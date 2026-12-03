import { describe, expect, it } from "vitest";
import { score, WEIGHTS } from "../src/modules/careers/matching.js";

describe("job matching", () => {
  it("weights sum to 1", () => expect(Object.values(WEIGHTS).reduce((a, b) => a + b, 0)).toBeCloseTo(1));
  it("scores a strong local match highly", () => {
    const r = score({ skills: { "prompt design": 90 }, domains: ["fintech"], city: "Bengaluru", openToRemote: true, relocate: false, expectedMinInr: 30000, workStyle: ["hybrid"] },
      { skills: ["prompt design"], domain: "Fintech", city: "bengaluru", remote: false, payMaxInr: 35000, workStyle: ["hybrid"] });
    expect(r.total).toBeGreaterThan(90);
    expect(r.breakdown.location).toBe(100);
  });
  it("penalises location for non-relocating candidates", () => {
    const r = score({ skills: {}, domains: [], city: "Delhi", openToRemote: false, relocate: false, workStyle: [] }, { skills: [], city: "Mumbai", remote: false, workStyle: [] });
    expect(r.breakdown.location).toBe(20);
  });
  it("scales salary shortfall", () => {
    const r = score({ skills: {}, domains: [], openToRemote: true, relocate: true, expectedMinInr: 100000, workStyle: [] }, { skills: [], remote: true, payMaxInr: 80000, workStyle: [] });
    expect(r.breakdown.salary).toBe(60);
  });
});
