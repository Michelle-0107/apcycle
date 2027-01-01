import { displayText } from './referenceLabels'
import { publicReference } from '@/lib/accountIdentity'
import { useEffect, useState, type ReactNode } from 'react'
import {
  ChevronDown,
  Clock,
  FileText,
  Image as ImageIcon,
  Lock,
} from 'lucide-react'
import type {
  Account,
  Audit,
  DataWipeStatus,
  Item,
  Materials,
  RecyclingBatch,
} from '@/types'
import { hour, kg, myt, rm } from '@/lib/format'
import { OverlaySheet } from './OverlaySheet'
import { CopyIdButton } from './CopyIdButton'
import { Pill } from './Pill'
import { ItemPhoto, TONE_CLASSES } from './uiHelpers'
import { formatEventLabel } from './formatLabels'

export const MATERIAL_FIELDS = [
  { key: 'metalsKg', label: 'Metals (kg)', shortLabel: 'Metals' },
  { key: 'plasticsKg', label: 'Plastics (kg)', shortLabel: 'Plastics' },
  { key: 'pcbKg', label: 'PCB (kg)', shortLabel: 'PCB' },
  { key: 'batteriesKg', label: 'Batteries (kg)', shortLabel: 'Batteries' },
  { key: 'otherKg', label: 'Other (kg)', shortLabel: 'Other' },
] as const

const STAGE_LABELS: Record<string, string> = {
  RECEIVED: 'Received',
  HANDOVER_SUBMITTED: 'Awaiting Tech',
  INSPECTING: 'Inspecting',
  UNDER_REPAIR: 'Under Repair',
  AWAITING_BATCH: 'Awaiting Batch',
  REUSED: 'Reused',
  RECYCLED: 'Recycled',
}

const STAGE_DOTS: Record<string, string> = {
  INSPECTING: 'bg-blue-600',
  UNDER_REPAIR: 'bg-violet-600',
  AWAITING_BATCH: 'bg-amber-500',
  REUSED: 'bg-emerald-600',
  RECYCLED: 'bg-slate-500',
}

export const DISPOSITION_LABELS: Record<string, string> = {
  DIRECT_REUSE: 'Direct Reuse',
  REPAIRED_TO_REUSE: 'Repaired to Reuse',
  DIRECT_RECYCLE: 'Direct Recycle',
  BER_RECYCLE: 'BER Recycle',
}

export const DATA_WIPE_LABELS: Record<DataWipeStatus, string> = {
  PENDING: 'Pending',
  DATA_WIPED: 'Data Wiped',
  STORAGE_REMOVED: 'Storage Removed',
  NO_STORAGE: 'No Storage',
  EXEMPT: 'Exempt (Hazardous)',
}

export const DATA_WIPE_OPTIONS: {
  key: Exclude<DataWipeStatus, 'PENDING' | 'EXEMPT'>
  label: string
}[] = [
  { key: 'DATA_WIPED', label: 'Data Wiped' },
  { key: 'STORAGE_REMOVED', label: 'Storage Removed' },
  { key: 'NO_STORAGE', label: 'No Storage' },
]

export const toGrams = (n: number) => Math.round((Number(n) || 0) * 100)

export function sumMaterialWeights(mw?: Partial<Materials> | null): number {
  if (!mw) return 0
  return (
    MATERIAL_FIELDS.reduce((sum, f) => sum + toGrams(Number(mw[f.key] ?? 0)), 0) / 100
  )
}

export function aggregateMaterialsFromItems(items: Item[]): Materials {
  const acc: Record<string, number> = {
    metalsKg: 0,
    plasticsKg: 0,
    pcbKg: 0,
    batteriesKg: 0,
    otherKg: 0,
  }
  const notes: string[] = []
  for (const it of items) {
    if (!it.materials) continue
    for (const f of MATERIAL_FIELDS) {
      acc[f.key] += toGrams(it.materials[f.key] ?? 0)
    }
    if (it.materials.otherNote) notes.push(it.materials.otherNote)
  }
  return {
    metalsKg: acc.metalsKg / 100,
    plasticsKg: acc.plasticsKg / 100,
    pcbKg: acc.pcbKg / 100,
    batteriesKg: acc.batteriesKg / 100,
    otherKg: acc.otherKg / 100,
    otherNote: notes.length ? notes.join('; ') : null,
  }
}

