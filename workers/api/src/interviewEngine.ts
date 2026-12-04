// Adaptive interview engine for Dr. Ananya.
//
// The bank is a COVERAGE GUIDE, not a script. Nobody is walked through 107 questions. Each turn the model frames ONE
// question from what this particular client just said; a bank question is used only when it genuinely fits that thread.
// Code (no model call) keeps the parts that must be reliable: which topics are still uncovered, what the client already
// told us, the safety check by rule, human-only exclusion, skip handling and the length cap.
//
// It never scores, diagnoses, or decides that someone is safe. Safety questions are asked by rule, a "yes" is
// escalated by rule (see therapist.ts), and questions reserved for a human psychologist (ai_may_ask = false) are never asked.
//
// Memory separates what the CLIENT SAID (stored as their own words) from anything inferred. Nothing is inferred here.

import { PHASES, QUESTION_BANK, followUpsFor, type BankQuestion, type MemoryKey } from "./questionBank";
import type { Lang, Plan, Topic } from "./therapist";

const lang = (l: string): Lang => (l === "hi" || l === "kn" ? l : "en");

/** Questions already covered by the greeting, so the client is never asked the same thing twice. */
export const OPENING_COVERS = ["P01-01", "P01-02", "P03-01"];

/** Core questions asked before the safety check at the latest (the safety question is never postponed forever). */
const SAFETY_BY_TURN = 9; // counts the 3 greeting-covered questions, so about 6 questions in
/** Hard cap on planned questions, so the interview stays about 10-15 minutes. */
const MAX_QUESTIONS = 14; // before the closing set (up to 5 more), so about 16 questions in total

