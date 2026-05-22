# Architecture — ClaimIQ AI

## Overview
ClaimIQ AI is a React + FastAPI application for insurance claims processing. The frontend submits and tracks claims while the backend orchestrates AI pipelines for fraud detection, document OCR, and voice transcription. All decisions are stored with a tamper-evident audit trail.

## Component Diagram
```
Browser (React SPA, :5013)
        │
        │ REST API
        ▼
FastAPI Backend (:8013)
  ├── Auth Router         (/api/v1/auth)
  ├── Claims Router       (/api/v1/claims)
  ├── Documents Router    (/api/v1/documents)
  ├── Fraud Router        (/api/v1/fraud)
  ├── Analytics Router    (/api/v1/analytics)
  └── AI Pipeline
        ├── OpenAI GPT-4.1-mini (narrative & fraud analysis)
        ├── OpenAI Whisper      (voice transcription)
        └── Azure Document Intelligence (OCR)
        │
        ▼
SQLite Database (SQLAlchemy ORM)
```

## Modules
**Backend**: `main.py`, `models/`, `routers/`, `services/`, `database.py`, `auth.py`, `config.py`
**Frontend**: `pages/`, `components/`, `api.ts`

## Auth Flow
1. POST `/api/v1/auth/login` → JWT token
2. Token stored in localStorage
3. `Authorization: Bearer <token>` header on all requests

## Fraud Pipeline
1. Claim submitted → documents uploaded → OCR extracts structured fields
2. Fraud router triggers multi-signal analysis: rule-based + GPT-4.1-mini narrative + cross-modal comparison
3. Fraud score (0.0–1.0) stored with SHAP explanation
4. Scores above `FRAUD_SCORE_THRESHOLD` (default 0.65) are auto-escalated
