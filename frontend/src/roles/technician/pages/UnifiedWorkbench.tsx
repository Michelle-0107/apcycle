import { CATEGORY_LABELS } from '@/shared/components/formatLabels'
import { BoundedSelect } from '@/shared/components/BoundedSelect'
import { useAuthoritativeNow } from '@/shared/components/useAuthoritativeNow'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  HardDrive,
  Lock,
} from 'lucide-react'
import { useStaffWorkspace } from '@/state/AppContext'
import { kg } from '@/lib/format'
import type { Item } from '@/types'
import { SearchBox } from '@/shared/components/SearchBox'
import { Pill } from '@/shared/components/Pill'
import { CopyIdButton } from '@/shared/components/CopyIdButton'
import { ItemThumbnail, LightboxModal, openFromRow } from '@/shared/components/uiHelpers'
import {
  BatchDetailDrawer,
  DISPOSITION_LABELS,
  formatMYTShort,
  getLiveSlaMeta,
  SlaText,
  StageBadge,
} from '@/shared/components/BatchArtifacts'
import { ItemDetailPage } from './ItemDetailPage'

const OPEN_STATUSES = ['INSPECTING', 'UNDER_REPAIR', 'AWAITING_BATCH']
const COMPLETED_STATUSES = ['REUSED', 'RECYCLED']

