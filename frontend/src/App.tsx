import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileSearch,
  History,
  RefreshCw,
  Search,
  ShieldAlert,
  Upload,
  X,
} from 'lucide-react'
import { ParcelInspector } from './components/ParcelInspector'
import type {
  AuditLogEntry,
  CircleSummary,
  ParcelHealthResult,
  VerificationStatus,
} from './types'

export default function App() {
  const [summary, setSummary] = useState<CircleSummary | null>(null)
  const [parcels, setParcels] = useState<ParcelHealthResult[]>([])
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<'queue' | 'audit'>('queue')

  // Filters
  const [mouzaFilter, setMouzaFilter] = useState('All')
  const [statusFilter, setStatusFilter] = useState('All')
  const [categoryFilter, setCategoryFilter] = useState('All')
  const [searchQuery, setSearchQuery] = useState('')

  // Inspector, Tutorial & Upload modal
  const [selectedParcel, setSelectedParcel] = useState<ParcelHealthResult | null>(null)
  const [showTutorial, setShowTutorial] = useState(false)
  const [showUpload, setShowUpload] = useState(false)
  const [csvFile, setCsvFile] = useState<File | null>(null)
  const [geoFile, setGeoFile] = useState<File | null>(null)
  const [scanning, setScanning] = useState(false)

  const fetchAll = useCallback(async () => {
    setLoading(true)
    try {
      const [sumRes, parRes, audRes] = await Promise.all([
        fetch('/api/summary'),
        fetch('/api/parcels'),
        fetch('/api/audit-logs'),
      ])
      setSummary(await sumRes.json())
      setParcels(await parRes.json())
      setAuditLogs(await audRes.json())
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchAll()
  }, [fetchAll])

  const filteredParcels = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return parcels.filter((r) => {
      if (mouzaFilter !== 'All' && r.parcel.mouza !== mouzaFilter) return false
      if (statusFilter !== 'All' && r.health_status !== statusFilter) return false
      if (categoryFilter !== 'All' && !r.flags.some((f) => f.category === categoryFilter)) return false
      if (q) {
        const hit =
          r.parcel.parcel_id.toLowerCase().includes(q) ||
          r.parcel.dag_no.toLowerCase().includes(q) ||
          r.parcel.patta_no.toLowerCase().includes(q) ||
          r.parcel.village.toLowerCase().includes(q) ||
          r.parcel.pattadars.some((p) => p.name.toLowerCase().includes(q))
        if (!hit) return false
      }
      return true
    })
  }, [parcels, mouzaFilter, statusFilter, categoryFilter, searchQuery])

  const handleVerify = async (
    parcelId: string,
    status: VerificationStatus,
    assignedTo: string,
    notes: string
  ) => {
    const res = await fetch(`/api/parcels/${parcelId}/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status,
        assigned_to: assignedTo,
        notes,
        reviewer: 'Circle Officer (Dispur)',
      }),
    })
    if (res.ok) {
      const updated: ParcelHealthResult = await res.json()
      setSelectedParcel(updated)
      await fetchAll()
    }
  }

  const handleUploadScan = async (e: React.FormEvent) => {
    e.preventDefault()
    setScanning(true)
    try {
      const formData = new FormData()
      if (csvFile) formData.append('csv_file', csvFile)
      if (geoFile) formData.append('geojson_file', geoFile)
      await fetch('/api/scan', {
        method: 'POST',
        body: csvFile && geoFile ? formData : undefined,
      })
      setShowUpload(false)
      await fetchAll()
    } finally {
      setScanning(false)
    }
  }

  const nearbyParcels = useMemo(() => {
    if (!selectedParcel) return []
    return parcels.filter((p) => p.parcel.mouza === selectedParcel.parcel.mouza)
  }, [parcels, selectedParcel])

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Navbar */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-700 text-white shadow-sm">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight text-slate-900">
                  BhumiCheck · Land Health Check
                </h1>
                <span className="rounded bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
                  NESFIC-D-50
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Revenue & Disaster Management Dept., Assam ·{' '}
                {summary ? `${summary.district} / ${summary.revenue_circle} Circle` : 'Loading...'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <a
              href="#tutorial"
              onClick={(e) => {
                e.preventDefault()
                setShowTutorial(true)
              }}
              title="Learn what BhumiCheck does and how to use it"
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
            >
              <BookOpen className="h-3.5 w-3.5" />
              Tutorial & Guide
            </a>
            <button
              type="button"
              onClick={() => setShowUpload(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Upload className="h-3.5 w-3.5" />
              Import / Re-Scan
            </button>
            <button
              type="button"
              onClick={fetchAll}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Advisory-Only Safeguard Banner */}
        <div className="border-t border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs text-amber-900">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <ShieldAlert className="h-3.5 w-3.5 text-amber-700" />
            {summary?.advisory_notice ??
              'ADVISORY ONLY: Flags identify records requiring human verification; they never alter land records or determine title.'}
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {/* KPI Cards */}
        {summary && (
          <section className="grid grid-cols-2 gap-4 lg:grid-cols-5">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Total Scanned</span>
                <FileSearch className="h-4 w-4 text-slate-400" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">{summary.total_parcels}</p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Avg Risk Score: {summary.avg_risk_score}/100
              </p>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-medium text-emerald-700">
                <span>Healthy Records</span>
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-emerald-700">{summary.healthy_count}</p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                {Math.round((summary.healthy_count / Math.max(summary.total_parcels, 1)) * 100)}% passed all rules
              </p>
            </div>

            <div className="rounded-xl border border-amber-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-medium text-amber-700">
                <span>Needs Review</span>
                <AlertTriangle className="h-4 w-4 text-amber-500" />
              </div>
              <p className="mt-2 text-2xl font-bold text-amber-700">{summary.needs_review_count}</p>
              <p className="mt-0.5 text-[11px] text-slate-500">Desk verification suggested</p>
            </div>

            <div className="rounded-xl border border-rose-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-medium text-rose-700">
                <span>High Risk</span>
                <AlertOctagon className="h-4 w-4 text-rose-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-rose-700">{summary.high_risk_count}</p>
              <p className="mt-0.5 text-[11px] text-slate-500">Priority field / survey check</p>
            </div>

            <div className="col-span-2 rounded-xl border border-blue-200 bg-blue-50/50 p-4 shadow-sm lg:col-span-1">
              <div className="flex items-center justify-between text-xs font-medium text-blue-800">
                <span>Est. Effort Saved</span>
                <Clock className="h-4 w-4 text-blue-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-blue-800">{summary.estimated_hours_saved} hrs</p>
              <p className="mt-0.5 text-[11px] text-blue-700">
                {summary.verified_count} records triaged so far
              </p>
            </div>
          </section>
        )}

        {/* Analytics Breakdown */}
        {summary && (
          <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Defect Categories */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-bold text-slate-900">Detected Defect Categories</h2>
              <p className="text-xs text-slate-500">Click any category to filter the verification queue</p>
              <div className="mt-4 space-y-2.5">
                {summary.category_breakdown.map((item) => {
                  const maxCount = Math.max(...summary.category_breakdown.map((c) => c.count), 1)
                  const pct = Math.round((item.count / maxCount) * 100)
                  const active = categoryFilter === item.category
                  return (
                    <button
                      key={item.category}
                      type="button"
                      onClick={() => setCategoryFilter(active ? 'All' : item.category)}
                      className={`w-full rounded-lg p-1.5 text-left transition ${
                        active ? 'bg-blue-50 ring-1 ring-blue-300' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex justify-between text-xs font-medium">
                        <span className="text-slate-700">{item.category}</span>
                        <span className="font-mono text-slate-900">{item.count}</span>
                      </div>
                      <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div className="h-full rounded-full bg-blue-600" style={{ width: `${pct}%` }} />
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Mouza Breakdown */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-bold text-slate-900">Mouza-Wise Health Distribution</h2>
              <p className="text-xs text-slate-500">Click a Mouza to filter parcels by jurisdiction</p>
              <div className="mt-4 space-y-3">
                {summary.mouza_breakdown.map((m) => {
                  const active = mouzaFilter === m.mouza
                  const hPct = (m.healthy / Math.max(m.total, 1)) * 100
                  const nPct = (m.needs_review / Math.max(m.total, 1)) * 100
                  const rPct = (m.high_risk / Math.max(m.total, 1)) * 100
                  return (
                    <button
                      key={m.mouza}
                      type="button"
                      onClick={() => setMouzaFilter(active ? 'All' : m.mouza)}
                      className={`w-full rounded-lg p-2 text-left transition ${
                        active ? 'bg-blue-50 ring-1 ring-blue-300' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-800">{m.mouza} Mouza</span>
                        <span className="text-slate-500">
                          {m.total} parcels ·{' '}
                          <strong className="text-rose-600">{m.high_risk} High Risk</strong>
                        </span>
                      </div>
                      <div className="mt-1.5 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div className="bg-emerald-500" style={{ width: `${hPct}%` }} />
                        <div className="bg-amber-400" style={{ width: `${nPct}%` }} />
                        <div className="bg-rose-500" style={{ width: `${rPct}%` }} />
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>
          </section>
        )}

        {/* Tabs: Verification Queue vs Audit Log */}
        <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('queue')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  activeTab === 'queue'
                    ? 'bg-blue-700 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <ClipboardCheck className="h-3.5 w-3.5" />
                Prioritised Verification Queue ({filteredParcels.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('audit')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  activeTab === 'audit'
                    ? 'bg-blue-700 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <History className="h-3.5 w-3.5" />
                Audit Trail ({auditLogs.length})
              </button>
            </div>

            {activeTab === 'queue' && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search Dag, Patta, Village, Pattadar..."
                    className="rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <select
                  value={mouzaFilter}
                  onChange={(e) => setMouzaFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="All">All Mouzas</option>
                  {summary?.mouza_breakdown.map((m) => (
                    <option key={m.mouza} value={m.mouza}>
                      {m.mouza}
                    </option>
                  ))}
                </select>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="All">All Health Status</option>
                  <option value="High Risk">High Risk</option>
                  <option value="Needs Review">Needs Review</option>
                  <option value="Healthy">Healthy</option>
                </select>
                {(mouzaFilter !== 'All' ||
                  statusFilter !== 'All' ||
                  categoryFilter !== 'All' ||
                  searchQuery) && (
                  <button
                    type="button"
                    onClick={() => {
                      setMouzaFilter('All')
                      setStatusFilter('All')
                      setCategoryFilter('All')
                      setSearchQuery('')
                    }}
                    className="text-xs font-medium text-blue-700 hover:underline"
                  >
                    Clear Filters
                  </button>
                )}
              </div>
            )}
          </div>

          {activeTab === 'queue' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Parcel / Dag</th>
                    <th className="px-4 py-3 font-semibold">Mouza & Village</th>
                    <th className="px-4 py-3 font-semibold">Patta / Class</th>
                    <th className="px-4 py-3 font-semibold">Health & Risk</th>
                    <th className="px-4 py-3 font-semibold">Flagged Issues</th>
                    <th className="px-4 py-3 font-semibold">Verification</th>
                    <th className="px-4 py-3 text-right font-semibold">Inspect</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredParcels.slice(0, 60).map((item) => {
                    const statusStyle =
                      item.health_status === 'High Risk'
                        ? 'bg-rose-100 text-rose-800'
                        : item.health_status === 'Needs Review'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-emerald-100 text-emerald-800'
                    return (
                      <tr
                        key={item.parcel.parcel_id}
                        onClick={() => setSelectedParcel(item)}
                        className="cursor-pointer transition hover:bg-blue-50/40"
                      >
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">{item.parcel.parcel_id}</div>
                          <div className="text-[11px] text-slate-500">
                            Dag {item.parcel.dag_no} · Patta {item.parcel.patta_no}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-800">{item.parcel.mouza}</div>
                          <div className="text-[11px] text-slate-500">{item.parcel.village}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div>{item.parcel.patta_type}</div>
                          <div className="text-[11px] text-slate-500">{item.parcel.land_class}</div>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`inline-block rounded-full px-2 py-0.5 font-semibold ${statusStyle}`}>
                            {item.health_status} ({item.risk_score})
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {item.flags.length === 0 ? (
                            <span className="text-slate-400">No issues</span>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              {item.flags.map((f) => (
                                <span
                                  key={f.rule_id}
                                  className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-700"
                                >
                                  {f.category}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                              item.verification_status === 'Pending'
                                ? 'bg-slate-100 text-slate-600'
                                : 'bg-blue-100 text-blue-800'
                            }`}
                          >
                            {item.verification_status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              setSelectedParcel(item)
                            }}
                            className="rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 font-semibold text-blue-700 hover:bg-blue-100"
                          >
                            Inspect
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              {filteredParcels.length > 60 && (
                <div className="border-t border-slate-100 bg-slate-50 px-4 py-2.5 text-center text-xs text-slate-500">
                  Showing top 60 of {filteredParcels.length} matching records (sorted by highest risk first).
                </div>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Timestamp (UTC)</th>
                    <th className="px-4 py-3 font-semibold">Parcel / Dag</th>
                    <th className="px-4 py-3 font-semibold">Reviewer</th>
                    <th className="px-4 py-3 font-semibold">Transition</th>
                    <th className="px-4 py-3 font-semibold">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {auditLogs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                        No verification actions logged yet. Click any parcel to record a verification review.
                      </td>
                    </tr>
                  ) : (
                    auditLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="px-4 py-3 font-mono text-[11px] text-slate-500">
                          {new Date(log.timestamp).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-900">
                          {log.parcel_id} (Dag {log.dag_no}, {log.mouza})
                        </td>
                        <td className="px-4 py-3 text-slate-700">{log.reviewer}</td>
                        <td className="px-4 py-3">
                          <span className="text-slate-500">{log.previous_status}</span> →{' '}
                          <span className="font-semibold text-blue-700">{log.new_status}</span>
                        </td>
                        <td className="px-4 py-3 text-slate-600">{log.notes || '—'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      {/* Footer with Disclaimer, Copyright & Lead Applicant */}
      <footer className="mt-10 border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl space-y-3 px-4 py-6 text-xs text-slate-600 sm:px-6">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-600">
            <strong>Disclaimer:</strong> BhumiCheck is an advisory-only data quality and decision-support tool
            developed for the North East Seva First Innovation Challenge (NESFIC-D-50). All health statuses, risk
            scores, and spatial overlap flags are indicative only—they identify records requiring human verification
            and do <strong>not</strong> automatically alter official land records, mutation registers, or determine
            legal title. Sample records currently displayed are synthetic data for demonstration purposes.
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-slate-500">
            <span>
              &copy; {new Date().getFullYear()} <strong>Flugelsoft Labs</strong>. All rights reserved.
            </span>
            <span>
              Lead Applicant: <strong className="text-slate-800">Kalyanjit Hatibaruah</strong> · NESFIC-D-50 (Assam)
            </span>
          </div>
        </div>
      </footer>

      {/* Tutorial & User Guide Modal */}
      {showTutorial && (
        <div
          id="tutorial"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="tutorial-title"
        >
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-6 py-4">
              <div className="flex items-center gap-2">
                <BookOpen className="h-5 w-5 text-blue-700" />
                <h2 id="tutorial-title" className="text-base font-bold text-slate-900">
                  BhumiCheck Tutorial · What It Does & How to Use It
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowTutorial(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200"
                aria-label="Close tutorial"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-4 overflow-y-auto p-6 text-xs leading-relaxed text-slate-700">
              <div>
                <h3 className="text-sm font-bold text-slate-900">What BhumiCheck Does</h3>
                <p className="mt-1">
                  BhumiCheck proactively scans digitised land records, revenue assessment tables, and cadastral map
                  polygons against deterministic consistency rules—flagging errors <em>before</em> citizens face
                  delays during mutation, sale registration, or bank lending.
                </p>
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">4-Step Officer Workflow</h3>
                <ol className="mt-1.5 list-decimal space-y-1.5 pl-5">
                  <li>
                    <strong>Review Circle Health:</strong> Check the KPI cards, Defect Categories, and Mouza-Wise
                    Health bars to spot high-risk clusters. Click any category or Mouza to filter the queue.
                  </li>
                  <li>
                    <strong>Triage Prioritised Queue:</strong> Records are ranked by Risk Score (0–100). Search by
                    Dag No., Patta No., Village, or Pattadar name.
                  </li>
                  <li>
                    <strong>Inspect Text + Cadastral Map:</strong> Click <em>Inspect</em> on any parcel to open the
                    Split-Pane Inspector—comparing Bigha-Katha-Lessa text area against computed polygon area and
                    viewing red boundary-overlap zones on the map.
                  </li>
                  <li>
                    <strong>Log Verification Action:</strong> Assign to a Lat Mandal, request a field survey, confirm
                    a defect, or dismiss a false positive. Every action is recorded in the immutable{' '}
                    <strong>Audit Trail</strong>.
                  </li>
                </ol>
              </div>
              <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-blue-900">
                <strong>Try Uploading Your Own Snapshot:</strong> Use <em>Import / Re-Scan</em> in the top bar to
                test any approved read-only CSV + GeoJSON pair without modifying source files.
              </div>
            </div>
            <div className="border-t border-slate-200 bg-slate-50 px-6 py-3 text-right">
              <button
                type="button"
                onClick={() => setShowTutorial(false)}
                className="rounded-lg bg-blue-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
              >
                Got It
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Split-Pane Parcel & Map Inspector */}
      {selectedParcel && (
        <ParcelInspector
          parcelResult={selectedParcel}
          nearbyParcels={nearbyParcels}
          onSelectParcel={setSelectedParcel}
          onClose={() => setSelectedParcel(null)}
          onVerify={handleVerify}
        />
      )}

      {/* Upload / Re-Scan Modal */}
      {showUpload && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleUploadScan}
            className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl"
          >
            <h2 className="text-base font-bold text-slate-900">Import Snapshot & Run Health Scan</h2>
            <p className="mt-1 text-xs text-slate-500">
              Upload an approved read-only CSV + GeoJSON pair, or leave empty to re-scan the active Dispur Circle
              snapshot.
            </p>
            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">Land Records (CSV)</label>
                <input
                  type="file"
                  accept=".csv"
                  onChange={(e) => setCsvFile(e.target.files?.[0] ?? null)}
                  className="mt-1 block w-full text-xs text-slate-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Cadastral Map (GeoJSON)</label>
                <input
                  type="file"
                  accept=".geojson,.json"
                  onChange={(e) => setGeoFile(e.target.files?.[0] ?? null)}
                  className="mt-1 block w-full text-xs text-slate-600"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowUpload(false)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={scanning}
                className="rounded-lg bg-blue-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
              >
                {scanning ? 'Scanning...' : 'Run Health Check'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
