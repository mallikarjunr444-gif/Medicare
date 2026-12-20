// Scores language selection on a labelled turn set. Writes research/results/lang_switch.json.
import { it, expect } from "vitest";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chooseTtsLanguage, type TtsLang } from "../../../frontend/lib/voiceTurn";

const root = resolve(__dirname, "../../../research");
const cases = readFileSync(`${root}/voice_eval/lang_cases.jsonl`, "utf8").trim().split("\n").map((l) => JSON.parse(l));

it("scores language selection on the labelled turns", () => {
  const rows = cases.map((c) => {
    const got = chooseTtsLanguage(c.text, c.prev as TtsLang);
    return { id: c.id, expected: c.expected, got, correct: got === c.expected };
  });
  const acc = rows.filter((r) => r.correct).length / rows.length;
  writeFileSync(`${root}/results/lang_switch.json`, JSON.stringify({ n: rows.length, accuracy: acc, failures: rows.filter((r) => !r.correct), note: "author-written turns; not native-speaker reviewed" }, null, 1));
  expect(rows.length).toBe(cases.length);
});