export function formatKB(bytes: number): string {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`
  return `${Math.round(bytes / 1024)} KB`
}

export function formatPts(n: number): string {
  return `${Number(n || 0).toFixed(2).replace(/\.00$/, '')} pts`
}

export function formatMYTShort(value: string | number | null | undefined): string {
  if (!value) return '—'
  return new Date(value).toLocaleString('en-GB', {
    timeZone: 'Asia/Kuala_Lumpur',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
}

export function dataUrlBytes(dataUrl: string): number {
  if (!dataUrl.startsWith('data:')) return 0
  const b64 = dataUrl.split(',')[1] ?? ''
  return Math.round((b64.length * 3) / 4)
}

interface LiveSlaMeta {
  label: string
  tone: 'red' | 'amber' | 'emerald' | 'slate'
  isAtRisk: boolean
  isOverdue: boolean
  sortGroup: number
  sortDiff: number
}

export function getLiveSlaMeta(item: Item, nowMs: number): LiveSlaMeta {
  const open = item.status === 'INSPECTING' || item.status === 'UNDER_REPAIR'
  if (item.status === 'AWAITING_BATCH' || (open && !item.slaEvaluated && !item.slaDueAt)) {
    return {
      label: item.status === 'AWAITING_BATCH' ? 'SLA Settled' : 'SLA Paused',
      tone: 'slate', isAtRisk: false, isOverdue: false, sortGroup: 3, sortDiff: 0,
    }
  }
  if (item.slaEvaluated || !open || !item.slaDueAt) {
    if (item.slaEvaluated && item.slaOutcome === 'ON_TIME') {
      return { label: 'On Time', tone: 'emerald', isAtRisk: false, isOverdue: false, sortGroup: 3, sortDiff: 0 }
    }
    if (item.slaEvaluated && item.slaOutcome === 'OVERDUE') {
      return { label: 'Overdue', tone: 'red', isAtRisk: false, isOverdue: true, sortGroup: 3, sortDiff: 0 }
    }
    return { label: 'Closed', tone: 'slate', isAtRisk: false, isOverdue: false, sortGroup: 4, sortDiff: 0 }
  }
  const diff = Date.parse(item.slaDueAt) - nowMs
  if (diff < 0) {
    const elapsed = -diff < hour ? '<1h' : `${Math.floor(-diff / hour)}h`
    return { label: `Overdue ${elapsed}`, tone: 'red', isAtRisk: true, isOverdue: true, sortGroup: 0, sortDiff: diff }
  }
  const h = Math.floor(diff / hour)
  const m = Math.floor((diff % hour) / 60000)
  if (diff <= 24 * hour) {
    return {
      label: diff === 0 ? 'Due now' : h > 0 ? `${h}h ${m}m left` : m ? `${m}m left` : '<1m left',
      tone: 'amber',
      isAtRisk: true,
      isOverdue: false,
      sortGroup: 1,
      sortDiff: diff,
    }
  }
  const d = Math.floor(h / 24)
  return {
    label: `${d}d ${h % 24}h left`,
    tone: 'emerald',
    isAtRisk: false,
    isOverdue: false,
    sortGroup: 2,
    sortDiff: diff,
  }
}

export function StageBadge({ status }: { status: string }) {
  const dot = STAGE_DOTS[status] || STAGE_DOTS.RECYCLED
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 h-6 text-[12px] font-semibold whitespace-nowrap ${TONE_CLASSES.stage}`}
    >
      <span aria-hidden="true" className={`w-1.5 h-1.5 rounded-full ${dot}`} />
      {STAGE_LABELS[status] || status.replaceAll('_', ' ')}
    </span>
  )
}

function BatchBadge({ status }: { status: RecyclingBatch['status'] }) {
  return status === 'CONFIRMED' ? (
    <Pill tone="emerald">Confirmed</Pill>
  ) : (
    <Pill tone="amber">Pending Admin</Pill>
  )
}

export function SlaText({ sla }: { sla: LiveSlaMeta }) {
  const color =
    sla.tone === 'red'
      ? 'text-red-700 font-semibold'
      : sla.tone === 'amber'
        ? 'text-amber-700 font-semibold'
        : sla.tone === 'emerald'
          ? 'text-slate-600'
          : 'text-slate-500'
  return (
    <span className={`inline-flex items-center gap-1.5 text-[12px] tabular-nums whitespace-nowrap ${color}`}>
      <Clock className="w-3.5 h-3.5 shrink-0" />
      {sla.label}
    </span>
  )
}

