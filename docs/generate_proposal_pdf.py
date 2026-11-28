"""
Generates a formatted Proposal PDF (docs/NESFIC_D50_BhumiCheck_Proposal.pdf)
from the 12-section NESFIC-D-50 proposal markdown with embedded 16:9 infographics.
"""
from __future__ import annotations

import re
from pathlib import Path
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.platypus import Image, Paragraph, SimpleDocTemplate, Spacer

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_MD = Path(
    "/Users/kalyan/.gemini/antigravity/brain/5acd265b-cdcd-406d-9ec0-d178c8e1de88/nesfic-d50-proposal.md"
)
IMG_DIR = ROOT / "docs" / "images"

SECTION_IMAGES = {
    "2.": ("01_before_after_workflow.jpg", "Figure 1: Proactive Land Health Check vs. Current Reactive Workflow"),
    "3.": ("05_inspector_concept_wireframe.jpg", "Figure 2: Split-Pane Parcel & Cadastral Overlap Inspector Workflow"),
    "4.": ("02_system_architecture.jpg", "Figure 3: BhumiCheck Advisory-Only Architecture & Zero Write-Back Pipeline"),
    "6.": ("04_pilot_roadmap.jpg", "Figure 4: 24-Week Development & District Pilot Validation Roadmap"),
    "9.": ("03_rule_taxonomy_benchmark.jpg", "Figure 5: 9-Rule Land Health Taxonomy & Synthetic Circle Benchmark"),
}


def _md_inline_to_rl(text: str) -> str:
    safe = escape(text)
    safe = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", safe)
    safe = re.sub(r"\*(.+?)\*", r"<i>\1</i>", safe)
    safe = re.sub(r"`(.+?)`", r"<font name='Courier'>\1</font>", safe)
    return safe


def build_proposal_pdf(md_path: Path, out_pdf: Path) -> Path:
    raw = md_path.read_text(encoding="utf-8")
    sections = re.split(r"\n## ", raw)[1:]

    out_pdf.parent.mkdir(parents=True, exist_ok=True)
    doc = SimpleDocTemplate(
        str(out_pdf),
        pagesize=A4,
        rightMargin=1.8 * cm,
        leftMargin=1.8 * cm,
        topMargin=1.8 * cm,
        bottomMargin=1.8 * cm,
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "DocTitle",
        parent=styles["Heading1"],
        fontSize=16,
        leading=20,
        textColor=colors.HexColor("#1e3a8a"),
        spaceAfter=6,
    )
    meta_style = ParagraphStyle(
        "Meta",
        parent=styles["Normal"],
        fontSize=9.5,
        leading=13,
        textColor=colors.HexColor("#475569"),
        spaceAfter=4,
    )
    h2_style = ParagraphStyle(
        "SecHeading",
        parent=styles["Heading2"],
        fontSize=11.5,
        leading=15,
        textColor=colors.HexColor("#1e40af"),
        spaceBefore=12,
        spaceAfter=5,
    )
    body_style = ParagraphStyle(
        "BodyText",
        parent=styles["Normal"],
        fontSize=9.5,
        leading=13.5,
        textColor=colors.HexColor("#1e293b"),
        spaceAfter=5,
    )
    bullet_style = ParagraphStyle(
        "BulletText",
        parent=body_style,
        leftIndent=14,
        firstLineIndent=-8,
        spaceAfter=3,
    )
    caption_style = ParagraphStyle(
        "Caption",
        parent=styles["Normal"],
        fontSize=8.5,
        leading=11,
        alignment=1,
        textColor=colors.HexColor("#475569"),
        spaceBefore=3,
        spaceAfter=10,
    )

    story = [
        Paragraph("NESFIC-D-50 Proposal: BhumiCheck (Land Health Check)", title_style),
        Paragraph(
            "<b>Challenge:</b> Land Health Check: Early Detection of Errors and Risky Land Records",
            meta_style,
        ),
        Paragraph(
            "<b>Challenge Owner:</b> Revenue &amp; Disaster Management Department, Government of Assam",
            meta_style,
        ),
        Paragraph(
            "<b>Lead Applicant:</b> Kalyanjit Hatibaruah &nbsp;|&nbsp; <b>Organization:</b> Flugelsoft Labs",
            meta_style,
        ),
        Spacer(1, 8),
    ]

    for sec in sections:
        lines = sec.splitlines()
        heading = lines[0].strip()
        story.append(Paragraph(escape(heading), h2_style))

        for line in lines[1:]:
            s = line.strip()
            if not s or s == "---":
                continue
            if s.startswith("- "):
                story.append(Paragraph(f"• {_md_inline_to_rl(s[2:].strip())}", bullet_style))
            elif re.match(r"^\d+\.\s+", s):
                story.append(Paragraph(_md_inline_to_rl(s), bullet_style))
            else:
                story.append(Paragraph(_md_inline_to_rl(s), body_style))

        # Embed matching 16:9 infographic if present
        for prefix, (fname, caption) in SECTION_IMAGES.items():
            if heading.startswith(prefix):
                img_path = IMG_DIR / fname
                if img_path.exists():
                    story.append(Spacer(1, 4))
                    story.append(Image(str(img_path), width=17.2 * cm, height=9.68 * cm, kind="proportional"))
                    story.append(Paragraph(f"<i>{escape(caption)}</i>", caption_style))

    doc.build(story)
    return out_pdf


if __name__ == "__main__":
    out = ROOT / "docs" / "NESFIC_D50_BhumiCheck_Proposal.pdf"
    build_proposal_pdf(DEFAULT_MD, out)
    print(f"Generated {out} ({out.stat().st_size} bytes)")
