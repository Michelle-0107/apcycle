import { DialogSummaryCard, DialogSummaryRow } from '@/shared/components/DialogSummaryCard'
import { useEffect, useState } from 'react'
import { ArrowRight, CalendarCheck, Lock, User, Wrench } from 'lucide-react'
import { api } from '@/services'
import { useStaffWorkspace } from '@/state/AppContext'
import type { Settings } from '@/types'
import { CenteredModal } from '@/shared/components/CenteredModal'
import { CO2_FACTOR } from '../components/adminMetrics'

function buildEcoText(s: Settings) {
  return {
    directReuse: String(s.eco.directReuse),
    repairedToReuse: String(s.eco.repairedToReuse),
    recycled: String(s.eco.recycled),
  }
}

function buildCollectorText(s: Settings) {
  return {
    first: String(s.first),
    extra: String(s.extra),
    stakeLoss: String(s.stakeLoss),
    miss: String(s.miss),
    collectorGraceDays: String(s.collectorGraceDays),
  }
}

function buildTechText(s: Settings) {
  return {
    tech0: String(s.tech[0]),
    tech1: String(s.tech[1]),
    tech2: String(s.tech[2]),
    normalHours: String(s.normalHours),
    hazardHours: String(s.hazardHours),
  }
}

// Reapply only local edits whose original value still matches the server.
// Treat the recycler list as a unit so a remote removal cannot be undone.
function mergeSettings(base: Settings, local: Settings, remote: Settings) {
  const merged = structuredClone(remote)
  let conflict = false
  function choose<T>(before: T, draft: T, latest: T): T {
    const same = (a: T, b: T) => JSON.stringify(a) === JSON.stringify(b)
    if (same(before, draft)) return latest
    if (!same(before, latest) && !same(latest, draft)) conflict = true
    return draft
  }
  for (const key of ['first','extra','stakeLoss','miss','normalHours','hazardHours','collectorGraceDays'] as const)
    merged[key] = choose(base[key], local[key], remote[key])
  for (const key of ['directReuse','repairedToReuse','recycled'] as const)
    merged.eco[key] = choose(base.eco[key], local.eco[key], remote.eco[key])
  for (const i of [0,1,2] as const)
    merged.tech[i] = choose(base.tech[i], local.tech[i], remote.tech[i])
  merged.recyclers = choose(base.recyclers, local.recyclers, remote.recyclers)
  return conflict ? null : merged
}

