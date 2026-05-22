# ClaimIQ AI — Project Structure & Design Decisions

This is the deep‑dive companion to the [root README](README.md), [`ARCHITECTURE.md`](ARCHITECTURE.md), and [`QUICKSTART.md`](QUICKSTART.md). Use those for *what* the product is and how to run it. Use this doc for *why* the code is shaped the way it is.

> **Note** — claims like "Celery workers" or "Azure Event Hub integration" describe the **target architecture** (see ARCHITECTURE §3). What's wired today is documented honestly below with a ⚠️ marker.

---

## 1. File inventory (live, post‑cleanup)

```
project_13_claimiq_ai/
├─ backend/
│  ├─ app/
│  │  ├─ __init__.py
│  │  ├─ main.py                   # FastAPI app + middleware + router mount
│  │  ├─ config.py                 # pydantic-settings, reads .env
│  │  ├─ database.py               # async engine + session dependency
│  │  ├─ auth.py                   # JWT + bcrypt + current-user dep
│  │  ├─ security/                 # RBAC + prompt-injection guard + magic-byte uploads
│  │  │  ├─ rbac.py
│  │  │  ├─ prompts.py
│  │  │  └─ uploads.py
│  │  ├─ models/                   # SQLAlchemy ORM (6 tables)
│  │  │  ├─ user.py
│  │  │  ├─ claim.py
│  │  │  ├─ claim_document.py
│  │  │  ├─ fraud_indicator.py
│  │  │  ├─ adjuster_note.py
│  │  │  └─ audit_log.py
│  │  ├─ routers/                  # 6 routers, all mounted at /api/v1
│  │  │  ├─ auth.py
│  │  │  ├─ claims.py
│  │  │  ├─ documents.py
│  │  │  ├─ fraud.py
│  │  │  ├─ calls.py
│  │  │  └─ analytics.py
│  │  └─ services/                 # business logic
│  │     ├─ fraud_scoring_service.py
│  │     ├─ claim_extractor.py
│  │     ├─ whisper_service.py
│  │     ├─ settlement_advisor.py
│  │     ├─ audit_service.py
│  │     └─ report_service.py
│  ├─ migrations/                  # raw SQL today; Alembic queued (ADR-0001)
│  ├─ tests/                       # 7 hermetic suites incl. test_security.py — 42 tests, 66% cov
│  ├─ seed_data.py                 # bootstrap user + 41 claims + fraud analysis
│  ├─ Dockerfile                   # multi-stage, non-root, healthcheck
│  ├─ .dockerignore
│  ├─ requirements.txt
│  ├─ .env.example
│  └─ README.md
├─ frontend/
│  ├─ src/
│  │  ├─ App.tsx                   # router + lazy routes + ErrorBoundary
│  │  ├─ main.tsx
│  │  ├─ api.ts                    # typed axios client
│  │  ├─ utils.ts                  # formatters + fraud helpers
│  │  ├─ vite-env.d.ts             # import.meta.env typings
│  │  ├─ index.css                 # design tokens + components
│  │  ├─ components/
│  │  │  ├─ ui/                    # design-system primitives
│  │  │  │  ├─ Button.tsx
│  │  │  │  ├─ Card.tsx
│  │  │  │  ├─ Badge.tsx
│  │  │  │  ├─ RiskBar.tsx
│  │  │  │  ├─ RiskDonut.tsx
│  │  │  │  ├─ KPICard.tsx
│  │  │  │  ├─ EmptyState.tsx
│  │  │  │  ├─ Skeleton.tsx
│  │  │  │  ├─ AIStreamingText.tsx
│  │  │  │  └─ index.ts
│  │  │  ├─ Layout.tsx             # sticky glass nav + ⌘K hint + notifications bell
│  │  │  ├─ CommandPalette.tsx     # Cmd+K / Ctrl+K palette (nav + claim search)
│  │  │  ├─ NotificationsBell.tsx  # derived alerts from claim state
│  │  │  ├─ ErrorBoundary.tsx
│  │  │  ├─ VoiceCapture.tsx
│  │  │  ├─ ContradictionDiff.tsx
│  │  │  ├─ ReportExport.tsx
│  │  │  └─ SkeletonCard.tsx       # compat re-export of ui/Skeleton
│  │  └─ pages/
│  │     ├─ LoginPage.tsx
│  │     ├─ DashboardPage.tsx
│  │     ├─ ClaimsPage.tsx
│  │     ├─ ClaimDetailPage.tsx
│  │     ├─ FraudAnalysisPage.tsx
│  │     ├─ DocumentsPage.tsx
│  │     └─ AnalyticsPage.tsx
│  ├─ index.html                   # meta + OG + SVG favicon + Inter font
│  ├─ tailwind.config.js           # tokens map to CSS variables
│  ├─ postcss.config.js
│  ├─ vite.config.ts               # :5013, proxies /api → :8013
│  ├─ vitest.config.ts             # jsdom + v8 coverage
│  ├─ tsconfig.json + tsconfig.node.json
│  ├─ .prettierrc.json, .prettierignore, .eslintrc.cjs
│  ├─ Dockerfile                   # nginx + SPA fallback
│  ├─ .dockerignore
│  ├─ .env.example
│  └─ README.md
├─ scripts/
│  └─ capture_screenshots.py        # Playwright capture for hero shots
├─ project-audit/
│  └─ screenshots/                  # 9 regenerable hero shots (PNG), incl. fraud-indicators close-up
├─ .github/
│  ├─ workflows/ci.yml              # backend + frontend + docker jobs + coverage artifacts
│  ├─ dependabot.yml                # pip + npm + actions, weekly + monthly
│  ├─ CODEOWNERS
│  └─ PULL_REQUEST_TEMPLATE.md
├─ .husky/
│  ├─ pre-commit                    # lint-staged
│  └─ commit-msg                    # commitlint
├─ commitlint.config.cjs
├─ docker-compose.yml               # Postgres + Redis + API + web
├─ package.json                     # monorepo root — husky/commitlint/lint-staged
├─ README.md
├─ ARCHITECTURE.md
├─ QUICKSTART.md
├─ DEPLOYMENT.md
├─ CONTRIBUTING.md
├─ SECURITY.md                      # vulnerability reporting + hardening baseline
├─ LICENSE                          # proprietary
└─ PROJECT_STRUCTURE.md
```

