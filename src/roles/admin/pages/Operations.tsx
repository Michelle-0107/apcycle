import { publicReference } from '@/lib/accountIdentity'
import { useAuthoritativeNow } from '@/shared/components/useAuthoritativeNow'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRightLeft,
  CheckSquare,
  Download,
  Lock,
  RotateCcw,
  Search,
  Square,
} from 'lucide-react'
import { api } from '@/services'
import { useWorkspace } from '@/state/AppContext'
import { myt, units } from '@/lib/format'
import type { Account, Audit, RecyclingBatch } from '@/types'
import { AdminBadge, AvatarCircle, EventPill, RoleLabel } from '../components/AdminBadges'
import { AdminDrawer } from '../components/AdminDrawer'
import { MATERIAL_META, mytDateParts } from '../components/adminMetrics'
import { LightboxModal } from '@/shared/components/uiHelpers'
import type { AdminNavPayload } from './DashboardPage'

type OpsTab = 'Tech Workload' | 'Recycling Batches' | 'Audit Logs'

const mytDateWithYear = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', {
    timeZone: 'Asia/Kuala_Lumpur',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })

const mytFull = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', {
    timeZone: 'Asia/Kuala_Lumpur',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })

export function Operations({
  initialTab,
  initialBatchId,
  go,
}: {
  initialTab?: OpsTab
  initialBatchId?: string
  go?: (page: string, payload?: AdminNavPayload) => void
}) {
  const now = useAuthoritativeNow()
  const { data, run, pending } = useWorkspace()
  const [tab, setTab] = useState<OpsTab>(initialTab ?? 'Tech Workload')
  const [holderFilter, setHolderFilter] = useState('ALL')
  const [stageFilter, setStageFilter] = useState('All')
  const [itemSearch, setItemSearch] = useState('')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [reassignOpen, setReassignOpen] = useState(false)
  const [reassignIds, setReassignIds] = useState<string[]>([])
  const [reassignTargetType, setReassignTargetType] = useState<'ITEM' | 'HANDOVER'>('ITEM')
  const [targetTechId, setTargetTechId] = useState('')
  const [reassignReason, setReassignReason] = useState('')

  const [batchDrawer, setBatchDrawer] = useState<RecyclingBatch | null>(null)
  const [verifiedCheck, setVerifiedCheck] = useState(false)

  const [auditSearch, setAuditSearch] = useState('')
  const [auditActorRole, setAuditActorRole] = useState('ALL')
  const [auditEvent, setAuditEvent] = useState('ALL')
  const [auditAccount, setAuditAccount] = useState('ALL')
  const [auditDate, setAuditDate] = useState('')
  const [auditDrawer, setAuditDrawer] = useState<Audit | null>(null)
  const [rejectionPhoto, setRejectionPhoto] = useState<{ title: string; subtitle: string; url: string } | null>(null)
  const consumedNavRef = useRef<string>('')

  useEffect(() => {
    const key = `${initialTab ?? ''}|${initialBatchId ?? ''}`
    if (!initialTab && !initialBatchId) return
    if (consumedNavRef.current === key) return
    if (initialBatchId) {
      const b = data.batches.find((x) => x.id === initialBatchId)
      if (!b) return
      if (initialTab) setTab(initialTab)
      setBatchDrawer(b)
      setVerifiedCheck(false)
      consumedNavRef.current = key
      return
    }
    if (initialTab) {
      setTab(initialTab)
      consumedNavRef.current = key
    }
  }, [initialTab, initialBatchId, data.batches])

  const openTechItems = useMemo(
    () =>
      data.items.filter((i) =>
        ['INSPECTING', 'UNDER_REPAIR', 'AWAITING_BATCH'].includes(i.status),
      ),
    [data.items],
  )
  const activeTechs = data.accounts.filter((a) => a.role === 'TECHNICIAN' && a.status === 'ACTIVE')
  const allTechs = data.accounts.filter((a) => a.role === 'TECHNICIAN')
  const pendingBatchesCount = data.batches.filter((b) => b.status === 'PENDING_ADMIN').length
  const confirmedBatchesCount = data.batches.filter((b) => b.status === 'CONFIRMED').length

  const accById = (id: string | null) => data.accounts.find((a) => a.id === id)
  const accName = (id: string | null) =>
    id === 'SYSTEM' ? 'System' : accById(id)?.name ?? '—'

  const filteredItems = openTechItems.filter((i) => {
    if (holderFilter !== 'ALL' && i.ownerTechId !== holderFilter) return false
    if (stageFilter === 'Inspecting' && i.status !== 'INSPECTING') return false
    if (stageFilter === 'Under Repair' && i.status !== 'UNDER_REPAIR') return false
    if (stageFilter === 'Awaiting Batch' && i.status !== 'AWAITING_BATCH') return false
    const q = itemSearch.trim().toLowerCase()
    if (q && !`${i.id} ${i.model} ${i.category}`.toLowerCase().includes(q)) return false
    return true
  })

  const toggleItem = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    )
  }

  const openReassign = (ids: string[]) => {
    const eligible = ids.filter((id) => {
      const it = openTechItems.find((x) => x.id === id)
      return it && !it.batchId
    })
    if (!eligible.length) return
    const owners = new Set(
      eligible
        .map((id) => openTechItems.find((x) => x.id === id)?.ownerTechId)
        .filter((x): x is string => Boolean(x)),
    )
    const candidates = activeTechs.filter((t) => !owners.has(t.id))
    setReassignTargetType('ITEM')
    setReassignIds(eligible)
    setTargetTechId(candidates[0]?.id ?? '')
    setReassignReason('')
    setReassignOpen(true)
  }

  const awaitingHandovers = data.handovers.filter((h) => h.status === 'AWAITING')

  const openHandoverReassign = (handoverId: string, currentTechId: string) => {
    const candidates = activeTechs.filter((t) => t.id !== currentTechId)
    setReassignTargetType('HANDOVER')
    setReassignIds([handoverId])
    setTargetTechId(candidates[0]?.id ?? '')
    setReassignReason('')
    setReassignOpen(true)
  }

  const reassignCurrentOwners = useMemo(() => {
    if (reassignTargetType === 'HANDOVER') {
      const h = data.handovers.find((x) => x.id === reassignIds[0])
      return new Set(h ? [h.assignedTechId] : [])
    }
    return new Set(
      reassignIds
        .map((id) => data.items.find((x) => x.id === id)?.ownerTechId)
        .filter((x): x is string => Boolean(x)),
    )
  }, [reassignTargetType, reassignIds, data.handovers, data.items])

  const reassignCandidates = activeTechs.filter((t) => !reassignCurrentOwners.has(t.id))
  const reassignHasTier2 =
    reassignTargetType === 'ITEM' &&
    reassignIds.some((id) => {
      const st = data.items.find((x) => x.id === id)?.status
      return st === 'INSPECTING' || st === 'UNDER_REPAIR'
    })
  const reassignHasTier3 =
    reassignTargetType === 'ITEM' &&
    reassignIds.some((id) => data.items.find((x) => x.id === id)?.status === 'AWAITING_BATCH')
  const reassignLockedSelected =
    reassignTargetType === 'ITEM' &&
    reassignIds.some((id) => Boolean(data.items.find((x) => x.id === id)?.batchId))

  const batchItems = (b: RecyclingBatch) => b.itemSnapshots ?? []

  const batchWeight = (b: RecyclingBatch) => b.totalWeightKg

  const batchRecyclerName = (b: RecyclingBatch & { recyclerName?: string }) =>
    b.recyclerSnapshot?.name ?? b.recyclerName ?? 'Unknown recycler'

  const uniqueEvents = Array.from(new Set(data.auditLogs.map((l) => l.action))).sort()

  const filteredAudit = data.auditLogs
    .map(l => ({ ...l, ref: publicReference(l.ref, data.accounts), detail: publicReference(l.detail, data.accounts) }))
    .filter((l) => {
      if (auditEvent !== 'ALL' && l.action !== auditEvent) return false
      if (auditAccount !== 'ALL' && l.actor !== auditAccount && l.beneficiary !== auditAccount) {
        return false
      }
      if (auditDate && mytDateParts(l.at).ymd !== auditDate) return false
      if (auditActorRole !== 'ALL') {
        const role = l.actor === 'SYSTEM' ? 'SYSTEM' : accById(l.actor)?.role ?? 'OTHER'
        if (role !== auditActorRole) return false
      }
      const q = auditSearch.trim().toLowerCase()
      if (
        q &&
        !`${l.id} ${l.ref} ${l.action} ${l.detail} ${accName(l.actor)}`.toLowerCase().includes(q)
      )
        return false
      return true
    })
    .slice()
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || b.id.localeCompare(a.id))

  const groupedAudit: { label: string; rows: Audit[] }[] = []
  for (const row of filteredAudit) {
    const d = mytDateWithYear(row.at)
    let g = groupedAudit.find((x) => x.label === d)
    if (!g) {
      g = { label: d, rows: [] }
      groupedAudit.push(g)
    }
    g.rows.push(row)
  }

  const exportCsv = () => {
    const header = ['Log ID', 'Time (MYT)', 'ISO Timestamp', 'Actor', 'Action', 'Ref', 'Detail']
    const lines = [
      header.join(','),
      ...filteredAudit.map((l) =>
        [l.id, mytFull(l.at), l.at, accName(l.actor), l.action, l.ref, l.detail]
          .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
          .join(','),
      ),
    ]
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'apcycle-audit-logs.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const tabs: { name: OpsTab; badge: string | number }[] = [
    { name: 'Tech Workload', badge: openTechItems.length + awaitingHandovers.length },
    {
      name: 'Recycling Batches',
      badge: pendingBatchesCount > 0 ? `${pendingBatchesCount} pending` : data.batches.length,
    },
    { name: 'Audit Logs', badge: data.auditLogs.length },
  ]

  const eligibleSelected = selectedIds.filter((id) => {
    const it = openTechItems.find((x) => x.id === id)
    return it && !it.batchId
  })

  return (
    <div className="space-y-5 max-w-[1156px]">
      <h1 className="text-[24px] sm:text-[30px]/[38px] font-bold text-[#0F172A] tracking-[-0.02em]">
        Operations &amp; Audits
      </h1>

      <div role="tablist" className="inline-flex flex-wrap items-center gap-1 p-1 rounded-[10px] bg-[#F1F5F9] border border-[#E2E8F0]">
        {tabs.map((t) => {
          const active = tab === t.name
          return (
            <button
              key={t.name}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.name)}
              className={`px-4 py-2 rounded-[7px] text-[13px] font-semibold transition inline-flex items-center gap-2 whitespace-nowrap ${
                active
                  ? 'bg-white text-[#1D4ED8] border border-[#E2E8F0]'
                  : 'text-[#64748B] hover:text-[#0F172A] border border-transparent'
              }`}
            >
              <span>{t.name}</span>
              <span
                className={`px-1.5 py-0.5 rounded text-[11px] font-bold tabular-nums ${
                  active ? 'bg-[#DBEAFE] text-[#1D4ED8]' : 'bg-slate-200 text-slate-600'
                }`}
              >
                {t.badge}
              </span>
            </button>
          )
        })}
      </div>

      {/* TAB 1: TECH WORKLOAD */}
      {tab === 'Tech Workload' && (
        <div className="space-y-4">
          {/* Tier 1: Awaiting Handovers (Whole-Handover Reassignment) */}
          {awaitingHandovers.length > 0 && (
            <section className="bg-white border border-amber-200 rounded-[14px] overflow-hidden">
              <div className="px-5 py-3.5 bg-amber-50/70 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[14.5px] font-bold text-[#0F172A]">
                    Tier 1 · Awaiting Handovers ({awaitingHandovers.length})
                  </h2>
                  <p className="text-[12px] text-amber-900">
                    Whole-handover reassignment before Technician confirmation (SLA has not started).
                  </p>
                </div>
              </div>
              <div className="divide-y divide-[#E2E8F0]">
                {awaitingHandovers.map((h) => (
                  <div
                    key={h.id}
                    className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-[13.5px]"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <strong className="font-bold text-[#1D4ED8] tabular-nums">{h.id}</strong>
                        <AdminBadge value="HANDOVER_SUBMITTED" />
                        <span className="text-[12.5px] text-slate-600 tabular-nums">
                          {h.items.length} item{h.items.length === 1 ? '' : 's'}
                        </span>
                      </div>
                      <div className="text-[12px] text-[#64748B]">
                        From {accName(h.collectorId)} → Assigned to{' '}
                        <strong className="text-[#0F172A]">{accName(h.assignedTechId)}</strong> ·{' '}
                        {myt(h.submittedAt)}
                      </div>
                    </div>
                    {activeTechs.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => openHandoverReassign(h.id, h.assignedTechId)}
                        className="h-9 px-3.5 rounded-[8px] bg-[#DBEAFE] text-[#1D4ED8] text-[12.5px] font-semibold inline-flex items-center gap-1.5"
                      >
                        <ArrowRightLeft className="w-3.5 h-3.5" />
                        Reassign Handover
                      </button>
                    ) : (
                      <span className="text-[12px] text-[#64748B]">Single tech</span>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="bg-white border border-[#E2E8F0] rounded-[14px] overflow-hidden">
          <div className="p-4 sm:px-5 sm:py-4 space-y-3 border-b border-[#E2E8F0]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5 text-[13px]">
                <span className="text-[#64748B] font-medium">Holder:</span>
                <select
                  value={holderFilter}
                  onChange={(e) => setHolderFilter(e.target.value)}
                  className="h-9 rounded-[8px] border border-[#E2E8F0] bg-white px-3 text-[13px] font-semibold text-[#0F172A] tabular-nums"
                >
                  <option value="ALL">All Technicians · {openTechItems.length} Open</option>
                  {allTechs.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ·{' '}
                      {openTechItems.filter((i) => i.ownerTechId === t.id).length} Open Items
                    </option>
                  ))}
                </select>
                <span className="text-[#64748B] tabular-nums">
                  · Active techs: <strong className="text-[#0F172A]">{activeTechs.length}</strong>
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {activeTechs.length > 1 ? (
                  <button
                    type="button"
                    disabled={eligibleSelected.length === 0}
                    onClick={() => openReassign(eligibleSelected)}
                    className="h-9 px-3.5 rounded-[8px] bg-[#DBEAFE] text-[#1D4ED8] text-[13px] font-semibold inline-flex items-center gap-1.5 tabular-nums disabled:opacity-45"
                  >
                    <ArrowRightLeft className="w-3.5 h-3.5" />
                    Reassign Selected ({eligibleSelected.length})
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => go?.('Accounts & Moderation')}
                    className="h-9 px-3.5 rounded-[8px] bg-[#FEF9C3] border border-[#FACC15] text-[#854D0E] text-[13px] font-semibold inline-flex items-center gap-1.5"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    Activate 2nd Tech to Reassign
                  </button>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {['All', 'Inspecting', 'Under Repair', 'Awaiting Batch'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStageFilter(st)}
                    className={`px-3 py-1.5 rounded-[8px] text-[12.5px] font-semibold transition ${
                      stageFilter === st
                        ? 'bg-[#DBEAFE] text-[#1D4ED8]'
                        : 'bg-[#F1F5F9] text-[#334155] hover:bg-slate-200'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
              <div className="relative w-full sm:w-[228px] shrink-0">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B] pointer-events-none" />
                <input
                  type="text"
                  value={itemSearch}
                  onChange={(e) => setItemSearch(e.target.value)}
                  placeholder="Search item ID or model..."
                  className="w-full h-9 pl-9 pr-3 rounded-[8px] border border-[#E2E8F0] bg-white text-[13px] text-[#0F172A] outline-none"
                />
              </div>
            </div>
          </div>

          {filteredItems.length === 0 ? (
            <div className="p-10 text-center text-[14px] text-[#64748B]">
              No open workbench items match this filter.
            </div>
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {filteredItems.map((item) => {
                const locked = Boolean(item.batchId)
                const checked = !locked && selectedIds.includes(item.id)
                const overdue =
                  !item.slaEvaluated && ['INSPECTING', 'UNDER_REPAIR'].includes(item.status) &&
                  item.slaDueAt !== null && Date.parse(item.slaDueAt) < now
                return (
                  <div
                    key={item.id}
                    className={`px-4 sm:px-5 py-3.5 flex flex-wrap items-center gap-3 text-[13.5px] transition ${
                      locked
                        ? 'bg-slate-50/70'
                        : checked
                          ? 'bg-blue-50/40'
                          : 'hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <button
                      type="button"
                      disabled={locked}
                      onClick={() => toggleItem(item.id)}
                      className={`shrink-0 ${
                        locked
                          ? 'text-slate-400 cursor-not-allowed'
                          : checked
                            ? 'text-[#1D4ED8]'
                            : 'text-[#94A3B8] hover:text-[#0F172A]'
                      }`}
                      aria-label={`Select ${item.id}`}
                    >
                      {locked ? (
                        <Lock className="w-4 h-4" />
                      ) : checked ? (
                        <CheckSquare className="w-4 h-4" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>
                    <span className="w-[100px] font-semibold text-[#1D4ED8] tabular-nums shrink-0">
                      {item.id}
                    </span>
                    <div className="flex-1 min-w-[160px] font-semibold text-[#0F172A] truncate">
                      {item.model}
                    </div>
                    <div className="shrink-0">
                      <AdminBadge value={item.status} />
                    </div>
                    <div className="w-[120px] text-[12.5px] font-medium shrink-0">
                      {item.isHazardous ? (
                        <span className="text-[#B91C1C] font-semibold">Hazardous</span>
                      ) : (
                        <span className="text-[#64748B]">{item.category}</span>
                      )}
                    </div>
                    <div
                      className={`w-[110px] text-[12.5px] font-medium tabular-nums shrink-0 ${
                        overdue ? 'text-[#B91C1C] font-bold' : 'text-[#475569]'
                      }`}
                    >
                      {locked ? (
                        <button
                          type="button"
                          onClick={() => {
                            const b = data.batches.find((x) => x.id === item.batchId)
                            if (b) {
                              setTab('Recycling Batches')
                              setBatchDrawer(b)
                              setVerifiedCheck(false)
                            }
                          }}
                          className="text-[#1D4ED8] hover:underline font-semibold"
                        >
                          {item.batchId}
                        </button>
                      ) : overdue ? (
                        'SLA Overdue'
                      ) : (
                        <>
                          {accName(item.ownerTechId)}
                          {item.slaEvaluated && item.slaOutcome && (
                            <div>{item.slaOutcome === 'ON_TIME' ? 'On Time' : 'Overdue'}</div>
                          )}
                        </>
                      )}
                    </div>
                    <div className="w-[90px] text-right shrink-0">
                      {locked ? (
                        <span className="text-[12px] font-medium text-[#94A3B8]">Locked</span>
                      ) : activeTechs.length > 1 ? (
                        <button
                          type="button"
                          onClick={() => openReassign([item.id])}
                          className="text-[13px] font-semibold text-[#1D4ED8] hover:underline"
                        >
                          Reassign ›
                        </button>
                      ) : (
                        <span className="text-[12px] text-[#64748B]">Single tech</span>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>
        </div>
      )}

      {/* TAB 2: RECYCLING BATCHES (v3: sole Confirm Recycle, 5 materials, E-Receipt) */}
      {tab === 'Recycling Batches' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-white border border-[#E2E8F0] rounded-[12px] p-4">
              <div className="text-[12px] font-medium text-[#64748B]">Pending Review</div>
              <div className="text-[24px] font-bold text-[#0F172A] tabular-nums mt-0.5">
                {pendingBatchesCount}
              </div>
            </div>
            <div className="bg-white border border-[#E2E8F0] rounded-[12px] p-4">
              <div className="text-[12px] font-medium text-[#64748B]">Confirmed</div>
              <div className="text-[24px] font-bold text-[#0F172A] tabular-nums mt-0.5">
                {confirmedBatchesCount}
              </div>
            </div>
            <div className="bg-white border border-[#E2E8F0] rounded-[12px] p-4">
              <div className="text-[12px] font-medium text-[#64748B]">Total Batch Weight</div>
              <div className="text-[24px] font-bold text-[#0F172A] tabular-nums mt-0.5">
                {(data.batches.reduce((s, b) => s + units(batchWeight(b)), 0) / 100).toFixed(2)} kg
              </div>
            </div>
          </div>

          <section className="bg-white border border-[#E2E8F0] rounded-[12px] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[12px] font-semibold text-[#475569]">
                    <th className="py-3 px-6">Batch ID</th>
                    <th className="py-3 px-4">Recycler</th>
                    <th className="py-3 px-4">Items</th>
                    <th className="py-3 px-4">Auto Weight</th>
                    <th className="py-3 px-4">E-Receipt</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-6 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-[13.5px]">
                  {data.batches.map((b) => (
                    <tr key={b.id} className="hover:bg-[#F8FAFC] transition">
                      <td className="py-4 px-6 font-bold text-[#0F172A] tabular-nums">{b.id}</td>
                      <td className="py-4 px-4 text-[#334155]">
                        {batchRecyclerName(b)}
                      </td>
                      <td className="py-4 px-4 tabular-nums">{b.items.length}</td>
                      <td className="py-4 px-4 font-semibold text-[#0F172A] tabular-nums">
                        {batchWeight(b).toFixed(2)} kg
                      </td>
                      <td className="py-4 px-4 font-medium text-[#1D4ED8] tabular-nums">
                        {b.receipt.id}
                      </td>
                      <td className="py-4 px-4">
                        <AdminBadge value={b.status} />
                      </td>
                      <td className="py-4 px-6 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setBatchDrawer(b)
                            setVerifiedCheck(false)
                          }}
                          className={`h-9 px-3.5 rounded-[8px] text-[13px] font-semibold ${
                            b.status === 'PENDING_ADMIN'
                              ? 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-white'
                              : 'border border-[#E2E8F0] bg-white hover:bg-[#F1F5F9] text-[#0F172A]'
                          }`}
                        >
                          {b.status === 'PENDING_ADMIN' ? 'Review Batch' : 'View Details'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: AUDIT LOGS + COL-15 REJECTIONS VIEWER */}
      {tab === 'Audit Logs' && (
        <div className="space-y-5">
        <section className="bg-white border border-[#E2E8F0] rounded-[12px] overflow-hidden">
          <div className="p-4 sm:px-6 border-b border-[#E2E8F0] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-[16px] font-bold text-[#0F172A]">Audit Logs</h2>
              </div>
              <button
                type="button"
                onClick={exportCsv}
                className="h-8 px-3 rounded-[8px] border border-[#E2E8F0] bg-white hover:bg-[#F1F5F9] text-[12px] font-semibold text-[#0F172A] inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B]" />
                <input
                  type="text"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="Search Log ID (LOG-xxxx), Record ID, or Name"
                  className="w-full h-9 pl-9 pr-3 rounded-[8px] border border-[#E2E8F0] text-[13px] text-[#0F172A] outline-none"
                />
              </div>
              <select
                value={auditActorRole}
                onChange={(e) => setAuditActorRole(e.target.value)}
                className="h-9 px-2.5 rounded-[8px] border border-[#E2E8F0] bg-white text-[12.5px] text-[#0F172A]"
              >
                <option value="ALL">Actor: All</option>
                <option value="ADMIN">Admin</option>
                <option value="TECHNICIAN">Technician</option>
                <option value="COLLECTOR">Collector</option>
                <option value="SYSTEM">System</option>
              </select>
              <select
                value={auditEvent}
                onChange={(e) => setAuditEvent(e.target.value)}
                className="h-9 px-2.5 rounded-[8px] border border-[#E2E8F0] bg-white text-[12.5px] text-[#0F172A]"
              >
                <option value="ALL">Event: All</option>
                {uniqueEvents.map((ev) => (
                  <option key={ev} value={ev}>
                    {ev.replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter audit logs by account"
                value={auditAccount}
                onChange={(e) => setAuditAccount(e.target.value)}
                className="h-9 px-2.5 rounded-[8px] border border-[#E2E8F0] bg-white text-[12.5px] text-[#0F172A]"
              >
                <option value="ALL">Account: All</option>
                {data.accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.accountCode})
                  </option>
                ))}
              </select>
              <input
                type="date"
                aria-label="Filter audit logs by date"
                value={auditDate}
                onChange={(e) => setAuditDate(e.target.value)}
                className="h-9 px-2.5 rounded-[8px] border border-[#E2E8F0] bg-white text-[12.5px] text-[#0F172A]"
              />
              <button
                type="button"
                onClick={() => {
                  setAuditSearch('')
                  setAuditActorRole('ALL')
                  setAuditEvent('ALL')
                  setAuditAccount('ALL')
                  setAuditDate('')
                }}
                className="h-9 px-3 rounded-[8px] border border-[#E2E8F0] bg-white hover:bg-[#F1F5F9] text-[12.5px] font-semibold text-[#0F172A] inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11.5px] font-bold text-[#64748B] uppercase">
                  <th className="py-3 px-6">Time (MYT)</th>
                  <th className="py-3 px-4">Actor</th>
                  <th className="py-3 px-4">Event</th>
                  <th className="py-3 px-4">Activity</th>
                  <th className="py-3 px-6 text-right">Record ID</th>
                </tr>
              </thead>
              <tbody className="text-[13.5px]">
                {groupedAudit.map((g) => (
                  <GroupRows key={g.label} label={g.label} rows={g.rows} accById={accById} accName={accName} onSelect={setAuditDrawer} />
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* COL-15 Non-E-Waste Rejection Evidence Viewer */}
        <section className="bg-white border border-[#E2E8F0] rounded-[12px] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[16px] font-bold text-[#0F172A]">COL-15 Rejections</h2>
              <p className="text-[12.5px] text-[#64748B]">
                Non-e-waste counter rejections with evidence photos (0 points, 0 strikes).
              </p>
            </div>
            <span className="text-[12.5px] font-semibold text-[#64748B] tabular-nums">
              {data.rejections.length} record{data.rejections.length === 1 ? '' : 's'}
            </span>
          </div>
          {data.rejections.length === 0 ? (
            <div className="p-10 text-center text-[14px] text-[#64748B]">
              No COL-15 rejections recorded.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[680px]">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[12px] font-semibold text-[#475569]">
                    <th className="py-3 px-5">Photo</th>
                    <th className="py-3 px-4">ID &amp; Time (MYT)</th>
                    <th className="py-3 px-4">Reason &amp; Notes</th>
                    <th className="py-3 px-4">Visitor</th>
                    <th className="py-3 px-5">Collector</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-[13px]">
                  {data.rejections.map((r) => (
                    <tr key={r.id} className="hover:bg-[#F8FAFC]">
                      <td className="py-3 px-5 w-20">
                        <button
                          type="button"
                          onClick={() =>
                            setRejectionPhoto({
                              title: `${r.id} · ${r.reason}`,
                              subtitle: r.notes,
                              url: r.photo,
                            })
                          }
                          className="w-14 h-12 rounded-md border border-slate-200 overflow-hidden bg-slate-100 block cursor-zoom-in"
                        >
                          <img
                            src={r.photo}
                            alt={`Rejection ${r.id}`}
                            className="w-full h-full object-cover"
                          />
                        </button>
                      </td>
                      <td className="py-3 px-4 tabular-nums">
                        <div className="font-bold text-[#B91C1C]">{r.id}</div>
                        <div className="text-[12px] text-[#64748B]">{myt(r.createdAt)}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#0F172A]">{r.reason}</div>
                        <div className="text-[12px] text-[#475569] mt-0.5">{r.notes}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-[#0F172A]">
                          {r.donorUserId ? accName(r.donorUserId) : 'Anonymous Guest'}
                        </div>
                        <div className="text-[11.5px] text-[#64748B]">{r.visitorType} · {r.entrySource}</div>
                      </td>
                      <td className="py-3 px-5 font-medium text-[#334155]">
                        {accName(r.collectorId)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        </div>
      )}

      {/* Reassign Custody Drawer */}
      <AdminDrawer
        open={reassignOpen}
        onClose={() => setReassignOpen(false)}
        title={
          reassignTargetType === 'HANDOVER'
            ? 'Tier 1 · Reassign Handover'
            : 'Reassign Technician Custody'
        }
        subtitle={
          reassignTargetType === 'HANDOVER'
            ? `Transferring awaiting handover ${reassignIds[0] ?? ''}`
            : `Transferring ${reassignIds.length} eligible item(s)`
        }
        footer={
          <>
            <button
              type="button"
              onClick={() => setReassignOpen(false)}
              className="h-[42px] px-4 rounded-[8px] border border-[#E2E8F0] bg-white text-[13.5px] font-semibold text-[#0F172A]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={
                pending ||
                reassignLockedSelected ||
                reassignCandidates.length === 0 ||
                !targetTechId ||
                !reassignCandidates.some((t) => t.id === targetTechId) ||
                !reassignReason.trim()
              }
              onClick={() =>
                run(async () => {
                  await api.admin.reassign({
                    ids: reassignIds,
                    targetType: reassignTargetType,
                    techId: targetTechId,
                    reason: reassignReason.trim(),
                  })
                  setSelectedIds([])
                  setReassignReason('')
                  setReassignOpen(false)
                }, reassignTargetType === 'HANDOVER' ? `Reassigned handover ${reassignIds[0]}` : `Reassigned ${reassignIds.length} item(s)`)
              }
              className="h-[42px] px-5 rounded-[8px] bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13.5px] font-semibold disabled:opacity-50"
            >
              Confirm Reassignment
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {reassignTargetType === 'HANDOVER' && (
            <div className="rounded-[10px] border border-amber-200 bg-amber-50 p-3 text-[12.5px] text-amber-950">
              Tier 1 whole-handover reassignment transfers the full awaiting handover before receipt. SLA has not started.
            </div>
          )}
          {reassignHasTier2 && (
            <div className="rounded-[10px] border border-blue-200 bg-blue-50 p-3 text-[12.5px] text-blue-950">
              Tier 2 (Inspecting / Under Repair): existing progress is preserved and SLA is recalculated for the new owner.
            </div>
          )}
          {reassignHasTier3 && (
            <div className="rounded-[10px] border border-slate-200 bg-slate-50 p-3 text-[12.5px] text-slate-700">
              Tier 3 (Unlocked Awaiting Batch): SLA and points are NOT recalculated.
            </div>
          )}
          <div>
            <div className="text-[13px] font-bold text-[#0F172A] mb-1.5 tabular-nums">
              {reassignTargetType === 'HANDOVER' ? 'Handover' : `Eligible Items (${reassignIds.length})`}
            </div>
            <div className="flex flex-wrap gap-1.5 p-3 rounded-[10px] bg-[#F8FAFC] border border-[#E2E8F0]">
              {reassignIds.map((id) => (
                <span
                  key={id}
                  className="px-2 py-0.5 rounded bg-white border border-[#E2E8F0] text-[12px] font-semibold text-[#0F172A] tabular-nums"
                >
                  {id}
                </span>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-[13px] font-bold text-[#0F172A] mb-1.5">
              Receiving Unified Technician
            </label>
            <select
              value={targetTechId}
              onChange={(e) => setTargetTechId(e.target.value)}
              disabled={reassignCandidates.length === 0}
              className="w-full h-[44px] rounded-[8px] border border-[#64748B] bg-white px-3 text-[14px] text-[#0F172A] disabled:bg-slate-100"
            >
              {reassignCandidates.length === 0 ? (
                <option value="">No eligible active Technician available</option>
              ) : (
                reassignCandidates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.accountCode})
                  </option>
                ))
              )}
            </select>
          </div>
          <div>
            <label className="block text-[13px] font-bold text-[#0F172A] mb-1.5">
              Mandatory Reason <span className="text-red-600">*</span>
            </label>
            <textarea
              rows={2}
              value={reassignReason}
              onChange={(e) => setReassignReason(e.target.value)}
              placeholder="Explain why custody is being reassigned..."
              className="w-full rounded-[8px] border border-[#64748B] bg-white px-3 py-2 text-[13px] text-[#0F172A]"
            />
          </div>
        </div>
      </AdminDrawer>

      {/* Batch Detail Drawer (v1.2: sole Confirm Recycle action, 5 materials, E-Receipt) */}
      <AdminDrawer
        open={batchDrawer !== null}
        onClose={() => setBatchDrawer(null)}
        title="3rd-Party Batch Confirmation"
        subtitle={batchDrawer?.id}
        badge={batchDrawer ? <AdminBadge value={batchDrawer.status} /> : undefined}
        footer={
          batchDrawer?.status === 'PENDING_ADMIN' ? (
            <>
              <button
                type="button"
                onClick={() => setBatchDrawer(null)}
                className="h-[42px] px-4 rounded-[8px] border border-[#E2E8F0] bg-white text-[13.5px] font-semibold text-[#0F172A]"
              >
                Close
              </button>
              <button
                type="button"
                disabled={pending || !verifiedCheck || data.me.id === batchDrawer.techId}
                onClick={() =>
                  run(async () => {
                    await api.admin.confirm({
                      id: batchDrawer.id,
                      expectedRevision: batchDrawer.revision,
                      reviewedIds: batchItems(batchDrawer).map((i) => i.id),
                      reviewConfirmed: verifiedCheck,
                    })
                    setBatchDrawer(null)
                  }, `Batch ${batchDrawer.id} confirmed & locked as RECYCLED`)
                }
                className="h-[42px] px-5 rounded-[8px] bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13.5px] font-semibold disabled:opacity-45"
              >
                Confirm Recycle
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setBatchDrawer(null)}
              className="h-[42px] px-4 rounded-[8px] border border-[#E2E8F0] bg-white text-[13.5px] font-semibold text-[#0F172A]"
            >
              Close
            </button>
          )
        }
      >
        {batchDrawer && (() => {
          const items = batchItems(batchDrawer)
          const totalW = batchWeight(batchDrawer)
          const matTotals = batchDrawer.materialsTotal ?? {
            metalsKg: 0,
            pcbKg: 0,
            plasticsKg: 0,
            batteriesKg: 0,
            otherKg: 0,
            otherNote: null,
          }
          const snapshotNotes = Array.from(
            new Set(
              items
                .map((it) => it.materials?.otherNote)
                .filter((n): n is string => Boolean(n && n.trim())),
            ),
          )
          const otherNoteText =
            snapshotNotes.length > 0 ? snapshotNotes.join('; ') : matTotals.otherNote
          return (
            <div className="space-y-4">
              <div className="rounded-[10px] bg-[#F8FAFC] border border-[#E2E8F0] p-4 grid grid-cols-2 gap-3 text-[13px]">
                <div>
                  <div className="text-[11.5px] text-[#64748B]">Recycler</div>
                  <div className="font-bold text-[#0F172A] mt-0.5">
                    {batchRecyclerName(batchDrawer)}
                  </div>
                </div>
                <div>
                  <div className="text-[11.5px] text-[#64748B]">Submitted by</div>
                  <div className="font-semibold text-[#0F172A] mt-0.5">
                    {accName(batchDrawer.techId)}
                  </div>
                </div>
                <div>
                  <div className="text-[11.5px] text-[#64748B]">E-Receipt</div>
                  <div className="font-bold text-[#1D4ED8] mt-0.5 tabular-nums">
                    {batchDrawer.receipt.id}
                  </div>
                </div>
                <div>
                  <div className="text-[11.5px] text-[#64748B]">Created (MYT)</div>
                  <div className="font-medium text-[#0F172A] mt-0.5 tabular-nums">
                    {myt(batchDrawer.receipt.createdAt)}
                    {batchDrawer.status === 'CONFIRMED' && batchDrawer.confirmedAt && (
                      <div>Confirmed {mytFull(batchDrawer.confirmedAt)} MYT</div>
                    )}
                  </div>
                </div>
              </div>

              <div className="rounded-[10px] border border-[#E2E8F0] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-[12px] text-[#64748B]">Total Auto-Summed Weight</div>
                    <div className="text-[22px] font-bold text-[#0F172A] tabular-nums">
                      {totalW.toFixed(2)} kg
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#F1F5F9] border border-[#E2E8F0] text-[11.5px] font-semibold text-[#64748B]">
                    <Lock className="w-3 h-3" />
                    5-Material Split
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#E2E8F0]">
                  {MATERIAL_META.map((m) => (
                    <div
                      key={m.key}
                      className="flex justify-between px-2.5 py-1.5 rounded bg-[#F8FAFC] text-[12.5px]"
                    >
                      <span className="text-[#64748B]">{m.name}</span>
                      <span className="font-bold text-[#0F172A] tabular-nums">
                        {matTotals[m.key].toFixed(2)} kg
                      </span>
                    </div>
                  ))}
                </div>
                {otherNoteText && (
                  <div className="rounded-md bg-amber-50 border border-amber-200 px-3 py-2 text-[12px] text-amber-950">
                    <strong>Other note:</strong> {otherNoteText}
                  </div>
                )}
              </div>

              <div className="rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-2">
                <div className="text-[12.5px] font-bold text-[#0F172A]">
                  Linked Items Snapshot ({items.length})
                </div>
                {items.map((it) => (
                  <div
                    key={it.id}
                    className="rounded-md bg-white border border-[#E2E8F0] px-3 py-2 space-y-0.5 text-[12.5px]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#0F172A] tabular-nums">
                        {it.id} · {it.model}
                      </span>
                      <span className="text-[#475569] tabular-nums">
                        {(it.actualWeightKg ?? 0).toFixed(2)} kg
                      </span>
                    </div>
                    {it.materials?.otherNote && (
                      <div className="text-[11.5px] text-amber-800">
                        Other note: {it.materials.otherNote}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] p-3 flex items-center gap-3">
                <img
                  src={batchDrawer.handoverPhoto}
                  alt={`Handover proof ${batchDrawer.id}`}
                  className="w-16 h-12 rounded-md border border-[#E2E8F0] object-cover bg-white shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-[13px] font-bold text-[#0F172A] truncate">
                    {batchDrawer.receipt.id} · Handover Proof Attached
                  </div>
                  <div className="text-[11.5px] text-[#64748B]">
                    Verified stamp: {batchDrawer.receipt.stamp}
                  </div>
                </div>
              </div>

              {batchDrawer.status === 'CONFIRMED' ? (
                <div className="rounded-[10px] bg-[#DCFCE7] border border-[#86EFAC] p-4 text-[13px] text-[#15803D]">
                  <strong>Confirmed &amp; Locked:</strong> All linked items have transitioned to
                  RECYCLED.
                </div>
              ) : (
                <label className="flex items-start gap-2.5 p-3.5 rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={verifiedCheck}
                    onChange={(e) => setVerifiedCheck(e.target.checked)}
                    className="mt-0.5 w-4 h-4"
                  />
                  <span className="text-[12.5px] font-medium text-[#0F172A]">
                    I verified the handover photo, E-Receipt ({batchDrawer.receipt.id}), and
                    5-material weight totals.
                  </span>
                </label>
              )}
            </div>
          )
        })()}
      </AdminDrawer>

      {/* Audit Detail Drawer */}
      <AdminDrawer
        open={auditDrawer !== null}
        onClose={() => setAuditDrawer(null)}
        title="Audit Log Detail"
        subtitle={auditDrawer?.ref}
        footer={
          <button
            type="button"
            onClick={() => setAuditDrawer(null)}
            className="h-[42px] px-4 rounded-[8px] border border-[#E2E8F0] bg-white text-[13.5px] font-semibold text-[#0F172A]"
          >
            Close
          </button>
        }
      >
        {auditDrawer && (
          <div className="space-y-4">
            <div className="rounded-[10px] bg-[#F8FAFC] border border-[#E2E8F0] p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <EventPill action={auditDrawer.action} />
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#64748B]">
                  <Lock className="w-3 h-3" />
                  Immutable
                </span>
              </div>
              <div className="text-[13.5px] font-bold text-[#0F172A] tabular-nums">
                {mytFull(auditDrawer.at)} MYT
              </div>
              <div className="text-[11.5px] text-[#64748B] font-mono tabular-nums">
                ISO: {auditDrawer.at}
              </div>
              <div className="text-[12.5px] text-[#64748B] tabular-nums">
                Log ID: <strong className="text-[#0F172A]">{auditDrawer.id}</strong> · Record ID:{' '}
                <strong className="text-[#1D4ED8]">{auditDrawer.ref}</strong>
              </div>
            </div>
            <div className="rounded-[10px] border border-[#E2E8F0] p-4 space-y-2 text-[13px]">
              <div className="flex justify-between gap-2">
                <span className="text-[#64748B]">Actor</span>
                <span className="font-semibold text-[#0F172A]">{accName(auditDrawer.actor)}</span>
              </div>
              {auditDrawer.beneficiary && (
                <div className="flex justify-between gap-2 pt-2 border-t border-[#E2E8F0]">
                  <span className="text-[#64748B]">Beneficiary</span>
                  <span className="font-semibold text-[#0F172A]">
                    {accName(auditDrawer.beneficiary)}
                  </span>
                </div>
              )}
              {auditDrawer.delta !== undefined && (
                <div className="flex justify-between gap-2 pt-2 border-t border-[#E2E8F0]">
                  <span className="text-[#64748B]">Points Delta</span>
                  <span className="font-bold text-[#0F172A] tabular-nums">
                    {auditDrawer.delta > 0 ? '+' : ''}
                    {auditDrawer.delta} pts
                  </span>
                </div>
              )}
            </div>
            <div className="rounded-[10px] border border-[#E2E8F0] p-4 text-[13px] text-[#334155] leading-relaxed">
              {auditDrawer.detail || 'No additional description recorded.'}
            </div>
          </div>
        )}
      </AdminDrawer>
      {rejectionPhoto && (
        <LightboxModal
          media={{
            title: rejectionPhoto.title,
            subtitle: rejectionPhoto.subtitle,
            content: (
              <img
                src={rejectionPhoto.url}
                alt={rejectionPhoto.title}
                className="w-full max-h-[80vh] object-contain rounded-lg"
              />
            ),
          }}
          onClose={() => setRejectionPhoto(null)}
        />
      )}
    </div>
  )
}

function GroupRows({
  label,
  rows,
  accById,
  accName,
  onSelect,
}: {
  label: string
  rows: Audit[]
  accById: (id: string | null) => Account | undefined
  accName: (id: string | null) => string
  onSelect: (r: Audit) => void
}) {
  return (
    <>
      <tr className="bg-slate-50 border-y border-[#E2E8F0]">
        <td colSpan={5} className="py-2 px-6 text-[12px] font-bold text-[#64748B]">
          {label}
        </td>
      </tr>
      {rows.map((r, i) => {
        const actorObj = accById(r.actor)
        const role = r.actor === 'SYSTEM' ? 'SYSTEM' : actorObj?.role ?? 'SYSTEM'
        return (
          <tr
            key={r.id || r.at + r.ref + i}
            onClick={() => onSelect(r)}
            className="border-b border-[#E2E8F0] last:border-b-0 hover:bg-blue-50/40 cursor-pointer"
          >
            <td className="py-3.5 px-6 tabular-nums whitespace-nowrap text-[#334155]">
              <div>{myt(r.at).slice(-5)}</div>
              <div className="text-[11px] font-semibold text-[#64748B]">{r.id}</div>
            </td>
            <td className="py-3.5 px-4">
              <div className="flex items-center gap-2.5">
                <AvatarCircle name={accName(r.actor)} role={role} />
                <div>
                  <div className="font-semibold text-[#0F172A]">{accName(r.actor)}</div>
                  <div className="text-[11.5px] text-[#64748B]">
                    {r.actor === 'SYSTEM' ? 'Automated' : actorObj ? RoleLabel(actorObj.role, actorObj.email) : 'Account'}
                  </div>
                </div>
              </div>
            </td>
            <td className="py-3.5 px-4 whitespace-nowrap">
              <EventPill action={r.action} />
            </td>
            <td className="py-3.5 px-4 text-[#334155]">{r.detail || r.ref}</td>
            <td className="py-3.5 px-6 text-right whitespace-nowrap">
              <span className="px-2.5 py-0.5 rounded-[6px] bg-[#DBEAFE] text-[#1D4ED8] text-[12px] font-bold tabular-nums">
                {r.ref}
              </span>
            </td>
          </tr>
        )
      })}
    </>
  )
}
