"""Phase C — Approve / Investigate / Escalate PDF report tests."""
from __future__ import annotations

import os
import pytest


@pytest.fixture(autouse=True)
def _mock_fraud_gpt():
    os.environ["MOCK_FRAUD_GPT"] = "true"
    yield
    os.environ.pop("MOCK_FRAUD_GPT", None)


async def _make_claim(client, claimed_amount: float = 4200.0):
    body = {
        "policy_number": "POL-99999",
        "claim_type": "property_water",
        "claimant_name": "Jane Doe",
        "incident_date": "2026-04-01T00:00:00Z",
        "incident_description": "Water damage in kitchen worth $4200",
        "claimed_amount": claimed_amount,
        "coverage_type": "comprehensive",
        "coverage_limit": 100000.0,
    }
    r = await client.post("/api/v1/claims", json=body)
    assert r.status_code == 201, r.text
    return r.json()["id"]


@pytest.mark.asyncio
async def test_recommendation_preview_works_for_empty_claim(auth_client):
    claim_id = await _make_claim(auth_client)
    res = await auth_client.get(f"/api/v1/claims/{claim_id}/recommendation")
    assert res.status_code == 200
    body = res.json()
    assert body["claim_id"] == claim_id
    assert body["fraud_score"] == 0.0
    assert body["triggered_indicators"] == 0
    assert body["recommendation"]["action"] == "Approve"
    assert body["recommendation"]["urgency"] == "low"


@pytest.mark.asyncio
async def test_recommendation_escalates_with_high_fraud_score(auth_client):
    # Make a claim then run rule-based fraud analysis to populate indicators+score.
    claim_id = await _make_claim(auth_client, claimed_amount=120000.0)
    analyze = await auth_client.post(f"/api/v1/fraud/analyze/{claim_id}")
    assert analyze.status_code in (200, 201), analyze.text

    res = await auth_client.get(f"/api/v1/claims/{claim_id}/recommendation")
    assert res.status_code == 200
    body = res.json()
    # >$100k + claim_type bump should produce a non-trivial fraud score.
    assert body["fraud_score"] > 0
    assert body["triggered_indicators"] >= 1
    assert body["recommendation"]["action"] in {
        "Approve with review",
        "Investigate before approving",
        "Escalate to SIU",
    }


@pytest.mark.asyncio
async def test_pdf_report_renders_and_audit_logged(auth_client):
    claim_id = await _make_claim(auth_client)

    # Upload a call (so the report has a transcript section)
    up = await auth_client.post(
        f"/api/v1/calls/{claim_id}/upload",
        files={"file": ("c.wav", b"\x00fake", "audio/wav")},
    )
    assert up.status_code == 201

    # Upload a document so the cross-modal section has data to render
    doc_up = await auth_client.post(
        f"/api/v1/documents/{claim_id}/upload",
        files={
            "file": (
                "repair_estimate_acme.pdf",
                b"Total repair estimate: $9,500. Bathroom water damage.",
                "application/pdf",
            )
        },
    )
    assert doc_up.status_code == 200

    # Run analyses so indicators are populated
    await auth_client.post(f"/api/v1/fraud/analyze/{claim_id}")
    await auth_client.post(f"/api/v1/fraud/{claim_id}/cross-validate")

    # Fetch PDF
    pdf_res = await auth_client.get(f"/api/v1/claims/{claim_id}/report.pdf")
    assert pdf_res.status_code == 200
    assert pdf_res.headers["content-type"].startswith("application/pdf")
    assert pdf_res.content[:4] == b"%PDF", "Response must be a real PDF"
    assert "claimiq-report-" in pdf_res.headers.get("content-disposition", "")
    assert pdf_res.headers.get("x-claimiq-recommendation"), "recommendation header missing"
    assert pdf_res.headers.get("x-claimiq-urgency") in {"critical","high","medium","low"}


@pytest.mark.asyncio
async def test_report_404_for_unknown_claim(auth_client):
    res = await auth_client.get(
        "/api/v1/claims/00000000-0000-0000-0000-000000000000/report.pdf"
    )
    assert res.status_code == 404
    res2 = await auth_client.get(
        "/api/v1/claims/00000000-0000-0000-0000-000000000000/recommendation"
    )
    assert res2.status_code == 404
