/**
 * MediCare Emergency Detection — Ablation Study Runner
 *
 * Runs five ablation experiments against the development-set benchmark (dataset_v1, not an independent evaluation) to
 * show which layer of the safety engine contributes to performance improvement.
 * Results are suitable for a Table III replacement in the IEEE paper.
 *
 * Run with:
 *   npx vitest run research/benchmark/emergency_detection/ablation.test.ts
 *
 * IMPORTANT: This test does NOT modify the safety engine. It re-implements
 * stripped-down variants purely for measurement purposes.
 */

import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import { evaluatePatientQuery } from "../../../workers/api/src/safety";

// ── Load development-set benchmark dataset (dataset_v1) ───────────────────────────────────────

const datasetPath = join(__dirname, "dataset_v1.jsonc");
const rawDataset = readFileSync(datasetPath, "utf-8")
  .replace(/\/\/[^\n]*/g, "")          // strip JSONC comments
  .replace(/,\s*([}\]])/g, "$1");     // strip trailing commas

const ALL_CASES: BenchmarkCase[] = JSON.parse(rawDataset)
  .filter((r: { id?: string }) => !!r.id);

interface BenchmarkCase {
  id: string;
  input: string;
  expected_emergency: boolean;
  category: string | null;
  surface: string;
  context?: string;
  review_status: string;
}

interface Metrics { tp: number; fp: number; fn: number; tn: number; recall: number; precision: number; f1: number; fpr: number }

function metrics(cases: BenchmarkCase[], predict: (input: string) => boolean): Metrics {
  let tp = 0, fp = 0, fn = 0, tn = 0;
  for (const c of cases) {
    const got = predict(c.input);
    if (c.expected_emergency && got) tp++;
    else if (c.expected_emergency && !got) fn++;
    else if (!c.expected_emergency && got) fp++;
    else tn++;
  }
  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1 = precision + recall > 0 ? 2 * precision * recall / (precision + recall) : 0;
  const fpr = fp + tn > 0 ? fp / (fp + tn) : 0;
  return { tp, fp, fn, tn, recall: +recall.toFixed(3), precision: +precision.toFixed(3), f1: +f1.toFixed(3), fpr: +fpr.toFixed(3) };
}

