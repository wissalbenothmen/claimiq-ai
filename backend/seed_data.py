"""
ClaimIQ AI — rich seed script.

Creates ~40 diverse claims spanning every status/risk band, then runs fraud
analysis so the UI has score, indicators, and cross-modal data on first boot.

Usage::

    python seed_data.py              # bootstrap user + seed via API
    python seed_data.py --reset      # wipe and reseed (dev only)
    python seed_data.py --no-fraud   # skip fraud-analysis pass (faster)

The script will:
  1. Ensure the demo adjuster (demo@claimiq.com / demo1234) exists in the DB.
  2. Log in via the API.
  3. Create claims if fewer than 30 exist.
  4. Apply target statuses.
  5. Run fraud analysis on every claim.

Backend must be running at http://localhost:8013.
"""
from __future__ import annotations

import argparse
import asyncio
import sys
import uuid
from datetime import datetime, timedelta, timezone

import httpx
from sqlalchemy import delete, select

# Importing app code so we can bootstrap the demo user directly in the DB —
# avoids a chicken-and-egg problem on a fresh install.
from app.auth import hash_password
from app.database import AsyncSessionLocal, Base, engine
from app.models import audit_log, claim, claim_document, fraud_indicator, adjuster_note  # noqa: F401  ensure registration
from app.models.user import User

API = "http://localhost:8013/api/v1"
DEMO_EMAIL = "demo@claimiq.com"
DEMO_PASSWORD = "demo1234"
DEMO_FULL_NAME = "Demo Adjuster"
DEMO_ROLE = "adjuster"

_BASE = datetime.now(timezone.utc) - timedelta(days=120)


def _days_ago(n: int) -> str:
    return (_BASE + timedelta(days=n)).isoformat()


# ─────────────────────────── Claim catalogue ────────────────────────────────
# 40 claims engineered to land across every risk band and every status so the
# UI is dense out of the box. Order matters: dashboard "recent" picks the tail.

