import { describe, it, expect } from "vitest";
import { BargeInController, chooseTtsLanguage, scriptCounts } from "../../../frontend/lib/voiceTurn";

describe("language selection", () => {
  it("picks Kannada, Hindi and English from the script", () => {
    expect(chooseTtsLanguage("ನನಗೆ ಉಸಿರಾಡಲು ಕಷ್ಟ")).toBe("kn-IN");
    expect(chooseTtsLanguage("मुझे सीने में दर्द है")).toBe("hi-IN");
    expect(chooseTtsLanguage("I have chest pain")).toBe("en-IN");
  });

  it("follows a Kannada to English switch mid-conversation without a settings change", () => {
    let lang = chooseTtsLanguage("ನನಗೆ ತಲೆ ನೋವು ಇದೆ");
    expect(lang).toBe("kn-IN");
    lang = chooseTtsLanguage("Actually, it is mostly in my chest now", lang);
    expect(lang).toBe("en-IN");
  });

  it("keeps the previous language for romanised text, which cannot be told apart from English by script", () => {
    expect(chooseTtsLanguage("saans nahi aa rahi", "hi-IN")).toBe("hi-IN");
  });

  it("counts scripts for mixed text", () => {
    const c = scriptCounts("chest pain सीने में");
    expect(c.latin).toBeGreaterThan(0);
    expect(c.devanagari).toBeGreaterThan(0);
  });
});

describe("barge-in", () => {
  it("stops speech when the patient keeps talking past the threshold", () => {
    const b = new BargeInController({ minSpeechMs: 300, echoGuardMs: 400 });
    b.assistantStarted(0);
    expect(b.userSpeechDetected(1000)).toBe("none");   // onset
    expect(b.userSpeechDetected(1200)).toBe("none");   // not sustained yet
    expect(b.userSpeechDetected(1350)).toBe("stop_tts");
  });

  it("ignores echo of its own audio right after speaking starts", () => {
    const b = new BargeInController({ minSpeechMs: 0, echoGuardMs: 400 });
    b.assistantStarted(0);
    expect(b.userSpeechDetected(200)).toBe("none");
  });

  it("a short blip followed by silence does not stop the assistant", () => {
    const b = new BargeInController({ minSpeechMs: 300, echoGuardMs: 0 });
    b.assistantStarted(0);
    b.userSpeechDetected(1000);
    b.userSpeechEnded();
    expect(b.userSpeechDetected(1400)).toBe("none"); // new onset, not sustained
  });

  it("does nothing when the assistant is not speaking", () => {
    const b = new BargeInController({ minSpeechMs: 0, echoGuardMs: 0 });
    expect(b.userSpeechDetected(5000)).toBe("none");
  });

  it("stops once per assistant turn", () => {
    const b = new BargeInController({ minSpeechMs: 0, echoGuardMs: 0 });
    b.assistantStarted(0);
    expect(b.userSpeechDetected(100)).toBe("stop_tts");
    expect(b.userSpeechDetected(200)).toBe("none");
  });
});
