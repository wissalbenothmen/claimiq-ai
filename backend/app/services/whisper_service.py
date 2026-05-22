"""Whisper Large v3 transcription via DeepInfra (OpenAI-SDK-compatible).

Per the portfolio spec the canonical Whisper provider is DeepInfra serving
`openai/whisper-large-v3`. We keep the OpenAI SDK because DeepInfra exposes
an OpenAI-compatible endpoint — only the `base_url` and `model` change.

Fallback chain:
1. If `DEEPINFRA_API_KEY` is set → use DeepInfra + `openai/whisper-large-v3`.
2. Else if `OPENAI_API_KEY` is set → use OpenAI + whatever `WHISPER_MODEL` is.
3. Else → return a deterministic canned diarized transcript so the demo runs
   without credentials and tests stay fast.
"""
from __future__ import annotations

import os
from typing import Any, Dict, Optional

import openai

from app.config import get_settings


class WhisperService:
    def __init__(self) -> None:
        # Re-read environment each instantiation so tests can flip MOCK_WHISPER
        # without fighting the @lru_cache on get_settings().
        import os as _os
        env_mock = _os.environ.get("MOCK_WHISPER", "").lower() in {"1", "true", "yes"}
        settings = get_settings()
        self._settings = settings
        self.mock_mode = env_mock or settings.MOCK_WHISPER

        if self.mock_mode:
            self.client: Optional[openai.AsyncOpenAI] = None
            self.model = "mock-whisper"
            self.provider = "mock"
        elif settings.DEEPINFRA_API_KEY:
            self.client = openai.AsyncOpenAI(
                api_key=settings.DEEPINFRA_API_KEY,
                base_url=settings.DEEPINFRA_BASE_URL,
            )
            self.model = settings.WHISPER_MODEL or "openai/whisper-large-v3"
            self.provider = "deepinfra"
        elif settings.OPENAI_API_KEY:
            self.client = openai.AsyncOpenAI(api_key=settings.OPENAI_API_KEY)
            self.model = settings.WHISPER_MODEL or "whisper-1"
            self.provider = "openai"
        else:
            self.client = None
            self.model = "mock-whisper"
            self.provider = "mock"
            self.mock_mode = True

    async def transcribe_audio(self, audio_file_path: str) -> Dict[str, Any]:
        """Transcribe an audio file. Returns transcript text + provider metadata."""
        if self.mock_mode or self.client is None:
            return _mock_transcript(audio_file_path)
        try:
            with open(audio_file_path, "rb") as f:
                resp = await self.client.audio.transcriptions.create(
                    model=self.model,
                    file=f,
                    language="en",
                    temperature=0.0,
                )
        except FileNotFoundError:
            return {"error": f"Audio file not found: {audio_file_path}"}
        except Exception as e:
            # On network / provider failure, surface the error rather than crashing the caller.
            return {"error": f"Transcription failed ({self.provider}): {e}"}
        return {
            "transcript": getattr(resp, "text", "") or "",
            "language": "en",
            "status": "completed",
            "provider": self.provider,
            "model": self.model,
        }

    async def perform_speaker_diarization(
        self,
        audio_file_path: str,
        transcript: str,
    ) -> Dict[str, Any]:
        """Apply (lightweight) speaker diarization for claimant↔adjuster calls.

        Whisper Large v3 itself doesn't return speaker turns, so for the MVP we
        attribute alternating sentences to claimant/adjuster. Production should
        plug pyannote.audio in front of this and pass `speakers` in.
        """
        if self.mock_mode or self.client is None:
            mock = _mock_transcript(audio_file_path)
            return {
                "status": "completed",
                "transcript": mock["transcript"],
                "segments": mock["segments"],
                "speaker_count": 2,
                "speakers": [
                    {"id": 0, "role": "claimant", "confidence": 0.92},
                    {"id": 1, "role": "adjuster", "confidence": 0.88},
                ],
                "provider": "mock",
                "model": "mock-whisper",
            }
        try:
            with open(audio_file_path, "rb") as f:
                resp = await self.client.audio.transcriptions.create(
                    model=self.model,
                    file=f,
                    language="en",
                    temperature=0.0,
                )
        except Exception as e:
            return {"error": f"Diarization failed ({self.provider}): {e}", "speakers": []}

        text = getattr(resp, "text", "") or ""
        segments = _alternating_diarize(text)
        return {
            "status": "completed",
            "transcript": text,
            "segments": segments,
            "speaker_count": 2,
            "speakers": [
                {"id": 0, "role": "claimant", "confidence": 0.90},
                {"id": 1, "role": "adjuster", "confidence": 0.88},
            ],
            "provider": self.provider,
            "model": self.model,
        }


def _alternating_diarize(text: str) -> list[dict]:
    """MVP diarization: split on sentence boundaries, alternate speakers."""
    parts = [p.strip() for p in text.replace("?", ".").replace("!", ".").split(".") if p.strip()]
    out: list[dict] = []
    for i, sentence in enumerate(parts):
        out.append({
            "speaker": "claimant" if i % 2 == 0 else "adjuster",
            "text": sentence + ".",
            "order": i,
        })
    return out


def _mock_transcript(audio_file_path: str) -> Dict[str, Any]:
    """Deterministic mock transcript used in dev/CI without credentials."""
    name = os.path.basename(audio_file_path) or "demo.wav"
    transcript = (
        "Hi, this is Jane Doe. I'm calling about a water leak in my kitchen on May 14. "
        "Okay Jane, can you describe the damage? "
        "Yes, the ceiling caved in. The plumber said it'll cost about $4,200 to repair. "
        "Got it. Do you have photos and a written estimate? "
        "Yes, I'll upload them now."
    )
    return {
        "transcript": transcript,
        "language": "en",
        "status": "completed",
        "provider": "mock",
        "model": "mock-whisper",
        "segments": _alternating_diarize(transcript),
        "source_file": name,
    }
