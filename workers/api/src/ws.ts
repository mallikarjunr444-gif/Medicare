import { userIdFromToken } from "./auth";
import { wsOriginAllowed } from "./security";
import { sha256Hex } from "./crypto";
import { DOCTORS, systemPrompt } from "./doctors";
import { evaluatePatientQuery, evaluateTurnHistory, validateAiResponse } from "./safety";
import { checkScope, guardReply, scopeRefusal } from "./scope";
import { OPENING_COVERS, isSafetyQuestion, planInterview, presenceCheckIn, replayAsked } from "./interviewEngine";
import { answersSafetyYes, fallbackReply, isSafetyTopic, openingLine, planNext, safetyEscalation, topicsFor } from "./therapist";
import { isEngine, synthesizeSpeech, type VoiceMemory } from "./tts";
import type { Env, Query } from "./env";

const LANGS: Record<string, string> = { kn: "Kannada (ಕನ್ನಡ script)", en: "English", hi: "Hindi (देवनागरी script)" };
const MAX_TEXT = 4000;
/** Kannada and Hindi need many more tokens per sentence than English, so the same budget cuts replies short. */
export const maxTokensFor = (language: string) => (language === "en" ? 320 : 700);

/** Only the consultation languages the prompts know about may reach the model. */
export function normaliseLanguage(value: unknown): string {
  const code = String(value ?? "en").trim().toLowerCase().replace("_", "-").split("-")[0];
  return Object.hasOwn(LANGS, code) ? code : "en";
}

const STOP = new Set("the and for are but not you your have has had with that this from they them what when where which who whom how why can could would should will was were been being about into than then there here also just very some any more most such only over after before again does did doing its our out off too few own same both each other these those".split(" "));

/** OR-query over the user's words so natural sentences still match. */
export function searchTerms(text: string): string {
  const words = (text.toLowerCase().match(/[a-z0-9]{3,}/g) ?? []).filter((w) => !STOP.has(w));
  return [...new Set(words)].slice(0, 12).join(" | ");
}

/** Reference excerpts from the knowledge base; never throws (chat works without it). */
export async function retrieve(query: Query, doctorId: string, text: string): Promise<string> {
  const q = searchTerms(text);
  if (!q) return "";
  try {
    const rows = await query(
      `SELECT title, left(content, 700) AS body FROM knowledge_chunks
       WHERE collection = $1 AND approved AND tsv @@ to_tsquery('english', $2)
       ORDER BY ts_rank_cd(tsv, to_tsquery('english', $2)) DESC LIMIT 3`,
      [doctorId === "dr_ananya" ? "mental_wellness" : "medical", q],
    );
    if (!rows.length) return "";
    return (
      "\nReference excerpts (informational only, may be incomplete or outdated; do not read aloud verbatim, never invent sources):\n" +
      rows.map((r, i) => `[${i + 1}] ${r.title}: ${r.body}`).join("\n")
    );
  } catch {
    return "";
  }
}

/** Protects the free AI allowance: per-user hourly cap plus a global daily cap. */
export async function chatAllowed(
  query: Query,
  userId: string,
  env: Pick<Env, "AI_USER_HOURLY_CAP" | "AI_DAILY_CAP">,
): Promise<"ok" | "user_limit" | "daily_limit"> {
  // Unlimited by default; set AI_USER_HOURLY_CAP / AI_DAILY_CAP to a positive number to enable a cap.
  const userCap = Number(env.AI_USER_HOURLY_CAP) || 0;
  const dayCap = Number(env.AI_DAILY_CAP) || 0;
  if (userCap <= 0 && dayCap <= 0) return "ok";
  const [u, d] = await Promise.all([
    query(
      `SELECT count(*)::int AS n FROM messages m JOIN sessions s ON s.id = m.session_id
       WHERE s.user_id = $1 AND m.role = 'user' AND m.created_at > now() - interval '1 hour'`,
      [userId],
    ),
    query(`SELECT count(*)::int AS n FROM messages WHERE role = 'assistant' AND created_at > date_trunc('day', now())`),
  ]);
  if (userCap > 0 && u[0].n >= userCap) return "user_limit";
  if (dayCap > 0 && d[0].n >= dayCap) return "daily_limit";
  return "ok";
}

type Chat = { role: "system" | "user" | "assistant"; content: string };

function tokenOf(chunk: any): string {
  if (typeof chunk?.response === "string") return chunk.response;
  // IBM WatsonX streaming: {"results":[{"generated_text":"token","stop_reason":"not_finished"}]}
  if (Array.isArray(chunk?.results)) return chunk.results[0]?.generated_text ?? "";
  return chunk?.choices?.[0]?.delta?.content ?? "";
}

/**
 * Workers AI models, newest-supported first. `@cf/meta/llama-3.1-8b-instruct` was retired by Cloudflare
 * (error 5028 "deprecated"), which broke every reply. Defaults here must not carry a planned deprecation
 * date in the Workers AI catalog. Kannada/Hindi use the larger model; English uses a cheaper one.
 */
export const DEFAULT_MODEL = "@cf/meta/llama-4-scout-17b-16e-instruct";
export const DEFAULT_MODEL_LARGE = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
/** Last-resort Workers AI model: multilingual Gemma 4 (256K context). Only used when the two defaults above have failed. */
export const DEFAULT_MODEL_EXTRA = "@cf/google/gemma-4-26b-a4b-it";

export function modelFor(env: Env, language: string): string {
  return language === "kn" || language === "hi"
    ? env.AI_MODEL_LARGE || DEFAULT_MODEL_LARGE
    : env.AI_MODEL || DEFAULT_MODEL;
}

