from __future__ import annotations

from typing import Any, Literal, Optional
from pydantic import BaseModel, Field


HealthStatus = Literal["Healthy", "Needs Review", "High Risk"]
VerificationStatus = Literal[
    "Pending",
    "Assigned to Lat Mandal",
    "Confirmed Defect",
    "Needs Field Survey",
    "Dismissed (False Positive)",
]


class Pattadar(BaseModel):
    name: str
    father_or_spouse: str = ""
    share_pct: Optional[float] = None


class RuleFlag(BaseModel):
    rule_id: str
    category: str
    severity: Literal["high", "medium", "low"]
    weight: int
    title: str
    detail: str


class ParcelRecord(BaseModel):
    parcel_id: str
    district: str = "Kamrup Metro"
    revenue_circle: str = "Dispur"
    mouza: str
    village: str
    dag_no: str
    patta_no: str
    patta_type: str  # Myadi, Khiraj, Nisf-Khiraj, Sarkari, Eksonia
    land_class: str  # Bari, Rupit, Faringati, Commercial, Homestead, Govt/Road
    bigha: Optional[int] = None
    katha: Optional[int] = None
    lessa: Optional[float] = None
    text_area_sqm: Optional[float] = None
    annual_revenue_inr: Optional[float] = None
    pattadars: list[Pattadar] = Field(default_factory=list)
    legacy_note: str = ""
    last_updated: str = ""
    geometry: Optional[dict[str, Any]] = None  # GeoJSON Polygon


class ParcelHealthResult(BaseModel):
    parcel: ParcelRecord
    map_area_sqm: Optional[float] = None
    area_diff_pct: Optional[float] = None
    health_status: HealthStatus
    risk_score: int
    flags: list[RuleFlag]
    overlapping_parcel_ids: list[str] = Field(default_factory=list)
    overlap_geometries: list[dict[str, Any]] = Field(default_factory=list)
    verification_status: VerificationStatus = "Pending"
    assigned_to: Optional[str] = None
    verification_notes: Optional[str] = None


class VerificationRequest(BaseModel):
    status: VerificationStatus
    assigned_to: Optional[str] = None
    notes: str = ""
    reviewer: str = "Circle Officer (Dispur)"


class AuditLogEntry(BaseModel):
    id: str
    timestamp: str
    parcel_id: str
    dag_no: str
    mouza: str
    action: str
    previous_status: str
    new_status: str
    reviewer: str
    notes: str


class CategoryCount(BaseModel):
    category: str
    count: int


class MouzaSummary(BaseModel):
    mouza: str
    total: int
    healthy: int
    needs_review: int
    high_risk: int


class CircleSummary(BaseModel):
    district: str
    revenue_circle: str
    total_parcels: int
    healthy_count: int
    needs_review_count: int
    high_risk_count: int
    verified_count: int
    avg_risk_score: float
    estimated_hours_saved: int
    category_breakdown: list[CategoryCount]
    mouza_breakdown: list[MouzaSummary]
    advisory_notice: str = (
        "ADVISORY ONLY: Risk scores and flags identify records requiring human verification. "
        "They do not automatically alter any land record or determine legal title."
    )
