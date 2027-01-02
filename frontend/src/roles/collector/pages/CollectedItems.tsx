import { DialogSummaryCard, DialogSummaryRow } from '@/shared/components/DialogSummaryCard'
import { CATEGORY_LABELS } from '@/shared/components/formatLabels'
import { BoundedSelect } from '@/shared/components/BoundedSelect'
import { usePendingPhoto } from '../usePendingPhoto'
import { useState } from 'react'
import {
  Boxes,
  ChevronRight,
  Info,
  Printer,
  ShieldAlert,
} from 'lucide-react'
import { useStaffWorkspace } from '@/state/AppContext'
import { api } from '@/services'
import { ApiError } from '@/services/contract'
import { shiftWindow } from '@/shared/components/referenceLabels'
import { myt } from '@/lib/format'
import { categories, type Category, type Handover, type Item, type SizeTier } from '@/types'
import { SIZE_TIER_LABELS, SIZE_TIER_OPTIONS, SIZE_TIER_SHORT_LABELS } from '@/shared/components/DeviceFields'
import { SearchBox } from '@/shared/components/SearchBox'
import { Pill } from '@/shared/components/Pill'
import { CopyIdButton } from '@/shared/components/CopyIdButton'
import { CenteredModal } from '@/shared/components/CenteredModal'
import { ConfirmDialog } from '@/shared/components/ConfirmDialog'
import { ItemThumbnail } from '@/shared/components/uiHelpers'
import { EvidencePhotoPanel, ItemTagLabelModal } from './CounterCollection'

function technician(h: Handover) {
  return [h.assignedTechName?.trim(), h.assignedTechAccountCode].filter(Boolean).join(' · ') || 'Assigned technician'
}

function itemCount(count: number) {
  return `${count} item${count === 1 ? '' : 's'}`
}

type ItemGroup = {
  slotId: string
  stage: 'shift' | 'awaiting' | 'confirmed'
  handover?: Handover
  items: Item[]
}

function canCancel(h: Handover, collectorId: string) {
  return h.status === 'AWAITING' && h.origin !== 'ADMIN_REASSIGN' && h.collectorId === collectorId
}


type FilterTab = 'All' | 'In Active Shift' | 'Pending Handover' | 'Awaiting Tech' | 'Handed Over'

