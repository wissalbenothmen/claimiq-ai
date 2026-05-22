from __future__ import annotations
import uuid
from datetime import datetime, timezone
import pytest


@pytest.mark.asyncio
async def test_create_claim(auth_client, db_session):
    """Test claim creation endpoint."""
    response = await auth_client.post(
        "/api/v1/claims",
        json={
            "policy_number": "POL-2024-001",
            "claim_type": "auto",
            "claimant_name": "John Doe",
            "claimant_email": "john@example.com",
            "incident_date": datetime.now(timezone.utc).isoformat(),
            "incident_description": "Vehicle collision",
            "claimed_amount": 25000.0,
            "coverage_type": "collision",
            "coverage_limit": 50000.0,
            "deductible": 500.0,
        },
    )

    assert response.status_code == 201
    data = response.json()
    assert data["policy_number"] == "POL-2024-001"
    assert data["status"] == "submitted"
    assert data["claim_type"] == "auto"
    assert data["claimed_amount"] == 25000.0


@pytest.mark.asyncio
async def test_get_claim(auth_client, db_session):
    """Test retrieving a claim."""
    create_response = await auth_client.post(
        "/api/v1/claims",
        json={
            "policy_number": "POL-2024-002",
            "claim_type": "property",
            "claimant_name": "Jane Smith",
            "incident_date": datetime.now(timezone.utc).isoformat(),
            "incident_description": "Home damage",
            "claimed_amount": 75000.0,
            "coverage_type": "comprehensive",
            "coverage_limit": 100000.0,
            "deductible": 1000.0,
        },
    )

    assert create_response.status_code == 201
    claim_id = create_response.json()["id"]

    get_response = await auth_client.get(f"/api/v1/claims/{claim_id}")
    assert get_response.status_code == 200
    data = get_response.json()
    assert data["id"] == claim_id
    assert data["policy_number"] == "POL-2024-002"


@pytest.mark.asyncio
async def test_list_claims(auth_client, db_session):
    """Test listing claims."""
    await auth_client.post(
        "/api/v1/claims",
        json={
            "policy_number": "POL-2024-003",
            "claim_type": "health",
            "claimant_name": "Bob Johnson",
            "incident_date": datetime.now(timezone.utc).isoformat(),
            "incident_description": "Medical expenses",
            "claimed_amount": 5000.0,
            "coverage_type": "medical",
            "coverage_limit": 10000.0,
            "deductible": 100.0,
        },
    )

    list_response = await auth_client.get("/api/v1/claims")
    assert list_response.status_code == 200
    claims = list_response.json()
    assert isinstance(claims, list)
    assert len(claims) >= 1


@pytest.mark.asyncio
async def test_update_claim_status(auth_client, db_session):
    """Test claim status transition."""
    create_response = await auth_client.post(
        "/api/v1/claims",
        json={
            "policy_number": "POL-2024-004",
            "claim_type": "auto",
            "claimant_name": "Alice Wonder",
            "incident_date": datetime.now(timezone.utc).isoformat(),
            "incident_description": "Minor fender bender",
            "claimed_amount": 3000.0,
            "coverage_type": "collision",
            "coverage_limit": 50000.0,
            "deductible": 500.0,
        },
    )

    claim_id = create_response.json()["id"]

    update_response = await auth_client.patch(
        f"/api/v1/claims/{claim_id}/status",
        json={"status": "under_review"},
    )

    assert update_response.status_code == 200
    data = update_response.json()
    assert data["status"] == "under_review"


@pytest.mark.asyncio
async def test_claim_not_found(auth_client):
    """Test retrieving non-existent claim."""
    fake_id = str(uuid.uuid4())
    response = await auth_client.get(f"/api/v1/claims/{fake_id}")
    assert response.status_code == 404


@pytest.mark.asyncio
async def test_list_claims_by_status(auth_client):
    """Test filtering claims by status."""
    response = await auth_client.get("/api/v1/claims?status=submitted")
    assert response.status_code == 200
    claims = response.json()
    assert isinstance(claims, list)
    for claim in claims:
        assert claim["status"] == "submitted"
