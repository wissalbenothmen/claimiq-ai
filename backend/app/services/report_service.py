"""Phase C — Approve / Investigate / Escalate PDF report generator.

Per PDF spec for project_13:
    "system outputs approve/investigate/escalate recommendation with full audit trail"

The report is produced from data already in the system:
- The claim record (number, type, claimant, amounts)
- The latest call transcript (AdjusterNote)
- OCR'd documents
- Fraud indicators (incl. cross-modal contradictions from Phase B)
- A snippet of the immutable AuditLog

No LLM call is made — the recommendation is derived from the existing fraud_score
+ indicator counts, exactly as the in-product card already shows. The PDF binds
those facts together so the recommendation has an exportable, signable artefact.
"""
from __future__ import annotations

import io
import json
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from reportlab.lib import colors
from reportlab.lib.pagesizes import LETTER
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import (
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)


_STYLES = getSampleStyleSheet()
_BODY = _STYLES["BodyText"]
_H1 = ParagraphStyle("H1", parent=_STYLES["Heading1"], spaceAfter=10)
_H2 = ParagraphStyle("H2", parent=_STYLES["Heading2"], spaceBefore=14, spaceAfter=6)
_META = ParagraphStyle("Meta", parent=_BODY, textColor=colors.HexColor("#555555"), fontSize=9)


def recommend(fraud_score: float, triggered_count: int) -> Dict[str, str]:
    """Same logic as frontend utils.getFraudRecommendation, in Python.

    Returns (action, detail, urgency)."""
    score = max(0.0, min(1.0, fraud_score or 0.0))
    if score >= 0.80 or triggered_count >= 5:
        return {
            "action": "Escalate to SIU",
            "detail": (
                f"Fraud score {score*100:.0f}% with {triggered_count} triggered indicators. "
                "Refer to Special Investigation Unit before any payment authorisation."
            ),
            "urgency": "critical",
        }
    if score >= 0.60 or triggered_count >= 3:
        return {
            "action": "Investigate before approving",
            "detail": (
                f"Fraud score {score*100:.0f}% — schedule adjuster investigation, "
                "request additional evidence, and re-score before approving payment."
            ),
            "urgency": "high",
        }
    if score >= 0.30:
        return {
            "action": "Approve with review",
            "detail": (
                f"Fraud score {score*100:.0f}% — proceed to approval but document the "
                "decision rationale on the claim."
            ),
            "urgency": "medium",
        }
    return {
        "action": "Approve",
        "detail": (
            f"Fraud score {score*100:.0f}% — low risk. Approve and pay per policy terms."
        ),
        "urgency": "low",
    }


def _safe(v: Any) -> str:
    if v is None:
        return "—"
    if isinstance(v, datetime):
        return v.strftime("%Y-%m-%d %H:%M UTC")
    return str(v)


def _money(v: Any) -> str:
    try:
        return f"${float(v):,.2f}"
    except (TypeError, ValueError):
        return "—"


