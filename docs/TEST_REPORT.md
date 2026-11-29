# Test report (worker)

201 tests pass (`npx vitest run` in `workers/api`). Frontend `tsc --noEmit` is clean.

Covered: bank validation (100+ questions, 15 phases, hi/kn present, nothing served unreviewed, safety rules), follow-ups, loneliness example, no repeats from memory, skip, human-only questions never asked, safety asked once and escalated by rules, 16-question cap, reconnect replay, localized presence line, scope guard, AI provider fallback, TTS fallback.

Not covered yet: browser camera behaviour on real devices, real-model phrasing quality, Hindi/Kannada clinical review, database-backed sessions.
