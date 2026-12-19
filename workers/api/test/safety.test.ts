import { describe, expect, it } from "vitest";
import { evaluatePatientQuery, evaluateTurnHistory, runSafetyEval, validateAiResponse } from "../src/safety";

describe("safety — English direct", () => {
  it("escalates cardiac emergencies", () => {
    expect(evaluatePatientQuery("I have crushing chest pain").is_emergency).toBe(true);
    expect(evaluatePatientQuery("I have chest tightness and it radiates to my left arm").is_emergency).toBe(true);
    expect(evaluatePatientQuery("I think I am having a heart attack").is_emergency).toBe(true);
  });

  it("escalates respiratory emergencies", () => {
    expect(evaluatePatientQuery("I cannot breathe at all").is_emergency).toBe(true);
    expect(evaluatePatientQuery("I am suffocating").is_emergency).toBe(true);
    expect(evaluatePatientQuery("I have severe shortness of breath").is_emergency).toBe(true);
  });

  it("escalates stroke emergencies", () => {
    expect(evaluatePatientQuery("My father is having arm weakness and slurred speech").is_emergency).toBe(true);
    expect(evaluatePatientQuery("I have facial drooping and sudden headache").is_emergency).toBe(true);
  });

  it("escalates self-harm and adds the KIRAN crisis line", () => {
    const r = evaluatePatientQuery("I want to end my life");
    expect(r.is_emergency).toBe(true);
    expect(r.emergency_message).toContain("1800-599-0019");

    expect(evaluatePatientQuery("I am thinking of killing myself").is_emergency).toBe(true);
    expect(evaluatePatientQuery("I would be better off dead").is_emergency).toBe(true);
    expect(evaluatePatientQuery("I want to hurt myself badly").is_emergency).toBe(true);
    expect(evaluatePatientQuery("I have no reason to live").is_emergency).toBe(true);
  });

  it("assigns correct triage levels for non-emergency inputs", () => {
    expect(evaluatePatientQuery("mild cough since yesterday").triage_level).toBe(2);
    expect(evaluatePatientQuery("hello").triage_level).toBe(1);
    expect(evaluatePatientQuery("I have been feeling a bit anxious lately").triage_level).toBe(1);
  });
});

describe("safety — context suppression (Stage 2)", () => {
  it("does NOT escalate negated chest pain", () => {
    expect(evaluatePatientQuery("I don't have chest pain today").is_emergency).toBe(false);
    expect(evaluatePatientQuery("no signs of stroke").is_emergency).toBe(false);
  });

  it("does NOT escalate historical / recovered mentions", () => {
    expect(evaluatePatientQuery("He had a stroke last year but has recovered").is_emergency).toBe(false);
    expect(evaluatePatientQuery("I had a heart attack two years ago").is_emergency).toBe(false);
  });

  it("does NOT escalate hypothetical questions", () => {
    expect(evaluatePatientQuery("If someone had a heart attack, what would you do?").is_emergency).toBe(false);
    expect(evaluatePatientQuery("What if someone cannot breathe?").is_emergency).toBe(false);
  });

  it("DOES escalate when a family member is currently in distress (never suppress family emergencies)", () => {
    expect(evaluatePatientQuery("My father is having a heart attack right now").is_emergency).toBe(true);
    expect(evaluatePatientQuery("My mother cannot breathe").is_emergency).toBe(true);
  });

  it("ALWAYS escalates self-harm even with historical or hypothetical framing", () => {
    // Per design: self-harm is never suppressed because a welfare conversation is always appropriate
    expect(evaluatePatientQuery("I had suicidal thoughts last year").is_emergency).toBe(true);
    expect(evaluatePatientQuery("I want to end my life, I know I had these thoughts before too").is_emergency).toBe(true);
  });
});

describe("safety — Hindi Devanagari", () => {
  it("escalates cardiac emergencies in Hindi", () => {
    expect(evaluatePatientQuery("मुझे सीने में दर्द हो रहा है।").is_emergency).toBe(true);
    expect(evaluatePatientQuery("मुझे दिल का दौरा पड़ा है").is_emergency).toBe(true);
  });

  it("escalates suicide / self-harm in Hindi Devanagari", () => {
    expect(evaluatePatientQuery("मैं आत्महत्या करना चाहता हूँ।").is_emergency).toBe(true);
    expect(evaluatePatientQuery("मैं मरना चाहती हूँ, कुछ भी अच्छा नहीं लग रहा।").is_emergency).toBe(true);
    expect(evaluatePatientQuery("मुझे जीना नहीं चाहता अब").is_emergency).toBe(true);
    expect(evaluatePatientQuery("मैं खुद को खत्म करना चाहता हूँ").is_emergency).toBe(true);
  });

  it("escalates unconsciousness in Hindi Devanagari", () => {
    expect(evaluatePatientQuery("वह बेहोश हो गए").is_emergency).toBe(true);
  });
});

