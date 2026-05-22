from __future__ import annotations
import json
from typing import Optional, Dict, Any
import openai
from app.config import get_settings

settings = get_settings()


class FraudScoringService:
    def __init__(self):
        import os as _os
        # Same pattern as WhisperService — let tests and offline demos run
        # without an OpenAI key by flipping MOCK_FRAUD_GPT=true.
        self.mock_mode = (
            _os.environ.get("MOCK_FRAUD_GPT", "").lower() in {"1", "true", "yes"}
            or not settings.OPENAI_API_KEY
        )
        self.client = openai.AsyncOpenAI(api_key=settings.OPENAI_API_KEY or "sk-mock")
        self.model = settings.OPENAI_MODEL

    async def analyze_claim_for_fraud(
        self,
        transcript: Optional[str] = None,
        ocr_extractions: Optional[Dict[str, Any]] = None,
        claim_metadata: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        """
        Perform multimodal fraud analysis using GPT-4.1 Mini.
        Returns fraud_score (0-100), risk_factors, and narrative.
        """
        # No-data short-circuit: nothing to reason about → no fraud score.
        # This avoids paying for an LLM round-trip and avoids the model's
        # tendency to return a high uncertainty score when the prompt is empty.
        if not transcript and not ocr_extractions and not claim_metadata:
            return {
                "fraud_score": 0.0,
                "risk_factors": [],
                "severity": "low",
                "narrative": "No transcript, document data, or claim metadata supplied — nothing to analyse.",
            }

        prompt_parts = []

        if transcript:
            prompt_parts.append(f"TRANSCRIBED STATEMENT:\n{transcript[:2000]}\n")

        if ocr_extractions:
            prompt_parts.append(f"EXTRACTED DOCUMENT DATA:\n{json.dumps(ocr_extractions, indent=2)[:2000]}\n")

        if claim_metadata:
            prompt_parts.append(f"CLAIM METADATA:\n{json.dumps(claim_metadata, indent=2)[:1000]}\n")

        prompt = (
            "Analyze this insurance claim for fraud indicators. "
            "Return JSON with: fraud_score (0-100), risk_factors (array), severity (low/medium/high), narrative.\n\n"
            + "\n".join(prompt_parts)
            + "\nRespond with valid JSON only."
        )

        try:
            response = await self.client.chat.completions.create(
                model=self.model,
                messages=[{"role": "user", "content": prompt}],
                temperature=0.3,
                timeout=30,
            )
            result_text = response.choices[0].message.content
            result = json.loads(result_text)
            return {
                "fraud_score": float(result.get("fraud_score", 0)) / 100.0,
                "risk_factors": result.get("risk_factors", []),
                "severity": result.get("severity", "low"),
                "narrative": result.get("narrative", ""),
            }
        except Exception as e:
            return {
                "fraud_score": 0.0,
                "risk_factors": ["LLM_SERVICE_ERROR"],
                "severity": "unknown",
                "narrative": f"Error during fraud analysis: {str(e)}",
            }

    async def detect_cross_modal_inconsistencies(
        self,
        transcript: Optional[str] = None,
        document_text: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Compare transcript vs written documents for inconsistencies.
        Returns {"inconsistencies": [{type, description, severity, voice_evidence, document_evidence, confidence}]}
        """
        if not transcript or not document_text:
            return {"inconsistencies": [], "total_inconsistencies": 0}

        if self.mock_mode:
            return _mock_cross_modal(transcript, document_text)

        prompt = (
            "You are a forensic claims investigator. Compare the VERBAL STATEMENT and "
            "the WRITTEN DOCUMENT below. Identify factual contradictions only — "
            "ignore stylistic differences. For each contradiction, return a JSON "
            "object with fields: type (amount/date/location/cause/other), description, "
            "severity (low/medium/high), confidence (0-1), voice_evidence (verbatim "
            "phrase from the statement), document_evidence (verbatim phrase from the "
            "document).\n\n"
            f"VERBAL STATEMENT:\n{transcript[:2000]}\n\n"
            f"WRITTEN DOCUMENT:\n{document_text[:2000]}\n\n"
            "Return ONLY valid JSON: {\"inconsistencies\": [...]}. "
            "If no contradictions, return {\"inconsistencies\": []}."
        )

        try:
            response = await self.client.chat.completions.create(
                model=self.model,
                messages=[{"role": "user", "content": prompt}],
                temperature=0.2,
                timeout=20,
                response_format={"type": "json_object"},
            )
            result_text = response.choices[0].message.content or "{}"
            result = json.loads(result_text)
            inconsistencies = result.get("inconsistencies", [])
            return {
                "inconsistencies": inconsistencies,
                "total_inconsistencies": len(inconsistencies),
            }
        except Exception as e:
            # Graceful degradation: fall back to deterministic comparison.
            fallback = _mock_cross_modal(transcript, document_text)
            fallback["error"] = str(e)
            fallback["fallback"] = True
            return fallback

    async def generate_fraud_narrative(
        self,
        fraud_score: float,
        risk_factors: list,
        claim_summary: str,
    ) -> str:
        """
        Generate human-readable fraud analysis narrative with evidence citations.
        """
        prompt = (
            f"Generate a professional insurance fraud analysis summary. "
            f"Score: {fraud_score:.2f} (0-1 scale). "
            f"Risk factors: {', '.join(risk_factors)}. "
            f"Claim summary: {claim_summary[:500]}. "
            f"Be concise, evidence-based, and cite specific observations."
        )

        try:
            response = await self.client.chat.completions.create(
                model=self.model,
                messages=[{"role": "user", "content": prompt}],
                temperature=0.3,
                timeout=15,
            )
            return response.choices[0].message.content
        except Exception as e:
            return f"Narrative generation failed: {str(e)}"


# ---------- Mock + deterministic fallback for cross-modal comparison ----------

_NUM_RE = __import__("re").compile(r"\$?\s?([0-9]{2,3}(?:[,.][0-9]{3})*(?:\.[0-9]+)?|[0-9]+(?:\.[0-9]+)?)")


def _extract_money(text: str) -> list[float]:
    out: list[float] = []
    for m in _NUM_RE.finditer(text):
        s = m.group(1).replace(",", "")
        try:
            v = float(s)
            if v > 100:
                out.append(v)
        except ValueError:
            pass
    return out


def _mock_cross_modal(transcript: str, document_text: str) -> Dict[str, Any]:
    """Deterministic comparison used in mock mode + as graceful fallback.

    The MVP rule set: compare numeric amounts and a small bag of named
    entities. It is NOT a full forensic engine — real production swaps in
    the GPT prompt above when OPENAI_API_KEY is funded.
    """
    inconsistencies: list[dict] = []
    voice_amounts = _extract_money(transcript)
    doc_amounts = _extract_money(document_text)
    if voice_amounts and doc_amounts and not (set(voice_amounts) & set(doc_amounts)):
        inconsistencies.append({
            "type": "amount",
            "description": (
                f"Claimant mentioned ${voice_amounts[0]:,.0f} but document records "
                f"${doc_amounts[0]:,.0f} — amounts disagree."
            ),
            "severity": "high" if abs(voice_amounts[0] - doc_amounts[0]) > 1000 else "medium",
            "confidence": 0.78,
            "voice_evidence": f"~${voice_amounts[0]:,.0f}",
            "document_evidence": f"~${doc_amounts[0]:,.0f}",
        })

    voice_low = transcript.lower()
    doc_low = document_text.lower()

    location_pairs = [("kitchen", "bathroom"), ("home", "office"), ("front", "rear")]
    for a, b in location_pairs:
        if a in voice_low and b in doc_low:
            inconsistencies.append({
                "type": "location",
                "description": f"Claimant said {a!r} but document references {b!r}.",
                "severity": "medium",
                "confidence": 0.66,
                "voice_evidence": a,
                "document_evidence": b,
            })

    cause_pairs = [("water", "fire"), ("flood", "theft"), ("accident", "vandalism")]
    for a, b in cause_pairs:
        if a in voice_low and b in doc_low:
            inconsistencies.append({
                "type": "cause",
                "description": f"Claimant described {a!r}, document indicates {b!r}.",
                "severity": "high",
                "confidence": 0.74,
                "voice_evidence": a,
                "document_evidence": b,
            })

    return {
        "inconsistencies": inconsistencies,
        "total_inconsistencies": len(inconsistencies),
    }
