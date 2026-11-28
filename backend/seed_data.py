"""
Generates a realistic synthetic Assam Revenue Circle dataset (CSV + GeoJSON)
for NESFIC-D-50 demonstration and testing. No real citizen PII is used.
1 Assam Bigha = 5 Katha = 100 Lessa = 1337.80 sq.m (approx 14,400 sq.ft).
"""
from __future__ import annotations

import csv
import json
import math
import random
from pathlib import Path
from typing import Any

SQM_PER_BIGHA = 1337.80
SQM_PER_KATHA = SQM_PER_BIGHA / 5.0
SQM_PER_LESSA = SQM_PER_BIGHA / 100.0

MOUZAS = [
    {"name": "Beltola", "villages": ["Hatigaon", "Kahilipara", "Basistha"], "lat": 26.132, "lon": 91.785},
    {"name": "Ulubari", "villages": ["Lachit Nagar", "Bhangagarh", "Christian Basti"], "lat": 26.168, "lon": 91.762},
    {"name": "Sonapur", "villages": ["Khetri", "Tepesia", "Digaru"], "lat": 26.118, "lon": 91.945},
    {"name": "Panbari", "villages": ["Chandrapur", "Thakurkuchi", "Narengi"], "lat": 26.205, "lon": 91.855},
]

SAMPLE_NAMES = [
    "Pranjal Das", "Dipankar Kalita", "Bhabesh Sarma", "Anamika Baruah",
    "Rituraj Deka", "Nabanita Gogoi", "Hemanta Bora", "Jitul Hazarika",
    "Mousumi Saikia", "Kishor Nath", "Tridip Bordoloi", "Pallabi Dutta",
    "Mrinal Choudhury", "Sangeeta Medhi", "Bikash Talukdar", "Rupam Phukan",
]

LEGACY_NOTES_UNRESOLVED = [
    "Pending mutation order from 2014; heir verification incomplete",
    "Legacy Chitha note: boundary dispute with adjacent Dag under review",
    "Old partition remark unresolved; area reconciliation pending since 2018",
    "Check Zamindari/legacy register entry; pattadar name mismatch in remarks",
]

PATTA_TYPES = ["Myadi", "Khiraj", "Nisf-Khiraj", "Eksonia", "Sarkari"]
LAND_CLASSES = ["Bari", "Rupit", "Faringati", "Homestead", "Commercial"]


def bkl_to_sqm(bigha: int, katha: int, lessa: float) -> float:
    return round(bigha * SQM_PER_BIGHA + katha * SQM_PER_KATHA + lessa * SQM_PER_LESSA, 2)


def make_parcel_polygon(center_lat: float, center_lon: float, area_sqm: float, skew: float = 1.0) -> dict[str, Any]:
    """Create a realistic rectangular/slightly-angled parcel polygon around (center_lat, center_lon)."""
    side_m = math.sqrt(max(area_sqm, 200.0))
    width_m = side_m * skew
    height_m = side_m / skew

    # Approximate meters to degrees at ~26.15 N
    dlat = (height_m / 2.0) / 110750.0
    dlon = (width_m / 2.0) / (111320.0 * math.cos(math.radians(center_lat)))

    coords = [
        [round(center_lon - dlon, 6), round(center_lat - dlat, 6)],
        [round(center_lon + dlon, 6), round(center_lat - dlat, 6)],
        [round(center_lon + dlon * 0.96, 6), round(center_lat + dlat, 6)],
        [round(center_lon - dlon * 1.02, 6), round(center_lat + dlat * 0.98, 6)],
        [round(center_lon - dlon, 6), round(center_lat - dlat, 6)],
    ]
    return {"type": "Polygon", "coordinates": [coords]}


