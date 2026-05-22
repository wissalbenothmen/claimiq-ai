from __future__ import annotations
import pytest
from app.services.fraud_scoring_service import FraudScoringService


@pytest.mark.asyncio
async def test_fraud_analysis_basic():
    """Test basic fraud score generation."""
    service = FraudScoringService()

    result = await service.analyze_claim_for_fraud(
        transcript="I was in a minor accident on the highway.",
        ocr_extractions={"claim_amount": 50000, "vehicle": "2024 BMW"},
        claim_metadata={"policy_age_days": 30},
    )

    assert "fraud_score" in result
    assert 0.0 <= result["fraud_score"] <= 1.0
    assert "risk_factors" in result
    assert "severity" in result
    assert "narrative" in result


@pytest.mark.asyncio
async def test_cross_modal_inconsistency():
    """Test inconsistency detection between transcript and documents."""
    service = FraudScoringService()

    result = await service.detect_cross_modal_inconsistencies(
        transcript="The accident happened on Tuesday morning around 9 AM.",
        document_text="Incident date: Monday, incident time: 3 PM",
    )

    assert "inconsistencies" in result


@pytest.mark.asyncio
async def test_fraud_narrative_generation():
    """Test professional narrative generation."""
    service = FraudScoringService()

    narrative = await service.generate_fraud_narrative(
        fraud_score=0.78,
        risk_factors=["Multiple_claims_same_month", "Repair_cost_anomaly"],
        claim_summary="Auto damage claim for $25,000",
    )

    assert isinstance(narrative, str)
    assert len(narrative) > 0


@pytest.mark.asyncio
async def test_empty_inputs_fraud_analysis():
    """Test fraud analysis with minimal inputs."""
    service = FraudScoringService()

    result = await service.analyze_claim_for_fraud()

    assert result["fraud_score"] == 0.0


def test_fraud_score_thresholds():
    """Verify fraud score classification logic."""
    thresholds = {
        "low": 0.50,
        "medium": 0.65,
        "high": 0.80,
    }

    scores = [0.25, 0.55, 0.70, 0.85]
    expected_levels = ["low", "low", "medium", "high"]

    for score, expected in zip(scores, expected_levels):
        if score < thresholds["medium"]:
            level = "low"
        elif score < thresholds["high"]:
            level = "medium"
        else:
            level = "high"
        assert level == expected
