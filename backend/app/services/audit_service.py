from __future__ import annotations
import uuid
import json
from datetime import datetime, timezone
from typing import Optional
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import insert
from app.models.audit_log import AuditLog


class AuditService:
    @staticmethod
    async def log_event(
        db: AsyncSession,
        event_type: str,
        actor_id: uuid.UUID,
        resource_type: str,
        resource_id: uuid.UUID,
        action: str,
        details: Optional[dict] = None,
        tenant_id: Optional[uuid.UUID] = None,
    ) -> AuditLog:
        """
        Log an immutable audit event for compliance (NAIC, GDPR, Solvency II).
        """
        log_entry = AuditLog(
            event_type=event_type,
            actor_id=actor_id,
            resource_type=resource_type,
            resource_id=resource_id,
            action=action,
            details=json.dumps(details or {}),
            created_at=datetime.now(timezone.utc),
            tenant_id=tenant_id,
        )
        db.add(log_entry)
        await db.flush()
        return log_entry

    @staticmethod
    async def log_fraud_score_change(
        db: AsyncSession,
        claim_id: uuid.UUID,
        old_score: float,
        new_score: float,
        changed_by_id: uuid.UUID,
        reason: str,
        tenant_id: uuid.UUID,
    ) -> AuditLog:
        """
        Log fraud score changes with full audit trail.
        """
        return await AuditService.log_event(
            db=db,
            event_type="fraud_score_change",
            actor_id=changed_by_id,
            resource_type="insurance_claim",
            resource_id=claim_id,
            action="update_fraud_score",
            details={
                "old_score": old_score,
                "new_score": new_score,
                "reason": reason,
            },
            tenant_id=tenant_id,
        )

    @staticmethod
    async def log_claim_status_transition(
        db: AsyncSession,
        claim_id: uuid.UUID,
        old_status: str,
        new_status: str,
        changed_by_id: uuid.UUID,
        reason: Optional[str] = None,
        tenant_id: Optional[uuid.UUID] = None,
    ) -> AuditLog:
        """
        Log claim status transitions for regulatory reporting.
        """
        return await AuditService.log_event(
            db=db,
            event_type="status_transition",
            actor_id=changed_by_id,
            resource_type="insurance_claim",
            resource_id=claim_id,
            action=f"{old_status}_to_{new_status}",
            details={"reason": reason},
            tenant_id=tenant_id,
        )

    @staticmethod
    async def log_document_ocr(
        db: AsyncSession,
        document_id: uuid.UUID,
        claim_id: uuid.UUID,
        confidence: float,
        tenant_id: uuid.UUID,
    ) -> AuditLog:
        """
        Log document OCR processing with confidence score.
        """
        return await AuditService.log_event(
            db=db,
            event_type="document_ocr",
            actor_id=uuid.UUID("00000000-0000-0000-0000-000000000001"),
            resource_type="claim_document",
            resource_id=document_id,
            action="ocr_process",
            details={
                "claim_id": str(claim_id),
                "confidence": confidence,
            },
            tenant_id=tenant_id,
        )
