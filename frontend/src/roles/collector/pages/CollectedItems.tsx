import { CATEGORY_LABELS } from '@/shared/components/formatLabels'
import { BoundedSelect } from '@/shared/components/BoundedSelect'
import { usePendingPhoto } from '../usePendingPhoto'
import { useMemo, useState } from 'react'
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
import { hour, myt } from '@/lib/format'
import { categories, type Category, type Item, type SizeTier } from '@/types'
import { SIZE_TIER_LABELS, SIZE_TIER_OPTIONS, SIZE_TIER_SHORT_LABELS } from '@/shared/components/DeviceFields'
import { SearchBox } from '@/shared/components/SearchBox'
import { Pill } from '@/shared/components/Pill'
import { CopyIdButton } from '@/shared/components/CopyIdButton'
import { CenteredModal } from '@/shared/components/CenteredModal'
import { ConfirmDialog } from '@/shared/components/ConfirmDialog'
import { ItemPhoto, ItemThumbnail } from '@/shared/components/uiHelpers'
import { EvidencePhotoPanel, ItemTagLabelModal } from './CounterCollection'

type FilterTab = 'All' | 'In Active Shift' | 'Pending Handover' | 'Awaiting Tech' | 'Handed Over'

export function CollectedItems() {
  const { data, run, pending } = useStaffWorkspace()
  const [search, setSearch] = useState('')
  const [tab, setTab] = useState<FilterTab>('All')
  const [editItem, setEditItem] = useState<Item | null>(null)
  const [printItem, setPrintItem] = useState<Item | null>(null)
  const [handoverGroup, setHandoverGroup] = useState<{ slotId: string; items: Item[]; expectedRevision: number } | null>(null)
  const [cancelHandoverId, setCancelHandoverId] = useState<string | null>(null)

  const donorOf = (i: Item) => i.donorName ?? (i.donorUserId ? 'Campus User' : 'Anonymous Guest')
  const slotOf = (i: Item) => data.tickets.find((t) => t.id === i.ticketId)?.slotId ?? 'UNASSIGNED'

  const q = search.trim().toLowerCase()
  const matchesTab = (i: Item, t: FilterTab) => {
    if (t === 'All') return true
    if (t === 'In Active Shift') {
      return data.slots.some((x) => x.status === 'OPEN' && x.id === slotOf(i))
    }
    if (t === 'Pending Handover') return i.status === 'RECEIVED'
    if (t === 'Awaiting Tech') return i.status === 'HANDOVER_SUBMITTED'
    return !['RECEIVED', 'HANDOVER_SUBMITTED'].includes(i.status)
  }

  const scoped = data.items.filter((i) => {
    if (
      q &&
      !`${i.id} ${i.model} ${donorOf(i)} ${CATEGORY_LABELS[i.category]} ${i.isHazardous ? 'fireproof hazardous' : 'normal'}`
        .toLowerCase()
        .includes(q)
    ) {
      return false
    }
    return true
  })

  const visible = scoped.filter((i) => matchesTab(i, tab))

  const groups = useMemo(() => Array.from(new Set(visible.map(slotOf))).reverse(), [visible])
  const awaitingHandovers = data.handovers.filter((h) => h.status === 'AWAITING')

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

      {/* Cancel Handover Banner if any AWAITING */}
      {awaitingHandovers.map((h) => (
        <div
          key={h.id}
          className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-[13px] text-amber-900"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Info className="w-4 h-4 shrink-0 text-amber-700" />
            <span>
              Handover <strong className="tabular-nums">{h.id}</strong> ({h.items.length} item
              {h.items.length === 1 ? '' : 's'}) is awaiting confirmation by{' '}
              <strong>{h.assignedTechAccountCode ?? 'assigned technician'}</strong>. You may cancel before receipt.
            </span>
          </div>
          <button
            type="button"
            disabled={pending}
            onClick={() => setCancelHandoverId(h.id)}
            className="h-8 px-3 rounded-lg border border-amber-300 bg-white hover:bg-amber-100 text-amber-900 text-[12px] font-semibold shrink-0"
          >
            Cancel Handover
          </button>
        </div>
      ))}

      {/* Filter Bar */}
      <div className="lg:bg-white lg:rounded-lg lg:border lg:border-slate-200/90 lg:shadow-[0_1px_3px_rgba(15,30,54,0.05)] lg:p-4 space-y-2.5 lg:space-y-3">
        <div className="flex flex-col sm:flex-row lg:flex-wrap sm:items-center lg:justify-between gap-2.5">
          <SearchBox
            value={search}
            onChange={setSearch}
            placeholder="Search item ID, model, category, or box"
            className="w-full sm:flex-1 lg:min-w-[240px] lg:max-w-[420px] max-lg:[&_input]:h-10 max-lg:[&_input]:rounded-xl max-lg:[&_input]:bg-white max-lg:[&_input]:border-slate-200 max-lg:[&_input]:shadow-[0_1px_2px_rgba(15,30,54,0.03)]"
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
          <span className="hidden lg:inline text-[12px] text-[#64748B] tabular-nums">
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
        <div className="hidden lg:block overflow-x-auto ap-no-scrollbar">
          <div className="inline-flex min-w-max items-center gap-1 bg-slate-100/90 p-1 rounded-lg">
            {tabs.map((t) => {
              const active = tab === t.key
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setTab(t.key)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[12px] font-semibold transition-all whitespace-nowrap ${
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

      {/* Shift-Grouped Cards */}
      {groups.length === 0 ? (
        <div className="bg-white rounded-xl lg:rounded-lg border border-slate-200/90 shadow-[0_1px_2px_rgba(15,30,54,0.04)] py-12 text-center text-[13.5px] text-slate-500">
          No items match your search or filter.
        </div>
      ) : (
        groups.map((slotId) => {
          const slot = data.slots.find((x) => x.id === slotId)
          const groupItems = visible.filter((i) => slotOf(i) === slotId)
          const readyItems = data.items.filter(
            (i) => slotOf(i) === slotId && i.status === 'RECEIVED',
          )
          const awaitingItems = data.items.filter(
            (i) => slotOf(i) === slotId && i.status === 'HANDOVER_SUBMITTED',
          )
          const groupTone =
            slot?.status === 'OPEN'
              ? 'blue'
              : readyItems.length || awaitingItems.length
                ? 'amber'
                : 'emerald'
          const groupLabel =
            slot?.status === 'OPEN'
              ? 'In Active Shift'
              : readyItems.length
                ? 'Pending Handover'
                : awaitingItems.length
                  ? 'Awaiting Tech'
                  : 'Handed Over'

          return (
            <section
              key={slotId}
              className="bg-white rounded-xl lg:rounded-lg border border-slate-200/90 shadow-[0_1px_2px_rgba(15,30,54,0.04)] lg:shadow-[0_1px_3px_rgba(15,30,54,0.05)] overflow-hidden"
            >
              <div className="max-lg:bg-slate-50/80 px-3.5 py-2 lg:px-5 lg:py-3.5 border-b border-slate-100 flex lg:flex-wrap items-center justify-between gap-2 lg:gap-3">
                <h2 className={`lg:hidden flex min-w-0 whitespace-nowrap text-[12px] font-semibold text-slate-700 tabular-nums ${
                  readyItems.length ? 'flex-col leading-tight gap-0.5' : 'items-center gap-1'
                }`}>
                  {slot && (
                    <span>
                      {myt(slot.start)}–{myt(Date.parse(slot.start) + 2 * hour).slice(-5)}
                    </span>
                  )}
                  <span className="text-[11px] font-medium text-slate-400">
                    {slot && !readyItems.length && '· '}{slotId}
                  </span>
                </h2>
                {!readyItems.length && (
                  <span className="lg:hidden shrink-0 text-[11px] font-medium text-slate-500 tabular-nums">
                    {groupItems.length} item{groupItems.length === 1 ? '' : 's'}
                  </span>
                )}
                <div className="hidden lg:block">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-[15px] font-bold text-[#0F172A] tabular-nums">{slotId}</h2>
                    <Pill tone={groupTone}>{groupLabel}</Pill>
                    <span className="text-[12px] text-[#64748B] tabular-nums">
                      {groupItems.length} item{groupItems.length === 1 ? '' : 's'}
                    </span>
                  </div>
                  {slot && (
                    <div className="text-[12px] text-[#64748B] mt-0.5 tabular-nums">
                      {myt(slot.start)}–{myt(Date.parse(slot.start) + 2 * hour).slice(-5)} MYT ·
                      Atrium Booth A
                    </div>
                  )}
                </div>

                {readyItems.length > 0 && (
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => slot && setHandoverGroup({
                      slotId, items: readyItems, expectedRevision: slot.handoverRevision,
                    })}
                    className="h-9 px-2 lg:px-4 max-lg:shrink-0 max-lg:whitespace-nowrap rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[11px] lg:text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Boxes className="hidden lg:block w-4 h-4" />
                    Submit Handover ({readyItems.length})
                  </button>
                )}
              </div>

              <div className="hidden lg:grid lg:grid-cols-[minmax(0,1fr)_128px_140px_124px] lg:items-center lg:gap-4 px-5 py-2 bg-slate-50/70 border-b border-slate-100 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <span>Item</span>
                <span>Box</span>
                <span>Status</span>
                <span className="text-right">Actions</span>
              </div>

              <div className="divide-y divide-slate-100">
                {groupItems.map((item) => (
                  <div
                    key={item.id}
                    className={`max-lg:relative px-3.5 lg:px-5 py-3 grid grid-cols-[minmax(0,1fr)_auto] gap-x-1 gap-y-2.5 lg:grid-cols-[minmax(0,1fr)_128px_140px_124px] items-center lg:gap-4 ${
                      item.isHazardous ? 'lg:bg-red-50/35 lg:shadow-[inset_3px_0_0_#DC2626]' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2.5 lg:gap-3 min-w-0">
                      {item.photo ? (
                        <ItemPhoto imageUrl={item.photo} alt={item.model} size="sm" />
                      ) : (
                        <ItemThumbnail item={item} size="sm" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-[13.5px] text-[#0F172A] truncate">
                          {item.model}
                        </div>
                        <div className="flex items-center gap-1 text-[11.5px] lg:text-[12px] text-[#64748B] tabular-nums min-w-0">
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
                      <div className="flex col-span-2 row-start-2 items-center gap-1.5 lg:contents">
                        <div className={item.isHazardous ? 'shrink-0 lg:min-w-0' : 'hidden lg:block min-w-0'}>
                          <Pill tone={item.isHazardous ? 'red' : 'blue'}>
                            {item.isHazardous ? 'Fireproof Box' : 'Normal Box'}
                          </Pill>
                        </div>
                        <div className="max-lg:order-first max-lg:shrink-0 min-w-0">
                          <Pill value={item.status} />
                        </div>
                        {!item.isHazardous && (
                          <span className="lg:hidden ml-auto text-right text-[11px] font-medium text-slate-500">
                            Normal Box
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-end gap-1 lg:gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setPrintItem(item)}
                          aria-label="Print Tag"
                          title="Print Tag"
                          className="max-lg:relative max-lg:z-10 h-8 w-8 rounded-lg max-lg:p-1.5 max-lg:border-0 max-lg:bg-transparent text-slate-400 max-lg:hover:text-slate-700 hover:bg-slate-100 lg:border lg:border-slate-200 lg:bg-white lg:hover:bg-slate-50 lg:text-[#334155] inline-flex items-center justify-center transition-colors"
                        >
                          <Printer className="w-4 h-4 shrink-0" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditItem(item)}
                          aria-label={item.status === 'RECEIVED' ? 'Edit' : 'Details'}
                          className="h-8 px-0 max-lg:border-0 max-lg:bg-transparent max-lg:after:absolute max-lg:after:inset-0 max-lg:focus-visible:after:ring-2 max-lg:focus-visible:after:ring-inset lg:w-[76px] rounded-lg lg:border lg:border-slate-200 lg:bg-white lg:hover:bg-slate-50 text-[12px] font-semibold text-[#1D4ED8] inline-flex items-center justify-center whitespace-nowrap transition-colors"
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

      {cancelHandoverId && (
        <ConfirmDialog
          title="Cancel Handover?"
          tone="danger"
          icon={ShieldAlert}
          description={`Return items in handover ${cancelHandoverId} to Pending Handover? Available only before the Technician confirms receipt.`}
          cancelLabel="Keep Submitted"
          confirmLabel="Cancel Handover"
          confirmDisabled={pending}
          onCancel={() => setCancelHandoverId(null)}
          onConfirm={async () => {
            const ok = await run(
              () => api.collector.cancelHandover({ id: cancelHandoverId }),
              `Cancelled handover ${cancelHandoverId}`,
            )
            if (ok) setCancelHandoverId(null)
          }}
        />
      )}
    </div>
  )
}

function HandoverModal({
  slotId,
  items,
  pending,
  onClose,
  onConfirm,
}: {
  slotId: string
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
      dismissOnBackdrop
      maxWidthCls="sm:max-w-[640px]"
      maxHeightCls="h-[640px] max-h-[88vh] sm:max-h-[85vh]"
      title={`Submit Handover · ${slotId}`}
      subtitle="Verify both segregated boxes before submitting the shift batch. Zero weights are passed to Technicians."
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
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="h-10 rounded-lg border border-slate-200/90 bg-white hover:bg-slate-50 text-[13.5px] font-semibold text-[#334155] transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!checked || pending}
              onClick={() => onConfirm(checked)}
              className="h-10 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed text-white text-[13.5px] font-semibold transition-colors"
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
                      {it.photo ? (
                        <ItemPhoto imageUrl={it.photo} alt={it.model} size="xs" />
                      ) : (
                        <ItemThumbnail item={it} size="xs" />
                      )}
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
  const {photo, photoName, photoNotice, handlePhotoChange, expectedVersion, photoBusy, resync} =
    usePendingPhoto(data.me.id, editable ? item.id : '', true)

  return (
    <CenteredModal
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
            className="h-10 px-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[13px] font-semibold text-[#334155] inline-flex items-center gap-1.5"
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
              className="flex-1 h-10 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-500 text-white text-[13.5px] font-semibold"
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
          </dl>
        </div>
      ) : (
        <div className="space-y-3.5">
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
