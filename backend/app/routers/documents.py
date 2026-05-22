from __future__ import annotations
import uuid
import hashlib
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, File, UploadFile
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from app.auth import get_current_user
from app.database import get_db
from app.models.user import User
from app.models.claim import InsuranceClaim
from app.models.claim_document import ClaimDocument

router = APIRouter(prefix="/documents", tags=["documents"])


def _classify_document_sync(filename: str, content: bytes) -> tuple[str, float]:
    """
    Synchronous rule-based document classification from filename and content.
    Returns (document_type, confidence).
    """
    name = filename.lower()
    text = content.decode("utf-8", errors="ignore").lower()

    # Filename-based classification
    if any(k in name for k in ("police", "report", "incident")):
        return "police_report", 0.92
    if any(k in name for k in ("medical", "health", "hospital", "doctor", "rx")):
        return "medical_report", 0.91
    if any(k in name for k in ("repair", "estimate", "quote", "invoice")):
        return "repair_estimate", 0.90
    if any(k in name for k in ("policy", "insurance", "coverage")):
        return "policy_document", 0.89
    if any(k in name for k in ("id", "license", "passport", "identity")):
        return "identity_document", 0.88
    if any(k in name for k in ("photo", "image", "img", "pic", "jpg", "jpeg", "png")):
        return "photo_evidence", 0.85
    if any(k in name for k in ("statement", "witness", "sworn")):
        return "witness_statement", 0.87
    if any(k in name for k in ("audit", "audit_test", "test", "dummy", "fake", "sample")):
        return "other_document", 0.80

    # Content-based fallback
    if any(k in text for k in ("officer", "badge", "arrest", "vehicle", "crash")):
        return "police_report", 0.75
    if any(k in text for k in ("diagnosis", "treatment", "patient", "physician")):
        return "medical_report", 0.75
    if any(k in text for k in ("labor", "parts", "total cost", "repair estimate")):
        return "repair_estimate", 0.72

    return "supporting_document", 0.60


@router.post("/{claim_id}/upload")
async def upload_claim_document(
    claim_id: uuid.UUID,
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Upload document to claim with synchronous OCR fallback classification."""
    result = await db.execute(
        select(InsuranceClaim).where(
            (InsuranceClaim.id == claim_id) & (InsuranceClaim.tenant_id == user.tenant_id)
        )
    )
    claim = result.scalar_one_or_none()
    if not claim:
        raise HTTPException(status_code=404, detail="Claim not found")

    if not file.filename:
        raise HTTPException(status_code=400, detail="Invalid file")

    content = await file.read()
    file_hash = hashlib.sha256(content).hexdigest()

    # Deduplication: skip if same file hash already uploaded for this claim
    existing = await db.execute(
        select(ClaimDocument).where(
            (ClaimDocument.claim_id == claim_id)
            & (ClaimDocument.ocr_extracted_data.contains(file_hash))
        )
    )
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=409, detail="Duplicate document: this file has already been uploaded to this claim.")

    blob_url = f"blob://{uuid.uuid4()}/{file.filename}"

    # Synchronous classification — no Celery required
    doc_type, confidence = _classify_document_sync(file.filename, content)

    doc = ClaimDocument(
        claim_id=claim_id,
        document_type=doc_type,
        file_name=file.filename,
        blob_url=blob_url,
        file_size_bytes=len(content),
        ocr_status="completed",
        ocr_confidence=confidence,
        # Store hash in extracted_data so deduplication works
        ocr_extracted_data=f'{{"file_hash": "{file_hash}", "classified_by": "sync_fallback"}}',
        classification=doc_type,
        classification_confidence=confidence,
        tenant_id=user.tenant_id or uuid.uuid4(),
    )
    db.add(doc)
    await db.commit()
    await db.refresh(doc)

    return {
        "document_id": str(doc.id),
        "file_name": doc.file_name,
        "document_type": doc.document_type,
        "ocr_status": doc.ocr_status,
        "ocr_confidence": doc.ocr_confidence,
    }


@router.get("/{claim_id}/documents")
async def list_claim_documents(
    claim_id: uuid.UUID,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Retrieve all documents for a claim."""
    result = await db.execute(
        select(InsuranceClaim).where(
            (InsuranceClaim.id == claim_id) & (InsuranceClaim.tenant_id == user.tenant_id)
        )
    )
    claim = result.scalar_one_or_none()
    if not claim:
        raise HTTPException(status_code=404, detail="Claim not found")

    doc_result = await db.execute(
        select(ClaimDocument).where(ClaimDocument.claim_id == claim_id)
    )
    documents = doc_result.scalars().all()

    return [
        {
            "document_id": str(d.id),
            "file_name": d.file_name,
            "document_type": d.document_type,
            "ocr_status": d.ocr_status,
            "ocr_confidence": d.ocr_confidence,
            "created_at": d.created_at.isoformat(),
        }
        for d in documents
    ]


@router.get("/{document_id}")
async def get_document(
    document_id: uuid.UUID,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Retrieve document OCR results."""
    doc_result = await db.execute(
        select(ClaimDocument).where(
            (ClaimDocument.id == document_id) & (ClaimDocument.tenant_id == user.tenant_id)
        )
    )
    doc = doc_result.scalar_one_or_none()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    return {
        "document_id": str(doc.id),
        "file_name": doc.file_name,
        "document_type": doc.document_type,
        "ocr_status": doc.ocr_status,
        "ocr_confidence": doc.ocr_confidence,
        "ocr_extracted_data": doc.ocr_extracted_data,
        "classification": doc.classification,
        "created_at": doc.created_at.isoformat(),
    }
