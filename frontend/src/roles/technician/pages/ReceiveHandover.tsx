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
    const hay = `${h.id} ${shift ?? ''} ${originLabel(h)} ${collector} ${items.map((i) => `${i.id} ${i.model} ${CATEGORY_LABELS[i.category]} ${i.donorName ?? (i.donorUserId ? 'Campus User' : 'Anonymous Guest')}`).join(' ')}`.toLowerCase()
    return hay.includes(q)
  })
  const totalItemCount = tabRows.reduce((s, r) => s + r.originalCount, 0)
  const hasFilters = q !== ''
  const reviewRow = allMapped.find((r) => r.h.id === reviewId)

  const renderSource = (h: Handover, source: string) => (
    <div className="space-y-1">
      <Pill tone={h.origin === 'ADMIN_REASSIGN' ? 'amber' : 'slate'}>{originLabel(h)}</Pill>
      <div>{source}</div>
      {h.status === 'AWAITING' && now - Date.parse(h.submittedAt) > day && (
        <div className="text-xs font-semibold text-amber-800">Pending &gt; 24h</div>
      )}
    </div>
  )
  const renderSafety = (items: Item[]) => {
    const groups = new Map<string, number>()
    for (const it of items) {
      const safety = it.isHazardous ? 'Hazardous' : 'Standard'
      const hours = it.isHazardous ? data.settings.hazardHours : data.settings.normalHours
      const label = safety + ' · ' + (it.slaEvaluated ? 'SLA Settled' : hours + 'h')
      groups.set(label, (groups.get(label) ?? 0) + 1)
    }
    return <div className="space-y-1">{[...groups].map(([label, count]) => (
      <div key={label} className={label.startsWith('Hazardous') ? 'font-semibold text-red-700' : 'text-slate-600'}>
        {label} × {count}
      </div>
    ))}</div>
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
        <h1 className="text-[20px] sm:text-[22px] font-extrabold text-[#0F172A] tracking-tight">
          Receive Handover
        </h1>
        {allMapped.some((x) => x.h.status === 'CONFIRMED') && (
          <div className="grid grid-cols-2 w-full sm:w-auto sm:inline-flex items-center gap-1 bg-slate-200/70 lg:bg-slate-100/90 p-1 rounded-xl lg:rounded-lg">
            {(['AWAITING', 'CONFIRMED'] as const).map((k) => {
              const count = allMapped.filter((x) => x.h.status === k).length
              const active = tab === k
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => setTab(k)}
                  className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg lg:rounded-md text-[12px] font-semibold transition-colors ${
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

      <div className="lg:bg-white lg:rounded-lg lg:border lg:border-slate-200/90 lg:shadow-[0_1px_3px_rgba(15,30,54,0.05)] lg:overflow-hidden">
        <div className="max-lg:mb-3 lg:px-5 lg:py-3.5 lg:border-b lg:border-slate-100">
          <div className="flex flex-col lg:flex-row lg:flex-wrap lg:items-center justify-between gap-2 lg:gap-2.5">
            <SearchBox
              value={search}
              onChange={setSearch}
              placeholder="Search handover ID, item ID, model, or source"
              className="w-full lg:flex-1 lg:min-w-[220px] lg:max-w-[380px] max-lg:[&_input]:h-10 max-lg:[&_input]:rounded-xl max-lg:[&_input]:bg-white max-lg:[&_input]:border-slate-200"
            />
            <div className="flex flex-wrap items-center justify-between max-lg:px-0.5 lg:ml-auto lg:justify-end gap-3 text-xs font-medium lg:font-normal">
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
              {filtered.map(({ h, items, originalCount, collector, shift }) => {
                const isOver24h = h.status === 'AWAITING' && now - Date.parse(h.submittedAt) > day
                return (
                  <div
                    key={h.id}
                    onClick={(e) => openFromRow(e, () => setReviewId(h.id))}
                    className="group cursor-pointer rounded-xl bg-white border border-slate-200/90 shadow-[0_1px_2px_rgba(15,30,54,0.04)] p-3.5 space-y-2.5 text-[12px]"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <button
                            type="button"
                            data-row-action
                            className="text-[13.5px] font-bold text-[#0F172A] group-hover:text-[#1D4ED8] tabular-nums shrink-0"
                          >
                            {h.id}
                          </button>
                          <Pill tone={h.origin === 'ADMIN_REASSIGN' ? 'amber' : 'slate'}>
                            {originLabel(h)}
                          </Pill>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#1D4ED8] shrink-0" />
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
                        <span className="min-w-0 flex-1 text-[12.5px] text-[#64748B] truncate">
                          <strong className="text-[#0F172A] font-semibold">
                            {originalCount} item{originalCount === 1 ? '' : 's'}
                          </strong>{' '}
                          {items.length > 0
                            ? `· ${items.slice(0, 2).map((it) => it.model).join(', ')}${items.length > 2 ? ` +${items.length - 2} more` : ''}`
                            : '· Reassigned / transferred from your queue'}
                        </span>
                      </div>
                    </div>

                    <div className="border-t border-slate-100 pt-2 space-y-1.5">
                      <div className="flex items-start justify-between gap-2 text-[12px]">
                        <span className="font-medium text-slate-700 tabular-nums [overflow-wrap:anywhere] min-w-0">
                          {collector}
                        </span>
                        <div className="shrink-0 text-right text-[11.5px] tabular-nums">
                          {renderSafety(items)}
                        </div>
                      </div>
                      {shift && <div className="text-xs text-slate-600">{shift}</div>}
                      <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
                        <span className="text-[#64748B] tabular-nums">
                          {formatMYTShort(h.submittedAt)} MYT
                        </span>
                        {isOver24h && (
                          <span className="inline-flex items-center rounded-md bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800">
                            Pending &gt; 24h
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full min-w-[660px] text-left text-[13.5px]">
                <thead className="bg-slate-50 text-[12px] uppercase tracking-wider text-slate-500 border-b border-slate-200/80">
                  <tr>
                    {['Handover ID', 'Items', 'Source / From', 'SLA / Safety', 'Submitted (MYT)', ''].map(
                      (label) => (
                        <th key={label} className="px-4 py-3 font-semibold">
                          {label}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map(({ h, items, originalCount, collector, shift }) => (
                    <tr
                      key={h.id}
                      onClick={(e) => openFromRow(e, () => setReviewId(h.id))}
                      className="group cursor-pointer hover:bg-blue-50/40 transition-colors"
                    >
                      <td className="px-4 py-4 whitespace-nowrap">
                        <div className="flex items-center gap-1 font-bold text-slate-900 group-hover:text-[#1D4ED8] tabular-nums">
                          <button type="button" data-row-action>
                            {h.id}
                          </button>
                          <CopyIdButton value={h.id} label="Handover ID" />
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <div className="ap-handover-items flex items-center gap-2.5">
                          {items.length > 0 && (
                            <div className="flex gap-1">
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
                      <td className="px-4 py-4 text-slate-700">{renderSource(h, collector)}{shift && <div className="mt-1 text-xs text-slate-500">{shift}</div>}</td>
                      <td className="px-4 py-4">{renderSafety(items)}</td>
                      <td className="px-4 py-4 whitespace-nowrap text-slate-600 tabular-nums text-[12.5px]">
                        {formatMYTShort(h.submittedAt)}
                      </td>
                      <td className="px-4 py-4 text-right">
                        {h.status === 'AWAITING' ? (
                          <button
                            type="button"
                            className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-blue-50/80 text-[#1D4ED8] hover:bg-blue-100 font-semibold text-[12px] transition-colors"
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
          collector={[reviewRow.collector, reviewRow.shift].filter(Boolean).join(' · ')}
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
  collector,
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
  collector: string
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
  const allChecked = items.length === originalCount && items.length > 0 && items.every((it) => checked.includes(it.id))
  const requestClose = () => (isAwaiting && checked.length ? setDiscard(true) : onClose())

  return (
    <OverlaySheet
      dismissOnBackdrop={!isAwaiting}
      title={h.id}
      idCopyValue={h.id}
      idCopyLabel="Handover ID"
      subtitle={`${originLabel(h)} · ${collector} · Submitted ${formatMYTShort(h.submittedAt)} MYT`}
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
      {h.origin === 'ADMIN_REASSIGN' && (
        <div className="rounded-lg bg-slate-50 p-3 text-sm break-words">
          <div><strong>Previous holder</strong> · {collector}</div>
          <div><strong>Reassignment reason</strong> · {h.reassignmentReason}</div>
        </div>
      )}
      {isAwaiting ? (
        <>
          <p className="text-[13px] text-slate-600 leading-relaxed">
            {h.origin === 'ADMIN_REASSIGN'
              ? 'Check each item. Confirming starts a fresh SLA for inspection and repair. Settled items go to Ready to Pack.'
              : 'Check each item before confirming. Confirming starts each SLA and transfers custody to you. Collectors don’t record weight.'}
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
              className={`flex flex-wrap items-center gap-3 p-3 rounded-lg border text-[12px] text-slate-600 transition-colors ${
                isAwaiting ? 'cursor-pointer' : ''
              } ${isChecked ? 'bg-blue-50/70 border-blue-200' : 'border-slate-200 bg-white'}`}
            >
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
              <span className="min-w-[140px] flex-1">
                <strong className="block text-[13.5px] text-slate-900 truncate">{it.model}</strong>
                <span className="tabular-nums">
                  {it.id} · {CATEGORY_LABELS[it.category]} · {SIZE_TIER_SHORT_LABELS[it.sizeTier]} ·{' '}
                  {it.donorName ?? (it.donorUserId ? 'Campus User' : 'Anonymous Guest')} · {it.actualWeightKg === null ? 'Pending Weighing' : it.actualWeightKg.toFixed(2) + ' kg'}
                </span>
                <span className="block">
                  {h.origin === 'ADMIN_REASSIGN' && isAwaiting && (
                    <>{transferStage(it)} · Data Wipe · {DATA_WIPE_LABELS[it.dataWipeStatus] ?? it.dataWipeStatus}</>
                  )}
                </span>
              </span>
              <span className="flex flex-col shrink-0 items-end gap-1">
                {it.isHazardous && <Pill tone="red">Hazardous</Pill>}
                {isAwaiting ? (
                  <span className="tabular-nums">
                    {it.slaEvaluated ? 'SLA Already Settled' : (
                      <>{h.origin === 'ADMIN_REASSIGN' && 'Fresh '}
                        {it.isHazardous ? hazardHours : normalHours}h {it.isHazardous ? 'Hazardous' : 'Standard'} SLA</>
                    )}
                  </span>
                ) : (
                  <span className="flex flex-col items-end gap-0.5 tabular-nums">
                    <SlaText sla={getLiveSlaMeta(it, now)} />
                    {!it.slaEvaluated && it.slaDueAt && (
                      <span className="text-[11px] text-[#64748B]">
                        {it.isHazardous ? `${hazardHours}h Hazardous` : `${normalHours}h Normal`} · Due {formatMYTShort(it.slaDueAt)} MYT
                      </span>
                    )}
                  </span>
                )}
              </span>
            </label>
          )
        })}
        </div>
      )}

      {isAwaiting && (
        <p className="text-[12px] text-slate-500">
          Physical mismatch or missing item? Do not confirm. {h.origin !== 'ADMIN_REASSIGN' && 'Ask the Collector to cancel or '}Contact Admin to reassign.
        </p>
      )}
    </OverlaySheet>
  )
}
