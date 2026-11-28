"""
BhumiCheck Deterministic Rule & Geospatial Health-Check Engine.
Strictly advisory: identifies records requiring human verification without modifying source data.
"""
from __future__ import annotations

import csv
import json
import math
import re
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

from shapely.geometry import mapping, shape
from shapely.strtree import STRtree

from models import (
    CategoryCount,
    CircleSummary,
    HealthStatus,
    MouzaSummary,
    ParcelHealthResult,
    ParcelRecord,
    Pattadar,
    RuleFlag,
)

LEGACY_KEYWORDS = re.compile(
    r"(?:\b(?:pending|dispute|unresolved|mismatch|review|reconciliation|objection|stay|encroach|dakhal|bibad|namjari)\b|দখল|বিবাদ|নামজাৰি|বকেয়া|জৰীপ)",
    re.IGNORECASE,
)


def approx_polygon_area_sqm(geom_dict: dict[str, Any]) -> float:
    """Compute approximate planar area in sq.m from WGS84 lon/lat polygon using local equirectangular projection."""
    poly = shape(geom_dict)
    if poly.is_empty:
        return 0.0
    centroid = poly.centroid
    lat_rad = math.radians(centroid.y)
    m_per_deg_lat = 110750.0
    m_per_deg_lon = 111320.0 * math.cos(lat_rad)

    def project_ring(coords: list[tuple[float, float]]) -> list[tuple[float, float]]:
        return [((x - centroid.x) * m_per_deg_lon, (y - centroid.y) * m_per_deg_lat) for x, y in coords]

    ext = project_ring(list(poly.exterior.coords))
    # Shoelace formula
    area = 0.0
    for i in range(len(ext) - 1):
        area += ext[i][0] * ext[i + 1][1] - ext[i + 1][0] * ext[i][1]
    return round(abs(area) / 2.0, 2)