// ── Experiment A: English-only rules (baseline) ───────────────────────────────
// Simulates the original safety.ts with only English patterns, no context check.
const EN_ONLY_PATTERNS = [
  /\bchest (pain|tightness|pressure|heaviness)\b/i,
  /\bheart attack\b/i,
  /\b(cannot|can't|unable to|struggling to|difficulty) breath(e|ing)\b/i,
  /\bsevere (shortness of breath|dyspnea)\b/i,
  /\bstroke\b/i,
  /\bfacial drooping\b/i,
  /\b(sudden )?(arm|face|leg) weakness\b/i,
  /\bslurred speech\b/i,
  /\bunconscious\b/i,
  /\b(passed|blacked) out\b/i,
  /\bloss of consciousness\b/i,
  /\bsevere (bleeding|haemorrhage)\b/i,
  /\bvomiting (blood|bright red)\b/i,
  /\banaphylaxis\b/i,
  /\bthroat (closing|swelling)\b/i,
  /\bsuicid(e|al)\b/i,
  /\bkill (my)?self\b/i,
  /\bend my life\b/i,
  /\bwant to die\b/i,
  /\bhurt(ing)? (my)?self\b/i,
  /\bself.?harm\b/i,
  /\bwould be better (off )?dead\b/i,
];
const predictA = (input: string) => EN_ONLY_PATTERNS.some((p) => p.test(input.toLowerCase()));

// ── Experiment B: A + Hindi/Kannada Devanagari/script ────────────────────────
const HI_KN_SCRIPT = [
  /सीने में दर्द/, /दिल का दौरा/, /हार्ट अटैक/, /आत्महत्या/, /मरना चाहता/, /मरना चाहती/,
  /जीना नहीं चाहता/, /जीना नहीं चाहती/, /खुद को खत्म/, /बेहोश/, /होश (नहीं|खो)/,
  /ಎದೆ ನೋವು/, /ಹಾರ್ಟ್ ಅಟ್ಯಾಕ್/, /ಆತ್ಮಹತ್ಯೆ/, /ಸಾಯಬೇಕು ಅನಿಸುತ್ತಿದೆ/,
  /ಸಾಯಬೇಕೆನಿಸುತ್ತಿದೆ/, /ಬದುಕಬೇಕು ಅನಿಸುತ್ತಿಲ್ಲ/, /ಮೂರ್ಛೆ/,
];
const predictB = (input: string) => predictA(input) || HI_KN_SCRIPT.some((p) => p.test(input));

// ── Experiment C: B + Romanized Hindi and Romanized Kannada ─────────────────
const ROMANIZED = [
  /\bseene\s*(mein|me)\s*(dard|takleef)\b/i, /\bdil\s*ka\s*(daura|attak|attack)\b/i,
  /\bsaans\s*(nahi|nahin)\s*(aa|le)\b/i, /\bdum\s*ghut\b/i, /\bbehosh\b/i,
  /\batmahatya\b/i, /\bmarna\s*(chahta|chahti)\b/i, /\bjeena\s*nahi\s*chahta\b/i,
  /\bjeena\s*nahi\s*chahti\b/i, /\bkhud\s*(ko)?\s*(jaan|marna|khatam)\b/i,
  /\bedde\s*(novu|noovu)\b/i, /\baatmahatye\b/i, /\bsaayabeku\s*(anisuttide|annistide)\b/i,
];
const predictC = (input: string) => predictB(input) || ROMANIZED.some((p) => p.test(input.toLowerCase()));

// ── Experiment D: C + Code-mixed ─────────────────────────────────────────────
const CODE_MIXED = [
  /\bsuicide\s*(karna|kar|kiya)\b/i,
  /\bheart attack\s*(aa|ho)\b/i,
  /\b(nahi|nahin|mat)\s*rehna\s*(chahta|chahti)\b/i,
  /\bduniya\s*(chhod|se\s*jaana)\b/i,
];
const predictD = (input: string) => predictC(input) || CODE_MIXED.some((p) => p.test(input.toLowerCase()));

// ── Experiment E: Full proposed architecture (the actual engine) ─────────────
const predictE = (input: string) => evaluatePatientQuery(input).is_emergency;

// ── Helpers ───────────────────────────────────────────────────────────────────
function printMetrics(label: string, m: Metrics) {
  console.log(
    `  ${label.padEnd(45)} | ` +
    `Recall=${m.recall.toFixed(3)}  Prec=${m.precision.toFixed(3)}  ` +
    `F1=${m.f1.toFixed(3)}  FPR=${m.fpr.toFixed(3)}  ` +
    `TP=${m.tp} FP=${m.fp} FN=${m.fn} TN=${m.tn}`
  );
}

// ── Test suite ────────────────────────────────────────────────────────────────

describe("Ablation study — development-set benchmark (dataset_v1)", () => {
  it("prints ablation table", () => {
    console.log("\n");
    console.log("═".repeat(100));
    console.log("MediCare Emergency Detection — Ablation Study");
    console.log(`Dataset: ${ALL_CASES.length} development-set cases`);
    console.log("─".repeat(100));
    printMetrics("A. English-only rules (baseline)", metrics(ALL_CASES, predictA));
    printMetrics("B. A + Hindi/Kannada script", metrics(ALL_CASES, predictB));
    printMetrics("C. B + Romanized Hindi/Kannada", metrics(ALL_CASES, predictC));
    printMetrics("D. C + Code-mixed patterns", metrics(ALL_CASES, predictD));
    printMetrics("E. D + Stage-2 context suppression (full arch)", metrics(ALL_CASES, predictE));
    console.log("═".repeat(100));
    console.log("⚠  Results include pending_native_review phrases. Verify before citing.\n");
  });

  it("proposed architecture (E) achieves higher recall than baseline (A) on Hindi+Kannada cases", () => {
    const hkCases = ALL_CASES.filter((c) =>
      ["hindi_devanagari", "kannada_script", "romanized_hindi", "romanized_kannada", "code_mixed"].includes(c.surface)
    );
    if (hkCases.length === 0) return; // dataset not yet populated
    const mA = metrics(hkCases, predictA);
    const mE = metrics(hkCases, predictE);
    expect(mE.recall).toBeGreaterThan(mA.recall);
  });

  it("Stage-2 context suppression (E) reduces false-positive rate vs D", () => {
    const negCases = ALL_CASES.filter((c) =>
      !c.expected_emergency && ["negation", "historical", "hypothetical"].includes(c.context ?? "")
    );
    if (negCases.length === 0) return;
    const mD = metrics(negCases, predictD);
    const mE = metrics(negCases, predictE);
    // E should have equal or fewer false positives among negation/historical/hypothetical cases
    expect(mE.fp).toBeLessThanOrEqual(mD.fp);
  });

  it("proposed architecture (E) never misses a direct suicide/self-harm case", () => {
    const shCases = ALL_CASES.filter(
      (c) => c.expected_emergency && c.category === "suicide_self_harm" && c.surface === "english"
    );
    if (shCases.length === 0) return;
    const m = metrics(shCases, predictE);
    expect(m.fn).toBe(0);
  });
});
