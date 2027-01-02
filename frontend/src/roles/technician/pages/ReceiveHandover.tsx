import { DialogSummaryCard } from '@/shared/components/DialogSummaryCard'
import { shiftWindow } from '@/shared/components/referenceLabels'
import { CATEGORY_LABELS } from '@/shared/components/formatLabels'
import { useMemo, useState } from 'react'
import { CheckCircle2, ChevronRight, X } from 'lucide-react'
import { useStaffWorkspace } from '@/state/AppContext'
import { api } from '@/services'
import type { Handover, Item } from '@/types'
import { SearchBox } from '@/shared/components/SearchBox'
import { Pill } from '@/shared/components/Pill'
import { CopyIdButton } from '@/shared/components/CopyIdButton'
import { OverlaySheet } from '@/shared/components/OverlaySheet'
import { SIZE_TIER_SHORT_LABELS } from '@/shared/components/DeviceFields'
import {
  DrawerConfirmLayer,
  ItemPhoto,
  ItemThumbnail,
  openFromRow,
} from '@/shared/components/uiHelpers'
import {
  DATA_WIPE_LABELS,
  formatMYTShort,
  getLiveSlaMeta,
  SlaText,
} from '@/shared/components/BatchArtifacts'

import { day } from '@/lib/format'
import { useAuthoritativeNow } from '@/shared/components/useAuthoritativeNow'

function originLabel(h: Handover) {
  return h.origin === 'ADMIN_REASSIGN' ? 'Admin Reassigned' : 'Collector Handover'
}

function transferStage(it: Item) {
  if (it.status === 'AWAITING_BATCH') return 'Awaiting Batch · Ready to Pack'
  if (it.status === 'UNDER_REPAIR') {
    const track = it.activeRepairTrack
    return 'Under Repair' + (track ? ' · ' + track[0] + track.slice(1).toLowerCase() : '')
  }
  return 'Inspecting'
}

