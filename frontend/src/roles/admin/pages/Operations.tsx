import { SearchBox } from '@/shared/components/SearchBox'
import { BoundedSelect } from '@/shared/components/BoundedSelect'
import { displayText, shiftWindow } from '@/shared/components/referenceLabels'
import { campusUserLabel, publicReference } from '@/lib/accountIdentity'
import { useAuthoritativeNow } from '@/shared/components/useAuthoritativeNow'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRightLeft,
  CheckSquare,
  ChevronRight,
  Download,
  Lock,
  RotateCcw,
  Search,
  Square,
} from 'lucide-react'
import { api } from '@/services'
import { useWorkspace } from '@/state/AppContext'
import {
  DATA_WIPE_LABELS,
  formatMYTShort,
  getLiveSlaMeta,
  SlaText,
  SortedWeights,
  StageBadge,
  sumMaterialWeights,
} from '@/shared/components/BatchArtifacts'
import { day, kg, myt } from '@/lib/format'
import type { Account, Audit, RecyclingBatch } from '@/types'
import { AdminBadge } from '../components/AdminBadges'
import { AdminDrawer } from '../components/AdminDrawer'
import { MATERIAL_META, mytDateParts } from '../components/adminMetrics'
import { CopyIdButton } from '@/shared/components/CopyIdButton'
import { OverlaySheet } from '@/shared/components/OverlaySheet'
import { Pill } from '@/shared/components/Pill'
import { ItemPhoto, ItemThumbnail, LightboxModal } from '@/shared/components/uiHelpers'
import { SIZE_TIER_SHORT_LABELS } from '@/shared/components/DeviceFields'
import { EVENT_LABELS, CATEGORY_LABELS, VISITOR_LABELS, REJECTION_LABELS, humanizeUiEnums } from '@/shared/components/formatLabels'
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
  const [batchFilter, setBatchFilter] = useState<'ALL' | 'PENDING_ADMIN' | 'CONFIRMED'>('ALL')

  const [auditSearch, setAuditSearch] = useState('')
  const [auditActorRole, setAuditActorRole] = useState('ALL')
  const [auditEvent, setAuditEvent] = useState('ALL')
  const [auditAccount, setAuditAccount] = useState('ALL')
  const [auditDate, setAuditDate] = useState('')
  const [auditDrawer, setAuditDrawer] = useState<Audit | null>(null)
  const [rejectionPhoto, setRejectionPhoto] = useState<{ title: string; subtitle: string; url: string } | null>(null)
  const [itemDrawerId, setItemDrawerId] = useState<string | null>(null)
  const [handoverDrawerId, setHandoverDrawerId] = useState<string | null>(null)
  const [itemReturnHandoverId, setItemReturnHandoverId] = useState<string | null>(null)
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
        i.ownerTechId !== null && ['INSPECTING', 'UNDER_REPAIR', 'AWAITING_BATCH'].includes(i.status),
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

  const unlockedTechItems = useMemo(
    () => openTechItems.filter((i) => !i.batchId),
    [openTechItems],
  )
  const pendingBatches = useMemo(
    () =>
      data.batches
        .filter((b) => b.status === 'PENDING_ADMIN')
        .slice()
        .sort((a, b) => a.id.localeCompare(b.id)),
    [data.batches],
  )
  const pendingBatchRows = useMemo(() => {
    const grouped = new Map<string, typeof openTechItems>()
    for (const item of openTechItems) {
      if (item.status === 'AWAITING_BATCH' && item.batchId) {
        const list = grouped.get(item.batchId)
        if (list) list.push(item)
        else grouped.set(item.batchId, [item])
      }
    }
    return pendingBatches.map((batch) => {
      const liveMembers = (grouped.get(batch.id) ?? []).slice().sort((a, b) => a.id.localeCompare(b.id))
      const memberSnapshots = (batch.itemSnapshots ?? []).slice().sort((a, b) => a.id.localeCompare(b.id))
      const members = liveMembers.length ? liveMembers : memberSnapshots
      const memberIds = members.length
        ? members.map((m) => m.id)
        : batch.items.slice().sort((a, b) => a.localeCompare(b))
      const categories = [...new Set(members.map((m) => CATEGORY_LABELS[m.category]))]
      const models = members.map((m) => m.model)
      const hasHazardous = members.some((m) => m.isHazardous)
      const categorySummary =
        categories.length > 2
          ? `${categories.slice(0, 2).join(', ')} +${categories.length - 2}`
          : categories.join(', ')
      const idsSummary =
        memberIds.length > 3
          ? `${memberIds.slice(0, 3).join(', ')} +${memberIds.length - 3} more`
          : memberIds.join(', ')
      return {
        batch,
        holderTechId: batch.techId,
        count: memberIds.length,
        categories,
        categorySummary,
        memberIds,
        idsSummary,
        models,
        hasHazardous,
      }
    })
  }, [openTechItems, pendingBatches])

  const itemDrawer = itemDrawerId ? data.items.find((x) => x.id === itemDrawerId) ?? null : null
  const handoverDrawer = handoverDrawerId ? data.handovers.find((x) => x.id === handoverDrawerId) ?? null : null

  const openBatchReview = (b: RecyclingBatch) => {
    setTab('Recycling Batches')
    setBatchDrawer(b)
    setVerifiedCheck(false)
  }

  const itemQuery = itemSearch.trim().toLowerCase()
  const filteredItems = unlockedTechItems
    .filter((i) => {
      if (stageFilter === 'Awaiting Handover') return false
      if (holderFilter !== 'ALL' && i.ownerTechId !== holderFilter) return false
      if (stageFilter === 'Inspecting' && i.status !== 'INSPECTING') return false
      if (stageFilter === 'Under Repair' && i.status !== 'UNDER_REPAIR') return false
      if (stageFilter === 'Awaiting Batch' && i.status !== 'AWAITING_BATCH') return false
      if (itemQuery && !`${i.id} ${i.model} ${CATEGORY_LABELS[i.category]} ${accName(i.ownerTechId)}`.toLowerCase().includes(itemQuery)) return false
      return true
    })
    .slice()
    .sort((a, b) => a.id.localeCompare(b.id))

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

  const awaitingHandovers = data.handovers
    .filter((h) => h.status === 'AWAITING')
    .slice()
    .sort((a, b) => a.id.localeCompare(b.id))

  const workloadCount = awaitingHandovers.length + pendingBatchRows.length + unlockedTechItems.length
  const filteredHandovers = awaitingHandovers.flatMap((h) => {
    if (stageFilter !== 'All' && stageFilter !== 'Awaiting Handover') return []
    if (holderFilter !== 'ALL' && h.assignedTechId !== holderFilter) return []
    const rows = data.items.filter((i) => h.items.includes(i.id))
    const source = h.origin === 'ADMIN_REASSIGN'
      ? 'Admin Reassigned · ' + (h.sourceAccountCode ?? 'Technician')
      : 'Collector Handover · ' + (h.collectorAccountCode ?? accName(h.collectorId))
    const search = [h.id, source, accName(h.assignedTechId), ...rows.flatMap((i) => [i.id, i.model, CATEGORY_LABELS[i.category]])].join(' ')
    if (itemQuery && !search.toLowerCase().includes(itemQuery)) return []
    const effects = new Set(rows.map((i) => i.status === 'HANDOVER_SUBMITTED'
      ? 'SLA Not Started' : i.slaEvaluated ? 'SLA Settled' : 'SLA Paused'))
    return [{
      h,
      summary: [...new Set(rows.map((i) => CATEGORY_LABELS[i.category]))].join(', '),
      effects: [...effects].join(' · '),
      hasHazardous: rows.some((i) => i.isHazardous),
    }]
  })
  const filteredBatchRows = pendingBatchRows.filter((row) => {
    if (stageFilter !== 'All' && stageFilter !== 'Awaiting Batch') return false
    if (holderFilter !== 'ALL' && row.holderTechId !== holderFilter) return false
    if (itemQuery) {
      const search = [
        row.batch.id,
        accName(row.holderTechId),
        ...row.memberIds,
        ...row.models,
        ...row.categories,
      ].join(' ')
      if (!search.toLowerCase().includes(itemQuery)) return false
    }
    return true
  })
  const visibleCount = filteredHandovers.length + filteredBatchRows.length + filteredItems.length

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

  const selectedHandover = reassignTargetType === 'HANDOVER'
    ? data.handovers.find(h => h.id === reassignIds[0]) : undefined
  const shiftLabel = (slotId: string) => {
    const slot = data.slots.find(s => s.id === slotId)
    return slot ? `${slotId} · ${shiftWindow(slot.start)}` : slotId
  }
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
    reassignIds.some((id) => !openTechItems.some((x) => x.id === id && !x.batchId))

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
        !`${l.id} ${l.ref} ${formatAuditEventLabel(l.action)} ${humanizeUiEnums(l.detail)} ${accName(l.actor)}`.toLowerCase().includes(q)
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
    g.rows.push({
      ...row,
      ref: displayText(row.ref, data),
      detail: displayText(row.detail, data),
    })
  }

  const exportCsv = () => {
    const header = ['Log ID', 'Time (MYT)', 'ISO Timestamp', 'Actor', 'Action', 'Ref', 'Detail']
    const lines = [
      header.join(','),
      ...filteredAudit.map((l) =>
        [l.id, mytFull(l.at), l.at, accName(l.actor), formatAuditEventLabel(l.action), l.ref, humanizeUiEnums(l.detail)]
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
    { name: 'Tech Workload', badge: workloadCount },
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
    <div className="max-lg:pb-14 space-y-5 max-w-[1156px]">
      <h1 className="text-[24px] sm:text-[30px]/[38px] font-bold text-[#0F172A] tracking-[-0.02em]">
        Operations &amp; Audits
      </h1>

      <div role="tablist" className="max-lg:flex max-lg:w-full max-lg:justify-between max-lg:flex-nowrap max-sm:gap-0 inline-flex flex-wrap items-center gap-1 p-1 rounded-[10px] bg-[#F1F5F9] border border-[#E2E8F0]">
        {tabs.map((t) => {
          const active = tab === t.name
          return (
            <button
              key={t.name}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.name)}
              className={`max-sm:px-1 max-sm:text-[11.5px] max-sm:tracking-tight max-lg:justify-center max-lg:grow px-4 py-2 rounded-[7px] text-[13px] font-semibold transition inline-flex items-center gap-2 whitespace-nowrap ${
                active
                  ? 'bg-white text-[#1D4ED8] border border-[#E2E8F0]'
                  : 'text-[#64748B] hover:text-[#0F172A] border border-transparent'
              }`}
            >
              <span>{t.name}</span>
              <span
                className={`max-sm:hidden px-1.5 py-0.5 rounded text-[11px] font-bold tabular-nums ${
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
          <section className="max-lg:space-y-2.5 lg:rounded-xl lg:border lg:border-slate-200 lg:bg-white lg:shadow-[0_1px_3px_rgba(15,30,54,0.05)]">
            <div className="grid grid-cols-2 gap-2 md:gap-2.5 lg:block lg:space-y-2.5 lg:p-3 xl:px-5 xl:py-4">
              <SearchBox
                value={itemSearch}
                onChange={setItemSearch}
                placeholder="Search by ID, model or technician"
                className="lg:hidden col-span-full [&_input]:rounded-xl [&_input]:bg-white [&_input]:h-10"
              />
              <div className="max-lg:contents lg:grid lg:grid-cols-[212px_minmax(0,1fr)_auto] lg:items-center lg:gap-2 xl:grid-cols-[260px_minmax(0,1fr)_auto] xl:gap-3">
                <div className="max-lg:contents lg:flex lg:items-center lg:gap-2 text-[13px]">
                  <span className="max-lg:hidden text-[#64748B] font-medium">Holder:</span>
                  <BoundedSelect
                    ariaLabel="Holder"
                    value={holderFilter}
                    onChange={setHolderFilter}
                    options={[
                      { value: 'ALL', label: `All Technicians · ${workloadCount}` },
                      ...allTechs.map((t) => ({
                        value: t.id,
                        label: `${t.name} · ${
                          awaitingHandovers.filter((h) => h.assignedTechId === t.id).length +
                          pendingBatchRows.filter((r) => r.holderTechId === t.id).length +
                          unlockedTechItems.filter((i) => i.ownerTechId === t.id).length
                        }`,
                      })),
                    ]}
                    minMenuWidth={250}
                    compact
                    triggerClassName="w-full max-lg:h-10 max-lg:rounded-xl font-semibold tabular-nums bg-white border-slate-200 text-slate-800 shadow-[0_1px_2px_rgba(15,30,54,0.03)]"
                  />
                  <BoundedSelect
                    ariaLabel="Status"
                    value={stageFilter}
                    onChange={setStageFilter}
                    options={['All', 'Awaiting Handover', 'Inspecting', 'Under Repair', 'Awaiting Batch'].map((value) => ({
                      value, label: value === 'All' ? 'Status: All' : value,
                    }))}
                    minMenuWidth={210}
                    compact
                    triggerClassName="lg:hidden w-full h-10 rounded-xl font-medium bg-white border-slate-200 text-slate-800 shadow-[0_1px_2px_rgba(15,30,54,0.03)]"
                  />
                </div>
                <div className="relative hidden lg:block min-w-0">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B] pointer-events-none" />
                  <input
                    type="text"
                    value={itemSearch}
                    onChange={(e) => setItemSearch(e.target.value)}
                    placeholder="Search ID, model, or tech..."
                    className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 bg-white text-[13px] text-[#0F172A] outline-none"
                  />
                </div>
                <div className={`${activeTechs.length > 1 ? 'max-lg:col-start-2' : 'max-lg:col-span-full'} max-lg:row-start-3 max-lg:justify-end max-lg:[&>button]:px-2 max-lg:[&>button]:text-xs flex items-center`}>
                  {activeTechs.length > 1 ? (
                    <button
                      type="button"
                      disabled={eligibleSelected.length === 0}
                      onClick={() => openReassign(eligibleSelected)}
                      className="h-10 lg:h-9 lg:whitespace-nowrap px-3.5 rounded-[8px] bg-[#DBEAFE] text-[#1D4ED8] text-[13px] font-semibold inline-flex items-center gap-1.5 tabular-nums disabled:opacity-45"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5" />
                      <span>Reassign<span className="max-lg:hidden"> Selected</span> ({eligibleSelected.length})</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => go?.('Accounts & Moderation')}
                      className="max-lg:w-full max-lg:justify-center max-lg:whitespace-nowrap h-10 lg:h-9 lg:whitespace-nowrap px-3.5 rounded-[8px] bg-[#FEF9C3] border border-[#FACC15] text-[#854D0E] text-[13px] font-semibold inline-flex items-center gap-1.5"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>Activate 2nd Tech to Reassign</span>
                    </button>
                  )}
                </div>
              </div>
              <div className="max-lg:contents lg:flex lg:items-center lg:justify-between lg:gap-2">
                <div className="hidden lg:flex items-center gap-1 xl:gap-1.5">
                  {['All', 'Awaiting Handover', 'Inspecting', 'Under Repair', 'Awaiting Batch'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStageFilter(st)}
                      className={`h-9 px-2 xl:px-3 rounded-lg whitespace-nowrap text-xs xl:text-[13px] font-semibold transition ${
                        stageFilter === st
                          ? 'bg-[#DBEAFE] text-[#1D4ED8]'
                          : 'bg-[#F1F5F9] text-[#334155] hover:bg-slate-200'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
                <span className={`${activeTechs.length > 1 ? 'max-lg:row-start-3' : 'max-lg:row-start-4 max-lg:col-span-full'} max-lg:self-center text-xs font-medium text-slate-500 lg:text-right lg:leading-4 lg:whitespace-nowrap tabular-nums`}>
                  {visibleCount} of {workloadCount} rows<span className="max-lg:hidden"> · Active techs: <strong className="text-[#0F172A]">{activeTechs.length}</strong></span>
                </span>
              </div>
            </div>

          {visibleCount === 0 ? (
            <div className="p-10 text-center text-[14px] text-[#64748B]">
              No workload rows match this filter.
            </div>
          ) : (
              <div className="min-w-0">
                <div className="hidden lg:grid lg:grid-cols-[20px_88px_minmax(0,1fr)_146px_78px_100px_128px] lg:gap-x-1.5 lg:px-3 xl:grid-cols-[32px_108px_minmax(0,1fr)_164px_126px_132px_156px] xl:gap-x-3 xl:px-5 h-10 items-center bg-slate-50/80 border-y border-slate-200/80 text-xs font-semibold normal-case tracking-normal text-slate-600">
                  <div aria-hidden="true" />
                  <div>ID</div>
                  <div>Item / Record</div>
                  <div>Status</div>
                  <div>Holder</div>
                  <div>SLA</div>
                  <div className="text-right">Action</div>
                </div>
                <div className="max-lg:space-y-2.5 lg:divide-y lg:divide-slate-100">
                  {filteredHandovers.map(({ h, summary, effects, hasHazardous }) => (
                    <div
                      key={h.id}
                      className="max-lg:rounded-xl max-lg:border max-lg:border-slate-200 max-lg:bg-white max-lg:p-3.5 md:max-lg:px-5 md:max-lg:py-4 max-lg:shadow-[0_1px_2px_rgba(15,30,54,0.04)] max-lg:[overflow-wrap:anywhere] grid max-lg:grid-cols-[auto_minmax(0,1fr)_auto] max-lg:gap-y-1 max-lg:gap-x-1.5 max-lg:items-start lg:grid-cols-[20px_88px_minmax(0,1fr)_146px_78px_100px_128px] lg:gap-x-1.5 lg:px-3 xl:grid-cols-[32px_108px_minmax(0,1fr)_164px_126px_132px_156px] xl:gap-x-3 xl:px-5 items-center lg:py-3 text-[13px] transition-colors lg:hover:bg-slate-50"
                    >
                      <div className="max-lg:hidden flex items-center justify-center text-[#94A3B8]" aria-hidden="true">
                        <ArrowRightLeft className="w-4 h-4" />
                      </div>
                      <button
                        type="button"
                        onClick={() => setHandoverDrawerId(h.id)}
                        className="max-lg:row-start-2 max-lg:col-start-1 max-lg:justify-self-start lg:justify-self-start lg:max-xl:text-xs p-0 text-left font-semibold text-[#1D4ED8] hover:underline tabular-nums whitespace-nowrap"
                      >
                        {h.id}
                      </button>
                      <div className="max-lg:contents min-w-0 font-semibold text-slate-900 flex flex-wrap items-center gap-1.5 leading-snug [overflow-wrap:anywhere]">
                        <span className="max-lg:contents min-w-0">
                          <span className="max-lg:row-start-1 max-lg:col-span-2 block lg:hidden">{h.origin === 'ADMIN_REASSIGN' ? 'Admin Reassigned' : 'Collector Handover'}</span>
                          <span className="max-lg:row-start-2 max-lg:col-start-2 max-lg:col-end-4 max-lg:text-slate-500 max-lg:font-medium"><span className="lg:hidden">· </span>{h.items.length} item{h.items.length === 1 ? '' : 's'} · {summary}</span>
                        </span>
                        {hasHazardous && (
                          <span className="max-lg:row-start-3 max-lg:col-span-full max-lg:justify-self-start inline-flex items-center rounded-[5px] px-1.5 py-0.5 bg-[#FEE2E2] text-[#B91C1C] text-[11px] font-semibold whitespace-nowrap shrink-0">
                            Hazardous
                          </span>
                        )}
                      </div>
                      <div className="max-lg:row-start-1 max-lg:col-start-3 max-lg:self-start max-lg:justify-self-end max-lg:[&>span]:text-[11px] max-xl:[&>span]:px-1.5 min-w-0">
                        <span className="inline-flex items-center rounded-[6px] px-2.5 py-0.5 bg-[#FEF3C7] text-[#92400E] text-[12px] font-semibold whitespace-nowrap">
                          <span className="max-lg:hidden">Awaiting Tech</span>
                          <span className="lg:hidden">Awaiting Handover</span>
                        </span>
                      </div>
                      <div className="lg:contents max-lg:col-span-full max-lg:row-start-4 max-lg:mt-2.5 max-lg:border-t max-lg:border-slate-100 max-lg:pt-2.5 max-lg:grid max-lg:grid-cols-[minmax(0,1fr)_auto] max-lg:items-center max-lg:gap-x-2">
                        <div className="lg:contents max-lg:min-w-0 max-lg:flex max-md:flex-col max-md:items-start md:max-lg:items-center max-lg:flex-wrap max-lg:gap-1 max-lg:[&>div]:text-xs">
                          <div className={`${accName(h.assignedTechId) === '—' ? 'max-lg:hidden' : ''} text-[13px] font-medium text-[#334155] min-w-0 [overflow-wrap:anywhere] lg:max-xl:text-xs lg:pr-1`}>
                            {accName(h.assignedTechId)}<span className="hidden md:max-lg:inline"> ·</span>
                          </div>
                          <div className="min-w-0 text-[12px] leading-snug">
                            <div className={`${now - Date.parse(h.submittedAt) > day ? 'max-lg:hidden' : ''} font-medium text-[#475569] [overflow-wrap:anywhere]`} title={effects}>
                              {effects}
                            </div>
                            {now - Date.parse(h.submittedAt) > day && (
                              <div className="max-lg:mt-0 text-[#92400E] font-semibold mt-0.5 whitespace-nowrap">
                                Pending &gt; 24h
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="max-lg:justify-self-end text-right whitespace-nowrap">
                          <button
                            type="button"
                            disabled={!activeTechs.some((t) => t.id !== h.assignedTechId)}
                            className="max-xl:text-xs text-[13px] font-semibold text-[#1D4ED8] hover:underline disabled:text-[#94A3B8] disabled:no-underline disabled:cursor-not-allowed whitespace-nowrap"
                            onClick={() => openHandoverReassign(h.id, h.assignedTechId)}
                          >
                            Reassign Handover
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                  {filteredBatchRows.map((row) => (
                    <div
                      key={row.batch.id}
                      className="max-lg:rounded-xl max-lg:border max-lg:border-slate-200 max-lg:bg-white max-lg:p-3.5 md:max-lg:px-5 md:max-lg:py-4 max-lg:shadow-[0_1px_2px_rgba(15,30,54,0.04)] max-lg:[overflow-wrap:anywhere] grid max-lg:grid-cols-[auto_minmax(0,1fr)_auto] max-lg:gap-y-1 max-lg:gap-x-1.5 max-lg:items-start lg:grid-cols-[20px_88px_minmax(0,1fr)_146px_78px_100px_128px] lg:gap-x-1.5 lg:px-3 xl:grid-cols-[32px_108px_minmax(0,1fr)_164px_126px_132px_156px] xl:gap-x-3 xl:px-5 items-center lg:py-3 text-[13px] transition-colors lg:bg-slate-50/60 lg:hover:bg-slate-100/70"
                    >
                      <div className="max-lg:hidden flex items-center justify-center text-[#94A3B8]" aria-hidden="true">
                        <Lock className="w-4 h-4" />
                      </div>
                      <button
                        type="button"
                        onClick={() => openBatchReview(row.batch)}
                        className="max-lg:row-start-1 max-lg:col-start-1 max-lg:justify-self-start lg:justify-self-start lg:max-xl:text-xs p-0 text-left font-semibold text-[#1D4ED8] hover:underline tabular-nums whitespace-nowrap"
                      >
                        {row.batch.id}
                      </button>
                      <div className="max-lg:contents min-w-0 font-semibold text-slate-900 flex flex-wrap items-center gap-1.5 leading-snug [overflow-wrap:anywhere]">
                        <span className="max-lg:contents min-w-0">
                      <span className="max-lg:row-start-1 max-lg:col-start-2"><span className="lg:hidden">· </span>{row.count} item{row.count === 1 ? '' : 's'}</span>
                      {row.categorySummary && <span className="max-lg:row-start-2 max-lg:col-span-full max-lg:text-slate-500 max-lg:font-medium"><span className="max-lg:hidden"> · </span>{row.categorySummary}</span>}
                        </span>
                        {row.hasHazardous && (
                          <span className="max-lg:row-start-3 max-lg:col-span-full max-lg:justify-self-start inline-flex items-center rounded-[5px] px-1.5 py-0.5 bg-[#FEE2E2] text-[#B91C1C] text-[11px] font-semibold whitespace-nowrap shrink-0">
                            Hazardous
                          </span>
                        )}
                      </div>
                      <div className="max-lg:row-start-1 max-lg:col-start-3 max-lg:self-start max-lg:justify-self-end max-lg:[&>span]:text-[11px] max-xl:[&>span]:px-1.5 min-w-0">
                        <span className="inline-flex items-center rounded-[6px] px-2.5 py-0.5 bg-[#EEF2FF] text-[#3730A3] text-[12px] font-semibold whitespace-nowrap">
                          Pending Confirmation
                        </span>
                      </div>
                      <div className="lg:contents max-lg:col-span-full max-lg:row-start-4 max-lg:mt-2.5 max-lg:border-t max-lg:border-slate-100 max-lg:pt-2.5 max-lg:grid max-lg:grid-cols-[minmax(0,1fr)_auto] max-lg:items-center max-lg:gap-x-2">
                        <div className="lg:contents max-lg:min-w-0 max-lg:flex max-md:flex-col max-md:items-start md:max-lg:items-center max-lg:flex-wrap max-lg:gap-1 max-lg:[&>div]:text-xs">
                          <div className={`${accName(row.holderTechId) === '—' ? 'max-lg:hidden' : ''} text-[13px] font-medium text-[#334155] min-w-0 [overflow-wrap:anywhere] lg:max-xl:text-xs lg:pr-1`}>
                            {accName(row.holderTechId)}<span className="hidden md:max-lg:inline"> ·</span>
                          </div>
                          <div className="min-w-0 text-[12.5px] font-medium text-[#64748B] tabular-nums">
                            <div className="whitespace-nowrap">SLA Settled</div>
                          </div>
                        </div>
                        <div className="max-lg:justify-self-end text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openBatchReview(row.batch)}
                            className="max-xl:text-xs text-[13px] font-semibold text-[#1D4ED8] hover:underline whitespace-nowrap"
                          >
                            Review Batch ›
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                  {filteredItems.map((item) => {
                    const checked = selectedIds.includes(item.id)
                    const sla = getLiveSlaMeta(item, now)
                    return (
                      <div
                        key={item.id}
                        className={`max-lg:rounded-xl max-lg:border max-lg:border-slate-200 max-lg:bg-white max-lg:p-3.5 md:max-lg:px-5 md:max-lg:py-4 max-lg:shadow-[0_1px_2px_rgba(15,30,54,0.04)] max-lg:[overflow-wrap:anywhere] grid max-lg:grid-cols-[auto_auto_minmax(0,1fr)_auto] max-lg:gap-y-1 max-lg:gap-x-1.5 max-lg:items-start lg:grid-cols-[20px_88px_minmax(0,1fr)_146px_78px_100px_128px] lg:gap-x-1.5 lg:px-3 xl:grid-cols-[32px_108px_minmax(0,1fr)_164px_126px_132px_156px] xl:gap-x-3 xl:px-5 items-center lg:py-3 text-[13px] transition-colors ${
                          checked ? 'bg-[#EFF6FF] max-lg:ring-2 max-lg:ring-blue-500' : 'lg:hover:bg-slate-50'
                        }`}
                      >
                        <div className="max-lg:row-start-1 max-lg:col-start-1 max-lg:justify-self-start max-lg:self-start max-lg:z-10 max-lg:-m-2 flex items-center justify-center">
                          <button
                            type="button"
                            aria-pressed={checked}
                            onClick={() => toggleItem(item.id)}
                            className={`max-lg:p-2 inline-flex items-center justify-center ${
                              checked
                                ? 'text-[#1D4ED8]'
                                : 'text-[#94A3B8] hover:text-[#0F172A]'
                            }`}
                            aria-label={`Select ${item.id}`}
                          >
                            {checked ? (
                              <CheckSquare className="w-4 h-4" />
                            ) : (
                              <Square className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setItemReturnHandoverId(null)
                            setItemDrawerId(item.id)
                          }}
                          className="max-lg:row-start-2 max-lg:col-start-2 max-lg:justify-self-start lg:justify-self-start lg:max-xl:text-xs p-0 text-left font-semibold text-[#1D4ED8] hover:underline tabular-nums whitespace-nowrap"
                        >
                          {item.id}
                        </button>
                        <div className="max-lg:contents min-w-0 font-semibold text-slate-900 flex flex-wrap items-center gap-1.5 leading-snug [overflow-wrap:anywhere]">
                          <span className="max-lg:row-start-1 max-lg:col-start-2 max-lg:col-end-4 min-w-0">{item.model}</span>
                          {item.isHazardous && (
                            <span className="max-lg:row-start-2 max-lg:col-start-3 max-lg:col-end-5 max-lg:justify-self-start inline-flex items-center rounded-[5px] px-1.5 py-0.5 bg-[#FEE2E2] text-[#B91C1C] text-[11px] font-semibold whitespace-nowrap shrink-0">
                              Hazardous
                            </span>
                          )}
                        </div>
                        <div className="max-lg:row-start-1 max-lg:col-start-4 max-lg:self-start max-lg:justify-self-end max-lg:[&>span]:text-[11px] max-xl:[&>span]:px-1.5 min-w-0 flex flex-col items-start gap-1">
                          {item.status === 'AWAITING_BATCH' ? (
                            <span className="inline-flex items-center rounded-[6px] px-2.5 py-0.5 bg-[#FFF7ED] text-[#C2410C] text-[12px] font-semibold whitespace-nowrap">
                              Awaiting Batch
                            </span>
                          ) : (
                            <AdminBadge value={item.status} />
                          )}
                        </div>
                        <div className="lg:contents max-lg:col-span-full max-lg:row-start-3 max-lg:mt-2.5 max-lg:border-t max-lg:border-slate-100 max-lg:pt-2.5 max-lg:grid max-lg:grid-cols-[minmax(0,1fr)_auto] max-lg:items-center max-lg:gap-x-2">
                          <div className="lg:contents max-lg:min-w-0 max-lg:flex max-md:flex-col max-md:items-start md:max-lg:items-center max-lg:flex-wrap max-lg:gap-1 max-lg:[&>div]:text-xs">
                            <div className={`${accName(item.ownerTechId) === '—' ? 'max-lg:hidden' : ''} text-[13px] font-medium text-[#334155] min-w-0 [overflow-wrap:anywhere] lg:max-xl:text-xs lg:pr-1`}>
                              {accName(item.ownerTechId)}{activeTechs.length > 1 && <span className="hidden md:max-lg:inline"> ·</span>}
                            </div>
                            <div className={`${activeTechs.length > 1 ? '' : 'md:max-lg:ml-auto'} min-w-0 [&>span]:whitespace-normal [&>span]:leading-snug [overflow-wrap:anywhere]`}>
                              {item.status === 'AWAITING_BATCH' ? (
                                <span className="text-[12.5px] font-medium text-[#64748B] whitespace-nowrap">
                                  SLA Settled
                                </span>
                              ) : (
                                <SlaText sla={sla} />
                              )}
                            </div>
                          </div>
                          <div className={`max-lg:justify-self-end text-right whitespace-nowrap ${activeTechs.length > 1 ? '' : 'max-lg:hidden'}`}>
                            {activeTechs.length > 1 ? (
                              <button
                                type="button"
                                onClick={() => openReassign([item.id])}
                                className="max-xl:text-xs text-[13px] font-semibold text-[#1D4ED8] hover:underline whitespace-nowrap"
                              >
                                Reassign ›
                              </button>
                            ) : (
                              <span className="text-[12px] text-[#64748B]">Single tech</span>
                            )}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
          )}
        </section>
        </div>
      )}

      {/* TAB 2: RECYCLING BATCHES (v3: sole Confirm Recycle, 5 materials, E-Receipt) */}
      {tab === 'Recycling Batches' && (() => {
        const filteredBatches = data.batches.filter((b) =>
          batchFilter === 'ALL' ? true : b.status === batchFilter,
        )
        const batchTabs: { key: 'ALL' | 'PENDING_ADMIN' | 'CONFIRMED'; label: string; count: number }[] = [
          { key: 'ALL', label: 'All', count: data.batches.length },
          { key: 'PENDING_ADMIN', label: 'Pending Review', count: pendingBatchesCount },
          { key: 'CONFIRMED', label: 'Confirmed', count: confirmedBatchesCount },
        ]
        return (
          <div className="space-y-4">
            <section className="max-lg:space-y-2.5 lg:rounded-xl lg:border lg:border-slate-200 lg:bg-white lg:shadow-[0_1px_3px_rgba(15,30,54,0.05)]">
              <div className="lg:hidden space-y-2.5">
                <BoundedSelect
                  ariaLabel="Batch status"
                  value={batchFilter}
                  onChange={(value) => {
                    if (value === 'ALL' || value === 'PENDING_ADMIN' || value === 'CONFIRMED') setBatchFilter(value)
                  }}
                  options={batchTabs.map(({ key, label, count }) => ({
                    value: key, label: `${label} (${count})`,
                  }))}
                  compact
                  triggerClassName="w-full h-10 rounded-xl font-medium bg-white border-slate-200 text-slate-800 shadow-[0_1px_2px_rgba(15,30,54,0.03)]"
                />
                <p className="text-xs font-medium text-slate-500">
                  {filteredBatches.length} of {data.batches.length} batches · {pendingBatchesCount} pending
                </p>
              </div>
              <div className="hidden lg:flex items-center gap-1.5 p-3 xl:px-5 xl:py-4">
                {batchTabs.map((bt) => {
                  const active = batchFilter === bt.key
                  return (
                    <button
                      key={bt.key}
                      type="button"
                      onClick={() => setBatchFilter(bt.key)}
                      className={`h-9 px-3 rounded-lg text-xs xl:text-[13px] font-semibold transition inline-flex items-center gap-1.5 tabular-nums ${
                        active
                          ? 'bg-[#DBEAFE] text-[#1D4ED8]'
                          : 'bg-[#F1F5F9] text-[#334155] hover:bg-slate-200'
                      }`}
                    >
                      <span>{bt.label}</span>
                      <span
                        className={`text-[11.5px] font-bold ${
                          active ? 'text-[#1D4ED8]' : 'text-[#64748B]'
                        }`}
                      >
                        ({bt.count})
                      </span>
                    </button>
                  )
                })}
              </div>
              <div className="min-w-0">
                <table className="w-full min-w-0 text-left border-collapse lg:table-fixed max-lg:block [&_td]:h-auto [&_td]:text-[13px] max-lg:[&_td]:border-0 max-lg:[&_td]:p-0 lg:[&_td]:border-slate-100">
                  <thead className="max-lg:sr-only">
                    <tr className="[&_th]:h-10 [&_th]:py-0 [&_th]:bg-slate-50/80 [&_th]:border-y [&_th]:border-slate-200/80 [&_th]:text-xs [&_th]:font-semibold [&_th]:normal-case [&_th]:tracking-normal [&_th]:text-slate-600">
                      <th className="lg:w-[84px] xl:w-[110px] pl-3 pr-1.5 xl:pl-5 xl:pr-3">Batch ID</th>
                      <th className="px-1.5 xl:px-3">Recycler</th>
                      <th className="lg:w-[56px] xl:w-[76px] px-1.5 xl:px-3 text-right tabular-nums">Items</th>
                      <th className="lg:w-[102px] xl:w-[128px] pl-1.5 pr-3 xl:pl-3 xl:pr-5 text-right tabular-nums">Auto Weight</th>
                      <th className="lg:w-[106px] xl:w-[146px] px-1.5 xl:px-3">E-Receipt</th>
                      <th className="lg:w-[120px] xl:w-[156px] px-1.5 xl:px-3">Status</th>
                      <th className="lg:w-[126px] xl:w-[168px] pl-1.5 pr-3 xl:pl-3 xl:pr-5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="max-lg:block max-lg:space-y-2.5 lg:divide-y lg:divide-slate-100">
                    {filteredBatches.length === 0 ? (
                      <tr className="max-lg:block max-lg:text-center max-lg:rounded-xl max-lg:border max-lg:border-slate-200 max-lg:bg-white max-lg:p-3.5 md:max-lg:px-5 md:max-lg:py-4 max-lg:shadow-[0_1px_2px_rgba(15,30,54,0.04)] max-lg:wrap-break-word">
                        <td colSpan={7} className="py-10 px-6 text-center text-[13.5px] text-[#64748B]">
                          No recycling batches match this filter.
                        </td>
                      </tr>
                    ) : (
                      filteredBatches.map((b) => (
                        <tr key={b.id} className="max-lg:rounded-xl max-lg:border max-lg:border-slate-200 max-lg:bg-white max-lg:p-3.5 md:max-lg:px-5 md:max-lg:py-4 max-lg:shadow-[0_1px_2px_rgba(15,30,54,0.04)] max-lg:wrap-break-word max-lg:grid max-lg:grid-cols-[auto_minmax(0,1fr)_auto] max-lg:items-center max-lg:gap-x-2 max-lg:before:col-span-full max-lg:before:row-start-4 max-lg:before:mt-2.5 max-lg:before:border-t max-lg:before:border-slate-100 max-lg:before:pt-2.5 lg:hover:bg-slate-50 transition">
                          <td className="max-lg:row-start-1 max-lg:col-span-2 py-3 pl-3 pr-1.5 xl:pl-5 xl:pr-3 font-semibold text-[#0F172A] tabular-nums">{b.id}</td>
                          <td className="max-lg:row-start-2 max-lg:mt-1 max-lg:col-span-full py-3 px-1.5 xl:px-3 text-slate-700 wrap-break-word">
                            {batchRecyclerName(b)}
                          </td>
                          <td className="max-lg:row-start-5 max-lg:col-start-1 py-3 px-1.5 xl:px-3 lg:text-right tabular-nums">{b.items.length}<span className="lg:hidden">{b.items.length === 1 ? ' item' : ' items'}</span></td>
                          <td className="max-lg:row-start-5 max-lg:col-start-2 py-3 lg:text-right pl-1.5 pr-3 xl:pl-3 xl:pr-5 font-semibold text-[#0F172A] tabular-nums">
                            <span className="lg:hidden">· </span>{batchWeight(b).toFixed(2)} kg
                          </td>
                          <td className="max-lg:row-start-3 max-lg:col-span-full max-lg:text-slate-500 py-3 px-1.5 xl:px-3 lg:max-xl:text-xs font-medium text-[#1D4ED8] tabular-nums">
                            {b.receipt.id}
                          </td>
                          <td className="max-lg:row-start-1 max-lg:col-start-3 max-lg:self-start max-lg:justify-self-end max-lg:[&>span]:text-[11px] max-xl:[&>span]:px-1.5 py-3 px-1.5 xl:px-3">
                            <AdminBadge value={b.status} />
                          </td>
                          <td className="max-lg:row-start-5 max-lg:col-start-3 max-lg:justify-self-end max-lg:whitespace-nowrap py-3 pl-1.5 pr-3 xl:pl-3 xl:pr-5 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => {
                                setBatchDrawer(b)
                                setVerifiedCheck(false)
                              }}
                              className={`max-lg:h-auto max-lg:px-0 max-lg:bg-transparent max-lg:border-0 max-lg:text-blue-700 h-9 lg:max-xl:px-2 lg:max-xl:text-xs px-3.5 rounded-[8px] text-[13px] font-semibold ${
                                b.status === 'PENDING_ADMIN'
                                  ? 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-white'
                                  : 'border border-[#E2E8F0] bg-white hover:bg-[#F1F5F9] text-[#0F172A]'
                              }`}
                            >
                              {b.status === 'PENDING_ADMIN' ? 'Review Batch' : 'View Details'}
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )
      })()}

      {/* TAB 3: AUDIT LOGS + COL-15 REJECTIONS VIEWER */}
      {tab === 'Audit Logs' && (() => {
        const hasAuditFilters = Boolean(
          auditSearch.trim() ||
            auditActorRole !== 'ALL' ||
            auditEvent !== 'ALL' ||
            auditAccount !== 'ALL' ||
            auditDate,
        )
        return (
        <div className="space-y-5">
        <section className="max-lg:space-y-2.5 lg:rounded-xl lg:border lg:border-slate-200 lg:bg-white lg:shadow-[0_1px_3px_rgba(15,30,54,0.05)]">
          <div className="grid grid-cols-2 items-center gap-2 md:max-lg:gap-2.5 lg:grid-cols-[auto_minmax(0,1fr)_auto] lg:gap-y-2.5 lg:p-3 xl:block xl:space-y-2.5 xl:px-5 xl:py-4">
            <div className="contents xl:flex xl:items-center xl:justify-between">
              <div className="max-lg:contents flex items-baseline gap-2.5">
                <h2 className="max-lg:hidden text-[16px] font-bold text-[#0F172A]">Audit Logs</h2>
                <span className="max-lg:row-start-4 max-lg:col-start-1 max-lg:self-center max-lg:text-xs max-lg:text-slate-500 text-[12.5px] font-medium text-[#64748B] tabular-nums">
                  {hasAuditFilters
                    ? `${filteredAudit.length} of ${data.auditLogs.length}`
                    : `${data.auditLogs.length} record${data.auditLogs.length === 1 ? '' : 's'}`}
                </span>
              </div>
              <button
                type="button"
                onClick={exportCsv}
                className="max-lg:row-start-4 max-lg:col-start-2 max-lg:justify-self-end max-lg:justify-center lg:max-xl:col-start-3 lg:max-xl:row-start-1 h-10 lg:h-9 px-3.5 rounded-[8px] border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-[13px] font-semibold text-[#0F172A] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-[#475569]" />
                Export CSV
              </button>
            </div>
            <div className="contents xl:flex xl:items-center xl:gap-2">
              <div className="relative min-w-0 max-lg:col-span-full lg:max-xl:col-start-2 lg:max-xl:row-start-1 xl:flex-1">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B] pointer-events-none" />
                <input
                  type="text"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="Search log ID, record ID, or activity..."
                  className="w-full h-10 lg:h-9 max-lg:rounded-xl pl-9 pr-3 rounded-[8px] border border-[#E2E8F0] bg-white text-[13px] text-[#0F172A] placeholder:text-[#94A3B8] outline-none focus:border-[#93C5FD]"
                />
              </div>
              <div className="contents lg:max-xl:col-span-full lg:max-xl:flex lg:max-xl:items-center lg:max-xl:gap-2">
                <BoundedSelect
                  ariaLabel="Filter audit logs by actor role"
                  value={auditActorRole}
                  onChange={setAuditActorRole}
                  options={[
                    { value: 'ALL', label: 'Actor: All' },
                    { value: 'ADMIN', label: 'Admin' },
                    { value: 'TECHNICIAN', label: 'Technician' },
                    { value: 'COLLECTOR', label: 'Collector' },
                    { value: 'SYSTEM', label: 'Automated' },
                  ]}
                  minMenuWidth={165}
                  compact
                  triggerClassName="max-lg:w-full max-lg:h-10 max-lg:rounded-xl lg:w-[118px] bg-white border-slate-200 text-slate-800 shadow-[0_1px_2px_rgba(15,30,54,0.03)] font-medium"
                />
                <BoundedSelect
                  ariaLabel="Filter audit logs by event"
                  value={auditEvent}
                  onChange={setAuditEvent}
                  options={[
                    { value: 'ALL', label: 'Event: All' },
                    ...uniqueEvents.map((ev) => ({ value: ev, label: formatAuditEventLabel(ev) })),
                  ]}
                  minMenuWidth={260}
                  compact
                  triggerClassName="max-lg:w-full max-lg:h-10 max-lg:rounded-xl lg:w-[162px] bg-white border-slate-200 text-slate-800 shadow-[0_1px_2px_rgba(15,30,54,0.03)] font-medium"
                />
                <BoundedSelect
                  ariaLabel="Filter audit logs by account"
                  value={auditAccount}
                  onChange={setAuditAccount}
                  options={[
                    { value: 'ALL', label: 'Account: All' },
                    ...data.accounts.map((a) => ({ value: a.id, label: `${a.name} (${a.accountCode})` })),
                  ]}
                  minMenuWidth={300}
                  compact
                  triggerClassName="max-lg:w-full max-lg:h-10 max-lg:rounded-xl lg:max-xl:flex-1 xl:w-[172px] bg-white border-slate-200 text-slate-800 shadow-[0_1px_2px_rgba(15,30,54,0.03)] font-medium"
                />
                <input
                  type="date"
                  aria-label="Filter audit logs by date"
                  value={auditDate}
                  onChange={(e) => setAuditDate(e.target.value)}
                  className="max-lg:w-full max-lg:min-w-0 max-lg:rounded-xl h-10 lg:h-9 lg:w-[140px] px-2.5 rounded-[8px] border border-[#E2E8F0] bg-white text-[12.5px] font-medium text-[#0F172A] outline-none focus:border-[#93C5FD] shrink-0"
                />
                <button
                  type="button"
                  disabled={!hasAuditFilters}
                  onClick={() => {
                    setAuditSearch('')
                    setAuditActorRole('ALL')
                    setAuditEvent('ALL')
                    setAuditAccount('ALL')
                    setAuditDate('')
                  }}
                  className="max-lg:justify-self-start max-lg:row-start-5 max-lg:col-span-full max-lg:h-10 max-lg:border-0 max-lg:bg-transparent max-lg:px-0 disabled:hidden h-9 px-3 rounded-[8px] border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-[12.5px] font-semibold text-[#0F172A] inline-flex items-center gap-1.5 transition-colors shrink-0 disabled:opacity-45 disabled:text-[#64748B] disabled:cursor-not-allowed disabled:hover:bg-white"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset<span className="lg:hidden"> filters</span></span>
                </button>
              </div>
            </div>
          </div>
          <div className="min-w-0">
            <table className="w-full min-w-0 text-left border-collapse lg:table-fixed max-lg:block [&_td]:h-auto [&_td]:text-[13px] max-lg:[&_td]:border-0 max-lg:[&_td]:p-0 lg:[&_td]:border-slate-100">
              <thead className="max-lg:sr-only">
                <tr className="[&_th]:h-10 [&_th]:py-0 [&_th]:bg-slate-50/80 [&_th]:border-y [&_th]:border-slate-200/80 [&_th]:text-xs [&_th]:font-semibold [&_th]:normal-case [&_th]:tracking-normal [&_th]:text-slate-600">
                  <th className="lg:w-[98px] xl:w-[118px] pl-3 pr-1.5 xl:pl-5 xl:pr-3">Time (MYT)</th>
                  <th className="lg:w-[126px] xl:w-[170px] px-1.5 xl:px-3">Actor</th>
                  <th className="lg:w-[152px] xl:w-[198px] px-1.5 xl:px-3">Event</th>
                  <th className="px-1.5 xl:px-3">Activity</th>
                  <th className="lg:w-[158px] xl:w-[210px] pl-1.5 pr-3 xl:pl-3 xl:pr-5 text-right">Record ID</th>
                </tr>
              </thead>
              <tbody className="max-lg:block max-lg:space-y-2.5 text-[13px]">
                {groupedAudit.length === 0 ? (
                  <tr className="max-lg:block max-lg:text-center max-lg:rounded-xl max-lg:border max-lg:border-slate-200 max-lg:bg-white max-lg:p-3.5 md:max-lg:px-5 md:max-lg:py-4 max-lg:shadow-[0_1px_2px_rgba(15,30,54,0.04)] max-lg:wrap-break-word">
                    <td colSpan={5} className="py-10 px-5 text-center text-[14px] text-[#64748B]">
                      No audit logs match these filters.
                    </td>
                  </tr>
                ) : (
                  groupedAudit.map((g) => (
                    <GroupRows
                      key={g.label}
                      label={g.label}
                      rows={g.rows}
                      accById={accById}
                      accName={accName}
                      onSelect={setAuditDrawer}
                    />
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* COL-15 Non-E-Waste Rejection Evidence Viewer */}
        <section className="max-lg:space-y-2.5 lg:rounded-xl lg:border lg:border-slate-200 lg:bg-white lg:shadow-[0_1px_3px_rgba(15,30,54,0.05)]">
          <div className="flex flex-wrap items-center justify-between gap-2 lg:p-3 xl:px-5 xl:py-4">
            <div>
              <h2 className="text-[16px] font-bold text-[#0F172A]">COL-15 Rejections</h2>
              <p className="text-xs text-slate-500">
                Non-e-waste counter rejections with evidence photos (0 points, 0 strikes).
              </p>
            </div>
            <span className="text-xs font-medium text-slate-500 tabular-nums">
              {data.rejections.length} record{data.rejections.length === 1 ? '' : 's'}
            </span>
          </div>
          {data.rejections.length === 0 ? (
            <div className="p-10 text-center text-[14px] text-[#64748B]">
              No COL-15 rejections recorded.
            </div>
          ) : (
            <div className="min-w-0">
              <table className="w-full min-w-0 text-left border-collapse lg:table-fixed max-lg:block [&_td]:h-auto [&_td]:text-[13px] max-lg:[&_td]:border-0 max-lg:[&_td]:p-0 lg:[&_td]:border-slate-100">
                <thead className="max-lg:sr-only">
                  <tr className="[&_th]:h-10 [&_th]:py-0 [&_th]:bg-slate-50/80 [&_th]:border-y [&_th]:border-slate-200/80 [&_th]:text-xs [&_th]:font-semibold [&_th]:normal-case [&_th]:tracking-normal [&_th]:text-slate-600">
                    <th className="lg:w-[80px] xl:w-[96px] pl-3 pr-1.5 xl:pl-5 xl:pr-3">Photo</th>
                    <th className="lg:w-[134px] xl:w-[170px] px-1.5 xl:px-3">ID &amp; Time (MYT)</th>
                    <th className="px-1.5 xl:px-3">Reason &amp; Notes</th>
                    <th className="lg:w-[146px] xl:w-[208px] px-1.5 xl:px-3">Visitor</th>
                    <th className="lg:w-[122px] xl:w-[180px] pl-1.5 pr-3 xl:pl-3 xl:pr-5">Collector</th>
                  </tr>
                </thead>
                <tbody className="max-lg:block max-lg:space-y-2.5 lg:divide-y lg:divide-slate-100">
                  {data.rejections.map((r) => (
                    <tr key={r.id} className="max-lg:rounded-xl max-lg:border max-lg:border-slate-200 max-lg:bg-white max-lg:p-3.5 md:max-lg:px-5 md:max-lg:py-4 max-lg:shadow-[0_1px_2px_rgba(15,30,54,0.04)] max-lg:wrap-break-word max-lg:grid max-lg:grid-cols-[minmax(0,1fr)_auto] max-lg:items-center max-lg:gap-x-2 max-lg:before:col-span-full max-lg:before:row-start-4 max-lg:before:mt-2.5 max-lg:before:border-t max-lg:before:border-slate-100 max-lg:before:pt-2.5 lg:hover:bg-slate-50">
                      <td className="max-lg:row-start-5 max-lg:col-start-2 max-lg:w-auto max-lg:justify-self-end py-3 pl-3 pr-1.5 xl:pl-5 xl:pr-3 w-20">
                        <button
                          type="button"
                          onClick={() =>
                            setRejectionPhoto({
                              title: `${r.id} · ${REJECTION_LABELS[r.reason]}`,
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
                      <td className="max-lg:row-start-1 max-lg:col-start-1 py-3 px-1.5 xl:px-3 tabular-nums">
                        <div className="font-semibold text-[#B91C1C]">{r.id}</div>
                        <div className="text-xs font-medium text-slate-500">{myt(r.createdAt)}</div>
                      </td>
                      <td className="lg:hidden row-start-1 col-start-2 self-start justify-self-end">
                        <span className="rounded-md bg-red-50 px-1.5 py-0.5 text-[11px] font-semibold text-red-700">Rejected</span>
                      </td>
                      <td className="max-lg:row-start-2 max-lg:mt-1 max-lg:col-span-full py-3 px-1.5 xl:px-3">
                        <div className="font-semibold text-[#0F172A]">{REJECTION_LABELS[r.reason]}</div>
                        <div className="mt-0.5 text-xs leading-snug text-slate-600 wrap-break-word">{r.notes}</div>
                      </td>
                      <td className="max-lg:row-start-3 max-lg:mt-1 max-lg:col-span-full wrap-break-word py-3 px-1.5 xl:px-3">
                        <div className={`${r.donorUserId && accName(r.donorUserId) === '—' ? 'max-lg:hidden' : ''} font-medium text-[#0F172A]`}>
                          {r.donorUserId ? accName(r.donorUserId) : 'Anonymous Guest'}
                        </div>
                        <div className="text-xs text-slate-500">
                          {VISITOR_LABELS[r.visitorType]} · {humanizeUiEnums(r.entrySource)}
                        </div>
                      </td>
                      <td className={`${accName(r.collectorId) === '—' ? 'max-lg:hidden' : ''} max-lg:row-start-5 max-lg:col-start-1 wrap-break-word py-3 pl-1.5 pr-3 xl:pl-3 xl:pr-5 font-medium text-[#334155]`}>
                        <span className="lg:hidden text-slate-500">Collector · </span>{accName(r.collectorId)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        </div>
        )
      })()}

      {/* Reassign Custody Drawer */}
      <AdminDrawer
        open={reassignOpen}
        onClose={() => setReassignOpen(false)}
        title={
          reassignTargetType === 'HANDOVER'
            ? 'Reassign Handover'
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
              The entire handover moves to the receiving Technician’s Receive Handover queue. SLA timers stay paused or unstarted until receipt. Settled items stay settled.
            </div>
          )}
          {reassignHasTier2 && (
            <div className="rounded-[10px] border border-blue-200 bg-blue-50 p-3 text-[12.5px] text-blue-950">
              Tier 2 (Inspecting / Under Repair): progress is preserved. The SLA pauses until the technician confirms receipt, then a fresh full SLA starts.
            </div>
          )}
          {reassignHasTier3 && (
            <div className="rounded-[10px] border border-slate-200 bg-slate-50 p-3 text-[12.5px] text-slate-700">
              Tier 3 (Unlocked Awaiting Batch): available to pack after receipt. SLA and points stay settled.
            </div>
          )}
          <div>
            <div className="text-[13px] font-bold text-[#0F172A] mb-1.5 tabular-nums">
              {reassignTargetType === 'HANDOVER' ? 'Handover' : `Eligible Items (${reassignIds.length})`}
            </div>
            {selectedHandover && (
              <div className="space-y-1 text-sm [overflow-wrap:anywhere]">
                <strong>{selectedHandover.items.length} item{selectedHandover.items.length === 1 ? '' : 's'}</strong>
                {selectedHandover.slotId && <div>{shiftLabel(selectedHandover.slotId)}</div>}
                <div>From {selectedHandover.sourceDisplayName || accName(selectedHandover.collectorId)}</div>
                <div>Assigned to {accName(selectedHandover.assignedTechId)} · {selectedHandover.assignedTechAccountCode || accById(selectedHandover.assignedTechId)?.accountCode}</div>
              </div>
            )}
            <ul className="m-0 list-none divide-y divide-slate-100 p-0 text-sm">
              {(selectedHandover?.items ?? reassignIds).map(id => {
                const item = data.items.find(i => i.id === id)
                const holder = item && accById(item.ownerTechId)
                return (
                  <li key={id} className="py-2 [overflow-wrap:anywhere]">
                    <strong>{id}</strong> · {item?.model || 'Details unavailable'}
                    {item && <div className="text-xs text-slate-600">
                      {!selectedHandover && holder && <span>{holder.name} · {holder.accountCode} · </span>}
                      <StageBadge status={item.status} />
                    </div>}
                  </li>
                )
              })}
            </ul>
          </div>
          <div>
            <label className="block text-[13px] font-bold text-[#0F172A] mb-1.5">
              Receiving Unified Technician
            </label>
            <BoundedSelect
              ariaLabel="Receiving Unified Technician"
              value={targetTechId}
              disabled={reassignCandidates.length === 0}
              onChange={setTargetTechId}
              options={
                reassignCandidates.length === 0
                  ? [{ value: '', label: 'No eligible active Technician available' }]
                  : reassignCandidates.map((t) => ({ value: t.id, label: `${t.name} (${t.accountCode})` }))
              }
            />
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
        dismissOnBackdrop={batchDrawer?.status === 'CONFIRMED'}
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
                      expectedVersion: batchDrawer.version,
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
                  <strong>Confirmed &amp; Locked:</strong> All linked items are now
                  Recycled.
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
      {auditDrawer && (() => {
        const actorObj = accById(auditDrawer.actor)
        const actorCode = auditDrawer.actor === 'SYSTEM' ? undefined : actorObj?.accountCode
        const beneficiaryObj = auditDrawer.beneficiary ? accById(auditDrawer.beneficiary) : undefined
        const beneficiaryName = auditDrawer.beneficiary
          ? auditDrawer.beneficiary === 'SYSTEM'
            ? 'System'
            : beneficiaryObj?.name ?? publicReference(auditDrawer.beneficiary, data.accounts)
          : null
        const beneficiaryCode = beneficiaryObj?.accountCode
        const meaningfulDetail = getMeaningfulAuditDetail(auditDrawer, data.accounts)
        const summaryLine = formatAuditActivity(auditDrawer, accById, accName)
        return (
          <OverlaySheet
            dismissOnBackdrop
            title="Audit Log Detail"
            subtitle={auditDrawer.id}
            headerBadge={
              <span className="inline-flex items-center gap-1 rounded-[6px] px-2 py-0.5 bg-[#F1F5F9] text-[#64748B] text-[11px] font-semibold whitespace-nowrap">
                <Lock className="w-3 h-3" />
                Immutable
              </span>
            }
            close={() => setAuditDrawer(null)}
            footer={
              <div className="flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => setAuditDrawer(null)}
                  className="h-9 px-4 rounded-[8px] border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-[13px] font-semibold text-[#0F172A]"
                >
                  Close
                </button>
              </div>
            }
          >
            <div className="space-y-3 pb-4 border-b border-[#E2E8F0]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <AuditEventPill action={auditDrawer.action} />
                <span className="text-[12.5px] font-medium text-[#64748B] tabular-nums whitespace-nowrap">
                  {mytFull(auditDrawer.at)} MYT
                </span>
              </div>
              {summaryLine && summaryLine !== meaningfulDetail && (
                <p className="text-[13.5px] font-medium text-[#0F172A] leading-snug">
                  {summaryLine}
                </p>
              )}
            </div>

            <dl className="divide-y divide-[#E2E8F0] text-[13px]">
              <div className="flex items-start justify-between gap-4 py-3 first:pt-0">
                <dt className="text-[#64748B] font-medium shrink-0">Log ID</dt>
                <dd className="inline-flex items-center gap-1 font-semibold text-[#0F172A] tabular-nums whitespace-nowrap">
                  <span>{auditDrawer.id}</span>
                  <CopyIdButton value={auditDrawer.id} label="Log ID" />
                </dd>
              </div>
              <div className="flex items-start justify-between gap-4 py-3">
                <dt className="text-[#64748B] font-medium shrink-0">Record ID</dt>
                <dd className="inline-flex items-center gap-1 font-semibold text-[#1D4ED8] tabular-nums whitespace-nowrap">
                  <span>{auditDrawer.ref}</span>
                  {auditDrawer.ref !== 'Unavailable' && <CopyIdButton value={auditDrawer.ref} label="Record ID" />}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-4 py-3">
                <dt className="text-[#64748B] font-medium shrink-0">Actor</dt>
                <dd className="text-right min-w-0">
                  <div className="font-semibold text-[#0F172A]">
                    {accName(auditDrawer.actor)}
                  </div>
                  <div className="text-[11.5px] font-medium text-[#64748B] mt-0.5 flex flex-wrap items-center justify-end gap-x-1 gap-y-0.5">
                    <span>{formatAuditRole(auditDrawer.actor, actorObj)}</span>
                    {actorCode && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums whitespace-nowrap">{actorCode}</span>
                      </>
                    )}
                  </div>
                </dd>
              </div>
              {beneficiaryName && (
                <div className="flex items-start justify-between gap-4 py-3">
                  <dt className="text-[#64748B] font-medium shrink-0">Beneficiary</dt>
                  <dd className="text-right min-w-0">
                    <div className="font-semibold text-[#0F172A]">{beneficiaryName}</div>
                    {beneficiaryCode && (
                      <div className="text-[11.5px] font-medium text-[#64748B] tabular-nums whitespace-nowrap mt-0.5">
                        {beneficiaryCode}
                      </div>
                    )}
                  </dd>
                </div>
              )}
              {auditDrawer.delta !== undefined && (
                <div className="flex items-start justify-between gap-4 py-3">
                  <dt className="text-[#64748B] font-medium shrink-0">Points Delta</dt>
                  <dd
                    className={`font-semibold tabular-nums whitespace-nowrap ${
                      auditDrawer.delta > 0
                        ? 'text-[#15803D]'
                        : auditDrawer.delta < 0
                          ? 'text-[#B91C1C]'
                          : 'text-[#334155]'
                    }`}
                  >
                    {auditDrawer.delta > 0 ? '+' : ''}
                    {auditDrawer.delta} pts
                  </dd>
                </div>
              )}
              {meaningfulDetail && (
                <div className="flex items-start justify-between gap-4 py-3 last:pb-0">
                  <dt className="text-[#64748B] font-medium shrink-0">Details</dt>
                  <dd className="text-right text-[#334155] leading-relaxed break-words max-w-[300px]">
                    {meaningfulDetail}
                  </dd>
                </div>
              )}
            </dl>
          </OverlaySheet>
        )
      })()}
      {itemDrawer && (() => {
        const sla = getLiveSlaMeta(itemDrawer, now)
        const handoverId = itemDrawer.handoverId
        const receipts = data.handovers.filter(h => h.items.includes(itemDrawer.id))
        const transfer = receipts.find(h => h.status === 'AWAITING' && h.origin === 'ADMIN_REASSIGN')
        const itemHandover = receipts.filter(h => h.status === 'CONFIRMED' && h.confirmedAt)
          .sort((a, b) => Date.parse(b.confirmedAt!) - Date.parse(a.confirmedAt!))[0]
        const latestTransfer = itemHandover?.id !== handoverId ? itemHandover : undefined
        const donorAccount = itemDrawer.donorUserId ? accById(itemDrawer.donorUserId) : undefined
        const donorName = itemDrawer.donorUserId === null
          ? 'Anonymous Guest (0 pts)'
          : donorAccount?.name ?? itemDrawer.donorName ?? 'Campus User'
        const donorCode = itemDrawer.donorUserId ? donorAccount?.accountCode : undefined
        const techAccount = accById(itemDrawer.ownerTechId)
        const custodyName = transfer ? 'Pending receipt' : techAccount?.name ?? '—'
        const custodyCode = techAccount?.accountCode
        const wipeText = itemDrawer.isHazardous
          ? 'Not required'
          : DATA_WIPE_LABELS[itemDrawer.dataWipeStatus] ?? itemDrawer.dataWipeStatus
        const activeRepairTrack = itemDrawer.activeRepairTrack ?? undefined
        const canReassign =
          !itemDrawer.batchId &&
          itemDrawer.status !== 'HANDOVER_SUBMITTED' &&
          activeTechs.length > 1
        const closeItemDrawer = () => {
          setItemDrawerId(null)
          setItemReturnHandoverId(null)
        }
        const detailRows: [string, React.ReactNode][] = [
          ['Category', CATEGORY_LABELS[itemDrawer.category]],
          ['Size Tier', SIZE_TIER_SHORT_LABELS[itemDrawer.sizeTier]],
          ['Storage Box', itemDrawer.isHazardous ? 'Fireproof Box (Hazardous)' : 'Normal Box'],
          [
            'Bench Weight',
            itemDrawer.actualWeightKg !== null ? kg(itemDrawer.actualWeightKg) : 'Pending Weighing',
          ],
          [
            'SLA Due (MYT)',
            <span
              className={
                sla.tone === 'red'
                  ? 'text-[#B91C1C]'
                  : sla.tone === 'amber'
                    ? 'text-[#92400E]'
                    : ''
              }
            >
              {itemDrawer.slaDueAt ? formatMYTShort(itemDrawer.slaDueAt) : '—'}
            </span>,
          ],
          [
            'Data Wipe',
            <span className={wipeText === 'Pending' ? 'text-[#92400E]' : ''}>{wipeText}</span>,
          ],
          ['Received (MYT)', itemHandover?.confirmedAt ? formatMYTShort(itemHandover.confirmedAt) : '—'],
          [
            transfer || latestTransfer ? 'Original handover' : 'Handover ID',
            handoverId ? (
              <span className="inline-flex items-center gap-1 tabular-nums">
                {handoverId}
                <CopyIdButton value={handoverId} label="Handover ID" />
              </span>
            ) : (
              '—'
            ),
          ],
          ...(latestTransfer ? [['Latest receipt', latestTransfer.id] as [string, string]] : []),
          ...(transfer ? [[
            'Current transfer',
            `${transfer.id} · Awaiting receipt · ${accName(transfer.assignedTechId)}`,
          ] as [string, string]] : []),
          [
            'Donor',
            <div>
              <div>{donorName}</div>
              {donorCode && (
                <div className="text-[11.5px] font-medium text-[#64748B] tabular-nums whitespace-nowrap">
                  {donorCode}
                </div>
              )}
            </div>,
          ],
          [
            'Custody',
            <div>
              <div>{custodyName}</div>
              {custodyCode && (
                <div className="text-[11.5px] font-medium text-[#64748B] tabular-nums whitespace-nowrap">
                  {custodyCode}
                </div>
              )}
            </div>,
          ],
        ]
        return (
          <OverlaySheet
            dismissOnBackdrop
            title="Item Details"
            subtitle="Read-only custody snapshot"
            headerLeftAction={
              itemReturnHandoverId ? (
                <button
                  type="button"
                  onClick={() => {
                    const backId = itemReturnHandoverId
                    setItemDrawerId(null)
                    setItemReturnHandoverId(null)
                    setHandoverDrawerId(backId)
                  }}
                  className="h-8 px-2.5 rounded-[7px] border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-[#EFF6FF] hover:border-[#BFDBFE] text-[12px] font-semibold text-[#1D4ED8] inline-flex items-center gap-1 whitespace-nowrap shrink-0 mt-0.5"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to {itemReturnHandoverId}
                </button>
              ) : undefined
            }
            close={closeItemDrawer}
            footer={
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={closeItemDrawer}
                  className="h-9 px-4 rounded-[8px] border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-[13px] font-semibold text-[#0F172A]"
                >
                  Close
                </button>
                {canReassign && (
                  <button
                    type="button"
                    onClick={() => {
                      const id = itemDrawer.id
                      closeItemDrawer()
                      openReassign([id])
                    }}
                    className="h-9 px-4 rounded-[8px] bg-[#DBEAFE] hover:bg-[#BFDBFE] text-[13px] font-semibold text-[#1D4ED8] inline-flex items-center gap-1.5"
                  >
                    <ArrowRightLeft className="w-3.5 h-3.5" />
                    Reassign Item
                  </button>
                )}
              </div>
            }
          >
            {itemDrawer.photo ? (
              <ItemPhoto
                imageUrl={itemDrawer.photo}
                alt={itemDrawer.model}
                size="lg"
                wide
                onClick={() =>
                  setRejectionPhoto({
                    title: `${itemDrawer.id} · ${itemDrawer.model}`,
                    subtitle: CATEGORY_LABELS[itemDrawer.category],
                    url: itemDrawer.photo,
                  })
                }
              />
            ) : (
              <div className="p-2.5 flex items-center gap-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-[#64748B] text-[12px]">
                <ItemThumbnail item={itemDrawer} />
                No item photo uploaded
              </div>
            )}

            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-1 text-[13.5px] font-bold text-[#334155] tabular-nums">
                  {itemDrawer.id}
                  <CopyIdButton value={itemDrawer.id} label="Item ID" />
                </div>
                <div className="ml-auto">
                  {itemDrawer.status === 'HANDOVER_SUBMITTED' ? (
                    <span className="text-[12px] font-medium text-[#64748B]">SLA Not Started</span>
                  ) : itemDrawer.status === 'AWAITING_BATCH' ? (
                    <span className="text-[12px] font-medium text-[#64748B]">SLA Settled</span>
                  ) : (
                    <SlaText sla={sla} />
                  )}
                </div>
              </div>

              <h3 className="text-[19px] font-extrabold text-[#0F172A] tracking-tight break-words">
                {itemDrawer.model}
              </h3>

              <div className="flex flex-wrap items-center gap-2">
                <StageBadge status={itemDrawer.status} />
                {itemDrawer.status === 'UNDER_REPAIR' && activeRepairTrack && (
                  <Pill tone="blue">
                    {activeRepairTrack === 'SOFTWARE' ? 'Software Track' : 'Hardware Track'}
                  </Pill>
                )}
                {itemDrawer.isHazardous && (
                  <Pill tone="red" icon={AlertTriangle}>
                    Hazardous
                  </Pill>
                )}
              </div>
            </div>

            <dl className="border-t border-[#E2E8F0] pt-4 grid grid-cols-2 gap-x-4 gap-y-3.5">
              {detailRows.map(([label, value]) => (
                <div key={label} className="min-w-0">
                  <dt className="text-[12px] font-medium text-[#64748B]">{label}</dt>
                  <dd className="mt-0.5 text-[13px] font-semibold text-[#0F172A] break-words tabular-nums">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>

            {itemDrawer.status === 'AWAITING_BATCH' && itemDrawer.materials && (
              <div className="border-t border-[#E2E8F0] pt-4 space-y-2.5">
                <div className="text-[12px] font-semibold text-[#475569]">
                  5-Material Breakdown (Read-only)
                </div>
                <SortedWeights
                  weights={itemDrawer.materials}
                  total={sumMaterialWeights(itemDrawer.materials)}
                  totalLabel="Total"
                />
                {itemDrawer.materials.otherNote && (
                  <p className="text-[12px] text-[#64748B]">
                    Other note: <span className="font-medium text-[#334155]">{itemDrawer.materials.otherNote}</span>
                  </p>
                )}
              </div>
            )}
          </OverlaySheet>
        )
      })()}

      {handoverDrawer && (() => {
        const isReassign = handoverDrawer.origin === 'ADMIN_REASSIGN'
        const collectorAccount = accById(handoverDrawer.collectorId)
        const assignedAccount = accById(handoverDrawer.assignedTechId)
        const sourceName = isReassign
          ? handoverDrawer.sourceDisplayName ?? 'Technician'
          : collectorAccount?.name ?? 'Collector'
        const sourceCode = isReassign
          ? handoverDrawer.sourceAccountCode
          : handoverDrawer.collectorAccountCode ?? collectorAccount?.accountCode
        const assignedName = assignedAccount?.name ?? '—'
        const assignedCode = handoverDrawer.assignedTechAccountCode ?? assignedAccount?.accountCode
        const waitMs = Math.max(0, now - Date.parse(handoverDrawer.submittedAt))
        const waitHours = Math.floor(waitMs / 3600000)
        const waitDays = Math.floor(waitHours / 24)
        const waitAge = waitDays >= 1 ? `${waitDays}d ${waitHours % 24}h` : waitHours >= 1 ? `${waitHours}h` : '<1h'
        const memberItems = data.items
          .filter((i) => handoverDrawer.items.includes(i.id))
          .slice()
          .sort((a, b) => a.id.localeCompare(b.id))
        const canReassign = activeTechs.some((t) => t.id !== handoverDrawer.assignedTechId)
        return (
          <OverlaySheet
            dismissOnBackdrop
            title={handoverDrawer.id}
            idCopyValue={handoverDrawer.id}
            idCopyLabel="Handover ID"
            headerBadge={
              <span className="inline-flex items-center rounded-[6px] px-2 py-0.5 bg-[#FEF3C7] text-[#92400E] text-[11.5px] font-semibold whitespace-nowrap">
                Awaiting Tech
              </span>
            }
            subtitle={handoverDrawer.slotId ? shiftLabel(handoverDrawer.slotId) : 'Admin reassignment'}
            close={() => setHandoverDrawerId(null)}
            footer={
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setHandoverDrawerId(null)}
                  className="h-9 px-4 rounded-[8px] border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-[13px] font-semibold text-[#0F172A]"
                >
                  Close
                </button>
                {canReassign && (
                  <button
                    type="button"
                    onClick={() => {
                      const id = handoverDrawer.id
                      const techId = handoverDrawer.assignedTechId
                      setHandoverDrawerId(null)
                      openHandoverReassign(id, techId)
                    }}
                    className="h-9 px-4 rounded-[8px] bg-[#DBEAFE] hover:bg-[#BFDBFE] text-[13px] font-semibold text-[#1D4ED8] inline-flex items-center gap-1.5"
                  >
                    <ArrowRightLeft className="w-3.5 h-3.5" />
                    Reassign Handover
                  </button>
                )}
              </div>
            }
          >
            <div className="rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center rounded-[6px] px-2 py-0.5 bg-white border border-[#E2E8F0] text-[12px] font-semibold text-[#334155]">
                  {isReassign ? 'Admin Reassigned' : 'Collector Handover'}
                </span>
                <span
                  className={`text-[12px] font-semibold tabular-nums ${
                    waitMs > day ? 'text-[#92400E]' : 'text-[#64748B]'
                  }`}
                >
                  Waiting {waitAge}{waitMs > day ? ' · Pending > 24h' : ''}
                </span>
              </div>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2.5 text-[12.5px]">
                <div className="min-w-0">
                  <dt className="text-[#64748B] font-medium">Source</dt>
                  <dd className="mt-0.5">
                    <div className="text-[#0F172A] font-semibold break-words">{sourceName}</div>
                    {sourceCode && (
                      <div className="text-[11.5px] font-medium text-[#64748B] tabular-nums whitespace-nowrap">
                        {sourceCode}
                      </div>
                    )}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-[#64748B] font-medium">Assigned Tech</dt>
                  <dd className="mt-0.5">
                    <div className="text-[#0F172A] font-semibold break-words">{assignedName}</div>
                    {assignedCode && (
                      <div className="text-[11.5px] font-medium text-[#64748B] tabular-nums whitespace-nowrap">
                        {assignedCode}
                      </div>
                    )}
                  </dd>
                </div>
                <div className="min-w-0 sm:col-span-2">
                  <dt className="text-[#64748B] font-medium">Submitted (MYT)</dt>
                  <dd className="text-[#0F172A] font-semibold tabular-nums mt-0.5">
                    {formatMYTShort(handoverDrawer.submittedAt)}
                  </dd>
                </div>
              </dl>
              {isReassign && handoverDrawer.reassignmentReason && (
                <div className="pt-2 border-t border-[#E2E8F0] text-[12.5px]">
                  <div className="text-[#64748B] font-medium">Reassignment Reason</div>
                  <p className="text-[#0F172A] mt-0.5">{handoverDrawer.reassignmentReason}</p>
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              <div className="text-[12px] font-semibold text-[#475569]">
                Member Items ({memberItems.length})
              </div>
              <div className="divide-y divide-[#E2E8F0] rounded-[10px] border border-[#E2E8F0] overflow-hidden">
                {memberItems.map((it) => (
                  <button
                    key={it.id}
                    type="button"
                    onClick={() => {
                      setItemReturnHandoverId(handoverDrawer.id)
                      setHandoverDrawerId(null)
                      setItemDrawerId(it.id)
                    }}
                    className="w-full text-left p-3 bg-white hover:bg-[#F8FAFC] transition flex items-start gap-2.5 text-[12.5px]"
                  >
                    <ItemThumbnail item={it} size="sm" />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#1D4ED8] hover:underline tabular-nums whitespace-nowrap">
                          {it.id}
                        </span>
                        <span className="text-[12px] font-semibold text-[#334155] tabular-nums whitespace-nowrap">
                          {it.actualWeightKg !== null ? kg(it.actualWeightKg) : 'Pending Weighing'}
                        </span>
                      </div>
                      <div className="font-semibold text-[#0F172A] truncate">{it.model}</div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[#64748B]">{CATEGORY_LABELS[it.category]}</span>
                        <StageBadge status={it.status} />
                        {it.isHazardous && (
                          <span className="text-[#B91C1C] font-semibold">Hazardous</span>
                        )}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </OverlaySheet>
        )
      })()}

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

// Keep audit search and CSV labels limited to the original audit events.
const AUDIT_EVENT_LABELS: Record<string, string> = Object.fromEntries([
  'OPS_POINTS_AWARDED', 'OPS_POINTS_REDEEMED', 'ECO_POINTS_AWARDED', 'REWARD_POINTS_REDEEMED',
  'VOUCHER_REDEEMED', 'REWARD_CREATED', 'REWARD_UPDATED', 'REWARD_DEACTIVATED',
  'STAKE_RESET', 'STAKE_TOP_UP', 'SLOT_CLAIMED', 'SLOT_REASSIGNED',
  'DROP_REQUESTED', 'DROP_APPROVED', 'DROP_REJECTED', 'BOOTH_AUTO_CLOSED',
  'BOOTH_EMERGENCY_CLOSED', 'WEEKLY_MISS', 'NO_SHOW', 'NO_SHOW_PENALTY',
  'BOOKING_NO_SHOW', 'NORMAL_QUEUE_NO_SHOW', 'LATE_CANCELLATION', 'HANDOVER_SUBMITTED',
  'HANDOVER_CONFIRMED', 'HANDOVER_CANCELLED', 'WEIGHT_RECORDED', 'WEIGHT_EDITED',
  'REPAIR_STARTED', 'COMPLIANCE_UPDATED', 'SLA_EVALUATED', 'SLA_OVERDUE',
  'ITEM_REASSIGNED', 'BATCH_SUBMITTED', 'BATCH_CONFIRMED', 'DIRECT_REUSE',
  'REPAIRED_TO_REUSE', 'RECYCLED', 'INTAKE_EDITED', 'COL-15',
  'COL-16', 'MISSING', 'PROFILE_UPDATED', 'ADMIN_PROFILE_UPDATED',
  'ACCOUNT_INVITED', 'ACCOUNT_RESEND_INVITE', 'ACCOUNT_DEACTIVATED', 'ACCOUNT_REACTIVATED',
  'ACCOUNT_UNSUSPENDED', 'ACCOUNT_SUSPENDED', 'ACCOUNT_BANNED', 'SETTINGS_UPDATED',
].map((key) => [key, key === 'ECO_POINTS_AWARDED' ? 'Eco Points Awarded' : EVENT_LABELS[key]]))

const AUDIT_ENUM_PHRASES: Record<string, string> = {
  SHIFT_REWARD: 'Shift reward',
  TECH_DISPOSITION: 'Tech disposition',
  PAYOUT: 'Payout',
  STAKE_TOP_UP: 'Stake top-up',
  STAKE_RESET: 'Stake reset',
  NO_SHOW_PENALTY: 'No-show penalty',
  BOOKING_NO_SHOW: 'Priority booking no-show',
  NORMAL_QUEUE_NO_SHOW: 'Normal queue no-show',
  LATE_CANCELLATION: 'Late cancellation',
  VOUCHER_REDEEMED: 'Voucher redeemed',
  WEIGHT_RECORDED: 'Weight recorded',
  WEIGHT_EDITED: 'Weight edited',
  HANDOVER_CONFIRMED: 'Handover confirmed',
  SLA_OVERDUE: 'SLA overdue',
  BATCH_CONFIRMED: 'Batch confirmed',
  WEEKLY_MISS: 'Weekly miss',
  DIRECT_REUSE: 'Direct reuse',
  REPAIRED_TO_REUSE: 'Repaired to reuse',
  RECYCLED: 'Recycled',
  OVERDUE: 'Overdue',
  SOFTWARE: 'Software track',
  HARDWARE: 'Hardware track',
  WIPED: 'Data wiped',
  DATA_WIPED: 'Data wiped',
  STORAGE_REMOVED: 'Storage removed',
  NO_STORAGE: 'No storage',
  NOT_REQUIRED: 'Not required',
  PENDING: 'Pending',
}

const UPPER_SNAKE_RE = /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*$/
const PUNCT_ONLY_RE = /^[\s.,;:!?–—-]+$/
const ACCOUNT_CODE_RE = /^ACC-\d{4}-\d{6}$/
const ACRONYMS = new Set(['SLA', 'ISO', 'ID', 'COL', 'MYT', 'PCB', 'RM', 'QR'])

function formatAuditEventLabel(action: string): string {
  const mapped = AUDIT_EVENT_LABELS[action]
  if (mapped) return mapped
  return action
    .replace(/_/g, ' ')
    .toLowerCase()
    .split(' ')
    .filter(Boolean)
    .map((word) => {
      const upper = word.toUpperCase()
      if (ACRONYMS.has(upper)) return upper
      return word[0].toUpperCase() + word.slice(1)
    })
    .join(' ')
}

function humanizeAuditToken(token: string): string {
  const trimmed = token.trim()
  if (AUDIT_ENUM_PHRASES[trimmed]) return AUDIT_ENUM_PHRASES[trimmed]
  if (UPPER_SNAKE_RE.test(trimmed)) {
    const words = trimmed
      .toLowerCase()
      .split('_')
      .filter(Boolean)
      .map((w) => (ACRONYMS.has(w.toUpperCase()) ? w.toUpperCase() : w))
    if (!words.length) return ''
    const first = words[0]
    words[0] = ACRONYMS.has(first) ? first : first[0].toUpperCase() + first.slice(1)
    return words.join(' ')
  }
  return trimmed
}

function formatAuditRole(actorId: string, account?: Account): string {
  if (actorId === 'SYSTEM') return 'Automated'
  if (!account) return 'Account'
  if (account.role === 'TECHNICIAN') return 'Technician'
  if (account.role === 'COLLECTOR') return 'Collector'
  if (account.role === 'ADMIN') return 'Admin'
  return campusUserLabel(account.email)
}

function cleanAuditDetail(detail: string, ref: string): string {
  const trimmed = humanizeUiEnums(detail ?? '').trim()
  if (!trimmed || PUNCT_ONLY_RE.test(trimmed) || trimmed === ref) return ''
  const parts = trimmed
    .split(' · ')
    .map((p) => p.trim())
    .filter((p) => p && !PUNCT_ONLY_RE.test(p) && p !== ref)
    .map((p) => (UPPER_SNAKE_RE.test(p) ? humanizeAuditToken(p) : p))
  return parts.join(' · ')
}

function getMeaningfulAuditDetail(row: Audit, accounts: Account[]): string | null {
  const cleaned = cleanAuditDetail(row.detail, row.ref)
  if (!cleaned) return null
  if (accounts.some((a) => a.id === cleaned)) return null
  return cleaned
}

function formatAuditActivity(
  row: Audit,
  accById: (id: string | null) => Account | undefined,
  accName: (id: string | null) => string,
): string {
  const cleanDetail = cleanAuditDetail(row.detail, row.ref)
  const beneficiaryName = row.beneficiary ? accName(row.beneficiary) : ''
  const deltaText =
    row.delta !== undefined ? `${row.delta > 0 ? '+' : ''}${row.delta} pts` : ''
  const detailIsAccountCode = ACCOUNT_CODE_RE.test(cleanDetail)
  const detailNote = detailIsAccountCode ? '' : cleanDetail

  if (row.action === 'OPS_POINTS_AWARDED') {
    const parts = [
      deltaText && beneficiaryName
        ? `Awarded ${deltaText} to ${beneficiaryName}`
        : deltaText
          ? `Awarded ${deltaText}`
          : beneficiaryName
            ? `Ops points awarded to ${beneficiaryName}`
            : 'Ops points awarded',
      detailNote,
    ].filter(Boolean)
    return parts.join(' · ')
  }
  if (row.action === 'OPS_POINTS_REDEEMED') {
    const amount = row.delta !== undefined ? `${Math.abs(row.delta)} pts` : ''
    const parts = [
      amount && beneficiaryName
        ? `Redeemed ${amount} for ${beneficiaryName}`
        : amount
          ? `Redeemed ${amount}`
          : 'Ops points redeemed',
      detailNote,
    ].filter(Boolean)
    return parts.join(' · ')
  }
  if (row.action === 'ECO_POINTS_AWARDED') {
    const parts = [
      deltaText && beneficiaryName
        ? `Awarded ${deltaText} to ${beneficiaryName}`
        : deltaText
          ? `Awarded ${deltaText}`
          : 'Eco-Points awarded',
      detailNote,
    ].filter(Boolean)
    return parts.join(' · ')
  }
  if (row.action === 'REWARD_POINTS_REDEEMED') {
    const amount = row.delta !== undefined ? `${Math.abs(row.delta)} pts` : ''
    return [amount ? `Redeemed ${amount}` : 'Reward redeemed', detailNote].filter(Boolean).join(' · ')
  }
  if (row.action === 'STAKE_RESET') {
    return ['Deposit stake reset to 75 pts', detailNote].filter(Boolean).join(' · ')
  }
  if (row.action === 'STAKE_TOP_UP') {
    return [
      deltaText ? `Deposit stake topped up ${deltaText}` : 'Deposit stake topped up',
      beneficiaryName,
    ]
      .filter(Boolean)
      .join(' · ')
  }
  if (row.action === 'NO_SHOW') {
    const target = beneficiaryName || (detailIsAccountCode ? cleanDetail : '')
    return ['No-show penalty', deltaText, target].filter(Boolean).join(' · ')
  }
  if (row.action === 'WEEKLY_MISS') {
    const target = beneficiaryName || (detailIsAccountCode ? cleanDetail : '')
    return ['Weekly shift target missed', deltaText, target].filter(Boolean).join(' · ')
  }
  if (row.action === 'BOOTH_AUTO_CLOSED') {
    const matched = detailIsAccountCode ? undefined : accById(row.detail)
    const target = matched?.name ?? (detailNote || (detailIsAccountCode ? cleanDetail : ''))
    return ['Booth auto-closed after no-show', target].filter(Boolean).join(' · ')
  }
  if (row.action === 'BOOTH_EMERGENCY_CLOSED') {
    return ['Emergency booth closure', detailNote].filter(Boolean).join(' · ')
  }
  if (row.action === 'SLOT_CLAIMED') {
    return ['Shift claimed', detailNote].filter(Boolean).join(' · ')
  }
  if (row.action === 'SLOT_REASSIGNED') {
    return ['Shift reassigned', cleanDetail].filter(Boolean).join(' · ')
  }
  if (row.action === 'DROP_REQUESTED') {
    return cleanDetail || 'Drop request submitted'
  }
  if (row.action === 'DROP_APPROVED') {
    return ['Drop request approved', detailNote].filter(Boolean).join(' · ')
  }
  if (row.action === 'DROP_REJECTED') {
    return ['Drop request rejected', detailNote].filter(Boolean).join(' · ')
  }
  if (row.action === 'BATCH_SUBMITTED') {
    return cleanDetail
      ? /^RCP-/.test(cleanDetail)
        ? `Recycling batch submitted · ${cleanDetail}`
        : cleanDetail
      : 'Recycling batch submitted for admin confirmation'
  }
  if (row.action === 'BATCH_CONFIRMED') {
    return cleanDetail
      ? /^RCP-/.test(cleanDetail)
        ? `Recycling batch confirmed · ${cleanDetail}`
        : cleanDetail
      : 'Recycling batch confirmed as recycled'
  }
  if (row.action === 'HANDOVER_SUBMITTED') {
    return cleanDetail || 'Handover submitted for technician receipt'
  }
  if (row.action === 'HANDOVER_CONFIRMED') {
    return cleanDetail || 'Handover receipt confirmed'
  }
  if (row.action === 'HANDOVER_CANCELLED') {
    return ['Handover cancelled', detailNote].filter(Boolean).join(' · ')
  }
  if (row.action === 'WEIGHT_EDITED') {
    return detailNote ? `Weight updated: ${detailNote}` : 'Item weight updated'
  }
  if (row.action === 'REPAIR_STARTED') {
    return detailNote ? `Repair started · ${detailNote}` : 'Repair started'
  }
  if (row.action === 'COMPLIANCE_UPDATED') {
    return detailNote ? `Compliance updated · ${detailNote}` : 'Data compliance updated'
  }
  if (row.action === 'SLA_EVALUATED') {
    return detailNote ? `SLA evaluated · ${detailNote}` : 'SLA evaluated'
  }
  if (row.action === 'ITEM_REASSIGNED') {
    return ['Custody reassigned', cleanDetail].filter(Boolean).join(' · ')
  }
  if (row.action === 'DIRECT_REUSE') {
    return detailNote ? `Marked for direct reuse · ${detailNote}` : 'Marked for direct reuse'
  }
  if (row.action === 'REPAIRED_TO_REUSE') {
    return detailNote ? `Repaired for reuse · ${detailNote}` : 'Repaired for reuse'
  }
  if (row.action === 'RECYCLED') {
    return detailNote ? `Completed recycling · ${detailNote}` : 'Completed recycling'
  }
  if (row.action === 'COL-15') {
    return detailNote ? `Non-e-waste rejected · ${detailNote}` : 'Non-e-waste item rejected'
  }
  if (row.action === 'COL-16') {
    return ['Walk-in collection logged', detailNote].filter(Boolean).join(' · ')
  }
  if (row.action === 'SETTINGS_UPDATED') {
    return cleanDetail || 'System settings updated'
  }
  if (row.action === 'PROFILE_UPDATED' || row.action === 'ADMIN_PROFILE_UPDATED') {
    return cleanDetail || 'Profile updated'
  }
  if (row.action === 'ACCOUNT_INVITED') {
    return cleanDetail ? `Staff invitation sent to ${cleanDetail}` : 'Staff invitation sent'
  }
  if (row.action === 'ACCOUNT_RESEND_INVITE') {
    return cleanDetail ? `Invitation resent to ${cleanDetail}` : 'Staff invitation resent'
  }
  if (cleanDetail) return cleanDetail
  return formatAuditEventLabel(row.action)
}

function AuditEventPill({ action }: { action: string }) {
  const isError =
    /NO_SHOW|SUSPENDED|BANNED|MISS|DELETE|EXPIRE|DEACTIVATED|AUTO_CLOSED|EMERGENCY_CLOSED|REJECTED|MISSING|COL-15/.test(
      action,
    )
  const isWarn = /DROP_REQUESTED|WEIGHT_EDITED|HANDOVER_SUBMITTED|HANDOVER_CANCELLED|REASSIGNED|OVERDUE/.test(
    action,
  )
  const isGood =
    /CONFIRMED|AWARDED|REACTIVATED|UNSUSPENDED|APPROVED|REUSE|RECYCLED/.test(action)
  const isNeutral = /STAKE_RESET|STAKE_TOP_UP|PROFILE_UPDATED|SETTINGS_UPDATED/.test(action)
  const cls = isError
    ? 'bg-[#FEE2E2] text-[#B91C1C]'
    : isWarn
      ? 'bg-[#FEF3C7] text-[#92400E]'
      : isGood
        ? 'bg-[#DCFCE7] text-[#15803D]'
        : isNeutral
          ? 'bg-[#F1F5F9] text-[#334155]'
          : 'bg-[#EFF6FF] text-[#1D4ED8]'
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-[6px] text-[12px] font-semibold whitespace-nowrap ${cls}`}
    >
      {formatAuditEventLabel(action)}
    </span>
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
      <tr className="max-lg:block lg:bg-slate-50/80 lg:border-y lg:border-slate-200/80">
        <td colSpan={5} className="py-2 px-3 xl:px-5 font-semibold text-slate-500">
          <span className="text-xs">{label}</span>
        </td>
      </tr>
      {rows.map((r, i) => {
        const actorObj = accById(r.actor)
        const activity = formatAuditActivity(r, accById, accName)
        return (
          <tr
            key={r.id || r.at + r.ref + i}
            tabIndex={0}
            onClick={() => onSelect(r)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onSelect(r)
              }
            }}
            className="max-lg:rounded-xl max-lg:border max-lg:border-slate-200 max-lg:bg-white max-lg:p-3.5 md:max-lg:px-5 md:max-lg:py-4 max-lg:shadow-[0_1px_2px_rgba(15,30,54,0.04)] max-lg:wrap-break-word max-lg:grid max-lg:grid-cols-[minmax(0,1fr)_auto] max-lg:items-center max-lg:gap-x-2 max-lg:before:col-span-full max-lg:before:row-start-4 max-lg:before:mt-2.5 max-lg:before:border-t max-lg:before:border-slate-100 max-lg:before:pt-2.5 lg:border-b lg:border-slate-100 lg:last:border-b-0 lg:hover:bg-slate-50 focus-visible:outline-none focus-visible:bg-[#EFF6FF] cursor-pointer transition-colors"
          >
            <td className="max-lg:row-start-5 max-lg:col-start-1 max-lg:flex max-lg:flex-wrap max-lg:items-baseline max-lg:gap-x-2 py-3 pl-3 pr-1.5 xl:pl-5 xl:pr-3 tabular-nums align-middle">
              <div className="text-[13px] font-medium text-[#0F172A]">{myt(r.at).slice(-5)}</div>
              <div className="mt-0.5 text-xs font-medium text-slate-500">{r.id}</div>
            </td>
            <td className="max-lg:row-start-1 max-lg:col-start-1 max-lg:self-start min-w-0 wrap-break-word py-3 px-1.5 xl:px-3 align-middle">
              <div className={`${accName(r.actor) === '—' ? 'max-lg:hidden' : ''} text-[13px] font-semibold text-[#0F172A]`}>{accName(r.actor)}</div>
              <div className="mt-0.5 text-xs font-medium text-slate-500">
                {formatAuditRole(r.actor, actorObj)}
              </div>
            </td>
            <td className="max-lg:row-start-1 max-lg:col-start-2 max-lg:max-w-36 md:max-lg:max-w-56 max-lg:self-start max-lg:justify-self-end max-lg:[&>span]:text-[11px] max-xl:[&>span]:px-1.5 [&>span]:max-w-full [&>span]:whitespace-normal [&>span]:wrap-break-word [&>span]:leading-snug py-3 px-1.5 xl:px-3 align-middle">
              <AuditEventPill action={r.action} />
            </td>
            <td className="max-lg:row-start-2 max-lg:mt-1 max-lg:col-span-full py-3 px-1.5 xl:px-3 text-slate-700 leading-snug align-middle wrap-break-word">
              {activity}
            </td>
            <td className="max-lg:contents py-3 pl-1.5 pr-3 xl:pl-3 xl:pr-5 text-right align-middle">
              <span className="max-lg:contents lg:flex items-center justify-end gap-1 text-[13px] font-semibold text-[#1D4ED8] tabular-nums">
                <span className={`min-w-0 [overflow-wrap:anywhere] max-lg:row-start-3 max-lg:col-span-full max-lg:text-left max-lg:text-slate-500 ${r.ref === '—' ? 'max-lg:hidden' : ''}`}>{r.ref}</span>
                <span className="lg:contents max-lg:row-start-5 max-lg:col-start-2 max-lg:justify-self-end max-lg:flex max-lg:items-center"><span className="lg:hidden">Details</span><ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0" aria-hidden="true" /></span>
              </span>
            </td>
          </tr>
        )
      })}
    </>
  )
}
