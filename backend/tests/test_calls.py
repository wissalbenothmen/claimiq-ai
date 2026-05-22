"""Tests for /calls router. Uses mock Whisper mode (no API key needed)."""
from __future__ import annotations

import os

import pytest


@pytest.mark.asyncio
async def test_upload_call_and_list(auth_client):
    # 1. Create a claim to attach calls to.
    claim_body = {
        "policy_number": "POL-12345",
        "claim_type": "auto_collision",
        "claimant_name": "Jane Doe",
        "claimant_email": "jane@example.com",
        "incident_date": "2026-04-01T00:00:00Z",
        "incident_description": "Water damage in kitchen",
        "claimed_amount": 4200.0,
        "coverage_type": "comprehensive",
        "coverage_limit": 100000.0,
    }
    res = await auth_client.post("/api/v1/claims", json=claim_body)
    assert res.status_code == 201, res.text
    claim_id = res.json()["id"]

    # 2. Force mock Whisper by clearing both provider keys so the service
    # returns the canned diarized transcript without any network call.
    os.environ["DEEPINFRA_API_KEY"] = ""
    os.environ["OPENAI_API_KEY"] = ""

    # 3. Upload a fake audio blob — mock mode doesn't actually read the bytes.
    files = {"file": ("call.wav", b"\x00\x01\x02fakeaudio", "audio/wav")}
    up = await auth_client.post(f"/api/v1/calls/{claim_id}/upload", files=files)
    assert up.status_code == 201, up.text
    body = up.json()
    assert body["note_type"] == "call"
    assert body["transcript_status"] == "completed"
    assert body["voice_transcript"], "transcript should be populated"
    assert isinstance(body["segments"], list) and len(body["segments"]) >= 2, body
    assert {s["speaker"] for s in body["segments"]} == {"claimant", "adjuster"}

    # 4. List endpoint returns the persisted call.
    listed = await auth_client.get(f"/api/v1/calls/{claim_id}")
    assert listed.status_code == 200
    items = listed.json()
    assert len(items) == 1
    assert items[0]["note_id"] == body["note_id"]
    assert items[0]["voice_transcript"] == body["voice_transcript"]


@pytest.mark.asyncio
async def test_upload_call_rejects_bad_extension(auth_client):
    res = await auth_client.post(
        "/api/v1/claims",
        json={
            "policy_number": "POL-X",
            "claim_type": "auto",
            "claimant_name": "Z",
            "incident_date": "2026-04-01T00:00:00Z",
            "incident_description": "x",
            "claimed_amount": 1.0,
            "coverage_type": "x",
            "coverage_limit": 1.0,
        },
    )
    claim_id = res.json()["id"]
    files = {"file": ("note.txt", b"hello", "text/plain")}
    bad = await auth_client.post(f"/api/v1/calls/{claim_id}/upload", files=files)
    assert bad.status_code == 415
    assert "Unsupported audio type" in bad.json()["detail"]


@pytest.mark.asyncio
async def test_list_calls_for_unknown_claim_404(auth_client):
    res = await auth_client.get("/api/v1/calls/00000000-0000-0000-0000-000000000000")
    assert res.status_code == 404
