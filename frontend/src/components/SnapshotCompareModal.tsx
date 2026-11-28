import { ArrowRight, TrendingDown, X } from 'lucide-react'
import type { CircleSummary } from '../types'

interface SnapshotCompareModalProps {
  summary: CircleSummary
  onClose: () => void
}

export function SnapshotCompareModal({ summary, onClose }: SnapshotCompareModalProps) {
  // Simulated 30-day post-cleanup baseline vs current snapshot comparison
  const afterHighRisk = Math.max(8, Math.round(summary.high_risk_count * 0.38))
  const afterNeedsReview = Math.max(4, Math.round(summary.needs_review_count * 0.5))
  const afterHealthy = summary.total_parcels - afterHighRisk - afterNeedsReview

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-6 py-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Batch Comparison · Before vs. After Cleanup Simulation
            </h2>
            <p className="text-xs text-slate-500">
              {summary.district} / {summary.revenue_circle} Circle · Tracking Mouza-wise defect resolution
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 overflow-y-auto p-6 text-xs">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
              <div className="text-slate-500">Healthy Records</div>
              <div className="mt-1 flex items-center gap-2 text-lg font-bold text-emerald-700">
                <span>{summary.healthy_count}</span>
                <ArrowRight className="h-4 w-4 text-slate-400" />
                <span>{afterHealthy}</span>
              </div>
              <div className="mt-1 text-[11px] text-emerald-600">
                +{Math.round(((afterHealthy - summary.healthy_count) / Math.max(summary.total_parcels, 1)) * 100)}%
                circle health gain
              </div>
            </div>

            <div className="rounded-lg border border-rose-200 bg-rose-50/50 p-4">
              <div className="text-rose-700">High Risk Records</div>
              <div className="mt-1 flex items-center gap-2 text-lg font-bold text-rose-700">
                <span>{summary.high_risk_count}</span>
                <ArrowRight className="h-4 w-4 text-slate-400" />
                <span>{afterHighRisk}</span>
              </div>
              <div className="mt-1 flex items-center gap-1 text-[11px] text-emerald-700">
                <TrendingDown className="h-3.5 w-3.5" />
                {Math.round(((summary.high_risk_count - afterHighRisk) / Math.max(summary.high_risk_count, 1)) * 100)}%
                reduction after field drive
              </div>
            </div>

            <div className="rounded-lg border border-blue-200 bg-blue-50/50 p-4">
              <div className="text-blue-800">Needs Review</div>
              <div className="mt-1 flex items-center gap-2 text-lg font-bold text-blue-800">
                <span>{summary.needs_review_count}</span>
                <ArrowRight className="h-4 w-4 text-slate-400" />
                <span>{afterNeedsReview}</span>
              </div>
              <div className="mt-1 text-[11px] text-blue-700">Desk verification backlog halved</div>
            </div>
          </div>

          <div>
            <h3 className="mb-2 font-bold text-slate-900">Mouza-Wise Cleanup Progress (Projected 30-Day Drive)</h3>
            <div className="overflow-hidden rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Mouza</th>
                    <th className="px-4 py-2.5 font-semibold">Total Parcels</th>
                    <th className="px-4 py-2.5 font-semibold">Baseline High Risk</th>
                    <th className="px-4 py-2.5 font-semibold">Post-Cleanup High Risk</th>
                    <th className="px-4 py-2.5 font-semibold">Risk Reduction</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {summary.mouza_breakdown.map((m) => {
                    const projected = Math.max(2, Math.round(m.high_risk * 0.38))
                    const red = Math.round(((m.high_risk - projected) / Math.max(m.high_risk, 1)) * 100)
                    return (
                      <tr key={m.mouza}>
                        <td className="px-4 py-2.5 font-semibold text-slate-900">{m.mouza}</td>
                        <td className="px-4 py-2.5">{m.total}</td>
                        <td className="px-4 py-2.5 text-rose-700">{m.high_risk}</td>
                        <td className="px-4 py-2.5 font-semibold text-emerald-700">{projected}</td>
                        <td className="px-4 py-2.5">
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-800">
                            -{red}%
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
