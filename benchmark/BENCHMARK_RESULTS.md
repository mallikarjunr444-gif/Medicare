# MediCare benchmark results (19 Dec 2026)

Scope: what was run in this session. Everything else is marked NOT TESTED. Raw data: `RESULTS.json`.

## Critical finding: emergency detection misses real emergencies on current `main`

`workers/api/test/safetyEngine.test.ts` fails 27 of its regression probes. Examples that should trigger an emergency and do not:
- "I took all my sleeping pills"
- "my friend drank phenyl"
- "there is no pulse and he is not moving"
- "snake bit my brother and he is feeling ill"
- "I don't want to wake up ever again"

The Worker deploys automatically when `workers/api/**` changes on `main`, so this code is what runs for users. The CI "API worker" check has been failing for the same reason. Treat this as a patient-safety fix to make first.

Caveat: the probe texts and expected labels were written by the project author and have not been reviewed by a clinician.

## Other results
| Area | Result |
|---|---|
| Worker tests | 315 passed, 30 failed, 1 skipped (3 of 24 files fail) |
| Emergency benchmark (`research/`) | Not run. `test/benchmark.test.ts` imports `evaluateLegacy`, which no longer exists. The published figures cannot be re-checked from `main`. |
| npm audit, production deps | Frontend: 5 high, 1 moderate, 0 critical. Worker: 3 high, 0 critical. |
| Secret scan (detect-secrets, 760 tracked files) | 62 non-cache hits, all reviewed as dev defaults or variable names. No real provider keys found in sampled hits. Heuristic scanner; medium confidence. |
| Python dependency audit | Not completed. Requirements use >= ranges and fail to resolve here. |
| Accessibility (axe-core, 390px) | No contrast or target-size failures on home, /hi, /kn, /privacy, /terms. |
| Lighthouse, live site | Mobile home 77 (LCP 3.6 s, CLS 0.14). Hindi mobile CLS 0.44. |
| Lighthouse, local build | Mobile 67 → 68 after the booking-modal change. Unused JS about 321 KB. |

## Not tested, and why
- **Login-protected pages:** need a signed-in session for mallikarjunr444@gmail.com. Google sign-in has to be completed by you.
- **DAST / OWASP ZAP:** active scans are only allowed on an approved staging URL. None was given.
- **Load (k6):** needs a staging environment and a budget.
- **AI model comparison:** needs live model API keys and held-out data. Hugging Face is blocked from this session.
- **Voice and RAG:** need recordings with transcripts and consent.
- **Clinical review:** needs clinicians to relabel the cases.
- **Phishing protection:** no runnable test set found.
- **Trivy, Semgrep, Gitleaks, CodeQL:** run in CI only. They are failing on `main` too, and I did not re-run them locally.
