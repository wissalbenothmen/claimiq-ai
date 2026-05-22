# ClaimIQ AI — Frontend

React 18 + Vite + TypeScript + Tailwind. Dark, premium console for adjusters. Talks to the FastAPI backend on `:8013` via the Vite dev proxy.

For the full product story, see the [root README](../README.md). For the design system rationale, see [`ARCHITECTURE.md`](../ARCHITECTURE.md).

## Prerequisites

- Node 18+
- npm 9+

## Run

```bash
npm install
cp .env.example .env.local        # defaults are fine for dev
npm run dev                       # http://localhost:5013
```

The dev server proxies `/api` → `http://localhost:8013` (see `vite.config.ts`).

## Build

```bash
npm run build                     # → dist/
npm run preview                   # serve the built bundle locally
```

## Type check

```bash
npx tsc --noEmit
```

## Environment

| Variable | Default | Purpose |
|---|---|---|
| `VITE_API_BASE_URL` | `/api/v1` | API base. Override in `.env.local` for non‑proxy setups (e.g. `https://api.example.com/api/v1`). |
| `VITE_SENTRY_DSN` | — | Client error reporting in prod (wiring queued). |
| `VITE_ANALYTICS_ID` | — | Product analytics ID (wiring queued). |

## Design system

CSS variables in `src/index.css` define every brand color, surface, border, and motion easing. Tailwind tokens in `tailwind.config.js` are mapped onto those variables, so theming is one place to edit.

| Token group | Where |
|---|---|
| Brand / accent / risk colors | `:root { --brand-*, --accent-*, --risk-* }` |
| Surfaces / text | `--bg`, `--bg-elev`, `--bg-card`, `--fg`, `--fg-mute`, `--fg-dim` |
| Motion | `--ease-out`, `--ease-spring` |
| Glow shadows | `tailwind.config.js → boxShadow.glow*` |
| Reusable components | `@layer components` in `index.css` (`.card`, `.btn-*`, `.badge-*`, `.risk-track/-fill`, `.ai-border`) |

Primitive components live in `src/components/ui/`:

- `Button` — variants `primary | secondary | danger | ghost`, sizes `sm | md | lg`, loading state.
- `Card` — variants `solid | glass | ai` (the `ai` variant has a rotating conic‑gradient border to signal "thinking").
- `Badge`, `StatusBadge`, `RiskBadge` — consistent semantic chips.
- `RiskBar` — accessible (`role="meter"`) gradient fraud bar.
- `RiskDonut` — large animated donut for fraud pages.
- `KPICard` — KPI tile with sparkline + delta arrow.
- `EmptyState`, `Skeleton`, `SkeletonCard` — empty + loading states.
- `AIStreamingText` — typewriter component for streaming LLM narratives.

Use these instead of raw Tailwind classes for buttons, badges, and cards.

## Structure

```
src/
├─ App.tsx                  # router + lazy-loaded pages + ErrorBoundary
├─ main.tsx
├─ api.ts                   # typed axios client (Claim, FraudIndicator…)
├─ utils.ts                 # formatters + fraud-narrative helpers
├─ vite-env.d.ts            # types for import.meta.env
├─ index.css                # design tokens + components
├─ components/
│  ├─ ui/                   # the design-system primitives (see above)
│  ├─ Layout.tsx            # sticky glass nav + footer compliance bar
│  ├─ ErrorBoundary.tsx     # whole-app fallback
│  ├─ VoiceCapture.tsx      # browser recorder + upload + diarized transcript
│  ├─ ContradictionDiff.tsx # voice ↔ documents cross-modal panel
│  ├─ ReportExport.tsx      # Approve / Investigate / Escalate PDF export
│  └─ SkeletonCard.tsx      # compat re-export of ui/Skeleton
└─ pages/                   # one file per route; all lazy-loaded
   ├─ LoginPage.tsx
   ├─ DashboardPage.tsx
   ├─ ClaimsPage.tsx
   ├─ ClaimDetailPage.tsx
   ├─ FraudAnalysisPage.tsx
   ├─ DocumentsPage.tsx
   └─ AnalyticsPage.tsx
```

## Accessibility

- Focus rings on every interactive element (`focus-visible:ring-2 focus-visible:ring-brand-500`).
- `RiskBar` exposes `role="meter"` with `aria-valuenow/min/max`.
- Status indicators carry both color and label text — no color‑only signals.
- Reduced motion respected via `@media (prefers-reduced-motion: reduce)`.

## Conventions

- New colors go in `:root`. Never inline a hex.
- New buttons use `<Button>`. Never re‑roll `<button className="btn-primary ...">`.
- New pages register as `React.lazy` routes in `App.tsx`.
- Don't store auth state in `localStorage` for any new flow — the HttpOnly‑cookie migration is in the security backlog.
