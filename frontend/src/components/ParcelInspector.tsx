import { useState } from 'react'
import { AlertTriangle, CheckCircle2, MapPin, ShieldAlert, X } from 'lucide-react'
import type { ParcelHealthResult, VerificationStatus } from '../types'
import { CadastralMap } from './CadastralMap'

interface ParcelInspectorProps {
  parcelResult: ParcelHealthResult
  nearbyParcels: ParcelHealthResult[]
  readOnly?: boolean
  onSelectParcel: (p: ParcelHealthResult) => void
  onClose: () => void
  onVerify: (
    parcelId: string,
    status: VerificationStatus,
    assignedTo: string,
    notes: string
  ) => Promise<void>
}

const VERIF_OPTIONS: VerificationStatus[] = [
  'Assigned to Lat Mandal',
  'Needs Field Survey',
  'Confirmed Defect',
  'Dismissed (False Positive)',
]

export function ParcelInspector({
  parcelResult,
  nearbyParcels,
  readOnly = false,
  onSelectParcel,
  onClose,
  onVerify,
}: ParcelInspectorProps) {
  const { parcel } = parcelResult
  const [status, setStatus] = useState<VerificationStatus>(
    parcelResult.verification_status === 'Pending'
      ? 'Assigned to Lat Mandal'
      : parcelResult.verification_status
  )
  const [assignedTo, setAssignedTo] = useState(parcelResult.assigned_to ?? 'Lat Mandal (Lot 4)')
  const [notes, setNotes] = useState(parcelResult.verification_notes ?? '')
  const [saving, setSaving] = useState(false)
  const [simulatedFixed, setSimulatedFixed] = useState<string[]>([])

  const remainingFlags = parcelResult.flags.filter((f) => !simulatedFixed.includes(f.rule_id))
  const simulatedScore = Math.min(100, remainingFlags.reduce((acc, f) => acc + f.weight, 0))
  const simulatedStatus =
    simulatedScore >= 50 || remainingFlags.some((f) => f.severity === 'high')
      ? 'High Risk'
      : simulatedScore > 0
        ? 'Needs Review'
        : 'Healthy'

  const toggleSimulate = (ruleId: string) => {
    setSimulatedFixed((prev) =>
      prev.includes(ruleId) ? prev.filter((id) => id !== ruleId) : [...prev, ruleId]
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      await onVerify(parcel.parcel_id, status, assignedTo, notes)
    } finally {
      setSaving(false)
    }
  }

  const badgeClass =
    parcelResult.health_status === 'High Risk'
      ? 'bg-rose-100 text-rose-800 border-rose-200'
      : parcelResult.health_status === 'Needs Review'
        ? 'bg-amber-100 text-amber-800 border-amber-200'
        : 'bg-emerald-100 text-emerald-800 border-emerald-200'

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="inspector-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-6 py-4">
          <div>
            <div className="flex items-center gap-3">
              <h2 id="inspector-title" className="text-lg font-bold text-slate-900">
                {parcel.parcel_id} · Dag {parcel.dag_no} / Patta {parcel.patta_no}
              </h2>
              <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badgeClass}`}>
                {parcelResult.health_status} · Score {parcelResult.risk_score}/100
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              {parcel.district} District · {parcel.revenue_circle} Circle · Mouza {parcel.mouza} · Village{' '}
              {parcel.village}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-800"
            aria-label="Close inspector"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Advisory Notice */}
        <div className="flex items-center gap-2 border-b border-amber-200 bg-amber-50 px-6 py-2 text-xs text-amber-900">
          <ShieldAlert className="h-4 w-4 shrink-0 text-amber-700" />
          <span>
            <strong>Advisory Flag Only:</strong> This health check identifies potential discrepancies for human
            verification. It does not modify source land records or determine legal title.
          </span>
        </div>

        {/* Split-Pane Body */}
        <div className="grid flex-1 grid-cols-1 gap-6 overflow-y-auto p-6 lg:grid-cols-2">
          {/* Left Pane: Textual Attributes & Rule Explanations */}
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-4 text-xs sm:grid-cols-3">
              <div>
                <span className="text-slate-500">Patta Type</span>
                <p className="font-semibold text-slate-900">{parcel.patta_type}</p>
              </div>
              <div>
                <span className="text-slate-500">Land Class</span>
                <p className="font-semibold text-slate-900">{parcel.land_class}</p>
              </div>
              <div>
                <span className="text-slate-500">Annual Revenue</span>
                <p className="font-semibold text-slate-900">
                  {parcel.annual_revenue_inr !== null ? `₹${parcel.annual_revenue_inr.toFixed(2)}` : 'Missing'}
                </p>
              </div>
              <div>
                <span className="text-slate-500">Text Area (B-K-L)</span>
                <p className="font-semibold text-slate-900">
                  {parcel.bigha !== null ? `${parcel.bigha}B-${parcel.katha}K-${parcel.lessa}L` : 'Missing'}
                </p>
              </div>
              <div>
                <span className="text-slate-500">Text Area (sq.m)</span>
                <p className="font-semibold text-slate-900">
                  {parcel.text_area_sqm !== null ? `${parcel.text_area_sqm} m²` : 'Missing'}
                </p>
              </div>
              <div>
                <span className="text-slate-500">Map Area (sq.m)</span>
                <p className="font-semibold text-slate-900">
                  {parcelResult.map_area_sqm !== null ? `${parcelResult.map_area_sqm} m²` : 'Unmapped'}
                  {parcelResult.area_diff_pct !== null && (
                    <span
                      className={`ml-1 ${
                        parcelResult.area_diff_pct > 10 ? 'text-rose-600' : 'text-emerald-600'
                      }`}
                    >
                      ({parcelResult.area_diff_pct}% diff)
                    </span>
                  )}
                </p>
              </div>
            </div>

            {/* Pattadar Table */}
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Pattadar Details
              </h3>
              <div className="overflow-hidden rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-3 py-2 font-medium">Name</th>
                      <th className="px-3 py-2 font-medium">Father / Spouse</th>
                      <th className="px-3 py-2 text-right font-medium">Share %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {parcel.pattadars.map((p, idx) => (
                      <tr key={idx}>
                        <td className="px-3 py-2 font-medium text-slate-900">
                          {p.name || <span className="italic text-rose-600">Missing Name</span>}
                        </td>
                        <td className="px-3 py-2 text-slate-600">{p.father_or_spouse || '—'}</td>
                        <td className="px-3 py-2 text-right font-mono">
                          {p.share_pct !== null ? `${p.share_pct}%` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Legacy Note */}
            {parcel.legacy_note && (
              <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900">
                <span className="font-semibold">Legacy Register Remark:</span> {parcel.legacy_note}
              </div>
            )}

            {/* Triggered Rules + What-If Fix Simulator */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Triggered Health Rules ({parcelResult.flags.length})
                </h3>
                {parcelResult.flags.length > 0 && (
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                    What-If Preview: <strong>{simulatedStatus}</strong> ({simulatedScore}/100)
                  </span>
                )}
              </div>
              {parcelResult.flags.length === 0 ? (
                <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  All deterministic tabular and geospatial consistency checks passed.
                </div>
              ) : (
                <div className="space-y-2">
                  {parcelResult.flags.map((flag) => {
                    const isSimFixed = simulatedFixed.includes(flag.rule_id)
                    return (
                      <div
                        key={flag.rule_id}
                        className={`rounded-lg border p-3 text-xs transition ${
                          isSimFixed
                            ? 'border-emerald-200 bg-emerald-50/50 text-emerald-900 opacity-75'
                            : flag.severity === 'high'
                              ? 'border-rose-200 bg-rose-50/70 text-rose-900'
                              : 'border-amber-200 bg-amber-50/70 text-amber-900'
                        }`}
                      >
                        <div className="flex items-center justify-between font-semibold">
                          <span className="flex items-center gap-1.5">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            <span className={isSimFixed ? 'line-through' : ''}>{flag.title}</span>
                          </span>
                          <div className="flex items-center gap-2">
                            <label className="flex cursor-pointer items-center gap-1 text-[11px] font-normal">
                              <input
                                type="checkbox"
                                checked={isSimFixed}
                                onChange={() => toggleSimulate(flag.rule_id)}
                                className="accent-emerald-600"
                              />
                              Simulate Fix
                            </label>
                            <span className="rounded bg-white/80 px-1.5 py-0.5 font-mono text-[11px]">
                              +{flag.weight} risk
                            </span>
                          </div>
                        </div>
                        <p className="mt-1 text-slate-700">{flag.detail}</p>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right Pane: Cadastral Map + Verification Action */}
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <MapPin className="h-3.5 w-3.5" /> Cadastral Parcel & Overlap View
              </h3>
              <div className="flex items-center gap-3 text-[11px] text-slate-600">
                <span className="flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm bg-blue-500" /> Selected
                </span>
                <span className="flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm bg-red-600" /> Overlap Zone
                </span>
                <span className="flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Healthy
                </span>
              </div>
            </div>

            <div className="h-[320px] w-full">
              <CadastralMap
                selected={parcelResult}
                nearbyParcels={nearbyParcels}
                onSelectParcel={onSelectParcel}
              />
            </div>

            {/* Officer Verification Form (locked in Read-Only Stakeholder mode) */}
            {readOnly ? (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
                <strong className="text-slate-800">Read-Only Stakeholder View:</strong> External users
                (Banks / Sub-Registrars) can inspect advisory health flags and cadastral maps, but only
                authorised Revenue Circle officials can log verification actions.
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="rounded-lg border border-slate-200 bg-slate-50 p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                Official Verification & Triage Action
              </h3>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-600">Action / Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as VerificationStatus)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                  >
                    {VERIF_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600">Assign To</label>
                  <input
                    type="text"
                    value={assignedTo}
                    onChange={(e) => setAssignedTo(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                    placeholder="e.g., Lat Mandal (Lot 4)"
                  />
                </div>
              </div>
              <div className="mt-3">
                <label className="block text-xs font-medium text-slate-600">Verification / Field Notes</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Record desk or field verification observations..."
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div className="mt-3 flex items-center justify-between">
                <span className="text-[11px] text-slate-500">
                  Current: <strong>{parcelResult.verification_status}</strong>
                </span>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-md bg-blue-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                >
                  {saving ? 'Logging...' : 'Save Verification & Audit Log'}
                </button>
              </div>
            </form>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