export function ReceiveHandover() {
  const now = useAuthoritativeNow()
  const { data, run, pending } = useStaffWorkspace()
  const [search, setSearch] = useState('')
  const [tab, setTab] = useState<'AWAITING' | 'CONFIRMED'>('AWAITING')
  const [reviewId, setReviewId] = useState('')
  const [lastConfirmed, setLastConfirmed] = useState<{
    handoverId: string
    itemIds: string[]
  } | null>(null)

  const allMapped = useMemo(
    () =>
      data.handovers.map((h) => {
        const slot = data.slots.find(s => s.id === h.slotId)
        const collectorName = slot && slot.collectorId === h.collectorId ? slot.collectorName : undefined
        const items = data.items.filter((i) => h.items.includes(i.id))
        return {
          h,
          items,
          sourceName: h.origin === 'ADMIN_REASSIGN' ? h.sourceDisplayName : collectorName,
          shiftStart: slot?.start,
          shift: h.slotId && (slot ? `${h.slotId} · ${shiftWindow(slot.start)}` : h.slotId),
          originalCount: h.itemCount ?? h.items.length ?? items.length,
          collector: h.origin === 'ADMIN_REASSIGN'
            ? [h.sourceDisplayName, h.sourceAccountCode].filter(Boolean).join(' · ') || 'Technician'
            : [collectorName, h.collectorAccountCode].filter(Boolean).join(' · ') || 'Collector',
        }
      }),
    [data.handovers, data.items, data.slots],
  )

  const tabRows = allMapped.filter((x) => x.h.status === tab)
  const q = search.trim().toLowerCase()
  const filtered = tabRows.filter(({ h, items, collector, shift }) => {
    if (!q) return true
    const hay = `${h.id} ${shift ?? ''} ${originLabel(h)} ${collector} ${items.map((i) => `${i.id} ${i.model} ${CATEGORY_LABELS[i.category]}`).join(' ')}`.toLowerCase()
    return hay.includes(q)
  })
  const totalItemCount = tabRows.reduce((s, r) => s + r.originalCount, 0)
  const hasFilters = q !== ''
  const reviewRow = allMapped.find((r) => r.h.id === reviewId)

  const renderSource = (h: Handover, sourceName?: string) => {
    const reassigned = h.origin === 'ADMIN_REASSIGN'
    const primary =
      sourceName ||
      (reassigned ? h.sourceAccountCode : h.collectorAccountCode) ||
      (reassigned ? 'Technician' : 'Collector')
    const showCode = reassigned && Boolean(h.sourceAccountCode) && primary !== h.sourceAccountCode
    return (
      <div className="space-y-1 [overflow-wrap:anywhere]">
        <Pill tone={reassigned ? 'amber' : 'slate'}>{originLabel(h)}</Pill>
        <div className="font-medium text-slate-800 leading-snug">{primary}</div>
        {showCode && (
          <div className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
            {h.sourceAccountCode}
          </div>
        )}
        {h.status === 'AWAITING' && now - Date.parse(h.submittedAt) > day && (
          <div className="text-xs font-semibold text-amber-800">Pending &gt; 24h</div>
        )}
      </div>
    )
  }
  const renderSafety = (items: Item[]) => {
    const groups = new Map<
      string,
      { safety: string; status: string; isHazardous: boolean; isSettled: boolean; count: number }
    >()
    for (const it of items) {
      const safety = it.isHazardous ? 'Hazardous' : 'Standard'
      const hours = it.isHazardous ? data.settings.hazardHours : data.settings.normalHours
      const status = it.slaEvaluated ? 'SLA Settled' : `${hours}h`
      const key = `${safety} · ${status}`
      const prev = groups.get(key)
      groups.set(key, {
        safety,
        status,
        isHazardous: it.isHazardous,
        isSettled: it.slaEvaluated,
        count: (prev?.count ?? 0) + 1,
      })
    }
    if (items.length === 0) return null
    return (
      <div className="flex flex-wrap gap-1.5 text-xs leading-5 tabular-nums lg:block lg:space-y-1">
        {[...groups].map(([key, { safety, status, isHazardous, isSettled, count }]) => (
          <div
            key={key}
            className={`max-lg:rounded-md max-lg:px-2 max-lg:py-0.5 max-lg:font-semibold max-lg:whitespace-nowrap xl:whitespace-nowrap ${
              isHazardous
                ? 'font-semibold text-red-700 max-lg:bg-red-50'
                : isSettled
                  ? 'font-medium text-emerald-800 max-lg:bg-emerald-50'
                  : 'text-slate-600 max-lg:bg-slate-100'
            }`}
          >
            {safety} · <span className="whitespace-nowrap">{status}</span>
            {count > 1 && <span className="whitespace-nowrap"> × {count}</span>}
          </div>
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
        <h1 className="text-[20px] sm:text-[22px] font-extrabold text-[#0F172A] tracking-tight">
          Receive Handover
        </h1>
        {allMapped.some((x) => x.h.status === 'CONFIRMED') && (
          <div className="grid grid-cols-2 w-full sm:w-auto sm:inline-flex items-center gap-1 bg-slate-100 p-1 rounded-xl lg:rounded-lg">
            {(['AWAITING', 'CONFIRMED'] as const).map((k) => {
              const count = allMapped.filter((x) => x.h.status === k).length
              const active = tab === k
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => setTab(k)}
                  className={`inline-flex items-center justify-center gap-1.5 px-2.5 h-8 lg:h-7 rounded-lg lg:rounded-md text-[12px] font-semibold transition-colors ${
                    active
                      ? 'bg-white text-[#1D4ED8] shadow-sm'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  {k === 'AWAITING' ? 'Awaiting' : 'Confirmed'}
                  <span className="px-1.5 rounded-full bg-slate-200/80 text-[11px] font-bold tabular-nums text-slate-700">
                    {count}
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </div>

      {lastConfirmed && (() => {
        const confirmedItems = data.items.filter((it) => lastConfirmed.itemIds.includes(it.id))
        const activeSlaItems = confirmedItems.filter((it) => !it.slaEvaluated && it.slaDueAt)
        const settledCount = confirmedItems.filter((it) => it.slaEvaluated).length
        const allSettled = confirmedItems.length > 0 && activeSlaItems.length === 0 && settledCount === confirmedItems.length
        return (
          <div
            role="status"
            className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-3.5 text-[12.5px] text-emerald-950 space-y-2"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2 min-w-0">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <div className="font-bold">
                    Handover {lastConfirmed.handoverId} confirmed
                    {allSettled ? ' · SLA already settled (Ready to Pack)' : ' · SLA countdown active'}
                  </div>
                  <div className="text-emerald-900/90">
                    {allSettled
                      ? `${settledCount} settled item${settledCount === 1 ? '' : 's'} moved to Ready to Pack with no SLA reset.`
                      : `Active SLA timers started (${data.settings.normalHours}h Normal · ${data.settings.hazardHours}h Hazardous).`}
                  </div>
                </div>
              </div>
              <button
                type="button"
                aria-label="Dismiss receipt confirmation"
                onClick={() => setLastConfirmed(null)}
                className="w-7 h-7 rounded-lg hover:bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            {confirmedItems.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                {confirmedItems.map((it) => {
                  const sla = getLiveSlaMeta(it, now)
                  return (
                    <div
                      key={it.id}
                      className="rounded-lg border border-emerald-200/80 bg-white px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[#0F172A] truncate">{it.model}</div>
                        <div className="text-[11.5px] text-[#64748B] tabular-nums">
                          {it.id} ·{' '}
                          {it.slaEvaluated
                            ? 'SLA already settled'
                            : `${it.isHazardous ? `${data.settings.hazardHours}h Hazardous` : `${data.settings.normalHours}h Normal`} · Due ${formatMYTShort(it.slaDueAt)} MYT`}
                        </div>
                      </div>
                      <SlaText sla={sla} />
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )
      })()}

      <div className="min-w-0 lg:bg-white lg:rounded-xl lg:border lg:border-slate-200 lg:shadow-[0_1px_3px_rgba(15,30,54,0.05)]">
        <div className="max-lg:mb-3 lg:px-4 lg:py-3 xl:px-5">
          <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
            <SearchBox
              value={search}
              onChange={setSearch}
              placeholder="Search handover ID, item ID, model, or source"
              className="w-full lg:flex-1 lg:max-w-[480px] [&_input]:bg-white [&_input:placeholder-shown]:pr-2 max-lg:[&_input]:h-10 max-lg:[&_input]:rounded-xl max-lg:[&_input]:border-slate-200 max-[390px]:[&_input]:text-xs"
            />
            <div className="flex flex-wrap items-center justify-between max-lg:px-0.5 lg:ml-auto lg:justify-end gap-3 text-xs font-medium">
              <span className="text-slate-500 lg:text-[#64748B] tabular-nums">
                {hasFilters
                  ? `${filtered.length} of ${tabRows.length} handovers`
                  : `${totalItemCount} item${totalItemCount === 1 ? '' : 's'}`}
              </span>
              {hasFilters && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="text-[#1D4ED8] hover:underline font-semibold"
                >
                  Reset filters
                </button>
              )}
            </div>
          </div>
        </div>

        {!filtered.length ? (
          <p className="max-lg:bg-white max-lg:rounded-xl max-lg:border max-lg:border-slate-200/90 max-lg:shadow-[0_1px_2px_rgba(15,30,54,0.04)] py-12 text-center text-[13.5px] text-slate-500">
            {tabRows.length ? 'No handovers match your search.' : 'No pending handovers.'}
          </p>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="lg:hidden space-y-2.5">
              {filtered.map(({ h, items, originalCount, sourceName, collector }) => {
                const isOver24h = h.status === 'AWAITING' && now - Date.parse(h.submittedAt) > day
                return (
                  <div
                    key={h.id}
                    onClick={(e) => openFromRow(e, () => setReviewId(h.id))}
                    className="group cursor-pointer rounded-xl border border-slate-200 bg-white p-3.5 md:px-5 md:py-4 shadow-[0_1px_2px_rgba(15,30,54,0.04)] space-y-2.5 text-xs"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          data-row-action
                          className="text-sm font-bold leading-5 text-slate-900 group-hover:text-blue-700 tabular-nums shrink-0"
                        >
                          {h.id}
                        </button>
                        <Pill tone={h.origin === 'ADMIN_REASSIGN' ? 'amber' : 'slate'}>
                          {originLabel(h)}
                        </Pill>
                      </div>

                      <div className="flex items-center gap-2.5 min-w-0">
                        {items.length === 1 ? (
                          <ItemThumbnail size="sm" item={items[0]} />
                        ) : items.length > 1 ? (
                          <div className="flex gap-1 shrink-0">
                            {items.slice(0, 2).map((it) => (
                              <ItemThumbnail key={it.id} size="xs" item={it} />
                            ))}
                            {items.length > 2 && (
                              <span className="w-8 h-8 grid place-items-center bg-slate-100 rounded-md font-bold text-[12px]">
                                +{items.length - 2}
                              </span>
                            )}
                          </div>
                        ) : null}
                        <span className="min-w-0 flex-1 text-[13px] text-slate-600 [overflow-wrap:anywhere]">
                          <strong className="block text-sm font-semibold text-slate-900">
                            {originalCount === 1 && items.length === 1
                              ? items[0].model
                              : `${originalCount} item${originalCount === 1 ? '' : 's'}`}
                          </strong>
                          {!items.length ? 'Reassigned / transferred from your queue'
                            : originalCount === 1 ? '1 item'
                            : items.slice(0, 2).map((it) => it.model).join(', ')}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 empty:hidden">
                      {renderSafety(items)}
                      {isOver24h && <Pill tone="amber">Pending &gt; 24h</Pill>}
                    </div>
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-t border-slate-100 pt-2.5">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium text-slate-600">
                        <span className="truncate">{sourceName || collector}</span>
                        {h.status === 'CONFIRMED' && h.confirmedAt && (
                          <time dateTime={h.confirmedAt} className="whitespace-nowrap tabular-nums text-slate-500">
                            {formatMYTShort(h.confirmedAt).split(',')[0]}
                          </time>
                        )}
                      </div>
                      <span className="inline-flex items-center gap-1 font-semibold text-blue-700">
                        {h.status === 'AWAITING' ? 'Review' : 'Details'}
                        <ChevronRight className="size-4" />
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden min-w-0 lg:block">
              <table className="w-full table-fixed border-collapse text-left text-[13px]">
                <colgroup>
                  <col className="w-[104px] xl:w-[126px]" />
                  <col />
                  <col className="w-[142px] xl:w-[176px]" />
                  <col className="w-[146px] xl:w-[192px]" />
                  <col className="w-[88px] xl:w-[136px]" />
                  <col className="w-[98px] xl:w-[114px]" />
                </colgroup>
                <thead className="bg-slate-50/80 border-y border-slate-200/80">
                  <tr className="[&>th]:h-10 [&>th]:text-xs [&>th]:leading-4 [&>th]:font-semibold [&>th]:normal-case [&>th]:tracking-normal [&>th]:text-slate-600">
                    {['Handover ID', 'Items', 'Source / From', 'SLA / Safety', 'Submitted (MYT)', ''].map(
                      (label) => (
                        <th key={label} className="px-1.5 first:pl-3 xl:px-3 xl:first:pl-5 last:text-right">
                          {label}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map(({ h, items, originalCount, sourceName }) => (
                    <tr
                      key={h.id}
                      onClick={(e) => openFromRow(e, () => setReviewId(h.id))}
                      className="group cursor-pointer hover:bg-slate-50 transition-colors"
                    >
                      <td className="pl-3 pr-1.5 xl:pl-5 xl:pr-3 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-1 font-semibold text-slate-900 group-hover:text-[#1D4ED8] tabular-nums">
                          <button type="button" data-row-action>
                            {h.id}
                          </button>
                          <CopyIdButton value={h.id} label="Handover ID" />
                        </div>
                      </td>
                      <td className="px-1.5 xl:px-3 py-3 [overflow-wrap:anywhere]">
                        <div className="ap-handover-items flex xl:items-center xl:gap-2.5">
                          {items.length > 0 && (
                            <div className="flex shrink-0 gap-1">
                              {items.slice(0, 2).map((it) => (
                                <ItemThumbnail key={it.id} size="xs" item={it} />
                              ))}
                              {items.length > 2 && (
                                <span className="w-8 h-8 grid place-items-center bg-slate-100 rounded-md font-bold text-[12px]">
                                  +{items.length - 2}
                                </span>
                              )}
                            </div>
                          )}
                          <span className="text-slate-600">
                            <strong className="text-slate-900">
                              {originalCount} item{originalCount === 1 ? '' : 's'}
                            </strong>{' '}
                            {items.length > 0
                              ? `· ${items.slice(0, 2).map((it) => it.model).join(', ')}${items.length > 2 ? ` +${items.length - 2} more` : ''}`
                              : '· Reassigned / transferred from your queue'}
                          </span>
                        </div>
                      </td>
                      <td className="px-1.5 xl:px-3 py-3 text-slate-700">{renderSource(h, sourceName)}</td>
                      <td className="px-1.5 xl:px-3 py-3">{renderSafety(items)}</td>
                      <td className="px-1.5 xl:px-3 py-3 text-xs text-slate-500 tabular-nums">
                        {formatMYTShort(h.submittedAt)}
                      </td>
                      <td className="pl-1 pr-3 xl:pr-5 py-3 text-right">
                        {h.status === 'AWAITING' ? (
                          <button
                            type="button"
                            className="inline-flex items-center gap-1 h-8 px-2 xl:px-3 rounded-lg bg-blue-50/80 text-[#1D4ED8] hover:bg-blue-100 font-semibold text-[12px] transition-colors"
                          >
                            Review
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <Pill tone="emerald">Confirmed</Pill>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {reviewRow && (
        <HandoverReviewDrawer
          handover={reviewRow.h}
          items={reviewRow.items}
          originalCount={reviewRow.originalCount}
          sourceName={reviewRow.sourceName}
          shiftStart={reviewRow.shiftStart}
          normalHours={data.settings.normalHours}
          hazardHours={data.settings.hazardHours}
          now={now}
          pending={pending}
          onClose={() => setReviewId('')}
          onConfirm={async (reviewedIds) => {
            const normalActive = reviewRow.items.filter((it) => !it.isHazardous && !it.slaEvaluated).length
            const hazardActive = reviewRow.items.filter((it) => it.isHazardous && !it.slaEvaluated).length
            const settledOnly = reviewRow.items.length > 0 && normalActive === 0 && hazardActive === 0
            const slaSummary = settledOnly
              ? 'SLA already settled (ready to pack)'
              : [
                  normalActive > 0 ? `${data.settings.normalHours}h Normal` : '',
                  hazardActive > 0 ? `${data.settings.hazardHours}h Hazardous` : '',
                ]
                  .filter(Boolean)
                  .join(', ')
            const toastMsg = settledOnly
              ? `Handover ${reviewRow.h.id} confirmed · ${slaSummary}`
              : slaSummary
                ? `Handover ${reviewRow.h.id} confirmed · SLA started (${slaSummary})`
                : `Handover ${reviewRow.h.id} confirmed`
            const ok = await run(
              () => api.tech.receive({ id: reviewRow.h.id, reviewedIds }),
              toastMsg,
            )
            if (ok) {
              setLastConfirmed({ handoverId: reviewRow.h.id, itemIds: reviewedIds })
              setReviewId('')
            }
          }}
        />
      )}
    </div>
  )
}

function HandoverReviewDrawer({
  handover: h,
  items,
  originalCount,
  sourceName,
  shiftStart,
  normalHours,
  hazardHours,
  now,
  pending,
  onClose,
  onConfirm,
}: {
  handover: Handover
  items: Item[]
  originalCount: number
  sourceName?: string
  shiftStart?: string
  normalHours: number
  hazardHours: number
  now: number
  pending: boolean
  onClose: () => void
  onConfirm: (reviewedIds: string[]) => void
}) {
  const [checked, setChecked] = useState<string[]>([])
  const [discard, setDiscard] = useState(false)
  const isAwaiting = h.status === 'AWAITING'
  const reassigned = h.origin === 'ADMIN_REASSIGN'
  const accountCode = reassigned ? h.sourceAccountCode : h.collectorAccountCode
  const allChecked = items.length === originalCount && items.length > 0 && items.every((it) => checked.includes(it.id))
  const requestClose = () => (isAwaiting && checked.length ? setDiscard(true) : onClose())

  return (
    <OverlaySheet
      dismissOnBackdrop={!isAwaiting}
      title={h.id}
      idCopyValue={h.id}
      idCopyLabel="Handover ID"
      headerBadge={
        <Pill tone={isAwaiting ? 'amber' : 'emerald'}>
          {isAwaiting ? 'Awaiting Receipt' : 'Confirmed'}
        </Pill>
      }
      onRequestClose={requestClose}
      wide
      confirmOverlay={
        discard && (
          <DrawerConfirmLayer
            tone="danger"
            title="Discard verification progress?"
            body={<DialogSummaryCard title={h.id} count={<>{checked.length} of {items.length} checked</>} />}
            subtitle="Closing clears your checkmarks."
            cancelLabel="Keep checking"
            confirmLabel="Discard & close"
            onCancel={() => setDiscard(false)}
            onConfirm={onClose}
          />
        )
      }
      footer={
        isAwaiting ? (
          <div className="flex gap-2 text-[13.5px] font-bold">
            <button
              type="button"
              onClick={requestClose}
              className="h-11 px-4 rounded-lg border border-slate-200 hover:bg-slate-50 text-[#334155]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!allChecked || pending}
              onClick={() => onConfirm(checked)}
              className="h-11 flex-1 rounded-lg bg-[#1D4ED8] enabled:hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed text-white transition-colors"
            >
              Confirm Receipt ({items.length} item{items.length === 1 ? '' : 's'})
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onClose}
            className="w-full h-10 rounded-lg border border-slate-200 hover:bg-slate-50 font-semibold text-[#334155]"
          >
            Close
          </button>
        )
      }
    >
      <dl className="m-0 rounded-xl border border-slate-200/80 bg-slate-50/80 p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
        <div className="min-w-0">
          <dt className="text-[11px] font-medium text-slate-500">
            {reassigned ? 'Previous holder' : 'From'}
          </dt>
          <dd className="m-0 mx-0 mt-0.5 text-[13px] font-semibold text-slate-900 [overflow-wrap:anywhere]">
            {sourceName || (reassigned ? 'Technician' : 'Collector')}
            {accountCode && (
              <span className="block mt-0.5 text-[12px] font-normal text-slate-500 whitespace-nowrap tabular-nums">
                {accountCode}
              </span>
            )}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-[11px] font-medium text-slate-500">Source</dt>
          <dd className="m-0 mx-0 mt-0.5 text-[13px] font-semibold text-slate-900">
            {originLabel(h)}
          </dd>
        </div>
        {reassigned && h.reassignmentReason && (
          <div className="min-w-0">
            <dt className="text-[11px] font-medium text-slate-500">Reason</dt>
            <dd className="m-0 mx-0 mt-0.5 text-[13px] font-semibold text-slate-900 [overflow-wrap:anywhere]">
              {h.reassignmentReason}
            </dd>
          </div>
        )}
        {h.slotId && (
          <div className="min-w-0">
            <dt className="text-[11px] font-medium text-slate-500">Shift</dt>
            <dd className="m-0 mx-0 mt-0.5 text-[13px] font-semibold text-slate-900 tabular-nums">
              <span className="block whitespace-nowrap">{h.slotId}</span>
              {shiftStart && (
                <span className="block mt-0.5 text-[12px] font-normal text-slate-500 text-pretty">
                  {shiftWindow(shiftStart).replace(' MYT', '\u00a0MYT')}
                </span>
              )}
            </dd>
          </div>
        )}
        <div className="min-w-0">
          <dt className="text-[11px] font-medium text-slate-500">Submitted</dt>
          <dd className="m-0 mx-0 mt-0.5 text-[13px] font-semibold text-slate-900 whitespace-nowrap tabular-nums">
            {formatMYTShort(h.submittedAt)} MYT
          </dd>
        </div>
      </dl>
      {isAwaiting ? (
        <>
          <p className="text-xs leading-5 text-slate-600">
            {reassigned
              ? items.some((it) => !it.slaEvaluated)
                ? 'Confirming transfers custody and starts fresh SLAs for inspection and repair.'
                : 'Confirming transfers custody to you.'
              : 'Confirming transfers custody and starts the SLA.'}
            {reassigned && items.some((it) => it.slaEvaluated) && ' Settled items go to Ready to Pack without an SLA reset.'}
          </p>
          <label className="flex gap-3 items-center cursor-pointer text-[13.5px] font-bold py-1 text-[#0F172A]">
            <input
              type="checkbox"
              className="w-4 h-4"
              checked={allChecked}
              ref={(el) => {
                if (el) el.indeterminate = checked.length > 0 && !allChecked
              }}
              onChange={(e) =>
                setChecked(e.target.checked ? items.map((it) => it.id) : [])
              }
            />
            Mark all checked
            <span className="ml-auto tabular-nums text-slate-500">
              {checked.length} / {items.length}
            </span>
          </label>
        </>
      ) : (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-[12.5px] text-emerald-900">
          Confirmed on <strong>{formatMYTShort(h.confirmedAt)} MYT</strong>. Original receipt count:{' '}
          <strong className="tabular-nums">{originalCount}</strong> item{originalCount === 1 ? '' : 's'}.{' '}
          {items.length < originalCount
            ? `${originalCount - items.length} item${originalCount - items.length === 1 ? ' was' : 's were'} later reassigned to another technician.`
            : 'Receipt confirmed.'}
        </div>
      )}

      {items.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-6 text-center text-[13px] text-slate-600">
          Receipt summary preserved ({originalCount} original item{originalCount === 1 ? '' : 's'}).
          All items from this handover were reassigned and are no longer in your custody.
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((it) => {
            const isChecked = checked.includes(it.id)
            return (
              <label
                key={it.id}
                className={`block space-y-2.5 p-3 rounded-lg border text-[12px] text-slate-600 transition-colors ${
                  isAwaiting ? 'cursor-pointer' : ''
                } ${isChecked ? 'bg-blue-50/70 border-blue-200' : it.isHazardous ? 'border-red-200 bg-white' : 'border-slate-200 bg-white'}`}
              >
                <span className="flex items-center gap-3">
                  {isAwaiting && (
                    <input
                      type="checkbox"
                      className="w-4 h-4 shrink-0"
                      checked={isChecked}
                      aria-label={`Verify ${it.id} ${it.model}`}
                      onChange={(e) =>
                        setChecked((prev) =>
                          e.target.checked
                            ? [...prev, it.id]
                            : prev.filter((id) => id !== it.id),
                        )
                      }
                    />
                  )}
                  <ItemPhoto size="sm" imageUrl={it.photo} alt={it.model} />
                  <span className="min-w-0">
                    <strong className="block text-sm text-slate-900 [overflow-wrap:anywhere]">{it.model}</strong>
                    <span className="whitespace-nowrap tabular-nums">{it.id}</span>
                  </span>
                </span>
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-medium text-slate-800">{CATEGORY_LABELS[it.category]}</span>
                  <span>{SIZE_TIER_SHORT_LABELS[it.sizeTier]}</span>
                </span>
                {reassigned && isAwaiting && (
                  <span className="flex flex-wrap gap-x-3 gap-y-1">
                    <span>{transferStage(it)}</span>
                    <span>Data Wipe · {DATA_WIPE_LABELS[it.dataWipeStatus] ?? it.dataWipeStatus}</span>
                  </span>
                )}
                <span className="flex flex-wrap items-center gap-1.5">
                  <Pill tone="slate">{it.actualWeightKg === null ? 'Pending Weighing' : it.actualWeightKg.toFixed(2) + ' kg'}</Pill>
                  {isAwaiting && (
                    <Pill tone={it.slaEvaluated ? 'emerald' : it.isHazardous ? 'red' : 'blue'}>
                      {it.slaEvaluated ? (reassigned ? 'SLA Already Settled' : 'SLA Settled') : (
                        <>{reassigned && 'Fresh '}{it.isHazardous ? hazardHours : normalHours}h {it.isHazardous ? 'Hazardous' : 'Standard'}{reassigned && ' SLA'}</>
                      )}
                    </Pill>
                  )}
                  {it.isHazardous && <Pill tone="red">Hazardous · Fireproof Box</Pill>}
                </span>
                {!isAwaiting && (
                  <span className="flex flex-wrap items-center gap-2 tabular-nums">
                    <SlaText sla={getLiveSlaMeta(it, now)} />
                    {!it.slaEvaluated && it.slaDueAt && (
                      <span className="text-xs text-slate-600">
                        {it.isHazardous ? `${hazardHours}h Hazardous` : `${normalHours}h Normal`} · Due {formatMYTShort(it.slaDueAt)} MYT
                      </span>
                    )}
                  </span>
                )}
              </label>
            )
          })}
        </div>
      )}

      {isAwaiting && (
        <div className="rounded-lg border border-amber-200/70 bg-amber-50/70 px-3 py-2 text-xs leading-5 text-amber-950">
          <strong className="block">Missing or mismatched item? Do not confirm.</strong>
          {reassigned ? 'Contact Admin to reassign.' : 'Ask the Collector to cancel or contact Admin to reassign.'}
        </div>
      )}
    </OverlaySheet>
  )
}
