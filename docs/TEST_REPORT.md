# Test report (worker)

210 tests pass (`npx vitest run` in `workers/api`). Frontend `tsc --noEmit` is clean.

Covered: in-call self-check (server scoring, item 9 message in hi/kn/en, validation, privacy of history), bank validation (100+ questions, 15 phases, hi/kn present, nothing served unreviewed, safety rules), follow-ups, loneliness example, no repeats from memory, skip, human-only questions never asked, safety asked once and escalated by rules, 16-question cap, reconnect replay, localized presence line, scope guard, AI provider fallback, TTS fallback.

Not covered yet: browser camera behaviour on real devices, real-model phrasing quality, Hindi/Kannada clinical review, database-backed sessions.
