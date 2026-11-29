import { describe, expect, it } from "vitest";
import { CATEGORIES, QUESTION_BANK, STAGES, followUpsFor, servableQuestions, validateBank, type BankQuestion } from "../src/questionBank";

describe("clinical question bank", () => {
  it("passes its own validation", () => expect(validateBank()).toEqual([]));
  it("covers all 21 required categories and every interview stage used", () => {
    expect(CATEGORIES.length).toBe(21);
    for (const c of CATEGORIES) expect(QUESTION_BANK.some((x) => x.category === c.id), c.id).toBe(true);
    expect(STAGES.length).toBe(10);
  });
  it("serves nothing until a clinician approves it", () => {
    expect(servableQuestions()).toEqual([]);
    const approved = QUESTION_BANK.map((x, i) => (i === 0 ? { ...x, clinician_review_status: "approved" as const } : x));
    expect(servableQuestions(approved).map((x) => x.question_id)).toEqual(["IC-01"]);
  });
  it("never attributes original wording to a clinical instrument", () => {
    for (const x of QUESTION_BANK) expect(x.source_reference).toMatch(/^original/);
    const bad: BankQuestion = { ...QUESTION_BANK[0], question_id: "X-1", source_reference: "made up source" };
    expect(validateBank([...QUESTION_BANK, bad]).some((p) => p.id === "X-1")).toBe(true);
  });
  it("the safety question is required, escalating and not the C-SSRS", () => {
    const s = QUESTION_BANK.filter((x) => x.category === "safety");
    expect(s.length).toBeGreaterThan(0);
    for (const x of s) { expect(x.optional_or_required).toBe("required"); expect(x.escalates).toBe(true); expect(x.license_information).toMatch(/Not the C-SSRS/); }
    const broken = QUESTION_BANK.map((x) => (x.category === "safety" ? { ...x, escalates: false } : x));
    expect(validateBank(broken).length).toBeGreaterThan(0);
  });
  it("selects relevant follow-ups from the previous answer and does not repeat", () => {
    expect(followUpsFor("PC-01", "I feel lonely at home", new Set()).map((x) => x.question_id)).toEqual(["LON-01"]);
    expect(followUpsFor("LON-01", "mostly at night", new Set()).map((x) => x.question_id)).toEqual(["LON-02"]);
    expect(followUpsFor("LON-01", "mostly at night", new Set(["LON-02"]))).toEqual([]);
    expect(followUpsFor("PC-01", "nothing specific", new Set())).toEqual([]);
  });
  it("detects broken follow-up links", () => {
    const broken = QUESTION_BANK.map((x) => (x.question_id === "PC-01" ? { ...x, follow_up_conditions: [{ whenAnswerMatches: "x", ask: "NOPE" }] } : x));
    expect(validateBank(broken).some((p) => p.problem.includes("missing question"))).toBe(true);
  });
});
