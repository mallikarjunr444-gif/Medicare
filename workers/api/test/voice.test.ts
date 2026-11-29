import { afterEach, describe, expect, it, vi } from "vitest";
import type { Env } from "../src/env";
import { synthesizeSpeech, type VoiceMemory } from "../src/tts";

const env = { GEMINI_API_KEY: "k" } as unknown as Env;
const long = "ನಿಮಗೆ ತುಂಬಾ ಒತ್ತಡ ಇದೆ ಎಂದು ಕೇಳಿ ನನಗೆ ಬೇಜಾರಾಯಿತು. ಈ ಒತ್ತಡ ನಿಮ್ಮ ದೈನಂದಿನ ಜೀವನದ ಮೇಲೆ ಯಾವ ರೀತಿಯ ಪರಿಣಾಮ ಬೀರುತ್ತಿದೆ? ನಿಮ್ಮ ನಿದ್ದೆಯ ಮೇಲೆ ಪರಿಣಾಮ ಬೀರುತ್ತಿದೆಯೇ? ಇದರ ಬಗ್ಗೆ ಸ್ವಲ್ಪ ಹೇಳುವಿರಾ?";
const pcm = btoa("x".repeat(400));

function stub(geminiOk: boolean) {
  const calls: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const u = String(url);
    if (u.includes("generativelanguage")) {
      calls.push("gemini");
      return geminiOk
        ? new Response(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { data: pcm, mimeType: "audio/L16;rate=24000" } }] } }] }), { status: 200 })
        : new Response("{}", { status: 429 });
    }
    calls.push("google");
    return new Response(new Uint8Array(500), { status: 200 });
  }));
  return calls;
}
afterEach(() => vi.unstubAllGlobals());

describe("one steady voice", () => {
  it("sends the whole reply to Gemini in a single request", async () => {
    const calls = stub(true);
    const mem: VoiceMemory = { engine: null };
    const parts = await synthesizeSpeech(env, long, "kn", "dr_ananya", 9000, mem);
    expect(calls).toEqual(["gemini"]);
    expect(parts.length).toBe(1);
    expect(mem.engine).toBe("gemini");
  });
  it("when Gemini fails, the whole reply is redone by one other engine, never mixed", async () => {
    const calls = stub(false);
    const mem: VoiceMemory = { engine: null };
    const parts = await synthesizeSpeech(env, long, "kn", "dr_ananya", 9000, mem);
    expect(new Set(parts.map((p) => p.mime)).size).toBe(1);
    expect(mem.engine).toBe("google_translate");
    expect(calls[0]).toBe("gemini");
    expect(calls.filter((c) => c !== "gemini").every((c) => c === "google")).toBe(true); // a second Gemini model is tried first
  });
  it("sticks to the engine that spoke last, so the next reply sounds the same", async () => {
    const calls = stub(true); // Gemini is healthy again, but the voice must not flip back
    const mem: VoiceMemory = { engine: "google_translate" };
    await synthesizeSpeech(env, long, "kn", "dr_ananya", 9000, mem);
    expect(calls.includes("gemini")).toBe(false);
    expect(mem.engine).toBe("google_translate");
  });
  it("throws only when every engine fails so the device voice can take over", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("no", { status: 500 })));
    await expect(synthesizeSpeech(env, long, "kn", "dr_ananya", 9000, { engine: null })).rejects.toBeTruthy();
  });
});

describe("open-source Indic voice as the backup after Gemini", () => {
  const withIndic = { GEMINI_API_KEY: "k", INDIC_TTS_URL: "https://tts.example/", INDIC_TTS_API_KEY: "s" } as unknown as Env;
  it("is used when Gemini fails, with the female voice for Dr. Ananya, and then stays the voice", async () => {
    const seen: { url: string; body?: any; key?: string }[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: any) => {
      const u = String(url);
      seen.push({ url: u, body: init?.body ? JSON.parse(init.body) : undefined, key: init?.headers?.["x-api-key"] });
      if (u.includes("generativelanguage")) return new Response("{}", { status: 429 });
      return new Response(new Uint8Array(500), { status: 200 });
    }));
    const mem: VoiceMemory = { engine: null };
    const parts = await synthesizeSpeech(withIndic, long, "kn", "dr_ananya", 9000, mem);
    const call = seen.find((c) => c.url.includes("tts.example"))!;
    expect(call.url).toBe("https://tts.example/v1/tts");
    expect(call.body).toMatchObject({ language: "kn", gender: "female" });
    expect(call.key).toBe("s");
    expect(parts[0].mime).toBe("audio/wav");
    expect(mem.engine).toBe("indic_tts");
    expect(seen.some((c) => c.url.includes("translate.google"))).toBe(false);
  });
  it("uses the male voice for Dr. Smit", async () => {
    let body: any;
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: any) => {
      if (String(url).includes("generativelanguage")) return new Response("{}", { status: 500 });
      body = JSON.parse(init.body); return new Response(new Uint8Array(500), { status: 200 });
    }));
    await synthesizeSpeech(withIndic, long, "hi", "dr_arjun", 9000, { engine: null });
    expect(body.gender).toBe("male");
  });
  it("is skipped for languages without a verified voice and when no URL is configured", async () => {
    const { ttsChain } = await import("../src/tts");
    expect(ttsChain(withIndic, "en")).not.toContain("indic_tts");
    expect(ttsChain({ GEMINI_API_KEY: "k" } as any, "kn")).not.toContain("indic_tts");
    expect(ttsChain(withIndic, "kn")).toEqual(["gemini", "indic_tts", "google_translate"]);
  });
  it("falls through to Google voice if the Indic server is down", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      const u = String(url);
      if (u.includes("generativelanguage") || u.includes("tts.example")) return new Response("x", { status: 503 });
      return new Response(new Uint8Array(500), { status: 200 });
    }));
    const mem: VoiceMemory = { engine: null };
    await synthesizeSpeech(withIndic, long, "kn", "dr_ananya", 9000, mem);
    expect(mem.engine).toBe("google_translate");
  });
});
