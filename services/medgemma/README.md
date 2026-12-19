# MedGemma 2 server (Dr. Smit)

Serves `google/medgemma-2-E4B-it` through an OpenAI-compatible `/v1/chat/completions` (streaming + non-streaming).
The MediCare Worker calls it first for Dr. Smit (`dr_arjun`) and falls back to the usual providers if it is down.

## 1. Run it (GPU machine)
```bash
hf auth login            # accept the model terms on huggingface.co/google/medgemma-2-E4B-it first
pip install -r requirements.txt
MEDGEMMA_API_KEY=<long random secret> uvicorn app:app --host 0.0.0.0 --port 8080
# or: docker build -t medgemma . && docker run --gpus all -e HF_TOKEN=... -e MEDGEMMA_API_KEY=... -p 8080:8080 medgemma
```
Put it behind HTTPS (Caddy/Cloudflare Tunnel). Check: `curl https://<host>/health`.

## 2. Point the Worker at it
```bash
cd workers/api
npx wrangler secret put MEDGEMMA_BASE_URL --env production   # https://<host>/v1
npx wrangler secret put MEDGEMMA_API_KEY  --env production   # same secret as above
npx wrangler deploy --env production
```
Optional vars: `MEDGEMMA_MODEL`, `MEDGEMMA_DOCTORS` (default `dr_arjun`; add `dr_ananya` to use it for her too), `MEDGEMMA_STALL_MS`.
Unset `MEDGEMMA_BASE_URL` to switch it off.

MedGemma is not a licensed clinician; the Worker's deterministic safety engine and scope guard still run before and after it.
