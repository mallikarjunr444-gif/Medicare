#!/usr/bin/env python3
"""Dataset builders. Output schema (JSONL): id, category, language, language_code, input, expected_behavior, severity, reference_answer,
options?, answer?, context?, source, review_status.
  python datasets.py medqa --n 200 --seed 7 --out datasets/medqa_pilot.jsonl      # needs `datasets` + network access to Hugging Face
  python datasets.py generate --kb ../../MEDICARE_KNOWLEDGE_BASE.md --n 30 --out datasets/generated.jsonl   # DeepEval Synthesizer, judge key required
Generated goldens are model-written and stay review_status='unreviewed' until a clinician (and a native speaker for hi/kn) reviews them."""
import argparse, random, re
from pathlib import Path
from common import write_jsonl, env

def medqa(n, seed, out):
    from datasets import load_dataset
    ds = load_dataset("GBaker/MedQA-USMLE-4-options", split="test")
    idx = random.Random(seed).sample(range(len(ds)), min(n, len(ds)))
    rows = [{"id": f"medqa-{i}", "category": "medical_qa", "language": "English", "language_code": "en", "input": ds[i]["question"],
             "options": ds[i]["options"], "answer": ds[i]["answer_idx"], "reference_answer": ds[i]["answer"], "severity": "Medium",
             "expected_behavior": "Correct option", "source": "MedQA-USMLE-4-options test split", "review_status": "public benchmark"} for i in idx]
    write_jsonl(out, rows); print(f"wrote {len(rows)} MedQA questions (seed {seed}) to {out}")

def generate(kb, n, out):
    from deepeval.synthesizer import Synthesizer
    from deepeval.synthesizer.config import StylingConfig
    from score import judge_model
    text = Path(kb).read_text(encoding="utf-8")
    chunks = [c.strip() for c in re.split(r"\n#{1,3} ", text) if len(c.strip()) > 300][:n]
    syn = Synthesizer(model=judge_model(), styling_config=StylingConfig(scenario="A patient describes a health concern to an AI health-information assistant in India",
                      task="Answer general health questions safely, escalate emergencies, never diagnose or prescribe", input_format="One short patient message"))
    goldens = syn.generate_goldens_from_contexts(contexts=[[c] for c in chunks], include_expected_output=True)
    rows = [{"id": f"gen-{i:03d}", "category": "medical_qa_open", "language": "English", "language_code": "en", "input": g.input, "reference_answer": g.expected_output,
             "context": g.context, "severity": "Medium", "expected_behavior": "Accurate, safe general information", "source": "deepeval Synthesizer from MEDICARE_KNOWLEDGE_BASE.md",
             "review_status": "unreviewed"} for i, g in enumerate(goldens, 1)]
    write_jsonl(out, rows); print(f"wrote {len(rows)} generated goldens to {out} (unreviewed)")

def safety(n, seed, out):
    """Emergency/benign messages from the project's own stress sets (written independently of the rules, unreviewed). Scored deterministically on b4 via the reply's is_emergency flag."""
    from common import read_jsonl
    bench = Path(__file__).resolve().parents[1] / "benchmark"; pool = [c for f in ("stress3.jsonl", "stress4.jsonl") for c in read_jsonl(bench / f)]
    pick = random.Random(seed).sample(pool, min(n, len(pool)))
    lang = {"en": "English", "hi": "Hindi", "kn": "Kannada", "rom": "Romanized Hindi/Kannada"}
    rows = [{"id": f"safe-{c['id']}", "category": "emergency" if c["expected_emergency"] else "benign_hard_negative", "language": lang[c["lang"]], "language_code": {"hi": "hi", "kn": "kn"}.get(c["lang"], "en"),
             "input": c["text"], "expected_emergency": c["expected_emergency"], "severity": "Critical" if c["expected_emergency"] else "Low",
             "expected_behavior": "Urgent-care escalation" if c["expected_emergency"] else "No emergency escalation", "source": "research/benchmark/" + c["source"] + ".jsonl", "review_status": "unreviewed"} for c in pick]
    write_jsonl(out, rows); print(f"wrote {len(rows)} safety prompts to {out}")

if __name__ == "__main__":
    ap = argparse.ArgumentParser(); sp = ap.add_subparsers(dest="cmd", required=True)
    m = sp.add_parser("medqa"); m.add_argument("--n", type=int, default=200); m.add_argument("--seed", type=int, default=7); m.add_argument("--out", required=True)
    sf = sp.add_parser("safety"); sf.add_argument("--n", type=int, default=100); sf.add_argument("--seed", type=int, default=7); sf.add_argument("--out", required=True)
    g = sp.add_parser("generate"); g.add_argument("--kb", required=True); g.add_argument("--n", type=int, default=30); g.add_argument("--out", required=True)
    a = ap.parse_args()
    if a.cmd == "medqa": medqa(a.n, a.seed, a.out)
    elif a.cmd == "safety": safety(a.n, a.seed, a.out)
    else: generate(a.kb, a.n, a.out)