export function CollectedItems() {
  const { data, run, pending } = useStaffWorkspace()
  const [search, setSearch] = useState('')
  const [tab, setTab] = useState<FilterTab>('All')
  const [editItem, setEditItem] = useState<Item | null>(null)
  const [printItem, setPrintItem] = useState<Item | null>(null)
  const [handoverGroup, setHandoverGroup] = useState<{ slotId: string; items: Item[]; expectedRevision: number } | null>(null)
  const [cancelId, setCancelId] = useState<string | null>(null)

  const donorOf = (i: Item) => i.donorName ?? (i.donorUserId ? 'Campus User' : 'Anonymous Guest')
  const byId = new Map(data.items.map(item => [item.id, item]))
  const handovers = new Map(data.handovers.map(h => [h.id, h]))
  const ticketSlots = new Map(data.tickets.map(t => [t.id, t.slotId]))
  const slotOf = (i: Item) =>
    (i.handoverId && handovers.get(i.handoverId)?.slotId) || ticketSlots.get(i.ticketId) || 'UNASSIGNED'

  const q = search.trim().toLowerCase()
  const matchesTab = (i: Item, t: FilterTab) => {
    if (t === 'All') return true
    if (t === 'In Active Shift') {
      return i.status === 'RECEIVED' && data.slots.some((x) => x.status === 'OPEN' && x.id === slotOf(i))
    }
    if (t === 'Pending Handover') return i.status === 'RECEIVED'
    if (t === 'Awaiting Tech') return i.status === 'HANDOVER_SUBMITTED'
    return !['RECEIVED', 'HANDOVER_SUBMITTED'].includes(i.status)
  }

  const scoped = data.items.filter((i) => {
    if (
      q &&
      !`${i.id} ${slotOf(i)} ${i.handoverId ?? ''} ${i.model} ${donorOf(i)} ${CATEGORY_LABELS[i.category]} ${i.isHazardous ? 'fireproof box hazardous' : 'normal box'}`
        .toLowerCase()
        .includes(q)
    ) {
      return false
    }
    return true
  })

  const visible = scoped.filter((i) => matchesTab(i, tab))

  const groups = new Map<string, ItemGroup>()
  const shiftOrder = new Map<string, number>()
  for (const item of visible) {
    const slotId = slotOf(item)
    if (!shiftOrder.has(slotId)) shiftOrder.set(slotId, shiftOrder.size)
    const stage = item.status === 'RECEIVED' ? 'shift'
      : item.status === 'HANDOVER_SUBMITTED' ? 'awaiting' : 'confirmed'
    const id = stage === 'shift' ? slotId : item.handoverId
    const key = `${stage}:${id || 'missing:' + slotId}`
    const group = groups.get(key)
    if (group) {
      group.items.push(item)
    } else {
      const linked = id && stage !== 'shift' ? handovers.get(id) : undefined
      const handover = linked?.status === (stage === 'awaiting' ? 'AWAITING' : 'CONFIRMED') ? linked : undefined
      groups.set(key, { slotId, stage, handover, items: [item] })
    }
  }

  const rank = { shift: 0, awaiting: 1, confirmed: 2 }
  const ordered = [...groups.entries()].sort(([, a], [, b]) =>
    (shiftOrder.get(b.slotId) ?? 0) - (shiftOrder.get(a.slotId) ?? 0) ||
    rank[a.stage] - rank[b.stage] ||
    Date.parse(b.handover?.submittedAt ?? '1970-01-01') - Date.parse(a.handover?.submittedAt ?? '1970-01-01'),
  )

  const cancelling = data.handovers.find(h => h.id === cancelId && canCancel(h, data.me.id))
  if (cancelId && !cancelling) setCancelId(null)


  const tabs: { key: FilterTab; count: number }[] = (
    ['All', 'In Active Shift', 'Pending Handover', 'Awaiting Tech', 'Handed Over'] as FilterTab[]
  ).map((key) => ({
    key,
    count: scoped.filter((i) => matchesTab(i, key)).length,
  }))

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-[20px] sm:text-[22px] font-extrabold text-[#0F172A] tracking-tight">
          Collected Items
        </h1>
      </div>

      {/* Filter Bar */}
      <div className="grid min-w-0 gap-2.5 max-lg:mb-3 lg:items-center lg:grid-cols-[minmax(0,1fr)_auto] xl:grid-cols-[minmax(0,1fr)_auto_auto] lg:gap-2 xl:gap-3">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center lg:contents">
          <SearchBox
            value={search}
            onChange={setSearch}
            placeholder="Search item, model, shift or handover"
            className="w-full sm:flex-1 lg:max-xl:max-w-[440px] lg:[&_input:placeholder-shown]:pr-2 [&_input]:bg-white max-lg:[&_input]:h-10 max-lg:[&_input]:rounded-xl max-lg:[&_input]:border-slate-200"
          />
          <div className="lg:hidden w-full sm:w-[220px] sm:shrink-0">
            <BoundedSelect
              ariaLabel="Filter collected items"
              value={tab}
              onChange={(value) => setTab(value as FilterTab)}
              options={tabs.map((t) => ({ value: t.key, label: `${t.key} (${t.count})` }))}
              minMenuWidth={210}
              compact
              triggerClassName="w-full h-10 rounded-xl font-medium bg-white border-slate-200 text-slate-800 shadow-[0_1px_2px_rgba(15,30,54,0.03)]"
            />
          </div>
          <span className="hidden xl:order-last lg:inline text-xs font-medium text-slate-500 tabular-nums">
            Showing {visible.length} of {data.items.length} items
          </span>
        </div>
        {(q !== '' || tab !== 'All') && (
          <div className="flex lg:hidden items-center justify-between px-0.5 text-xs font-medium text-slate-500">
            <span className="tabular-nums">
              Showing {visible.length} of {data.items.length} items
            </span>
            <button
              type="button"
              onClick={() => {
                setSearch('')
                setTab('All')
              }}
              className="text-[#1D4ED8] font-semibold"
            >
              Reset filters
            </button>
          </div>
        )}
        <div className="hidden lg:flex lg:max-xl:col-span-full">
          <div className="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
            {tabs.map((t) => {
              const active = tab === t.key
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setTab(t.key)}
                  className={`inline-flex h-7 items-center justify-center gap-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap px-2 ${
                    active
                      ? 'bg-blue-50/80 text-[#1D4ED8] ring-1 ring-blue-200'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  {t.key}
                  <span
                    className={`px-1.5 rounded-full text-[11px] font-bold tabular-nums ${
                      active ? 'bg-blue-100 text-[#1D4ED8]' : 'bg-slate-200/80 text-slate-600'
                    }`}
                  >
                    {t.count}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {ordered.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 shadow-[0_1px_2px_rgba(15,30,54,0.04)] py-12 text-center text-[13px] text-slate-500">
          No items match your search or filter.
        </div>
      ) : (
        ordered.map(([key, { slotId, stage, handover, items: groupItems }]) => {
          const slot = data.slots.find(x => x.id === slotId)
          const isShift = stage === 'shift'
          const awaiting = stage === 'awaiting'
          const active = isShift && slot?.status === 'OPEN'
          const readyItems = isShift
            ? data.items.filter(i => slotOf(i) === slotId && i.status === 'RECEIVED')
            : []
          const total = isShift ? readyItems.length : handover?.items.length ?? groupItems.length
          const showCancel = awaiting && handover && canCancel(handover, data.me.id) &&
            handover.slotId === slotId && groupItems.some(i => handover.items.includes(i.id))
          const showSubmit = slot && readyItems.length > 0
          const timestamp = awaiting ? handover?.submittedAt : handover?.confirmedAt
          const label = isShift ? (active ? 'In Active Shift' : 'Pending Handover')
            : awaiting ? 'Awaiting Tech' : 'Handed Over'
          const subtitle = isShift
            ? slot ? `${shiftWindow(slot.start)} · Atrium Booth A` : 'Shift details unavailable'
            : handover
              ? `${technician(handover)} · ${awaiting ? 'Submitted' : 'Confirmed'} ${timestamp ? myt(timestamp) + ' MYT' : 'time unavailable'}`
              : 'Handover details unavailable'

          return (
            <section
              key={key}
              className="min-w-0 bg-white rounded-xl border border-slate-200 shadow-[0_1px_2px_rgba(15,30,54,0.04)] lg:shadow-[0_1px_3px_rgba(15,30,54,0.05)]"
            >
              <div className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 max-lg:border-b max-lg:border-slate-100 px-3.5 py-2.5 md:px-5 lg:px-4 xl:px-5 lg:gap-3 ${total === 1 ? 'lg:py-2' : 'lg:py-3'}`}>
                <div className="contents min-w-0 lg:block">
                  <div className="contents flex-wrap items-center gap-2 lg:flex">
                    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 [overflow-wrap:anywhere] lg:contents">
                      <h2 className="text-sm font-bold tabular-nums text-slate-900">
                        {isShift ? slotId : groupItems[0].handoverId || 'Handover ID unavailable'}
                      </h2>
                      <span className="text-xs font-medium tabular-nums text-slate-500 lg:order-last">
                        {groupItems.length < total
                          ? `${groupItems.length} of ${total} items shown`
                          : itemCount(groupItems.length)}
                      </span>
                    </div>
                    <span className={showCancel || showSubmit ? 'hidden lg:contents' : 'inline-flex justify-self-end lg:contents'}>
                      <Pill tone={active ? 'blue' : stage === 'confirmed' ? 'emerald' : 'amber'}>{label}</Pill>
                    </span>
                  </div>
                  <div className="col-span-full row-start-2 mt-1 text-xs leading-5 tabular-nums text-slate-500 [overflow-wrap:anywhere]">
                    {subtitle}
                  </div>
                </div>
                {showCancel && (
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => setCancelId(handover.id)}
                    className="inline-flex h-8 shrink-0 items-center justify-self-end whitespace-nowrap rounded-lg border border-red-200 bg-white px-3 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50 lg:h-auto lg:min-h-10"
                  >
                    Cancel Handover
                  </button>
                )}
                {showSubmit && (
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => setHandoverGroup({
                      slotId, items: readyItems, expectedRevision: slot.handoverRevision,
                    })}
                    className="inline-flex h-8 shrink-0 items-center justify-self-end gap-1.5 whitespace-nowrap rounded-lg bg-[#1D4ED8] px-3 text-xs font-semibold text-white hover:bg-[#1E40AF] lg:h-10 lg:px-4 lg:text-[12.5px]"
                  >
                    <Boxes className="hidden lg:block w-4 h-4" />
                    Submit Handover ({readyItems.length})
                  </button>
                )}
              </div>


              <div className="hidden lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(105px,1fr)_minmax(115px,1fr)_116px] lg:gap-x-3 lg:px-4 xl:grid-cols-[minmax(0,2.4fr)_1fr_1fr_124px] xl:gap-x-4 xl:px-5 items-center h-10 bg-slate-50/80 border-y border-slate-200/80 text-xs font-semibold normal-case tracking-normal text-slate-600">
                <span>Item</span>
                <span>Box</span>
                <span>Status</span>
                <span className="text-right">Actions</span>
              </div>

              <div className="divide-y divide-slate-100">
                {groupItems.map((item) => (
                  <div
                    key={item.id}
                    className={`max-lg:relative px-3.5 py-3 md:px-5 md:max-lg:py-4 grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 gap-y-2 lg:grid-cols-[minmax(0,2fr)_minmax(105px,1fr)_minmax(115px,1fr)_116px] lg:gap-x-3 lg:px-4 xl:grid-cols-[minmax(0,2.4fr)_1fr_1fr_124px] xl:gap-x-4 xl:px-5 items-center last:rounded-b-xl ${
                      item.isHazardous ? 'lg:bg-red-50/35 lg:shadow-[inset_3px_0_0_#DC2626]' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2.5 lg:gap-3 min-w-0">
                      <ItemThumbnail item={item} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-sm lg:text-[13px] lg:font-semibold text-slate-900 truncate">
                          {item.model}
                        </div>
                        <div className="flex items-center gap-1 text-xs font-medium text-slate-500 tabular-nums min-w-0">
                          <span className="whitespace-nowrap shrink-0">{item.id}</span>
                          <span className="hidden lg:inline-flex shrink-0">
                            <CopyIdButton value={item.id} label="Item ID" />
                          </span>
                          <span className="lg:hidden truncate">· {CATEGORY_LABELS[item.category]}</span>
                          <span className="lg:hidden shrink-0">· {SIZE_TIER_SHORT_LABELS[item.sizeTier]}</span>
                          <span className="hidden lg:block truncate">
                            · {CATEGORY_LABELS[item.category]} · {SIZE_TIER_SHORT_LABELS[item.sizeTier]}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="contents">
                      <div className="flex flex-wrap col-start-1 row-start-2 items-center gap-1.5 lg:contents">
                        <div className={item.isHazardous ? 'shrink-0 lg:min-w-0' : 'hidden lg:block min-w-0'}>
                          <Pill tone={item.isHazardous ? 'red' : 'slate'}>
                            {item.isHazardous ? 'Fireproof Box' : 'Normal Box'}
                          </Pill>
                        </div>
                        <div className="max-lg:order-first max-lg:shrink-0 min-w-0">
                          <Pill value={item.status} />
                        </div>
                        {!item.isHazardous && (
                          <span className="lg:hidden text-xs font-medium text-slate-500">
                            Normal Box
                          </span>
                        )}
                      </div>

                      <div className="max-lg:contents lg:flex items-center justify-end lg:gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setPrintItem(item)}
                          aria-label="Print Tag"
                          title="Print Tag"
                          className="max-lg:relative max-lg:z-10 max-lg:col-start-2 max-lg:row-start-1 h-8 w-8 rounded-lg max-lg:p-1.5 max-lg:border-0 max-lg:bg-transparent text-slate-400 hover:text-slate-700 lg:border lg:border-slate-200 lg:bg-white lg:hover:bg-slate-50 lg:text-[#334155] inline-flex items-center justify-center transition-colors"
                        >
                          <Printer className="w-4 h-4 shrink-0" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditItem(item)}
                          aria-label={item.status === 'RECEIVED' ? 'Edit' : 'Details'}
                          className="h-8 px-0 max-lg:col-start-2 max-lg:row-start-2 max-lg:w-8 max-lg:border-0 max-lg:bg-transparent max-lg:after:absolute max-lg:after:inset-0 max-lg:focus-visible:after:ring-2 max-lg:focus-visible:after:ring-inset lg:w-[76px] rounded-lg lg:border lg:border-slate-200 lg:bg-white lg:hover:bg-slate-50 text-xs font-semibold text-[#1D4ED8] inline-flex items-center justify-center whitespace-nowrap transition-colors"
                        >
                          <ChevronRight className="lg:hidden w-4 h-4 text-slate-400" />
                          <span className="hidden lg:inline">{item.status === 'RECEIVED' ? 'Edit' : 'Details'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )
        })
      )}

      {/* HandoverModal (2-Box Collapsible Verification, Auto-Assigned Tech) */}
      {handoverGroup && (
        <HandoverModal
          slotId={handoverGroup.slotId}
          start={data.slots.find(s => s.id === handoverGroup.slotId)?.start}
          items={handoverGroup.items}
          pending={pending}
          onClose={() => setHandoverGroup(null)}
          onConfirm={async (placementConfirmed) => {
            const ok = await run(
              () => api.collector.handover({
                ids: handoverGroup.items.map((i) => i.id),
                slotId: handoverGroup.slotId,
                placementConfirmed,
                expectedRevision: handoverGroup.expectedRevision,
              }),
              `Handover submitted for ${handoverGroup.slotId}`,
            )
            if (ok) setHandoverGroup(null)
          }}
        />
      )}

      {/* ItemDetailModal (pre-handover edit + reason + Print Tag) */}
      {editItem && (
        <ItemDetailModal
          key={editItem.id}
          item={data.items.find(i => i.id === editItem.id) ?? editItem}
          pending={pending}
          onClose={() => setEditItem(null)}
          onPrint={() => setPrintItem(data.items.find((i) => i.id === editItem.id) ?? editItem)}
          onSave={async (device, reason, expectedVersion, onPhotoConflict) => {
            const ok = await run(async () => {
              try {
                await api.collector.edit({ id: editItem.id, device, reason, expectedVersion })
              } catch (err) {
                if (err instanceof ApiError && err.status === 409 && err.code === 'PHOTO_VERSION_CONFLICT') {
                  await onPhotoConflict()
                  throw new ApiError(
                    err.status,
                    'Photo changed on another device. Review the latest preview and save again.',
                    err.code,
                  )
                }
                throw err
              }
            }, `Updated ${editItem.id}`)
            if (ok) setEditItem(null)
          }}
        />
      )}

      {printItem && <ItemTagLabelModal item={printItem} onClose={() => setPrintItem(null)} />}

      {cancelling && (
        <ConfirmDialog
          title="Cancel Handover?"
          tone="danger"
          icon={ShieldAlert}
          description="All items will return to Pending Handover. You can cancel only before the technician confirms receipt."
          cancelLabel="Keep Submitted"
          confirmLabel="Cancel Handover"
          confirmDisabled={pending}
          onCancel={() => { if (!pending) setCancelId(null) }}
          onConfirm={async () => {
            if (pending) return
            const { id } = cancelling
            const ok = await run(() => api.collector.cancelHandover({ id }), `Cancelled handover ${id}`)
            if (ok) setCancelId(null)
          }}
        >
          <DialogSummaryCard
            title={cancelling.id}
            count={itemCount(cancelling.items.length)}
            metadata={technician(cancelling)}
          >
            {cancelling.items.map(id => (
              <DialogSummaryRow key={id} label={byId.get(id)?.model || 'Model unavailable'} reference={id} />
            ))}
          </DialogSummaryCard>
        </ConfirmDialog>
      )}
    </div>
  )
}


function HandoverModal({
  slotId,
  start,
  items,
  pending,
  onClose,
  onConfirm,
}: {
  slotId: string
  start?: string
  items: Item[]
  pending: boolean
  onClose: () => void
  onConfirm: (placementConfirmed: boolean) => void
}) {
  const [checked, setChecked] = useState(false)
  const [query, setQuery] = useState('')
  const fireproofCount = items.filter((i) => i.isHazardous).length
  const normalCount = items.length - fireproofCount
  const q = query.trim().toLowerCase()
  const filteredItems = items.filter(
    (i) => !q || `${i.id} ${i.model} ${CATEGORY_LABELS[i.category]}`.toLowerCase().includes(q),
  )

  return (
    <CenteredModal
      alert
      dismissOnBackdrop={false}
      maxWidthCls="sm:max-w-[640px]"
      maxHeightCls="h-[640px] max-h-[88vh] sm:max-h-[85vh]"
      title={`Submit Handover · ${slotId}`}
      subtitle={`${start ? shiftWindow(start) + ' · ' : ''}Check both boxes. The technician records weights.`}
      headerBadge={
        <div className="basis-full flex flex-wrap items-center gap-1.5 pt-1">
          <Pill tone="red" icon={ShieldAlert}>
            Fireproof Box · {fireproofCount}
          </Pill>
          <Pill tone="blue" icon={Boxes}>
            Normal Box · {normalCount}
          </Pill>
        </div>
      }
      onRequestClose={onClose}
      footer={
        <div className="space-y-3">
          <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 bg-slate-50/70 cursor-pointer text-[12.5px] text-[#334155]">
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
              className="w-4 h-4 mt-0.5 shrink-0"
            />
            <span>
              I confirm both segregated boxes with attached plain-text tags are placed in the
              Technician Room cabinets.
            </span>
          </label>
          <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 h-auto px-3.5 py-2.5 leading-snug lg:min-h-10 lg:py-2 rounded-lg border border-slate-200/90 bg-white hover:bg-slate-50 text-[13px] font-semibold text-[#334155] transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!checked || pending}
              onClick={() => onConfirm(checked)}
              className="min-h-11 h-auto px-3.5 py-2.5 leading-snug lg:min-h-10 lg:py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed text-white text-[13px] font-semibold transition-colors"
            >
              Submit Handover ({items.length})
            </button>
          </div>
        </div>
      }
    >
      <SearchBox
        value={query}
        onChange={setQuery}
        placeholder="Search items inside boxes..."
        className="w-full"
      />

      {filteredItems.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 py-8 text-center text-[13px] text-slate-500">
          No matching items in these boxes.
        </div>
      ) : (
        <div className="space-y-2.5">
          {[true, false].map((flag) => {
            const group = filteredItems.filter((i) => i.isHazardous === flag)
            if (!group.length) return null
            return (
              <details
                key={String(flag)}
                open
                className="rounded-lg border border-slate-200 overflow-hidden bg-white"
              >
                <summary
                  className={`px-3.5 py-2.5 text-[12.5px] font-bold flex items-center justify-between cursor-pointer select-none ${
                    flag ? 'bg-red-50 text-[#B91C1C]' : 'bg-slate-50 text-[#0F172A]'
                  }`}
                >
                  <span>
                    {flag ? 'Fireproof Box (Hazardous)' : 'Normal Box (Standard)'}
                  </span>
                  <span className="tabular-nums">{group.length}</span>
                </summary>
                <div className="divide-y divide-slate-100">
                  {group.map((it) => (
                    <div key={it.id} className="px-3.5 py-2.5 flex items-center gap-2.5 text-[12px]">
                      <ItemThumbnail item={it} size="xs" />
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-[#0F172A] truncate">{it.model}</div>
                        <div className="text-[#64748B] tabular-nums">
                          {it.id} · {CATEGORY_LABELS[it.category]} · {SIZE_TIER_SHORT_LABELS[it.sizeTier]} ·{' '}
                          {it.donorName ?? (it.donorUserId ? 'Campus User' : 'Anonymous Guest')}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </details>
            )
          })}
        </div>
      )}

      <div className="rounded-lg bg-blue-50/70 border border-blue-200 px-3.5 py-2.5 text-[12px] text-[#1E40AF] flex items-center gap-2">
        <Info className="w-4 h-4 shrink-0" />
        <span>
          Automatically assigned to the Technician with the lowest active lab workload.
        </span>
      </div>
    </CenteredModal>
  )
}

function ItemDetailModal({
  item,
  pending,
  onClose,
  onPrint,
  onSave,
}: {
  item: Item
  pending: boolean
  onClose: () => void
  onPrint: () => void
  onSave: (
    device: {
      category: Category
      sizeTier: SizeTier
      model: string
      isHazardous: boolean
      photo: string
    },
    reason: string,
    expectedVersion: number,
    onPhotoConflict: () => Promise<void>,
  ) => Promise<void> | void
}) {
  const editable = item.status === 'RECEIVED'
  const [category, setCategory] = useState<Category>(item.category)
  const [sizeTier, setSizeTier] = useState<SizeTier>(item.sizeTier)
  const [model, setModel] = useState(item.model)
  const [isHazardous, setIsHazardous] = useState(item.isHazardous)
  const [reason, setReason] = useState('')
  const { data } = useStaffWorkspace()
  const linked = data.handovers.find(h => h.id === item.handoverId && h.status !== 'CANCELLED')
  const shiftId = linked?.slotId ?? data.tickets.find(t => t.id === item.ticketId)?.slotId
  const shift = data.slots.find(s => s.id === shiftId)
  const {photo, photoName, photoNotice, handlePhotoChange, expectedVersion, photoBusy, resync} =
    usePendingPhoto(data.me.id, editable ? item.id : '', true)

  return (
    <CenteredModal
      dismissOnBackdrop={!editable}
      title={item.id}
      idCopyValue={item.id}
      idCopyLabel="Item ID"
      subtitle={`${CATEGORY_LABELS[item.category]} · Logged ${myt(item.createdAt)} MYT`}
      headerBadge={<Pill value={item.status} />}
      onRequestClose={onClose}
      footer={
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onPrint}
            className="min-h-11 h-auto px-3.5 py-2.5 leading-snug lg:min-h-10 lg:py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[13px] font-semibold text-[#334155] inline-flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4" />
            Print Tag
          </button>
          {editable ? (
            <button
              type="button"
              disabled={pending || photoBusy || !model.trim() || !reason.trim() || !photo}
              onClick={() =>
                onSave(
                  { category, sizeTier, model: model.trim(), isHazardous, photo },
                  reason.trim(),
                  expectedVersion,
                  resync,
                )
              }
              className="flex-1 min-h-11 h-auto px-3.5 py-2.5 leading-snug lg:min-h-10 lg:py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-500 text-white text-[13px] font-semibold"
            >
              Save Changes
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="flex-1 h-10 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[13.5px] font-semibold text-[#334155]"
            >
              Close
            </button>
          )}
        </div>
      }
    >
      {!editable ? (
        <div className="space-y-3">
          {item.photo && (
            <img
              src={item.photo}
              alt={item.model}
              className="w-full h-[180px] rounded-lg object-contain bg-slate-100 border border-slate-200"
            />
          )}
          <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-[12px] text-slate-600">
            This item can’t be edited after handover submission.
          </div>
          <dl className="grid grid-cols-2 gap-3 text-[13px]">
            <div>
              <dt className="text-[11.5px] text-slate-500">Model</dt>
              <dd className="font-bold text-[#0F172A]">{item.model}</dd>
            </div>
            <div>
              <dt className="text-[11.5px] text-slate-500">Box / Hazard</dt>
              <dd className="font-bold text-[#0F172A]">
                {item.isHazardous ? 'Fireproof Box' : 'Normal Box'}
              </dd>
            </div>
            <div>
              <dt className="text-[11.5px] text-slate-500">Size Tier</dt>
              <dd className="font-bold text-[#0F172A]">{SIZE_TIER_LABELS[item.sizeTier]}</dd>
            </div>
            <div>
              <dt className="text-[11.5px] text-slate-500">Donor</dt>
              <dd className="font-bold text-[#0F172A]">
                {item.donorName ?? (item.donorUserId ? 'Campus User' : 'Anonymous Guest')}
              </dd>
            </div>
            {shiftId && (
              <div className="col-span-2">
                <dt className="text-xs text-slate-500">Shift</dt>
                <dd className="font-semibold">{shiftId}{shift && ` · ${shiftWindow(shift.start)}`}</dd>
              </div>
            )}
            {item.handoverId && (
              <div className="col-span-2">
                <dt className="text-xs text-slate-500">Handover ID</dt>
                <dd className="flex items-center gap-2 font-semibold">
                  {item.handoverId}<CopyIdButton value={item.handoverId} label="Handover ID" />
                </dd>
                {linked && <dd className="[overflow-wrap:anywhere]">{technician(linked)}</dd>}
                {linked?.confirmedAt && <dd>Received {myt(linked.confirmedAt)} MYT</dd>}
              </div>
            )}
          </dl>
        </div>
      ) : (
        <div className="space-y-3.5">
          {shiftId && <div className="text-sm text-slate-600">{shiftId}{shift && ` · ${shiftWindow(shift.start)}`}</div>}
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="block text-[12px] font-semibold text-[#334155] mb-1">Category</span>
              <BoundedSelect
                ariaLabel="Category"
                value={category}
                onChange={(value) => setCategory(value as Category)}
                options={categories.map((value) => ({ value, label: CATEGORY_LABELS[value] }))}
                minMenuWidth={220}
              />
            </label>
            <label className="block">
              <span className="block text-[12px] font-semibold text-[#334155] mb-1">Size Tier</span>
              <BoundedSelect
                ariaLabel="Size Tier"
                value={sizeTier}
                onChange={(value) => setSizeTier(value as SizeTier)}
                options={SIZE_TIER_OPTIONS}
                minMenuWidth={230}
              />
            </label>
          </div>
          <label className="block">
            <span className="block text-[12px] font-semibold text-[#334155] mb-1">Model</span>
            <input
              type="text"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-[13px]"
            />
          </label>
          <label className="flex items-center gap-2.5 p-3 rounded-lg border border-slate-200 bg-slate-50 cursor-pointer text-[13px]">
            <input
              type="checkbox"
              checked={isHazardous}
              onChange={(e) => setIsHazardous(e.target.checked)}
              className="w-4 h-4"
            />
            <span className="font-semibold text-[#0F172A]">
              Hazardous: route to Fireproof Box ({data.settings.hazardHours}h SLA)
            </span>
          </label>
          <EvidencePhotoPanel disabled={pending || photoBusy}
            photo={photo}
            photoName={photoName}
            onChange={handlePhotoChange}
            label="Evidence Photo"
            error={photoNotice}
          />
          <label className="block">
            <span className="block text-[12px] font-semibold text-[#334155] mb-1">
              Audit Reason for Edit <span className="text-red-500">*</span>
            </span>
            <input
              required
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Corrected swollen battery hazard flag"
              className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-[13px]"
            />
          </label>
        </div>
      )}
    </CenteredModal>
  )
}
