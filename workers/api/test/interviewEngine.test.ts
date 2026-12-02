import { describe, expect, it } from "vitest";
import { OPENING_COVERS, extractMemory, isSkip, pivotPhases, planInterview, presenceCheckIn, replayAsked } from "../src/interviewEngine";
import { isSafetyTopic } from "../src/therapist";

const start = () => new Set<string>(OPENING_COVERS);

describe("interview engine", () => {
  it("follows the loneliness example: lonely -> when -> what goes through your mind", () => {
    const asked = start();
    asked.add("P03-01");
    let p = planInterview({ asked }, ["I feel lonely"], "en", 2);
    expect(p.questionId).toBe("P09-05");
    asked.add(p.questionId!);
    p = planInterview({ asked }, ["I feel lonely", "Mostly at night"], "en", 3);
    expect(p.questionId).toBe("P09-08");
  });
  it("does not re-ask what the client already said", () => {
    const p = planInterview({ asked: start() }, ["I cannot sleep for 3 weeks and I feel tired", "ok"], "en", 3);
    expect(["P06-01", "P06-02", "P03-03", "P07-01"]).not.toContain(p.questionId);
    expect(extractMemory(["I cannot sleep for 3 weeks"]).sleep?.length).toBe(1);
  });
  it("skipping a question never repeats it and does not follow up", () => {
    const asked = start();
    asked.add("P03-03");
    const p = planInterview({ asked }, ["I feel lonely", "skip"], "en", 3);
    expect(p.questionId).not.toBe("P03-03");
    expect(isSkip("I'd rather not")).toBe(true);
  });
  it("never asks human-only questions and asks the safety question by about turn 6", () => {
    const asked = start();
    const seen: string[] = [];
    for (let i = 0; i < 30; i++) {
      const p = planInterview({ asked }, ["ok"], "en", i + 1);
      if (!p.questionId) break;
      seen.push(p.questionId);
      asked.add(p.questionId);
    }
    expect(seen).not.toContain("P12-04");
    expect(seen).not.toContain("P12-06");
    const i = seen.indexOf("P12-01");
    expect(i).toBeGreaterThan(-1);
    expect(i).toBeLessThanOrEqual(8);
    expect(seen.filter((x) => x === "P12-01").length).toBe(1);
    expect(seen.length).toBeLessThanOrEqual(16);
    expect(seen.some((x) => x.startsWith("P14"))).toBe(true);
  });
  it("marks the safety question so a yes is escalated by rules", () => {
    const asked = new Set<string>([...OPENING_COVERS, ...Array.from({ length: 9 }, (_, i) => `x${i}`)]);
    const p = planInterview({ asked }, ["ok"], "en", 8);
    expect(p.questionId).toBe("P12-01");
    expect(isSafetyTopic(p.topic)).toBe(true);
  });
  it("prepares the next questions and the phase", () => {
    const p = planInterview({ asked: start() }, ["hi"], "en", 2);
    expect(p.nextIds.length).toBeGreaterThan(0);
    expect(p.phase!.of).toBe(15);
    expect(p.directive).toMatch(/Never diagnose/);
  });
  it("has Hindi and Kannada text for every planned question", () => {
    const asked = start();
    for (let i = 0; i < 16; i++) {
      const p = planInterview({ asked }, ["ok"], "kn", i + 1);
      if (!p.topic) break;
      expect(p.topic.q.kn).toMatch(/[ಀ-೿]/);
      expect(p.topic.q.hi).toMatch(/[ऀ-ॿ]/);
      asked.add(p.questionId!);
    }
  });
  it("replays progress after a reconnect and never repeats", () => {
    const a = replayAsked(4);
    expect(new Set(a).size).toBe(a.length);
    expect(a.length).toBe(OPENING_COVERS.length + 3);
  });
  it("presence check-in is localized and makes no inference", () => {
    for (const l of ["en", "hi", "kn"]) expect(presenceCheckIn(l).length).toBeGreaterThan(20);
    expect(presenceCheckIn("en")).not.toMatch(/sad|upset|depress|anxious/i);
  });
  it("personalises the question from the conversation and adapts to camera presence", () => {
    const p = planInterview({ asked: start() }, ["ok"], "en", 2, { awayEpisodes: 2, justReturned: true });
    expect(p.directive).toMatch(/written fresh for THIS client/);
    expect(p.directive).toMatch(/just come back/);
    expect(p.directive).toMatch(/more than once/);
    expect(p.directive).toMatch(/do not guess why/i);
  });
  it("stepping away repeatedly shortens the interview and the safety question stays direct", () => {
    const run = (away: number) => {
      const asked = start(); let n = 0;
      for (; n < 30; n++) { const p = planInterview({ asked }, ["ok"], "en", n + 1, { awayEpisodes: away, justReturned: false }); if (!p.questionId) break; asked.add(p.questionId); }
      return n;
    };
    expect(run(2)).toBeLessThanOrEqual(run(0));
    const asked = new Set<string>([...OPENING_COVERS, ...Array.from({ length: 9 }, (_, i) => `x${i}`)]);
    expect(planInterview({ asked }, ["ok"], "en", 10).directive).toMatch(/plainly and directly/);
  });

  describe("questions are framed per patient, the bank is only a guide", () => {
    it("different patients get different next topics from their own words", () => {
      const a = planInterview({ asked: start() }, ["I can't sleep at night and wake up often"], "en", 2);
      const b = planInterview({ asked: start() }, ["My exams are coming and the pressure from college is huge"], "en", 2);
      expect(a.phase!.n).toBe(6);
      expect(b.phase!.n).toBe(10);
      expect(a.questionId).not.toBe(b.questionId);
      expect(pivotPhases("skip")).toEqual([]);
    });
    it("tells the model to write its own question and treats bank questions as optional", () => {
      const p = planInterview({ asked: start() }, ["My exams are coming and the pressure is huge"], "en", 2);
      expect(p.directive).toMatch(/written fresh for THIS client/);
      expect(p.directive).toMatch(/coverage guide, not a script/);
      expect(p.directive).toMatch(/ONLY if one genuinely fits/);
      expect(p.directive).toMatch(/follow it instead/);
      expect(p.candidateIds.length).toBeGreaterThan(0);
      expect(p.candidateIds.length).toBeLessThanOrEqual(3);
    });
    it("never offers the safety question or human-only questions as optional wording, and the safety turn stays direct", () => {
      const asked = start();
      for (let i = 0; i < 16; i++) {
        const p = planInterview({ asked }, ["ok"], "en", i + 1);
        if (!p.questionId) break;
        if (p.questionId !== "P12-01") expect(p.candidateIds).not.toContain("P12-01");
        expect(p.candidateIds).not.toContain("P12-04");
        expect(p.candidateIds).not.toContain("P12-06");
        if (p.questionId === "P12-01") expect(p.directive).not.toMatch(/Optional bank questions/);
        asked.add(p.questionId);
      }
    });
    it("a patient who raises a new topic every turn is still asked the safety question once and finishes within the cap", () => {
      const lines = ["I can't sleep", "My boss is awful", "I feel lonely", "Family fights a lot", "I drink more now", "exams worry me", "ok", "ok", "ok", "ok", "ok", "ok", "ok", "ok", "ok", "ok"];
      const asked = start(); const seen: string[] = [];
      for (let i = 0; i < lines.length; i++) {
        const p = planInterview({ asked }, lines.slice(0, i + 1), "en", i + 1);
        if (!p.questionId) break;
        seen.push(p.questionId); asked.add(p.questionId);
      }
      expect(seen.filter((x) => x === "P12-01").length).toBe(1);
      expect(seen.length).toBeLessThanOrEqual(16);
      expect(new Set(seen).size).toBe(seen.length);
    });
  });
});