def generate_synthetic_dataset(output_dir: Path, count: int = 240, seed: int = 42) -> tuple[Path, Path]:
    rng = random.Random(seed)
    output_dir.mkdir(parents=True, exist_ok=True)

    records: list[dict[str, Any]] = []
    features: list[dict[str, Any]] = []

    cols = 10
    for idx in range(count):
        mouza_info = MOUZAS[idx % len(MOUZAS)]
        mouza = mouza_info["name"]
        village = mouza_info["villages"][(idx // len(MOUZAS)) % len(mouza_info["villages"])]
        local_idx = idx // len(MOUZAS)
        row = local_idx // cols
        col = local_idx % cols

        # Base grid spacing ~65m
        base_lat = mouza_info["lat"] + row * 0.00058
        base_lon = mouza_info["lon"] + col * 0.00065

        dag_no = str(101 + idx)
        patta_no = str(40 + (idx // 2))
        parcel_id = f"DIS-{mouza[:3].upper()}-{dag_no}"

        patta_type = rng.choices(PATTA_TYPES, weights=[45, 25, 10, 10, 10])[0]
        land_class = "Govt/Road" if patta_type == "Sarkari" else rng.choice(LAND_CLASSES)

        bigha = rng.randint(0, 3)
        katha = rng.randint(0, 4)
        lessa = round(rng.uniform(2.0, 18.0), 1)
        if bigha == 0 and katha == 0:
            katha = 2
        text_area_sqm = bkl_to_sqm(bigha, katha, lessa)

        # Standard revenue ~ Rs 120-350 per bigha
        rate = 0.0 if patta_type == "Sarkari" else rng.uniform(120.0, 340.0)
        annual_rev = round((text_area_sqm / SQM_PER_BIGHA) * rate, 2)

        # Pattadars
        n_owners = rng.choice([1, 1, 2])
        if n_owners == 1:
            pattadars = [{"name": rng.choice(SAMPLE_NAMES), "father_or_spouse": rng.choice(SAMPLE_NAMES), "share_pct": 100.0}]
        else:
            s1 = rng.choice([50.0, 60.0, 40.0])
            pattadars = [
                {"name": rng.choice(SAMPLE_NAMES), "father_or_spouse": rng.choice(SAMPLE_NAMES), "share_pct": s1},
                {"name": rng.choice(SAMPLE_NAMES), "father_or_spouse": rng.choice(SAMPLE_NAMES), "share_pct": 100.0 - s1},
            ]

        legacy_note = ""
        map_area_target = text_area_sqm * rng.uniform(0.97, 1.03)
        include_geometry = True

        # Deliberate defect injection on ~34% of records
        defect_roll = idx % 25
        if defect_roll == 1:
            # Missing area
            bigha, katha, lessa, text_area_sqm = None, None, None, None
        elif defect_roll == 3 and patta_type != "Sarkari":
            # Zero revenue on taxable parcel
            annual_rev = 0.0
        elif defect_roll == 5:
            # Incomplete pattadar / share mismatch
            pattadars = [{"name": "", "father_or_spouse": "", "share_pct": 65.0}]
        elif defect_roll == 7:
            # Map vs Text area mismatch (+28%)
            map_area_target = (text_area_sqm or 1200.0) * 1.32
        elif defect_roll == 9:
            # Unresolved legacy note
            legacy_note = rng.choice(LEGACY_NOTES_UNRESOLVED)
        elif defect_roll == 11:
            # Spatial overlap: shift slightly onto previous parcel in same mouza
            base_lat -= 0.00022
            base_lon -= 0.00025
        elif defect_roll == 13:
            # Classification inconsistency: Sarkari patta marked as Commercial
            patta_type = "Sarkari"
            land_class = "Commercial"
            annual_rev = 0.0
        elif defect_roll == 15:
            # Compound High Risk: Map mismatch + zero revenue + legacy note
            if patta_type == "Sarkari":
                patta_type = "Myadi"
                land_class = "Bari"
            annual_rev = 0.0
            map_area_target = (text_area_sqm or 1500.0) * 0.68
            legacy_note = rng.choice(LEGACY_NOTES_UNRESOLVED)
        elif defect_roll == 17:
            # Unmapped Dag (missing polygon)
            include_geometry = False
        elif defect_roll == 19:
            # Share sum != 100%
            pattadars = [
                {"name": rng.choice(SAMPLE_NAMES), "father_or_spouse": rng.choice(SAMPLE_NAMES), "share_pct": 50.0},
                {"name": rng.choice(SAMPLE_NAMES), "father_or_spouse": rng.choice(SAMPLE_NAMES), "share_pct": 25.0},
            ]

        records.append({
            "parcel_id": parcel_id,
            "district": "Kamrup Metro",
            "revenue_circle": "Dispur",
            "mouza": mouza,
            "village": village,
            "dag_no": dag_no,
            "patta_no": patta_no,
            "patta_type": patta_type,
            "land_class": land_class,
            "bigha": "" if bigha is None else bigha,
            "katha": "" if katha is None else katha,
            "lessa": "" if lessa is None else lessa,
            "text_area_sqm": "" if text_area_sqm is None else text_area_sqm,
            "annual_revenue_inr": "" if annual_rev is None else annual_rev,
            "pattadars_json": json.dumps(pattadars),
            "legacy_note": legacy_note,
            "last_updated": f"202{rng.randint(1, 5)}-{rng.randint(1, 12):02d}-{rng.randint(1, 28):02d}",
        })

        if include_geometry:
            poly = make_parcel_polygon(base_lat, base_lon, map_area_target, skew=rng.uniform(0.88, 1.15))
            features.append({
                "type": "Feature",
                "properties": {
                    "parcel_id": parcel_id,
                    "dag_no": dag_no,
                    "mouza": mouza,
                    "village": village,
                },
                "geometry": poly,
            })

    csv_path = output_dir / "dispur_land_records.csv"
    fieldnames = list(records[0].keys())
    with csv_path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(records)

    geojson_path = output_dir / "dispur_cadastral_parcels.geojson"
    with geojson_path.open("w", encoding="utf-8") as f:
        json.dump({"type": "FeatureCollection", "features": features}, f, indent=2)

    return csv_path, geojson_path


if __name__ == "__main__":
    data_dir = Path(__file__).resolve().parent / "data"
    csv_p, geo_p = generate_synthetic_dataset(data_dir)
    print(f"Generated {csv_p} and {geo_p}")
