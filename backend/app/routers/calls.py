"""Voice / call transcription router — backed by Whisper Large v3 via DeepInfra.

Implements the audit-pipeline Phase A gap: surface the Whisper service that
already exists in `app.services.whisper_service` as a REST API + persist results
as `AdjusterNote` rows (note_type="call"). Audit log every upload.
"""
from __future__ import annotations

import json
import os
import tempfile
import uuid
from typing import Any, Dict, List

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import get_current_user
from app.database import get_db
from app.models.adjuster_note import AdjusterNote
from app.models.claim import InsuranceClaim
from app.models.user import User
from app.services.audit_service import AuditService
from app.services.whisper_service import WhisperService

router = APIRouter(prefix="/calls", tags=["calls"])


# Lightweight extension allow-list — defense in depth against arbitrary uploads.
_ALLOWED_AUDIO_EXT = {".wav", ".mp3", ".m4a", ".mp4", ".webm", ".ogg", ".flac"}


def _validate_audio_filename(filename: str) -> str:
    """Returns the lowercase extension or raises 400."""
    if not filename:
        raise HTTPException(status_code=400, detail="Missing filename")
    ext = os.path.splitext(filename)[1].lower()
    if ext not in _ALLOWED_AUDIO_EXT:
        raise HTTPException(
            status_code=415,
            detail=f"Unsupported audio type {ext!r}. Allowed: {sorted(_ALLOWED_AUDIO_EXT)}",
        )
    return ext


async def _ensure_claim(db: AsyncSession, claim_id: uuid.UUID, user: User) -> InsuranceClaim:
    result = await db.execute(
        select(InsuranceClaim).where(
            (InsuranceClaim.id == claim_id) & (InsuranceClaim.tenant_id == user.tenant_id)
        )
    )
    claim = result.scalar_one_or_none()
    if not claim:
        raise HTTPException(status_code=404, detail="Claim not found")
    return claim


def _serialize(note: AdjusterNote, diarized_segments: List[dict] | None = None) -> Dict[str, Any]:
    """Convert an AdjusterNote → API response. Pulls diarization out of text_content
    when text_content was used to persist a structured payload."""
    payload: Dict[str, Any] = {
        "note_id": str(note.id),
        "claim_id": str(note.claim_id),
        "note_type": note.note_type,
        "voice_file_url": note.voice_file_url,
        "voice_transcript": note.voice_transcript,
        "transcript_status": note.transcript_status,
        "created_at": note.created_at.isoformat() if note.created_at else None,
        "segments": diarized_segments or [],
    }
    if note.text_content:
        try:
            structured = json.loads(note.text_content)
            if isinstance(structured, dict):
                payload.setdefault("provider", structured.get("provider"))
                payload.setdefault("model", structured.get("model"))
                if not payload["segments"] and isinstance(structured.get("segments"), list):
                    payload["segments"] = structured["segments"]
        except (ValueError, TypeError):
            pass
    return payload


@router.post("/{claim_id}/upload", status_code=201)
async def upload_call(
    claim_id: uuid.UUID,
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Upload a call recording, transcribe via Whisper Large v3 (DeepInfra),
    apply lightweight diarization, persist as an AdjusterNote, and audit-log."""
    claim = await _ensure_claim(db, claim_id, user)
    ext = _validate_audio_filename(file.filename or "")
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Empty audio file")

    # Spool to disk because the OpenAI/DeepInfra audio API expects a file handle.
    with tempfile.NamedTemporaryFile(suffix=ext, delete=False) as tmp:
        tmp.write(content)
        tmp_path = tmp.name

    try:
        whisper = WhisperService()
        diarized = await whisper.perform_speaker_diarization(tmp_path, "")
    finally:
        try:
            os.unlink(tmp_path)
        except OSError:
            pass

    if "error" in diarized:
        raise HTTPException(status_code=502, detail=diarized["error"])

    transcript_text = diarized.get("transcript", "") or ""
    segments = diarized.get("segments", []) or []

    # Persist structured payload in text_content so callers can rehydrate segments.
    structured_payload = {
        "segments": segments,
        "speakers": diarized.get("speakers", []),
        "provider": diarized.get("provider"),
        "model": diarized.get("model"),
    }

    note = AdjusterNote(
        claim_id=claim_id,
        adjuster_id=user.id,
        note_type="call",
        text_content=json.dumps(structured_payload),
        voice_file_url=f"blob://calls/{uuid.uuid4()}/{file.filename}",
        voice_transcript=transcript_text,
        transcript_status="completed" if transcript_text else "failed",
        visibility="internal",
        tenant_id=user.tenant_id or uuid.uuid4(),
    )
    db.add(note)
    await db.flush()
    await db.refresh(note)

    await AuditService.log_event(
        db=db,
        event_type="call_upload",
        actor_id=user.id,
        resource_type="adjuster_note",
        resource_id=note.id,
        action="upload_transcribe",
        details={
            "claim_id": str(claim_id),
            "provider": diarized.get("provider"),
            "model": diarized.get("model"),
            "byte_size": len(content),
            "transcript_chars": len(transcript_text),
        },
        tenant_id=user.tenant_id,
    )
    await db.commit()
    return _serialize(note, segments)


@router.get("/{claim_id}")
async def list_calls(
    claim_id: uuid.UUID,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List all call/voice notes for a claim, with diarization metadata."""
    await _ensure_claim(db, claim_id, user)
    result = await db.execute(
        select(AdjusterNote)
        .where(
            (AdjusterNote.claim_id == claim_id)
            & (AdjusterNote.tenant_id == user.tenant_id)
            & (AdjusterNote.note_type == "call")
        )
        .order_by(AdjusterNote.created_at.desc())
    )
    notes = result.scalars().all()
    return [_serialize(n) for n in notes]