CLAIMS: list[dict] = [
    # ───────── Minimal / low risk (clean, small, recent) ─────────
    {"policy_number": "POL-2026-AUTO-0012", "claim_type": "auto", "claimant_name": "Sarah Mitchell",   "claimant_email": "sarah.mitchell@email.com",   "incident_date": _days_ago(5),  "incident_description": "Minor parking-lot bump. Bumper scratched, no injuries. Other driver accepted fault on scene.", "claimed_amount": 850,    "coverage_type": "collision",       "coverage_limit": 15000,  "deductible": 500,  "status": "approved"},
    {"policy_number": "POL-2026-HEALTH-0031", "claim_type": "health", "claimant_name": "Marcus Johnson", "claimant_email": "marcus.j@email.com",         "incident_date": _days_ago(12), "incident_description": "Routine appendectomy at St. Mary's. 2-night stay, no complications.",                                                            "claimed_amount": 4200,   "coverage_type": "medical",         "coverage_limit": 50000,  "deductible": 1000, "status": "approved"},
    {"policy_number": "POL-2026-PROP-0044",   "claim_type": "property", "claimant_name": "Linda Reyes",   "claimant_email": "linda.reyes@email.com",      "incident_date": _days_ago(20), "incident_description": "Kitchen pipe burst, water damage to flooring. Plumber confirmed freeze burst.",                                                  "claimed_amount": 3100,   "coverage_type": "property_damage", "coverage_limit": 80000,  "deductible": 750,  "status": "under_review"},
    {"policy_number": "POL-2026-AUTO-0078",   "claim_type": "auto",     "claimant_name": "Derek Thompson","claimant_email": "dthompson@email.com",        "incident_date": _days_ago(35), "incident_description": "Hit a deer on the highway. Front-end damage, police report on file.",                                                            "claimed_amount": 5500,   "coverage_type": "comprehensive",   "coverage_limit": 20000,  "deductible": 1000, "status": "approved"},
    {"policy_number": "POL-2026-LIAB-0019",   "claim_type": "liability","claimant_name": "Patricia Nguyen","claimant_email":"p.nguyen@email.com",         "incident_date": _days_ago(18), "incident_description": "Customer slip on wet floor at insured business. Minor ankle sprain treated at urgent care.",                                     "claimed_amount": 2800,   "coverage_type": "liability",       "coverage_limit": 100000, "deductible": 0,    "status": "pending_approval"},
    {"policy_number": "POL-2026-AUTO-0301",   "claim_type": "auto",     "claimant_name": "Aiko Tanaka",   "claimant_email": "aiko.t@email.com",           "incident_date": _days_ago(8),  "incident_description": "Side mirror clipped by passing truck. Replacement quote attached.",                                                              "claimed_amount": 620,    "coverage_type": "collision",       "coverage_limit": 12000,  "deductible": 250,  "status": "approved"},
    {"policy_number": "POL-2026-PROP-0277",   "claim_type": "property", "claimant_name": "Hassan Al-Mansoori","claimant_email":"hassan.am@email.com",     "incident_date": _days_ago(15), "incident_description": "Window broken by hail. Single pane replacement.",                                                                                "claimed_amount": 480,    "coverage_type": "structural",      "coverage_limit": 40000,  "deductible": 500,  "status": "approved"},

    # ───────── Medium risk (mid amounts, mild signals) ─────────
    {"policy_number": "POL-2026-AUTO-0093",   "claim_type": "auto",     "claimant_name": "Kevin Walsh",   "claimant_email": "k.walsh@email.com",          "incident_date": _days_ago(28), "incident_description": "Intersection collision, airbag deployed, vehicle total loss. No police report filed.",                                            "claimed_amount": 22500,  "coverage_type": "collision",       "coverage_limit": 25000,  "deductible": 1500, "status": "under_review"},
    {"policy_number": "POL-2026-PROP-0061",   "claim_type": "property", "claimant_name": "Elena Marchetti","claimant_email":"elena.m@email.com",           "incident_date": _days_ago(42), "incident_description": "Wind storm damage to roof and siding. Emergency repairs already in progress.",                                                   "claimed_amount": 31000,  "coverage_type": "structural",      "coverage_limit": 45000,  "deductible": 2000, "status": "under_review"},
    {"policy_number": "POL-2026-HEALTH-0055", "claim_type": "health",   "claimant_name": "Robert Yuen",   "claimant_email": "ryuen@email.com",            "incident_date": _days_ago(55), "incident_description": "Emergency knee surgery after a basketball injury. PT sessions ongoing.",                                                         "claimed_amount": 18500,  "coverage_type": "medical",         "coverage_limit": 50000,  "deductible": 2000, "status": "approved"},
    {"policy_number": "POL-2026-AUTO-0117",   "claim_type": "auto",     "claimant_name": "Sandra Kim",    "claimant_email": "s.kim@email.com",            "incident_date": _days_ago(15), "incident_description": "Highway impact, airbag deployed, front-end damage. Repair estimate matches photos.",                                             "claimed_amount": 14800,  "coverage_type": "collision",       "coverage_limit": 18000,  "deductible": 1000, "status": "submitted"},
    {"policy_number": "POL-2026-LIAB-0038",   "claim_type": "liability","claimant_name": "Thomas Okafor", "claimant_email": "t.okafor@email.com",         "incident_date": _days_ago(63), "incident_description": "Construction worker injury at insured property. Scaffolding collapse, arm fracture, lost wages.",                                "claimed_amount": 42000,  "coverage_type": "liability",       "coverage_limit": 200000, "deductible": 5000, "status": "under_review"},
    {"policy_number": "POL-2026-AUTO-0410",   "claim_type": "auto",     "claimant_name": "Margaret Yates","claimant_email": "m.yates@email.com",          "incident_date": _days_ago(33), "incident_description": "Rear-ended at a red light. Whiplash, ER visit, two PT visits.",                                                                  "claimed_amount": 7800,   "coverage_type": "collision",       "coverage_limit": 20000,  "deductible": 750,  "status": "pending_approval"},
    {"policy_number": "POL-2026-PROP-0521",   "claim_type": "property", "claimant_name": "Yannick Diallo","claimant_email": "y.diallo@email.com",         "incident_date": _days_ago(48), "incident_description": "Lightning strike fried HVAC and home electronics. Electrician report attached.",                                                 "claimed_amount": 9450,   "coverage_type": "property_damage", "coverage_limit": 70000,  "deductible": 1000, "status": "approved"},
    {"policy_number": "POL-2026-HEALTH-0612", "claim_type": "health",   "claimant_name": "Priya Raman",   "claimant_email": "priya.r@email.com",          "incident_date": _days_ago(40), "incident_description": "Outpatient procedure for kidney stones, single-night observation.",                                                              "claimed_amount": 11200,  "coverage_type": "medical",         "coverage_limit": 50000,  "deductible": 1500, "status": "approved"},

    # ───────── High risk (large amounts, suspicious patterns) ─────────
    {"policy_number": "POL-2026-PROP-0089",   "claim_type": "property", "claimant_name": "Victor Castillo","claimant_email": "v.castillo@email.com",      "incident_date": _days_ago(71), "incident_description": "Fire destroyed the storage unit. Total loss of electronics and jewelry. No witnesses.",                                          "claimed_amount": 48000,  "coverage_type": "property_damage", "coverage_limit": 50000,  "deductible": 0,    "status": "fraud_flagged"},
    {"policy_number": "POL-2026-AUTO-0142",   "claim_type": "auto",     "claimant_name": "Diane Fletcher","claimant_email": "d.fletcher@email.com",       "incident_date": _days_ago(8),  "incident_description": "Vehicle theft from parking garage overnight. No surveillance footage. Full replacement requested.",                              "claimed_amount": 38500,  "coverage_type": "comprehensive",   "coverage_limit": 40000,  "deductible": 500,  "status": "fraud_flagged"},
    {"policy_number": "POL-2026-LIFE-0007",   "claim_type": "life",     "claimant_name": "Henry Brandt",  "claimant_email": "h.brandt@email.com",         "incident_date": _days_ago(44), "incident_description": "Accidental death claim. Circumstances under active investigation. Multiple beneficiaries.",                                       "claimed_amount": 50000,  "coverage_type": "liability",       "coverage_limit": 50000,  "deductible": 0,    "status": "under_review"},
    {"policy_number": "POL-2026-PROP-0102",   "claim_type": "property", "claimant_name": "Natasha Petrov","claimant_email": "n.petrov@email.com",         "incident_date": _days_ago(30), "incident_description": "Vandalism at commercial property. Severe damage to storefront. Fire marshal suspects arson.",                                    "claimed_amount": 47500,  "coverage_type": "property_damage", "coverage_limit": 50000,  "deductible": 1000, "status": "fraud_flagged"},
    {"policy_number": "POL-2026-HEALTH-0088", "claim_type": "health",   "claimant_name": "Gabriel Torres","claimant_email": "g.torres@email.com",         "incident_date": _days_ago(22), "incident_description": "Back injury claim. Severe pain reported, multiple specialists, no imaging on file.",                                             "claimed_amount": 29000,  "coverage_type": "medical",         "coverage_limit": 30000,  "deductible": 500,  "status": "under_review"},
    {"policy_number": "POL-2026-PROP-0824",   "claim_type": "property", "claimant_name": "Bruno Engel",   "claimant_email": "bruno.e@email.com",          "incident_date": _days_ago(76), "incident_description": "Burglary — high-value art and jewelry taken. No forced entry visible, alarm not triggered.",                                     "claimed_amount": 44000,  "coverage_type": "property_damage", "coverage_limit": 45000,  "deductible": 1500, "status": "fraud_flagged"},
    {"policy_number": "POL-2026-AUTO-0903",   "claim_type": "auto",     "claimant_name": "Tariq Owusu",   "claimant_email": "tariq.o@email.com",          "incident_date": _days_ago(11), "incident_description": "Total-loss collision, single-vehicle, no other party. Receipts predate the loss date by a week.",                                 "claimed_amount": 33200,  "coverage_type": "collision",       "coverage_limit": 35000,  "deductible": 1000, "status": "under_review"},

    # ───────── Already-resolved (rejected / approved tail) ─────────
    {"policy_number": "POL-2026-AUTO-0166",   "claim_type": "auto",     "claimant_name": "Amy Patterson", "claimant_email": "a.patterson@email.com",      "incident_date": _days_ago(50), "incident_description": "Hailstorm damage to roof and hood. Adjuster confirmed dents, certified-shop estimate attached.",                                  "claimed_amount": 4800,   "coverage_type": "comprehensive",   "coverage_limit": 22000,  "deductible": 500,  "status": "approved"},
    {"policy_number": "POL-2026-PROP-0130",   "claim_type": "property", "claimant_name": "James Holloway","claimant_email": "j.holloway@email.com",       "incident_date": _days_ago(67), "incident_description": "Basement flooding from sewer backup. Water restoration company verified remediation cost.",                                      "claimed_amount": 12000,  "coverage_type": "property_damage", "coverage_limit": 60000,  "deductible": 1500, "status": "approved"},
    {"policy_number": "POL-2026-LIAB-0057",   "claim_type": "liability","claimant_name": "Christine Park","claimant_email": "c.park@email.com",           "incident_date": _days_ago(38), "incident_description": "Dog bite — neighbour's child required stitches and rabies prophylaxis.",                                                         "claimed_amount": 6500,   "coverage_type": "liability",       "coverage_limit": 100000, "deductible": 0,    "status": "pending_approval"},
    {"policy_number": "POL-2026-AUTO-0199",   "claim_type": "auto",     "claimant_name": "Marcus Williams","claimant_email":"m.williams@email.com",       "incident_date": _days_ago(3),  "incident_description": "Side-swipe on the freeway. Damage to driver-side door and mirror. Police report and photos provided.",                            "claimed_amount": 3200,   "coverage_type": "collision",       "coverage_limit": 18000,  "deductible": 1000, "status": "submitted"},
    {"policy_number": "POL-2026-PROP-0155",   "claim_type": "property", "claimant_name": "Olga Bernstein","claimant_email": "o.bernstein@email.com",      "incident_date": _days_ago(80), "incident_description": "Roof destroyed by arson. Surveillance shows unknown individual on premises before fire. Full replacement claimed.",              "claimed_amount": 46000,  "coverage_type": "structural",      "coverage_limit": 48000,  "deductible": 2000, "status": "fraud_flagged"},
    {"policy_number": "POL-2026-HEALTH-0110", "claim_type": "health",   "claimant_name": "Frederick Owens","claimant_email":"f.owens@email.com",          "incident_date": _days_ago(25), "incident_description": "Elective knee replacement, pre-authorized. PT plan attached.",                                                                   "claimed_amount": 24000,  "coverage_type": "medical",         "coverage_limit": 50000,  "deductible": 3000, "status": "approved"},
    {"policy_number": "POL-2026-AUTO-0228",   "claim_type": "auto",     "claimant_name": "Isabella Costa","claimant_email": "i.costa@email.com",          "incident_date": _days_ago(60), "incident_description": "Engine fire, vehicle destroyed. Fire dept report confirms mechanical origin.",                                                   "claimed_amount": 19500,  "coverage_type": "comprehensive",   "coverage_limit": 22000,  "deductible": 1000, "status": "rejected"},

    # ───────── Newest submissions (top of dashboard) ─────────
    {"policy_number": "POL-2026-AUTO-0931",   "claim_type": "auto",     "claimant_name": "Noah Williams", "claimant_email": "n.williams@email.com",       "incident_date": _days_ago(2),  "incident_description": "Backed into a pole at low speed. Tail-light replacement.",                                                                       "claimed_amount": 540,    "coverage_type": "collision",       "coverage_limit": 18000,  "deductible": 500,  "status": "submitted"},
    {"policy_number": "POL-2026-PROP-0945",   "claim_type": "property", "claimant_name": "Maya Aronov",   "claimant_email": "maya.a@email.com",           "incident_date": _days_ago(1),  "incident_description": "Refrigerator failure flooded kitchen floor overnight. Floor and cabinet damage.",                                                "claimed_amount": 6800,   "coverage_type": "property_damage", "coverage_limit": 60000,  "deductible": 1000, "status": "submitted"},
    {"policy_number": "POL-2026-HEALTH-0962", "claim_type": "health",   "claimant_name": "Jonas Bauer",   "claimant_email": "j.bauer@email.com",          "incident_date": _days_ago(4),  "incident_description": "Emergency-room visit for chest pain — non-cardiac, observation discharge.",                                                      "claimed_amount": 2300,   "coverage_type": "medical",         "coverage_limit": 50000,  "deductible": 500,  "status": "submitted"},
    {"policy_number": "POL-2026-AUTO-0977",   "claim_type": "auto",     "claimant_name": "Camille Roux",  "claimant_email": "c.roux@email.com",           "incident_date": _days_ago(6),  "incident_description": "Animal collision (raccoon). Bumper and front grill damage.",                                                                     "claimed_amount": 1850,   "coverage_type": "comprehensive",   "coverage_limit": 20000,  "deductible": 500,  "status": "submitted"},
    {"policy_number": "POL-2026-LIAB-0982",   "claim_type": "liability","claimant_name": "Felix Hartmann","claimant_email": "f.hartmann@email.com",       "incident_date": _days_ago(7),  "incident_description": "Visitor tripped on stairs at insured property — wrist sprain.",                                                                  "claimed_amount": 3400,   "coverage_type": "liability",       "coverage_limit": 100000, "deductible": 0,    "status": "submitted"},
    {"policy_number": "POL-2026-PROP-0990",   "claim_type": "property", "claimant_name": "Anya Kovalenko","claimant_email": "a.kovalenko@email.com",      "incident_date": _days_ago(9),  "incident_description": "Garage door damaged by wind, motor needs replacement.",                                                                          "claimed_amount": 2150,   "coverage_type": "structural",      "coverage_limit": 45000,  "deductible": 750,  "status": "submitted"},
    {"policy_number": "POL-2026-AUTO-0998",   "claim_type": "auto",     "claimant_name": "Pierre Lévesque","claimant_email":"p.levesque@email.com",        "incident_date": _days_ago(10), "incident_description": "Sideswipe on icy road. Driver-side door dent.",                                                                                  "claimed_amount": 2980,   "coverage_type": "collision",       "coverage_limit": 18000,  "deductible": 1000, "status": "submitted"},
    {"policy_number": "POL-2026-HEALTH-1005", "claim_type": "health",   "claimant_name": "Sofia Almeida", "claimant_email": "s.almeida@email.com",        "incident_date": _days_ago(13), "incident_description": "Post-op physical therapy for shoulder surgery, 6-week plan.",                                                                    "claimed_amount": 3950,   "coverage_type": "medical",         "coverage_limit": 50000,  "deductible": 1000, "status": "pending_approval"},
    {"policy_number": "POL-2026-PROP-1018",   "claim_type": "property", "claimant_name": "Rohan Mehta",   "claimant_email": "r.mehta@email.com",          "incident_date": _days_ago(17), "incident_description": "Sump-pump failure during heavy rain. Basement carpet and drywall damage.",                                                       "claimed_amount": 7100,   "coverage_type": "property_damage", "coverage_limit": 60000,  "deductible": 1000, "status": "under_review"},
    {"policy_number": "POL-2026-AUTO-1027",   "claim_type": "auto",     "claimant_name": "Mei Lin",       "claimant_email": "mei.l@email.com",            "incident_date": _days_ago(21), "incident_description": "Parking-lot dent and scratch from runaway shopping cart.",                                                                       "claimed_amount": 980,    "coverage_type": "collision",       "coverage_limit": 18000,  "deductible": 500,  "status": "approved"},
    {"policy_number": "POL-2026-LIAB-1042",   "claim_type": "liability","claimant_name": "Lucas Pereira", "claimant_email": "l.pereira@email.com",        "incident_date": _days_ago(27), "incident_description": "Customer slipped on rain-tracked entryway. Knee bruise, urgent-care visit.",                                                     "claimed_amount": 1450,   "coverage_type": "liability",       "coverage_limit": 100000, "deductible": 0,    "status": "approved"},
    {"policy_number": "POL-2026-PROP-1050",   "claim_type": "property", "claimant_name": "Hannah Schmidt","claimant_email": "h.schmidt@email.com",        "incident_date": _days_ago(34), "incident_description": "Tree limb fell on garage roof during storm. Shingle and rafter repair.",                                                         "claimed_amount": 8650,   "coverage_type": "structural",      "coverage_limit": 60000,  "deductible": 1500, "status": "approved"},
]