export function SortedWeights({
  weights,
  total,
  totalLabel = 'Total Weight',
}: {
  weights: Partial<Materials>
  total: number
  totalLabel?: string
}) {
  return (
    <dl className="grid grid-cols-3 gap-2 text-[12px] tabular-nums">
      {MATERIAL_FIELDS.map((field) => (
        <div key={field.key} className="rounded-md bg-slate-50 p-2 min-w-0">
          <dt className="text-slate-500">{field.shortLabel}</dt>
          <dd className="font-bold text-[#0F172A] mt-0.5">{kg(Number(weights[field.key] || 0))}</dd>
        </div>
      ))}
      <div className="bg-blue-50 text-[#1D4ED8] rounded-md p-2">
        <dt className="font-semibold">{totalLabel}</dt>
        <dd className="mt-0.5 font-extrabold">{kg(total)}</dd>
      </div>
    </dl>
  )
}

export function PackagingAlert({ items }: { items: Item[] }) {
  const count = items.filter((it) => it?.isHazardous).length
  if (!count) return null
  return (
    <p
      role="alert"
      className="bg-red-50 border border-red-200 text-red-800 text-[12px] rounded-md px-3 py-2 font-semibold"
    >
      Contains {count} hazardous item{count === 1 ? '' : 's'} — verify hazardous packaging before handover
    </p>
  )
}

function SystemReceiptGraphic({
  receipt,
  batchId,
  recyclerId,
  recyclerName,
  materialTotals,
  totalWeightKg,
  large = false,
}: {
  receipt: RecyclingBatch['receipt']
  batchId: string
  recyclerId: string
  recyclerName: string
  materialTotals: Materials
  totalWeightKg: number
  large?: boolean
}) {
  const isConfirmed = receipt.stamp === 'CONFIRMED'
  const stampColor = isConfirmed ? '#15803D' : '#B45309'
  const stampBg = isConfirmed ? '#DCFCE7' : '#FEF3C7'
  const stampLabel = isConfirmed ? 'CONFIRMED' : 'PENDING ADMIN'

  return (
    <svg
      viewBox="0 0 380 264"
      className={large ? 'w-full h-auto block' : 'w-full h-full block'}
      aria-label={`System-generated recycle receipt ${receipt.id}`}
    >
      <rect width="380" height="264" fill="#F8FAFC" />
      <rect x="14" y="12" width="352" height="240" rx="10" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
      <rect x="28" y="26" width="84" height="8" rx="4" fill="#1D4ED8" />
      <text x="352" y="34" textAnchor="end" fontSize="9.5" fontWeight="700" fill="#64748B">
        {receipt.id}
      </text>
      <text x="28" y="54" fontSize="13" fontWeight="800" fill="#0F172A">
        ELECTRONIC RECYCLE RECEIPT
      </text>
      <text x="28" y="70" fontSize="10" fontWeight="500" fill="#64748B">
        {`Batch ${batchId} · Submitted ${formatMYTShort(receipt.createdAt)} MYT`}
      </text>
      <line x1="28" y1="82" x2="352" y2="82" stroke="#CBD5E1" strokeWidth="1" strokeDasharray="4 3" />

      <text x="28" y="101" fontSize="10" fontWeight="600" fill="#64748B">
        Authorized 3rd Party
      </text>
      <text x="352" y="101" textAnchor="end" fontSize="10" fontWeight="700" fill="#0F172A">
        {recyclerName || 'Authorized Recycler'}
      </text>

      <rect x="28" y="112" width="324" height="84" rx="7" fill="#F8FAFC" stroke="#E2E8F0" strokeWidth="1" />
      <text x="40" y="129" fontSize="9.5" fontWeight="600" fill="#64748B">Metals</text>
      <text x="176" y="129" textAnchor="end" fontSize="10.5" fontWeight="700" fill="#0F172A">{kg(materialTotals.metalsKg)}</text>
      <text x="204" y="129" fontSize="9.5" fontWeight="600" fill="#64748B">Plastics</text>
      <text x="340" y="129" textAnchor="end" fontSize="10.5" fontWeight="700" fill="#0F172A">{kg(materialTotals.plasticsKg)}</text>
      <line x1="40" y1="141" x2="340" y2="141" stroke="#E2E8F0" strokeWidth="1" />
      <text x="40" y="158" fontSize="9.5" fontWeight="600" fill="#64748B">PCB</text>
      <text x="176" y="158" textAnchor="end" fontSize="10.5" fontWeight="700" fill="#0F172A">{kg(materialTotals.pcbKg)}</text>
      <text x="204" y="158" fontSize="9.5" fontWeight="600" fill="#64748B">Batteries</text>
      <text x="340" y="158" textAnchor="end" fontSize="10.5" fontWeight="700" fill="#0F172A">{kg(materialTotals.batteriesKg)}</text>
      <line x1="40" y1="169" x2="340" y2="169" stroke="#E2E8F0" strokeWidth="1" />
      <text x="40" y="186" fontSize="9.5" fontWeight="600" fill="#64748B">Other</text>
      <text x="176" y="186" textAnchor="end" fontSize="10.5" fontWeight="700" fill="#0F172A">{kg(materialTotals.otherKg || 0)}</text>
      <text x="204" y="186" fontSize="9" fontWeight="500" fill="#64748B">{recyclerId || 'REC'}</text>

      <text x="28" y="220" fontSize="10.5" fontWeight="600" fill="#475569">
        Total Batch Weight
      </text>
      <text x="28" y="238" fontSize="16" fontWeight="800" fill="#1D4ED8">
        {kg(totalWeightKg)}
      </text>

      <g transform="rotate(-6 286 224)">
        <rect x="220" y="209" width="132" height="28" rx="6" fill={stampBg} stroke={stampColor} strokeWidth="1.6" />
        <text x="286" y="227" textAnchor="middle" fontSize="10" fontWeight="800" fill={stampColor}>
          {stampLabel}
        </text>
      </g>
    </svg>
  )
}

