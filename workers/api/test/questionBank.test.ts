import { describe, expect, it } from "vitest";
import { CATEGORIES, PHASES, QUESTION_BANK, STAGES, followUpsFor, servableQuestions, validateBank, type BankQuestion } from "../src/questionBank";

describe("clinical question bank", () => {
  it("passes its own validation", () => expect(validateBank()).toEqual([]));
  it("has 100+ questions across all 15 phases, each in English, Hindi and Kannada", () => {
    expect(QUESTION_BANK.length).toBeGreaterThanOrEqual(100);
    expect(PHASES.length).toBe(15);
    for (const p of PHASES) expect(QUESTION_BANK.filter((x) => x.phase === p.n).length, `phase ${p.n}`).toBeGreaterThanOrEqual(7);
    for (const x of QUESTION_BANK) {
      expect(x.translations.hi).toMatch(/[ऀ-ॿ]/);
      expect(x.translations.kn).toMatch(/[ಀ-೿]/);
      expect(x.translation_status).toBe("machine_draft");
    }
  });
  it("covers all 21 required categories and stages", () => {
    expect(CATEGORIES.length).toBe(21);
    for (const c of CATEGORIES) expect(QUESTION_BANK.some((x) => x.category === c.id), c.id).toBe(true);
    expect(STAGES.length).toBe(10);
  });
  it("serves nothing until a clinician approves it", () => {
    expect(servableQuestions()).toEqual([]);
    const approved = QUESTION_BANK.map((x, i) => (i === 0 ? { ...x, clinician_review_status: "approved" as const } : x));
    expect(servableQuestions(approved).map((x) => x.question_id)).toEqual([QUESTION_BANK[0].question_id]);
  });
  it("never attributes original wording to a clinical instrument", () => {
    for (const x of QUESTION_BANK) expect(x.source_reference).toMatch(/^original/);
    const bad: BankQuestion = { ...QUESTION_BANK[0], question_id: "X-1", source_reference: "made up source" };
    expect(validateBank([...QUESTION_BANK, bad]).some((p) => p.id === "X-1")).toBe(true);
  });
  it("safety questions are never skippable, P12-01 is required and escalating, and plan/means questions are human-only", () => {
    const s = QUESTION_BANK.filter((x) => x.phase === 12);
    for (const x of s) { expect(x.safety_classification).toBe("safety_critical"); expect(x.skip_rule).not.toBe("skippable"); }
    const p1 = s.find((x) => x.question_id === "P12-01")!;
    expect(p1.optional_or_required).toBe("required");
    expect(p1.escalates).toBe(true);
    expect(p1.license_information).toMatch(/Not the C-SSRS/);
    for (const id of ["P12-04", "P12-06"]) expect(s.find((x) => x.question_id === id)!.ai_may_ask).toBe(false);
    const broken = QUESTION_BANK.map((x) => (x.question_id === "P12-01" ? { ...x, escalates: false } : x));
    expect(validateBank(broken).length).toBeGreaterThan(0);
  });
  it("selects relevant follow-ups from the previous answer and does not repeat", () => {
    expect(followUpsFor("P03-01", "I feel lonely at home", new Set()).map((x) => x.question_id)).toContain("P09-05");
    expect(followUpsFor("P09-05", "mostly at night", new Set()).map((x) => x.question_id)).toEqual(["P09-08"]);
    expect(followUpsFor("P09-05", "mostly at night", new Set(["P09-08"]))).toEqual([]);
    expect(followUpsFor("P03-01", "nothing specific", new Set())).toEqual([]);
  });
  it("detects broken follow-up links", () => {
    const broken = QUESTION_BANK.map((x) => (x.question_id === "P03-01" ? { ...x, follow_up_conditions: [{ whenAnswerMatches: "x", ask: "NOPE" }] } : x));
    expect(validateBank(broken).some((p) => p.problem.includes("missing question"))).toBe(true);
  });
});
