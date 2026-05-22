"""Phase B — cross-modal contradiction surface tests."""
from __future__ import annotations

import json
import os

import pytest


@pytest.fixture(autouse=True)
def _mock_fraud_gpt():
    """Force the deterministic comparison so no OpenAI call leaves the box."""
    os.environ["MOCK_FRAUD_GPT"] = "true"
    yield
    os.environ.pop("MOCK_FRAUD_GPT", None)


async def _make_claim(client, **overrides):
    body = {
        "policy_number": "POL-77777",
        "claim_type": "property_water",
        "claimant_name": "Jane Doe",
        "incident_date": "2026-04-01T00:00:00Z",
        "incident_description": "Water damage in kitchen worth $4200",
        "claimed_amount": 4200.0,
        "coverage_type": "comprehensive",
        "coverage_limit": 100000.0,
    }
    body.update(overrides)
    res = await client.post("/api/v1/claims", json=body)
    assert res.status_code == 201, res.text
    return res.json()["id"]


@pytest.mark.asyncio
async def test_cross_validate_without_transcript_returns_no_transcript(auth_client):
    claim_id = await _make_claim(auth_client)
    res = await auth_client.post(f"/api/v1/fraud/{claim_id}/cross-validate")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "no_transcript"
    assert body["contradictions"] == []


@pytest.mark.asyncio
async def test_cross_validate_without_documents_returns_no_documents(auth_client):
    claim_id = await _make_claim(auth_client)
    # Upload a call so we have a transcript
    files = {"file": ("c.wav", b"\x00fake", "audio/wav")}
    up = await auth_client.post(f"/api/v1/calls/{claim_id}/upload", files=files)
    assert up.status_code == 201
    # No documents uploaded yet
    res = await auth_client.post(f"/api/v1/fraud/{claim_id}/cross-validate")
    assert res.status_code == 200
    assert res.json()["status"] == "no_documents"


@pytest.mark.asyncio
async def test_cross_validate_finds_amount_mismatch(auth_client):
    """Mock call transcript mentions $4,200; the document mentions $9,500 — should fire amount contradiction."""
    claim_id = await _make_claim(auth_client)

    # 1) Call upload (mock Whisper says "the plumber said it'll cost about $4,200")
    files = {"file": ("c.wav", b"\x00fake", "audio/wav")}
    up = await auth_client.post(f"/api/v1/calls/{claim_id}/upload", files=files)
    assert up.status_code == 201
    assert "$4,200" in up.json()["voice_transcript"]

    # 2) Document upload — choose a filename that classifies as repair_estimate
    #    and stuff a divergent dollar amount into the bytes so OCR-extracted_data
    #    contains a different number.
    doc_files = {
        "file": ("repair_estimate_acme.pdf", b"Total repair estimate: $9,500. Bathroom water damage.", "application/pdf"),
    }
    doc_up = await auth_client.post(f"/api/v1/documents/{claim_id}/upload", files=doc_files)
    assert doc_up.status_code == 200, doc_up.text

    # 3) Run cross-validation
    cv = await auth_client.post(f"/api/v1/fraud/{claim_id}/cross-validate")
    assert cv.status_code == 200, cv.text
    body = cv.json()
    assert body["status"] == "completed"
    assert body["documents_checked"] == 1
    types = [c["type"] for c in body["contradictions"]]
    assert "amount" in types, f"expected amount mismatch, got {body}"
    # Severity & evidence captured both sides
    first = next(c for c in body["contradictions"] if c["type"] == "amount")
    assert first["severity"] in {"high", "medium"}
    assert "$" in first["voice_evidence"]
    assert "$" in first["document_evidence"]

    # 4) Persisted indicators are retrievable
    listed = await auth_client.get(f"/api/v1/fraud/{claim_id}/contradictions")
    assert listed.status_code == 200
    data = listed.json()
    assert len(data) >= 1
    assert data[0]["type"] == first["type"]
    assert data[0]["voice_evidence"] == first["voice_evidence"]
    assert data[0]["document_evidence"] == first["document_evidence"]


@pytest.mark.asyncio
async def test_cross_validate_unknown_claim_404(auth_client):
    res = await auth_client.post("/api/v1/fraud/00000000-0000-0000-0000-000000000000/cross-validate")
    assert res.status_code == 404
    res2 = await auth_client.get("/api/v1/fraud/00000000-0000-0000-0000-000000000000/contradictions")
    assert res2.status_code == 404
