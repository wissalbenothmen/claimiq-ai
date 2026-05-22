# ClaimIQ AI — Backend

FastAPI (async) + SQLAlchemy 2 + Pydantic v2. Powers claims CRUD, fraud scoring, Whisper transcription, OCR document handling, cross‑modal validation, and PDF investigation reports.

For the full product context, see the [root README](../README.md). For the target enterprise architecture, see [`../ARCHITECTURE.md`](../ARCHITECTURE.md).

## Prerequisites

- Python 3.10+
- PostgreSQL 14+ (SQLite is fine for the first boot — see `QUICKSTART.md`)
- OpenAI key + DeepInfra key (optional — set `MOCK_WHISPER=true` to skip)

## Run

```bash
python -m venv .venv
.\.venv\Scripts\Activate.ps1      # PowerShell
# source .venv/bin/activate        # bash

pip install -r requirements.txt
cp .env.example .env               # see "Environment" below

# One-shot schema (Alembic adoption is queued — ADR-0001)
python - <<'PY'
import asyncio
from app.database import Base, engine
async def go():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
asyncio.run(go())
PY

python seed_data.py                # 22 demo claims + demo adjuster
uvicorn app.main:app --reload --port 8013
```

- Swagger: `http://localhost:8013/docs`
- ReDoc: `http://localhost:8013/redoc`
- Health: `http://localhost:8013/health`

## Environment

Single source of truth — backend reads `.env` via `pydantic-settings`.

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `SECRET_KEY` | yes | — | JWT signing. Min 32 chars. |
| `DATABASE_URL` | yes | `postgresql+asyncpg://localhost:5432/claimiq` | Async PG URL |
| `TEST_DATABASE_URL` | no | `sqlite+aiosqlite:///:memory:` | Used by pytest |
| `ALGORITHM` | no | `HS256` | JWT algorithm |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | no | `30` | JWT TTL — tighten in prod |
| `ALLOWED_ORIGINS` | no | `http://localhost:5013` | CORS allowlist (comma‑separated) |
| `RATE_LIMIT_PER_MINUTE` | no | `60` | slowapi global limit |
| `OPENAI_API_KEY` | for AI | — | Fraud scoring + cross‑validation |
| `OPENAI_MODEL` | no | `gpt-4.1-mini` | Chat model |
| `DEEPINFRA_API_KEY` | optional | — | Preferred Whisper provider |
| `WHISPER_MODEL` | no | `openai/whisper-large-v3` | DeepInfra model id |
| `MOCK_WHISPER` | no | `false` | `true` for offline dev / CI |
| `AZURE_DI_ENDPOINT` / `AZURE_DI_KEY` | optional | — | Azure Document Intelligence |
| `AZURE_STORAGE_CONNECTION_STRING` / `AZURE_STORAGE_CONTAINER` | optional | — | Blob storage |
| `FRAUD_SCORE_THRESHOLD` | no | `0.65` | Default flag threshold |
| `OCR_CONFIDENCE_THRESHOLD` | no | `0.85` | Manual‑review floor |
| `REDIS_URL` / `CELERY_BROKER_URL` / `CELERY_RESULT_BACKEND` | future | — | Reserved for the worker layer |

## Tests

```bash
MOCK_WHISPER=true pytest -v
# Coverage
MOCK_WHISPER=true pytest --cov=app --cov-report=term-missing
```

Six suites:

- `test_auth_*` — login / token / current user
- `test_claims.py` — CRUD + status transitions
- `test_fraud_scoring.py` — rule engine + GPT layer
- `test_cross_validate.py` — voice ↔ documents pipeline
- `test_calls.py` — audio upload + Whisper (mocked)
- `test_report.py` — PDF rendering
- `test_fraud_fairness.py` — bias checks

## Project layout

```
backend/
├─ app/
│  ├─ main.py            # FastAPI app, middleware, routers
│  ├─ config.py          # pydantic-settings; reads .env
│  ├─ database.py        # async SQLAlchemy engine + session dependency
│  ├─ auth.py            # JWT + bcrypt + current-user dependency
│  ├─ models/
│  │  ├─ user.py
│  │  ├─ claim.py
│  │  ├─ claim_document.py
│  │  ├─ fraud_indicator.py
│  │  ├─ adjuster_note.py
│  │  └─ audit_log.py
│  ├─ routers/
│  │  ├─ auth.py         # /auth/register, /auth/login, /auth/me
│  │  ├─ claims.py       # /claims CRUD + recommendation + report.pdf
│  │  ├─ documents.py    # /documents upload + list + detail
│  │  ├─ fraud.py        # /fraud analyze, summary, indicators,
│  │  │                  # cross-validate, contradictions, bulk-screen
│  │  ├─ calls.py        # /calls upload + list (Whisper)
│  │  └─ analytics.py    # /analytics dashboard + trends + perf + settlement
│  └─ services/
│     ├─ fraud_scoring_service.py
│     ├─ claim_extractor.py
│     ├─ whisper_service.py
│     ├─ settlement_advisor.py
│     ├─ audit_service.py
│     └─ report_service.py
├─ migrations/           # raw SQL today; Alembic queued (ADR-0001)
├─ tests/                # see "Tests" above
├─ seed_data.py          # 22 demo claims + adjuster login
├─ requirements.txt
└─ README.md             # you are here
```

## Conventions

- Every new route registers a Pydantic request + response schema.
- Every authenticated query filters on `user.tenant_id`. DB‑level RLS is on the roadmap.
- Mutations write to `audit_logs`.
- LLM prompts go through escape helpers (planned in the worker rollout). Never splice raw text.
- Long‑running work (Whisper, GPT fraud analysis, PDF render) runs inline today and will move to Celery workers — keep new heavy work `async def` so it ports cleanly.

## What's queued

- Alembic migrations (ADR‑0001)
- Celery + Redis worker layer
- RBAC enforcement on routes (`@require_role`)
- DECIMAL money columns + FK constraints + Postgres RLS
- Prompt template + escape helpers
- Streaming SSE for the GPT narrative

See `../ARCHITECTURE.md` for the full sequence.
