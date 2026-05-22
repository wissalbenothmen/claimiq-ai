from __future__ import annotations
import uuid
from typing import Optional, List
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession
from pydantic import BaseModel
from fastapi.responses import Response
from app.auth import get_current_user
from app.database import get_db
from app.models.user import User
from app.models.claim import InsuranceClaim
from app.models.claim_document import ClaimDocument
from app.models.fraud_indicator import FraudIndicator
from app.models.adjuster_note import AdjusterNote
from app.models.audit_log import AuditLog
from app.services.audit_service import AuditService
from app.services.report_service import (
    render_claim_report_pdf,
    recommend,
    safe_pdf_filename,
    serialize_audit_log_row,
)
import json

router = APIRouter(prefix="/claims", tags=["claims"])


class CreateClaimRequest(BaseModel):
    policy_number: str
    claim_type: str
    claimant_name: str
    claimant_email: Optional[str] = None
    claimant_phone: Optional[str] = None
    incident_date: datetime
    incident_description: str
    incident_location: Optional[str] = None
    claimed_amount: float
    coverage_type: str
    coverage_limit: float
    deductible: float = 0.0


class UpdateClaimStatusRequest(BaseModel):
    status: str


class ClaimResponse(BaseModel):
    id: str
    claim_number: str
    policy_number: str
    claim_type: str
    status: str
    claimed_amount: float
    fraud_score: Optional[float]
    claimant_name: Optional[str] = None
    claimant_email: Optional[str] = None


