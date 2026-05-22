from __future__ import annotations
from datetime import datetime, timedelta, timezone
from collections import Counter
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession
from app.auth import get_current_user
from app.database import get_db
from app.models.user import User
from app.models.claim import InsuranceClaim
from app.models.fraud_indicator import FraudIndicator

router = APIRouter(prefix="/analytics", tags=["analytics"])

# Threshold for "high fraud risk" — consistent with frontend getFraudRiskInfo (>0.60)
_FRAUD_HIGH_THRESHOLD = 0.60


@router.get("/dashboard")
async def get_analytics_dashboard(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Real-time claims funnel, fraud rate, settlement analytics."""
    query = select(InsuranceClaim).where(InsuranceClaim.tenant_id == user.tenant_id)
    result = await db.execute(query)
    claims = result.scalars().all()

    statuses = {}
    fraud_flags = 0
    total_claimed = 0
    total_approved = 0

    for claim in claims:
        statuses[claim.status] = statuses.get(claim.status, 0) + 1
        if claim.fraud_score and claim.fraud_score > _FRAUD_HIGH_THRESHOLD:
            fraud_flags += 1
        total_claimed += claim.claimed_amount
        if claim.approved_amount:
            total_approved += claim.approved_amount

    return {
        "funnel": {
            "submitted": statuses.get("submitted", 0),
            "under_review": statuses.get("under_review", 0),
            "pending_approval": statuses.get("pending_approval", 0),
            "approved": statuses.get("approved", 0),
            "rejected": statuses.get("rejected", 0),
            "fraud_flagged": statuses.get("fraud_flagged", 0),
        },
        "fraud_metrics": {
            "total_flagged": fraud_flags,
            "fraud_rate_pct": (fraud_flags / len(claims) * 100) if claims else 0,
        },
        "settlement_metrics": {
            "total_claimed": total_claimed,
            "total_approved": total_approved,
            "approval_rate_pct": (total_approved / total_claimed * 100) if total_claimed > 0 else 0,
        },
    }


@router.get("/fraud-trends")
async def get_fraud_trends(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    days: int = 30,
):
    """Fraud score distribution, trends, top indicators (dynamic, formatted)."""
    cutoff_date = datetime.now(timezone.utc) - timedelta(days=days)

    result = await db.execute(
        select(InsuranceClaim).where(
            (InsuranceClaim.tenant_id == user.tenant_id)
            & (InsuranceClaim.created_at >= cutoff_date)
        )
    )
    claims = result.scalars().all()

    score_buckets = {
        "0-0.25": 0,
        "0.25-0.50": 0,
        "0.50-0.75": 0,
        "0.75-1.0": 0,
    }

    claim_ids = [c.id for c in claims]

    for claim in claims:
        score = claim.fraud_score or 0.0
        if score < 0.25:
            score_buckets["0-0.25"] += 1
        elif score < 0.50:
            score_buckets["0.25-0.50"] += 1
        elif score < 0.75:
            score_buckets["0.50-0.75"] += 1
        else:
            score_buckets["0.75-1.0"] += 1

    # Dynamically compute top triggered fraud indicators from DB
    top_indicators: list[str] = []
    if claim_ids:
        ind_result = await db.execute(
            select(FraudIndicator).where(
                (FraudIndicator.claim_id.in_(claim_ids))
                & (FraudIndicator.triggered == "true")
            )
        )
        triggered_inds = ind_result.scalars().all()
        counter = Counter(ind.rule_name for ind in triggered_inds)
        # Format rule names: snake_case → Title Case, keyword_ prefix → "Suspicious Keyword: X"
        def _fmt(rule: str) -> str:
            if rule.startswith("keyword_"):
                kw = rule[len("keyword_"):].replace("_", " ").title()
                return f"Suspicious Keyword: {kw}"
            return rule.replace("_", " ").title()
        top_indicators = [_fmt(r) for r, _ in counter.most_common(8)]

    return {
        "period_days": days,
        "claims_analyzed": len(claims),
        "score_distribution": score_buckets,
        "top_indicators": top_indicators,
    }


@router.get("/adjuster-performance")
async def get_adjuster_performance(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Adjuster metrics: claims handled, approval rate, fraud catch rate."""
    query = select(InsuranceClaim).where(InsuranceClaim.tenant_id == user.tenant_id)
    result = await db.execute(query)
    claims = result.scalars().all()

    adjusters = {}
    for claim in claims:
        if claim.assigned_adjuster_id:
            adj_id = str(claim.assigned_adjuster_id)
            if adj_id not in adjusters:
                adjusters[adj_id] = {
                    "claims_handled": 0,
                    "approved": 0,
                    "rejected": 0,
                    "fraud_caught": 0,
                }
            adjusters[adj_id]["claims_handled"] += 1
            if claim.status == "approved":
                adjusters[adj_id]["approved"] += 1
            elif claim.status == "rejected":
                adjusters[adj_id]["rejected"] += 1
            if claim.fraud_score and claim.fraud_score > 0.50:
                adjusters[adj_id]["fraud_caught"] += 1

    return {"adjusters": adjusters}


@router.get("/settlement-analytics")
async def get_settlement_analytics(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Settlement costs by claim type, trend analysis."""
    query = select(InsuranceClaim).where(InsuranceClaim.tenant_id == user.tenant_id)
    result = await db.execute(query)
    claims = result.scalars().all()

    by_type = {}
    for claim in claims:
        if claim.claim_type not in by_type:
            by_type[claim.claim_type] = {
                "count": 0,
                "total_claimed": 0.0,
                "total_approved": 0.0,
                "avg_settlement": 0.0,
            }
        by_type[claim.claim_type]["count"] += 1
        by_type[claim.claim_type]["total_claimed"] += claim.claimed_amount
        if claim.approved_amount:
            by_type[claim.claim_type]["total_approved"] += claim.approved_amount

    for ctype in by_type:
        count = by_type[ctype]["count"]
        if count > 0:
            by_type[ctype]["avg_settlement"] = by_type[ctype]["total_approved"] / count

    return {"settlement_by_type": by_type}
