from __future__ import annotations

import json
import tempfile
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, File, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from engine import compute_summary, evaluate_parcels, load_records_and_geojson
from models import (
    AuditLogEntry,
    CircleSummary,
    ParcelHealthResult,
    VerificationRequest,
)
from seed_data import generate_synthetic_dataset

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
AUDIT_FILE = DATA_DIR / "audit_logs.json"
VERIF_FILE = DATA_DIR / "verifications.json"

app = FastAPI(
    title="BhumiCheck API (NESFIC-D-50)",
    description="Advisory Land Health Check & Early Risk Detection Engine for Assam Revenue Circles",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# In-memory state loaded from read-only source + local verification store
_RESULTS: list[ParcelHealthResult] = []
_RESULTS_BY_ID: dict[str, ParcelHealthResult] = {}
_AUDIT_LOGS: list[AuditLogEntry] = []


def _ensure_initial_data() -> None:
    global _RESULTS, _RESULTS_BY_ID, _AUDIT_LOGS
    csv_path = DATA_DIR / "dispur_land_records.csv"
    geojson_path = DATA_DIR / "dispur_cadastral_parcels.geojson"
    if not csv_path.exists() or not geojson_path.exists():
        generate_synthetic_dataset(DATA_DIR, count=240, seed=42)

    records = load_records_and_geojson(csv_path, geojson_path)
    _RESULTS = evaluate_parcels(records)
    _RESULTS_BY_ID = {r.parcel.parcel_id: r for r in _RESULTS}

    # Restore saved verification overlays (never alters source records)
    if VERIF_FILE.exists():
        saved = json.loads(VERIF_FILE.read_text(encoding="utf-8"))
        for pid, info in saved.items():
            if pid in _RESULTS_BY_ID:
                _RESULTS_BY_ID[pid].verification_status = info.get("status", "Pending")
                _RESULTS_BY_ID[pid].assigned_to = info.get("assigned_to")
                _RESULTS_BY_ID[pid].verification_notes = info.get("notes")

    if AUDIT_FILE.exists():
        raw_logs = json.loads(AUDIT_FILE.read_text(encoding="utf-8"))
        _AUDIT_LOGS = [AuditLogEntry(**item) for item in raw_logs]
    else:
        _AUDIT_LOGS = []


def _persist_verifications() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    verif_map = {
        r.parcel.parcel_id: {
            "status": r.verification_status,
            "assigned_to": r.assigned_to,
            "notes": r.verification_notes,
        }
        for r in _RESULTS
        if r.verification_status != "Pending"
    }
    VERIF_FILE.write_text(json.dumps(verif_map, indent=2), encoding="utf-8")
    AUDIT_FILE.write_text(
        json.dumps([a.model_dump() for a in _AUDIT_LOGS], indent=2),
        encoding="utf-8",
    )


@app.on_event("startup")
def startup_event() -> None:
    _ensure_initial_data()


@app.get("/api/health")
def health_check() -> dict[str, str]:
    return {"status": "ok", "mode": "advisory-only"}


@app.get("/api/summary", response_model=CircleSummary)
def get_summary() -> CircleSummary:
    if not _RESULTS:
        _ensure_initial_data()
    return compute_summary(_RESULTS)


@app.get("/api/parcels", response_model=list[ParcelHealthResult])
def list_parcels(
    mouza: Optional[str] = Query(default=None),
    health_status: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
) -> list[ParcelHealthResult]:
    if not _RESULTS:
        _ensure_initial_data()
    filtered = _RESULTS
    if mouza and mouza != "All":
        filtered = [r for r in filtered if r.parcel.mouza.lower() == mouza.lower()]
    if health_status and health_status != "All":
        filtered = [r for r in filtered if r.health_status == health_status]
    if category and category != "All":
        filtered = [r for r in filtered if any(f.category == category for f in r.flags)]
    if search:
        q = search.strip().lower()
        filtered = [
            r
            for r in filtered
            if q in r.parcel.parcel_id.lower()
            or q in r.parcel.dag_no.lower()
            or q in r.parcel.patta_no.lower()
            or q in r.parcel.village.lower()
            or any(q in p.name.lower() for p in r.parcel.pattadars)
        ]
    return filtered


@app.get("/api/parcels/{parcel_id}", response_model=ParcelHealthResult)
def get_parcel(parcel_id: str) -> ParcelHealthResult:
    if not _RESULTS_BY_ID:
        _ensure_initial_data()
    if parcel_id not in _RESULTS_BY_ID:
        raise HTTPException(status_code=404, detail="Parcel not found")
    return _RESULTS_BY_ID[parcel_id]


@app.post("/api/parcels/{parcel_id}/verify", response_model=ParcelHealthResult)
def verify_parcel(parcel_id: str, req: VerificationRequest) -> ParcelHealthResult:
    if not _RESULTS_BY_ID:
        _ensure_initial_data()
    if parcel_id not in _RESULTS_BY_ID:
        raise HTTPException(status_code=404, detail="Parcel not found")

    res = _RESULTS_BY_ID[parcel_id]
    prev_status = res.verification_status
    res.verification_status = req.status
    res.assigned_to = req.assigned_to
    res.verification_notes = req.notes

    entry = AuditLogEntry(
        id=str(uuid.uuid4())[:8],
        timestamp=datetime.now(timezone.utc).isoformat(),
        parcel_id=parcel_id,
        dag_no=res.parcel.dag_no,
        mouza=res.parcel.mouza,
        action=f"Verification updated to '{req.status}'",
        previous_status=prev_status,
        new_status=req.status,
        reviewer=req.reviewer,
        notes=req.notes,
    )
    _AUDIT_LOGS.insert(0, entry)
    _persist_verifications()
    return res


@app.get("/api/audit-logs", response_model=list[AuditLogEntry])
def get_audit_logs() -> list[AuditLogEntry]:
    if not _RESULTS:
        _ensure_initial_data()
    return _AUDIT_LOGS


@app.post("/api/scan", response_model=CircleSummary)
async def rescan_or_upload(
    csv_file: Optional[UploadFile] = File(default=None),
    geojson_file: Optional[UploadFile] = File(default=None),
) -> CircleSummary:
    global _RESULTS, _RESULTS_BY_ID
    if csv_file and geojson_file:
        with tempfile.TemporaryDirectory() as tmp:
            tmp_dir = Path(tmp)
            c_path = tmp_dir / "upload.csv"
            g_path = tmp_dir / "upload.geojson"
            c_path.write_bytes(await csv_file.read())
            g_path.write_bytes(await geojson_file.read())
            records = load_records_and_geojson(c_path, g_path)
            _RESULTS = evaluate_parcels(records)
            _RESULTS_BY_ID = {r.parcel.parcel_id: r for r in _RESULTS}
    else:
        _ensure_initial_data()
    return compute_summary(_RESULTS)
