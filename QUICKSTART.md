# QUICKSTART — 10 minutes to a running ClaimIQ AI

> Backend on `:8013`, frontend on `:5013`. The Vite dev server proxies `/api` to the backend, so you never deal with CORS in dev.

## Prerequisites

- Python 3.10+
- Node.js 18+
- PostgreSQL 14+ (or skip — see §6 for SQLite first-boot)
- (Optional) OpenAI / DeepInfra API keys. Without them, set `MOCK_WHISPER=true` and you still get the full UI on deterministic demo data.

## 1. Backend

```bash
cd backend

python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# macOS / Linux:
source .venv/bin/activate

pip install -r requirements.txt
cp .env.example .env
```

Edit `.env`. The minimum to boot:

```env
SECRET_KEY=<32+ hex chars>
DATABASE_URL=postgresql+asyncpg://localhost:5432/claimiq   # or SQLite — see §6
MOCK_WHISPER=true        # safe default for first boot
OPENAI_API_KEY=          # optional with MOCK_WHISPER=true
DEEPINFRA_API_KEY=
```

Generate a strong `SECRET_KEY`:

```bash
# PowerShell
-join ((1..32) | %{ '{0:x}' -f (Get-Random -Maximum 16) })
# bash
openssl rand -hex 32
```

Seed demo data and run the API:

```bash
python seed_data.py           # bootstraps demo user + 41 claims + fraud analysis
python -m uvicorn app.main:app --reload --port 8013
```

Smoke-test:

- `http://localhost:8013/health` → `{"status":"ok"}`
- `http://localhost:8013/docs` → Swagger UI

## 2. Frontend

In a second terminal:

```bash
cd frontend
npm install
cp .env.example .env.local        # defaults work for local dev
npm run dev                       # http://localhost:5013
```

## 3. Log in

Open `http://localhost:5013` and sign in with the seeded account:

- email: **`demo@claimiq.com`**
- password: **`demo1234`**

## 4. Tour the product

1. **Dashboard** — KPI cards with sparklines, AI daily recap (streamed), funnel, high-risk panel with real claimants, recent claims.
2. **Press ⌘K** (or Ctrl K) — instant command palette. Jump to any page or any claim by number/name.
3. **Notifications bell** — surfaces critical-risk and pending-approval claims.
4. **Claims** — quick filters (status + risk), risk heat bars, click any row to open the detail.
5. **Claim detail** — sticky section rail, status guardrails, fraud donut, streaming AI narrative, voice capture, voice ↔ documents cross-validation, one-click PDF report.
6. **Fraud analysis** — left rail with risk indicator per claim, donut + tabbed indicators (Financial / Text / Pattern / Cross-modal / Network).
7. **Documents** — drag-and-drop with live OCR extraction preview pane.
8. **Analytics** — multimodal trend charts with an AI executive summary.

## 5. Don't have Postgres handy?

For the fastest first boot, point at SQLite:

```env
DATABASE_URL=sqlite+aiosqlite:///./claimiq_dev.db
```

The test suite already uses SQLite in-memory, so this path is well exercised.

## 6. Run the tests

```bash
# Backend — 42 tests, 66% coverage
cd backend
MOCK_WHISPER=true pytest

# Frontend — 36 tests, full CI gate
cd frontend
npm run ci          # typecheck + lint + format + test + build
```

Both are hermetic — no network, no paid APIs.

## 7. Docker (one-command full stack)

```bash
export SECRET_KEY=$(openssl rand -hex 32)
docker compose up --build
# Frontend: http://localhost:5013 (nginx + built SPA)
# API:      http://localhost:8013
# Postgres + Redis come up automatically.
```

The compose file *refuses* to start without `SECRET_KEY` — by design.

## 8. Regenerating screenshots

After making UI changes you can regenerate every marketing shot:

```bash
# Terminal 1
cd backend && python -m uvicorn app.main:app --port 8013

# Terminal 2
cd frontend && npm run dev

# Terminal 3
pip install playwright && playwright install chromium
python scripts/capture_screenshots.py
# → project-audit/screenshots/*.png
```

## 9. Common pitfalls

| Symptom | Fix |
|---|---|
| Frontend can't reach API | Confirm `npm run dev` printed `:5013`, backend printed `:8013`. Proxy is in `vite.config.ts`. |
| `SECRET_KEY` rejected at boot | Must be ≥ 32 chars and not a known weak default. |
| `OPENAI_API_KEY` missing crash on Run analysis | Set the key, or stay on `MOCK_WHISPER=true` for demo flows. |
| Whisper "balance is zero" | Set `DEEPINFRA_API_KEY` to a funded account or use `MOCK_WHISPER=true`. |
| Login fails with demo creds | Re-run `python seed_data.py`. |
| Pre-commit hook fails | Run `npx prettier --write 'frontend/src/**/*'` then re-stage. |

That's it — you're running.
