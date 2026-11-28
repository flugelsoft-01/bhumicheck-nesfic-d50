# BhumiCheck · Land Health Check (NESFIC-D-50)

**Advisory-Only Land Record Health & Early Risk Detection Platform** built for the **NESFIC 2026 — Problem Statement D-50** (*Revenue & Disaster Management Department, Government of Assam*).

> **Advisory Safeguard:** BhumiCheck operates strictly in read-only mode on land record snapshots. Risk scores and flags only identify records requiring human verification; they never automatically alter land records or determine legal title.

## Structure
- `backend/` — FastAPI + Shapely deterministic rule & geospatial engine, synthetic Assam Revenue Circle data generator (`seed_data.py`), and `pytest` suite.
- `frontend/` — React + TypeScript + Tailwind CSS + Leaflet Revenue Circle Command Dashboard and Split-Pane Cadastral Map Inspector.
- `docs/generate_pow_pdf.py` — Generates `docs/BhumiCheck_Proof_of_Work.pdf` for NESFIC 2026 submission.

## Quick Start

### 1. Backend
```bash
backend/.venv/bin/uvicorn main:app --app-dir backend --host 127.0.0.1 --port 8000
```

### 2. Frontend
```bash
npm run dev --prefix frontend
```
Open `http://localhost:5173`.

### 3. Tests & Proof of Work PDF
```bash
backend/.venv/bin/pytest backend/tests/test_engine.py -v
backend/.venv/bin/python docs/generate_pow_pdf.py
```
