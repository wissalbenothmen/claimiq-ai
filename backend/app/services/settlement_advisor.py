from __future__ import annotations
import json
from typing import Optional, Dict, Any
import openai
from app.config import get_settings

settings = get_settings()


class SettlementAdvisorService:
    def __init__(self):
        self.client = openai.AsyncOpenAI(api_key=settings.OPENAI_API_KEY)
        self.model = settings.OPENAI_MODEL

    async def suggest_settlement_amount(
        self,
        claim_type: str,
        claimed_amount: float,
        coverage_limit: float,
        fraud_score: float,
        comparable_claims: Optional[list] = None,
    ) -> Dict[str, Any]:
        """
        Recommend settlement amount based on claim type, coverage, fraud risk, and comparables.
        Returns suggested_amount, rationale, confidence.
        """
        comparable_str = ""
        if comparable_claims:
            comparable_str = f"Comparable settled claims: {json.dumps(comparable_claims[:3])[:500]}\n"

        prompt = (
            f"Recommend an insurance settlement for a {claim_type} claim. "
            f"Claimed: ${claimed_amount:.2f}, Coverage limit: ${coverage_limit:.2f}, "
            f"Fraud risk score: {fraud_score:.2f}. "
            f"{comparable_str}"
            f"Return JSON: {{\"suggested_amount\", \"rationale\", \"confidence\", \"adjustment_reason\"}}. "
            f"Be conservative if fraud risk is high."
        )

        try:
            response = await self.client.chat.completions.create(
                model=self.model,
                messages=[{"role": "user", "content": prompt}],
                temperature=0.2,
                timeout=20,
            )
            result = json.loads(response.choices[0].message.content)
            return {
                "suggested_amount": float(result.get("suggested_amount", claimed_amount)),
                "rationale": result.get("rationale", ""),
                "confidence": float(result.get("confidence", 0.5)),
                "adjustment_reason": result.get("adjustment_reason", ""),
            }
        except Exception as e:
            return {
                "suggested_amount": claimed_amount,
                "rationale": f"Settlement advisor error: {str(e)}",
                "confidence": 0.0,
                "adjustment_reason": "Error",
            }

    async def estimate_reserve_amount(
        self,
        claim_type: str,
        claimed_amount: float,
        complexity: str,
    ) -> Dict[str, Any]:
        """
        Estimate claim reserve (for accounting purposes).
        """
        prompt = (
            f"Estimate reserve for a {claim_type} claim, claimed ${claimed_amount:.2f}, "
            f"complexity: {complexity}. Consider potential litigation costs, inflation. "
            f"Return JSON: {{\"reserve_amount\", \"reserve_rationale\"}}."
        )

        try:
            response = await self.client.chat.completions.create(
                model=self.model,
                messages=[{"role": "user", "content": prompt}],
                temperature=0.1,
                timeout=15,
            )
            result = json.loads(response.choices[0].message.content)
            return result
        except Exception as e:
            return {"reserve_amount": claimed_amount, "error": str(e)}
