"""
Capture rich product screenshots for the audit folder.

Assumes:
  - backend is running at http://localhost:8013 (seeded with `seed_data.py`)
  - frontend dev server is running at http://localhost:5013

Run::

    python scripts/capture_screenshots.py

Output: project-audit/screenshots/*.png
"""

from __future__ import annotations

import asyncio
import sys
from pathlib import Path

import httpx
from playwright.async_api import Page, async_playwright

OUT = Path(__file__).resolve().parents[1] / "project-audit" / "screenshots"
OUT.mkdir(parents=True, exist_ok=True)

FRONTEND = "http://localhost:5013"
API = "http://localhost:8013/api/v1"
EMAIL = "demo@claimiq.com"
PASSWORD = "demo1234"
VIEWPORT = {"width": 1440, "height": 900}


async def login(page: Page) -> str:
    """Log into the UI, return the JWT for API-side queries."""
    await page.goto(f"{FRONTEND}/login", wait_until="networkidle")
    await page.wait_for_timeout(1200)  # let the animated AI demo settle
    await page.screenshot(path=str(OUT / "01_login_split.png"), full_page=False)

    await page.fill('input[name="email"]', EMAIL)
    await page.fill('input[name="password"]', PASSWORD)
    await page.click('button[type="submit"]')
    await page.wait_for_url(f"{FRONTEND}/dashboard", timeout=10_000)

    return await page.evaluate("() => localStorage.getItem('access_token')")


async def pick_highest_risk_claim(token: str) -> dict | None:
    """Query the API for the claim with the highest fraud score."""
    async with httpx.AsyncClient(base_url=API, timeout=15) as client:
        r = await client.get(
            "/claims",
            params={"limit": 100},
            headers={"Authorization": f"Bearer {token}"},
        )
        r.raise_for_status()
        claims = r.json()
    scored = [c for c in claims if c.get("fraud_score") is not None]
    if not scored:
        return None
    scored.sort(key=lambda c: c["fraud_score"], reverse=True)
    return scored[0]


async def shoot(page: Page, path: str, file: str, *, wait_ms: int = 1400, full: bool = True) -> None:
    print(f"  -> {file}")
    await page.goto(f"{FRONTEND}{path}", wait_until="networkidle")
    await page.wait_for_timeout(wait_ms)
    await page.screenshot(path=str(OUT / file), full_page=full)


async def shoot_fraud_analysis_for(page: Page, claim_number: str) -> None:
    """Open the fraud-analysis page and select a specific claim by number."""
    await page.goto(f"{FRONTEND}/fraud-analysis", wait_until="networkidle")
    await page.wait_for_timeout(1200)

    # Filter the left rail to the exact claim so we know what we're clicking.
    search = page.locator('input[placeholder="Search claims…"]')
    if await search.count() > 0:
        await search.fill(claim_number[-8:])  # last 8 chars are unique
        await page.wait_for_timeout(400)

    # Each rail row is a <button> whose first child is the mono-id span. Click it.
    target = page.locator(f"button:has-text('{claim_number}')").first
    await target.click()
    await page.wait_for_timeout(2200)  # let the donut + narrative animation finish

    await page.screenshot(path=str(OUT / "04_fraud_analysis_split.png"), full_page=True)
    print("  -> 04_fraud_analysis_split.png  (claim:", claim_number, ")")


async def shoot_fraud_indicators_closeup(page: Page) -> None:
    """Zoom-in on the triggered fraud indicators block — the headline AI moment."""
    # Find the indicators section heading and crop around it.
    heading = page.locator('h3:has-text("Fraud indicators")').first
    if await heading.count() == 0:
        print("  -- skipped 09_fraud_indicators_closeup (no indicators block visible)")
        return

    # Bounding-box of the whole card containing the heading.
    card = page.locator('div.card, div.card-glass, div.ai-border').filter(has=heading).first
    box = await card.bounding_box()
    if not box:
        return

    # Pad a little so the card's border + glow are inside the crop.
    pad = 20
    clip = {
        "x": max(0, box["x"] - pad),
        "y": max(0, box["y"] - pad),
        "width": box["width"] + pad * 2,
        "height": box["height"] + pad * 2,
    }
    await page.screenshot(path=str(OUT / "09_fraud_indicators_closeup.png"), clip=clip)
    print("  -> 09_fraud_indicators_closeup.png")


async def main() -> None:
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(headless=True)
        ctx = await browser.new_context(viewport=VIEWPORT, device_scale_factor=2)
        page = await ctx.new_page()

        print("=== Login ===")
        token = await login(page)

        print("=== Pages ===")
        await shoot(page, "/dashboard", "02_dashboard_main.png")
        await shoot(page, "/claims", "03_claims_list.png")

        print("=== Pick highest-risk claim ===")
        target = await pick_highest_risk_claim(token)
        if target:
            print(
                f"  claim {target['claim_number']} · {target['claimant_name']} "
                f"· score {target['fraud_score'] * 100:.0f}%"
            )
            await shoot_fraud_analysis_for(page, target["claim_number"])
            await shoot_fraud_indicators_closeup(page)
        else:
            print("  -- no scored claim found; falling back to first-in-list")
            await page.goto(f"{FRONTEND}/fraud-analysis", wait_until="networkidle")
            await page.wait_for_timeout(1200)
            first = page.locator("button").filter(has=page.locator("text=/^CLM-/")).first
            await first.click()
            await page.wait_for_timeout(2000)
            await page.screenshot(path=str(OUT / "04_fraud_analysis_split.png"), full_page=True)

        await shoot(page, "/analytics", "06_analytics_dashboard.png", wait_ms=2200)
        await shoot(page, "/documents", "07_documents.png")

        # Claim detail — same high-risk claim, full investigation surface.
        if target:
            await page.goto(f"{FRONTEND}/claims/{target['id']}", wait_until="networkidle")
            await page.wait_for_timeout(2000)
            await page.screenshot(path=str(OUT / "05_claim_detail_high_risk.png"), full_page=True)
            print("  -> 05_claim_detail_high_risk.png")

        # Command palette (Cmd/Ctrl+K).
        await page.goto(f"{FRONTEND}/dashboard", wait_until="networkidle")
        await page.wait_for_timeout(600)
        await page.keyboard.press("Control+K")
        await page.wait_for_timeout(700)
        await page.fill('input[aria-label="Command palette query"]', "fraud")
        await page.wait_for_timeout(400)
        await page.screenshot(path=str(OUT / "08_command_palette.png"), full_page=False)
        print("  -> 08_command_palette.png")

        await ctx.close()
        await browser.close()

    print(f"\nDone. Screenshots in: {OUT}")


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except Exception as e:
        print(f"FAILED: {e}", file=sys.stderr)
        sys.exit(1)
