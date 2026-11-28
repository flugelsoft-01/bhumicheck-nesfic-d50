import { Sliders, X } from 'lucide-react'

export interface RuleConfig {
  areaTolerancePct: number
  disabledRules: string[]
}

const ALL_RULES = [
  { id: 'R01_MISSING_AREA', label: 'R01 · Missing or Zero Area' },
  { id: 'R02_ZERO_REVENUE', label: 'R02 · Zero Revenue on Taxable Patta' },
  { id: 'R03_INCOMPLETE_PATTADAR', label: 'R03 · Incomplete Pattadar Details' },
  { id: 'R04_SHARE_MISMATCH', label: 'R04 · Pattadar Share != 100%' },
  { id: 'R05_CLASS_CONFLICT', label: 'R05 · Patta Type vs Land Class Conflict' },
  { id: 'R06_LEGACY_NOTE', label: 'R06 · Unresolved Legacy Note (EN/AS)' },
  { id: 'R07_UNMAPPED_DAG', label: 'R07 · Unmapped Dag Geometry' },
  { id: 'R08_MAP_TEXT_MISMATCH', label: 'R08 · Map vs Text Area Mismatch' },
  { id: 'R09_SPATIAL_OVERLAP', label: 'R09 · Cadastral Spatial Overlap' },
]

interface RuleSettingsModalProps {
  config: RuleConfig
  onChange: (next: RuleConfig) => void
  onClose: () => void
}

export function RuleSettingsModal({ config, onChange, onClose }: RuleSettingsModalProps) {
  const toggleRule = (id: string) => {
    const exists = config.disabledRules.includes(id)
    onChange({
      ...config,
      disabledRules: exists
        ? config.disabledRules.filter((r) => r !== id)
        : [...config.disabledRules, id],
    })
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-6 py-4">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-blue-700" />
            <h2 className="text-base font-bold text-slate-900">Configurable Rule Thresholds</h2>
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
          <div>
            <div className="flex items-center justify-between">
              <label className="font-semibold text-slate-800">
                Map-vs-Text Area Mismatch Tolerance (R08)
              </label>
              <span className="rounded bg-blue-100 px-2 py-0.5 font-mono font-bold text-blue-800">
                &gt; {config.areaTolerancePct}%
              </span>
            </div>
            <input
              type="range"
              min={2}
              max={35}
              step={1}
              value={config.areaTolerancePct}
              onChange={(e) =>
                onChange({ ...config, areaTolerancePct: Number(e.target.value) })
              }
              className="mt-2 w-full accent-blue-700"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Adjust acceptable survey variance. Parcels within tolerance are excluded from R08 flags in real time.
            </p>
          </div>

          <div>
            <h3 className="mb-2 font-semibold text-slate-800">Active Consistency Rules</h3>
            <div className="space-y-1.5">
              {ALL_RULES.map((rule) => {
                const enabled = !config.disabledRules.includes(rule.id)
                return (
                  <label
                    key={rule.id}
                    className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-200 px-3 py-2 hover:bg-slate-50"
                  >
                    <span className="font-medium text-slate-700">{rule.label}</span>
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={() => toggleRule(rule.id)}
                      className="h-4 w-4 accent-blue-700"
                    />
                  </label>
                )
              })}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-6 py-3">
          <button
            type="button"
            onClick={() => onChange({ areaTolerancePct: 10, disabledRules: [] })}
            className="text-xs font-medium text-slate-600 hover:underline"
          >
            Reset Defaults
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-blue-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
          >
            Apply & Close
          </button>
        </div>
      </div>
    </div>
  )
}
