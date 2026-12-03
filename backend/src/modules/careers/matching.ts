/** Transparent job matching. Weights are published to learners alongside each score. */
export const WEIGHTS = { skills: 0.30, domain: 0.20, location: 0.15, salary: 0.15, culture: 0.10, availability: 0.10 } as const;
export type Factor = keyof typeof WEIGHTS;

export interface Candidate { skills: Record<string, number>; domains: string[]; city?: string; openToRemote: boolean; relocate: boolean; expectedMinInr?: number; workStyle: string[]; availableFrom?: Date }
export interface Job { skills: string[]; domain?: string; city?: string; remote: boolean; payMaxInr?: number; workStyle: string[]; startsOn?: Date }

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

export function score(c: Candidate, j: Job): { total: number; breakdown: Record<Factor, number> } {
  const skills = j.skills.length ? j.skills.reduce((a, s) => a + (c.skills[s.toLowerCase()] ?? 0), 0) / j.skills.length : 50; // proficiency 0–100 from reviewed work
  const domain = !j.domain ? 60 : c.domains.map(d => d.toLowerCase()).includes(j.domain.toLowerCase()) ? 100 : 40;
  const location = j.remote ? (c.openToRemote ? 100 : 70) : !j.city ? 60 : c.city?.toLowerCase() === j.city.toLowerCase() ? 100 : c.relocate ? 70 : 20;
  const salary = !c.expectedMinInr || !j.payMaxInr ? 60 : j.payMaxInr >= c.expectedMinInr ? 100 : clamp(100 - ((c.expectedMinInr - j.payMaxInr) / c.expectedMinInr) * 200);
  const culture = !j.workStyle.length ? 60 : (j.workStyle.filter(w => c.workStyle.includes(w)).length / j.workStyle.length) * 100;
  const availability = !j.startsOn || !c.availableFrom ? 70 : c.availableFrom <= j.startsOn ? 100 : clamp(100 - ((c.availableFrom.getTime() - j.startsOn.getTime()) / 86_400_000) * 3);
  const breakdown = { skills: clamp(skills), domain: clamp(domain), location: clamp(location), salary: clamp(salary), culture: clamp(culture), availability: clamp(availability) };
  const total = (Object.keys(WEIGHTS) as Factor[]).reduce((a, k) => a + breakdown[k] * WEIGHTS[k], 0);
  return { total: Math.round(total * 100) / 100, breakdown };
}
