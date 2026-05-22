# ClaimIQ AI

> Catches every cross-modal P&C claim fraud signal — financial, text, pattern, voice ↔ document — with per-indicator confidence in seconds, instead of the SIU's days-long workup.

<p align="center">
  <img src="docs/screenshots/01_HERO_cross_modal_fraud.png" alt="ClaimIQ fraud indicators close-up with filter pills ALL / FINANCIAL / TEXT / PATTERN / CROSS-MODAL / NETWORK and two triggered indicators — Elevated Claim Amount at 78 percent confidence and Suspicious Keyword Total Loss at HIGH severity." width="720">
</p>

---

## The problem

P&C insurance Special Investigation Units (SIU) review **5–10 % of claims**, but suspicious indicators sit across multiple modalities: financial (elevated amount), text (suspicious keyword), pattern (claim history), and cross-modal (the claimant's voice statement disagrees with the documents). Manual triage means analysts pivot between four systems. SIU caseloads back up; high-fraud claims pay out before review.

## What this does

ClaimIQ ingests the claim with all evidence: written description, supporting documents, voice calls between adjuster and claimant. It runs a cross-modal fraud-scoring engine across six taxonomies (Financial / Text / Pattern / Cross-Modal / Network) and emits indicators with per-indicator confidence. The cross-modal indicator is the differentiator: it flags places where the claimant's voice statement contradicts the documents (e.g., voice says "first time it happened" while a prior claim sits in the network). One-click PDF export of the fraud brief goes to SIU.

## Real-world scenario

> Adjuster Sarah submits a claim from a customer reporting a total-loss collision: amount $48,000, voice statement attached, supporting photos. ClaimIQ surfaces: **Elevated Claim Amount — TRIGGERED — MEDIUM — Claimed amount $48,000 is elevated (>$40,000) — 78 % confidence**; **Suspicious Keyword: "Total Loss" — TRIGGERED — HIGH**; **Cross-Modal — TRIGGERED — voice says "first claim ever" but the network shows two prior P&C claims in 2023**. Sarah escalates to SIU with the brief PDF; SIU prioritises this claim over the 30 lower-risk claims also in queue.

## Why it saves time

| Metric | Manual approach | ClaimIQ | Improvement |
|---|---|---|---|
| Per-claim cross-modal review | days, often skipped | **seconds with per-indicator confidence** | qualitative |
| Coverage | 5–10 % sampling | 100 % screening | systematic |
| SIU prioritisation | by gut | by ranked composite score | qualitative |

## Key features

- **6-taxonomy fraud-indicator filter pills** — ALL / FINANCIAL / TEXT / PATTERN / CROSS-MODAL / NETWORK.
- **Per-indicator confidence score**.
- **Cross-modal voice ↔ document analyser**.
- **Diarised Whisper transcription** of adjuster/claimant calls.
- **Side-by-side ContradictionDiff React component** with severity badges.
- **One-click fraud brief PDF** for SIU.
- **Command palette (⌘K)** for power users.

## How it works

The non-obvious decision was to **lift fraud indicators to filterable first-class objects**, not bury them behind a single fraud score. SIU analysts work top-down through indicator types: a network analyst clicks the NETWORK pill and sees only network signals; a voice analyst clicks CROSS-MODAL and sees only voice-vs-document contradictions. The composite score still exists for triage, but the daily workflow lives in the filtered views.

## Architecture

```mermaid
flowchart LR
    Claim[Claim + Description + Photos] --> Fin[Financial Indicators]
    Claim --> Text[Text Indicators]
    Claim --> Pattern[Pattern Indicators]
    Voice[Adjuster/Claimant Call] -->|Whisper diarised| Cross[Cross-Modal Indicators]
    Network[(Prior Claim Network)] --> Net[Network Indicators]
    Fin --> Composite[Composite Fraud Score]
    Text --> Composite
    Pattern --> Composite
    Cross --> Composite
    Net --> Composite
    Composite --> Brief[Fraud Brief PDF]
```

## Screenshots

### Fraud indicators with cross-modal filter

<img src="docs/screenshots/01_HERO_cross_modal_fraud.png" alt="Filterable fraud indicators with the cross-modal pill highlighted." width="720">

### Fraud analysis split view

<img src="docs/screenshots/02_fraud_analysis.png" alt="Fraud analysis split view." width="640">

### Claim detail (high risk)

<img src="docs/screenshots/03_high_risk_claim.png" alt="High-risk claim detail with composite score." width="640">

### Command palette

<img src="docs/screenshots/04_command_palette.png" alt="Command palette ⌘K." width="640">

### Analytics dashboard

<img src="docs/screenshots/05_analytics_dashboard.png" alt="Claims analytics dashboard." width="640">

### Dashboard

<img src="docs/screenshots/06_dashboard.png" alt="Main dashboard." width="640">

### Claims list

<img src="docs/screenshots/07_claims_list.png" alt="Claims list with risk-coloured rows." width="640">

### Documents

<img src="docs/screenshots/08_documents.png" alt="Supporting documents for the claim." width="640">

## Stack

- **Backend:** `fastapi`, `sqlalchemy` + PostgreSQL, `openai` SDK via DeepInfra (Whisper Large v3, diarised), GPT for the cross-modal fraud scorer, `reportlab` for the fraud brief PDF.
- **Frontend:** `react` + `vite` + `react-router-dom`, `@tanstack/react-query`, `cmdk`, custom ContradictionDiff component.
- **Infra:** Docker Compose (api, worker, postgres, redis, frontend).

## Quick start

```bash
git clone https://github.com/wissalbenothmen/claimiq-ai.git
cd claimiq-ai
cp .env.example .env   # DEEPINFRA_API_KEY, OPENAI_API_KEY, JWT_SECRET
docker compose up -d
# API: http://localhost:8013/docs — UI: http://localhost:5013
```

## Limitations

- **Auto + property P&C today.** Workers-comp and health-claim fraud have their own indicator taxonomies that need separate detectors.
- **English voice calls only.** Bilingual claimants need re-tuned diarisation.
- **Network-graph indicators are seeded.** Cross-carrier fraud rings require external data partnerships not yet integrated.
- **No carrier-system bidirectional sync.** Claims flow into ClaimIQ via API or upload; deeper integration with Guidewire / Duck Creek is roadmap.

## Roadmap

- [ ] Workers-comp + health-claim indicator packs.
- [ ] Cross-carrier fraud-ring data partnerships.
- [ ] Bidirectional sync with Guidewire / Duck Creek.
- [ ] Multilingual claimant voice support.
- [x] 6-taxonomy fraud-indicator filtering.
- [x] Cross-modal voice ↔ document analyser.
- [x] Per-indicator confidence scores.
- [x] One-click fraud brief PDF.

## What I learned

- **Filterable fraud indicators** beat a single composite score for SIU workflow — each analyst type works their own slice.
- **Cross-modal contradictions** are the indicators competitors miss; surfacing them at parity with the financial indicators changed how the SIU works the queue.

## License

Released under the [MIT License](LICENSE).

## Acknowledgements

Built with [FastAPI](https://fastapi.tiangolo.com/), [SQLAlchemy](https://www.sqlalchemy.org/), [React](https://react.dev/), [TanStack Query](https://tanstack.com/query), [Whisper](https://github.com/openai/whisper) via [DeepInfra](https://deepinfra.com/), and [ReportLab](https://www.reportlab.com/).