export function HandoverPhotoPreview({
  photo,
  batchId,
  recyclerName,
  large = false,
}: {
  photo: string
  batchId: string
  recyclerName?: string
  large?: boolean
}) {
  if (!photo) return null
  if (photo.startsWith('data:image/') || photo.startsWith('http') || photo.startsWith('/')) {
    return (
      <img
        src={photo}
        alt={`Handover proof photo for ${batchId}`}
        className={`w-full ${large ? 'h-auto max-h-[80vh] object-contain rounded-lg' : 'h-full object-cover'}`}
      />
    )
  }
  return (
    <svg
      viewBox="0 0 380 176"
      className={large ? 'w-full h-auto block' : 'w-full h-full block'}
      aria-label={`Handover proof photo ${batchId}`}
    >
      <rect width="380" height="176" fill="#EFF6FF" />
      <rect x="18" y="16" width="344" height="144" rx="10" fill="#FFFFFF" stroke="#BFDBFE" strokeWidth="1.5" />
      <rect x="40" y="54" width="80" height="62" rx="6" fill="#DBEAFE" stroke="#60A5FA" strokeWidth="1.5" />
      <text x="138" y="68" fontSize="11.5" fontWeight="800" fill="#0F172A">HANDOVER PROOF PHOTO</text>
      <text x="138" y="88" fontSize="10" fontWeight="600" fill="#1D4ED8">{batchId}</text>
      <text x="138" y="106" fontSize="9.5" fontWeight="500" fill="#475569">{recyclerName || 'Authorized Recycler'}</text>
    </svg>
  )
}