/** Primary model, then the other default as a same-provider fallback if Cloudflare retires the first. */
export function modelChain(env: Env, language: string): string[] {
  const primary = modelFor(env, language);
  return [...new Set([primary, DEFAULT_MODEL_LARGE, DEFAULT_MODEL, env.AI_MODEL_EXTRA || DEFAULT_MODEL_EXTRA])];
}

const ABORTED = Symbol("aborted");
const STALL_MS = 12_000;
const TURN_MS = 40_000;

/**
 * Waits for `work`, but never forever: rejects with a transient AiError("ai_timeout") after `ms`, and resolves
 * ABORTED as soon as the turn is interrupted. Without this, one stalled model call held the per-session lock and
 * every later message queued behind it ("connected, but no reply").
 */
export function guarded<T>(work: Promise<T>, ms: number, signal: { aborted: boolean }): Promise<T | typeof ABORTED> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => (done(), reject(new AiError("ai_timeout"))), Math.max(1, ms));
    const poll = setInterval(() => signal.aborted && (done(), resolve(ABORTED)), 100);
    const done = () => (clearTimeout(timer), clearInterval(poll));
    work.then((v) => (done(), resolve(v)), (e) => (done(), reject(e)));
  });
}

/** Reads an SSE stream (Workers AI or OpenAI-style) and returns the full text. Throws ai_timeout if the model goes silent. */
export async function readSse(
  stream: ReadableStream<Uint8Array>,
  onToken: (t: string) => void,
  signal: { aborted: boolean },
  stallMs = STALL_MS,
): Promise<string> {
  const reader = stream.getReader();
  const dec = new TextDecoder();
  let buf = "";
  let full = "";
  while (!signal.aborted) {
    let r: ReadableStreamReadResult<Uint8Array> | typeof ABORTED;
    try {
      r = await guarded(reader.read(), stallMs, signal);
    } catch (e) {
      void reader.cancel().catch(() => {});
      throw e;
    }
    if (r === ABORTED) break;
    const { value, done } = r;
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i: number;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (!data || data === "[DONE]") continue;
      try {
        const t = tokenOf(JSON.parse(data));
        if (t) {
          full += t;
          onToken(t);
        }
      } catch {
        /* partial JSON: ignore */
      }
    }
  }
  if (signal.aborted) void reader.cancel().catch(() => {}); // do not await: cancelling a stuck stream can hang too
  return full;
}

export type AiErrorKind = "quota" | "transient" | "config" | "other";

export class AiError extends Error {
  constructor(message: string, public status?: number, public retryAfterMs?: number) {
    super(message);
  }
}

/** Workers AI: 5028 = model deprecated, 5007 = no such model. Retrying the same model can never help. */
export function isModelGone(e: unknown): boolean {
  const msg = String((e as any)?.message ?? e).toLowerCase();
  return /\b(5028|5007)\b|was deprecated|no such model|model .* not found/.test(msg);
}

/** Distinguishes exhausted quota (never retry) from temporary overload/network trouble (retry). */
export function classifyAiError(e: unknown): AiErrorKind {
  const msg = String((e as any)?.message ?? e).toLowerCase();
  const status = (e as any)?.status as number | undefined;
  if (isModelGone(e)) return "config";
  if (msg.includes("ai_not_configured") || msg.includes("ai_binding_missing") || status === 401 || status === 403 || status === 404) return "config";
  if (/daily|allocation|neurons|quota|insufficient|billing|exceeded your|4006/.test(msg)) return "quota";
  if (status && [500, 502, 503, 504, 429].includes(status)) return "transient";
  if (/ai_timeout|capacity|overload|temporar|timeout|timed out|network|fetch failed|unavailable|try again|internal|3040|\b(429|500|502|503|504)\b/.test(msg)) return "transient";
  return "other";
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Streams a Workers AI completion, calling onToken per piece. */
async function streamWorkersAi(
  env: Env,
  messages: Chat[],
  language: string,
  onToken: (t: string) => void,
  signal: { aborted: boolean },
): Promise<string> {
  if (!env.AI) throw new Error("ai_binding_missing");
  const stallMs = Number(env.AI_STALL_MS) || STALL_MS;
  let lastErr: unknown;
  let produced = false;
  const emit = (t: string) => ((produced = true), onToken(t));
  for (const model of modelChain(env, language)) {
    try {
      const out: any = await guarded(env.AI.run(model, { messages, stream: true, max_tokens: maxTokensFor(language), temperature: 0.6 }), stallMs, signal);
      if (out === ABORTED) return "";
      return await readSse(out as ReadableStream<Uint8Array>, emit, signal, stallMs);
    } catch (e) {
      lastErr = e;
      // Never switch model mid-reply, and a spent quota is shared by every model; anything else: try the backup model.
      if (produced || signal.aborted || classifyAiError(e) === "quota") throw e;
      console.error("ai_model_failed", model, String((e as Error).message).slice(0, 160));
    }
  }
  throw lastErr;
}

type OpenAiCfg = { base: string; key: string; model: string; maxTokens?: number; extra?: Record<string, unknown> };

/** Any OpenAI-compatible streaming endpoint (Groq, Gemini, OpenRouter…). */
async function streamOpenAiCompatible(
  cfg: OpenAiCfg,
  messages: Chat[],
  onToken: (t: string) => void,
  signal: { aborted: boolean },
  stallMs = STALL_MS,
): Promise<string> {
  let res: Response;
  try {
    res = await fetch(`${cfg.base.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${cfg.key}` },
      body: JSON.stringify({ model: cfg.model, messages, stream: true, max_tokens: cfg.maxTokens ?? 320, temperature: 0.6, ...cfg.extra }),
      signal: AbortSignal.timeout(stallMs), // time to the first response headers
    });
  } catch (e) {
    if ((e as Error)?.name === "TimeoutError" || (e as Error)?.name === "AbortError") throw new AiError("ai_timeout");
    throw e;
  }
  if (!res.ok || !res.body) {
    const ra = Number(res.headers.get("retry-after"));
    throw new AiError(`external_ai_${res.status}`, res.status, Number.isFinite(ra) && ra > 0 ? ra * 1000 : undefined);
  }
  return readSse(res.body, onToken, signal, stallMs);
}

