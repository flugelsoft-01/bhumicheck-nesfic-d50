import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  FileSearch,
  GitCompare,
  History,
  Languages,
  Map as MapIcon,
  Printer,
  RefreshCw,
  Search,
  ShieldAlert,
  Sliders,
  Upload,
  UserCheck,
  X,
} from 'lucide-react'
import { CircleMapView } from './components/CircleMapView'
import { ParcelInspector } from './components/ParcelInspector'
import { type RuleConfig, RuleSettingsModal } from './components/RuleSettingsModal'
import { SnapshotCompareModal } from './components/SnapshotCompareModal'
import { LABELS, type Lang } from './i18n'
import type {
  AuditLogEntry,
  CircleSummary,
  HealthStatus,
  ParcelHealthResult,
  VerificationStatus,
} from './types'

type DemoRole = 'Circle Officer' | 'Lat Mandal (Survey)' | 'Bank / Sub-Registrar (Read-Only)'

const LS_VERIF_KEY = 'bhumicheck_verifications_v1'
const LS_AUDIT_KEY = 'bhumicheck_audit_v1'

export default function App() {
  const [summary, setSummary] = useState<CircleSummary | null>(null)
  const [rawParcels, setRawParcels] = useState<ParcelHealthResult[]>([])
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<'queue' | 'map' | 'audit'>('queue')

  // Language & Role
  const [lang, setLang] = useState<Lang>('en')
  const [role, setRole] = useState<DemoRole>('Circle Officer')
  const t = LABELS[lang]

  // Rule configuration
  const [ruleConfig, setRuleConfig] = useState<RuleConfig>({
    areaTolerancePct: 10,
    disabledRules: [],
  })

  // Filters
  const [mouzaFilter, setMouzaFilter] = useState('All')
  const [statusFilter, setStatusFilter] = useState('All')
  const [categoryFilter, setCategoryFilter] = useState('All')
  const [searchQuery, setSearchQuery] = useState('')

  // Modals
  const [selectedParcel, setSelectedParcel] = useState<ParcelHealthResult | null>(null)
  const [showTutorial, setShowTutorial] = useState(false)
  const [showRuleSettings, setShowRuleSettings] = useState(false)
  const [showCompare, setShowCompare] = useState(false)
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
      const sumData: CircleSummary = await sumRes.json()
      let parData: ParcelHealthResult[] = await parRes.json()
      let audData: AuditLogEntry[] = await audRes.json()

      // Merge any client-persisted demo verifications if edge isolate reset
      const savedVerifRaw = localStorage.getItem(LS_VERIF_KEY)
      if (savedVerifRaw) {
        const savedMap = JSON.parse(savedVerifRaw) as Record<
          string,
          { status: VerificationStatus; assigned_to: string | null; notes: string }
        >
        parData = parData.map((p) => {
          const ov = savedMap[p.parcel.parcel_id]
          if (ov && p.verification_status === 'Pending') {
            return {
              ...p,
              verification_status: ov.status,
              assigned_to: ov.assigned_to,
              verification_notes: ov.notes,
            }
          }
          return p
        })
      }

      const savedAuditRaw = localStorage.getItem(LS_AUDIT_KEY)
      if (savedAuditRaw && audData.length === 0) {
        audData = JSON.parse(savedAuditRaw)
      }

      setSummary(sumData)
      setRawParcels(parData)
      setAuditLogs(audData)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchAll()
  }, [fetchAll])

  // Apply configurable rule thresholds & disabled rules in real time
  const parcels = useMemo(() => {
    return rawParcels
      .map((item) => {
        const activeFlags = item.flags.filter((f) => {
          if (ruleConfig.disabledRules.includes(f.rule_id)) return false
          if (
            f.rule_id === 'R08_MAP_TEXT_MISMATCH' &&
            item.area_diff_pct !== null &&
            item.area_diff_pct <= ruleConfig.areaTolerancePct
          ) {
            return false
          }
          return true
        })

        const riskScore = Math.min(
          100,
          activeFlags.reduce((acc, f) => acc + f.weight, 0)
        )
        const healthStatus: HealthStatus =
          riskScore >= 50 || activeFlags.some((f) => f.severity === 'high')
            ? 'High Risk'
            : riskScore > 0
              ? 'Needs Review'
              : 'Healthy'

        return {
          ...item,
          flags: activeFlags,
          risk_score: riskScore,
          health_status: healthStatus,
        }
      })
      .sort((a, b) => b.risk_score - a.risk_score)
  }, [rawParcels, ruleConfig])

  // Dynamic summary reflecting live rule thresholds + verification counts
  const liveSummary = useMemo(() => {
    if (!summary) return null
    const healthy = parcels.filter((p) => p.health_status === 'Healthy').length
    const needsReview = parcels.filter((p) => p.health_status === 'Needs Review').length
    const highRisk = parcels.filter((p) => p.health_status === 'High Risk').length
    const verified = parcels.filter((p) => p.verification_status !== 'Pending').length
    const avgRisk = parcels.length
      ? Number((parcels.reduce((s, p) => s + p.risk_score, 0) / parcels.length).toFixed(1))
      : 0

    const catCounts = new Map<string, number>()
    const mouzaMap = new Map<
      string,
      { total: number; healthy: number; needs_review: number; high_risk: number }
    >()

    parcels.forEach((p) => {
      const m = mouzaMap.get(p.parcel.mouza) ?? {
        total: 0,
        healthy: 0,
        needs_review: 0,
        high_risk: 0,
      }
      m.total += 1
      if (p.health_status === 'Healthy') m.healthy += 1
      else if (p.health_status === 'Needs Review') m.needs_review += 1
      else m.high_risk += 1
      mouzaMap.set(p.parcel.mouza, m)

      p.flags.forEach((f) => {
        catCounts.set(f.category, (catCounts.get(f.category) ?? 0) + 1)
      })
    })

    return {
      ...summary,
      total_parcels: parcels.length,
      healthy_count: healthy,
      needs_review_count: needsReview,
      high_risk_count: highRisk,
      verified_count: verified,
      avg_risk_score: avgRisk,
      estimated_hours_saved: Math.round((needsReview + highRisk) * 0.45),
      category_breakdown: Array.from(catCounts.entries())
        .map(([category, count]) => ({ category, count }))
        .sort((a, b) => b.count - a.count),
      mouza_breakdown: Array.from(mouzaMap.entries())
        .map(([mouza, counts]) => ({ mouza, ...counts }))
        .sort((a, b) => a.mouza.localeCompare(b.mouza)),
    }
  }, [summary, parcels])

  const filteredParcels = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return parcels.filter((r) => {
      if (role === 'Lat Mandal (Survey)' && r.health_status === 'Healthy') return false
      if (mouzaFilter !== 'All' && r.parcel.mouza !== mouzaFilter) return false
      if (statusFilter !== 'All' && r.health_status !== statusFilter) return false
      if (categoryFilter !== 'All' && !r.flags.some((f) => f.category === categoryFilter))
        return false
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
  }, [parcels, role, mouzaFilter, statusFilter, categoryFilter, searchQuery])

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
        reviewer: `${role} (Dispur)`,
      }),
    })
    if (res.ok) {
      const updated: ParcelHealthResult = await res.json()
      // Persist locally as resilient backup
      const existing = JSON.parse(localStorage.getItem(LS_VERIF_KEY) ?? '{}')
      existing[parcelId] = { status, assigned_to: assignedTo, notes }
      localStorage.setItem(LS_VERIF_KEY, JSON.stringify(existing))

      const newLog: AuditLogEntry = {
        id: Math.random().toString(36).slice(2, 10),
        timestamp: new Date().toISOString(),
        parcel_id: parcelId,
        dag_no: updated.parcel.dag_no,
        mouza: updated.parcel.mouza,
        action: `Verification updated to '${status}'`,
        previous_status: selectedParcel?.verification_status ?? 'Pending',
        new_status: status,
        reviewer: `${role} (Dispur)`,
        notes,
      }
      const nextLogs = [newLog, ...auditLogs]
      localStorage.setItem(LS_AUDIT_KEY, JSON.stringify(nextLogs))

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

  const exportCsvWorklist = () => {
    const headers = [
      'Parcel ID',
      'District',
      'Circle',
      'Mouza',
      'Village',
      'Dag No',
      'Patta No',
      'Patta Type',
      'Health Status',
      'Risk Score',
      'Flagged Issues',
      'Verification Status',
      'Assigned To',
    ]
    const rows = filteredParcels.map((r) => [
      r.parcel.parcel_id,
      r.parcel.district,
      r.parcel.revenue_circle,
      r.parcel.mouza,
      r.parcel.village,
      r.parcel.dag_no,
      r.parcel.patta_no,
      r.parcel.patta_type,
      r.health_status,
      String(r.risk_score),
      r.flags.map((f) => f.category).join('; '),
      r.verification_status,
      r.assigned_to ?? '',
    ])
    const csv = [headers, ...rows]
      .map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `bhumicheck_worklist_${mouzaFilter.toLowerCase()}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const nearbyParcels = useMemo(() => {
    if (!selectedParcel) return []
    return parcels.filter((p) => p.parcel.mouza === selectedParcel.parcel.mouza)
  }, [parcels, selectedParcel])

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Navbar */}
      <header className="border-b border-slate-200 bg-white print:hidden">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-700 text-white shadow-sm">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight text-slate-900">{t.appTitle}</h1>
                <span className="rounded bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
                  NESFIC-D-50
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Revenue & Disaster Management Dept., Assam ·{' '}
                {liveSummary
                  ? `${liveSummary.district} / ${liveSummary.revenue_circle} Circle`
                  : 'Loading...'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Role Switcher */}
            <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs">
              <UserCheck className="h-3.5 w-3.5 text-blue-700" />
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as DemoRole)}
                aria-label="Select Stakeholder Role"
                className="bg-transparent font-medium text-slate-700 focus:outline-none"
              >
                <option value="Circle Officer">Circle Officer</option>
                <option value="Lat Mandal (Survey)">Lat Mandal (Survey)</option>
                <option value="Bank / Sub-Registrar (Read-Only)">
                  Bank / Sub-Registrar (Read-Only)
                </option>
              </select>
            </div>

            {/* Bilingual Toggle */}
            <button
              type="button"
              onClick={() => setLang(lang === 'en' ? 'as' : 'en')}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              title="Switch English / Assamese"
            >
              <Languages className="h-3.5 w-3.5 text-blue-700" />
              {lang === 'en' ? 'অসমীয়া' : 'EN'}
            </button>

            <a
              href="#tutorial"
              onClick={(e) => {
                e.preventDefault()
                setShowTutorial(true)
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
            >
              <BookOpen className="h-3.5 w-3.5" />
              {t.tutorial}
            </a>

            <button
              type="button"
              onClick={() => setShowRuleSettings(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Sliders className="h-3.5 w-3.5" />
              {t.ruleSettings}
            </button>

            <button
              type="button"
              onClick={() => setShowCompare(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <GitCompare className="h-3.5 w-3.5" />
              {t.compare}
            </button>

            <button
              type="button"
              onClick={() => setShowUpload(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Upload className="h-3.5 w-3.5" />
              Import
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
            {liveSummary?.advisory_notice ??
              'ADVISORY ONLY: Flags identify records requiring human verification; they never alter land records or determine title.'}
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {/* KPI Cards */}
        {liveSummary && (
          <section className="grid grid-cols-2 gap-4 lg:grid-cols-5">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>{t.totalScanned}</span>
                <FileSearch className="h-4 w-4 text-slate-400" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">{liveSummary.total_parcels}</p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Avg Risk Score: {liveSummary.avg_risk_score}/100
              </p>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-medium text-emerald-700">
                <span>{t.healthyRecords}</span>
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-emerald-700">{liveSummary.healthy_count}</p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                {Math.round(
                  (liveSummary.healthy_count / Math.max(liveSummary.total_parcels, 1)) * 100
                )}
                % passed rules
              </p>
            </div>

            <div className="rounded-xl border border-amber-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-medium text-amber-700">
                <span>{t.needsReview}</span>
                <AlertTriangle className="h-4 w-4 text-amber-500" />
              </div>
              <p className="mt-2 text-2xl font-bold text-amber-700">
                {liveSummary.needs_review_count}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">Desk verification suggested</p>
            </div>

            <div className="rounded-xl border border-rose-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-medium text-rose-700">
                <span>{t.highRisk}</span>
                <AlertOctagon className="h-4 w-4 text-rose-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-rose-700">{liveSummary.high_risk_count}</p>
              <p className="mt-0.5 text-[11px] text-slate-500">Priority field / survey check</p>
            </div>

            <div className="col-span-2 rounded-xl border border-blue-200 bg-blue-50/50 p-4 shadow-sm lg:col-span-1">
              <div className="flex items-center justify-between text-xs font-medium text-blue-800">
                <span>{t.effortSaved}</span>
                <Clock className="h-4 w-4 text-blue-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-blue-800">
                {liveSummary.estimated_hours_saved} hrs
              </p>
              <p className="mt-0.5 text-[11px] text-blue-700">
                {liveSummary.verified_count} records triaged
              </p>
            </div>
          </section>
        )}

        {/* Analytics Breakdown */}
        {liveSummary && (
          <section className="grid grid-cols-1 gap-6 lg:grid-cols-2 print:hidden">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-bold text-slate-900">Detected Defect Categories</h2>
              <p className="text-xs text-slate-500">
                Click any category to filter · Tolerance: &gt;{ruleConfig.areaTolerancePct}%
              </p>
              <div className="mt-4 space-y-2.5">
                {liveSummary.category_breakdown.map((item) => {
                  const maxCount = Math.max(
                    ...liveSummary.category_breakdown.map((c) => c.count),
                    1
                  )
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

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-bold text-slate-900">Mouza-Wise Health Distribution</h2>
              <p className="text-xs text-slate-500">Click a Mouza to filter parcels by jurisdiction</p>
              <div className="mt-4 space-y-3">
                {liveSummary.mouza_breakdown.map((m) => {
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

        {/* Tabs: Verification Queue vs Circle Map View vs Audit Log */}
        <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5 print:hidden">
            <div className="flex flex-wrap items-center gap-2">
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
                {t.queueTab} ({filteredParcels.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('map')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  activeTab === 'map'
                    ? 'bg-blue-700 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <MapIcon className="h-3.5 w-3.5" />
                {t.mapTab}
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
                {t.auditTab} ({auditLogs.length})
              </button>
            </div>

            {activeTab !== 'audit' && (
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
                  {liveSummary?.mouza_breakdown.map((m) => (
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
                <button
                  type="button"
                  onClick={exportCsvWorklist}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  {t.exportCsv}
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Printer className="h-3.5 w-3.5" />
                  {t.printSheet}
                </button>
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
                    Clear
                  </button>
                )}
              </div>
            )}
          </div>

          {activeTab === 'queue' && (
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
                    <th className="px-4 py-3 text-right font-semibold print:hidden">Inspect</th>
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
                    const statusLabel =
                      item.health_status === 'High Risk'
                        ? t.high_risk
                        : item.health_status === 'Needs Review'
                          ? t.needs_review
                          : t.healthy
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
                            {statusLabel} ({item.risk_score})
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
                        <td className="px-4 py-3 text-right print:hidden">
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
          )}

          {activeTab === 'map' && (
            <CircleMapView parcels={filteredParcels} onSelectParcel={setSelectedParcel} />
          )}

          {activeTab === 'audit' && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Timestamp (Local)</th>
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
      <footer className="mt-10 border-t border-slate-200 bg-white print:hidden">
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
                  polygons against 9 deterministic consistency rules—flagging errors <em>before</em> citizens face
                  delays during mutation, sale registration, or bank lending.
                </p>
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Key Capabilities</h3>
                <ol className="mt-1.5 list-decimal space-y-1.5 pl-5">
                  <li>
                    <strong>Circle Map & Queue Triage:</strong> Switch between the <em>Prioritised Queue</em> and{' '}
                    <em>Circle Map View</em>, or filter by Mouza, Health Status, and Defect Category.
                  </li>
                  <li>
                    <strong>Split-Pane Inspector & What-If Simulator:</strong> Click any parcel to compare
                    Bigha-Katha-Lessa against polygon area, view red overlap zones, and simulate rule fixes.
                  </li>
                  <li>
                    <strong>Configurable Rule Settings & Cleanup Compare:</strong> Adjust area-mismatch tolerance
                    in real time or project 30-day cleanup gains via <em>Before / After Compare</em>.
                  </li>
                  <li>
                    <strong>Role Switcher & Worklist Export:</strong> Switch between Circle Officer, Lat Mandal,
                    and Bank/Sub-Registrar (Read-Only), and export filtered CSV/Print worklists.
                  </li>
                </ol>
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
          readOnly={role === 'Bank / Sub-Registrar (Read-Only)'}
          onSelectParcel={setSelectedParcel}
          onClose={() => setSelectedParcel(null)}
          onVerify={handleVerify}
        />
      )}

      {/* Rule Thresholds Modal */}
      {showRuleSettings && (
        <RuleSettingsModal
          config={ruleConfig}
          onChange={setRuleConfig}
          onClose={() => setShowRuleSettings(false)}
        />
      )}

      {/* Before/After Snapshot Compare Modal */}
      {showCompare && liveSummary && (
        <SnapshotCompareModal summary={liveSummary} onClose={() => setShowCompare(false)} />
      )}

      {/* Upload / Re-Scan Modal */}
      {showUpload && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <form onSubmit={handleUploadScan} className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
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