@router.post("", response_model=ClaimResponse, status_code=201)
async def create_claim(
    req: CreateClaimRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Create new insurance claim (FNOL)."""
    claim_number = f"CLM-{uuid.uuid4().hex[:8].upper()}"

    claim = InsuranceClaim(
        claim_number=claim_number,
        policy_number=req.policy_number,
        claim_type=req.claim_type,
        status="submitted",
        claimant_name=req.claimant_name,
        claimant_email=req.claimant_email,
        claimant_phone=req.claimant_phone,
        incident_date=req.incident_date,
        incident_description=req.incident_description,
        incident_location=req.incident_location,
        claimed_amount=req.claimed_amount,
        coverage_type=req.coverage_type,
        coverage_limit=req.coverage_limit,
        deductible=req.deductible,
        tenant_id=user.tenant_id or uuid.uuid4(),
    )
    db.add(claim)
    await db.commit()
    await db.refresh(claim)

    return ClaimResponse(
        id=str(claim.id),
        claim_number=claim.claim_number,
        policy_number=claim.policy_number,
        claim_type=claim.claim_type,
        status=claim.status,
        claimed_amount=claim.claimed_amount,
        fraud_score=claim.fraud_score,
        claimant_name=claim.claimant_name,
        claimant_email=claim.claimant_email,
    )


@router.get("/{claim_id}", response_model=ClaimResponse)
async def get_claim(
    claim_id: uuid.UUID,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Retrieve claim details."""
    result = await db.execute(
        select(InsuranceClaim).where(
            (InsuranceClaim.id == claim_id) & (InsuranceClaim.tenant_id == user.tenant_id)
        )
    )
    claim = result.scalar_one_or_none()
    if not claim:
        raise HTTPException(status_code=404, detail="Claim not found")

    return ClaimResponse(
        id=str(claim.id),
        claim_number=claim.claim_number,
        policy_number=claim.policy_number,
        claim_type=claim.claim_type,
        status=claim.status,
        claimed_amount=claim.claimed_amount,
        fraud_score=claim.fraud_score,
        claimant_name=claim.claimant_name,
        claimant_email=claim.claimant_email,
    )


@router.get("", response_model=List[ClaimResponse])
async def list_claims(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    status: Optional[str] = None,
    limit: int = 100,
):
    """List claims for current user."""
    query = select(InsuranceClaim).where(InsuranceClaim.tenant_id == user.tenant_id)

    if status:
        query = query.where(InsuranceClaim.status == status)

    query = query.limit(limit)
    result = await db.execute(query)
    claims = result.scalars().all()

    return [
        ClaimResponse(
            id=str(c.id),
            claim_number=c.claim_number,
            policy_number=c.policy_number,
            claim_type=c.claim_type,
            status=c.status,
            claimed_amount=c.claimed_amount,
            fraud_score=c.fraud_score,
            claimant_name=c.claimant_name,
            claimant_email=c.claimant_email,
        )
        for c in claims
    ]


@router.patch("/{claim_id}/status")
async def update_claim_status(
    claim_id: uuid.UUID,
    req: UpdateClaimStatusRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Transition claim status."""
    result = await db.execute(
        select(InsuranceClaim).where(
            (InsuranceClaim.id == claim_id) & (InsuranceClaim.tenant_id == user.tenant_id)
        )
    )
    claim = result.scalar_one_or_none()
    if not claim:
        raise HTTPException(status_code=404, detail="Claim not found")

    claim.status = req.status
    claim.updated_at = datetime.now(timezone.utc)

    # Auto-set approved_amount on approval (90% of claimed minus deductible)
    if req.status == "approved" and not claim.approved_amount:
        net = claim.claimed_amount * 0.90 - claim.deductible
        claim.approved_amount = round(max(net, 0), 2)
        claim.settlement_amount = claim.approved_amount

    await db.commit()

    return {"status": claim.status, "updated_at": claim.updated_at.isoformat()}


# ===== Phase C — Approve / Investigate / Escalate report =====

async def _gather_report_payload(
    claim_id: uuid.UUID, user: User, db: AsyncSession
) -> dict:
    """Pull everything the PDF (and the JSON preview) needs in one place."""
    claim_res = await db.execute(
        select(InsuranceClaim).where(
            (InsuranceClaim.id == claim_id) & (InsuranceClaim.tenant_id == user.tenant_id)
        )
    )
    claim = claim_res.scalar_one_or_none()
    if not claim:
        raise HTTPException(status_code=404, detail="Claim not found")

    ind_res = await db.execute(
        select(FraudIndicator).where(
            (FraudIndicator.claim_id == claim_id)
            & (FraudIndicator.tenant_id == user.tenant_id)
        ).order_by(FraudIndicator.created_at.desc())
    )
    indicators = ind_res.scalars().all()

    fraud_indicator_dicts: list[dict] = []
    cross_modal: list[dict] = []
    for i in indicators:
        d = {
            "rule_name": i.rule_name,
            "indicator_type": i.indicator_type,
            "description": i.description,
            "confidence": i.confidence,
            "triggered": i.triggered,
            "severity": i.severity,
        }
        fraud_indicator_dicts.append(d)
        if i.indicator_type == "cross_modal_contradiction":
            ev: dict = {}
            try:
                ev = json.loads(i.evidence or "{}")
            except (ValueError, TypeError):
                ev = {}
            cross_modal.append({
                "description": i.description,
                "severity": i.severity,
                "confidence": i.confidence,
                "voice_evidence": ev.get("voice_evidence", ""),
                "document_evidence": ev.get("document_evidence", ""),
                "document_type": ev.get("document_type"),
                "type": ev.get("type"),
            })

    call_res = await db.execute(
        select(AdjusterNote)
        .where(
            (AdjusterNote.claim_id == claim_id)
            & (AdjusterNote.tenant_id == user.tenant_id)
            & (AdjusterNote.note_type == "call")
        )
        .order_by(AdjusterNote.created_at.desc())
    )
    latest_call = call_res.scalars().first()
    call_payload = None
    if latest_call:
        provider = None
        try:
            ext = json.loads(latest_call.text_content or "{}") or {}
            provider = ext.get("provider")
        except (ValueError, TypeError):
            provider = None
        call_payload = {
            "voice_transcript": latest_call.voice_transcript,
            "transcript_status": latest_call.transcript_status,
            "provider": provider,
        }

    doc_res = await db.execute(
        select(ClaimDocument).where(
            (ClaimDocument.claim_id == claim_id)
            & (ClaimDocument.tenant_id == user.tenant_id)
        )
    )
    docs = doc_res.scalars().all()
    doc_payload = [
        {
            "file_name": d.file_name,
            "document_type": d.document_type,
            "ocr_confidence": d.ocr_confidence,
        }
        for d in docs
    ]

    audit_res = await db.execute(
        select(AuditLog)
        .where(
            (AuditLog.resource_id == claim_id)
            & (AuditLog.tenant_id == user.tenant_id)
        )
        .order_by(AuditLog.created_at.desc())
    )
    audit_trail = [serialize_audit_log_row(r) for r in audit_res.scalars().all()]

    claim_dict = {
        "claim_number": claim.claim_number,
        "policy_number": claim.policy_number,
        "claim_type": claim.claim_type,
        "status": claim.status,
        "claimant_name": claim.claimant_name,
        "claimant_email": claim.claimant_email,
        "claimed_amount": claim.claimed_amount,
        "coverage_limit": claim.coverage_limit,
        "deductible": claim.deductible,
        "incident_date": claim.incident_date,
        "incident_description": claim.incident_description,
    }
    fraud_score = float(getattr(claim, "fraud_score", None) or 0.0)
    return {
        "claim": claim,
        "claim_dict": claim_dict,
        "fraud_score": fraud_score,
        "indicators": fraud_indicator_dicts,
        "cross_modal": cross_modal,
        "call": call_payload,
        "documents": doc_payload,
        "audit_trail": audit_trail,
        "triggered_count": sum(
            1 for d in fraud_indicator_dicts if str(d.get("triggered","false")).lower() == "true"
        ),
    }


@router.get("/{claim_id}/recommendation")
async def get_claim_recommendation(
    claim_id: uuid.UUID,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """JSON preview of the Approve/Investigate/Escalate decision before PDF export."""
    payload = await _gather_report_payload(claim_id, user, db)
    rec = recommend(payload["fraud_score"], payload["triggered_count"])
    return {
        "claim_id": str(claim_id),
        "claim_number": payload["claim"].claim_number,
        "fraud_score": payload["fraud_score"],
        "triggered_indicators": payload["triggered_count"],
        "cross_modal_contradictions": len(payload["cross_modal"]),
        "has_call_transcript": bool(payload["call"]),
        "documents_count": len(payload["documents"]),
        "recommendation": rec,
    }


@router.get("/{claim_id}/report.pdf")
async def generate_claim_report_pdf(
    claim_id: uuid.UUID,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Render the Approve/Investigate/Escalate PDF for a claim and audit-log the export."""
    payload = await _gather_report_payload(claim_id, user, db)
    pdf_bytes = render_claim_report_pdf(
        claim=payload["claim_dict"],
        fraud_score=payload["fraud_score"],
        fraud_indicators=payload["indicators"],
        cross_modal_contradictions=payload["cross_modal"],
        call_transcript=payload["call"],
        documents=payload["documents"],
        audit_trail=payload["audit_trail"],
        generated_by=getattr(user, "email", None) or str(user.id),
    )

    rec = recommend(payload["fraud_score"], payload["triggered_count"])
    await AuditService.log_event(
        db=db,
        event_type="report_export",
        actor_id=user.id,
        resource_type="insurance_claim",
        resource_id=claim_id,
        action="export_pdf_report",
        details={
            "fraud_score": payload["fraud_score"],
            "triggered_indicators": payload["triggered_count"],
            "recommendation": rec["action"],
            "byte_size": len(pdf_bytes),
        },
        tenant_id=user.tenant_id,
    )
    await db.commit()

    filename = safe_pdf_filename(payload["claim"].claim_number)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "X-ClaimIQ-Recommendation": rec["action"],
            "X-ClaimIQ-Urgency": rec["urgency"],
        },
    )
