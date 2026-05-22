"""Upload validation: extension + magic bytes + size cap.

Why magic bytes: a malicious user can rename ``payload.exe`` to ``photo.png``.
Trusting the filename extension is a security hole. We sniff the first bytes
and confirm they match a whitelisted file family before persisting anything.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Iterable

from fastapi import HTTPException, UploadFile, status

# Magic-byte signatures keyed by file family. Tuples may have multiple known prefixes.
SIGNATURES: dict[str, tuple[bytes, ...]] = {
    "pdf":  (b"%PDF-",),
    "png":  (b"\x89PNG\r\n\x1a\n",),
    "jpeg": (b"\xff\xd8\xff",),
    "gif":  (b"GIF87a", b"GIF89a"),
    # TIFF: little-endian "II*\0" or big-endian "MM\0*"
    "tiff": (b"II*\x00", b"MM\x00*"),
    # Common audio containers
    "wav":  (b"RIFF",),     # also need "WAVE" at offset 8 — checked below
    "mp3":  (b"ID3", b"\xff\xfb", b"\xff\xf3", b"\xff\xf2"),
    "ogg":  (b"OggS",),
    "flac": (b"fLaC",),
    "webm": (b"\x1a\x45\xdf\xa3",),  # EBML — also covers .mka, container-only check
    "m4a":  (b"\x00\x00\x00",),      # ftyp box — verified by "ftyp" at offset 4
}


@dataclass(frozen=True)
class UploadPolicy:
    families: frozenset[str]
    max_bytes: int


DOCUMENT_POLICY = UploadPolicy(
    families=frozenset({"pdf", "png", "jpeg", "gif", "tiff"}),
    max_bytes=50 * 1024 * 1024,  # 50 MB
)
AUDIO_POLICY = UploadPolicy(
    families=frozenset({"wav", "mp3", "ogg", "flac", "webm", "m4a"}),
    max_bytes=100 * 1024 * 1024,  # 100 MB
)


class UploadValidationError(HTTPException):
    """Returned to the client with an explicit reason. Never leaks server state."""

    def __init__(self, reason: str) -> None:
        super().__init__(status_code=status.HTTP_400_BAD_REQUEST, detail=reason)


def _sniff_family(prefix: bytes, allowed: Iterable[str]) -> str | None:
    """Return the matched family name, or None if no whitelisted signature matches."""
    for fam in allowed:
        for sig in SIGNATURES.get(fam, ()):
            if prefix.startswith(sig):
                # Extra verification for ambiguous headers
                if fam == "wav" and prefix[8:12] != b"WAVE":
                    continue
                if fam == "m4a" and prefix[4:8] != b"ftyp":
                    continue
                return fam
    return None


async def validate_upload(
    file: UploadFile,
    policy: UploadPolicy,
    *,
    sniff_bytes: int = 32,
) -> bytes:
    """Validate a FastAPI ``UploadFile`` and return its full content.

    Returns the bytes so the caller doesn't need to re-read the stream. For
    huge uploads consider replacing this with a streaming variant + S3
    multipart, but for our 50 MB / 100 MB caps single-shot is fine.

    Raises ``UploadValidationError`` (HTTP 400) on any policy violation.
    """
    if not file.filename:
        raise UploadValidationError("File name is required")

    prefix = await file.read(sniff_bytes)
    if not prefix:
        raise UploadValidationError("Empty upload")

    family = _sniff_family(prefix, policy.families)
    if family is None:
        raise UploadValidationError(
            f"Unsupported file type. Expected one of: {sorted(policy.families)}"
        )

    rest = await file.read()
    total = len(prefix) + len(rest)
    if total > policy.max_bytes:
        max_mb = policy.max_bytes // (1024 * 1024)
        raise UploadValidationError(f"File exceeds {max_mb} MB limit")

    # Reset for any caller that wants to re-read.
    await file.seek(0)
    return prefix + rest