# ──────────────────────────── Bootstrap helpers ────────────────────────────

async def ensure_demo_user() -> None:
    """Create the demo adjuster directly in the DB if it doesn't exist.

    Talking to the DB avoids needing a separate "register" round-trip during
    seed and lets the script work even if /auth/register is gated later.
    """
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    async with AsyncSessionLocal() as session:
        existing = await session.execute(select(User).where(User.email == DEMO_EMAIL))
        if existing.scalar_one_or_none():
            print(f"  demo user already exists: {DEMO_EMAIL}")
            return
        user = User(
            id=uuid.uuid4(),
            email=DEMO_EMAIL,
            hashed_password=hash_password(DEMO_PASSWORD),
            full_name=DEMO_FULL_NAME,
            role=DEMO_ROLE,
            tenant_id=uuid.uuid4(),
            is_active="true",
        )
        session.add(user)
        await session.commit()
        print(f"  created demo user: {DEMO_EMAIL} / {DEMO_PASSWORD}")


async def reset_db() -> None:
    """Drop and recreate every table. Dev-only escape hatch."""
    print("  !! DROPPING ALL TABLES")
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)


# ────────────────────────────── Main seed flow ─────────────────────────────

async def seed(skip_fraud: bool) -> None:
    async with httpx.AsyncClient(base_url=API, timeout=60) as client:
        # Login
        resp = await client.post(
            "/auth/login",
            data={"username": DEMO_EMAIL, "password": DEMO_PASSWORD},
        )
        if resp.status_code != 200:
            print(f"  login failed: {resp.status_code} — {resp.text[:200]}")
            sys.exit(1)
        token = resp.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        me = (await client.get("/auth/me", headers=headers)).json()
        print(f"  logged in as {me['full_name']} · {me['role']}")

        existing = (await client.get("/claims", headers=headers)).json()
        print(f"  existing claims: {len(existing)}")

        if len(existing) >= 30:
            print("  already populated (>=30 claims) — skipping creation.")
        else:
            print(f"\n=== Creating {len(CLAIMS)} claims ===")
            created = 0
            for i, c in enumerate(CLAIMS, 1):
                payload = dict(c)
                target_status = payload.pop("status", None)
                r = await client.post("/claims", json=payload, headers=headers)
                if r.status_code in (200, 201):
                    body = r.json()
                    print(f"  [{i:02d}] {body['claim_number']:18s} "
                          f"{c['claimant_name']:24s} ${c['claimed_amount']:>10,.0f}")
                    if target_status and target_status != "submitted":
                        await client.patch(
                            f"/claims/{body['id']}/status",
                            json={"status": target_status},
                            headers=headers,
                        )
                    created += 1
                else:
                    print(f"  [{i:02d}] FAILED {r.status_code}: {r.text[:120]}")
            print(f"  created {created}/{len(CLAIMS)}")

        if skip_fraud:
            print("\n  --no-fraud set, skipping analysis pass.")
        else:
            print("\n=== Running fraud analysis on every claim ===")
            all_claims = (await client.get("/claims", headers=headers)).json()
            for c in all_claims:
                r = await client.post(f"/fraud/analyze/{c['id']}", headers=headers)
                try:
                    d = r.json()
                    score = d.get("fraud_score")
                    s = f"{score * 100:.1f}%" if score is not None else "ERR"
                    print(f"  {c['claim_number']:18s} score={s:>8s}  "
                          f"indicators={d.get('indicators_created', '?')}")
                except Exception:
                    print(f"  {c['claim_number']:18s} {r.status_code} {r.text[:80]}")

        print("\n=== Final state (sorted by fraud) ===")
        final = (await client.get("/claims", headers=headers)).json()
        for c in sorted(final, key=lambda x: x.get("fraud_score") or 0, reverse=True)[:15]:
            fs = c.get("fraud_score")
            fs_str = f"{fs * 100:.1f}%" if fs is not None else "  —  "
            print(f"  {c['claim_number']:18s} "
                  f"{c['status']:22s} fraud={fs_str:>7s} ${c['claimed_amount']:>10,.0f}")
        print(f"\n  total claims: {len(final)}")


async def main() -> None:
    parser = argparse.ArgumentParser(description="Seed ClaimIQ AI with demo data.")
    parser.add_argument("--reset", action="store_true", help="Drop all tables before seeding (dev only).")
    parser.add_argument("--no-fraud", action="store_true", help="Skip the per-claim fraud-analysis pass.")
    args = parser.parse_args()

    print("=== Bootstrap ===")
    if args.reset:
        await reset_db()
    await ensure_demo_user()
    await seed(skip_fraud=args.no_fraud)


if __name__ == "__main__":
    asyncio.run(main())
