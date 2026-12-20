import { detectEmergency } from './workers/api/src/safetyEngine.ts';
import { readFileSync } from 'fs';
const raw = readFileSync('research/benchmark/emergency_detection/dataset_v1.jsonc', 'utf8');
const cases = JSON.parse(raw.replace(/\/\/[^\n]*/g, '').replace(/,\s*([}\]])/g, '$1')).filter((r: any) => 'id' in r);
let comboOnlyPos = 0, comboOnlyAny = 0; const ids: string[] = [];
for (const c of cases) {
  const d = detectEmergency(c.input);
  const live = d.matches.filter((m: any) => !m.suppressed);
  const liveNonCombo = live.filter((m: any) => !String(m.rule).startsWith('combo.'));
  const liveCombo = live.filter((m: any) => String(m.rule).startsWith('combo.'));
  if (d.emergency && liveNonCombo.length === 0 && liveCombo.length > 0) { comboOnlyAny++; if (c.expected_emergency) { comboOnlyPos++; ids.push(c.id); } }
}
console.log(JSON.stringify({ combo_only_emergencies: comboOnlyAny, combo_only_true_positives: comboOnlyPos, ids }));