def load_records_and_geojson(csv_path: Path, geojson_path: Path) -> list[ParcelRecord]:
    geoms_by_id: dict[str, dict[str, Any]] = {}
    if geojson_path.exists():
        with geojson_path.open("r", encoding="utf-8") as f:
            fc = json.load(f)
        for feat in fc.get("features", []):
            props = feat.get("properties", {})
            pid = props.get("parcel_id")
            if pid and feat.get("geometry"):
                geoms_by_id[pid] = feat["geometry"]

    records: list[ParcelRecord] = []
    with csv_path.open("r", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            pattadars_raw = json.loads(row["pattadars_json"]) if row.get("pattadars_json") else []
            pattadars = [Pattadar(**p) for p in pattadars_raw]
            pid = row["parcel_id"]
            records.append(
                ParcelRecord(
                    parcel_id=pid,
                    district=row.get("district", "Kamrup Metro"),
                    revenue_circle=row.get("revenue_circle", "Dispur"),
                    mouza=row["mouza"],
                    village=row["village"],
                    dag_no=row["dag_no"],
                    patta_no=row["patta_no"],
                    patta_type=row["patta_type"],
                    land_class=row["land_class"],
                    bigha=int(row["bigha"]) if row.get("bigha", "") != "" else None,
                    katha=int(row["katha"]) if row.get("katha", "") != "" else None,
                    lessa=float(row["lessa"]) if row.get("lessa", "") != "" else None,
                    text_area_sqm=float(row["text_area_sqm"]) if row.get("text_area_sqm", "") != "" else None,
                    annual_revenue_inr=(
                        float(row["annual_revenue_inr"]) if row.get("annual_revenue_inr", "") != "" else None
                    ),
                    pattadars=pattadars,
                    legacy_note=row.get("legacy_note", ""),
                    last_updated=row.get("last_updated", ""),
                    geometry=geoms_by_id.get(pid),
                )
            )
    return records


def evaluate_parcels(records: list[ParcelRecord]) -> list[ParcelHealthResult]:
    """Run all deterministic tabular + geospatial consistency rules across the batch."""
    # Build spatial index for overlap checks
    valid_shapes: list[Any] = []
    shape_parcel_ids: list[str] = []
    geom_map: dict[str, Any] = {}

    for rec in records:
        if rec.geometry:
            shp = shape(rec.geometry)
            if not shp.is_valid:
                shp = shp.buffer(0)
            valid_shapes.append(shp)
            shape_parcel_ids.append(rec.parcel_id)
            geom_map[rec.parcel_id] = shp

    tree = STRtree(valid_shapes) if valid_shapes else None

    results: list[ParcelHealthResult] = []

    for rec in records:
        flags: list[RuleFlag] = []
        map_area_sqm: float | None = None
        area_diff_pct: float | None = None
        overlapping_ids: list[str] = []
        overlap_geoms: list[dict[str, Any]] = []

        # Rule 1: Missing or Zero Area
        if rec.text_area_sqm is None or rec.text_area_sqm <= 0:
            flags.append(
                RuleFlag(
                    rule_id="R01_MISSING_AREA",
                    category="Missing Area",
                    severity="high",
                    weight=35,
                    title="Missing or Zero Parcel Area",
                    detail="Textual land record lacks valid Bigha/Katha/Lessa or sq.m area.",
                )
            )

        # Rule 2: Zero Revenue on Non-Exempt Parcel
        if rec.patta_type != "Sarkari":
            if rec.annual_revenue_inr is None or rec.annual_revenue_inr <= 0:
                flags.append(
                    RuleFlag(
                        rule_id="R02_ZERO_REVENUE",
                        category="Zero Revenue",
                        severity="medium",
                        weight=25,
                        title="Zero Land Revenue on Taxable Patta",
                        detail=f"Patta type '{rec.patta_type}' has zero/missing annual revenue demand.",
                    )
                )

        # Rule 3: Incomplete Pattadar Information or Share Mismatch
        if not rec.pattadars or any(not p.name.strip() for p in rec.pattadars):
            flags.append(
                RuleFlag(
                    rule_id="R03_INCOMPLETE_PATTADAR",
                    category="Pattadar Incomplete",
                    severity="high",
                    weight=30,
                    title="Incomplete Pattadar Details",
                    detail="One or more landholder names or ownership attributes are missing.",
                )
            )
        else:
            shares = [p.share_pct for p in rec.pattadars if p.share_pct is not None]
            if len(shares) != len(rec.pattadars) or abs(sum(shares) - 100.0) > 0.5:
                total_s = round(sum(shares), 1)
                flags.append(
                    RuleFlag(
                        rule_id="R04_SHARE_MISMATCH",
                        category="Pattadar Incomplete",
                        severity="medium",
                        weight=25,
                        title="Pattadar Ownership Share ≠ 100%",
                        detail=f"Recorded pattadar shares sum to {total_s}% instead of 100%.",
                    )
                )

        # Rule 4: Classification Inconsistency
        if rec.patta_type == "Sarkari" and rec.land_class in {"Commercial", "Homestead"}:
            flags.append(
                RuleFlag(
                    rule_id="R05_CLASS_CONFLICT",
                    category="Classification Conflict",
                    severity="high",
                    weight=30,
                    title="Patta Type vs Land Class Conflict",
                    detail=f"Government ('Sarkari') patta is classified as '{rec.land_class}'.",
                )
            )

        # Rule 5: Unresolved Legacy Notes
        if rec.legacy_note and LEGACY_KEYWORDS.search(rec.legacy_note):
            flags.append(
                RuleFlag(
                    rule_id="R06_LEGACY_NOTE",
                    category="Unresolved Legacy Note",
                    severity="medium",
                    weight=20,
                    title="Unresolved Legacy Remark",
                    detail=f"Legacy note requires review: \"{rec.legacy_note}\"",
                )
            )

        # Rule 6: Unmapped Dag (Missing Cadastral Geometry)
        if not rec.geometry:
            flags.append(
                RuleFlag(
                    rule_id="R07_UNMAPPED_DAG",
                    category="Unmapped Dag",
                    severity="high",
                    weight=35,
                    title="Missing Cadastral Map Polygon",
                    detail=f"Dag {rec.dag_no} ({rec.village}) exists in textual register but has no map geometry.",
                )
            )
        else:
            map_area_sqm = approx_polygon_area_sqm(rec.geometry)
            # Rule 7: Map vs Text Area Mismatch (> 10%)
            if rec.text_area_sqm and rec.text_area_sqm > 0:
                diff_pct = abs(map_area_sqm - rec.text_area_sqm) / rec.text_area_sqm * 100.0
                area_diff_pct = round(diff_pct, 1)
                if diff_pct > 10.0:
                    flags.append(
                        RuleFlag(
                            rule_id="R08_MAP_TEXT_MISMATCH",
                            category="Map-Text Mismatch",
                            severity="high" if diff_pct > 20.0 else "medium",
                            weight=35 if diff_pct > 20.0 else 25,
                            title="Cadastral Map vs Text Area Mismatch",
                            detail=f"Text area {rec.text_area_sqm} sq.m vs Map area {map_area_sqm} sq.m ({area_diff_pct}% divergence).",
                        )
                    )

            # Rule 8: Spatial Overlap with Neighbouring Parcels
            if tree is not None and rec.parcel_id in geom_map:
                my_shp = geom_map[rec.parcel_id]
                candidate_indices = tree.query(my_shp)
                for idx in candidate_indices:
                    other_id = shape_parcel_ids[idx]
                    if other_id == rec.parcel_id:
                        continue
                    other_shp = valid_shapes[idx]
                    if my_shp.intersects(other_shp):
                        inter = my_shp.intersection(other_shp)
                        # Ignore tiny boundary touches (< ~1% of parcel)
                        if inter.area > 0 and (inter.area / max(my_shp.area, 1e-12)) > 0.01:
                            overlapping_ids.append(other_id)
                            overlap_geoms.append(mapping(inter))

                if overlapping_ids:
                    flags.append(
                        RuleFlag(
                            rule_id="R09_SPATIAL_OVERLAP",
                            category="Spatial Overlap",
                            severity="high",
                            weight=40,
                            title="Cadastral Boundary Overlap Detected",
                            detail=f"Polygon overlaps with parcel(s): {', '.join(overlapping_ids)}.",
                        )
                    )

        risk_score = min(100, sum(f.weight for f in flags))
        if risk_score >= 50 or any(f.severity == "high" for f in flags):
            health_status: HealthStatus = "High Risk"
        elif risk_score > 0:
            health_status = "Needs Review"
        else:
            health_status = "Healthy"

        results.append(
            ParcelHealthResult(
                parcel=rec,
                map_area_sqm=map_area_sqm,
                area_diff_pct=area_diff_pct,
                health_status=health_status,
                risk_score=risk_score,
                flags=flags,
                overlapping_parcel_ids=overlapping_ids,
                overlap_geometries=overlap_geoms,
            )
        )

    # Sort highest risk first
    results.sort(key=lambda r: (-r.risk_score, r.parcel.parcel_id))
    return results


def compute_summary(results: list[ParcelHealthResult]) -> CircleSummary:
    total = len(results)
    healthy = sum(1 for r in results if r.health_status == "Healthy")
    needs_review = sum(1 for r in results if r.health_status == "Needs Review")
    high_risk = sum(1 for r in results if r.health_status == "High Risk")
    verified = sum(1 for r in results if r.verification_status != "Pending")
    avg_risk = round(sum(r.risk_score for r in results) / total, 1) if total else 0.0

    cat_counter: Counter[str] = Counter()
    mouza_stats: dict[str, dict[str, int]] = defaultdict(
        lambda: {"total": 0, "healthy": 0, "needs_review": 0, "high_risk": 0}
    )

    for r in results:
        m = r.parcel.mouza
        mouza_stats[m]["total"] += 1
        if r.health_status == "Healthy":
            mouza_stats[m]["healthy"] += 1
        elif r.health_status == "Needs Review":
            mouza_stats[m]["needs_review"] += 1
        else:
            mouza_stats[m]["high_risk"] += 1

        for fl in r.flags:
            cat_counter[fl.category] += 1

    flagged_total = needs_review + high_risk
    # Conservative estimate: ~0.45 hrs saved per flagged record triaged proactively
    est_hours = int(round(flagged_total * 0.45))

    return CircleSummary(
        district=results[0].parcel.district if results else "Kamrup Metro",
        revenue_circle=results[0].parcel.revenue_circle if results else "Dispur",
        total_parcels=total,
        healthy_count=healthy,
        needs_review_count=needs_review,
        high_risk_count=high_risk,
        verified_count=verified,
        avg_risk_score=avg_risk,
        estimated_hours_saved=est_hours,
        category_breakdown=[
            CategoryCount(category=k, count=v) for k, v in cat_counter.most_common()
        ],
        mouza_breakdown=[
            MouzaSummary(mouza=m, **counts) for m, counts in sorted(mouza_stats.items())
        ],
    )