def render_claim_report_pdf(
    claim: Dict[str, Any],
    fraud_score: float,
    fraud_indicators: List[Dict[str, Any]],
    cross_modal_contradictions: List[Dict[str, Any]],
    call_transcript: Optional[Dict[str, Any]],
    documents: List[Dict[str, Any]],
    audit_trail: List[Dict[str, Any]],
    generated_by: str,
) -> bytes:
    """Return the PDF bytes for an Approve/Investigate/Escalate report."""
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=LETTER,
        leftMargin=0.6 * inch,
        rightMargin=0.6 * inch,
        topMargin=0.6 * inch,
        bottomMargin=0.6 * inch,
        title=f"ClaimIQ AI — {claim.get('claim_number','Claim')} report",
    )

    triggered_count = sum(
        1 for i in fraud_indicators if str(i.get("triggered", "false")).lower() == "true"
    )
    rec = recommend(fraud_score, triggered_count)

    story: List[Any] = []

    story.append(Paragraph("ClaimIQ AI — Claim Decision Report", _H1))
    story.append(Paragraph(
        f"Generated {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')} · by {generated_by}",
        _META,
    ))
    story.append(Spacer(1, 8))

    # --- Recommendation header card ---
    urgency_color = {
        "critical": colors.HexColor("#b91c1c"),
        "high": colors.HexColor("#c2410c"),
        "medium": colors.HexColor("#a16207"),
        "low": colors.HexColor("#15803d"),
    }.get(rec["urgency"], colors.HexColor("#1f2937"))
    story.append(Paragraph("Recommendation", _H2))
    rec_table = Table(
        [
            [Paragraph(f"<b>{rec['action']}</b>", _BODY),
             Paragraph(f"Urgency: <b>{rec['urgency'].upper()}</b>", _BODY)],
            [Paragraph(rec["detail"], _BODY), ""],
        ],
        colWidths=[4.6 * inch, 2.2 * inch],
    )
    rec_table.setStyle(TableStyle([
        ("BOX", (0, 0), (-1, -1), 0.75, urgency_color),
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#f9fafb")),
        ("SPAN", (0, 1), (1, 1)),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
        ("RIGHTPADDING", (0, 0), (-1, -1), 6),
        ("TOPPADDING", (0, 0), (-1, -1), 6),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
    ]))
    story.append(rec_table)
    story.append(Spacer(1, 6))
    story.append(Paragraph(
        f"Fraud score: <b>{fraud_score*100:.1f}%</b> · "
        f"Triggered indicators: <b>{triggered_count}</b> · "
        f"Cross-modal contradictions: <b>{len(cross_modal_contradictions)}</b>",
        _BODY,
    ))

    # --- Claim summary ---
    story.append(Paragraph("Claim summary", _H2))
    info_rows = [
        ["Claim #", _safe(claim.get("claim_number")), "Policy #", _safe(claim.get("policy_number"))],
        ["Type", _safe(claim.get("claim_type")), "Status", _safe(claim.get("status"))],
        ["Claimant", _safe(claim.get("claimant_name")), "Email", _safe(claim.get("claimant_email"))],
        ["Claimed amount", _money(claim.get("claimed_amount")), "Coverage limit", _money(claim.get("coverage_limit"))],
        ["Deductible", _money(claim.get("deductible")), "Incident date", _safe(claim.get("incident_date"))],
    ]
    info_tbl = Table(info_rows, colWidths=[1.1*inch, 2.2*inch, 1.1*inch, 2.4*inch])
    info_tbl.setStyle(TableStyle([
        ("FONT", (0, 0), (-1, -1), "Helvetica", 9),
        ("TEXTCOLOR", (0, 0), (0, -1), colors.HexColor("#6b7280")),
        ("TEXTCOLOR", (2, 0), (2, -1), colors.HexColor("#6b7280")),
        ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#f9fafb")),
        ("BOX", (0, 0), (-1, -1), 0.25, colors.HexColor("#e5e7eb")),
        ("INNERGRID", (0, 0), (-1, -1), 0.25, colors.HexColor("#e5e7eb")),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), 5),
        ("RIGHTPADDING", (0, 0), (-1, -1), 5),
    ]))
    story.append(info_tbl)
    if claim.get("incident_description"):
        story.append(Spacer(1, 6))
        story.append(Paragraph("<b>Incident description</b>", _BODY))
        story.append(Paragraph(_safe(claim["incident_description"]), _BODY))

    # --- Call transcript ---
    story.append(Paragraph("Call transcript", _H2))
    if call_transcript and call_transcript.get("voice_transcript"):
        provider = call_transcript.get("provider") or "n/a"
        story.append(Paragraph(
            f"Provider: <b>{provider}</b> · Status: {call_transcript.get('transcript_status','n/a')}",
            _META,
        ))
        story.append(Spacer(1, 3))
        story.append(Paragraph(_safe(call_transcript["voice_transcript"]), _BODY))
    else:
        story.append(Paragraph("<i>No call transcript captured for this claim.</i>", _BODY))

    # --- Documents ---
    story.append(Paragraph("Documents", _H2))
    if documents:
        doc_rows = [["File name", "Type", "OCR confidence"]]
        for d in documents:
            doc_rows.append([
                _safe(d.get("file_name")),
                _safe(d.get("document_type")),
                f"{(d.get('ocr_confidence') or 0)*100:.0f}%",
            ])
        doc_tbl = Table(doc_rows, colWidths=[3.6*inch, 2.0*inch, 1.2*inch])
        doc_tbl.setStyle(TableStyle([
            ("FONT", (0, 0), (-1, -1), "Helvetica", 9),
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#e5e7eb")),
            ("BOX", (0, 0), (-1, -1), 0.25, colors.HexColor("#e5e7eb")),
            ("INNERGRID", (0, 0), (-1, -1), 0.25, colors.HexColor("#e5e7eb")),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("LEFTPADDING", (0, 0), (-1, -1), 5),
            ("RIGHTPADDING", (0, 0), (-1, -1), 5),
        ]))
        story.append(doc_tbl)
    else:
        story.append(Paragraph("<i>No documents uploaded.</i>", _BODY))

    # --- Fraud indicators ---
    story.append(Paragraph("Fraud indicators", _H2))
    triggered_inds = [i for i in fraud_indicators if str(i.get("triggered","false")).lower() == "true"]
    if triggered_inds:
        rows = [["Rule", "Severity", "Confidence", "Description"]]
        for i in triggered_inds:
            rows.append([
                _safe(i.get("rule_name")),
                _safe(i.get("severity")).upper(),
                f"{float(i.get('confidence') or 0)*100:.0f}%",
                Paragraph(_safe(i.get("description")), _BODY),
            ])
        ind_tbl = Table(rows, colWidths=[1.6*inch, 0.8*inch, 0.9*inch, 3.5*inch])
        ind_tbl.setStyle(TableStyle([
            ("FONT", (0, 0), (-1, -1), "Helvetica", 9),
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#fee2e2")),
            ("BOX", (0, 0), (-1, -1), 0.25, colors.HexColor("#e5e7eb")),
            ("INNERGRID", (0, 0), (-1, -1), 0.25, colors.HexColor("#e5e7eb")),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("LEFTPADDING", (0, 0), (-1, -1), 5),
            ("RIGHTPADDING", (0, 0), (-1, -1), 5),
            ("TOPPADDING", (0, 0), (-1, -1), 4),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ]))
        story.append(ind_tbl)
    else:
        story.append(Paragraph("<i>No triggered fraud indicators.</i>", _BODY))

    # --- Cross-modal contradictions (Phase B output) ---
    story.append(Paragraph("Voice ↔ document contradictions", _H2))
    if cross_modal_contradictions:
        for c in cross_modal_contradictions:
            sev = _safe(c.get("severity")).upper()
            story.append(Paragraph(
                f"<b>[{sev}]</b> {_safe(c.get('description'))} "
                f"<font color='#6b7280'>(confidence "
                f"{float(c.get('confidence') or 0)*100:.0f}%)</font>",
                _BODY,
            ))
            story.append(Paragraph(
                f"<i>Voice:</i> &ldquo;{_safe(c.get('voice_evidence'))}&rdquo; &nbsp; "
                f"<i>Document:</i> &ldquo;{_safe(c.get('document_evidence'))}&rdquo;",
                _META,
            ))
            story.append(Spacer(1, 4))
    else:
        story.append(Paragraph("<i>No cross-modal contradictions detected.</i>", _BODY))

    # --- Audit trail snippet ---
    story.append(Paragraph("Audit trail (latest events)", _H2))
    if audit_trail:
        audit_rows = [["When", "Actor", "Event", "Action"]]
        for ev in audit_trail[:15]:
            audit_rows.append([
                _safe(ev.get("created_at")),
                _safe(ev.get("actor_id"))[:8],
                _safe(ev.get("event_type")),
                _safe(ev.get("action")),
            ])
        a_tbl = Table(audit_rows, colWidths=[1.6*inch, 1.1*inch, 2.0*inch, 2.1*inch])
        a_tbl.setStyle(TableStyle([
            ("FONT", (0, 0), (-1, -1), "Helvetica", 8),
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#e5e7eb")),
            ("BOX", (0, 0), (-1, -1), 0.25, colors.HexColor("#e5e7eb")),
            ("INNERGRID", (0, 0), (-1, -1), 0.25, colors.HexColor("#e5e7eb")),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("LEFTPADDING", (0, 0), (-1, -1), 4),
            ("RIGHTPADDING", (0, 0), (-1, -1), 4),
        ]))
        story.append(a_tbl)
    else:
        story.append(Paragraph("<i>No audit events found for this claim.</i>", _BODY))

    story.append(Spacer(1, 12))
    story.append(Paragraph(
        "Generated by ClaimIQ AI · This report is an immutable record of the "
        "decision basis at the time of generation.",
        _META,
    ))

    doc.build(story)
    return buf.getvalue()


def safe_pdf_filename(claim_number: str | None) -> str:
    base = (claim_number or "claim").replace("/", "_").replace("\\", "_")
    return f"claimiq-report-{base}.pdf"


def serialize_audit_log_row(row: Any) -> Dict[str, Any]:
    return {
        "id": str(row.id) if hasattr(row, "id") else None,
        "event_type": row.event_type,
        "actor_id": str(row.actor_id),
        "resource_type": row.resource_type,
        "resource_id": str(row.resource_id),
        "action": row.action,
        "details": _try_parse(row.details),
        "created_at": row.created_at.isoformat() if row.created_at else None,
    }


def _try_parse(s: Optional[str]) -> Any:
    if not s:
        return {}
    try:
        return json.loads(s)
    except (ValueError, TypeError):
        return s


# Re-export for convenience
__all__ = [
    "render_claim_report_pdf",
    "recommend",
    "safe_pdf_filename",
    "serialize_audit_log_row",
]