export function SystemSettings({ go }: { go?: (page: string) => void }) {
  const { data, run, pending } = useStaffWorkspace()
  const [draft, setDraft] = useState<Settings>(() => structuredClone(data.settings))
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [newRecName, setNewRecName] = useState('')
  const [newRecContact, setNewRecContact] = useState('')
  const [ecoText, setEcoText] = useState(() => buildEcoText(data.settings))
  const [collectorText, setCollectorText] = useState(() => buildCollectorText(data.settings))
  const [techText, setTechText] = useState(() => buildTechText(data.settings))

  const computeDiffs = (pub: Settings, cur: Settings) => {
    const out: { label: string; before: string; after: string }[] = []
    const checkNum = (label: string, b: number, a: number, unit: string) => {
      if (b !== a) out.push({ label, before: `${b} ${unit}`, after: `${a} ${unit}` })
    }
    checkNum('Eco · Direct Reuse', pub.eco.directReuse, cur.eco.directReuse, 'pts/kg')
    checkNum('Eco · Repaired to Reuse', pub.eco.repairedToReuse, cur.eco.repairedToReuse, 'pts/kg')
    checkNum('Eco · Recycle', pub.eco.recycled, cur.eco.recycled, 'pts/kg')
    checkNum('Collector · First Slot', pub.first, cur.first, 'pts')
    checkNum('Collector · Extra Slot', pub.extra, cur.extra, 'pts')
    checkNum('Collector · No-Show Loss', pub.stakeLoss, cur.stakeLoss, 'pts')
    checkNum('Collector · Weekly Miss', pub.miss, cur.miss, 'pts')
    checkNum('Collector · Grace Days', pub.collectorGraceDays, cur.collectorGraceDays, 'days')
    checkNum('Tech · Repaired to Reuse', pub.tech[0], cur.tech[0], 'pts')
    checkNum('Tech · Direct Reuse', pub.tech[1], cur.tech[1], 'pts')
    checkNum('Tech · Recycle', pub.tech[2], cur.tech[2], 'pts')
    checkNum('SLA · Normal Hours', pub.normalHours, cur.normalHours, 'h')
    checkNum('SLA · Hazardous Hours', pub.hazardHours, cur.hazardHours, 'h')
    if (JSON.stringify(pub.recyclers) !== JSON.stringify(cur.recyclers)) {
      out.push({
        label: 'Authorized Recyclers',
        before: `${pub.recyclers.filter((r) => r.isActive).length} active`,
        after: `${cur.recyclers.filter((r) => r.isActive).length} active`,
      })
    }
    return out
  }

  const [syncedBaseline, setSyncedBaseline] = useState<Settings>(() =>
    structuredClone(data.settings),
  )
  const [remoteConflict, setRemoteConflict] = useState(false)
  const parsePositiveInt = (raw: string) => {
    const trimmed = raw.trim()
    if (!/^\d+$/.test(trimmed)) return null
    const n = Number(trimmed)
    return Number.isSafeInteger(n) && n >= 1 ? n : null
  }
  const parseNonNegInt = (raw: string) => {
    const trimmed = raw.trim()
    if (!/^\d+$/.test(trimmed)) return null
    const n = Number(trimmed)
    return Number.isSafeInteger(n) && n >= 0 ? n : null
  }

  const ecoValid =
    parsePositiveInt(ecoText.directReuse) !== null &&
    parsePositiveInt(ecoText.repairedToReuse) !== null &&
    parsePositiveInt(ecoText.recycled) !== null
  const collectorValid =
    parseNonNegInt(collectorText.first) !== null &&
    parseNonNegInt(collectorText.extra) !== null &&
    parseNonNegInt(collectorText.stakeLoss) !== null &&
    parseNonNegInt(collectorText.miss) !== null &&
    parseNonNegInt(collectorText.collectorGraceDays) !== null
  const techValid =
    parseNonNegInt(techText.tech0) !== null &&
    parseNonNegInt(techText.tech1) !== null &&
    parseNonNegInt(techText.tech2) !== null &&
    parsePositiveInt(techText.normalHours) !== null &&
    parsePositiveInt(techText.hazardHours) !== null
  const allNumericValid = ecoValid && collectorValid && techValid

  const diffs = computeDiffs(syncedBaseline, draft)
  const dirty = diffs.length > 0 || !allNumericValid
  const validRecyclers = draft.recyclers.every(r => r.name.trim() && r.contact.trim())
  const canPublish = validRecyclers && !remoteConflict && draft.version === data.settings.version && diffs.length > 0 && ecoValid && collectorValid && techValid && !pending

  const merged = remoteConflict && allNumericValid ? mergeSettings(syncedBaseline, draft, data.settings) : null
  const syncFromRemote = (next: Settings) => {
    setSyncedBaseline(structuredClone(data.settings))
    setDraft(structuredClone(next))
    setEcoText(buildEcoText(next))
    setCollectorText(buildCollectorText(next))
    setTechText(buildTechText(next))
    setRemoteConflict(false)
  }

  useEffect(() => {
    const remoteJson = JSON.stringify(data.settings)
    const baselineJson = JSON.stringify(syncedBaseline)
    if (remoteJson === baselineJson) {
      if (remoteConflict) setRemoteConflict(false)
      return
    }
    if (!dirty) {
      syncFromRemote(data.settings)
    } else {
      if (!pending) setConfirmOpen(false)
      setRemoteConflict(true)
    }
  }, [data.settings, syncedBaseline, dirty, remoteConflict, pending])

  return (
    <div className="max-w-[1156px] space-y-5">
      {/* Header */}
      <div className="max-lg:grid max-lg:grid-cols-[1fr_auto] max-lg:gap-2 flex items-center justify-between gap-4">
        <div className="max-lg:contents flex items-center gap-2.5 flex-wrap min-w-0">
          <h1 className="max-sm:text-[19px] text-[22px] sm:text-[26px] font-bold tracking-tight text-[#0F172A] leading-tight">
            System Settings &amp; Rates
          </h1>
          {diffs.length > 0 && (
            <span className="max-lg:justify-self-start inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309] text-[11.5px] font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-[#F59E0B]" />
              {diffs.length} unsaved
            </span>
          )}
        </div>
        <div className="max-lg:contents flex items-center gap-2.5 shrink-0">
          {dirty && (
            <button
              type="button"
              onClick={() => syncFromRemote(data.settings)}
              className="max-lg:h-8 max-lg:px-2.5 max-lg:py-0 max-lg:text-xs shrink-0 whitespace-nowrap max-lg:row-start-2 max-lg:col-start-2 max-lg:justify-self-end h-10 px-4 rounded-xl border border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC] text-[13px] font-medium"
            >
              Discard
            </button>
          )}
          <button
            type="button"
            disabled={!canPublish}
            onClick={() => setConfirmOpen(true)}
            className={`max-lg:h-8 max-lg:px-2.5 max-lg:py-0 max-lg:text-xs shrink-0 whitespace-nowrap max-lg:col-start-2 max-lg:row-start-1 max-lg:gap-1 h-10 px-5 rounded-xl text-[13px] font-semibold transition-all inline-flex items-center gap-2 ${
              canPublish
                ? 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-white'
                : 'bg-[#E2E8F0]/80 text-[#94A3B8] cursor-not-allowed'
            }`}
          >
            <ArrowRight className="hidden sm:block w-4 h-4" />
            Publish Rates
          </button>
        </div>
      </div>

      {remoteConflict && (
        <div
          role="alert"
          className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-[13px] text-amber-950 flex flex-wrap items-center justify-between gap-2"
        >
          <span>
            <strong>Remote settings changed</strong> while you have unsaved edits. Your local draft is preserved.
          </span>
          {merged && <button type="button" onClick={() => syncFromRemote(merged)}
            className="h-8 px-3 rounded-lg border border-amber-300 bg-white text-xs">Review merged changes</button>}
          <button
            type="button"
            onClick={() => syncFromRemote(data.settings)}
            className="h-8 px-3 rounded-lg border border-amber-300 bg-white hover:bg-amber-100 text-[12px] font-semibold text-amber-900"
          >
            Load Latest Remote
          </button>
        </div>
      )}

      {/* CO2 Factor Reference Strip */}
      <aside className="flex items-center justify-between gap-2 text-xs whitespace-nowrap">
        <span className="inline-flex items-center gap-1.5 font-medium text-[#475569] tabular-nums">
          <Lock className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
          <span className="max-sm:sr-only">Locked CO₂ factor</span>
          <strong className="text-[#0F172A]">{CO2_FACTOR} kg CO₂/kg</strong>
        </span>
        <button
          type="button"
          onClick={() => go?.('Environmental Impact')}
          className="inline-flex items-center gap-1 text-[12px] font-medium text-[#1D4ED8] hover:underline shrink-0"
        >
          <span>Environmental Impact</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </aside>

      {/* CARD 1: USER ECO-POINT RATES */}
      <section className="bg-white rounded-2xl border border-[#E2E8F0] shadow-card overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-[#F1F5F9] flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#ECFDF5] border border-[#D1FAE5] flex items-center justify-center text-[#059669] shrink-0">
            <User className="w-[18px] h-[18px]" />
          </div>
          <h2 className="text-[15px] font-semibold text-[#0F172A]">User Eco-Point Rates</h2>
        </div>
        <div className="px-5 sm:px-6 py-5 grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          {(
            [
              { label: 'Direct Reuse', key: 'directReuse', dot: 'bg-[#2563EB]' },
              { label: 'Repaired to Reuse', key: 'repairedToReuse', dot: 'bg-[#10B981]' },
              { label: 'Recycled', key: 'recycled', dot: 'bg-[#F59E0B]' },
            ] as const
          ).map(({ label, key, dot }) => (
            <div key={key}>
              <label className="flex items-center text-[12.5px] font-medium text-[#334155] mb-1.5">
                <span className={`w-2 h-2 rounded-full ${dot} mr-2`} />
                {label}
              </label>
              <div
                className={`flex items-center h-10 rounded-xl border bg-[#F8FAFC] focus-within:bg-white ${
                  parsePositiveInt(ecoText[key]) === null
                    ? 'border-red-400 focus-within:border-red-500'
                    : 'border-[#E2E8F0] focus-within:border-[#2563EB]'
                }`}
              >
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={ecoText[key]}
                  onChange={(e) => {
                    const raw = e.target.value
                    setEcoText((prev) => ({ ...prev, [key]: raw }))
                    const parsed = parsePositiveInt(raw)
                    if (parsed !== null) {
                      setDraft((prev) => ({ ...prev, eco: { ...prev.eco, [key]: parsed } }))
                    }
                  }}
                  onBlur={() => {
                    const parsed = parsePositiveInt(ecoText[key])
                    if (parsed !== null) {
                      setEcoText((prev) => ({ ...prev, [key]: String(parsed) }))
                    }
                  }}
                  className="w-full px-3.5 text-[14px] font-semibold text-[#0F172A] tabular-nums bg-transparent outline-none"
                />
                <span className="pr-3.5 text-[11.5px] font-medium text-[#94A3B8]">pts/kg</span>
              </div>
              {parsePositiveInt(ecoText[key]) === null && (
                <p className="mt-1 text-[11.5px] font-medium text-[#B91C1C]">
                  Enter a positive integer (&ge; 1).
                </p>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* CARD 2: COLLECTOR DUTY RULES */}
      <section className="bg-white rounded-2xl border border-[#E2E8F0] shadow-card overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-[#F1F5F9] flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] flex items-center justify-center text-[#2563EB] shrink-0">
            <CalendarCheck className="w-[18px] h-[18px]" />
          </div>
          <h2 className="text-[15px] font-semibold text-[#0F172A]">Collector Duty Rules</h2>
        </div>
        <div className="px-5 sm:px-6 py-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {[
            { label: 'First Slot', key: 'first' as const, unit: 'pts' },
            { label: 'Extra Slot', key: 'extra' as const, unit: 'pts' },
            { label: 'No-Show Stake Loss', key: 'stakeLoss' as const, unit: 'pts' },
            { label: 'Weekly Miss Penalty', key: 'miss' as const, unit: 'pts' },
            { label: 'Collector Grace Days', key: 'collectorGraceDays' as const, unit: 'days' },
          ].map(({ label, key, unit }) => {
            const invalid = parseNonNegInt(collectorText[key]) === null
            return (
              <div key={key}>
                <label className="block text-[12.5px] font-medium text-[#334155] mb-1.5">
                  {label}
                </label>
                <div
                  className={`flex items-center h-10 rounded-xl border bg-[#F8FAFC] focus-within:bg-white ${
                    invalid
                      ? 'border-red-400 focus-within:border-red-500'
                      : 'border-[#E2E8F0] focus-within:border-[#2563EB]'
                  }`}
                >
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={collectorText[key]}
                    onChange={(e) => {
                      const raw = e.target.value
                      setCollectorText((prev) => ({ ...prev, [key]: raw }))
                      const parsed = parseNonNegInt(raw)
                      if (parsed !== null) {
                        setDraft((prev) => ({ ...prev, [key]: parsed }))
                      }
                    }}
                    onBlur={() => {
                      const parsed = parseNonNegInt(collectorText[key])
                      if (parsed !== null) {
                        setCollectorText((prev) => ({ ...prev, [key]: String(parsed) }))
                      }
                    }}
                    className="w-full px-3 text-[14px] font-semibold text-[#0F172A] tabular-nums bg-transparent outline-none"
                  />
                  <span className="pr-3 text-[11.5px] font-medium text-[#94A3B8]">{unit}</span>
                </div>
                {invalid && (
                  <p className="mt-1 text-[11.5px] font-medium text-[#B91C1C]">
                    Enter a whole number (&ge; 0).
                  </p>
                )}
              </div>
            )
          })}
          <div>
            <label className="flex items-center gap-1.5 text-[12.5px] font-medium text-[#334155] mb-1.5">
              <Lock className="w-3.5 h-3.5 text-[#94A3B8]" />
              Weekly Claim Cap (Fixed)
            </label>
            <div className="flex items-center h-10 rounded-xl border border-[#E2E8F0] bg-[#F1F5F9] px-3 text-[12.5px] font-semibold text-[#475569]">
              min(3, floor(stake / 25))
            </div>
          </div>
        </div>
      </section>

      {/* CARD 3: TECHNICIAN OPS RATES & SLA HOURS */}
      <section className="bg-white rounded-2xl border border-[#E2E8F0] shadow-card overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-[#F1F5F9] flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] flex items-center justify-center text-[#B45309] shrink-0">
            <Wrench className="w-[18px] h-[18px]" />
          </div>
          <h2 className="text-[15px] font-semibold text-[#0F172A]">
            Technician Ops Rates &amp; SLA Hours
          </h2>
        </div>
        <div className="px-5 sm:px-6 py-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {(
            [
              { label: 'Repaired to Reuse', idx: 0, textKey: 'tech0' },
              { label: 'Direct Reuse', idx: 1, textKey: 'tech1' },
              { label: 'Recycle Split', idx: 2, textKey: 'tech2' },
            ] as const
          ).map(({ label, idx, textKey }) => {
            const invalid = parseNonNegInt(techText[textKey]) === null
            return (
              <div key={label}>
                <label className="block text-[12.5px] font-medium text-[#334155] mb-1.5">
                  {label}
                </label>
                <div
                  className={`flex items-center h-10 rounded-xl border bg-[#F8FAFC] focus-within:bg-white ${
                    invalid
                      ? 'border-red-400 focus-within:border-red-500'
                      : 'border-[#E2E8F0] focus-within:border-[#2563EB]'
                  }`}
                >
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={techText[textKey]}
                    onChange={(e) => {
                      const raw = e.target.value
                      setTechText((prev) => ({ ...prev, [textKey]: raw }))
                      const parsed = parseNonNegInt(raw)
                      if (parsed !== null) {
                        setDraft((prev) => {
                          const next = [...prev.tech] as [number, number, number]
                          next[idx] = parsed
                          return { ...prev, tech: next }
                        })
                      }
                    }}
                    onBlur={() => {
                      const parsed = parseNonNegInt(techText[textKey])
                      if (parsed !== null) {
                        setTechText((prev) => ({ ...prev, [textKey]: String(parsed) }))
                      }
                    }}
                    className="w-full px-3 text-[14px] font-semibold text-[#0F172A] tabular-nums bg-transparent outline-none"
                  />
                  <span className="pr-3 text-[11.5px] font-medium text-[#94A3B8]">pts/item</span>
                </div>
                {invalid && (
                  <p className="mt-1 text-[11.5px] font-medium text-[#B91C1C]">
                    Enter a whole number (&ge; 0).
                  </p>
                )}
              </div>
            )
          })}
          {(
            [
              { label: 'Normal SLA', key: 'normalHours' },
              { label: 'Hazardous SLA', key: 'hazardHours' },
            ] as const
          ).map(({ label, key }) => {
            const invalid = parsePositiveInt(techText[key]) === null
            return (
              <div key={key}>
                <label className="block text-[12.5px] font-medium text-[#334155] mb-1.5">
                  {label}
                </label>
                <div
                  className={`flex items-center h-10 rounded-xl border bg-[#F8FAFC] focus-within:bg-white ${
                    invalid
                      ? 'border-red-400 focus-within:border-red-500'
                      : 'border-[#E2E8F0] focus-within:border-[#2563EB]'
                  }`}
                >
                  <input
                    type="number"
                    min={1}
                    step={1}
                    value={techText[key]}
                    onChange={(e) => {
                      const raw = e.target.value
                      setTechText((prev) => ({ ...prev, [key]: raw }))
                      const parsed = parsePositiveInt(raw)
                      if (parsed !== null) {
                        setDraft((prev) => ({ ...prev, [key]: parsed }))
                      }
                    }}
                    onBlur={() => {
                      const parsed = parsePositiveInt(techText[key])
                      if (parsed !== null) {
                        setTechText((prev) => ({ ...prev, [key]: String(parsed) }))
                      }
                    }}
                    className="w-full px-3 text-[14px] font-semibold text-[#0F172A] tabular-nums bg-transparent outline-none"
                  />
                  <span className="pr-3 text-[11.5px] font-medium text-[#94A3B8]">hrs</span>
                </div>
                {invalid && (
                  <p className="mt-1 text-[11.5px] font-medium text-[#B91C1C]">
                    Enter a positive integer (&ge; 1).
                  </p>
                )}
              </div>
            )
          })}
        </div>
      </section>

      {/* CARD 4: AUTHORIZED 3RD-PARTY RECYCLERS */}
      <section className="bg-white rounded-2xl border border-[#E2E8F0] shadow-card overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-[#F1F5F9] flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[15px] font-semibold text-[#0F172A]">
            Authorized 3rd-Party Recyclers
          </h2>
          <span className="text-[12px] text-[#64748B] tabular-nums">
            {draft.recyclers.filter((r) => r.isActive).length} active
          </span>
        </div>
        <div className="px-5 sm:px-6 py-5 space-y-4">
          <div className="max-lg:space-y-0 max-lg:divide-y max-lg:divide-slate-200 space-y-2.5">
            {draft.recyclers.map((r, idx) => (
              <div
                key={r.id}
                className={`lg:rounded-xl lg:border lg:p-3.5 max-lg:py-3 max-lg:first:pt-0 max-lg:last:pb-0 grid max-lg:grid-cols-[minmax(0,1fr)_auto] max-lg:gap-2 lg:grid-cols-[100px_1fr_1fr_auto] gap-3 items-center ${
                  r.isActive ? 'border-[#E2E8F0] lg:bg-[#F8FAFC]' : 'border-slate-200 lg:bg-slate-100 opacity-70'
                }`}
              >
                <span className="max-lg:row-start-1 max-lg:col-start-1 lg:font-mono text-[12.5px] font-bold text-[#0F172A]">{r.id}</span>
                <input
                  type="text"
                  value={r.name}
                  onChange={(e) => {
                    const next = draft.recyclers.map((item, i) =>
                      i === idx ? { ...item, name: e.target.value } : item,
                    )
                    setDraft({ ...draft, recyclers: next })
                  }}
                  className="max-lg:row-start-2 max-lg:col-span-full max-lg:w-full min-w-0 h-9 px-3 rounded-lg border border-[#E2E8F0] bg-white text-[13px] font-medium text-[#0F172A]"
                  placeholder="Recycler name"
                />
                <input
                  type="text"
                  value={r.contact ?? ''}
                  onChange={(e) => {
                    const next = draft.recyclers.map((item, i) =>
                      i === idx ? { ...item, contact: e.target.value } : item,
                    )
                    setDraft({ ...draft, recyclers: next })
                  }}
                  className="max-lg:row-start-3 max-lg:col-span-full max-lg:w-full min-w-0 h-9 px-3 rounded-lg border border-[#E2E8F0] bg-white text-[13px] text-[#475569]"
                  placeholder="Registration or contact (required)"
                />
                <button
                  type="button"
                  onClick={() => {
                    const next = draft.recyclers.map((item, i) =>
                      i === idx ? { ...item, isActive: !item.isActive } : item,
                    )
                    setDraft({ ...draft, recyclers: next })
                  }}
                  className={`max-lg:row-start-1 max-lg:col-start-2 max-lg:justify-self-end max-lg:border-0 max-lg:bg-transparent max-lg:px-0 max-lg:h-7 max-lg:text-xs h-9 px-3 rounded-lg text-[12px] font-semibold border whitespace-nowrap ${
                    r.isActive
                      ? 'max-lg:text-red-600 max-lg:hover:text-red-700 border-red-200 bg-red-50 text-[#B91C1C]'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  }`}
                >
                  {r.isActive ? 'Deactivate' : 'Restore'}
                </button>
              </div>
            ))}
          </div>

          <div className="max-sm:grid max-sm:grid-cols-1 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2.5">
            <input
              type="text"
              value={newRecName}
              onChange={(e) => setNewRecName(e.target.value)}
              placeholder="New recycler name..."
              className="flex-1 min-w-[180px] h-9 px-3 rounded-lg border border-[#E2E8F0] bg-white text-[13px]"
            />
            <input
              type="text"
              value={newRecContact}
              onChange={(e) => setNewRecContact(e.target.value)}
              placeholder="Registration or contact (required)"
              className="flex-1 min-w-[160px] h-9 px-3 rounded-lg border border-[#E2E8F0] bg-white text-[13px]"
            />
            <button
              type="button"
              disabled={!newRecName.trim() || !newRecContact.trim() || draft.recyclers.some(r => r.id === 'REC-999')}
              onClick={() => {
                const maxNum = draft.recyclers.reduce(
                  (m, r) => Math.max(m, Number(r.id.replace('REC-', '')) || 0),
                  0,
                )
                const nextId = 'REC-' + String(maxNum + 1).padStart(3, '0')
                setDraft({
                  ...draft,
                  recyclers: [
                    ...draft.recyclers,
                    {
                      id: nextId,
                      name: newRecName.trim(),
                      contact: newRecContact.trim(),
                      isActive: true,
                    },
                  ],
                })
                setNewRecName('')
                setNewRecContact('')
              }}
              className="h-9 px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-500 text-white text-[12.5px] font-semibold"
            >
              + Add Recycler
            </button>
          </div>
        </div>
      </section>

      <section className="bg-white rounded-2xl border border-[#E2E8F0] shadow-card p-5 space-y-2.5">
        <div className="flex items-center gap-2">
          <Lock className="w-4 h-4 text-slate-400" />
          <h2 className="text-[15px] font-semibold text-[#0F172A]">Fixed Booth Schedule (Read-Only)</h2>
        </div>
        <div className="max-lg:border-0 max-lg:p-0 max-lg:bg-transparent rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-[13px] space-y-1.5">
          <div className="font-bold text-[#0F172A]">Atrium Booth A · Level 3 Atrium</div>
          <div className="text-[#475569]">Mon / Wed / Fri · 09:00–11:00 &amp; 15:00–17:00 MYT</div>
          <div className="text-[12px] text-[#64748B]">
            APCycle uses one fixed campus booth.
          </div>
        </div>
      </section>

      {/* Publish Diff Confirmation Modal */}
      {confirmOpen && (
        <CenteredModal
          dismissOnBackdrop={false}
          title="Publish System Settings"
          maxWidthCls="sm:max-w-[520px]"
          onRequestClose={() => setConfirmOpen(false)}
          footer={
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="min-h-11 h-auto px-3.5 py-2.5 leading-snug lg:min-h-10 lg:py-2 rounded-lg border border-[#E2E8F0] bg-white text-[13px] font-semibold text-[#0F172A]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={pending || !canPublish}
                onClick={async () => {
                  if (!canPublish) return
                  const ok = await run(() => api.admin.settings({settings: draft}), 'System settings published')
                  if (ok) {
                    const published = {...draft, version: draft.version + 1}
                    setDraft(published)
                    setSyncedBaseline(structuredClone(published))
                    setEcoText(buildEcoText(draft))
                    setCollectorText(buildCollectorText(draft))
                    setTechText(buildTechText(draft))
                    setRemoteConflict(false)
                    setConfirmOpen(false)
                  }
                }}
                className="min-h-11 h-auto px-3.5 py-2.5 leading-snug lg:min-h-10 lg:py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13px] font-semibold disabled:opacity-50"
              >
                Confirm &amp; Publish
              </button>
            </div>
          }
        >
          <p className="text-[13px] text-[#475569]">
            New rates apply only to future outcomes. Historical ledger entries stay unchanged.
          </p>
          <DialogSummaryCard title="Changes to publish" count={<>{diffs.length} change{diffs.length === 1 ? '' : 's'}</>}>
            {diffs.map((d) => d.label === 'Authorized Recyclers' ? (
              <div key={d.label} className="divide-y divide-slate-100 px-4 text-sm">
                {draft.recyclers.map(recycler => {
                  const before = syncedBaseline.recyclers.find(r => r.id === recycler.id)
                  const changes = [
                    !before && 'New recycler',
                    before && before.name !== recycler.name && `Name · ${before.name} → ${recycler.name}`,
                    before?.contact !== recycler.contact && `Contact · ${before ? before.contact + ' → ' : ''}${recycler.contact}`,
                    before?.isActive !== recycler.isActive && (before
                      ? recycler.isActive ? 'Inactive → Active' : 'Active → Inactive'
                      : recycler.isActive ? 'Active' : 'Inactive'),
                  ].filter(Boolean)
                  return changes.length > 0 && (
                    <div key={recycler.id} className="py-2 [overflow-wrap:anywhere]">
                      <strong>{recycler.name}</strong> <span className="font-mono text-xs text-slate-500">{recycler.id}</span>
                      {changes.map(change => <div key={String(change)}>{change}</div>)}
                    </div>
                  )
                })}
              </div>
            ) : (
              <DialogSummaryRow key={d.label} label={d.label} value={<>{d.before} → {d.after}</>} />
            ))}
          </DialogSummaryCard>
        </CenteredModal>
      )}
    </div>
  )
}