export function UnifiedWorkbench() {
  const { data } = useStaffWorkspace()
  const [search, setSearch] = useState('')
  const [stageTab, setStageTab] = useState('ALL')
  const [flagFilter, setFlagFilter] = useState('All Flags')
  const [sortBy, setSortBy] = useState<'sla_urgency' | 'weight_desc' | 'id_asc'>('sla_urgency')
  const [slaRiskActive, setSlaRiskActive] = useState(false)
  const [pendingWeight, setPendingWeight] = useState(false)
  const [selectedItemId, setSelectedItemId] = useState('')
  const [openBatchId, setOpenBatchId] = useState('')
  const [lightboxMedia, setLightboxMedia] = useState<{
    title: string
    subtitle?: string
    content: ReactNode
  } | null>(null)

  const nowMs = useAuthoritativeNow()
  const myItems = useMemo(
    () => data.items.filter((i) => i.ownerTechId === data.me.id),
    [data.items, data.me.id],
  )
  const batchesMap = useMemo(
    () => Object.fromEntries(data.batches.map((b) => [b.id, b])),
    [data.batches],
  )

  useEffect(() => {
    setSelectedItemId('')
    setOpenBatchId('')
    setLightboxMedia(null)
  }, [data.me.id])

  useEffect(() => {
    if (selectedItemId && !myItems.some((i) => i.id === selectedItemId)) {
      setSelectedItemId('')
      setLightboxMedia(null)
    }
  }, [selectedItemId, myItems])

  useEffect(() => {
    if (openBatchId && !batchesMap[openBatchId]) {
      setOpenBatchId('')
      setLightboxMedia(null)
    }
  }, [openBatchId, batchesMap])

  const selectedItem = myItems.find((i) => i.id === selectedItemId)
  if (selectedItem) {
    return (
      <>
        <ItemDetailPage
          item={selectedItem}
          back={() => setSelectedItemId('')}
          onOpenBatch={(batchId) => setOpenBatchId(batchId)}
        />
        {openBatchId && batchesMap[openBatchId] && (
          <BatchDetailDrawer
            batch={batchesMap[openBatchId]}
            auditLogs={data.auditLogs}
            accounts={data.accounts}
            onPreview={setLightboxMedia}
            onJumpToItem={(id) => {
              setOpenBatchId('')
              setSelectedItemId(id)
            }}
            onClose={() => setOpenBatchId('')}
          />
        )}
        {lightboxMedia && (
          <LightboxModal media={lightboxMedia} onClose={() => setLightboxMedia(null)} />
        )}
      </>
    )
  }

  const openItems = myItems.filter((i) => OPEN_STATUSES.includes(i.status))
  const completedItems = myItems.filter((i) => COMPLETED_STATUSES.includes(i.status))

  const tabCounts: Record<string, number> = {
    ALL: openItems.length,
    INSPECTING: openItems.filter((i) => i.status === 'INSPECTING').length,
    UNDER_REPAIR: openItems.filter((i) => i.status === 'UNDER_REPAIR').length,
    AWAITING_BATCH: openItems.filter((i) => i.status === 'AWAITING_BATCH').length,
    COMPLETED: completedItems.length,
  }

  const sourceList =
    stageTab === 'COMPLETED'
      ? completedItems
      : stageTab === 'ALL'
        ? openItems
        : openItems.filter((it) => it.status === stageTab)

  const flags: Record<string, (it: Item) => boolean> = {
    Hazardous: (it) => it.isHazardous,
    'Wipe Pending': (it) => !it.isHazardous && it.dataWipeStatus === 'PENDING',
    'Ready to Pack': (it) => it.status === 'AWAITING_BATCH' && !it.batchId,
    'Locked in Batch': (it) => Boolean(it.batchId && batchesMap[it.batchId]?.status === 'PENDING_ADMIN'),
  }

  const flagged = sourceList.filter((it) => !flags[flagFilter] || flags[flagFilter](it))
  const kpiAtRisk = flagged.filter(
    (it) => (!pendingWeight || it.actualWeightKg === null) && getLiveSlaMeta(it, nowMs).isAtRisk,
  ).length
  const unweighed = flagged.filter(
    (it) => it.actualWeightKg === null && (!slaRiskActive || getLiveSlaMeta(it, nowMs).isAtRisk),
  ).length

  const q = search.trim().toLowerCase()
  const filteredItems = sourceList
    .filter((item) => {
      if (q) {
        const hay = `${item.id} ${item.model} ${CATEGORY_LABELS[item.category]} ${item.batchId || ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      if (pendingWeight && item.actualWeightKg !== null) return false
      if (flags[flagFilter] && !flags[flagFilter](item)) return false
      if (slaRiskActive && !getLiveSlaMeta(item, nowMs).isAtRisk) return false
      return true
    })
    .sort((a, b) => {
      if (sortBy === 'sla_urgency') {
        const sa = getLiveSlaMeta(a, nowMs)
        const sb = getLiveSlaMeta(b, nowMs)
        if (sa.sortGroup !== sb.sortGroup) return sa.sortGroup - sb.sortGroup
        if (sa.sortGroup < 3) return sa.sortDiff - sb.sortDiff
        return Date.parse(b.createdAt) - Date.parse(a.createdAt)
      }
      if (sortBy === 'weight_desc') return (b.actualWeightKg ?? -1) - (a.actualWeightKg ?? -1)
      return a.id.localeCompare(b.id)
    })

  const hasFilters =
    pendingWeight ||
    slaRiskActive ||
    search.trim() !== '' ||
    flagFilter !== 'All Flags' ||
    sortBy !== 'sla_urgency' ||
    stageTab !== 'ALL'

  const resetFilters = () => {
    setSearch('')
    setSlaRiskActive(false)
    setPendingWeight(false)
    setFlagFilter('All Flags')
    setSortBy('sla_urgency')
    setStageTab('ALL')
  }

  const tabs = [
    { key: 'ALL', label: 'All Open', count: tabCounts.ALL },
    { key: 'INSPECTING', label: 'Inspecting', count: tabCounts.INSPECTING },
    { key: 'UNDER_REPAIR', label: 'Under Repair', count: tabCounts.UNDER_REPAIR },
    { key: 'AWAITING_BATCH', label: 'Awaiting Batch', count: tabCounts.AWAITING_BATCH },
    { key: 'COMPLETED', label: 'Completed', count: tabCounts.COMPLETED },
  ]

  const quickMatches = sourceList.filter(
    (it) =>
      (!pendingWeight || it.actualWeightKg === null) &&
      (!slaRiskActive || getLiveSlaMeta(it, nowMs).isAtRisk),
  )
  const flagOptions = [
    'All Flags',
    ...Object.keys(flags).filter((key) => key === flagFilter || quickMatches.some(flags[key])),
  ]

  const renderFlags = (item: Item) => {
    const batch = item.batchId ? batchesMap[item.batchId] : null
    const isLockedPending = batch?.status === 'PENDING_ADMIN'
    return (
      <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs [overflow-wrap:anywhere]">
        {item.isHazardous && (
          <Pill tone="red" icon={AlertTriangle}>
            Hazardous
          </Pill>
        )}
        {!item.isHazardous && item.dataWipeStatus === 'PENDING' && (
          <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
            <HardDrive className="w-3.5 h-3.5" />
            Wipe Pending
          </span>
        )}
        {!item.isHazardous && ['DATA_WIPED', 'STORAGE_REMOVED'].includes(item.dataWipeStatus) && (
          <span className="inline-flex items-center gap-1 text-slate-600">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            {item.dataWipeStatus === 'DATA_WIPED' ? 'Data Wiped' : 'Storage Removed'}
          </span>
        )}
        {!item.isHazardous && item.dataWipeStatus === 'NO_STORAGE' && (
          <span aria-label="No Storage" className="text-slate-500">
            —
          </span>
        )}
        {isLockedPending && batch && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              setOpenBatchId(batch.id)
            }}
            className="inline-flex items-center gap-1 text-slate-600 hover:text-[#1D4ED8] hover:underline font-semibold tabular-nums"
            title={`Open batch ${batch.id}`}
          >
            <Lock className="w-3 h-3 shrink-0" />
            {batch.id}
          </button>
        )}
      </div>
    )
  }

  const renderWeight = (item: Item) =>
    item.actualWeightKg !== null ? (
      <span className="font-semibold text-[#0F172A] tabular-nums">{kg(item.actualWeightKg)}</span>
    ) : (
      <span className="text-amber-700 text-[12px] font-medium">Unweighed</span>
    )

  const renderIdentity = (item: Item) => (
    <div className="ap-identity flex min-w-0 items-center xl:gap-3">
      <ItemThumbnail item={item} size="sm" />
      <div className="min-w-0 flex-1">
        <button
          type="button"
          data-row-action
          title={item.model}
          className="text-left text-[13px] font-semibold text-slate-900 group-hover:text-[#1D4ED8] transition-colors whitespace-normal overflow-visible [overflow-wrap:anywhere]"
        >
          {item.model}
        </button>
        <div className="flex flex-wrap items-center gap-x-1 text-xs font-medium text-slate-500 tabular-nums">
          <span className="whitespace-nowrap">{item.id}</span>
          <CopyIdButton value={item.id} label="Item ID" />
          <span className="ap-category max-xl:w-full whitespace-normal overflow-visible [overflow-wrap:anywhere]">
            <span className="ap-category-dot">· </span>{CATEGORY_LABELS[item.category]}
          </span>
        </div>
      </div>
    </div>
  )

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-[20px] sm:text-[22px] font-extrabold text-[#0F172A] tracking-tight truncate">
          Unified Workbench
        </h1>
      </div>

      <div className="min-w-0 lg:bg-white lg:rounded-xl lg:border lg:border-slate-200 lg:shadow-[0_1px_3px_rgba(15,30,54,0.05)]">
        {/* Mobile Flat Filter Bar (directly on canvas, away from top-right FAB) */}
        <div className="lg:hidden space-y-2.5 mb-3">
          <SearchBox
            value={search}
            onChange={setSearch}
            placeholder="Search item ID, model, or batch"
            className="w-full [&_input]:h-10 [&_input]:rounded-xl [&_input]:bg-white [&_input]:border-slate-200"
          />

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <BoundedSelect
              ariaLabel="Filter by stage"
              value={stageTab}
              onChange={(value) => {
                if (value === stageTab) return
                setFlagFilter('All Flags')
                setStageTab(value)
              }}
              options={tabs.map((tab) => ({ value: tab.key, label: `${tab.label} (${tab.count})` }))}
              minMenuWidth={205}
              compact
              triggerClassName="font-medium w-full h-10 rounded-xl bg-white border-slate-200 text-slate-800"
            />

            <BoundedSelect
              ariaLabel="Filter by compliance flag"
              value={flagFilter}
              onChange={setFlagFilter}
              options={flagOptions.map((value) => ({ value, label: value }))}
              minMenuWidth={205}
              compact
              triggerClassName="font-medium w-full h-10 rounded-xl bg-white border-slate-200 text-slate-800"
            />

            <div className="col-span-2 sm:col-span-1">
              <BoundedSelect
                ariaLabel="Sort items"
                value={sortBy}
                onChange={(value) => setSortBy(value as typeof sortBy)}
                options={[
                  { value: 'sla_urgency', label: 'Sort: SLA Urgency' },
                  { value: 'weight_desc', label: 'Sort: Weight' },
                  { value: 'id_asc', label: 'Sort: Item ID' },
                ]}
                minMenuWidth={205}
                compact
                triggerClassName="font-medium w-full h-10 rounded-xl bg-white border-slate-200 text-slate-800"
              />
            </div>
          </div>

          {hasFilters && (
            <div className="flex items-center justify-between px-0.5 text-xs font-medium text-slate-500">
              <span className="tabular-nums">
                Showing {filteredItems.length} of {sourceList.length} items
              </span>
              <button
                type="button"
                onClick={resetFilters}
                className="text-[#1D4ED8] font-semibold"
              >
                Reset filters
              </button>
            </div>
          )}
        </div>

        {/* Desktop Filter Bar */}
        <div className="hidden lg:grid grid-cols-[minmax(0,1fr)_auto] xl:grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 px-4 py-3 xl:gap-3 xl:px-5">
          <div className="contents">
            <SearchBox
              value={search}
              onChange={setSearch}
              placeholder="Search item ID, model, or batch"
              className="min-w-0 [&_input]:bg-white [&_input:placeholder-shown]:pr-2"
            />

            <div className="flex items-center gap-2 xl:col-start-2">
              <BoundedSelect
                ariaLabel="Filter by compliance flag"
                value={flagFilter}
                onChange={setFlagFilter}
                options={flagOptions.map((value) => ({ value, label: value }))}
                minMenuWidth={210}
                compact
                triggerClassName="font-medium w-auto bg-white border-slate-200 text-slate-800"
              />

              <BoundedSelect
                ariaLabel="Sort items"
                value={sortBy}
                onChange={(value) => setSortBy(value as typeof sortBy)}
                options={[
                  { value: 'sla_urgency', label: 'Sort: SLA Urgency' },
                  { value: 'weight_desc', label: 'Sort: Weight' },
                  { value: 'id_asc', label: 'Sort: Item ID' },
                ]}
                minMenuWidth={205}
                compact
                triggerClassName="font-medium w-auto bg-white border-slate-200 text-slate-800"
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 text-xs font-medium lg:max-xl:col-start-2 lg:max-xl:row-start-3 xl:col-start-3 xl:row-start-1">
              <span className="text-[#64748B] tabular-nums">
                Showing {filteredItems.length} of {sourceList.length} items
              </span>
              {hasFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-[#1D4ED8] hover:underline font-semibold"
                >
                  Reset filters
                </button>
              )}
            </div>
          </div>

          <div className="contents">
            <div className="col-span-full row-start-2 min-w-0 xl:col-span-2">
              <div className="ap-stages inline-flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-lg">
                {tabs.map((tab) => {
                  const active = stageTab === tab.key
                  return (
                    <button
                      key={tab.key}
                      aria-pressed={active}
                      type="button"
                      onClick={() => {
                        if (tab.key === stageTab) return
                        setFlagFilter('All Flags')
                        setStageTab(tab.key)
                      }}
                      className={`inline-flex items-center gap-1 h-7 px-2 rounded-md text-[12px] font-semibold transition-all whitespace-nowrap ${
                        active
                          ? 'bg-blue-50/80 text-[#1D4ED8] ring-1 ring-blue-200'
                          : 'text-[#64748B] hover:text-[#0F172A]'
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span
                        className={`px-1.5 rounded-full text-[11px] font-bold tabular-nums leading-tight ${
                          active ? 'bg-slate-900/10 text-[#0F172A]' : 'bg-slate-200/80 text-slate-600'
                        }`}
                      >
                        {tab.count}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="ap-quick flex items-center gap-2 lg:max-xl:row-start-3 xl:col-start-3 xl:row-start-2 xl:justify-self-end">
              {[
                {
                  label: 'SLA At Risk',
                  count: kpiAtRisk,
                  active: slaRiskActive,
                  toggle: () => setSlaRiskActive((v) => !v),
                  dot: 'bg-red-600',
                  activeCls: 'bg-red-50 text-[#B91C1C] border-red-300 ring-1 ring-red-200',
                },
                {
                  label: 'Unweighed',
                  count: unweighed,
                  active: pendingWeight,
                  toggle: () => setPendingWeight((v) => !v),
                  dot: 'bg-amber-500',
                  activeCls: 'bg-amber-50 text-amber-800 border-amber-300 ring-1 ring-amber-200',
                },
              ].map((pill) => (
                <button
                  type="button"
                  key={pill.label}
                  disabled={!pill.active && !pill.count}
                  aria-pressed={pill.active}
                  onClick={pill.toggle}
                  className={`inline-flex items-center gap-1.5 h-9 px-2.5 border rounded-md text-[12px] font-semibold disabled:opacity-50 disabled:cursor-not-allowed transition-colors ${
                    pill.active
                      ? pill.activeCls
                      : 'bg-white border-slate-200 text-slate-700 enabled:hover:bg-slate-50'
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${pill.dot}`} />
                  <span>{pill.label}</span>
                  <span className="tabular-nums text-[11px]">{pill.count}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Mobile Card View */}
        <div className="lg:hidden space-y-2.5">
          {filteredItems.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,30,54,0.04)] py-10 px-4 text-center space-y-2">
              <p className="text-[13.5px] font-semibold text-[#0F172A]">
                No matching items.
              </p>
              {hasFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-[12px] font-semibold text-[#1D4ED8] hover:underline"
                >
                  Reset filters
                </button>
              )}
            </div>
          ) : (
            filteredItems.map((item) => {
              const sla = getLiveSlaMeta(item, nowMs)
              const batch = item.batchId ? batchesMap[item.batchId] : null
              const isLockedPending = batch?.status === 'PENDING_ADMIN'
              const showSlaDeadline =
                item.slaDueAt &&
                !item.slaEvaluated &&
                (item.status === 'INSPECTING' || item.status === 'UNDER_REPAIR')
              return (
                <div
                  key={item.id}
                  onClick={(e) => openFromRow(e, () => setSelectedItemId(item.id))}
                  className={`group grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2 gap-y-2.5 rounded-xl border p-3.5 md:px-5 md:py-4 cursor-pointer transition-colors ${
                    item.isHazardous
                      ? 'border-red-200 bg-red-50/40 shadow-[inset_3px_0_0_#DC2626]'
                      : 'bg-white border-slate-200 shadow-[0_1px_2px_rgba(15,30,54,0.04)]'
                  }`}
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    <ItemThumbnail item={item} size="sm" />
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        data-row-action
                        title={item.model}
                        className="block text-left text-sm font-bold leading-5 text-slate-900 group-hover:text-[#1D4ED8] transition-colors [overflow-wrap:anywhere]"
                      >
                        {item.model}
                      </button>
                      <div className="mt-1 flex flex-wrap gap-x-1 text-xs font-medium text-slate-500 tabular-nums">
                        <span className="whitespace-nowrap">{item.id}</span>
                        <span className="max-md:w-full"><span className="max-md:hidden">· </span>{CATEGORY_LABELS[item.category]}</span>
                      </div>
                    </div>
                  </div>
                  <StageBadge status={item.status} />

                  <div className="col-span-full space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2 md:justify-start md:gap-5">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        {item.isHazardous && (
                          <Pill tone="red" icon={AlertTriangle}>
                            Hazardous
                          </Pill>
                        )}
                        {!item.isHazardous && item.dataWipeStatus === 'PENDING' && (
                          <span className="inline-flex items-center gap-1 text-amber-700 text-[11.5px] font-medium">
                            <HardDrive className="w-3 h-3 shrink-0" />
                            Wipe Pending
                          </span>
                        )}
                        {isLockedPending && batch && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              setOpenBatchId(batch.id)
                            }}
                            className="inline-flex items-center gap-1 text-slate-600 hover:text-[#1D4ED8] hover:underline text-[11.5px] font-semibold tabular-nums"
                            title={`Open batch ${batch.id}`}
                          >
                            <Lock className="w-3 h-3 shrink-0" />
                            {batch.id}
                          </button>
                        )}
                      </div>
                      <span className="shrink-0 text-right text-[13px]">{renderWeight(item)}</span>
                    </div>

                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-t border-slate-100 pt-2.5">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <SlaText sla={sla} />
                        {showSlaDeadline && (
                          <span className="text-xs font-medium text-slate-500 tabular-nums">
                            {item.isHazardous ? `${data.settings.hazardHours}h Hazardous` : `${data.settings.normalHours}h Normal`} · Due {formatMYTShort(item.slaDueAt)}
                          </span>
                        )}
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#1D4ED8] shrink-0" />
                    </div>
                  </div>
                </div>
              )
            })
          )}
        </div>

        {/* Desktop Table View */}
        <div className="hidden min-w-0 lg:block">
          <table className="w-full table-fixed text-left border-collapse">
            <colgroup>
              <col />
              <col className="w-[126px] xl:w-[158px]" />
              <col className="w-[148px] xl:w-[232px]" />
              <col className="w-[126px] xl:w-[224px]" />
              <col className="w-[90px] xl:w-[104px]" />
              <col className="w-[30px] xl:w-[40px]" />
            </colgroup>
            <thead className="bg-slate-50/80 border-y border-slate-200/80">
              <tr className="[&>th]:h-10 [&>th]:text-xs [&>th]:leading-4 [&>th]:font-semibold [&>th]:normal-case [&>th]:tracking-normal [&>th]:text-slate-600">
                <th className="pl-3 pr-1 xl:pl-5 xl:pr-3">Item</th>
                <th className="px-1.5 xl:px-3">Stage</th>
                <th className="px-2 xl:px-3">SLA</th>
                <th className="px-1.5 xl:px-3">Flags</th>
                <th className="px-2 xl:px-3 text-right">Weight</th>
                <th className="pr-3 xl:pr-5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-[13px]">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 px-4 text-center text-[13.5px] text-slate-500">
                    No items match your search or filters.
                    {hasFilters && (
                      <button
                        type="button"
                        onClick={resetFilters}
                        className="ml-2 text-[#1D4ED8] font-semibold hover:underline"
                      >
                        Reset filters
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => {
                  const sla = getLiveSlaMeta(item, nowMs)
                  const activeTrack = item.activeRepairTrack
                  return (
                    <tr
                      key={item.id}
                      onClick={(e) => openFromRow(e, () => setSelectedItemId(item.id))}
                      className={`cursor-pointer transition-colors group ${
                        item.isHazardous
                          ? 'bg-red-50/20 hover:bg-red-50/45'
                          : 'hover:bg-slate-50'
                      }`}
                    >
                      <td
                        className={`pl-3 pr-1 xl:pl-5 xl:pr-3 py-3 align-middle ${
                          item.isHazardous ? 'shadow-[inset_3px_0_0_#DC2626]' : ''
                        }`}
                      >
                        {renderIdentity(item)}
                      </td>
                      <td className="px-1.5 xl:px-3 py-3 align-middle lg:max-xl:[&>div>span]:px-1.5">
                        <div className="flex flex-col items-start gap-1">
                          <StageBadge status={item.status} />
                          {item.status === 'UNDER_REPAIR' && activeTrack && (
                            <span className="text-[12px] font-semibold text-violet-600 pl-0.5">
                              {activeTrack === 'SOFTWARE' ? 'Software Track' : 'Hardware Track'}
                            </span>
                          )}
                          {COMPLETED_STATUSES.includes(item.status) && item.outcome && (
                            <span className="text-[12px] text-[#64748B] pl-0.5">
                              {DISPOSITION_LABELS[item.outcome] || item.outcome}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-2 xl:px-3 py-3 align-middle [&>span]:whitespace-normal">
                        <SlaText sla={sla} />
                        {item.slaDueAt && !item.slaEvaluated && (item.status === 'INSPECTING' || item.status === 'UNDER_REPAIR') && (
                          <div className="text-xs text-slate-500 tabular-nums mt-0.5">
                            {item.isHazardous ? `${data.settings.hazardHours}h Hazardous` : `${data.settings.normalHours}h Normal`} <span className="max-xl:block"><span className="max-xl:hidden">· </span>Due {formatMYTShort(item.slaDueAt)}</span>
                          </div>
                        )}
                      </td>
                      <td className="px-1.5 xl:px-3 py-3 align-middle">{renderFlags(item)}</td>
                      <td className="px-2 xl:px-3 py-3 align-middle text-right">{renderWeight(item)}</td>
                      <td className="pr-3 xl:pr-5 py-3 align-middle text-right text-slate-400 group-hover:text-[#1D4ED8] transition-colors">
                        <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition-all ml-auto" />
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {openBatchId && batchesMap[openBatchId] && (
        <BatchDetailDrawer
          batch={batchesMap[openBatchId]}
          auditLogs={data.auditLogs}
          accounts={data.accounts}
          onPreview={setLightboxMedia}
          onJumpToItem={(id) => {
            setOpenBatchId('')
            setSelectedItemId(id)
          }}
          onClose={() => setOpenBatchId('')}
        />
      )}

      {lightboxMedia && (
        <LightboxModal media={lightboxMedia} onClose={() => setLightboxMedia(null)} />
      )}
    </div>
  )
}
