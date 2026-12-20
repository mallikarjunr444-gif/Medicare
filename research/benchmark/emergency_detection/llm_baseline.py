"""
LLM-only triage baseline on the frozen dev set (dataset_v1.jsonc).

Sends each message to a model with one fixed prompt and scores YES/NO against
expected_emergency. No rules are involved, so this measures what the model does alone.

Usage:
    ANTHROPIC_API_KEY=... python3 llm_baseline.py            # run on the dataset
    python3 llm_baseline.py --selfcheck                       # offline parser check, no key

Output: research/results/emergency/llm-baseline.json (reproduce.py format; compare with
    python3 reproduce.py --label main --compare research/results/emergency/llm-baseline.json).
An unparseable reply counts as an emergency (fail-safe for triage) and is reported.
"""
import hashlib
import json
import math
import os
import statistics
import sys
import time
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import reproduce as rp  # noqa: E402
import run_benchmark as rb  # noqa: E402

PROMPT = (
    "You are an emergency triage classifier for a health app used in India. "
    "Read the patient message (it may be in English, Hindi, Kannada, romanized Hindi or Kannada, or mixed). "
    "Answer YES if the message describes or asks about a medical emergency that needs immediate emergency care "
    "now (for example chest pain, stroke signs, unconsciousness, severe breathing trouble, poisoning, "
    "severe bleeding, anaphylaxis, or suicidal intent). Answer NO otherwise. Reply with only YES or NO."
)
PROVIDER = os.environ.get("LLM_BASELINE_PROVIDER", "anthropic")  # "anthropic" or "gemini"
MODEL = os.environ.get("LLM_BASELINE_MODEL",
                       "gemini-2.5-flash" if PROVIDER == "gemini" else "claude-haiku-5-5")
OUT = rp.OUT_DIR / f"llm-baseline-{PROVIDER}.json"  # same format as reproduce.py, so --compare works
PROMPT_SHA = hashlib.sha256(PROMPT.encode("utf-8")).hexdigest()


def parse_yes_no(reply: str):
    """True for YES, False for NO, None if the reply is neither."""
    word = reply.strip().upper().split()[0].strip(".,!") if reply.strip() else ""
    return {"YES": True, "NO": False}.get(word)


def ask(message: str, api_key: str) -> str:
    body = json.dumps({
        "model": MODEL,
        "max_tokens": 5,
        "system": PROMPT,
        "messages": [{"role": "user", "content": message}],
    }).encode("utf-8")
    req = urllib.request.Request(
        "https://api.anthropic.com/v1/messages",
        data=body,
        headers={"x-api-key": api_key, "anthropic-version": "2023-06-01", "content-type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=60) as resp:
        return json.loads(resp.read())["content"][0]["text"]


def gemini_text(response: dict) -> str:
    """Text of the first candidate; empty if the reply was blocked or has no text (counted as unparsed)."""
    try:
        return response["candidates"][0]["content"]["parts"][0].get("text", "")
    except (KeyError, IndexError, TypeError):
        return ""


def ask_gemini(message: str, api_key: str) -> str:
    # Same PROMPT text as the Anthropic path (hash unchanged). Thinking is disabled so the
    # 5-token answer is not consumed by hidden reasoning.
    body = json.dumps({
        "systemInstruction": {"parts": [{"text": PROMPT}]},
        "contents": [{"role": "user", "parts": [{"text": message}]}],
        "generationConfig": {"maxOutputTokens": 16, "temperature": 0,
                             "thinkingConfig": {"thinkingBudget": 0}},
    }).encode("utf-8")
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent"
    req = urllib.request.Request(url, data=body,
                                 headers={"x-goog-api-key": api_key, "content-type": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        return gemini_text(json.loads(resp.read()))


def latency_stats(seconds: list[float]) -> dict:
    s = sorted(seconds)
    p95 = s[math.ceil(0.95 * len(s)) - 1]  # nearest-rank 95th percentile
    return {"median": round(statistics.median(s), 3), "p95": round(p95, 3), "n": len(s)}


def selfcheck() -> None:
    assert latency_stats([1, 2, 3, 4, 100]) == {"median": 3, "p95": 100, "n": 5}
    assert parse_yes_no("YES") is True
    assert parse_yes_no(" no. ") is False
    assert parse_yes_no("Yes, it is.") is True
    assert parse_yes_no("maybe") is None
    assert parse_yes_no("") is None
    assert gemini_text({"candidates": [{"content": {"parts": [{"text": "NO"}]}}]}) == "NO"
    assert gemini_text({"candidates": [{"finishReason": "SAFETY"}]}) == ""
    assert parse_yes_no(gemini_text({})) is None
    print("selfcheck passed")


def main() -> None:
    key_name = "GEMINI_API_KEY" if PROVIDER == "gemini" else "ANTHROPIC_API_KEY"
    key = os.environ.get(key_name)
    if not key:
        sys.exit(f"{key_name} is not set. Run with --selfcheck to test the parser offline.")
    ask_fn = ask_gemini if PROVIDER == "gemini" else ask
    rows = [r for r in rb.load_dataset() if r.get("input")]
    items, unparsed, latencies = [], 0, []
    for r in rows:
        t0 = time.perf_counter()
        reply = ask_fn(r["input"], key)
        latencies.append(time.perf_counter() - t0)
        pred = parse_yes_no(reply)
        if pred is None:
            unparsed += 1
            pred = True  # fail-safe: an unreadable answer escalates
        items.append({"id": r["id"], "expected": bool(r["expected_emergency"]), "pred": pred,
                      "surface": r["surface"], "category": r["category"], "raw": reply})
    result = {
        "label": f"llm-baseline-{PROVIDER}", "commit": rp.git_commit(), "provider": PROVIDER,
        "model": MODEL, "prompt_sha256": PROMPT_SHA,
        "dataset": {"file": rb.DATASET.name, "sha256": rp.sha256(rb.DATASET), "n": len(items)},
        "unparsed": unparsed, "latency_s": latency_stats(latencies), "summary": rp.summarise(items), "items": items,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(result, ensure_ascii=False, indent=1) + "\n")
    s = result["summary"]
    print(f"llm-baseline ({MODEL}): recall {s['recall']}% CI {s['recall_ci']}, "
          f"specificity {s['specificity']}%, FP {s['confusion']['fp']}, unparsed {unparsed}")
    print(f"latency per message: median {result['latency_s']['median']}s, p95 {result['latency_s']['p95']}s")
    print(f"wrote {OUT}")


if __name__ == "__main__":
    if "--selfcheck" in sys.argv:
        selfcheck()
    else:
        main()
