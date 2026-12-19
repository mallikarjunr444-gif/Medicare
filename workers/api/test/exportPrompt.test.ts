// Opt-in helper for research/eval: EXPORT_PROMPT=1 npx vitest run test/exportPrompt.test.ts writes the exact doctor system prompts used in production.
import { it } from "vitest";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { systemPrompt } from "../src/doctors";

it.runIf(process.env.EXPORT_PROMPT)("exports system prompts", () => {
  const dir = resolve(__dirname, "../../../research/eval/prompts");
  mkdirSync(dir, { recursive: true });
  for (const d of ["dr_arjun", "dr_ananya"]) writeFileSync(resolve(dir, `${d}.txt`), systemPrompt(d));
});