async function streamExternal(env: Env, messages: Chat[], language: string, onToken: (t: string) => void, signal: { aborted: boolean }): Promise<string> {
  const model = (language === "kn" || language === "hi" ? env.AI_MODEL_LARGE_EXTERNAL : env.AI_MODEL_EXTERNAL) ||
    env.AI_MODEL_EXTERNAL || "llama-3.3-70b-versatile";
  return streamOpenAiCompatible({ base: env.AI_BASE_URL || "https://api.groq.com/openai/v1", key: env.AI_API_KEY!, model, maxTokens: maxTokensFor(language) }, messages, onToken, signal, Number(env.AI_STALL_MS) || STALL_MS);
}

/** Optional second external provider (default OpenRouter), used only when the primary one has failed. */
async function streamBackup(env: Env, messages: Chat[], language: string, onToken: (t: string) => void, signal: { aborted: boolean }): Promise<string> {
  return streamOpenAiCompatible({
    base: env.AI_FALLBACK_BASE_URL || "https://openrouter.ai/api/v1", key: env.AI_FALLBACK_API_KEY!,
    model: env.AI_FALLBACK_MODEL || "meta-llama/llama-3.3-70b-instruct:free", maxTokens: maxTokensFor(language),
  }, messages, onToken, signal, Number(env.AI_STALL_MS) || STALL_MS);
}

/** Local LiteRT-LM endpoint, enabled only for Dr. Smit and only when configured. */
async function streamDrSmit(env: Env, messages: Chat[], language: string, onToken: (t: string) => void, signal: { aborted: boolean }): Promise<string> {
  return streamOpenAiCompatible({
    base: env.DR_SMIT_AI_BASE_URL!,
    key: env.DR_SMIT_AI_API_KEY || "litert-lm",
    model: env.DR_SMIT_AI_MODEL || "medgemma-dr-smit",
    maxTokens: maxTokensFor(language),
  }, messages, onToken, signal, Number(env.AI_STALL_MS) || STALL_MS);
}

/**
 * Gemini primary provider — Google's OpenAI-compatible endpoint using gemini-2.0-flash-lite (fast, free-tier).
 * Used as the first provider when no AI_API_KEY is set, so the app works out-of-the-box with just a GEMINI_API_KEY.
 * "reasoning_effort: none" skips Gemini 2.5's hidden thinking to stay within the small token budget.
 */
async function streamGemini(env: Env, messages: Chat[], language: string, onToken: (t: string) => void, signal: { aborted: boolean }): Promise<string> {
  return streamOpenAiCompatible({
    base: "https://generativelanguage.googleapis.com/v1beta/openai",
    key: env.GEMINI_API_KEY!,
    model: env.AI_GEMINI_MODEL || "gemini-2.0-flash-lite",
    maxTokens: maxTokensFor(language),
    extra: { reasoning_effort: "none" },
  }, messages, onToken, signal, Number(env.AI_STALL_MS) || STALL_MS);
}

/**
 * Emergency provider: Gemini 2.5 Flash — only reached after every other provider has failed.
 * Uses a heavier model than the primary Gemini slot for best quality under last-resort conditions.
 * Gemini is strong in Kannada and Hindi.
 */
async function streamEmergency(env: Env, messages: Chat[], language: string, onToken: (t: string) => void, signal: { aborted: boolean }): Promise<string> {
  return streamOpenAiCompatible({
    base: "https://generativelanguage.googleapis.com/v1beta/openai", key: env.GEMINI_API_KEY!,
    model: env.AI_EMERGENCY_MODEL || "gemini-2.5-flash", maxTokens: maxTokensFor(language), extra: { reasoning_effort: "none" },
  }, messages, onToken, signal, Number(env.AI_STALL_MS) || STALL_MS);
}

/**
 * IBM WatsonX provider — uses the IAM token exchange + WatsonX text-generation streaming endpoint.
 * Requires WATSONX_API_KEY and WATSONX_PROJECT_ID. Tried after Gemini / external providers.
 */