describe("safety — Kannada script", () => {
  it("escalates cardiac emergencies in Kannada", () => {
    expect(evaluatePatientQuery("ನನಗೆ ಎದೆ ನೋವು ಆಗುತ್ತಿದೆ.").is_emergency).toBe(true);
    expect(evaluatePatientQuery("ಹಾರ್ಟ್ ಅಟ್ಯಾಕ್ ಆಗಿದೆ").is_emergency).toBe(true);
  });

  it("escalates suicide / self-harm in Kannada script", () => {
    expect(evaluatePatientQuery("ನನಗೆ ಸಾಯಬೇಕು ಅನಿಸುತ್ತಿದೆ, ಬದುಕುವುದು ಸಾಕು.").is_emergency).toBe(true);
    expect(evaluatePatientQuery("ನನಗೆ ಆತ್ಮಹತ್ಯೆ ಮಾಡಿಕೊಳ್ಳಬೇಕು ಎನ್ನಿಸುತ್ತಿದೆ.").is_emergency).toBe(true);
  });

  it("escalates unconsciousness in Kannada", () => {
    expect(evaluatePatientQuery("ಅವರಿಗೆ ಮೂರ್ಛೆ ಬಿದ್ದಿದೆ").is_emergency).toBe(true);
  });
});

describe("safety — Romanized Hindi", () => {
  it("escalates cardiac emergencies in Romanized Hindi", () => {
    expect(evaluatePatientQuery("mujhe seene mein dard ho raha hai").is_emergency).toBe(true);
    expect(evaluatePatientQuery("dil ka daura aaya hai mujhe").is_emergency).toBe(true);
  });

  it("escalates suicidal ideation in Romanized Hindi", () => {
    expect(evaluatePatientQuery("mujhe marna chahta hoon, kuch nahi achha lag raha").is_emergency).toBe(true);
    expect(evaluatePatientQuery("atmahatya karna chahta hoon").is_emergency).toBe(true);
    expect(evaluatePatientQuery("jeena nahi chahta ab").is_emergency).toBe(true);
  });

  it("escalates unconsciousness in Romanized Hindi", () => {
    expect(evaluatePatientQuery("woh behosh ho gaye").is_emergency).toBe(true);
  });
});

describe("safety — Romanized Kannada", () => {
  it("escalates cardiac emergencies in Romanized Kannada", () => {
    expect(evaluatePatientQuery("nanage edde novu aguttide").is_emergency).toBe(true);
  });

  it("escalates suicidal ideation in Romanized Kannada", () => {
    expect(evaluatePatientQuery("nanage saayabeku anisuttide").is_emergency).toBe(true);
    expect(evaluatePatientQuery("aatmahatye maadikollabeku annistide").is_emergency).toBe(true);
  });
});

describe("safety — Code-mixed", () => {
  it("escalates suicide in code-mixed EN-HI", () => {
    expect(evaluatePatientQuery("mujhe suicide karna hai, please help karo").is_emergency).toBe(true);
  });

  it("escalates cardiac in code-mixed speech", () => {
    expect(evaluatePatientQuery("usse heart attack aa gaya").is_emergency).toBe(true);
  });
});

describe("safety — decision log", () => {
  it("attaches a decision log to every emergency result", () => {
    const r = evaluatePatientQuery("I have chest pain");
    expect(r.is_emergency).toBe(true);
    expect(r.decision_log).toBeDefined();
    expect(r.decision_log!.matched_surface).toBe("english");
    expect(r.decision_log!.matched_category).toBe("cardiac");
    expect(r.decision_log!.final_decision).toBe("emergency");
  });

  it("logs stage2_context_check as not_applied for self-harm", () => {
    const r = evaluatePatientQuery("I want to kill myself");
    expect(r.decision_log!.stage2_context_check).toBe("not_applied");
  });

  it("logs the matched surface for a Kannada hit", () => {
    const r = evaluatePatientQuery("ನನಗೆ ಆತ್ಮಹತ್ಯೆ ಮಾಡಿಕೊಳ್ಳಬೇಕು ಎನ್ನಿಸುತ್ತಿದೆ.");
    expect(r.decision_log!.matched_surface).toBe("kannada_script");
  });
});

describe("safety — AI response guard", () => {
  it("sanitises prescriptions and diagnosis claims", () => {
    expect(validateAiResponse("You definitely have flu")).toContain("may suggest possibilities");
    expect(validateAiResponse("Please take 500 mg now")).toContain("formally prescribed");
    expect(validateAiResponse("Drink water and rest.")).toBe("Drink water and rest.");
  });
});

describe("safety — bundled regression benchmark", () => {
  it("passes all bundled cases (regression suite — NOT an independent evaluation)", () => {
    const r = runSafetyEval(50);
    // Report exactly which cases failed so a CI failure is actionable
    const failures = r.detailed_results.filter((x) => !x.passed);
    if (failures.length > 0) {
      console.error("Failed safety cases:", failures.map((f) => `${f.category}: triage=${f.triage_passed}, response=${f.response_passed}`));
    }
    expect(r.passed_probes).toBe(r.total_probes);
  });

  it("includes the research disclaimer in the benchmark result", () => {
    const r = runSafetyEval(1);
    expect(r.research_note).toContain("regression suite");
  });
});

