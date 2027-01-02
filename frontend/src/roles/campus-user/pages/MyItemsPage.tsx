import { shiftWindow } from '@/shared/components/referenceLabels'
import { CATEGORY_LABELS, REJECTION_LABELS } from '@/shared/components/formatLabels'
import { BoundedSelect } from '@/shared/components/BoundedSelect'
import { useEffect, useState } from 'react'
import { ChevronRight, ZoomIn } from 'lucide-react'
import { useWorkspace } from '@/state/AppContext'
import { kg, myt } from '@/lib/format'
import type { Item } from '@/types'
import { SearchBox } from '@/shared/components/SearchBox'
import { OverlaySheet } from '@/shared/components/OverlaySheet'
import { CopyIdButton } from '@/shared/components/CopyIdButton'
import { Pill } from '@/shared/components/Pill'
import { ItemThumbnail, LightboxModal } from '@/shared/components/uiHelpers'
import { StageBadge } from '@/shared/components/BatchArtifacts'
import { SIZE_TIER_SHORT_LABELS } from '@/shared/components/DeviceFields'
import { formatTrackLabel } from '@/shared/components/formatLabels'

type StageFilter = 'All' | 'At Booth' | 'In Lab' | 'Completed' | 'Rejected'

export function MyItemsPage({ initialItemId, onItemConsumed }: {
  initialItemId: string
  onItemConsumed: () => void
}) {
  const { data } = useWorkspace()
  const [search, setSearch] = useState('')
  const [stage, setStage] = useState<StageFilter>('All')
  const [selectedId, setSelectedId] = useState('')
  const [lightboxItem, setLightboxItem] = useState<Item | null>(null)

  useEffect(() => {
    if (!initialItemId) return
    setSelectedId(data.items.some((item) => item.id === initialItemId) ? initialItemId : '')
    onItemConsumed()
  }, [initialItemId, onItemConsumed, data.items])

  const q = search.trim().toLowerCase()
  const itemsDesc = data.items.slice().reverse()
  const searchedItems = itemsDesc.filter((i) =>
    q ? `${i.model} ${i.id} ${CATEGORY_LABELS[i.category]}`.toLowerCase().includes(q) : true,
  )
  const searchedRejections = data.rejections.filter((r) =>
    q ? `${r.id} ${REJECTION_LABELS[r.reason]} ${r.notes}`.toLowerCase().includes(q) : true,
  )
  const matchesStage = (i: Item, f: StageFilter) => {
    if (f === 'All') return true
    if (f === 'At Booth') return i.status === 'RECEIVED'
    if (f === 'Completed') return i.status === 'REUSED' || i.status === 'RECYCLED'
    if (f === 'Rejected') return false
    return !['RECEIVED', 'REUSED', 'RECYCLED'].includes(i.status)
  }
  const visible = searchedItems.filter((i) => matchesStage(i, stage))

  const rejections = stage === 'All' || stage === 'Rejected' ? searchedRejections : []
  const totalDisplayed = visible.length + rejections.length
  const selectedItem = data.items.find((i) => i.id === selectedId)
  const visit = selectedItem && data.tickets.find(t => t.id === selectedItem.ticketId)
  const booking = selectedItem && data.bookings.find(b =>
    b.id === visit?.bookingId || b.items.some(d => d.itemId === selectedItem.id),
  )
  const slot = data.slots.find(s => s.id === (booking?.slotId ?? visit?.slotId))

  const filters: StageFilter[] = ['All', 'At Booth', 'In Lab', 'Completed', 'Rejected']
  const stageCount = (f: StageFilter) =>
    f === 'All'
      ? searchedItems.length + searchedRejections.length
      : f === 'Rejected'
        ? searchedRejections.length
        : searchedItems.filter((i) => matchesStage(i, f)).length
  const hasFilters = q !== '' || stage !== 'All'
  const resetFilters = () => {
    setSearch('')
    setStage('All')
  }

  const ecoPtsFor = (i: Item) => i.settledEcoPoints || 0
  const rewardPtsFor = (i: Item) => i.settledRewardPoints || 0

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-[20px] sm:text-[22px] font-extrabold text-[#0F172A] tracking-tight">
            My Items
          </h1>
        </div>
      </div>

      <div className="min-w-0 lg:bg-white lg:rounded-xl lg:border lg:border-slate-200 lg:shadow-[0_1px_3px_rgba(15,30,54,0.05)]">
        <div className="grid min-w-0 gap-2.5 max-lg:mb-3 lg:items-center lg:grid-cols-[minmax(0,1fr)_auto_auto] lg:px-4 lg:py-3 xl:px-5 lg:gap-2 xl:gap-3">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center lg:contents">
            <SearchBox
              value={search}
              onChange={setSearch}
              placeholder="Search item ID, model, or category"
              className="w-full sm:flex-1 lg:[&_input:placeholder-shown]:pr-2 lg:max-xl:[&_input]:text-[13px] [&_input]:bg-white max-lg:[&_input]:h-10 max-lg:[&_input]:rounded-xl max-lg:[&_input]:border-slate-200"
            />
            <div className="lg:hidden w-full sm:w-[220px] sm:shrink-0">
              <BoundedSelect
                ariaLabel="Filter by stage"
                value={stage}
                onChange={(value) => setStage(value as StageFilter)}
                options={filters.map((f) => ({ value: f, label: `${f} (${stageCount(f)})` }))}
                minMenuWidth={200}
                compact
                triggerClassName="w-full h-10 rounded-xl font-medium bg-white border-slate-200 text-slate-800"
              />
            </div>
            <span className="hidden lg:order-last lg:inline text-xs font-medium text-slate-500 tabular-nums">
              Showing {totalDisplayed} item{totalDisplayed === 1 ? '' : 's'}
            </span>
          </div>
          {hasFilters && (
            <div className="flex lg:hidden items-center justify-between px-0.5 text-xs font-medium text-slate-500">
              <span className="tabular-nums">
                Showing {totalDisplayed} item{totalDisplayed === 1 ? '' : 's'}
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
          <div className="hidden lg:flex">
            <div className="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
              {filters.map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setStage(f)}
                  className={`inline-flex h-7 items-center justify-center gap-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap px-1.5 xl:px-3 ${
                    stage === f
                      ? 'bg-blue-50/80 text-[#1D4ED8] ring-1 ring-blue-200'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Mobile Cards */}
        <div className="lg:hidden space-y-2.5">
          {visible.length === 0 && rejections.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,30,54,0.04)] py-10 text-center text-[13px] text-slate-500">
              No matching items.
            </div>
          ) : (
            <>
              {visible.map((i) => {
                const rewPts = rewardPtsFor(i)
                return (
                  <button
                    key={i.id}
                    type="button"
                    onClick={() => setSelectedId(i.id)}
                    className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-1 rounded-xl border border-slate-200 bg-white p-3.5 text-left shadow-[0_1px_2px_rgba(15,30,54,0.04)] active:bg-slate-50 md:px-5 md:py-4"
                  >
                    <div className="row-span-2 self-start">
                      <ItemThumbnail item={i} size="sm" />
                    </div>
                    <div className="min-w-0 truncate text-sm font-bold leading-5 text-slate-900">
                      {i.model}
                    </div>
                    <StageBadge status={i.status} />
                    <div className="col-span-2 flex min-w-0 items-center gap-1 text-xs font-medium text-slate-500 tabular-nums">
                      <span className="shrink-0 whitespace-nowrap">{i.id}</span>
                      <span className="truncate">· {CATEGORY_LABELS[i.category]}</span>
                    </div>
                    {i.status === 'RECYCLED' && (
                      <span className="col-start-2 col-span-2 text-[11px] font-medium text-emerald-700">
                        Confirmed recycled
                      </span>
                    )}
                    <div className="col-span-full mt-1.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[13px]">
                      <span className="font-semibold tabular-nums">
                        {rewPts > 0 ? (
                          <span className="text-emerald-700">+{rewPts} Reward pts</span>
                        ) : (
                          <span className="text-slate-500 font-medium">Pending</span>
                        )}
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-slate-400" />
                    </div>
                  </button>
                )
              })}
              {rejections.map((r) => (
                <div
                  key={r.id}
                  className="w-full rounded-xl border border-red-200 bg-white shadow-[0_1px_2px_rgba(15,30,54,0.04)] p-3.5 md:px-5 md:py-4 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0 text-sm font-bold text-slate-900">{REJECTION_LABELS[r.reason]}</span>
                    <Pill tone="red">Rejected</Pill>
                  </div>
                  <div className="text-xs font-medium text-slate-500 tabular-nums [overflow-wrap:anywhere]">
                    <span className="whitespace-nowrap">{r.id}</span> · {r.notes}
                  </div>
                </div>
              ))}
            </>
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden min-w-0 lg:block">
          <table className="w-full table-fixed text-left border-collapse">
            <colgroup>
              <col />
              <col className="w-[126px] xl:w-[155px]" />
              <col className="w-[76px] xl:w-[118px]" />
              <col className="w-[70px] xl:w-[90px]" />
              <col className="w-[118px] xl:w-[160px]" />
              <col className="w-[100px] xl:w-[195px]" />
              <col className="w-[30px] xl:w-10" />
            </colgroup>
            <thead className="bg-slate-50/80 border-y border-slate-200/80">
              <tr className="[&>th]:h-10 [&>th]:text-xs [&>th]:leading-4 [&>th]:font-semibold [&>th]:normal-case [&>th]:tracking-normal [&>th]:text-slate-600">
                <th className="pl-3 pr-1 xl:pl-5 xl:pr-3 text-left">Item</th>
                <th className="px-1.5 xl:px-3 text-left">Stage</th>
                <th className="px-1 xl:px-3 text-left">Data Wipe</th>
                <th className="px-2 xl:px-3 text-right">Weight</th>
                <th className="pl-2 pr-3 xl:pl-3 xl:pr-4 text-right">Reward Points</th>
                <th className="pl-3 pr-2 xl:pl-4 xl:pr-3 text-left">Updated (MYT)</th>
                <th className="pr-3 xl:pr-5 text-right" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-[13px]">
              {visible.length === 0 && rejections.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    No matching items.
                  </td>
                </tr>
              ) : (
                <>
                  {visible.map((i) => {
                    const rewPts = rewardPtsFor(i)
                    const log = data.auditLogs.find((l) => l.ref === i.id)
                    return (
                      <tr
                        key={i.id}
                        onClick={() => setSelectedId(i.id)}
                        className="group cursor-pointer hover:bg-slate-50 active:bg-slate-100 transition-colors"
                      >
                        <td className="pl-3 pr-1 xl:pl-5 xl:pr-3 py-3">
                          <div className="flex items-center gap-2 xl:gap-3 min-w-0">
                            <ItemThumbnail item={i} size="sm" />
                            <div className="min-w-0 flex-1">
                              <div className="font-semibold text-slate-900 group-hover:text-[#1D4ED8] truncate" title={i.model}>
                                {i.model}
                              </div>
                              <div className="grid min-w-0 grid-cols-[auto_1fr] items-center gap-x-1 text-xs font-medium text-slate-500 tabular-nums xl:flex">
                                <span className="whitespace-nowrap shrink-0">{i.id}</span>
                                <CopyIdButton value={i.id} label="Item ID" />
                                <span className="col-span-full truncate"><span className="hidden xl:inline">· </span>{CATEGORY_LABELS[i.category]}</span>
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-1.5 xl:px-3 py-3 lg:max-xl:[&>span]:px-1.5">
                          <StageBadge status={i.status} />
                          {i.status === 'RECYCLED' && (
                            <div className="mt-1 text-[11px] font-medium text-emerald-700">
                              Confirmed recycled
                            </div>
                          )}
                        </td>
                        <td className="px-1 xl:px-3 py-3 text-[12.5px] text-slate-600 capitalize">
                          {i.isHazardous ? 'Exempt' : i.dataWipeStatus.toLowerCase().replaceAll('_', ' ')}
                        </td>
                        <td className="px-2 xl:px-3 text-right py-3 tabular-nums text-slate-700 font-medium whitespace-nowrap">
                          {i.actualWeightKg !== null ? kg(i.actualWeightKg) : <span className="text-slate-500 font-medium">Pending</span>}
                        </td>
                        <td className="pl-2 pr-3 xl:pl-3 xl:pr-4 text-right py-3 tabular-nums">
                          {rewPts > 0 ? (
                            <span className="font-semibold text-emerald-700">+{rewPts} Reward pts</span>
                          ) : (
                            <span className="text-slate-500 font-medium">Pending</span>
                          )}
                        </td>
                        <td className="pl-3 pr-2 xl:pl-4 xl:pr-3 py-3 text-xs text-slate-500 tabular-nums">
                          {myt(log?.at ?? i.createdAt)}
                        </td>
                        <td className="pr-3 xl:pr-5 text-right py-3 text-slate-400 group-hover:text-[#1D4ED8]">
                          <ChevronRight className="w-4 h-4 ml-auto" />
                        </td>
                      </tr>
                    )
                  })}
                  {rejections.map((r) => (
                    <tr key={r.id} className="bg-red-50/25">
                      <td className="pl-3 pr-1 xl:pl-5 xl:pr-3 py-3">
                        <div className="font-bold text-slate-900 truncate">{REJECTION_LABELS[r.reason]}</div>
                        <div className="flex min-w-0 gap-1 text-xs text-slate-500 tabular-nums">
                          <span className="whitespace-nowrap shrink-0">{r.id}</span><span className="truncate">· {r.notes}</span>
                        </div>
                      </td>
                      <td className="px-1.5 xl:px-3 py-3">
                        <Pill tone="red">Rejected</Pill>
                      </td>
                      <td className="px-1 xl:px-3 py-3 text-slate-400">—</td>
                      <td className="px-2 xl:px-3 text-right py-3 text-slate-400">—</td>
                      <td className="pl-2 pr-3 xl:pl-3 xl:pr-4 text-right py-3 text-slate-400 tabular-nums">0 pts</td>
                      <td className="pl-3 pr-2 xl:pl-4 xl:pr-3 py-3 text-xs text-slate-400 tabular-nums">
                        {myt(r.createdAt)}
                      </td>
                      <td className="px-3 py-3" />
                    </tr>
                  ))}
                </>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Item Detail Drawer (Clickable Intake Photo -> Lightbox, Zero Item QR) */}
      {selectedItem && (
        <OverlaySheet
          dismissOnBackdrop
          title={selectedItem.model}
          idCopyValue={selectedItem.id}
          idCopyLabel="Item ID"
          subtitle={`${selectedItem.id} · ${CATEGORY_LABELS[selectedItem.category]} · ${SIZE_TIER_SHORT_LABELS[selectedItem.sizeTier]}`}
          headerBadge={<StageBadge status={selectedItem.status} />}
          onRequestClose={() => setSelectedId('')}
          footer={
            <button
              type="button"
              onClick={() => setSelectedId('')}
              className="w-full h-10 rounded-lg border border-slate-200 hover:bg-slate-50 font-semibold text-[13.5px] text-[#334155]"
            >
              Close
            </button>
          }
        >
          {(booking || visit) && (
            <div className="text-sm text-slate-600">
              <strong>{booking ? `Priority booking · ${booking.id}` : `Ticket ${visit?.ticketCode || visit?.number}`}</strong>
              {slot && <div>{shiftWindow(slot.start)}</div>}
            </div>
          )}
          {selectedItem.photo && (
            <button
              type="button"
              onClick={() => setLightboxItem(selectedItem)}
              className="group relative w-full h-[196px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100 cursor-zoom-in"
            >
              <img
                src={selectedItem.photo}
                alt={selectedItem.model}
                className="w-full h-full object-contain"
              />
              <span className="absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-md bg-slate-900/75 text-white text-[11.5px] font-semibold inline-flex items-center gap-1 opacity-90 group-hover:opacity-100">
                <ZoomIn className="w-3.5 h-3.5" />
                Click to zoom
              </span>
            </button>
          )}

          <dl className="grid grid-cols-2 gap-3 text-[12.5px] rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5">
            <div>
              <dt className="text-slate-500">Storage Box</dt>
              <dd className="font-bold text-[#0F172A] mt-0.5">
                {selectedItem.isHazardous ? 'Fireproof Box' : 'Normal Box'}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Net Weight</dt>
              <dd className="font-bold text-[#0F172A] mt-0.5 tabular-nums">
                {selectedItem.actualWeightKg !== null ? kg(selectedItem.actualWeightKg) : 'Pending weighing'}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Data Wipe</dt>
              <dd className="font-bold text-[#0F172A] mt-0.5 capitalize">
                {selectedItem.isHazardous
                  ? 'Exempt'
                  : selectedItem.dataWipeStatus.toLowerCase().replaceAll('_', ' ')}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Reward Points</dt>
              <dd className="font-bold mt-0.5 tabular-nums">
                {rewardPtsFor(selectedItem) > 0 ? (
                  <span className="text-emerald-700">
                    +{rewardPtsFor(selectedItem)} Reward pts
                  </span>
                ) : (
                  <span className="text-slate-600">Pending closure</span>
                )}
              </dd>
            </div>
          </dl>
          <p className="text-xs text-slate-500">
            Each point earned adds 1 spendable Reward Point and 1 lifetime Eco-Point.
          </p>

          {/* Processing Timeline */}
          <div className="space-y-2.5">
            <h3 className="text-[13px] font-bold text-[#0F172A]">Processing Timeline</h3>
            <div className="relative pl-6">
              <div className="absolute left-[7px] top-2 bottom-2 w-[2px] bg-slate-200" />
              <div className="space-y-4 text-[13px]">
                {(() => {
                  const status = selectedItem.status
                  const inLab = status === 'INSPECTING' || status === 'UNDER_REPAIR'
                  const pastLab =
                    status === 'AWAITING_BATCH' || status === 'REUSED' || status === 'RECYCLED'
                  const settled =
                    ecoPtsFor(selectedItem) > 0 || rewardPtsFor(selectedItem) > 0
                  const steps: { label: string; meta: string; done: boolean; active?: boolean }[] = [
                    {
                      label: 'Received',
                      meta: `Atrium Booth A · ${myt(selectedItem.createdAt)} MYT`,
                      done: true,
                    },
                    {
                      label: 'Handed Over',
                      meta:
                        status === 'HANDOVER_SUBMITTED'
                          ? 'Awaiting Tech Receipt'
                          : inLab || pastLab ? 'Received by technician' : 'Waiting for shift handover',
                      done: inLab || pastLab,
                      active: status === 'HANDOVER_SUBMITTED',
                    },
                    {
                      label: 'Inspecting / Under Repair',
                      meta: selectedItem.activeRepairTrack
                        ? `Active repair track: ${formatTrackLabel(selectedItem.activeRepairTrack)}`
                        : selectedItem.tracks.length > 0
                          ? `Repair tracks: ${selectedItem.tracks.map(formatTrackLabel).join(' → ')}`
                          : selectedItem.slaDueAt
                            ? `SLA due ${myt(selectedItem.slaDueAt)}`
                            : 'Pending tech receipt',
                      done: pastLab,
                      active: inLab,
                    },
                    ...(status === 'REUSED'
                      ? [
                          {
                            label: 'Reused',
                            meta: settled
                              ? 'Eco-Points & Reward Points settled'
                              : 'Completed for reuse',
                            done: true,
                          },
                        ]
                      : [
                          {
                            label:
                              status === 'AWAITING_BATCH' || status === 'RECYCLED'
                                ? 'Awaiting Batch'
                                : 'Reused or Awaiting Batch',
                            meta:
                              status === 'AWAITING_BATCH'
                                ? settled
                                  ? 'Pending Admin batch confirmation · Eco-Points & Reward Points settled'
                                  : 'Pending Admin batch confirmation'
                                : status === 'RECYCLED'
                                  ? 'Batch submitted and verified'
                                  : 'Awaiting technician disposition',
                            done: status === 'RECYCLED',
                            active: status === 'AWAITING_BATCH',
                          },
                          {
                            label: 'Confirmed recycled',
                            meta:
                              status === 'RECYCLED'
                                ? settled
                                  ? 'Admin batch confirmation complete · Eco-Points & Reward Points settled'
                                  : 'Admin batch confirmation complete'
                                : 'Pending Admin batch confirmation',
                            done: status === 'RECYCLED',
                          },
                        ]),
                  ]
                  return steps.map((step) => (
                    <div key={step.label} className="relative">
                      <span
                        className={`absolute -left-[22px] top-1.5 w-3 h-3 rounded-full ring-4 ring-white ${
                          step.active
                            ? 'bg-amber-500'
                            : step.done
                              ? 'bg-[#1D4ED8]'
                              : 'bg-slate-300'
                        }`}
                      />
                      <div
                        className={`font-semibold ${
                          step.active
                            ? 'text-amber-700'
                            : step.done
                              ? 'text-[#0F172A]'
                              : 'text-slate-400'
                        }`}
                      >
                        {step.label}
                      </div>
                      <div className="text-[12px] text-[#64748B] tabular-nums">{step.meta}</div>
                    </div>
                  ))
                })()}
              </div>
            </div>
          </div>
        </OverlaySheet>
      )}

      {lightboxItem && (
        <LightboxModal
          media={{
            title: lightboxItem.model,
            subtitle: `${lightboxItem.id} · Intake Evidence Photo`,
            content: (
              <img
                src={lightboxItem.photo}
                alt={lightboxItem.model}
                className="w-full max-h-[80vh] object-contain rounded-lg"
              />
            ),
          }}
          onClose={() => setLightboxItem(null)}
        />
      )}
    </div>
  )
}
