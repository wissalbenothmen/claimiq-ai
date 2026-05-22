from __future__ import annotations
import json
from typing import Optional, Dict, Any
import openai
from app.config import get_settings

settings = get_settings()


class ClaimExtractorService:
    def __init__(self):
        self.client = openai.AsyncOpenAI(api_key=settings.OPENAI_API_KEY)
        self.model = settings.OPENAI_MODEL

    async def extract_claim_form_fields(
        self,
        document_text: str,
    ) -> Dict[str, Any]:
        """
        Extract structured fields from claim form using OCR-provided text.
        Returns policy_number, claimant_name, date, loss_description, claimed_amount.
        """
        prompt = (
            "Extract all claim form fields from this OCR text. "
            "Return JSON with: policy_number, claimant_name, incident_date, "
            "incident_description, claimed_amount, claim_type. "
            "If field not found, set to null.\n\n"
            f"OCR TEXT:\n{document_text[:3000]}\n\n"
            "Return valid JSON only."
        )

        try:
            response = await self.client.chat.completions.create(
                model=self.model,
                messages=[{"role": "user", "content": prompt}],
                temperature=0.1,
                timeout=25,
            )
            result = json.loads(response.choices[0].message.content)
            return result
        except Exception as e:
            return {"extraction_error": str(e)}

    async def extract_repair_estimate_items(
        self,
        document_text: str,
    ) -> Dict[str, Any]:
        """
        Extract line items from repair estimate (parts, labor, costs).
        """
        prompt = (
            "Extract all repair estimate line items from this text. "
            "Return JSON array: [{\"part_description\", \"quantity\", \"unit_cost\", \"total_cost\"}]. "
            "Also calculate total_estimate. "
            f"OCR TEXT:\n{document_text[:3000]}\n\n"
            "Return valid JSON only."
        )

        try:
            response = await self.client.chat.completions.create(
                model=self.model,
                messages=[{"role": "user", "content": prompt}],
                temperature=0.1,
                timeout=25,
            )
            result = json.loads(response.choices[0].message.content)
            return result
        except Exception as e:
            return {"extraction_error": str(e), "line_items": []}

    async def extract_identity_document_info(
        self,
        document_text: str,
    ) -> Dict[str, Any]:
        """
        Extract ID info: name, DOB, document number, expiry, issuer.
        """
        prompt = (
            "Extract identity document information. "
            "Return JSON: {\"name\", \"date_of_birth\", \"document_type\", "
            "\"document_number\", \"expiry_date\", \"issuer\"}. "
            f"OCR TEXT:\n{document_text[:2000]}\n\n"
            "Return valid JSON only."
        )

        try:
            response = await self.client.chat.completions.create(
                model=self.model,
                messages=[{"role": "user", "content": prompt}],
                temperature=0.1,
                timeout=20,
            )
            result = json.loads(response.choices[0].message.content)
            return result
        except Exception as e:
            return {"extraction_error": str(e)}

    async def extract_police_report_data(
        self,
        document_text: str,
    ) -> Dict[str, Any]:
        """
        Extract police report essentials: report number, date, officer, fault determination.
        """
        prompt = (
            "Extract police report details. "
            "Return JSON: {\"report_number\", \"report_date\", \"officer_name\", "
            "\"incident_description\", \"fault_determination\", \"parties_involved\"}. "
            f"OCR TEXT:\n{document_text[:3000]}\n\n"
            "Return valid JSON only."
        )

        try:
            response = await self.client.chat.completions.create(
                model=self.model,
                messages=[{"role": "user", "content": prompt}],
                temperature=0.1,
                timeout=25,
            )
            result = json.loads(response.choices[0].message.content)
            return result
        except Exception as e:
            return {"extraction_error": str(e)}

    async def extract_medical_report_data(
        self,
        document_text: str,
    ) -> Dict[str, Any]:
        """
        Extract medical report: diagnosis codes, treatment dates, treating physician, recovery time.
        """
        prompt = (
            "Extract medical report information. "
            "Return JSON: {\"diagnosis_codes\", \"treatment_dates\", \"treating_physician\", "
            "\"estimated_recovery_time\", \"treatment_description\"}. "
            f"OCR TEXT:\n{document_text[:3000]}\n\n"
            "Return valid JSON only."
        )

        try:
            response = await self.client.chat.completions.create(
                model=self.model,
                messages=[{"role": "user", "content": prompt}],
                temperature=0.1,
                timeout=25,
            )
            result = json.loads(response.choices[0].message.content)
            return result
        except Exception as e:
            return {"extraction_error": str(e)}
