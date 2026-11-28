export type HealthStatus = 'Healthy' | 'Needs Review' | 'High Risk'

export type VerificationStatus =
  | 'Pending'
  | 'Assigned to Lat Mandal'
  | 'Confirmed Defect'
  | 'Needs Field Survey'
  | 'Dismissed (False Positive)'

export interface Pattadar {
  name: string
  father_or_spouse: string
  share_pct: number | null
}

export interface RuleFlag {
  rule_id: string
  category: string
  severity: 'high' | 'medium' | 'low'
  weight: number
  title: string
  detail: string
}

export interface GeoJSONGeometry {
  type: 'Polygon' | 'MultiPolygon' | string
  coordinates: unknown
}

export interface ParcelRecord {
  parcel_id: string
  district: string
  revenue_circle: string
  mouza: string
  village: string
  dag_no: string
  patta_no: string
  patta_type: string
  land_class: string
  bigha: number | null
  katha: number | null
  lessa: number | null
  text_area_sqm: number | null
  annual_revenue_inr: number | null
  pattadars: Pattadar[]
  legacy_note: string
  last_updated: string
  geometry: GeoJSONGeometry | null
}

export interface ParcelHealthResult {
  parcel: ParcelRecord
  map_area_sqm: number | null
  area_diff_pct: number | null
  health_status: HealthStatus
  risk_score: number
  flags: RuleFlag[]
  overlapping_parcel_ids: string[]
  overlap_geometries: GeoJSONGeometry[]
  verification_status: VerificationStatus
  assigned_to: string | null
  verification_notes: string | null
}

export interface AuditLogEntry {
  id: string
  timestamp: string
  parcel_id: string
  dag_no: string
  mouza: string
  action: string
  previous_status: string
  new_status: string
  reviewer: string
  notes: string
}

export interface CircleSummary {
  district: string
  revenue_circle: string
  total_parcels: number
  healthy_count: number
  needs_review_count: number
  high_risk_count: number
  verified_count: number
  avg_risk_score: number
  estimated_hours_saved: number
  category_breakdown: { category: string; count: number }[]
  mouza_breakdown: {
    mouza: string
    total: number
    healthy: number
    needs_review: number
    high_risk: number
  }[]
  advisory_notice: string
}