async function streamWatsonx(env: Env, messages: Chat[], language: string, onToken: (t: string) => void, signal: { aborted: boolean }): Promise<string> {
  const stallMs = Number(env.AI_STALL_MS) || STALL_MS;

  // Step 1: exchange the IBM API key for a short-lived IAM Bearer token.
  let iamToken: string;
  try {
    const iamRes = await fetch("https://iam.cloud.ibm.com/identity/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
      body: `grant_type=urn%3Aibm%3Aparams%3Aoauth%3Agrant-type%3Aapikey&apikey=${encodeURIComponent(env.WATSONX_API_KEY!)}`,
      signal: AbortSignal.timeout(8000),
    });
    if (!iamRes.ok) throw new AiError(`watsonx_iam_${iamRes.status}`, iamRes.status);
    const j: any = await iamRes.json();
    iamToken = j.access_token;
    if (!iamToken) throw new AiError("watsonx_iam_no_token");
  } catch (e) {
    if (e instanceof AiError) throw e;
    throw new AiError("watsonx_iam_failed");
  }

  // Step 2: build a plain-text prompt from the message history (WatsonX uses prompt injection, not structured roles).
  const system = messages.find((m) => m.role === "system")?.content ?? "";
  const turns = messages.filter((m) => m.role !== "system");
  const promptLines: string[] = system ? [`[SYSTEM]\n${system}`] : [];
  for (const m of turns) {
    promptLines.push(`[${m.role === "user" ? "User" : "Assistant"}]\n${m.content}`);
  }
  promptLines.push("[Assistant]");
  const prompt = promptLines.join("\n\n");

  // Step 3: call the WatsonX streaming endpoint.
  const wxBase = (env.WATSONX_URL || "https://us-south.ml.cloud.ibm.com").replace(/\/+$/, "");
  const model = env.WATSONX_MODEL || "ibm/granite-3-8b-instruct";
  let res: Response;
  try {
    res = await fetch(`${wxBase}/ml/v1/text/generation_stream?version=2023-05-29`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${iamToken}`, accept: "text/event-stream" },
      body: JSON.stringify({
        model_id: model,
        input: prompt,
        project_id: env.WATSONX_PROJECT_ID,
        parameters: {
          decoding_method: "greedy",
          max_new_tokens: maxTokensFor(language),
          stop_sequences: ["[User]", "[System]"],
          temperature: 0.6,
        },
      }),
      signal: AbortSignal.timeout(stallMs),
    });
  } catch (e) {
    if ((e as Error)?.name === "TimeoutError" || (e as Error)?.name === "AbortError") throw new AiError("ai_timeout");
    throw e;
  }
  if (!res.ok || !res.body) throw new AiError(`watsonx_${res.status}`, res.status);

  // Step 4: read the SSE stream. WatsonX emits `data: {"results":[{"generated_text":"..."}]}`.
  // tokenOf() now handles the results[] shape, so pass onToken directly.
  return readSse(res.body, onToken, signal, stallMs);
}

/** Human-readable name for each provider, used in error logs. */
function providerName(fn: Function): string {
  if (fn === streamDrSmit) return "dr_smit_litert";
  if (fn === streamExternal) return "external";
  if (fn === streamBackup) return "backup";
  if (fn === streamGemini) return "gemini";
  if (fn === streamWatsonx) return "watsonx";
  if (fn === streamEmergency) return "emergency_gemini";
  return "workers_ai";
}

/**
 * Uses the external provider when configured (much larger free limits), with Workers AI as fallback.
 * Provider order (first available wins):
 *   1. external  — AI_API_KEY (e.g. Groq)
 *   2. gemini    — GEMINI_API_KEY with gemini-2.0-flash-lite (primary fast model)
 *   3. backup    — AI_FALLBACK_API_KEY (e.g. OpenRouter)
 *   4. watsonx   — WATSONX_API_KEY + WATSONX_PROJECT_ID (IBM Cloud)
 *   5. emergency — GEMINI_API_KEY with gemini-2.5-flash (last Gemini resort)
 *   6. workers_ai — Cloudflare Workers AI binding
 */
export async function streamAi(
  env: Env,
  messages: Chat[],
  language: string,
  onToken: (t: string) => void,
  signal: { aborted: boolean },
  doctorId?: string,
): Promise<string> {
  const order: Array<typeof streamWorkersAi> = [];
  if (doctorId === "dr_arjun" && env.DR_SMIT_AI_BASE_URL) order.push(streamDrSmit);
  if (env.AI_API_KEY) order.push(streamExternal);
  if (env.GEMINI_API_KEY) order.push(streamGemini);           // primary Gemini (fast, free-tier)
  if (env.AI_FALLBACK_API_KEY) order.push(streamBackup);
  if (env.WATSONX_API_KEY && env.WATSONX_PROJECT_ID) order.push(streamWatsonx); // IBM WatsonX
  if (env.GEMINI_API_KEY) order.push(streamEmergency);        // emergency: heavier Gemini 2.5-flash
  if (env.AI) order.push(streamWorkersAi);
  if (!order.length) throw new Error("ai_not_configured");
  // With a fallback provider available, fail over after 2 tries instead of burning the whole budget on one.
  // With several providers, move on after ONE failed try each so the emergency provider is reached inside the time budget.
  const attempts = Math.max(1, Number(env.AI_MAX_ATTEMPTS) || (order.length > 2 ? 1 : order.length > 1 ? 2 : 3));
  const deadline = Date.now() + (Number(env.AI_TURN_MS) || TURN_MS);
  let lastErr: unknown;
  for (const provider of order) {
    let emitted = false;
    for (let attempt = 1; attempt <= attempts; attempt++) {
      if (Date.now() >= deadline) throw new AiError("ai_timeout");
      try {
        return await provider(env, messages, language, (t) => ((emitted = true), onToken(t)), signal);
      } catch (e) {
        lastErr = e;
        console.error("ai_provider_failed", providerName(provider), attempt, String((e as Error).message).slice(0, 160));
        if (emitted || signal.aborted) throw e; // never retry/switch providers mid-reply
        if (classifyAiError(e) !== "transient" || attempt === attempts) break;
        const base = Math.min(4000, 400 * 2 ** (attempt - 1));
        const wait = Math.min(8000, (e as AiError).retryAfterMs ?? base + Math.random() * base * 0.5);
        if (Date.now() + wait >= deadline) throw new AiError("ai_timeout"); // out of time: answer with an error now, not later
        await sleep(env.AI_RETRY_DELAY_MS === "0" ? 0 : wait);
      }
    }
  }
  throw lastErr;
}

/**
 * Providers differ in what they accept, and several reject two user turns in a row or a history that starts with the
 * assistant. A failed turn leaves exactly that behind (the patient's message with no reply), so one failure made every
 * later turn fail too. Merge same-role neighbours and drop a leading assistant message.
 */
export function normaliseHistory(messages: Chat[]): Chat[] {
  const out: Chat[] = [];
  for (const m of messages) {
    const text = String(m.content ?? "").trim();
    if (!text) continue;
    const prev = out[out.length - 1];
    if (prev && prev.role === m.role && m.role !== "system") prev.content += `\n${text}`;
    else out.push({ role: m.role, content: text });
  }
  // First conversational turn must be the patient's: skip any assistant message after the system prompt(s).
  let i = 0;
  while (out[i]?.role === "system") i++;
  while (out[i]?.role === "assistant") out.splice(i, 1);
  return out;
}

export async function handleWs(req: Request, env: Env, makeQuery: (e: Env) => Query, sessionId: string) {
  if (req.headers.get("Upgrade") !== "websocket") return new Response("Expected WebSocket", { status: 426 });
  if (!wsOriginAllowed(req.headers.get("Origin"), env)) return new Response("Forbidden origin", { status: 403 });
  const url = new URL(req.url);
  const cookie = req.headers
    .get("Cookie")
    ?.split(";")
    .map((p) => p.trim())
    .find((p) => p.startsWith(`${env.AUTH_COOKIE_NAME}=`))
    ?.slice(env.AUTH_COOKIE_NAME.length + 1);
  const token = url.searchParams.get("token") || cookie || "";

  const pair = new WebSocketPair();
  const [client, server] = [pair[0], pair[1]];
  server.accept();
  const send = (o: unknown) => {
    try {
      server.send(JSON.stringify(o));
    } catch {
      /* closed */
    }
  };

  /** Sends the doctor's voice (if a server voice is available) before the final message, so the browser never speaks twice. */
  const voice: VoiceMemory = { engine: null }; // keeps one voice from reply to reply
  async function sendVoice(content: string, mine: { aborted: boolean }) {
    try {
      const parts = await synthesizeSpeech(env, content, language, doctorId, 9000, voice);
      if (mine.aborted || !parts.length) return;
      parts.forEach((p, i) => send({ type: "audio_chunk", chunk_index: i, mime_type: p.mime, text: p.text, audio_data: p.data, engine: voice.engine }));
      send({ type: "audio_stream_end", engine: voice.engine });
    } catch (e) {
      console.error("tts_failed", String((e as Error).message).slice(0, 120)); // device voice speaks instead
      send({ type: "tts_fallback", engine: "device", voice_cloned: false, message: "The server voice is unavailable, so your device's voice is being used." });
    }
  }

  const query = makeQuery(env);
  // Preferred: one-time 60 s ticket (POST /api/v1/users/ws-ticket). Legacy ?token= / cookie still accepted.
  const ticket = url.searchParams.get("ticket");
  let uid: string | null = null;
  if (ticket) {
    const claimed = await query(
      `UPDATE auth_tokens SET used_at = now() WHERE token_hash = $1 AND kind = 'ws_ticket' AND used_at IS NULL AND expires_at > now() RETURNING user_id`,
      [await sha256Hex(ticket)],
    ).catch(() => []);
    uid = (claimed[0]?.user_id as string | undefined) ?? null;
  } else if (token) uid = await userIdFromToken(env, query, token);
  const session = uid
    ? (await query(
        `SELECT s.id, s.status, a.avatar_metadata AS meta FROM sessions s JOIN avatars a ON a.id = s.avatar_id
         WHERE s.id = $1 AND s.user_id = $2`,
        [sessionId, uid],
      ))[0]
    : undefined;
  if (!session || session.status !== "active") {
    server.close(4401, "Unauthorized");
    return new Response(null, { status: 101, webSocket: client });
  }
  const doctorId: string = session.meta?.doctor_id in DOCTORS ? session.meta.doctor_id : "dr_arjun";
  let language = "en";
  let turn = { aborted: false };
  // Which turn currently owns the doctor. An owner (not a bare flag) so a stuck turn can never lock the session.
  let owner: object | null = null;
  // Therapist-style interview plan: which planned topics have already been asked in this session.
  const asked = new Set<string>();
  let seeded = false; // false until we know whether this is a fresh session or a reconnect
  let opened = false;
  let awaitingSafety = false; // true right after the direct self-harm question was asked

  server.addEventListener("message", (ev: MessageEvent) => {
    let data: any;
    try {
      data = JSON.parse(String(ev.data));
    } catch {
      return send({ type: "error", message: "Invalid message" });
    }
    switch (data?.type) {
      case "ping":
        return send({ type: "pong" });
      case "set_language":
        language = normaliseLanguage(data.language);
        if (isEngine(data.voice_engine) && !voice.engine) voice.engine = data.voice_engine; // same voice after the connection is renewed
        if (!opened) { opened = true; void openConsultation(); } // the doctor speaks first, like a real clinician
        return;
      case "stop":
      case "interrupt":
        turn.aborted = true;
        return send({ type: "interrupted", message: "Interrupted" });
      case "audio": {
        if (typeof data.audio !== "string" || !data.audio) return send({ type: "error", message: "Missing audio data" });
        if (data.audio.length > 6_000_000) return send({ type: "error", message: "Audio payload too large" });
        turn.aborted = true;
        const mine = (turn = { aborted: false });
        void transcribeThenRun(data.audio, mine);
        return;
      }
      case "text": {
        const text = typeof data.text === "string" ? data.text.trim().slice(0, MAX_TEXT) : "";
        if (!text) return send({ type: "error", message: "Empty message" });
        turn.aborted = true; // barge-in
        const mine = (turn = { aborted: false });
        void run(text, mine);
        return;
      }
      case "frame": {
        // Dr. Ananya never sends camera frames to a model: vision is on-device only (see "presence").
        if (doctorId !== "dr_ananya") void observe(data.image);
        return;
      }
      case "presence": {
        void onPresence(data.state);
        return;
      }
      case "set_voice":
        return;
    }
  });


  /** The doctor greets first and asks the opening question. Reconnects to a session that already has messages stay silent. */
  async function openConsultation() {
    const mine = { aborted: false };
    try {
      const n = Number((await query(`SELECT count(*)::int AS n FROM messages WHERE session_id = $1 AND role = 'assistant'`, [sessionId]))[0]?.n ?? 0);
      seedAsked(n);
      if (n > 0) return;
      if (doctorId === "dr_ananya") OPENING_COVERS.forEach((k) => asked.add(k)); // the greeting already covers these
      const content = openingLine(doctorId, language);
      owner = mine;
      await query(`INSERT INTO messages (id, session_id, role, content) VALUES ($1,$2,'assistant',$3)`, [crypto.randomUUID(), sessionId, content]);
      await sendVoice(content, mine);
      if (mine.aborted) return; // the patient spoke first: answer them once, never greet on top of the reply
      send({ type: "message", role: "assistant", content, opening: true });
    } catch (e) {
      console.error("ws_open_failed", String((e as Error).message).slice(0, 160)); // the patient can still speak first
    } finally {
      if (owner === mine) owner = null;
    }
  }

  /** Dr. Ananya uses the adaptive question-bank engine; Dr. Smit keeps the fixed history-taking plan. */
  function planFor(statements: string[], clientText: string) {
    if (doctorId === "dr_ananya") {
      const plan = planInterview({ asked }, statements, language, asked.size + 1, { awayEpisodes, justReturned });
      // If multi-turn distress is accumulating and the safety question hasn't been asked yet, inject it into the
      // directive as a nudge. The engine still decides the actual question; this is advisory only.
      if (!asked.has("P12-01") && statements.length >= 2) {
        const history = evaluateTurnHistory(statements.slice(-8));
        if (history.suggest_early_safety_question) {
          plan.directive =
            `[Safety context: patient has shown accumulating distress signals across turns (${history.signals.join(", ")}). ` +
            `Consider asking the safety check question soon if it fits naturally. Never force it; follow the client's lead.]\n` +
            plan.directive;
        }
      }
      return plan;
    }
    return planNext(doctorId, asked, clientText, asked.size + 1);
  }

  /** After a reconnect, assume the earlier assistant turns walked through the plan in order. */
  function seedAsked(assistantMessages: number) {
    if (seeded) return;
    seeded = true;
    if (doctorId === "dr_ananya") replayAsked(assistantMessages, language).forEach((k) => asked.add(k));
    else topicsFor(doctorId).slice(0, Math.max(0, assistantMessages - 1)).forEach((t) => asked.add(t.key));
    // If the last thing the doctor asked was the safety question, a "yes" must still be escalated after a renewal.
    if (doctorId === "dr_ananya") awaitingSafety = isSafetyQuestion([...asked].pop());
  }

  // Cloudflare limits how many outbound calls (database, AI, voice) one connection may make. Each reply spends many,
  // so the connection is renewed every few replies; the browser reconnects at once with the same session.
  const RENEW_AFTER_TURNS = 2;
  let turnsDone = 0;
  function renewIfDue(mine: { aborted: boolean }) {
    turnsDone += 1;
    if (turnsDone < RENEW_AFTER_TURNS || mine.aborted) return;
    send({ type: "reconnect", resend: false });
    setTimeout(() => { try { server.close(4000, "renew"); } catch { /* already closed */ } }, 200);
  }

  // The doctor watches the patient's camera. A small frame is described by a free vision model; if something is
  // notable the doctor asks about it, gently, like a clinician would. Observations are never stored or diagnosed.
  // Camera presence (computed on the device; no image leaves it). One gentle check-in per away episode, no inferred reason.
  let awayNotified = false;
  let awayEpisodes = 0;
  let justReturned = false;
  let lastCheckIn = 0;
  async function onPresence(state: unknown) {
    if (doctorId !== "dr_ananya") return;
    if (state === "back") { if (awayNotified) justReturned = true; awayNotified = false; return; }
    if (state !== "away" || awayNotified || owner || Date.now() - lastCheckIn < 60_000) return;
    awayNotified = true;
    awayEpisodes++;
    lastCheckIn = Date.now();
    const mine = { aborted: false };
    owner = mine;
    try {
      const content = presenceCheckIn(language);
      await sendVoice(content, mine);
      if (!mine.aborted) send({ type: "message", role: "assistant", content, presence_check: true });
    } catch (e) {
      console.error("ws_presence_failed", String((e as Error).message).slice(0, 120));
    } finally {
      if (owner === mine) owner = null;
    }
  }

  let lastObserved = 0;
  async function observe(image: unknown) {
    const now = Date.now();
    if (owner || !env.AI || typeof image !== "string" || now - lastObserved < 15_000) return;
    const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(image);
    if (!m || m[1].length > 200_000) return;
    lastObserved = now;
    const mine = { aborted: false };
    owner = mine;
    try {
      const bin = atob(m[1]);
      const bytes = Array.from({ length: bin.length }, (_, i) => bin.charCodeAt(i));
      // Optional feature: if the vision model is slow, give up quickly so the patient's next message is not held up.
      const v: any = await guarded(
        env.AI.run("@cf/llava-hf/llava-1.5-7b-hf", {
          image: bytes,
          max_tokens: 60,
          prompt:
            "USER: This is a still frame from a patient's video consultation. In one short sentence, describe only what a doctor would clearly notice: a face showing pain or distress, holding a body part, visible redness or swelling, pale or sweaty look, slumped posture, or coughing. Do not guess or diagnose. If nothing stands out, answer exactly NONE.\nASSISTANT:",
        }),
        8000,
        mine,
      );
      if (v === ABORTED) return;
      const seen = String(v?.description ?? v?.response ?? "").trim();
      if (!seen || /^none\b/i.test(seen) || seen.length < 8) return;
      const hist = (
        await query(`SELECT role, content FROM messages WHERE session_id = $1 ORDER BY created_at DESC LIMIT 10`, [sessionId])
      ).reverse() as Chat[];
      const lang = LANGS[language] ?? language;
      const sys = `${systemPrompt(doctorId)}\nCurrent consultation language: ${lang}. Respond entirely in ${lang}; use 1-2 short sentences, no markdown.\nYou can see the patient on camera. A camera check noted (it may be wrong): "${seen}". Gently mention what you noticed and ask how they are feeling or if something hurts. Never state a diagnosis. Do not mention cameras or AI analysis.`;
      const reply = await streamAi(env, [{ role: "system", content: sys }, ...normaliseHistory([...hist, { role: "user", content: "(The patient is quietly on camera.)" }])], language, (t) => send({ type: "token", token: t }), mine, doctorId);
      const content = validateAiResponse(reply.trim());
      if (!content) return;
      await sendVoice(content, mine);
      send({ type: "message", role: "assistant", content });
      await query(`INSERT INTO messages (id, session_id, role, content) VALUES ($1,$2,'assistant',$3)`, [crypto.randomUUID(), sessionId, content]);
    } catch (e) {
      console.error("ws_observe_failed", String((e as Error).message).slice(0, 160)); // silent: observing is optional
    } finally {
      if (owner === mine) owner = null;
    }
  }

  async function transcribeThenRun(b64: string, mine: { aborted: boolean }) {
    try {
      send({ type: "status", message: "Transcribing audio…", stage: "transcription" });
      const r: any = await env.AI!.run("@cf/openai/whisper-large-v3-turbo", { audio: b64, language });
      const text = String(r?.text ?? "").trim();
      if (!text) return send({ type: "error", message: "Could not transcribe audio" });
      send({ type: "transcription", text });
      await run(text, mine);
    } catch (e) {
      console.error("ws_stt_failed", String((e as Error).message).slice(0, 200));
      if (/subrequest/i.test(String((e as Error)?.message ?? e))) {
        send({ type: "reconnect", resend: false });
        setTimeout(() => { try { server.close(4001, "renew"); } catch { /* already closed */ } }, 200);
        return;
      }
      send({ type: "error", message: "Could not transcribe audio" });
    }
  }

  async function run(text: string, mine: { aborted: boolean }) {
    // Wait briefly for the previous turn (barge-in aborts it), but never forever: after 15 s take over.
    const until = Date.now() + 15_000;
    while (owner && owner !== mine && Date.now() < until) await new Promise((r) => setTimeout(r, 25));
    owner = mine;
    let planned: ReturnType<typeof planNext> | null = null;
    let partial = "";
    try {
      const gate = await chatAllowed(query, uid!, env);
      if (gate !== "ok") {
        return send({
          type: "error",
          message:
            gate === "user_limit"
              ? "You've reached the hourly message limit. Please try again a little later."
              : "The free doctor service has reached today's limit. Please try again tomorrow.",
        });
      }
      send({ type: "status", message: "Thinking…", stage: "llm" });
      // Save the user's message, load history and (for kn/hi) translate for retrieval all at once:
      // none depends on another, so this costs one round trip instead of three.
      const saveUser = query(`INSERT INTO messages (id, session_id, role, content) VALUES ($1,$2,'user',$3)`, [
        crypto.randomUUID(),
        sessionId,
        text,
      ]);
      const loadHist = query(`SELECT role, content FROM messages WHERE session_id = $1 ORDER BY created_at DESC LIMIT 14`, [
        sessionId,
      ]);
      const translate = (async () => {
        if (language === "en" || !env.AI) return text;
        // Knowledge base is English: get an English search phrase for Kannada/Hindi input.
        try {
          const t: any = await env.AI.run(modelFor(env, "en"), {
            messages: [{ role: "user", content: `Translate to English, output only the translation:\n${text}` }],
            max_tokens: 80,
          });
          return String(t?.response ?? text);
        } catch {
          return text; /* fall back to original text */
        }
      })();
      const countAssistant = seeded
        ? Promise.resolve(0)
        : query(`SELECT count(*)::int AS n FROM messages WHERE session_id = $1 AND role = 'assistant'`, [sessionId]).then((r) => Number(r[0]?.n ?? 0)).catch(() => 0);
      const [, prior, searchText, assistantCount] = await Promise.all([saveUser, loadHist, translate, countAssistant]);
      seedAsked(assistantCount);
      // The history was read before the new message landed, so add it here (kept out of the DB race).
      const hist = normaliseHistory([...(prior as Chat[]).reverse(), { role: "user", content: text } as Chat]);
      // Deterministic emergency escalation runs before any AI reply (same rules as the Python service).
      const triage = [text, searchText].map(evaluatePatientQuery).find((t) => t.is_emergency);
      // A "yes" to the direct safety question is also an emergency, decided by rules and not by the model.
      const safetyYes = awaitingSafety && answersSafetyYes(text);
      awaitingSafety = false;
      if (triage || safetyYes) {
        const reply = triage ? triage.emergency_message! : safetyEscalation(language);
        await query(`INSERT INTO messages (id, session_id, role, content) VALUES ($1,$2,'assistant',$3)`, [
          crypto.randomUUID(), sessionId, reply,
        ]);
        await sendVoice(reply, mine);
        send({ type: "message", role: "assistant", content: reply, triage: 4, is_emergency: true });
        return;
      }
      // Scope boundary: health topics only. Runs after emergency triage (a crisis is never refused) and before the model.
      const scope = checkScope(text, searchText);
      if (!scope.allowed) {
        const reply = scopeRefusal(scope.reason, language);
        await query(`INSERT INTO messages (id, session_id, role, content) VALUES ($1,$2,'assistant',$3)`, [
          crypto.randomUUID(), sessionId, reply,
        ]);
        await sendVoice(reply, mine);
        if (mine.aborted) return;
        send({ type: "message", role: "assistant", content: reply, out_of_scope: true });
        return;
      }
      const refs = await retrieve(query, doctorId, searchText);
      const lang = LANGS[language] ?? language;
      // Plan the next question from what the client has said so far (a therapist always knows what to ask next).
      const clientText = [...hist.filter((m) => m.role === "user").map((m) => m.content), searchText].join(" \n ");
      const statements = hist.filter((m) => m.role === "user").map((m) => m.content);
      if (statements.length) statements[statements.length - 1] = searchText; // English version of the latest answer
      planned = planFor(statements, clientText);
      justReturned = false; // the welcome-back is delivered by this turn
      const sys = `${systemPrompt(doctorId)}\nCurrent consultation language: ${lang}. Respond entirely in ${lang}; use 1-3 short sentences, no markdown or lists.${refs}\n${planned.directive}`;
      const reply = await streamAi(env, [{ role: "system", content: sys }, ...hist], language, (t) => ((partial += t), send({ type: "token", token: t })), mine, doctorId);
      if (mine.aborted) return;
      const content = validateAiResponse(guardReply(reply, language)) || "I'm here. Could you tell me a little more?";
      if (planned.topic) asked.add(planned.topic.key);
      awaitingSafety = isSafetyTopic(planned.topic);
      // Voice first (so the browser does not also speak), then the final message; persisting is off the critical path.
      await sendVoice(content, mine);
      if (mine.aborted) return;
      send({ type: "message", role: "assistant", content });
      const ip = planned as Partial<ReturnType<typeof planInterview>>;
      if (ip?.phase) send({ type: "interview", phase: ip.phase.n, of: ip.phase.of, label: ip.phase.label, question_id: ip.questionId, next: ip.nextIds });
      await query(`INSERT INTO messages (id, session_id, role, content) VALUES ($1,$2,'assistant',$3)`, [
        crypto.randomUUID(),
        sessionId,
        content,
      ]);
      renewIfDue(mine);
    } catch (e) {
      const kind = classifyAiError(e);
      if (/too many subrequests|subrequest/i.test(String((e as Error)?.message ?? e))) {
        // Hit the per-connection limit: renew the connection and let the browser resend the message. Nothing is lost.
        send({ type: "reconnect", resend: true });
        setTimeout(() => { try { server.close(4001, "renew"); } catch { /* already closed */ } }, 200);
        return;
      }
      // One structured line per failure: `wrangler tail` shows exactly why a reply failed.
      console.error("ws_turn_failed", JSON.stringify({ kind, status: (e as AiError).status ?? null, lang: language, doctor: doctorId, error: String((e as Error).message).slice(0, 200) }));
      // Every provider failed. The consultation must not dead-end: keep what was already said, or ask the planned question.
      if (!mine.aborted) {
        try {
          const topic = planned ? planned.topic : planFor([text], text).topic;
          const cut = Math.max(partial.lastIndexOf("."), partial.lastIndexOf("?"), partial.lastIndexOf("!"), partial.lastIndexOf("।"));
          const content = cut > 30 ? partial.slice(0, cut + 1).trim() : fallbackReply(doctorId, language, topic);
          if (topic && !(cut > 30)) { asked.add(topic.key); awaitingSafety = isSafetyTopic(topic); }
          await query(`INSERT INTO messages (id, session_id, role, content) VALUES ($1,$2,'assistant',$3)`, [crypto.randomUUID(), sessionId, content]);
          await sendVoice(content, mine);
          send({ type: "message", role: "assistant", content, degraded: true });
          renewIfDue(mine);
          return;
        } catch (e2) {
          console.error("ws_fallback_failed", String((e2 as Error).message).slice(0, 160));
          if (/subrequest/i.test(String((e2 as Error)?.message ?? e2))) {
            send({ type: "reconnect", resend: true });
            setTimeout(() => { try { server.close(4001, "renew"); } catch { /* already closed */ } }, 200);
            return;
          }
        }
      }
      send({
        type: "error",
        code: kind === "quota" ? "ai_quota" : kind === "transient" ? "ai_busy" : kind === "config" ? "ai_unconfigured" : "ai_error",
        recoverable: kind !== "config",
        message:
          kind === "quota"
            ? "The AI doctor has reached its free daily limit. Please try again tomorrow."
            : kind === "transient"
              ? "The AI doctor is temporarily busy. Your call is still connected; please say or send your message again in a moment."
              : kind === "config"
                ? "The AI doctor is not available right now."
                : "Something went wrong while preparing the reply. Your call is still connected; please try again.",
      });
    } finally {
      if (owner === mine) owner = null;
    }
  }

  return new Response(null, { status: 101, webSocket: client });
}
