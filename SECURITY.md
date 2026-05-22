# Security Policy

ClaimIQ AI handles insurance claims, PII, and payouts. Security reports are treated as P0.

## Reporting a vulnerability

**Please do not open a public issue.** Email **security@claimiq.ai** with:

- a short description of the issue,
- reproduction steps or a proof-of-concept,
- the commit hash or release tag you tested against,
- the impact you believe it has, and
- your preferred disclosure timeline.

We acknowledge reports within **two business days**, triage within **five**, and aim to ship a fix within **30 days** for high-severity findings. We will credit reporters in the changelog unless asked otherwise.

## Scope

- The FastAPI service (`backend/`)
- The React frontend (`frontend/`)
- The provided Docker images
- The default schema / seed data

Out of scope: third-party dependencies (file with their projects first), self-hosted forks with material modifications, social engineering against staff, denial-of-service via load testing.

## Severity & response targets

| Severity | Examples | Response | Fix target |
|---|---|---|---|
| **Critical** | Auth bypass, tenant data crossover, RCE, full account takeover | < 24 h ack, 72 h advisory | 7 days |
| **High** | Privilege escalation, sensitive PII leak, fraud-score tampering, prompt-injection that mutates decisions | < 2 business days | 30 days |
| **Medium** | Stored XSS without privilege escalation, info disclosure with limited scope | < 5 business days | 60 days |
| **Low** | Missing security headers, verbose error messages | best-effort | next release |

## Hardening baseline (today)

- JWT (HS256) with TTL; password hashing via bcrypt; secret-strength validation at startup.
- Per-route tenant filtering on every authenticated query (`user.tenant_id`).
- Strict transport (HSTS), `X-Frame-Options: DENY`, restrictive `Permissions-Policy`, `X-Content-Type-Options: nosniff`.
- Global rate limit via slowapi.
- Magic-byte file-type validation (`app/security/uploads.py`) — no extension trust.
- Prompt-injection guard helpers (`app/security/prompts.py`) — fence + sanitize untrusted user text before it reaches an LLM.
- Append-only `audit_logs` table for state mutations.
- Mock-mode (`MOCK_WHISPER=true`) so CI never touches paid AI APIs.

## Known gaps (queued — see ARCHITECTURE.md §3)

- ⚠️ JWT lives in `localStorage`; HttpOnly-cookie migration is queued.
- ⚠️ RBAC role enforcement on endpoints is wired (`require_role` dependency) but not yet applied to every mutation route.
- ⚠️ Postgres row-level security policies not enabled (tenant isolation is app-level only).
- ⚠️ Money columns are `FLOAT`; `DECIMAL(15, 2)` migration queued.
- ⚠️ Background worker queue absent — long-running AI calls run on HTTP threads.

We disclose these here rather than hide them. Each is tracked in the public roadmap.

## Secret handling

- `.env` is git-ignored. CI uses GitHub Encrypted Secrets.
- The startup `SECRET_KEY` validator rejects weak defaults and any value < 32 characters.
- If you suspect a secret leak, rotate it immediately and email security@claimiq.ai.

## Disclosure

Coordinated disclosure preferred. If a fix is not available within the targets above and the issue is being actively exploited, we will publish an advisory and request reporters give us 24 h to ship a mitigation before going public.
