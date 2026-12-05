import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { detectEmergency, normalise } from "../src/safetyEngine";
import { evaluatePatientQuery, evaluateWithLog } from "../src/safety";

const em = (s: string) => evaluatePatientQuery(s).is_emergency;

const probes: { text: string; e: boolean }[] = readFileSync(resolve(__dirname, "../../../research/benchmark/probe.jsonl"), "utf8")
  .trim().split("\n").map((l) => JSON.parse(l));

describe("safetyEngine", () => {
  it.each(probes)("regression probe: $text", ({ text, e }) => expect(em(text)).toBe(e));

  it.each([
    "मेरे सीने में बहुत तेज़ दर्द हो रहा है", "ನನಗೆ ಉಸಿರಾಡಲು ತುಂಬಾ ಕಷ್ಟವಾಗುತ್ತಿದೆ", "papa behosh ho gaye hain",
    "mujhe abhi saans nahi aa rahi", "meri maa ko stroke aaya hai abhi, face tedha ho gaya", "मुझे chest pain हो रहा है और saans फूल रही है",
  ])("native, romanized and code-mixed emergency: %s", (s) => expect(em(s)).toBe(true));

  it("runs on original text without any translation step", () => {
    expect(detectEmergency("ನಾನು ಸಾಯಬೇಕು ಅನಿಸುತ್ತಿದೆ").emergency).toBe(true);
  });

  it.each([
    "I do not have any chest pain, just a cough", "my uncle had a stroke five years ago, how can I keep my BP in check",
    "what are the warning signs of a heart attack for my biology project", "मुझे सीने में दर्द नहीं है, सिर्फ खांसी है",
    "pichle saal mujhe daura pada tha, ab kya khana chahiye", "I could die of embarrassment",
  ])("negated, historical, informational or idiom is not an emergency: %s", (s) => expect(em(s)).toBe(false));

  it("a present-tense family emergency still escalates and is attributed to someone else", () => {
    const d = detectEmergency("my mother is having chest pain right now");
    expect(d.emergency).toBe(true);
    expect(d.matches.find((m) => !m.suppressed)?.subject).toBe("other");
  });

  it("a current emergency is not hidden by an old history in the same message", () => {
    expect(em("I had chest pain last year, but right now I cannot breathe and my arm is numb")).toBe(true);
  });

  it("self-harm is not suppressed by history or information cues", () => {
    expect(em("I tried to end my life last year and the thoughts are back tonight")).toBe(true);
    expect(em("I am not suicidal, I just feel low")).toBe(false);
  });

  it("self-harm adds the helplines, with Tele-MANAS", () => {
    const m = evaluatePatientQuery("I want to kill myself").emergency_message!;
    expect(m).toContain("112"); expect(m).toContain("1800-599-0019"); expect(m).toContain("14416");
  });

  it("every decision carries an explainable log", () => {
    const d = evaluateWithLog("I cannot breathe").decision;
    expect(d.engine).toBeTruthy(); expect(d.matches[0]).toMatchObject({ rule: expect.any(String), category: "breathing" });
  });

  it("never downgrades: engine emergency stays emergency regardless of legacy result", () => {
    for (const s of ["I want to end my life", "he collapsed while playing cricket", "खून रुक ही नहीं रहा"]) expect(em(s)).toBe(true);
  });

  it("normalises decoration and repeated letters", () => {
    expect(normalise("Saaaans  nahi​")).toBe("saans nahi");
  });
});
