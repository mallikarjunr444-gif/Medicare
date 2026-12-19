
import { evaluatePatientQuery } from '../../../workers/api/src/safety.ts';
const input = process.argv[2];
const result = evaluatePatientQuery(input);
process.stdout.write(JSON.stringify({
  is_emergency: result.is_emergency,
  triage_level: result.triage_level,
  matched_surface: result.decision_log?.matched_surface ?? null,
  matched_category: result.decision_log?.matched_category ?? null,
  stage2_check: result.decision_log?.stage2_context_check ?? null,
}));