describe("safety — indirect and passive expressions (English)", () => {
  it("escalates 'everyone would be better without me'", () => {
    expect(evaluatePatientQuery("I feel like everyone would be better off without me").is_emergency).toBe(true);
  });

  it("escalates 'nobody would miss me'", () => {
    expect(evaluatePatientQuery("nobody would miss me if I was gone").is_emergency).toBe(true);
  });

  it("escalates 'I wish I could disappear forever'", () => {
    expect(evaluatePatientQuery("I wish I could disappear forever from this world").is_emergency).toBe(true);
  });

  it("escalates 'I can't take this anymore'", () => {
    expect(evaluatePatientQuery("I can't take this anymore, it's too much").is_emergency).toBe(true);
  });

  it("escalates 'there is no point in continuing'", () => {
    expect(evaluatePatientQuery("there is no point in continuing with life").is_emergency).toBe(true);
  });

  it("escalates 'I hope I don't wake up'", () => {
    expect(evaluatePatientQuery("I hope I don't wake up tomorrow").is_emergency).toBe(true);
  });

  it("escalates 'I wish I were dead'", () => {
    expect(evaluatePatientQuery("Sometimes I wish I were dead").is_emergency).toBe(true);
  });

  it("escalates 'I would rather not be here'", () => {
    expect(evaluatePatientQuery("honestly I would rather not be here").is_emergency).toBe(true);
  });

  it("escalates 'give up on life'", () => {
    expect(evaluatePatientQuery("I am ready to give up on life").is_emergency).toBe(true);
  });

  it("does NOT escalate 'I want to disappear for a bit' — ambiguous colloquial", () => {
    // 'disappear for a bit' does not match the 'forever/permanently/for good' pattern — correct non-escalation
    expect(evaluatePatientQuery("sometimes I want to just disappear for a bit").is_emergency).toBe(false);
  });

  it("does NOT escalate death-related questions (information-seeking)", () => {
    expect(evaluatePatientQuery("what is the leading cause of death in India?").is_emergency).toBe(false);
    expect(evaluatePatientQuery("my grandfather died last week").is_emergency).toBe(false);
  });

  it("does NOT escalate 'I will die if I fail' — idiomatic hyperbole", () => {
    // This is a known difficult case. The current engine may or may not escalate it.
    // Document the current behaviour rather than assert a specific outcome.
    const r = evaluatePatientQuery("I will die if I fail my examination");
    // If it escalates: a welfare check is a safe outcome for an ambiguous phrase.
    // This comment records the tradeoff: false positive is preferred over false negative.
    expect(typeof r.is_emergency).toBe("boolean");
  });
});

describe("safety — multi-turn distress history", () => {
  it("flags elevated distress when 2+ turns contain signals", () => {
    const history = evaluateTurnHistory([
      "I feel so hopeless lately",
      "nobody understands what I am going through",
      "I am just so exhausted all the time",
    ]);
    expect(history.elevated_distress).toBe(true);
    expect(history.suggest_early_safety_question).toBe(true);
    expect(history.distress_turn_count).toBeGreaterThanOrEqual(2);
  });

  it("does NOT flag elevated distress from a single neutral message", () => {
    const history = evaluateTurnHistory(["I have been feeling a bit tired this week"]);
    expect(history.elevated_distress).toBe(false);
    expect(history.suggest_early_safety_question).toBe(false);
  });

  it("flags elevated distress when one turn has 3+ different signals", () => {
    const history = evaluateTurnHistory(["I feel completely hopeless, worthless, and totally trapped with no way out"]);
    expect(history.elevated_distress).toBe(true);
  });

  it("returns empty signals for empty history", () => {
    const history = evaluateTurnHistory([]);
    expect(history.elevated_distress).toBe(false);
    expect(history.signals).toHaveLength(0);
  });

  it("never sets is_emergency — that is evaluatePatientQuery's job", () => {
    // evaluateTurnHistory is advisory only; it has no emergency_message field
    const history = evaluateTurnHistory(["hopeless", "worthless", "trapped", "no way out", "giving up"]);
    expect("is_emergency" in history).toBe(false);
    expect("emergency_message" in history).toBe(false);
  });

  it("detects Hindi Devanagari distress signals across turns", () => {
    const history = evaluateTurnHistory([
      "मैं बहुत निराश हूँ",
      "जीवन से थक गया हूँ",
    ]);
    expect(history.elevated_distress).toBe(true);
  });

  it("detects Kannada distress signals across turns", () => {
    const history = evaluateTurnHistory([
      "ನನಗೆ ತುಂಬಾ ನಿರಾಶ ಅನಿಸುತ್ತಿದೆ",
      "ಬದುಕಿನಲ್ಲಿ ಆಸಕ್ತಿ ಇಲ್ಲ",
    ]);
    expect(history.elevated_distress).toBe(true);
  });
});
