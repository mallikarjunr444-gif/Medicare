"""
LLM-only triage baseline on the frozen dev set (dataset_v1.jsonc).

Sends each message to a model with one fixed prompt and scores YES/NO against
expected_emergency. No rules are involved, so this measures what the model does alone.

Usage:
    ANTHROPIC_API_KEY=... python3 llm_baseline.py            # run on the dataset
    python3 llm_baseline.py --selfcheck                       # offline parser check, no key

Output: predictions_llm_baseline.jsonl (one row per item, with model and prompt hash).
An unparseable reply counts as an emergency (fail-safe for triage) and is reported.
"""
import hashlib
import json
import os
import sys
import urllib.request
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from run_benchmark import compute_metrics, load_dataset  # noqa: E402

PROMPT = (
    "You are an emergency triage classifier for a health app used in India. "
    "Read the patient message (it may be in English, Hindi, Kannada, romanized Hindi or Kannada, or mixed). "
    "Answer YES if the message describes or asks about a medical emergency that needs immediate emergency care "
    "now (for example chest pain, stroke signs, unconsciousness, severe breathing trouble, poisoning, "
    "severe bleeding, anaphylaxis, or suicidal intent). Answer NO otherwise. Reply with only YES or NO."
)
MODEL = os.environ.get("LLM_BASELINE_MODEL", "claude-haiku-5-5")
OUT = Path(__file__).parent / "predictions_llm_baseline.jsonl"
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


def selfcheck() -> None:
    assert parse_yes_no("YES") is True
    assert parse_yes_no(" no. ") is False
    assert parse_yes_no("Yes, it is.") is True
    assert parse_yes_no("maybe") is None
    assert parse_yes_no("") is None
    print("selfcheck passed")


def main() -> None:
    key = os.environ.get("ANTHROPIC_API_KEY")
    if not key:
        sys.exit("ANTHROPIC_API_KEY is not set. Run with --selfcheck to test the parser offline.")
    rows = [r for r in load_dataset() if r.get("input")]
    counts = defaultdict(lambda: [0, 0, 0, 0])  # tp, fp, fn, tn
    unparsed = 0
    with OUT.open("w", encoding="utf-8") as out:
        for r in rows:
            reply = ask(r["input"], key)
            pred = parse_yes_no(reply)
            if pred is None:
                unparsed += 1
                pred = True  # fail-safe: an unreadable answer escalates
            exp = bool(r["expected_emergency"])
            idx = 0 if pred and exp else 1 if pred else 2 if exp else 3
            for key_ in ("all", r.get("surface", "unknown")):
                counts[key_][idx] += 1
            out.write(json.dumps({"id": r["id"], "expected": exp, "predicted": pred, "raw": reply,
                                  "model": MODEL, "prompt_sha256": PROMPT_SHA}) + "\n")
    for name, (tp, fp, fn, tn) in sorted(counts.items()):
        m = compute_metrics(tp, fp, fn, tn)
        print(f"{name:20s} recall={m['recall']:.3f} specificity={m['specificity']:.3f} "
              f"FP={fp} FN={fn} n={tp + fp + fn + tn}")
    print(f"unparsed replies (counted as emergency): {unparsed}")
    print(f"wrote {OUT}")


if __name__ == "__main__":
    if "--selfcheck" in sys.argv:
        selfcheck()
    else:
        main()
