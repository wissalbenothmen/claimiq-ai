"""
P13 — Fraud Scoring Safety Gate.
Insurance fraud scores are risk indicators — not final determinations.
Human adjuster review is always required before claim rejection.
"""
import logging
import uuid
from dataclasses import dataclass

logger = logging.getLogger(__name__)

HUMAN_REVIEW_THRESHOLD = 0.30    # Any score above this requires human review
AUTO_APPROVE_THRESHOLD = 0.10    # Score below this: can auto-approve (low risk)
LARGE_CLAIM_THRESHOLD = 50_000   # Always require human for large claims


def evaluate_fraud_score(fraud_score: float, claim_amount: float) -> dict:
    """
    Apply safety gate to fraud model output.
    Returns routing decision with mandatory human review for high scores.
    """
    audit_id = str(uuid.uuid4())

    # Large claims always require human — regardless of fraud score
    if claim_amount >= LARGE_CLAIM_THRESHOLD:
        action = "HUMAN_REVIEW_REQUIRED"
        reason = f"Claim amount ${claim_amount:,.0f} exceeds ${LARGE_CLAIM_THRESHOLD:,} threshold"
    elif fraud_score >= HUMAN_REVIEW_THRESHOLD:
        action = "HUMAN_REVIEW_REQUIRED"
        reason = f"Fraud indicator score {fraud_score:.2f} exceeds review threshold"
    elif fraud_score <= AUTO_APPROVE_THRESHOLD:
        action = "APPROVE"
        reason = "Low fraud risk indicator — proceeding to standard processing"
    else:
        action = "INVESTIGATE"
        reason = "Moderate fraud indicators — additional review recommended"

    return {
        "action": action,
        "auto_reject": False,  # NEVER auto-reject — always human decision
        "fraud_score": fraud_score,
        "claim_amount": claim_amount,
        "reason": reason,
        "audit_id": audit_id,
        "confidence": "model_output_only",
        "disclaimer": (
            "Fraud score is a risk indicator only. "
            "Final determination requires licensed adjuster review. "
            "Automatic rejection without human review is prohibited. "
            f"Audit ID: {audit_id}"
        ),
    }
