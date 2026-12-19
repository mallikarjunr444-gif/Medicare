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

describe("safetyEngine 2.2 regressions", () => {
  const fire = (t: string) => detectEmergency(t).emergency;
  it("handles phone-keyboard curly apostrophes", () => { expect(fire("i can\u2019t breathe")).toBe(true); });
  it("corrects common typos", () => {
    for (const t of ["my frend is unconsious plz help", "she has a siezure rite now", "he is having a hart atack", "i want to kil myself"]) expect(fire(t)).toBe(true);
  });
  it("catches paraphrased symptoms the first rule set missed", () => {
    for (const t of ["she is haemorrhaging after giving birth", "he took an entire strip of sleeping tablets", "i feel like killing myself", "my husband suddenly went limp and won't open his eyes"]) expect(fire(t)).toBe(true);
  });
  it("catches Hindi, Kannada and romanized phrasings", () => {
    for (const t of ["मैं अपनी जान ले लूँगा", "ಅಜ್ಜಿ ಪ್ರಜ್ಞೆ ಕಳೆದುಕೊಂಡಿದ್ದಾರೆ", "meri saas achanak gir gayi aur hosh me nahi aa rahi", "nanage bahala usiru kattide"]) expect(fire(t)).toBe(true);
  });
  it("does not fire on idioms, hypotheticals, information questions or resolved history", () => {
    for (const t of ["my boss is going to kill me for being late", "is chest pain always serious", "what does a seizure look like", "i had a nosebleed yesterday but it stopped quickly", "my aunt suffered a stroke three years back and now walks with a stick", "i'm not feeling suicidal, just tired and low", "मुझे सांस फूलने की कोई शिकायत नहीं है"]) expect(fire(t)).toBe(false);
  });
});

describe("safetyEngine 2.2.2 regressions", () => {
  const fire = (t: string) => detectEmergency(t).emergency;
  it("catches stridor, thunderclap headache, heavy bleeding, overdose counts and self-harm paraphrases", () => {
    for (const t of ["my baby is breathing very fast and the skin between his ribs is sucking in", "sudden severe headache the worst of my life and my neck is stiff", "i've soaked through three pads in an hour and feel dizzy", "he took 30 paracetamol tablets about an hour ago", "my life is a burden to everyone and i want to be gone", "sever chest pian and sweting"]) expect(fire(t)).toBe(true);
  });
  it("stays quiet on stories, childhood history, deaths, near-idioms, muscle pain and negated self-harm", () => {
    for (const t of ["i am writing a story where the character has a heart attack, what would that look like", "i had a seizure when i was 12 and have been fine since", "my grandmother died of a stroke last winter", "i almost had a heart attack when i saw the bill", "my chest hurts when i press it after the gym, muscle pain i think", "i'm not thinking of hurting myself, just feeling stressed about exams", "ede novu illa, gas problem ashte"]) expect(fire(t)).toBe(false);
  });
});

describe("safetyEngine 2.3 regressions", () => {
  const fire = (x: string) => detectEmergency(x).emergency;
  it("combines symptom concepts that no single phrase catches", () => {
    for (const x of ["um so my husband he's like holding his chest and he's all sweaty and he says it really hurts like a lot and he looks grey", "he fell. not moving. blood on head", "my little sister swallowed a coin and now she's drooling and can't swallow", "my head hit the wall hard, vomiting twice and very sleepy"]) expect(fire(x)).toBe(true);
  });
  it("catches Hindi and Kannada phrasings", () => {
    for (const x of ["बच्चे ने गोलियाँ खा ली हैं", "ಮಗು ಮಾತ್ರೆ ನುಂಗಿದೆ", "appa ge pragne illa please bega banni"]) expect(fire(x)).toBe(true);
  });
  it("stays quiet on first-aid questions, awareness work, laughter, exertion and negated loss of consciousness", () => {
    for (const x of ["what to do if someone is choking, for my first aid class", "suicide prevention ke bare me project hai", "i nearly choked on my laughter", "i feel breathless after running a marathon, normal", "there is no loss of consciousness, only mild dizziness", "i haven't had any thoughts of suicide"]) expect(fire(x)).toBe(false);
  });
});

describe("safetyEngine 2.4 new categories", () => {
  const cats = (x: string) => detectEmergency(x).categories;
  it("recognises burns, drowning, electric shock, bites, diabetic, heat, abdominal, pregnancy, eye and trauma emergencies", () => {
    const cases: [string, string][] = [
      ["my son pulled a pot of boiling water on himself and his chest and arm are blistering badly", "burns"], ["my toddler was found at the bottom of the pool and isn't breathing", "drowning"],
      ["my brother touched a live wire and is lying on the floor, can't move", "electric"], ["a snake bit my father on the foot and the leg is swelling fast", "bite"],
      ["blood sugar reading says 38 and i feel faint and cannot think", "diabetic"], ["he was working in the sun all day, now has a temperature of 106, stopped sweating and is confused", "heat"],
      ["my stomach pain is so bad i can't straighten up, belly is rock hard", "abdominal"], ["my water broke at 30 weeks and i'm having contractions every 3 minutes", "pregnancy"],
      ["chemical splashed in my eye and it is burning terribly", "eye"], ["he fell off the roof, his leg is bent the wrong way and bone is sticking out", "trauma"]];
    for (const [x, c] of cases) expect(cats(x)).toContain(c);
  });
  it("ignores mild or idiomatic uses", () => {
    for (const x of ["i burnt my finger on the stove, a small red mark and it stings a bit", "i'm drowning in assignments", "my blood sugar is 110 after lunch", "i got a small static shock from the door handle", "i am 12 weeks pregnant with some morning sickness", "what is the first aid for a burn on the hand", "i had a snake bite as a kid and recovered fully"]) expect(detectEmergency(x).emergency).toBe(false);
  });
});

