// Pure voice-turn logic (no DOM, no audio APIs), so it can be unit tested.
// 1) Barge-in: stop the assistant's speech when the patient starts talking, ignoring echo and blips.
// 2) Language: choose the TTS language from the script of the latest utterance, so a Kannada -> English switch
//    gets an English voice without the patient changing settings.

export type Script = 'devanagari' | 'kannada' | 'latin' | 'none';

export function scriptCounts(text: string): Record<Script, number> {
  const c: Record<Script, number> = { devanagari: 0, kannada: 0, latin: 0, none: 0 };
  for (const ch of text) {
    if (/\p{Script=Devanagari}/u.test(ch)) c.devanagari++;
    else if (/\p{Script=Kannada}/u.test(ch)) c.kannada++;
    else if (/\p{L}/u.test(ch)) c.latin++;
  }
  return c;
}

export type TtsLang = 'hi-IN' | 'kn-IN' | 'en-IN';

// Common romanised Hindi / Kannada words. Their presence (not the Latin script alone) keeps a romanised
// turn in its previous language; plain English without these words switches to English.
const ROMAN_MARKERS = new Set([
  'nahi', 'nahin', 'hai', 'hain', 'hoon', 'mujhe', 'mere', 'meri', 'mera', 'aa', 'rahi', 'raha', 'kya', 'kyu',
  'abhi', 'bahut', 'dard', 'saans', 'seene', 'sine', 'ghabrahat', 'bukhar', 'ho', 'ji', 'bhai', 'maa', 'papa',
  'naanu', 'nanage', 'nanna', 'illa', 'ide', 'iddu', 'ega', 'yaake', 'ellide', 'swalpa', 'novu', 'tumba', 'usiru', 'usiraadalu',
]);

/** Chooses the TTS language from the script of the latest utterance. Romanised Hindi/Kannada stays in the
 *  previous language when it contains romanised marker words; ordinary English switches to English. */
export function chooseTtsLanguage(text: string, previous: TtsLang = 'en-IN'): TtsLang {
  const c = scriptCounts(text);
  if (c.devanagari > 0 || c.kannada > 0) return c.devanagari >= c.kannada ? 'hi-IN' : 'kn-IN';
  const words = text.toLowerCase().split(/[^a-z]+/).filter(Boolean);
  const romanised = words.some((w) => ROMAN_MARKERS.has(w));
  if (romanised && (previous === 'hi-IN' || previous === 'kn-IN')) return previous;
  return 'en-IN';
}

export type BargeAction = 'none' | 'stop_tts';

export interface BargeInOptions {
  /** Speech must persist this long before it counts as the patient talking (filters coughs, clicks). */
  minSpeechMs?: number;
  /** Ignore onsets this soon after assistant audio starts (the mic can pick up the speaker output). */
  echoGuardMs?: number;
}

/** Barge-in state machine. Feed it events with timestamps; it returns the action to take. */
export class BargeInController {
  private speaking = false;
  private speakStartedAt = 0;
  private userOnsetAt: number | null = null;
  private readonly minSpeechMs: number;
  private readonly echoGuardMs: number;

  constructor(opts: BargeInOptions = {}) {
    this.minSpeechMs = opts.minSpeechMs ?? 300;
    this.echoGuardMs = opts.echoGuardMs ?? 400;
  }

  assistantStarted(now: number): void {
    this.speaking = true;
    this.speakStartedAt = now;
    this.userOnsetAt = null;
  }

  assistantFinished(): void {
    this.speaking = false;
    this.userOnsetAt = null;
  }

  /** The patient's voice was detected at `now`. */
  userSpeechDetected(now: number): BargeAction {
    if (!this.speaking) return 'none';
    if (now - this.speakStartedAt < this.echoGuardMs) return 'none'; // likely echo of our own audio
    if (this.userOnsetAt === null) this.userOnsetAt = now;
    if (now - this.userOnsetAt >= this.minSpeechMs) {
      this.speaking = false; // stop once; further detections do nothing until the next assistant turn
      this.userOnsetAt = null;
      return 'stop_tts';
    }
    return 'none';
  }

  /** Silence arrived: a short noise blip resets the onset so it cannot accumulate into a barge-in. */
  userSpeechEnded(): void {
    this.userOnsetAt = null;
  }
}
