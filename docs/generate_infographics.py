"""
Programmatic 16:9 (1920x1080) high-impact blueprint-grid infographic generator
for BhumiCheck (NESFIC-D-50) using Pillow and live backend metrics.
"""
from __future__ import annotations

import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from engine import compute_summary, evaluate_parcels, load_records_and_geojson
from seed_data import generate_synthetic_dataset

W, H = 1920, 1080
FONT_BOLD = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
FONT_REG = "/System/Library/Fonts/Supplemental/Arial.ttf"

NAVY = (15, 23, 42)
BLUE = (29, 78, 216)
CYAN = (8, 145, 178)
EMERALD = (5, 150, 105)
AMBER = (217, 119, 6)
CRIMSON = (220, 38, 38)
SLATE = (71, 85, 105)
LIGHT_BG = (248, 250, 252)
GRID_COLOR = (226, 232, 240)
WHITE = (255, 255, 255)


def f_bold(size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(FONT_BOLD, size)


def f_reg(size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(FONT_REG, size)


def new_blueprint_canvas(title: str, subtitle: str) -> tuple[Image.Image, ImageDraw.ImageDraw]:
    img = Image.new("RGB", (W, H), LIGHT_BG)
    draw = ImageDraw.Draw(img)

    # Blueprint grid
    for x in range(0, W, 40):
        draw.line([(x, 0), (x, H)], fill=GRID_COLOR, width=1)
    for y in range(0, H, 40):
        draw.line([(0, y), (W, y)], fill=GRID_COLOR, width=1)

    # Header bar
    draw.rectangle([0, 0, W, 130], fill=NAVY)
    draw.rectangle([0, 126, W, 132], fill=BLUE)
    draw.text((64, 24), title, font=f_bold(36), fill=WHITE)
    draw.text((64, 76), subtitle, font=f_reg(22), fill=(148, 163, 184))

    # Footer badge
    draw.text(
        (64, H - 42),
        "BhumiCheck · NESFIC-D-50 · Revenue & Disaster Management Dept., Assam · Lead Applicant: Kalyanjit Hatibaruah (Flugelsoft Labs)",
        font=f_reg(18),
        fill=SLATE,
    )
    return img, draw


def draw_card(
    draw: ImageDraw.ImageDraw,
    box: tuple[int, int, int, int],
    accent: tuple[int, int, int],
    fill: tuple[int, int, int] = WHITE,
) -> None:
    x1, y1, x2, y2 = box
    draw.rounded_rectangle([x1 + 4, y1 + 4, x2 + 4, y2 + 4], radius=16, fill=(203, 213, 225))
    draw.rounded_rectangle([x1, y1, x2, y2], radius=16, fill=fill, outline=accent, width=3)
    draw.rounded_rectangle([x1, y1, x2, y1 + 12], radius=8, fill=accent)


def wrap_text(draw: ImageDraw.ImageDraw, text: str, font: ImageFont.FreeTypeFont, max_w: int) -> list[str]:
    words = text.split()
    lines: list[str] = []
    cur = ""
    for w in words:
        test = f"{cur} {w}".strip()
        if draw.textlength(test, font=font) <= max_w:
            cur = test
        else:
            if cur:
                lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def gen_03_rule_benchmark(out_dir: Path) -> Path:
    data_dir = ROOT / "backend" / "data"
    csv_p = data_dir / "dispur_land_records.csv"
    geo_p = data_dir / "dispur_cadastral_parcels.geojson"
    if not csv_p.exists():
        generate_synthetic_dataset(data_dir, count=240, seed=42)
    summary = compute_summary(evaluate_parcels(load_records_and_geojson(csv_p, geo_p)))

    img, draw = new_blueprint_canvas(
        "9-RULE LAND HEALTH TAXONOMY & SYNTHETIC CIRCLE BENCHMARK",
        f"{summary.total_parcels} Parcels Scanned Across 4 Dispur Mouzas · 100% Deterministic Explainability",
    )

    # Top KPI strip
    kpis = [
        ("TOTAL SCANNED", str(summary.total_parcels), "Dispur Circle", BLUE),
        ("HEALTHY RECORDS", f"{summary.healthy_count} ({round(summary.healthy_count/summary.total_parcels*100)}%)", "Passed All 9 Rules", EMERALD),
        ("NEEDS REVIEW", str(summary.needs_review_count), "Desk Triage", AMBER),
        ("HIGH RISK", str(summary.high_risk_count), "Priority Field Check", CRIMSON),
        ("EFFORT SAVED", f"{summary.estimated_hours_saved} hrs", "Proactive Screening", CYAN),
    ]
    kw = 336
    gap = 26
    start_x = 64
    for i, (lbl, val, sub, col) in enumerate(kpis):
        x1 = start_x + i * (kw + gap)
        draw_card(draw, (x1, 162, x1 + kw, 298), col)
        draw.text((x1 + 22, 184), lbl, font=f_bold(17), fill=SLATE)
        draw.text((x1 + 22, 212), val, font=f_bold(34), fill=col)
        draw.text((x1 + 22, 258), sub, font=f_reg(17), fill=SLATE)

    # 3x3 Rule Grid
    rules = [
        ("R01 · Missing Area", "+35 Risk", "Null or zero Bigha-Katha-Lessa or sq.m textual area", CRIMSON),
        ("R02 · Zero Revenue", "+25 Risk", "Zero annual demand on taxable non-Sarkari patta", AMBER),
        ("R03 · Incomplete Pattadar", "+30 Risk", "Missing landholder name or empty ownership record", CRIMSON),
        ("R04 · Share Sum != 100%", "+25 Risk", "Co-pattadar ownership shares fail to sum to 100%", AMBER),
        ("R05 · Patta-Class Conflict", "+30 Risk", "Government (Sarkari) patta tagged Commercial/Homestead", CRIMSON),
        ("R06 · Legacy Note Flag", "+20 Risk", "Unresolved mutation, stay, or dispute remarks detected", BLUE),
        ("R07 · Unmapped Dag", "+35 Risk", "Textual Dag record missing linked cadastral polygon", CRIMSON),
        ("R08 · Map-Text Mismatch", "+35 Risk", ">10% divergence between map polygon & textual area", CYAN),
        ("R09 · Spatial Overlap", "+40 Risk", "Shapely/PostGIS R-tree boundary intersection >1%", CRIMSON),
    ]
    cw, ch = 568, 210
    for idx, (rtitle, rweight, rdesc, rcol) in enumerate(rules):
        row = idx // 3
        col = idx % 3
        x1 = 64 + col * (cw + 44)
        y1 = 330 + row * (ch + 28)
        draw_card(draw, (x1, y1, x1 + cw, y1 + ch), rcol)
        draw.text((x1 + 24, y1 + 28), rtitle, font=f_bold(24), fill=NAVY)
        # Weight pill
        draw.rounded_rectangle([x1 + cw - 138, y1 + 24, x1 + cw - 20, y1 + 60], radius=10, fill=rcol)
        draw.text((x1 + cw - 124, y1 + 31), rweight, font=f_bold(18), fill=WHITE)
        lines = wrap_text(draw, rdesc, f_reg(20), cw - 48)
        for li, line in enumerate(lines):
            draw.text((x1 + 24, y1 + 88 + li * 28), line, font=f_reg(20), fill=SLATE)

    out = out_dir / "03_rule_taxonomy_benchmark.png"
    img.save(out)
    return out


def gen_04_pilot_roadmap(out_dir: Path) -> Path:
    img, draw = new_blueprint_canvas(
        "24-WEEK DEVELOPMENT & DISTRICT PILOT VALIDATION ROADMAP",
        "From Rule Co-Design to Controlled Revenue Circle Pilot & Statewide v2.0 Blueprint",
    )

    phases = [
        (
            "PHASE 1 · WEEKS 1–4",
            "Discovery & Rule Co-Design",
            BLUE,
            [
                "M1.1 Workshops with Circle Officers & Lat Mandals",
                "M1.2 Canonical Schema & v1.0 Rule Pack (25–30 rules)",
                "Deliverable: Data Safeguard Protocol & Spec",
            ],
        ),
        (
            "PHASE 2 · WEEKS 5–10",
            "Core Engine & Prototype",
            CYAN,
            [
                "M2.1 Tabular & Assam Unit Normalisation Engine",
                "M2.2 PostGIS / Shapely Overlap & Area Detector",
                "M2.3 Interactive Dashboard & Map Inspector",
            ],
        ),
        (
            "PHASE 3 · WEEKS 11–16",
            "MVP, Security & UAT",
            EMERALD,
            [
                "M3.1 RBAC, Triage Queue & Immutable Audit Log",
                "M3.2 100k+ Parcel Performance & Security Hardening",
                "M3.3 PILOT-READY MVP SIGN-OFF (END WEEK 16)",
            ],
        ),
        (
            "PHASE 4 · WEEKS 17–24",
            "Controlled District Pilot",
            AMBER,
            [
                "M4.1 Approved Snapshot Scan (2–3 Revenue Circles)",
                "M4.2 Field Verification Loop (Target >=85% Precision)",
                "M4.3 Calibrated v2.0 Statewide Rollout Blueprint",
            ],
        ),
    ]

    # Timeline axis
    draw.line([(120, 210), (1800, 210)], fill=NAVY, width=6)
    cw = 415
    gap = 44
    for i, (wk, title, col, bullets) in enumerate(phases):
        x1 = 64 + i * (cw + gap)
        cx = x1 + cw // 2
        draw.ellipse([cx - 18, 192, cx + 18, 228], fill=col, outline=WHITE, width=4)
        draw.line([(cx, 228), (cx, 270)], fill=col, width=4)

        draw_card(draw, (x1, 270, x1 + cw, 820), col)
        draw.rounded_rectangle([x1 + 22, 298, x1 + cw - 22, 342], radius=8, fill=col)
        draw.text((x1 + 36, 309), wk, font=f_bold(20), fill=WHITE)
        draw.text((x1 + 24, 366), title, font=f_bold(25), fill=NAVY)

        y_cursor = 430
        for b in bullets:
            lines = wrap_text(draw, f"• {b}", f_reg(20), cw - 48)
            for ln in lines:
                draw.text((x1 + 24, y_cursor), ln, font=f_reg(20), fill=SLATE)
                y_cursor += 28
            y_cursor += 18

    # Bottom Highlight Banner
    draw.rounded_rectangle([64, 865, W - 64, 980], radius=14, fill=NAVY)
    draw.text(
        (100, 892),
        "SOLUTION READY FOR PILOT VALIDATION: END OF WEEK 16 (MONTH 4)",
        font=f_bold(26),
        fill=(52, 211, 153),
    )
    draw.text(
        (100, 934),
        "Success KPIs: >= 85% Flag Precision  |  >= 90% Known-Defect Recall  |  < 15% False-Positive Rate  |  Zero Source Record Modification",
        font=f_reg(20),
        fill=WHITE,
    )

    out = out_dir / "04_pilot_roadmap.png"
    img.save(out)
    return out


def gen_05_inspector_wireframe(out_dir: Path) -> Path:
    img, draw = new_blueprint_canvas(
        "SPLIT-PANE PARCEL & CADASTRAL OVERLAP INSPECTOR WORKFLOW",
        "Unified Textual Register + Interactive Leaflet Map + Human-in-the-Loop Audit Trail",
    )

    # Left Pane: Textual & Rule Details
    draw_card(draw, (64, 165, 930, 980), BLUE)
    draw.text((94, 195), "LEFT PANE · TEXTUAL REGISTER & TRIGGERED RULES", font=f_bold(22), fill=BLUE)
    draw.rounded_rectangle([94, 240, 900, 310], radius=10, fill=(254, 242, 242), outline=CRIMSON, width=2)
    draw.text((114, 260), "DIS-BEL-141 · Dag 141 / Patta 60 · HIGH RISK (80/100)", font=f_bold(22), fill=CRIMSON)

    # Attributes grid
    attrs = [
        ("Patta Type", "Myadi"),
        ("Annual Revenue", "INR 0.00 (Flagged)"),
        ("Text Area", "0B-1K-5.2L (337.13 m2)"),
        ("Map Area", "227.93 m2 (32.4% diff)"),
    ]
    for idx, (k, v) in enumerate(attrs):
        ax = 94 + (idx % 2) * 405
        ay = 335 + (idx // 2) * 85
        draw.rounded_rectangle([ax, ay, ax + 385, ay + 70], radius=8, fill=LIGHT_BG, outline=GRID_COLOR, width=2)
        draw.text((ax + 14, ay + 10), k, font=f_reg(16), fill=SLATE)
        draw.text((ax + 14, ay + 34), v, font=f_bold(19), fill=NAVY)

    # Triggered Rules
    draw.text((94, 525), "TRIGGERED CONSISTENCY RULES (3):", font=f_bold(19), fill=NAVY)
    rule_boxes = [
        ("R02 · Zero Land Revenue on Taxable Patta (+25)", AMBER),
        ("R06 · Unresolved Legacy Mutation Remark (+20)", BLUE),
        ("R08 · Cadastral Map vs Text Area Mismatch (+35)", CRIMSON),
    ]
    for i, (rtxt, rcol) in enumerate(rule_boxes):
        ry = 565 + i * 74
        draw.rounded_rectangle([94, ry, 900, ry + 58], radius=8, fill=WHITE, outline=rcol, width=2)
        draw.text((114, ry + 17), rtxt, font=f_bold(19), fill=rcol)

    draw.rounded_rectangle([94, 805, 900, 945], radius=10, fill=(254, 243, 199), outline=AMBER, width=2)
    draw.text((114, 822), "Pattadar Share Table & Legacy Note:", font=f_bold(18), fill=NAVY)
    draw.text((114, 854), "Jitul Hazarika (100% Share) · Note: 'Pending mutation order 2014'", font=f_reg(18), fill=SLATE)
    draw.text((114, 892), "ADVISORY ONLY: Never alters source records or determines title.", font=f_bold(17), fill=AMBER)

    # Right Pane: Map + Verification
    draw_card(draw, (966, 165, 1856, 980), EMERALD)
    draw.text((996, 195), "RIGHT PANE · CADASTRAL MAP & OFFICER VERIFICATION", font=f_bold(22), fill=EMERALD)

    # Simulated Map Box
    draw.rounded_rectangle([996, 240, 1826, 675], radius=12, fill=(241, 245, 249), outline=SLATE, width=2)
    # Healthy neighbour polygons (green)
    draw.polygon([(1050, 290), (1260, 290), (1250, 440), (1040, 435)], fill=(167, 243, 208), outline=EMERALD, width=3)
    draw.polygon([(1520, 300), (1760, 300), (1750, 460), (1510, 455)], fill=(167, 243, 208), outline=EMERALD, width=3)
    # Selected parcel (blue)
    draw.polygon([(1230, 350), (1540, 345), (1530, 560), (1220, 555)], fill=(191, 219, 254), outline=BLUE, width=4)
    # Overlap zone (crimson)
    draw.polygon([(1230, 350), (1350, 350), (1345, 440), (1225, 438)], fill=(252, 165, 165), outline=CRIMSON, width=4)
    draw.text((1020, 625), "Legend:  [Blue] Selected Parcel   [Green] Healthy Neighbour   [Red] Spatial Overlap Zone", font=f_bold(17), fill=NAVY)

    # Verification Form Box
    draw.rounded_rectangle([996, 700, 1826, 945], radius=10, fill=LIGHT_BG, outline=BLUE, width=2)
    draw.text((1020, 720), "OFFICIAL VERIFICATION & IMMUTABLE AUDIT LOG", font=f_bold(20), fill=NAVY)
    draw.text((1020, 762), "Status: [ Confirmed Defect ]    Assigned To: [ Lat Mandal (Lot 4) ]", font=f_reg(19), fill=SLATE)
    draw.text((1020, 800), "Notes: 'Field verification scheduled for Dag 141 area reconciliation'", font=f_reg(19), fill=SLATE)
    draw.rounded_rectangle([1470, 865, 1800, 920], radius=10, fill=BLUE)
    draw.text((1496, 881), "Save Verification & Log", font=f_bold(19), fill=WHITE)

    out = out_dir / "05_inspector_concept_wireframe.png"
    img.save(out)
    return out


if __name__ == "__main__":
    out_dir = ROOT / "docs" / "images"
    out_dir.mkdir(parents=True, exist_ok=True)
    for fn in (gen_03_rule_benchmark, gen_04_pilot_roadmap, gen_05_inspector_wireframe):
        p = fn(out_dir)
        print(f"Generated {p} ({p.stat().st_size} bytes)")