## 2. Key technical decisions

| # | Decision | Why |
|---|---|---|
| 1 | **Async FastAPI + async SQLAlchemy 2** | I/O‑heavy workload (LLMs, Whisper, OCR). Sets us up for the worker layer without rewriting routers. |
| 2 | **Pydantic v2 schemas at the router boundary** | `model_config = ConfigDict(from_attributes=True)`, `model_dump()`. Clean serialization, free OpenAPI. |
| 3 | **UUID v4 primary keys** | PII‑safe URLs. No incremental enumeration of claims. |
| 4 | **Tenant column on every table** | Keeps the door open for true RLS without a data migration. App‑level filter today (⚠️ DB‑level RLS queued). |
| 5 | **Immutable AuditLog** | Append‑only. Anything that mutates a claim writes an event. Powers regulatory exports. |
| 6 | **Vite + React 18 + TS strict** | Fast HMR, easy code‑splitting, real types at the boundary. Routes are `React.lazy`. |
| 7 | **Design tokens via CSS variables → Tailwind** | One file (`index.css`) re‑themes the whole product. Tailwind tokens reference vars. |
| 8 | **`MOCK_WHISPER=true` mode** | Tests + offline dev hit no paid API. Same code path; pure substitution at the provider boundary. |
| 9 | **SQLite in‑memory for tests** | Hermetic, ~3s suite startup. Production runs on PostgreSQL. |
| 10 | **`React.lazy` route split** | Recharts no longer in the main bundle. Analytics chunk is the only big page. |
| 11 | **`ErrorBoundary` at the app root** | One place to plug Sentry (queued) and one fallback UI. |
| 12 | **Glass + AI conic‑border for "thinking" states** | Communicates AI activity without spinners. Used on Card variant `ai`. |

## 3. Honest gap list (what to ship next)

Tracked publicly so they can't be hidden during planning. Each maps to a step in [`ARCHITECTURE.md`](ARCHITECTURE.md) §3 and is acknowledged in [`SECURITY.md`](SECURITY.md).

| State | Item |
|---|---|
| ✅ done | Magic-byte upload validation (`app/security/uploads.py`) |
| ✅ done | Prompt-injection guard helpers (`app/security/prompts.py`) |
| ✅ done | RBAC dependency available (`app/security/rbac.require_role`) |
| ⚠️ | RBAC isn't *applied* to every mutation route yet — adopt route-by-route |
| ⚠️ | No Celery / Redis worker layer — Whisper, GPT, PDF still run inline |
| ⚠️ | Token in `localStorage` — HttpOnly-cookie migration queued |
| ⚠️ | DB-level RLS missing — tenant isolation is app-only |
| ⚠️ | Money stored as `FLOAT` — `DECIMAL(15,2)` migration queued |
| ⚠️ | No FK constraints / `ON DELETE CASCADE` |
| ⚠️ | No Alembic — schema created from models at boot |

## 4. Compliance map (claims vs reality)

| Claim | Today | Gap |
|---|---|---|
| NAIC AI explainability | Fraud analysis returns indicator list + confidence + narrative | SHAP per‑feature attribution not yet exposed |
| GDPR audit trail | `audit_logs` append‑only | DSAR export endpoint queued |
| Solvency II decision log | All status changes + fraud‑score updates audited | Hash‑chain across rows queued |
| Multi‑tenant isolation | `tenant_id` filter in every router | DB‑level RLS queued |
| RBAC | `role` recorded | `@require_role` decorator queued |
| OAuth2 + JWT | ✓ | Refresh tokens + HttpOnly cookie queued |
| PII redaction | Out‑of‑scope today | Regex+ML redaction queued |

## 5. Extensibility points

| You want to… | Touch |
|---|---|
| Add a new document type | `services/claim_extractor.py` + classifier in `routers/documents.py` |
| Add a new fraud rule | `services/fraud_scoring_service.py` (rule engine block) |
| Add a new role | `models/user.py` (allowed values) + a `@require_role` once that lands |
| Add a new analytics widget | `routers/analytics.py` (query) + `pages/AnalyticsPage.tsx` (chart) |
| Swap LLM provider | `services/fraud_scoring_service.py`; future work moves this behind a `LLMProvider` factory |
| New page in the UI | `pages/Foo.tsx` + lazy route in `App.tsx` + nav entry in `Layout.tsx` |

## 6. Integration points (target)

| System | Used for | Status |
|---|---|---|
| OpenAI / DeepInfra | Fraud narrative, Whisper transcription | ✓ today |
| PostgreSQL | OLTP store | ✓ today |
| Azure Document Intelligence | OCR | optional today, queued for default use |
| Redis | Cache + queue | reserved env vars only |
| Celery / RQ | Worker pool | queued |
| Azure Event Hub / Kafka | FNOL ingestion | not implemented |
| Guidewire / Duck Creek | Decision write‑back | not implemented |
| Sentry / OTel / Prometheus | Observability | queued |

---

For the *visual* design rationale (tokens, primitives, motion), see `frontend/README.md`. For the data‑model and target architecture, see `ARCHITECTURE.md`.
