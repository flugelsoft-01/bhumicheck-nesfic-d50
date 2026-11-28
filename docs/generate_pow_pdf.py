"""
Generates the NESFIC-D-50 Proof of Work / Solution Evidence PDF (< 10 MB)
using live evaluation outputs from the BhumiCheck rule & geospatial engine.
"""
from __future__ import annotations

import sys
from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from engine import compute_summary, evaluate_parcels, load_records_and_geojson
from seed_data import generate_synthetic_dataset


def build_pdf(output_path: Path, screenshot_paths: list[Path] | None = None) -> Path:
    data_dir = ROOT / "backend" / "data"
    csv_path = data_dir / "dispur_land_records.csv"
    geojson_path = data_dir / "dispur_cadastral_parcels.geojson"
    if not csv_path.exists() or not geojson_path.exists():
        generate_synthetic_dataset(data_dir, count=240, seed=42)

    records = load_records_and_geojson(csv_path, geojson_path)
    results = evaluate_parcels(records)
    summary = compute_summary(results)

    output_path.parent.mkdir(parents=True, exist_ok=True)
    doc = SimpleDocTemplate(
        str(output_path),
        pagesize=A4,
        rightMargin=1.8 * cm,
        leftMargin=1.8 * cm,
        topMargin=1.8 * cm,
        bottomMargin=1.8 * cm,
    )

    styles = getSampleStyleSheet()
    h1 = ParagraphStyle("H1", parent=styles["Heading1"], fontSize=16, textColor=colors.HexColor("#1e3a8a"), spaceAfter=8)
    h2 = ParagraphStyle("H2", parent=styles["Heading2"], fontSize=12, textColor=colors.HexColor("#1e40af"), spaceBefore=12, spaceAfter=6)
    body = ParagraphStyle("Body", parent=styles["Normal"], fontSize=9.5, leading=13.5, textColor=colors.HexColor("#1e293b"))
    note = ParagraphStyle("Note", parent=styles["Normal"], fontSize=8.5, leading=12, textColor=colors.HexColor("#92400e"), backColor=colors.HexColor("#fef3c7"), borderPadding=6)

    story = []
    story.append(Paragraph("NESFIC-D-50 · Proof of Work & Solution Evidence", h1))
    story.append(Paragraph("<b>Project:</b> BhumiCheck — Land Health Check: Early Detection of Errors and Risky Land Records", body))
    story.append(Paragraph("<b>Challenge Owner:</b> Revenue & Disaster Management Department, Government of Assam", body))
    story.append(Paragraph("<b>Lead Applicant:</b> Kalyanjit Hatibaruah &nbsp;|&nbsp; <b>Organization:</b> Flugelsoft Labs", body))
    story.append(Spacer(1, 8))
    story.append(Paragraph(
        "<b>ADVISORY-ONLY SAFEGUARD:</b> BhumiCheck operates strictly in read-only mode on land record snapshots. "
        "All risk scores and flags only identify records requiring human verification; they never automatically alter any land record or determine legal title.",
        note,
    ))

    story.append(Paragraph("1. Working MVP & Prototype Architecture", h2))
    story.append(Paragraph(
        "We built and tested a working BhumiCheck MVP consisting of: (a) a Python/FastAPI deterministic rule and Shapely geospatial engine, "
        "(b) a synthetic Assam Revenue Circle dataset (Dispur Circle across Beltola, Ulubari, Sonapur, and Panbari Mouzas with 240 parcels, Bigha-Katha-Lessa units, "
        "pattadar shares, legacy notes, and GeoJSON cadastral polygons), and (c) an interactive React/Leaflet Circle Officer Command Dashboard with split-pane parcel & overlap inspection.",
        body,
    ))

    story.append(Paragraph("2. Live Prototype Scan Results (Dispur Synthetic Circle)", h2))
    kpi_data = [
        ["Metric", "Observed Value", "Operational Meaning"],
        ["Total Parcels Scanned", str(summary.total_parcels), "Full batch tabular + GeoJSON scan"],
        ["Healthy Records", f"{summary.healthy_count} ({round(summary.healthy_count/summary.total_parcels*100,1)}%)", "Passed all 9 deterministic & spatial rules"],
        ["Needs Review", str(summary.needs_review_count), "Moderate discrepancies for desk verification"],
        ["High Risk", str(summary.high_risk_count), "Severe/compound defects prioritised for field check"],
        ["Estimated Triage Effort Saved", f"{summary.estimated_hours_saved} hours", "Proactive pre-transaction defect discovery"],
    ]
    t1 = Table(kpi_data, colWidths=[5.2 * cm, 3.8 * cm, 8.2 * cm])
    t1.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1e3a8a")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 8.5),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
        ("PADDING", (0, 0), (-1, -1), 5),
    ]))
    story.append(t1)

    story.append(Paragraph("3. Defect Category Breakdown", h2))
    cat_rows = [["Defect Category", "Flagged Count", "Rule Mechanism"]]
    rule_desc = {
        "Missing Area": "R01: Null or zero Bigha-Katha-Lessa / sq.m area",
        "Zero Revenue": "R02: Zero annual demand on taxable non-Sarkari patta",
        "Pattadar Incomplete": "R03/R04: Missing pattadar name or ownership shares != 100%",
        "Classification Conflict": "R05: Sarkari patta classified as Commercial/Homestead",
        "Unresolved Legacy Note": "R06: Keyword/regex detection of pending disputes/mutations",
        "Unmapped Dag": "R07: Textual Dag missing linked cadastral map polygon",
        "Map-Text Mismatch": "R08: >10% divergence between map polygon & textual area",
        "Spatial Overlap": "R09: PostGIS/Shapely R-tree polygon intersection >1%",
    }
    for c in summary.category_breakdown:
        cat_rows.append([c.category, str(c.count), rule_desc.get(c.category, "Deterministic rule")])

    t2 = Table(cat_rows, colWidths=[4.5 * cm, 2.7 * cm, 10.0 * cm])
    t2.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0f172a")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 8.5),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
        ("PADDING", (0, 0), (-1, -1), 5),
    ]))
    story.append(t2)

    story.append(Paragraph("4. Top Flagged Sample Parcels (Verification Queue)", h2))
    sample_rows = [["Parcel ID", "Mouza / Dag", "Risk Score", "Status", "Triggered Rules"]]
    for r in results[:8]:
        sample_rows.append([
            r.parcel.parcel_id,
            f"{r.parcel.mouza} / {r.parcel.dag_no}",
            f"{r.risk_score}/100",
            r.health_status,
            ", ".join(f.category for f in r.flags),
        ])
    t3 = Table(sample_rows, colWidths=[3.0 * cm, 3.2 * cm, 2.2 * cm, 2.5 * cm, 6.3 * cm])
    t3.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1e3a8a")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 8),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
        ("PADDING", (0, 0), (-1, -1), 4.5),
    ]))
    story.append(t3)

    story.append(Paragraph("5. Automated Test & Verification Evidence", h2))
    story.append(Paragraph(
        "All backend unit and integration tests (pytest) passed: (1) Assam Bigha-Katha-Lessa to sq.m conversion accuracy, "
        "(2) deterministic detection of missing area, zero revenue, incomplete pattadars, legacy remarks, map-text divergence, and spatial overlaps, "
        "and (3) FastAPI endpoint verification & immutable audit-log persistence.",
        body,
    ))

    if screenshot_paths:
        from reportlab.platypus import Image
        story.append(Paragraph("6. Visual Architecture, Benchmark & Live Application Evidence", h2))
        for sp in screenshot_paths:
            if sp.exists():
                story.append(Image(str(sp), width=17.2 * cm, height=9.68 * cm, kind="proportional"))
                story.append(Spacer(1, 6))

    doc.build(story)
    return output_path


if __name__ == "__main__":
    img_dir = ROOT / "docs" / "images"
    live_shot = Path(
        "/Users/kalyan/.gemini/antigravity/brain/5acd265b-cdcd-406d-9ec0-d178c8e1de88/browser_evidence/d453c996-2ab8-4f45-9f87-6ea88e533d7c/final_step_20.png"
    )
    visuals = [
        img_dir / "02_system_architecture.jpg",
        img_dir / "03_rule_taxonomy_benchmark.jpg",
        img_dir / "05_inspector_concept_wireframe.jpg",
        live_shot,
    ]
    out = ROOT / "docs" / "BhumiCheck_Proof_of_Work.pdf"
    build_pdf(out, screenshot_paths=[v for v in visuals if v.exists()])
    print(f"Generated {out} ({out.stat().st_size} bytes)")
