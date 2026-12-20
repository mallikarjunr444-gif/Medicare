import { detectEmergency } from './workers/api/src/safetyEngine.ts';
import { readFileSync } from 'fs';
const raw = readFileSync('research/benchmark/emergency_detection/dataset_v1.jsonc', 'utf8');
const cases = JSON.parse(raw.replace(/\/\/[^\n]*/g, '').replace(/,\s*([}\]])/g, '$1')).filter((r: any) => 'id' in r);
let typo = 0, typoFixes = 0, suppressed = 0, comboOnly = 0, comboLive = 0, suppressedPos = 0, posTotal = 0;
const rows: any[] = [];
for (const c of cases) {
  const d = detectEmergency(c.input);
  if (d.corrections.length) { typo++; typoFixes += d.corrections.length; }
  const live = d.matches.filter((m: any) => !m.suppressed);
  const sup = d.matches.filter((m: any) => m.suppressed);
  if (sup.length) suppressed++;
  const combos = d.matches.filter((m: any) => String(m.rule ?? m.id ?? m.kind ?? '').toLowerCase().includes('combo'));
  if (c.expected_emergency) { posTotal++; if (!d.emergency && sup.length) suppressedPos++; }
  if (combos.length) comboLive++;
  rows.push({ id: c.id, corrections: d.corrections, n_live: live.length, n_suppressed: sup.length, sample_match: d.matches[0] ?? null });
}
console.log(JSON.stringify({ n: cases.length, items_with_typo_correction: typo, total_typo_corrections: typoFixes, items_with_suppressed_match: suppressed, positives_all_matches_suppressed: suppressedPos, positives: posTotal, items_with_combo_match: comboLive }));
console.log(JSON.stringify(rows.find((r) => r.sample_match) ?? null));