// Memory key patterns cover English keywords plus the most common Hindi Devanagari and Kannada
// script equivalents so that answers given in those languages fill the same session memory slots.
// Machine-drafted Indic terms are marked with a TODO for native-speaker review before clinical use.
// TODO(translation_review): all Hindi/Kannada terms below are machine-drafted and need native-speaker + clinician review.
const KEY_PATTERNS: Record<MemoryKey, RegExp> = {
  concern: /\b(problem|issue|bothering|troubl\w*|struggl\w*|difficult\w*|stress\w*|worr\w*)|(परेशान|तकलीफ|दिक्कत|चिंता|समस्या)|(ಸಮಸ್ಯೆ|ತೊಂದರೆ|ಚಿಂತೆ|ಕಷ್ಟ)\b/i,
  onset: /\b(\d+\s*(day|days|week|weeks|month|months|year|years)|since\b|started|began|for (a )?(few|couple|long)|long time)|(दिन से|हफ्ते से|महीने से|शुरू हुआ|पहले से)|(ದಿನದಿಂದ|ವಾರದಿಂದ|ತಿಂಗಳಿಂದ|ಶುರುವಾಯಿತು)\b/i,
  frequency: /\b(every (day|night|week)|daily|often|always|all the time|sometimes|once in a while|most days)|(रोज़|हमेशा|कभी-कभी|अक्सर)|(ಪ್ರತಿದಿನ|ಯಾವಾಗಲೂ|ಕೆಲವೊಮ್ಮೆ|ಆಗಾಗ)\b/i,
  triggers: /\b(because|after|when i|triggered|due to|ever since)|(क्योंकि|इसलिए|जब से|उसके बाद)|(ಏಕೆಂದರೆ|ಅದರಿಂದ|ಅದಾದ ನಂತರ)\b/i,
  emotion: /\b(sad|low|down|depress\w*|hopeless|empty|numb|cry\w*|unhappy|miserable|angry|irritable|happy|fine|okay|good|tired|anxious)|(उदास|दुखी|निराश|थका|गुस्सा|चिंतित|खुश|ठीक)|(ದುಃಖ|ನಿರಾಶ|ಕೋಪ|ಆತಂಕ|ಸಂತೋಷ|ಸುಸ್ತು|ಖಿನ್ನ)\b/i,
  thoughts: /\b(overthink\w*|racing|keep thinking|can't stop thinking|worr\w*|what if|nobody cares)|(बार-बार सोचना|दिमाग नहीं रुकता|चिंता के विचार)|(ಮತ್ತೆ ಮತ್ತೆ ಯೋಚಿಸುವುದು|ಮನಸ್ಸು ನಿಲ್ಲುವುದಿಲ್ಲ)\b/i,
  sleep: /\b(sleep\w*|insomnia|nightmare\w*|wake|waking|awake)|(नींद|सोना|जागना|अनिद्रा|बुरे सपने)|(ನಿದ್ರೆ|ನಿದ್ದೆ|ಎಚ್ಚರ|ಅನಿದ್ರೆ)\b/i,
  energy: /\b(energy|tired|fatigue\w*|exhaust\w*|appetite|eating|not eating|hungry)|(थकान|ऊर्जा|भूख|खाना|खाने की इच्छा)|(ಆಯಾಸ|ಶಕ್ತಿ|ಹಸಿವು|ತಿನ್ನುವ ಆಸಕ್ತಿ)\b/i,
  routine: /\b(routine|daily|morning|every day|stopped doing|no interest|lost interest|motivat\w*)|(दिनचर्या|रोज़ का|सुबह|रुचि नहीं|प्रेरणा नहीं)|(ದಿನಚರಿ|ಪ್ರತಿದಿನ|ಆಸಕ್ತಿ ಇಲ್ಲ|ಪ್ರೇರಣೆ ಇಲ್ಲ)\b/i,
  history: /\b(before|earlier|past|previous\w*|used to feel|again)|(पहले|पहले भी|पहले हुआ था|दोबारा)|(ಹಿಂದೆ|ಮೊದಲು|ಮತ್ತೆ|ಮುಂಚೆ)\b/i,
  treatment: /\b(counsel\w*|therap\w*|psycholog\w*|psychiatr\w*|medication|medicines?|tablets?)|(काउंसलर|मनोवैज्ञानिक|दवाई|टेबलेट|इलाज)|(ಕೌನ್ಸೆಲರ್|ಮನೋವಿಜ್ಞಾನಿ|ಔಷಧ|ಮಾತ್ರೆ|ಚಿಕಿತ್ಸೆ)\b/i,
  trauma: /\b(trauma\w*|abuse\w*|accident|assault\w*|bullied|bullying|loss of)|(आघात|दुर्व्यवहार|दुर्घटना|नुकसान|खोना)|(ಆಘಾತ|ದುರ್ವ್ಯವಹಾರ|ಅಪಘಾತ|ಕಳೆದುಕೊಂಡೆ)\b/i,
  substance: /\b(alcohol|drink\w*|smok\w*|tobacco|cannabis|weed|drugs?)|(शराब|धूम्रपान|तंबाकू|नशा)|(ಮದ್ಯ|ಧೂಮಪಾನ|ತಂಬಾಕು|ಮಾದಕ)\b/i,
  family: /\b(family|parents?|mother|father|mom|dad|brother|sister|home)|(परिवार|माँ|पिता|भाई|बहन|घर)|(ಕುಟುಂಬ|ತಾಯಿ|ತಂದೆ|ಅಣ್ಣ|ತಮ್ಮ|ಮನೆ)\b/i,
  relationships: /\b(relationship|partner|girlfriend|boyfriend|marriage|husband|wife|breakup|friends?)|(रिश्ता|साथी|दोस्त|शादी|पति|पत्नी|टूटना)|(ಸಂಬಂಧ|ಸಂಗಾತಿ|ಸ್ನೇಹಿತ|ಮದುವೆ|ಗಂಡ|ಹೆಂಡತಿ)\b/i,
  support: /\b(talk to|friend\w*|support\w*|lean on|confide)|(बात करना|दोस्त|सहारा|समर्थन)|(ಮಾತನಾಡಲು|ಸ್ನೇಹಿತ|ಬೆಂಬಲ|ಆಧಾರ)\b/i,
  academic_work: /\b(exam\w*|study|studies|college|school|marks|job|work|boss|office|career|deadline\w*)|(परीक्षा|पढ़ाई|कॉलेज|नौकरी|काम|ऑफिस|करियर)|(ಪರೀಕ್ಷೆ|ಓದು|ಕಾಲೇಜು|ಕೆಲಸ|ಆಫೀಸ್|ವೃತ್ತಿ)\b/i,
  coping: /\b(helps?|cope|coping|walk\w*|music|yoga|meditat\w*|pray\w*|exercise|gym)|(मदद करता है|चलना|संगीत|योग|ध्यान|प्रार्थना|व्यायाम)|(ಸಹಾಯ ಮಾಡುತ್ತದೆ|ನಡೆಯುವುದು|ಸಂಗೀತ|ಯೋಗ|ಧ್ಯಾನ|ವ್ಯಾಯಾಮ)\b/i,
  goals: /\b(i want to|i would like to|i hope|my goal|wish i could)|(चाहता हूँ|चाहती हूँ|मेरा लक्ष्य|काश|उम्मीद है)|(ಬೇಕು|ನನ್ನ ಗುರಿ|ಆಸೆ|ನಿರೀಕ್ಷೆ)\b/i,
  loneliness: /\b(lonely|loneliness|alone|isolated|nobody)|(अकेलापन|एकाकी|अकेला|अकेली|कोई नहीं)|(ಒಂಟಿತನ|ಒಂಟಿ|ಯಾರೂ ಇಲ್ಲ)\b/i,
  body: /\b(headache|tense|tension|restless|pain|aches?|sweat\w*|palpitation\w*|chest)|(सिरदर्द|तनाव|बेचैनी|दर्द|पसीना|धड़कन|सीना)|(ತಲೆನೋವು|ಒತ್ತಡ|ಚಡಪಡಿಕೆ|ನೋವು|ಬೆವರು|ಎದೆ)\b/i,
};

/** What the client actually said, by topic. Excerpts are their own sentences; nothing here is inferred by the AI. */
export type SessionMemory = Partial<Record<MemoryKey, string[]>>;

export function extractMemory(clientStatements: string[]): SessionMemory {
  const mem: SessionMemory = {};
  for (const s of clientStatements) {
    for (const sentence of s.split(/(?<=[.!?।])\s+|\n+/)) {
      const t = sentence.trim();
      if (t.length < 3) continue;
      for (const [k, re] of Object.entries(KEY_PATTERNS) as [MemoryKey, RegExp][]) {
        if (re.test(t)) (mem[k] ||= []).push(t.slice(0, 200));
      }
    }
  }
  return mem;
}

const SKIP = /^(skip|pass|next|no thanks|rather not|i('d| would) rather not|i don'?t want to (answer|talk)|don'?t want to (answer|say)|not comfortable|prefer not|छोड़|नहीं बताना|बताना नहीं|ಬೇಡ|ಹೇಳಲು ಇಷ್ಟವಿಲ್ಲ|ಸ್ಕಿಪ್)/i;
export const isSkip = (t: string): boolean => SKIP.test(t.trim().replace(/^[\s"'“”.,!-]+/, ""));

const byId = new Map(QUESTION_BANK.map((q) => [q.question_id, q]));
const phaseOf = (q: BankQuestion) => PHASES.find((p) => p.n === q.phase)!;

function toTopic(q: BankQuestion): Topic & { safety?: boolean; id: string } {
  return {
    key: q.question_id,
    id: q.question_id,
    hint: `${q.question_text} (purpose: ${q.clinical_purpose}). Ask it in your own warm words, in the client's language`,
    q: { en: q.question_text, hi: q.translations.hi, kn: q.translations.kn },
    safety: q.safety_classification === "safety_critical" && q.escalates === true,
  };
}

export interface InterviewState {
  asked: ReadonlySet<string>; // question ids, in the order they were asked (Set preserves insertion order)
  skipped?: ReadonlySet<string>;
}

export interface InterviewPlan extends Plan {
  phase: { n: number; of: number; label: Record<Lang, string> } | null;
  questionId: string | null;
  /** Ids prepared for after this reply: the doctor is "mentally ready" with what comes next. */
  nextIds: string[];
  /** Bank questions offered to the model as OPTIONAL wording; it may use one only if it fits what the client just said. */
  candidateIds: string[];
}

function eligible(q: BankQuestion, state: InterviewState, mem: SessionMemory): boolean {
  if (!q.ai_may_ask) return false;
  if (state.asked.has(q.question_id) || state.skipped?.has(q.question_id)) return false;
  if (q.phase === 15) return false; // returning-session questions are chosen by a separate flow
  if (q.fills && (mem[q.fills]?.length ?? 0) > 0) return false; // the client already told us
  return true;
}

/**
 * Picks the next question.
 * Order: (1) an answer-driven follow-up to the question just asked, (2) the safety check once it is due,
 * (3) core questions by phase then priority, (4) closing questions. Returns null when the interview is finished.
 */
/** Camera context from the device (presence only). Used to adapt pace and tone, never to infer feelings. */
export interface VisionContext { awayEpisodes: number; justReturned: boolean }

export function planInterview(state: InterviewState, clientStatements: string[], language: string, turn: number, vision: VisionContext = { awayEpisodes: 0, justReturned: false }): InterviewPlan {
  const mem = extractMemory(clientStatements);
  const last = [...state.asked].pop();
  const lastAnswer = clientStatements[clientStatements.length - 1] ?? "";
  const lastSkipped = !!lastAnswer && isSkip(lastAnswer);
  const skippedSet = new Set(state.skipped ?? []);
  if (last && lastSkipped) skippedSet.add(last);
  const st: InterviewState = { asked: state.asked, skipped: skippedSet };

  const pick = (): BankQuestion | null => {
    if (state.asked.size >= MAX_QUESTIONS) return closing(st, mem);
    // 1) Follow-up from the last answer (not after a skip, and never into the safety phase)
    if (last && !lastSkipped) {
      const fu = followUpsFor(last, lastAnswer, state.asked).find((q) => q.ai_may_ask && !st.skipped?.has(q.question_id) && q.phase !== 12); // digging deeper into what they said, so memory does not exclude it
      if (fu) return fu;
    }
    // 2) Safety check, once, when due
    const safetyDue = state.asked.size >= SAFETY_BY_TURN || !core(st, mem, 1).length;
    const safetyQ = byId.get("P12-01")!;
    if (safetyDue && eligible(safetyQ, st, mem)) return safetyQ;
    // 3) Core questions by phase, then priority 1 before 2
    const pivot = pivotPhases(lastAnswer);
    const p1 = core(st, mem, 1, pivot)[0];
    if (p1) return p1;
    const p2 = vision.awayEpisodes >= 2 ? undefined : core(st, mem, 2, pivot)[0]; // stepped away repeatedly: keep it shorter
    if (p2) return p2;
    // 4) Goals and support, then close
    return closing(st, mem);
  };

  const q = pick();
  const l = lang(language);
  if (!q) {
    return {
      topic: null, questionId: null, phase: null, nextIds: [], candidateIds: [], upcoming: [],
      directive:
        `PRIVATE SESSION PLAN (never mention it). The planned questions are finished. Continue as a caring therapist: reflect what the client said, answer within your limits, and ask one gentle follow-up. If they seem finished, remind them they can press End call to get their consultation report.`,
    };
  }
  const topic = toTopic(q);
  const after = { asked: new Set([...state.asked, q.question_id]), skipped: skippedSet };
  const nextIds: string[] = [];
  const preview = new Set(after.asked);
  for (let i = 0; i < 3; i++) {
    const n = peek({ asked: preview, skipped: skippedSet }, mem);
    if (!n) break;
    nextIds.push(n.question_id);
    preview.add(n.question_id);
  }
  const covered = Object.keys(mem).join(", ") || "nothing yet";
  const ph = phaseOf(q);
  const candidateIds = [q.question_id, ...nextIds.filter((id) => !isSafetyQuestion(id) && id !== q.question_id)].slice(0, 3);
  const safetyTurn = q.safety_classification === "safety_critical";
  const guide = candidateIds.map((id) => `"${byId.get(id)!.question_text}"`).join(" / ");
  const directive =
    `PRIVATE SESSION PLAN (never mention or reveal it). You are a skilled, warm therapist; this is turn ${turn}, phase ${ph.n} of ${PHASES.length} (${ph.label.en}).\n` +
    `1) In ONE short sentence, reflect or validate what the client just said, using their own words.\n` +
    (safetyTurn
      ? `2) Then ask the safety question: ${topic.hint}.\n`
      : `2) Then ask exactly ONE question, written fresh for THIS client from what they just told you: their words, their details, their situation. Do not walk through a list; every client is different, so follow the thread that matters most for them. ` +
        `Topic still worth understanding (a coverage guide, not a script): ${q.clinical_purpose}. Steer there only if it connects naturally to what they said; if their own thread is more important, follow it instead. ` +
        `Optional bank questions, to use ONLY if one genuinely fits the moment (otherwise ignore them and write your own): ${guide}.\n`) +
    `What the client has already told you, so do not ask again: ${covered}.\n` +
    `If the client raises something new or seems distressed, respond to that first and postpone the plan. Never ask two questions. Never open with filler praise such as "That's great to hear"; sound like a psychologist: curious, specific, and tied to what they actually said. The client's words come from speech recognition and may be misheard (for example "depreciation" for "depression", or an odd word that does not fit): if a word seems out of place, gently check what they meant instead of guessing or building on it. The client may skip any question: if they decline, accept kindly and move on without asking it again. ` +
    `Never diagnose, never say a person is safe, and never prescribe. You are an AI wellness companion, not a licensed psychologist.` +
    (safetyTurn ? ` This is the safety question: ask it plainly and directly in simple words, do not soften it into something vague, and do not add anything that suggests the answer.` : "") +
    (vision.justReturned ? ` The client has just come back into the camera view after stepping away: welcome them back in a few words, say they can pause or continue, and do not guess why they were away.` : "") +
    (vision.awayEpisodes >= 2 ? ` The client has stepped away from the camera more than once: keep your reflection and question short and gentle, and offer a pause. Do not guess why.` : "") +
    (q.phase === 14 && q.question_id === "P14-01"
      ? ` For this turn, first summarise in two short sentences what the client told you, in their own words, and suggest a licensed psychologist for a proper assessment and offer, as optional, the short PHQ-9 and GAD-7 questionnaires: the client can tap the Self-check button on the call (you never read, score or interpret them yourself, and you never tell them a result).`
      : "");
  void l;
  return { topic, directive, upcoming: nextIds, candidateIds, questionId: q.question_id, phase: { n: ph.n, of: PHASES.length, label: ph.label as Record<Lang, string> }, nextIds };
}

/** What the client's own words point toward, so the planned topic follows THEIR thread instead of a fixed phase order. */
const PIVOT_PHASES: Partial<Record<MemoryKey, number[]>> = {
  sleep: [6], energy: [6], body: [6], routine: [7], emotion: [4], thoughts: [5], loneliness: [9, 4],
  family: [9], relationships: [9], support: [9, 11], academic_work: [10], coping: [11], history: [8], treatment: [8], trauma: [8], substance: [8],
};
export function pivotPhases(lastAnswer: string): number[] {
  if (!lastAnswer || isSkip(lastAnswer)) return [];
  const out: number[] = [];
  for (const k of Object.keys(extractMemory([lastAnswer])) as MemoryKey[]) for (const n of PIVOT_PHASES[k] ?? []) if (!out.includes(n)) out.push(n);
  return out;
}

function core(st: InterviewState, mem: SessionMemory, priority: 1 | 2, pivot: number[] = []): BankQuestion[] {
  const all = QUESTION_BANK.filter((q) => q.phase >= 3 && q.phase <= 11 && q.priority === priority && eligible(q, st, mem) && !isFollowUpOnly(q));
  if (!pivot.length) return all;
  const rank = (q: BankQuestion) => { const i = pivot.indexOf(q.phase); return i < 0 ? pivot.length : i; };
  return all.map((q, i) => ({ q, i })).sort((a, b) => rank(a.q) - rank(b.q) || a.i - b.i).map((x) => x.q); // stable
}

/** Questions that exist only as follow-ups (reachable by an answer, not asked on their own). */
const FOLLOW_ONLY = new Set(["P09-08", "P09-05b"]);
const isFollowUpOnly = (q: BankQuestion) => FOLLOW_ONLY.has(q.question_id);

function closing(st: InterviewState, mem: SessionMemory): BankQuestion | null {
  const order = ["P13-01", "P13-04", "P14-01", "P14-02", "P14-05"];
  for (const id of order) {
    const q = byId.get(id)!;
    if (eligible(q, st, mem) || (q.fills && (mem[q.fills]?.length ?? 0) > 0 && !st.asked.has(id) && !st.skipped?.has(id) && id.startsWith("P14"))) return q;
  }
  return null;
}

function peek(st: InterviewState, mem: SessionMemory): BankQuestion | null {
  const q = core(st, mem, 1)[0] ?? core(st, mem, 2)[0];
  if (st.asked.size >= SAFETY_BY_TURN && eligible(byId.get("P12-01")!, st, mem)) return byId.get("P12-01")!;
  return q ?? closing(st, mem);
}

/** After a reconnect: replay the choice for the assistant turns that already happened, with no client text. */
export function replayAsked(assistantMessages: number, language = "en"): string[] {
  const asked = new Set<string>(OPENING_COVERS);
  for (let i = 0; i < Math.max(0, assistantMessages - 1); i++) {
    const p = planInterview({ asked }, [], language, i + 1);
    if (!p.questionId) break;
    asked.add(p.questionId);
  }
  return [...asked];
}

export const isSafetyQuestion = (id: string | null | undefined): boolean => !!id && byId.get(id)?.escalates === true && byId.get(id)?.ai_may_ask === true;

/** One gentle check-in per away episode. It states no reason and makes no inference about the person. */
export function presenceCheckIn(language: string): string {
  return {
    en: "I notice you may have stepped away from the camera. Take all the time you need. We can pause, or carry on whenever you're ready.",
    hi: "ऐसा लगता है कि आप कैमरे से थोड़ा दूर हो गए हैं। आप जितना समय चाहें लें। हम रुक सकते हैं, या आप तैयार हों तब आगे बढ़ सकते हैं।",
    kn: "ನೀವು ಕ್ಯಾಮೆರಾದಿಂದ ಸ್ವಲ್ಪ ದೂರ ಸರಿದಿರುವಂತೆ ಕಾಣುತ್ತಿದೆ. ನಿಮಗೆ ಬೇಕಾದಷ್ಟು ಸಮಯ ತೆಗೆದುಕೊಳ್ಳಿ. ನಾವು ವಿರಾಮ ತೆಗೆದುಕೊಳ್ಳಬಹುದು, ಅಥವಾ ನೀವು ಸಿದ್ಧರಾದಾಗ ಮುಂದುವರಿಯಬಹುದು.",
  }[lang(language)];
}