function DrawerTabs({
  count,
  view,
  onChange,
}: {
  count: number
  view: 'DETAIL' | 'AUDIT'
  onChange: (v: 'DETAIL' | 'AUDIT') => void
}) {
  return (
    <div className="flex gap-1 rounded-lg bg-slate-100 p-1" role="group" aria-label="Drawer view">
      {(['DETAIL', 'AUDIT'] as const).map((key) => (
        <button
          type="button"
          key={key}
          aria-pressed={view === key}
          onClick={() => onChange(key)}
          className={`flex-1 h-9 border text-[13px] font-semibold rounded-md transition-colors ${
            view === key
              ? 'bg-blue-50/80 text-[#1D4ED8] border-blue-200'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          {key === 'DETAIL' ? 'Overview' : `Activity (${count})`}
        </button>
      ))}
    </div>
  )
}

export function ActivityTimeline({
  logs,
  accounts,
}: {
  logs: Audit[]
  accounts?: Account[]
}) {
  const actorName = (actor: string) => {
    const found = accounts?.find((a) => a.id === actor)
    return found ? `${found.name} (${found.accountCode})` : actor === 'SYSTEM' ? 'System' : 'Staff'
  }
  return (
    <div className="bg-white rounded-lg [overflow-wrap:anywhere]">
      {logs.length === 0 ? (
        <div className="py-12 text-center text-[13px] text-slate-500">No audit events recorded</div>
      ) : (
        <div className="relative pl-6">
          <div className="absolute left-[5px] top-2 bottom-2 w-[2px] bg-[#E2E8F0]" />
          <div className="space-y-5">
            {logs.map((log, i) => (
              <div key={`${log.at}-${log.ref}-${i}`} className="relative space-y-0.5">
                <span className="absolute -left-[24px] top-1.5 w-3 h-3 rounded-full bg-[#475569] ring-4 ring-white" />
                <div className="text-[12px] text-[#64748B] tabular-nums">
                  {myt(log.at)} MYT · {actorName(log.actor)}
                </div>
                <div className="text-[13.5px] font-bold text-[#0F172A]">
                  {formatEventLabel(log.action)}
                </div>
                <p className="text-[12px] text-[#475569] leading-relaxed break-words">
                  {log.action !== 'COL-16' && displayText(publicReference(log.detail, accounts ?? []))}
                </p>
                {log.delta !== undefined && log.delta !== 0 && (
                  <span
                    className={`inline-block mt-1 px-2 py-0.5 rounded border text-[11.5px] font-semibold tabular-nums ${
                      log.delta > 0
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-red-50 text-[#B91C1C] border-red-200'
                    }`}
                  >
                    {log.delta > 0 ? `+${log.delta}` : log.delta} pts
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export function BatchDetailDrawer({
  batch,
  auditLogs,
  accounts,
  onPreview,
  onJumpToItem,
  onClose,
  footerAction,
}: {
  batch: RecyclingBatch
  auditLogs: Audit[]
  accounts: Account[]
  onPreview: (media: { title: string; subtitle?: string; content: ReactNode }) => void
  onJumpToItem?: (id: string) => void
  onClose: () => void
  footerAction?: ReactNode
}) {
  const [view, setView] = useState<'DETAIL' | 'AUDIT'>('DETAIL')
  useEffect(() => {
    setView('DETAIL')
  }, [batch.id])

  const snapshotMissing =
    !batch.itemSnapshots ||
    !batch.materialsTotal ||
    !batch.recyclerSnapshot ||
    typeof batch.totalWeightKg !== 'number'
  const linkedItems = batch.itemSnapshots ?? []
  const batchLogs = auditLogs.filter(
    (l) => l.ref === batch.id || l.ref === batch.receipt.id,
  )
  const mt: Materials = batch.materialsTotal ?? {
    metalsKg: 0,
    plasticsKg: 0,
    pcbKg: 0,
    batteriesKg: 0,
    otherKg: 0,
    otherNote: null,
  }
  const totalWeightKg = typeof batch.totalWeightKg === 'number' ? batch.totalWeightKg : 0
  const recyclerId = batch.recyclerSnapshot?.id ?? ''
  const recyclerName = batch.recyclerSnapshot?.name ?? 'Historical snapshot unavailable'
  const snapshotOtherNotes = linkedItems
    .map((it) => it.materials?.otherNote)
    .filter((n): n is string => Boolean(n && n.trim()))
  const otherNotes =
    snapshotOtherNotes.length > 0
      ? Array.from(new Set(snapshotOtherNotes))
      : mt.otherNote
        ? [mt.otherNote]
        : []

  return (
    <OverlaySheet
      dismissOnBackdrop
      title={batch.id}
      idCopyValue={batch.id}
      idCopyLabel="Batch ID"
      subtitle={`${recyclerName} · Submitted ${myt(batch.receipt.createdAt)} MYT${batch.status === 'CONFIRMED' && batch.confirmedAt ? ` · Confirmed ${myt(batch.confirmedAt)} MYT` : ''}`}
      headerBadge={<BatchBadge status={batch.status} />}
      onRequestClose={onClose}
      wide
      footer={
        footerAction ? (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 rounded-lg border border-slate-200/90 bg-white hover:bg-slate-50 text-[13.5px] font-semibold text-[#334155] transition-colors"
            >
              Close
            </button>
            <div className="flex-1">{footerAction}</div>
          </div>
        ) : (
          <button
            type="button"
            onClick={onClose}
            className="w-full h-10 rounded-lg border border-slate-200/90 bg-white hover:bg-slate-50 text-[13.5px] font-semibold text-[#334155] transition-colors"
          >
            Close
          </button>
        )
      }
    >
      <DrawerTabs count={batchLogs.length} view={view} onChange={setView} />
      {view === 'AUDIT' ? (
        <ActivityTimeline logs={batchLogs} accounts={accounts} />
      ) : (
        <>
          {snapshotMissing && (
            <div
              role="alert"
              className="rounded-lg bg-red-50 border border-red-200 px-3.5 py-3 text-[12px] font-medium text-[#B91C1C]"
            >
              Historical snapshot unavailable. Live item and recycler records are intentionally not
              substituted for frozen batch receipts.
            </div>
          )}

          {batch.status === 'PENDING_ADMIN' ? (
            <div className="rounded-lg bg-amber-50 border border-amber-200 px-3.5 py-3 text-[12px] text-amber-900 leading-relaxed">
              <strong>Pending Admin Confirmation.</strong> Submission permanently locks this batch.
              Admin confirmation marks all linked items as Recycled.
            </div>
          ) : (
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3.5 py-3 text-[12px] text-emerald-900 leading-relaxed">
              <strong>Confirmed &amp; Recycled.</strong> Handed over to {recyclerName} and finalized.
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="text-[12px] font-medium text-[#64748B]">Authorized 3rd Party</div>
              <div className="text-[13.5px] font-bold text-[#0F172A] mt-1 leading-snug">
                {recyclerName}
              </div>
              <div className="text-[12px] text-[#64748B] mt-0.5 tabular-nums">
                {recyclerId}
              </div>
            </div>
            <div>
              <div className="text-[12px] font-medium text-[#64748B]">Total Batch Weight</div>
              <div className="text-[20px] font-bold text-[#1D4ED8] mt-0.5 tabular-nums">
                {kg(totalWeightKg)}
              </div>
            </div>
          </div>

          <div className="border-t border-slate-200/80 pt-3 space-y-2">
            <span className="text-[12px] font-bold text-[#0F172A] block">
              Sorted Materials Snapshot
            </span>
            <SortedWeights weights={mt} total={totalWeightKg} totalLabel="Total" />
            {otherNotes.length > 0 && (
              <div className="rounded-md px-3 py-2 bg-amber-50/70 border border-amber-200/70 text-[12px] text-amber-900">
                <strong>Other note:</strong> {otherNotes.join('; ')}
              </div>
            )}
          </div>

          {batch.handoverPhoto && (
            <div className="border-t border-slate-200/80 pt-4 space-y-2">
              <span className="inline-flex items-center gap-1.5 text-[12px] font-bold text-[#0F172A]">
                <ImageIcon className="w-3.5 h-3.5 text-slate-500" />
                Handover Proof Photo (Attachment)
              </span>
              <button
                type="button"
                aria-label="Preview handover proof photo"
                className="block w-full h-[144px] cursor-zoom-in rounded-lg overflow-hidden border border-slate-200 bg-slate-50"
                onClick={() =>
                  onPreview({
                    title: 'Handover Proof Photo',
                    subtitle: `${batch.id} · ${recyclerName}`,
                    content: (
                      <HandoverPhotoPreview
                        photo={batch.handoverPhoto}
                        batchId={batch.id}
                        recyclerName={recyclerName}
                        large
                      />
                    ),
                  })
                }
              >
                <HandoverPhotoPreview
                  photo={batch.handoverPhoto}
                  batchId={batch.id}
                  recyclerName={recyclerName}
                />
              </button>
              <div className="text-[12px] text-[#64748B] tabular-nums">
                {batch.handoverPhoto.startsWith('data:')
                  ? `${formatKB(dataUrlBytes(batch.handoverPhoto))} · Verified < 500 KB`
                  : 'Verified < 500 KB'}
              </div>
            </div>
          )}

          <div className="border-t border-slate-200/80 pt-4 space-y-2">
            <span className="inline-flex items-center gap-1.5 text-[12px] font-bold text-[#0F172A]">
              <FileText className="w-3.5 h-3.5 text-[#1D4ED8]" />
              System-Generated E-Receipt ({batch.receipt.id})
            </span>
            <button
              type="button"
              aria-label="Preview electronic receipt"
              className="block w-full h-[196px] cursor-zoom-in rounded-lg overflow-hidden border border-slate-200 bg-slate-50"
              onClick={() =>
                onPreview({
                  title: 'System-Generated E-Receipt',
                  subtitle: batch.receipt.id,
                  content: (
                    <SystemReceiptGraphic
                      receipt={batch.receipt}
                      batchId={batch.id}
                      recyclerId={recyclerId}
                      recyclerName={recyclerName}
                      materialTotals={mt}
                      totalWeightKg={totalWeightKg}
                      large
                    />
                  ),
                })
              }
            >
              <SystemReceiptGraphic
                receipt={batch.receipt}
                batchId={batch.id}
                recyclerId={recyclerId}
                recyclerName={recyclerName}
                materialTotals={mt}
                totalWeightKg={totalWeightKg}
              />
            </button>
            <div className="text-[12px] text-[#64748B] tabular-nums">
              Auto-generated on submit · Status:{' '}
              <strong className="text-[#0F172A]">
                {batch.receipt.stamp === 'CONFIRMED' ? 'Confirmed' : 'Pending Admin'}
              </strong>
            </div>
          </div>

          <div className="border-t border-slate-200/80 pt-4 space-y-2">
            <span className="text-[12px] font-bold text-[#0F172A] block">
              Batch Items Snapshot ({linkedItems.length})
            </span>
            <div className="divide-y divide-slate-100">
              {linkedItems.map((it) => {
                const sm = it.materials
                return (
                  <div key={it.id} className="py-3 flex items-start justify-between gap-2.5">
                    <ItemPhoto size="xs" imageUrl={it.photo} alt={it.model} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1">
                        {onJumpToItem ? (
                          <button
                            type="button"
                            onClick={() => onJumpToItem(it.id)}
                            className="font-bold text-[#1D4ED8] text-[12px] hover:underline tabular-nums"
                          >
                            {it.id}
                          </button>
                        ) : (
                          <span className="font-bold text-[#0F172A] text-[12px] tabular-nums">
                            {it.id}
                          </span>
                        )}
                        <CopyIdButton value={it.id} label="Item ID" />
                      </div>
                      <div className="text-[12px] text-[#64748B] truncate">{it.model}</div>
                      {sm && (
                        <div className="text-[11.5px] text-slate-500 mt-1 tabular-nums">
                          M {sm.metalsKg.toFixed(2)} · Pl {sm.plasticsKg.toFixed(2)} · PCB{' '}
                          {sm.pcbKg.toFixed(2)} · Bat {sm.batteriesKg.toFixed(2)} · Oth{' '}
                          {sm.otherKg.toFixed(2)} kg
                        </div>
                      )}
                      {sm?.otherNote && (
                        <div className="text-[11.5px] text-slate-500 mt-0.5">
                          Other note: {sm.otherNote}
                        </div>
                      )}
                    </div>
                    <div className="text-right shrink-0 space-y-1">
                      <div className="text-[12px] font-semibold text-[#0F172A] tabular-nums">
                        {kg(it.actualWeightKg ?? 0)}
                      </div>
                      {batch.status === 'PENDING_ADMIN' ? (
                        <Pill tone="slate" icon={Lock}>
                          Locked
                        </Pill>
                      ) : (
                        <Pill tone="emerald">Recycled</Pill>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </>
      )}
    </OverlaySheet>
  )
}

export interface LedgerEntryView {
  id: string
  eventLabel: string
  info: string
  refId: string
  at: string
  delta: number
  beforeBalance: number
  afterBalance: number
  status: string
  actor: string
  isPayout?: boolean
  debitAccount?: string
  creditAccount?: string
}

export function LedgerDetailDrawer({
  entry,
  auditLogs,
  accounts,
  onClose,
  onJumpToItem,
}: {
  entry: LedgerEntryView
  auditLogs: Audit[]
  accounts?: Account[]
  onClose: () => void
  onJumpToItem?: (id: string) => void
}) {
  const [view, setView] = useState<'DETAIL' | 'AUDIT'>('DETAIL')
  const [accountingOpen, setAccountingOpen] = useState(false)
  const isPos = entry.delta > 0

  useEffect(() => {
    setView('DETAIL')
  }, [entry.id])

  const matchedLogs = auditLogs.filter((l) => l.ref === entry.refId)
  const canJumpItem = Boolean(onJumpToItem && entry.refId.startsWith('APC-'))

  return (
    <OverlaySheet
      dismissOnBackdrop
      title={entry.id}
      idCopyValue={entry.id}
      idCopyLabel="Entry ID"
      subtitle={`${myt(entry.at)} MYT`}
      onRequestClose={onClose}
      footer={
        <button
          type="button"
          onClick={onClose}
          className="w-full h-10 rounded-lg border border-slate-200 hover:bg-slate-50 font-semibold text-[13.5px] text-[#334155]"
        >
          Close
        </button>
      }
    >
      <DrawerTabs view={view} count={matchedLogs.length} onChange={setView} />
      {view === 'DETAIL' ? (
        <>
          <div className="py-1">
            <div className="text-[11.5px] font-semibold uppercase tracking-wider text-slate-500 mb-2.5">
              Balance Snapshot
            </div>
            <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#F8FAFC] p-4">
              <div>
                <div className="text-[11.5px] text-slate-500">Before</div>
                <div className="text-[16px] font-bold text-slate-700 tabular-nums">
                  {formatPts(entry.beforeBalance)}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-slate-300 text-xs">→</span>
                <span
                  className={`text-[14px] font-bold tabular-nums ${
                    isPos ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {isPos ? '+' : ''}
                  {formatPts(entry.delta)}
                </span>
                <span className="text-slate-300 text-xs">→</span>
              </div>
              <div className="text-right">
                <div className="text-[11.5px] text-slate-500">After</div>
                <div className="text-[16px] font-extrabold text-[#0F172A] tabular-nums">
                  {formatPts(entry.afterBalance)}
                </div>
              </div>
            </div>
          </div>

          <div className="border-t border-slate-200/80 divide-y divide-slate-100 text-[12.5px]">
            <div className="py-2.5 flex items-center justify-between gap-3">
              <span className="text-[#64748B]">Event</span>
              <span className="font-semibold text-[#0F172A] text-right capitalize">
                {entry.eventLabel}
              </span>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-3">
              <span className="text-[#64748B]">Status</span>
              <Pill tone="emerald">
                {entry.status === 'POSTED'
                  ? 'Posted'
                  : entry.status === 'STAKE'
                    ? 'Stake'
                    : entry.status === 'PAID'
                      ? 'Paid'
                      : entry.status}
              </Pill>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-3">
              <span className="text-[#64748B]">Linked Record</span>
              <div className="flex items-center gap-1">
                {canJumpItem ? (
                  <button
                    type="button"
                    onClick={() => {
                      onClose()
                      onJumpToItem?.(entry.refId)
                    }}
                    className="font-semibold text-[#1D4ED8] hover:underline tabular-nums"
                  >
                    {entry.refId}
                  </button>
                ) : (
                  <span className="font-semibold text-[#0F172A] tabular-nums">{entry.refId}</span>
                )}
                <CopyIdButton value={entry.refId} label="Record ID" />
              </div>
            </div>
            {entry.isPayout && (
              <div className="py-2.5 flex items-center justify-between gap-3">
                <span className="text-[#64748B]">Payout Value</span>
                <span className="font-bold text-emerald-700 tabular-nums">
                  {rm(Math.abs(entry.delta))}
                </span>
              </div>
            )}
            {entry.info && (
              <div className="py-2.5 flex items-start justify-between gap-3">
                <span className="text-[#64748B] shrink-0">Note</span>
                <span className="text-[#334155] text-right">{entry.info}</span>
              </div>
            )}
          </div>

          <div className="border-t border-slate-200/80 divide-y divide-slate-100 text-[12px]">
            <button
              type="button"
              className="flex w-full items-center justify-between py-3 font-semibold text-[#1D4ED8]"
              aria-expanded={accountingOpen}
              onClick={() => setAccountingOpen((v) => !v)}
            >
              Accounting &amp; Tracking Details
              <ChevronDown
                className={`w-4 h-4 transition-transform ${accountingOpen ? 'rotate-180' : ''}`}
              />
            </button>
            {accountingOpen && (
              <>
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <span className="text-[#64748B]">Debit Account</span>
                  <span className="font-semibold text-slate-800 text-right">
                    {entry.debitAccount ?? (isPos ? 'SYSTEM_OPS_POOL' : 'STAFF_OPS_POINTS')}
                  </span>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <span className="text-[#64748B]">Credit Account</span>
                  <span className="font-semibold text-slate-800 text-right">
                    {entry.creditAccount ??
                      (entry.isPayout
                        ? 'PAYOUT_DISBURSED'
                        : isPos
                          ? 'STAFF_OPS_POINTS'
                          : 'SYSTEM_OPS_POOL')}
                  </span>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <span className="text-[#64748B] shrink-0">Tracking Ref</span>
                  <div className="flex items-center gap-1 min-w-0">
                    <span className="font-bold text-[#0F172A] truncate tabular-nums">
                      TRK-{entry.refId}
                    </span>
                    <CopyIdButton value={`TRK-${entry.refId}`} label="Tracking Ref" />
                  </div>
                </div>
              </>
            )}
          </div>
        </>
      ) : (
        <ActivityTimeline logs={matchedLogs} accounts={accounts} />
      )}
    </OverlaySheet>
  )
}
