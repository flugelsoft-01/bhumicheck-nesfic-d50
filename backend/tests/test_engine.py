from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fastapi.testclient import TestClient
from engine import compute_summary, evaluate_parcels, load_records_and_geojson
from main import app
from models import ParcelRecord, Pattadar
from seed_data import bkl_to_sqm, generate_synthetic_dataset, make_parcel_polygon


def test_bkl_conversion():
    # 1 Bigha = 1337.80 sq.m, 1 Katha = 267.56 sq.m
    assert abs(bkl_to_sqm(1, 0, 0) - 1337.80) < 0.01
    assert abs(bkl_to_sqm(0, 5, 0) - 1337.80) < 0.01


def test_rule_detection_and_advisory_only():
    poly_a = make_parcel_polygon(26.15, 91.78, 1337.80)
    poly_b = make_parcel_polygon(26.15005, 91.78005, 1337.80)  # overlaps poly_a
    poly_mismatch = make_parcel_polygon(26.16, 91.79, 2200.0)  # +64% area mismatch

    records = [
        ParcelRecord(
            parcel_id="T-1",
            mouza="Beltola",
            village="Hatigaon",
            dag_no="1",
            patta_no="10",
            patta_type="Myadi",
            land_class="Bari",
            bigha=1,
            katha=0,
            lessa=0,
            text_area_sqm=1337.80,
            annual_revenue_inr=250.0,
            pattadars=[Pattadar(name="Test Owner", share_pct=100.0)],
            geometry=poly_a,
        ),
        ParcelRecord(
            parcel_id="T-2",
            mouza="Beltola",
            village="Hatigaon",
            dag_no="2",
            patta_no="11",
            patta_type="Khiraj",
            land_class="Rupit",
            text_area_sqm=None,  # Missing area
            annual_revenue_inr=0.0,  # Zero revenue
            pattadars=[Pattadar(name="", share_pct=50.0)],  # Incomplete pattadar
            legacy_note="Pending mutation dispute",
            geometry=poly_b,
        ),
        ParcelRecord(
            parcel_id="T-3",
            mouza="Ulubari",
            village="Lachit Nagar",
            dag_no="3",
            patta_no="12",
            patta_type="Myadi",
            land_class="Homestead",
            bigha=1,
            katha=0,
            lessa=0,
            text_area_sqm=1337.80,
            annual_revenue_inr=300.0,
            pattadars=[Pattadar(name="Owner A", share_pct=100.0)],
            geometry=poly_mismatch,
        ),
    ]

    results = evaluate_parcels(records)
    by_id = {r.parcel.parcel_id: r for r in results}

    # T-2 should be High Risk with multiple flags including overlap with T-1
    t2_rules = {f.rule_id for f in by_id["T-2"].flags}
    assert "R01_MISSING_AREA" in t2_rules
    assert "R02_ZERO_REVENUE" in t2_rules
    assert "R03_INCOMPLETE_PATTADAR" in t2_rules
    assert "R06_LEGACY_NOTE" in t2_rules
    assert "R09_SPATIAL_OVERLAP" in t2_rules
    assert by_id["T-2"].health_status == "High Risk"

    # T-3 should catch map-text mismatch
    t3_rules = {f.rule_id for f in by_id["T-3"].flags}
    assert "R08_MAP_TEXT_MISMATCH" in t3_rules


def test_synthetic_dataset_and_api(tmp_path: Path):
    csv_p, geo_p = generate_synthetic_dataset(tmp_path, count=60, seed=7)
    records = load_records_and_geojson(csv_p, geo_p)
    assert len(records) == 60
    results = evaluate_parcels(records)
    summary = compute_summary(results)
    assert summary.total_parcels == 60
    assert summary.high_risk_count > 0
    assert summary.healthy_count > 0
    assert "ADVISORY ONLY" in summary.advisory_notice

    with TestClient(app) as client:
        resp = client.get("/api/summary")
        assert resp.status_code == 200
        data = resp.json()
        assert data["total_parcels"] >= 60

        plist = client.get("/api/parcels?health_status=High%20Risk").json()
        assert len(plist) > 0
        pid = plist[0]["parcel"]["parcel_id"]

        vresp = client.post(
            f"/api/parcels/{pid}/verify",
            json={"status": "Confirmed Defect", "notes": "Verified on Chitha", "reviewer": "CO Dispur"},
        )
        assert vresp.status_code == 200
        assert vresp.json()["verification_status"] == "Confirmed Defect"
