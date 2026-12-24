import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  Clock,
  HardDrive,
  Lock,
  Plus,
  Recycle,
  Scissors,
  Trash2,
} from 'lucide-react'
import { useWorkspace } from '@/state/AppContext'
import { api } from '@/services'
import { kg, myt } from '@/lib/format'
import type { DataWipeStatus, Item, Materials, Track } from '@/types'
import { Pill } from '@/shared/components/Pill'
import { CopyIdButton } from '@/shared/components/CopyIdButton'
import { OverlaySheet } from '@/shared/components/OverlaySheet'
import { ConfirmDialog } from '@/shared/components/ConfirmDialog'
import {
  guardNumberKey,
  ItemPhoto,
  ItemThumbnail,
  LightboxModal,
} from '@/shared/components/uiHelpers'
import {
  ActivityTimeline,
  DATA_WIPE_LABELS,
  DATA_WIPE_OPTIONS,
  DISPOSITION_LABELS,
  formatMYTShort,
  getLiveSlaMeta,
  MATERIAL_FIELDS,
  round2,
  SlaText,
  StageBadge,
  sumMaterialGrams,
  sumMaterialWeights,
  toGrams,
} from '@/shared/components/BatchArtifacts'

const trackName = (track?: Track) => (track === 'SOFTWARE' ? 'Software' : 'Hardware')

interface SalvageDraftRow {
  id: string
  partName: string
  qty: string
  lineTotalWeightKg: string
}

const EMPTY_MATS = {
  metalsKg: '',
  plasticsKg: '',
  pcbKg: '',
  batteriesKg: '',
  otherKg: '',
  otherNote: '',
}

export function ItemDetailPage({
  item,
  back,
  onOpenBatch,
}: {
  item: Item
  back: () => void
  onOpenBatch?: (batchId: string) => void
}) {
  const { data, run, pending } = useWorkspace()
  const detailRef = useRef<HTMLDivElement>(null)
  const formRef = useRef<HTMLElement>(null)
  const choiceRef = useRef<HTMLElement>(null)

  useLayoutEffect(() => {
    window.scrollTo({ top: 0 })
  }, [item.id])

  const [weightInput, setWeightInput] = useState(
    item.actualWeightKg === null ? '' : String(item.actualWeightKg),
  )
  const [badWeightInput, setBadWeightInput] = useState(false)
  const [wipeDraft, setWipeDraft] = useState<DataWipeStatus>(item.dataWipeStatus)
  const [selectedAction, setSelectedAction] = useState<string | null>(
    item.isHazardous && item.status === 'INSPECTING' ? 'DIRECT_RECYCLE' : null,
  )
  const [expandedStep, setExpandedStep] = useState<1 | 2>(1)
  const [pickedTrack, setPickedTrack] = useState<Track | null>(null)
  const [berChecked, setBerChecked] = useState(false)
  const [salvageRows, setSalvageRows] = useState<SalvageDraftRow[]>([])
  const [matDraft, setMatDraft] = useState(EMPTY_MATS)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [photoOpen, setPhotoOpen] = useState(false)
  const [discardOpen, setDiscardOpen] = useState(false)

  const activeRepairTrack = item.tracks.slice(-1)[0]
  const softwareDone =
    item.tracks.includes('SOFTWARE') && activeRepairTrack !== 'SOFTWARE'
  const hardwareDone =
    item.tracks.includes('HARDWARE') && activeRepairTrack !== 'HARDWARE'

  const isLocked = Boolean(item.batchId)
  const canEditWeight =
    (item.status === 'INSPECTING' || item.status === 'UNDER_REPAIR') && !isLocked
  const showInlineSoftwareWipe =
    item.status === 'UNDER_REPAIR' &&
    !item.isHazardous &&
    activeRepairTrack === 'SOFTWARE' &&
    !isLocked

  const resetForm = () => {
    setExpandedStep(1)
    setPickedTrack(null)
    setBerChecked(false)
    setSalvageRows([])
    setMatDraft(EMPTY_MATS)
    if (!showInlineSoftwareWipe) setWipeDraft(item.dataWipeStatus)
  }

  useEffect(() => {
    setWeightInput(item.actualWeightKg === null ? '' : String(item.actualWeightKg))
    setBadWeightInput(false)
  }, [item.id, item.actualWeightKg, item.status])

  useEffect(() => {
    setWipeDraft(item.dataWipeStatus)
    setSelectedAction(
      item.isHazardous && item.status === 'INSPECTING' ? 'DIRECT_RECYCLE' : null,
    )
    setExpandedStep(1)
    setPickedTrack(null)
    setBerChecked(false)
    setSalvageRows([])
    setMatDraft(EMPTY_MATS)
  }, [item.id, item.dataWipeStatus, item.status, activeRepairTrack, item.isHazardous])

  useEffect(() => {
    if (expandedStep === 2) {
      formRef.current?.focus({ preventScroll: true })
      formRef.current?.scrollIntoView({
        block: 'start',
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 'auto'
          : 'smooth',
      })
    }
  }, [expandedStep])

  const nowMs = Date.now()
  const sla = getLiveSlaMeta(item, nowMs)
  const effectiveWeight = weightInput.trim() === '' ? NaN : round2(Number(weightInput))
  const weightValid = !badWeightInput && Number.isFinite(effectiveWeight) && effectiveWeight > 0
  const weightInvalid = badWeightInput || (weightInput.trim() !== '' && !weightValid)
  const weightDirty =
    canEditWeight &&
    (weightInvalid ||
      (weightValid
        ? item.actualWeightKg === null || toGrams(effectiveWeight) !== toGrams(item.actualWeightKg)
        : item.actualWeightKg !== null))
  const isDirty =
    canEditWeight &&
    (weightDirty ||
      wipeDraft !== item.dataWipeStatus ||
      Boolean(pickedTrack) ||
      berChecked ||
      salvageRows.length > 0 ||
      Object.values(matDraft).some(Boolean))

  const handleBack = () => {
    if (isDirty) setDiscardOpen(true)
    else back()
  }

  const addSalvageRow = () => {
    setSalvageRows((prev) => [
      ...prev,
      {
        id: `sr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        partName: '',
        qty: '1',
        lineTotalWeightKg: '',
      },
    ])
  }

  const updateSalvageRow = (
    rowId: string,
    field: keyof Omit<SalvageDraftRow, 'id'>,
    value: string,
  ) => {
    setSalvageRows((prev) => prev.map((r) => (r.id === rowId ? { ...r, [field]: value } : r)))
  }

  const removeSalvageRow = (rowId: string) => {
    setSalvageRows((prev) => prev.filter((r) => r.id !== rowId))
  }

  const itemLogs = data.auditLogs.filter((l) => l.ref === item.id)
  const otherTrack: Track = activeRepairTrack === 'SOFTWARE' ? 'HARDWARE' : 'SOFTWARE'
  const otherTrackDone = otherTrack === 'SOFTWARE' ? softwareDone : hardwareDone
  const projectedOnTime = Boolean(item.slaDueAt && nowMs <= Date.parse(item.slaDueAt))

  const [repairPts, reusePts, recyclePts] = data.settings.tech
  const [ecoReuse, ecoRepair, ecoRecycle] = data.settings.eco
  const techPtsFor = (action: string) =>
    action === 'REPAIRED_TO_REUSE' || action === 'BER_RECYCLE'
      ? repairPts
      : action === 'DIRECT_REUSE'
        ? reusePts
        : recyclePts
  const ecoPtsFor = (action: string) =>
    action === 'REPAIRED_TO_REUSE'
      ? ecoRepair
      : action === 'DIRECT_REUSE'
        ? ecoReuse
        : ecoRecycle

  // Exact integer-gram validation (toGrams = Math.round(kg * 100))
  const currentGrams = weightValid ? toGrams(effectiveWeight) : 0
  const salvageParsed = salvageRows.map((r) => {
    const q = Number(r.qty)
    const w = parseFloat(r.lineTotalWeightKg)
    const nameOk = r.partName.trim().length > 0
    const qtyOk = Number.isInteger(q) && q >= 1
    const wtOk = Number.isFinite(w) && toGrams(w) > 0
    return {
      ...r,
      cleanName: r.partName.trim(),
      cleanQty: q,
      cleanWeight: wtOk ? round2(w) : 0,
      grams: wtOk ? toGrams(w) : 0,
      valid: nameOk && qtyOk && wtOk,
    }
  })
  const allSalvageRowsValid = item.isHazardous || salvageParsed.every((r) => r.valid)
  const totalSalvageGrams = item.isHazardous
    ? 0
    : salvageParsed.reduce((acc, r) => acc + r.grams, 0)
  const remainingGrams = currentGrams - totalSalvageGrams
  const salvageUnderLimit =
    item.isHazardous || (totalSalvageGrams >= 0 && remainingGrams > 0)

  const parsedMats: Materials = {
    metalsKg: matDraft.metalsKg === '' ? 0 : round2(parseFloat(matDraft.metalsKg)),
    plasticsKg: matDraft.plasticsKg === '' ? 0 : round2(parseFloat(matDraft.plasticsKg)),
    pcbKg: matDraft.pcbKg === '' ? 0 : round2(parseFloat(matDraft.pcbKg)),
    batteriesKg: matDraft.batteriesKg === '' ? 0 : round2(parseFloat(matDraft.batteriesKg)),
    otherKg: matDraft.otherKg === '' ? 0 : round2(parseFloat(matDraft.otherKg)),
    otherNote: matDraft.otherNote.trim() || null,
  }
  const allMatsNonNeg = MATERIAL_FIELDS.every(
    (mf) => Number.isFinite(parsedMats[mf.key]) && (matDraft[mf.key] === '' || Number(matDraft[mf.key]) >= 0),
  )
  const matSumGrams = allMatsNonNeg ? sumMaterialGrams(parsedMats) : 0
  const matDiffGrams = matSumGrams - remainingGrams
  const matExactMatch =
    allMatsNonNeg && matSumGrams > 0 && remainingGrams > 0 && matSumGrams === remainingGrams
  const otherNoteMissing = parsedMats.otherKg > 0 && !parsedMats.otherNote
  const otherNoteTooLong = (parsedMats.otherNote?.length ?? 0) > 120

  const inspecting = item.status === 'INSPECTING'
  const otherName = trackName(otherTrack)
  const rewardText = (key: string) => (projectedOnTime ? `+${techPtsFor(key)} pts` : '0 pts')

  const actions: [string, string, string, boolean?][] = inspecting
    ? [
        ['START_REPAIR', 'Start Repair', 'Assign to Software or Hardware track', item.isHazardous],
        ['DIRECT_REUSE', 'Direct Reuse', `Ready for campus reuse · ${rewardText('DIRECT_REUSE')}`, item.isHazardous],
        ['DIRECT_RECYCLE', 'Direct Recycle', `Sort into recyclable materials · ${rewardText('DIRECT_RECYCLE')}`],
      ]
    : [
        ['REPAIRED_TO_REUSE', 'Mark as Repaired', `Ready for campus reuse · ${rewardText('REPAIRED_TO_REUSE')}`],
        ['BER_RECYCLE', 'Beyond Repair (BER)', `Transfer to recycle & sort materials · ${rewardText('BER_RECYCLE')}`],
        ...(!otherTrackDone
          ? [[
              'SWITCH_TRACK',
              `Switch to ${otherName} Track`,
              `Complete current track and switch to ${otherName}`,
            ] as [string, string, string]]
          : []),
      ]

  const chosen = actions.find(([id, , , disabled]) => selectedAction === id && !disabled)
  const starting = selectedAction === 'START_REPAIR'
  const switching = selectedAction === 'SWITCH_TRACK'
  const closing = Boolean(chosen && !starting && !switching)
  const isBer = selectedAction === 'BER_RECYCLE'
  const isRecycle = selectedAction === 'DIRECT_RECYCLE' || isBer
  const wipeValid = wipeDraft !== 'PENDING'
  const wipeMissing = closing && !item.isHazardous && !wipeValid
  const nextDisabled = !weightValid || !chosen || (showInlineSoftwareWipe && !item.isHazardous && !wipeValid)
  const confirmDisabled =
    pending ||
    nextDisabled ||
    wipeMissing ||
    (starting && !pickedTrack) ||
    (isBer && !berChecked) ||
    (isRecycle &&
      (!allSalvageRowsValid ||
        !salvageUnderLimit ||
        !matExactMatch ||
        otherNoteMissing ||
        otherNoteTooLong))

  const saveWeightOnly = async () => {
    if (!weightValid) return
    await run(() => api.tech.weigh({ id: item.id, kg: effectiveWeight }), 'Bench weight saved')
  }

  const submitAction = async () => {
    if (confirmDisabled || expandedStep !== 2 || !selectedAction) return
    await run(async () => {
      if (item.actualWeightKg === null || toGrams(item.actualWeightKg) !== toGrams(effectiveWeight)) {
        await api.tech.weigh({ id: item.id, kg: effectiveWeight })
      }
      if (starting && pickedTrack) {
        await api.tech.repair({ id: item.id, track: pickedTrack })
      } else if (switching) {
        if (showInlineSoftwareWipe && wipeDraft !== 'PENDING' && wipeDraft !== item.dataWipeStatus) {
          await api.tech.wipe({ id: item.id, wipe: wipeDraft })
        }
        await api.tech.repair({ id: item.id, track: otherTrack })
      } else {
        if (showInlineSoftwareWipe && wipeDraft !== 'PENDING' && wipeDraft !== item.dataWipeStatus) {
          await api.tech.wipe({ id: item.id, wipe: wipeDraft })
        }
        await api.tech.close({
          id: item.id,
          recycle: isRecycle,
          wipe: item.isHazardous ? 'NO_STORAGE' : wipeDraft,
          parts:
            isRecycle && !item.isHazardous
              ? salvageParsed.map((r) => ({
                  name: r.cleanQty > 1 ? `${r.cleanName} ×${r.cleanQty}` : r.cleanName,
                  kg: r.cleanWeight,
                }))
              : [],
          materials: isRecycle ? parsedMats : undefined,
        })
      }
    }, starting ? 'Moved to repair' : switching ? `Switched to ${otherName} Track` : isRecycle ? 'Moved to Awaiting Batch' : 'Item marked as Reused')
  }

  const renderWipeSelector = () => (
    <div className="space-y-1.5 rounded-lg bg-slate-50 border border-slate-200 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-bold text-[#0F172A]">
          Data Wipe Compliance <span className="text-red-500">*</span>
        </span>
        {wipeDraft === 'PENDING' ? (
          <Pill tone="amber" icon={HardDrive}>
            Required
          </Pill>
        ) : (
          <Pill tone="emerald" icon={CheckCircle2}>
            {DATA_WIPE_LABELS[wipeDraft]}
          </Pill>
        )}
      </div>
      <div
        className="grid grid-cols-3 gap-1.5"
        role="radiogroup"
        aria-label="Confirm Data Wipe Status"
      >
        {DATA_WIPE_OPTIONS.map((opt) => {
          const active = wipeDraft === opt.key
          return (
            <button
              key={opt.key}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setWipeDraft(opt.key)}
              className={`py-2 px-1.5 rounded-lg border text-[12px] font-semibold leading-tight text-center transition-all ${
                active
                  ? 'bg-blue-50/80 border-blue-200 text-[#1D4ED8]'
                  : 'bg-white border-[#CBD5E1] text-[#334155] hover:border-blue-400'
              }`}
            >
              {opt.label}
            </button>
          )
        })}
      </div>
    </div>
  )

  const primaryBtn =
    'px-5 min-h-10 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13.5px] font-bold disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed transition-colors'
  const cardCls = 'bg-white border border-slate-200/90 rounded-lg shadow-sm space-y-4 p-4 sm:p-5'
  const salvageGrid =
    'grid grid-cols-[minmax(0,5fr)_minmax(0,2fr)_minmax(0,4fr)_36px] gap-2 items-center'

  const renderChoices = (
    label: string,
    options: [string, string, string?, boolean?][],
    value: string | null,
    select: (id: string) => void,
  ) => (
    <div
      role="radiogroup"
      aria-label={label}
      className={`grid gap-3 ${
        options.length === 1
          ? ''
          : options.length === 3
            ? 'sm:grid-cols-3'
            : 'sm:grid-cols-2'
      }`}
    >
      {options.map(([id, title, hint, disabled]) => (
        <button
          type="button"
          key={id}
          role="radio"
          aria-checked={value === id}
          disabled={disabled}
          onClick={() => select(id)}
          className={`relative text-left rounded-lg border p-3.5 flex flex-col gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed transition-colors ${
            value === id
              ? 'border-blue-200 bg-blue-50/70 text-[#1D4ED8] ring-1 ring-blue-700'
              : 'border-slate-200 bg-white enabled:hover:border-blue-400'
          }`}
        >
          <span className="text-[13.5px] font-bold pr-5">{title}</span>
          {hint && <span className="text-[12px] text-slate-600 leading-relaxed">{hint}</span>}
          {value === id && <CheckCircle2 className="w-4 h-4 absolute top-3.5 right-3 text-blue-700" />}
        </button>
      ))}
    </div>
  )

  const savedDelta =
    item.initialWeightKg != null && item.actualWeightKg != null
      ? toGrams(item.actualWeightKg) - toGrams(item.initialWeightKg)
      : 0
  const closed = ['REUSED', 'AWAITING_BATCH', 'RECYCLED'].includes(item.status)
  const batch = item.batchId ? data.batches.find((b) => b.id === item.batchId) : undefined
  const handover = item.handoverId
    ? data.handovers.find((h) => h.id === item.handoverId)
    : undefined
  const overdue = canEditWeight && item.slaDueAt && nowMs > Date.parse(item.slaDueAt)
  const wipeValue = item.isHazardous
    ? 'Not required'
    : DATA_WIPE_LABELS[item.dataWipeStatus] || 'Pending'
  const wipeText = (
    <span className={wipeValue === 'Pending' ? 'text-amber-700' : ''}>{wipeValue}</span>
  )
  const custodyName =
    data.accounts.find((a) => a.id === item.ownerTechId)?.name || data.me.name

  const summaryRows: [string, React.ReactNode][] = [
    ['Category', item.category],
    [
      'SLA Due (MYT)',
      <span
        className={
          sla.tone === 'red'
            ? 'text-red-700'
            : sla.tone === 'amber'
              ? 'text-amber-700'
              : ''
        }
      >
        {item.slaDueAt ? formatMYTShort(item.slaDueAt) : '—'}
      </span>,
    ],
    ['Data Wipe', wipeText],
    ['Received (MYT)', handover?.confirmedAt ? formatMYTShort(handover.confirmedAt) : '—'],
    [
      'Handover ID',
      item.handoverId ? (
        <span className="inline-flex items-center gap-1 tabular-nums">
          {item.handoverId}
          <CopyIdButton value={item.handoverId} label="Handover ID" />
        </span>
      ) : (
        '—'
      ),
    ],
    ['Donor Student', item.visitor],
  ]

  return (
    <div ref={detailRef} className="max-w-[1120px] mx-auto space-y-4">
      <div className="flex items-center justify-between gap-2 text-[12.5px] font-semibold">
        <button
          type="button"
          onClick={handleBack}
          className="inline-flex items-center gap-1.5 h-8 text-slate-600 hover:text-[#1D4ED8] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Workbench
        </button>
        <button
          type="button"
          onClick={() => setHistoryOpen(true)}
          className="inline-flex items-center gap-1.5 h-8 px-3 border border-slate-200 bg-white hover:bg-slate-50 rounded-lg transition-colors tabular-nums"
        >
          <Clock className="w-4 h-4" />
          History ({itemLogs.length})
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Sticky Summary Card */}
        <section className="ap-summary lg:col-span-4 lg:sticky lg:top-[76px] bg-white border border-slate-200/90 rounded-lg p-4 shadow-sm space-y-4 min-w-0">
          {item.photo ? (
            <ItemPhoto
              imageUrl={item.photo}
              alt={item.model}
              size="lg"
              wide
              onClick={() => setPhotoOpen(true)}
            />
          ) : (
            <div className="p-2.5 flex items-center gap-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-500 text-[12px]">
              <ItemThumbnail item={item} />
              No item photo uploaded
            </div>
          )}

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 text-[13.5px] font-bold text-slate-700 tabular-nums">
                {item.id}
                <CopyIdButton value={item.id} label="Item ID" />
              </div>
              <div className="ml-auto flex">
                <SlaText sla={sla} />
              </div>
            </div>

            <h1 className="mt-2 text-[20px] font-extrabold text-[#0F172A] tracking-tight break-words">
              {item.model}
            </h1>

            <div className="mt-2 flex items-center flex-wrap gap-2">
              <StageBadge status={item.status} />
              {item.status === 'UNDER_REPAIR' && activeRepairTrack && (
                <>
                  <Pill tone="blue">{trackName(activeRepairTrack)} Track</Pill>
                  <span className="text-[12px] text-slate-600">
                    SW {softwareDone ? 'done' : activeRepairTrack === 'SOFTWARE' ? 'active' : 'open'} · HW{' '}
                    {hardwareDone ? 'done' : activeRepairTrack === 'HARDWARE' ? 'active' : 'open'}
                  </span>
                </>
              )}
              {item.isHazardous && (
                <Pill tone="red" icon={AlertTriangle}>
                  Hazardous
                </Pill>
              )}
            </div>

            <button
              type="button"
              aria-expanded={detailsOpen}
              onClick={() => setDetailsOpen((v) => !v)}
              className="lg:hidden flex gap-1 items-center text-[12px] font-semibold text-[#1D4ED8] mt-2 h-7"
            >
              {detailsOpen ? 'Hide details' : 'Show details'}
              <ChevronDown className={`w-4 h-4 ${detailsOpen ? 'rotate-180' : ''}`} />
            </button>

            <div className={`${detailsOpen ? 'block' : 'hidden'} lg:block`}>
              <dl className="border-t border-slate-100 pt-3.5 mt-3.5 grid grid-cols-2 gap-x-4 gap-y-3">
                {summaryRows.map(([label, value]) => (
                  <div key={label} className="min-w-0">
                    <dt className="text-[12px] font-medium text-slate-500">{label}</dt>
                    <dd className="mt-1 text-[13px] font-semibold text-slate-900 break-words tabular-nums">
                      {value || '—'}
                    </dd>
                  </div>
                ))}
              </dl>
              <div className="mt-3 border-t border-slate-100 pt-3 text-[12px] text-slate-500">
                Custody: <strong className="text-slate-800">{custodyName}</strong>
              </div>
            </div>
          </div>
        </section>

        {/* Right 3-Step Workflow */}
        <div className="lg:col-span-8 space-y-4 min-w-0">
          {overdue && (
            <div
              role="alert"
              className="rounded-lg border border-red-300 bg-red-50 text-red-800 px-4 py-3 text-[13.5px]"
            >
              <strong className="flex gap-2 items-center mb-1">
                <Clock className="w-4 h-4" /> SLA Overdue
              </strong>
              Completing this item now awards <strong>0 Tech Ops Points</strong>. Student
              Eco-Points remain unaffected.
            </div>
          )}

          {batch && (
            <div
              className={`rounded-lg border px-4 py-3.5 flex flex-wrap items-center justify-between gap-2 text-[13.5px] ${
                batch.status === 'CONFIRMED'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-slate-100 border-slate-300 text-[#0F172A]'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold">
                <Lock className="w-4 h-4 shrink-0" />
                <span>
                  {batch.status === 'CONFIRMED'
                    ? `Recycled in confirmed batch ${batch.id} (${data.settings.recyclers[batch.recyclerId] || batch.recyclerId})`
                    : `Read-only · Locked in batch ${batch.id} awaiting Admin confirmation`}
                </span>
              </div>
              {onOpenBatch && (
                <button
                  type="button"
                  onClick={() => onOpenBatch(batch.id)}
                  className="font-semibold text-[#1D4ED8] hover:underline shrink-0"
                >
                  Open Batch
                </button>
              )}
            </div>
          )}

          {closed && (
            <section className="bg-white rounded-lg border border-slate-200/90 p-5 space-y-3 text-[12.5px] shadow-sm">
              <h2 className="text-[14.5px] font-bold text-[#0F172A]">Disposition Summary</h2>
              <dl className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                {[
                  ['Disposition Path', item.outcome ? DISPOSITION_LABELS[item.outcome] : '—'],
                  ['SLA Outcome', <SlaText sla={sla} />],
                  ['Net Weight', item.actualWeightKg !== null ? kg(item.actualWeightKg) : '—'],
                  ['Data Wipe', wipeText],
                  ['Tech Ops Points', `+${item.outcome ? techPtsFor(item.outcome) : 0}`],
                  ['Student Eco-Points', `+${item.outcome ? ecoPtsFor(item.outcome) : 0}`],
                ].map(([label, value]) => (
                  <div key={label as string}>
                    <dt className="text-slate-500">{label}</dt>
                    <dd className="font-bold text-[#0F172A] mt-1 tabular-nums">{value}</dd>
                  </div>
                ))}
              </dl>
              {item.parts.length > 0 && (
                <div className="border-t border-slate-100 pt-3">
                  <h3 className="font-bold text-[#0F172A] text-[13px]">Salvaged Parts</h3>
                  <ul className="mt-1 space-y-1 pl-5 list-disc text-slate-700">
                    {item.parts.map((part, idx) => (
                      <li key={idx} className="tabular-nums">
                        {part.name} · {kg(part.kg)}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}

          {item.materials && (
            <div className="bg-white rounded-lg border border-slate-200/90 p-5 space-y-3 shadow-[0_1px_3px_rgba(15,30,54,0.04)]">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[13.5px] font-bold text-[#0F172A]">
                  <Recycle className="w-4 h-4 text-amber-600" />
                  Recyclable Material Weights (Locked)
                </span>
                <span className="text-[13.5px] font-bold text-[#1D4ED8] tabular-nums">
                  Total {kg(sumMaterialWeights(item.materials))}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                {MATERIAL_FIELDS.map((mf) => (
                  <div
                    key={mf.key}
                    className="rounded-lg bg-[#F8FAFC] border border-slate-200/90 px-2 py-2.5 text-center tabular-nums"
                  >
                    <div className="text-[12px] font-medium text-[#64748B]">{mf.shortLabel}</div>
                    <div className="text-[14px] font-bold text-[#0F172A] mt-0.5">
                      {kg(item.materials![mf.key] || 0)}
                    </div>
                  </div>
                ))}
              </div>
              {item.materials.otherNote && (
                <p className="text-[12px] text-[#475569]">
                  <strong>Other note:</strong> {item.materials.otherNote}
                </p>
              )}
            </div>
          )}

          {canEditWeight && (
            <>
              {item.isHazardous && (
                <div className="rounded-lg bg-red-50 text-red-800 border border-red-200 p-3 text-[12px] font-semibold">
                  Hazardous · {data.settings.hazardHours}h SLA · Direct recycle only. No data wipe or salvage.
                </div>
              )}

              {expandedStep === 2 ? (
                <div className="bg-white rounded-lg shadow-sm border border-slate-200/90 flex items-center justify-between gap-2 px-4 py-3 text-[13.5px]">
                  <span>
                    Recorded Weight: <strong className="tabular-nums">{kg(effectiveWeight)}</strong>
                  </span>
                  <button
                    type="button"
                    className="font-semibold text-[#1D4ED8] hover:underline"
                    onClick={() => {
                      setExpandedStep(1)
                      requestAnimationFrame(() =>
                        document.getElementById('item-weight-input')?.focus(),
                      )
                    }}
                  >
                    Edit
                  </button>
                </div>
              ) : (
                <section className={cardCls}>
                  <h2 className="text-[15px] font-bold text-[#0F172A]">
                    <label htmlFor="item-weight-input">1. Bench Weight (kg)</label>
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start">
                    <div className="sm:col-span-5 min-w-0 space-y-1.5">
                      <div className="relative w-full">
                        <input
                          id="item-weight-input"
                          type="number"
                          step="0.01"
                          min="0.01"
                          inputMode="decimal"
                          onWheel={(e) => e.currentTarget.blur()}
                          onKeyDown={guardNumberKey}
                          placeholder="Pending weighing"
                          value={weightInput}
                          aria-invalid={weightInvalid}
                          onChange={(e) => {
                            setBadWeightInput(e.target.validity.badInput)
                            setWeightInput(e.target.value)
                          }}
                          className={`w-full h-10 border rounded-lg pl-3 pr-9 tabular-nums font-semibold text-[14px] focus:outline-none focus:ring-2 ${
                            weightInvalid
                              ? 'border-red-600 focus:ring-red-200'
                              : 'border-slate-300 focus:ring-blue-200 focus:border-[#1D4ED8]'
                          }`}
                        />
                        <span className="absolute right-3 top-2.5 text-slate-500 text-[12px] pointer-events-none">
                          kg
                        </span>
                      </div>
                      {weightDirty && weightValid && (
                        <button
                          type="button"
                          disabled={pending}
                          className="text-[#1D4ED8] text-[12px] font-semibold hover:underline"
                          onClick={saveWeightOnly}
                        >
                          Save weight only
                        </button>
                      )}
                      {weightInvalid && (
                        <p role="alert" className="text-red-700 text-[12px]">
                          Weight must be greater than 0.00 kg
                        </p>
                      )}
                      <p className="text-[12px] text-slate-500">
                        Also saved automatically on Step 3 confirm.
                      </p>
                    </div>

                    <dl className="sm:col-span-7 grid grid-cols-2 gap-2.5 text-[12px] text-slate-500">
                      <div className="rounded-lg border border-slate-200 p-2.5">
                        <dt>Initial Recorded</dt>
                        <dd className="mt-1 font-bold text-slate-900 tabular-nums">
                          {item.initialWeightKg == null ? 'Not recorded' : kg(item.initialWeightKg)}
                        </dd>
                      </div>
                      <div className="rounded-lg border border-slate-200 p-2.5">
                        <dt>Current Saved</dt>
                        <dd className="mt-1 flex flex-wrap items-center gap-1 text-slate-900 tabular-nums font-bold">
                          {item.actualWeightKg !== null ? kg(item.actualWeightKg) : 'Unweighed'}
                          {savedDelta !== 0 && (
                            <span className="bg-slate-100 text-slate-600 rounded px-1 font-medium">
                              {savedDelta > 0 ? '+' : ''}
                              {kg(savedDelta / 100)}
                            </span>
                          )}
                        </dd>
                      </div>
                    </dl>
                  </div>
                  {showInlineSoftwareWipe && renderWipeSelector()}
                </section>
              )}

              <section className={cardCls} ref={choiceRef}>
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-[15px] font-bold text-[#0F172A]">
                    2. {expandedStep === 1 ? 'Choose an action' : chosen?.[1]}
                  </h2>
                  {expandedStep === 2 && (
                    <button
                      type="button"
                      className="text-[#1D4ED8] font-semibold text-[13.5px] hover:underline"
                      onClick={resetForm}
                    >
                      Change
                    </button>
                  )}
                </div>

                {expandedStep === 1 && (
                  <>
                    {renderChoices(
                      'Choose an action',
                      item.isHazardous && inspecting
                        ? actions.filter(([key]) => key === 'DIRECT_RECYCLE')
                        : actions,
                      selectedAction,
                      (id) => {
                        if (id !== selectedAction) resetForm()
                        setSelectedAction(id)
                      },
                    )}
                    {item.isHazardous && inspecting && (
                      <p className="text-[12px] text-slate-600">
                        Hazardous items skip repair and reuse.
                      </p>
                    )}
                    <div className="flex flex-wrap items-center justify-end gap-3">
                      {!weightValid && (
                        <span className="text-amber-800 text-[12px] mr-auto" role="status">
                          Enter item weight in Step 1 to continue
                        </span>
                      )}
                      {showInlineSoftwareWipe && !wipeValid && (
                        <span className="text-amber-800 text-[12px]">
                          Complete Data Wipe Compliance first.
                        </span>
                      )}
                      <button
                        type="button"
                        className={primaryBtn}
                        disabled={nextDisabled}
                        onClick={() => {
                          if (item.isHazardous) {
                            setMatDraft({
                              ...EMPTY_MATS,
                              batteriesKg: effectiveWeight.toFixed(2),
                            })
                          }
                          setExpandedStep(2)
                        }}
                      >
                        Next →
                      </button>
                    </div>
                  </>
                )}
              </section>

              {expandedStep === 2 && chosen && (
                <section
                  className={cardCls + ' ap-fade-in scroll-mt-4 focus:outline-none'}
                  ref={formRef}
                  tabIndex={-1}
                >
                  <h2 className="text-[15px] font-bold text-[#0F172A]">
                    3.{' '}
                    {starting
                      ? 'Choose a repair track'
                      : switching
                        ? 'Confirm track change'
                        : isRecycle
                          ? 'Sort materials for recycling'
                          : 'Confirm reuse'}
                  </h2>

                  {starting &&
                    renderChoices(
                      'Repair track',
                      [
                        ['SOFTWARE', 'Software Track'],
                        ['HARDWARE', 'Hardware Track'],
                      ],
                      pickedTrack,
                      (id) => setPickedTrack(id as Track),
                    )}

                  {switching && (
                    <p className="text-[13.5px] text-slate-700">
                      {trackName(activeRepairTrack)} → Done · {otherName} → Active. You cannot
                      switch back.
                    </p>
                  )}

                  {closing && !item.isHazardous && !showInlineSoftwareWipe && renderWipeSelector()}

                  {isRecycle && (
                    <div className="space-y-3">
                      {!item.isHazardous && (
                        <div className="rounded-lg border border-slate-200/90 bg-[#F8FAFC] p-3 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-[12px] font-bold text-[#0F172A]">
                              <Scissors className="w-3.5 h-3.5 text-slate-500" />
                              Salvage Parts (Optional)
                            </span>
                            <button
                              type="button"
                              onClick={addSalvageRow}
                              className="h-7 px-2.5 rounded-lg border border-[#CBD5E1] bg-white hover:border-[#1D4ED8] hover:text-[#1D4ED8] text-[12px] font-semibold inline-flex items-center gap-1 transition-colors"
                            >
                              <Plus className="w-3 h-3" />
                              Add Part
                            </button>
                          </div>

                          {salvageRows.length === 0 ? (
                            <p className="text-[12px] text-[#64748B]">
                              No parts deducted. Click <strong>+ Add Part</strong> to log harvested
                              components before locking weights.
                            </p>
                          ) : (
                            <div className="space-y-2">
                              <div className={`hidden sm:grid ${salvageGrid.slice(5)} text-[12px] font-semibold text-slate-600`}>
                                <span>Part Name</span>
                                <span className="text-center">Qty</span>
                                <span>Line Total Weight (kg)</span>
                                <span />
                              </div>
                              {salvageRows.map((row) => (
                                <div
                                  key={row.id}
                                  className="border sm:border-0 rounded-lg p-2 sm:p-0 space-y-2 sm:space-y-0 bg-white sm:bg-transparent sm:grid sm:grid-cols-[minmax(0,5fr)_minmax(0,2fr)_minmax(0,4fr)_36px] sm:gap-2 sm:items-center"
                                >
                                  <div className="flex items-center gap-2 sm:contents">
                                    <input
                                      aria-label="Part name"
                                      type="text"
                                      placeholder="Part name (e.g. RAM)"
                                      value={row.partName}
                                      onChange={(e) =>
                                        updateSalvageRow(row.id, 'partName', e.target.value)
                                      }
                                      className="min-w-0 w-full flex-1 h-9 px-2 rounded-md border border-slate-300 bg-white text-[13.5px]"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => removeSalvageRow(row.id)}
                                      aria-label="Remove part row"
                                      className="sm:hidden w-9 h-9 shrink-0 grid place-items-center text-slate-500 hover:text-red-700 rounded-md hover:bg-red-50"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                  <div className="grid grid-cols-2 gap-2 sm:contents">
                                    <input
                                      inputMode="decimal"
                                      onWheel={(e) => e.currentTarget.blur()}
                                      onKeyDown={guardNumberKey}
                                      type="number"
                                      min="1"
                                      step="1"
                                      placeholder="Qty"
                                      aria-label="Salvage part quantity"
                                      value={row.qty}
                                      onChange={(e) => updateSalvageRow(row.id, 'qty', e.target.value)}
                                      className="min-w-0 w-full h-9 px-2 rounded-md border border-slate-300 bg-white text-[13.5px] text-center tabular-nums"
                                    />
                                    <div className="relative min-w-0">
                                      <input
                                        inputMode="decimal"
                                        onWheel={(e) => e.currentTarget.blur()}
                                        onKeyDown={guardNumberKey}
                                        type="number"
                                        min="0.01"
                                        step="0.01"
                                        placeholder="Weight"
                                        aria-label="Line total weight in kg"
                                        value={row.lineTotalWeightKg}
                                        onChange={(e) =>
                                          updateSalvageRow(row.id, 'lineTotalWeightKg', e.target.value)
                                        }
                                        className="min-w-0 w-full h-9 pl-2 pr-8 rounded-md border border-slate-300 bg-white text-[13.5px] text-right tabular-nums"
                                      />
                                      <span className="absolute right-2 top-2 text-slate-500 text-[12px] pointer-events-none">
                                        kg
                                      </span>
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => removeSalvageRow(row.id)}
                                    aria-label="Remove part row"
                                    className="hidden sm:grid w-9 h-9 shrink-0 place-items-center text-slate-500 hover:text-red-700 rounded-md hover:bg-red-50"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}

                          <div
                            className={`flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 text-[12px] tabular-nums ${
                              !salvageUnderLimit || !allSalvageRowsValid
                                ? 'text-[#B91C1C] font-semibold'
                                : 'text-[#334155]'
                            }`}
                          >
                            <span>
                              Current: <strong>{weightValid ? kg(effectiveWeight) : '—'}</strong> ·
                              Salvaged:{' '}
                              <strong>
                                {totalSalvageGrams > 0 ? '−' : ''}
                                {kg(totalSalvageGrams / 100)}
                              </strong>
                            </span>
                            <span>
                              Remaining to Recycle:{' '}
                              <strong
                                className={salvageUnderLimit ? 'text-[#1D4ED8]' : 'text-[#B91C1C]'}
                              >
                                {kg(remainingGrams / 100)}
                              </strong>
                            </span>
                          </div>
                        </div>
                      )}

                      <div className="space-y-2">
                        <div className="flex items-center justify-between flex-wrap gap-1">
                          <span className="text-[12px] font-bold text-[#0F172A]">
                            Recyclable Materials (5 Categories){' '}
                            <span className="text-red-500">*</span>
                          </span>
                          <span className="text-[12px] text-[#64748B] tabular-nums">
                            Target: {kg(remainingGrams / 100)}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                          {MATERIAL_FIELDS.map((mf) => (
                            <div
                              key={mf.key}
                              className="min-w-0 rounded-lg border border-slate-200 bg-slate-50 p-2"
                            >
                              <div className="flex flex-wrap gap-1 items-center justify-between min-h-7 mb-1">
                                <label
                                  className="flex-1 text-[12px] font-semibold text-[#0F172A]"
                                  htmlFor={mf.key}
                                >
                                  {mf.shortLabel}
                                </label>
                                {allMatsNonNeg && remainingGrams > 0 && matDiffGrams < 0 && (
                                  <button
                                    type="button"
                                    aria-label={`Fill ${mf.shortLabel} with remaining ${kg(-matDiffGrams / 100)}`}
                                    className="text-[11.5px] font-semibold text-[#1D4ED8] tabular-nums hover:underline py-0.5"
                                    onClick={() =>
                                      setMatDraft((prev) => ({
                                        ...prev,
                                        [mf.key]: (
                                          (toGrams(parsedMats[mf.key]) - matDiffGrams) /
                                          100
                                        ).toFixed(2),
                                      }))
                                    }
                                  >
                                    Fill +{(Math.abs(matDiffGrams) / 100).toFixed(2)}
                                  </button>
                                )}
                              </div>
                              <div className="relative w-full">
                                <input
                                  id={mf.key}
                                  inputMode="decimal"
                                  onWheel={(e) => e.currentTarget.blur()}
                                  onKeyDown={guardNumberKey}
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  placeholder="0.00"
                                  value={matDraft[mf.key]}
                                  onChange={(e) =>
                                    setMatDraft((prev) => ({ ...prev, [mf.key]: e.target.value }))
                                  }
                                  className="w-full h-10 pl-2 pr-8 rounded-md border border-slate-300 text-right text-[13.5px] font-semibold tabular-nums bg-white focus:ring-2 focus:ring-blue-700/20 focus:border-[#1D4ED8]"
                                />
                                <span className="absolute top-1/2 -translate-y-1/2 right-2 text-[12px] text-slate-500 pointer-events-none">
                                  kg
                                </span>
                              </div>
                            </div>
                          ))}

                          <div
                            role="status"
                            className={`rounded-lg p-2.5 border text-[12px] tabular-nums flex flex-col justify-center gap-1 ${
                              matExactMatch
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                : 'bg-red-50 border-red-200 text-[#B91C1C]'
                            }`}
                          >
                            <strong>Weight Match</strong>
                            <span>
                              {(matSumGrams / 100).toFixed(2)} / {kg(remainingGrams / 100)}
                            </span>
                            <strong>
                              {matExactMatch
                                ? 'Exact Match'
                                : `${matDiffGrams > 0 ? '+' : ''}${(matDiffGrams / 100).toFixed(2)} kg`}
                            </strong>
                          </div>
                        </div>

                        {parsedMats.otherKg > 0 && (
                          <div>
                            <label
                              htmlFor="other-note"
                              className="block text-[12px] font-semibold text-[#334155] mb-1"
                            >
                              Other Note (max 120 chars) <span className="text-red-500">*</span>
                            </label>
                            <input
                              required
                              id="other-note"
                              type="text"
                              maxLength={120}
                              placeholder="Describe 'Other' material (e.g. rubber feet, tape)"
                              value={matDraft.otherNote}
                              onChange={(e) =>
                                setMatDraft((prev) => ({ ...prev, otherNote: e.target.value }))
                              }
                              className={`w-full h-9 px-2.5 rounded-lg border text-[12px] bg-white focus:outline-none focus:ring-2 ${
                                otherNoteMissing
                                  ? 'border-red-400 focus:ring-red-500/20'
                                  : 'border-[#CBD5E1] focus:ring-blue-700/20'
                              }`}
                            />
                            {otherNoteMissing && (
                              <p className="text-[12px] text-[#B91C1C] font-medium mt-0.5">
                                Note is required when Other &gt; 0 kg.
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {isBer && (
                    <label className="flex items-start gap-2 p-2.5 rounded-lg border border-amber-200 bg-amber-50/70 cursor-pointer text-[12px] text-amber-900">
                      <input
                        type="checkbox"
                        checked={berChecked}
                        onChange={(e) => setBerChecked(e.target.checked)}
                        className="mt-0.5 w-3.5 h-3.5 rounded border-amber-400 text-amber-600"
                      />
                      <span>
                        I completed the <strong>{activeRepairTrack}</strong> track inspection and
                        confirmed this unit is BER.
                      </span>
                    </label>
                  )}

                  {closing && selectedAction && (
                    <p className="bg-blue-50 border border-blue-200/60 rounded-lg px-3 py-2.5 text-[13px] text-blue-900 font-semibold tabular-nums">
                      {isRecycle ? 'Awaiting Batch' : 'Reused'} ·{' '}
                      {projectedOnTime ? 'On-time' : 'Overdue'} ·{' '}
                      {projectedOnTime ? `+${techPtsFor(selectedAction)}` : '0'} Tech pts · +
                      {ecoPtsFor(selectedAction)} Student Eco-pts
                    </p>
                  )}

                  <div className="flex justify-between items-center gap-2 border-t border-slate-100 pt-4">
                    <button
                      type="button"
                      className="border border-slate-200 rounded-lg px-4 h-10 text-[13.5px] font-semibold text-[#334155] hover:bg-slate-50"
                      onClick={() => {
                        resetForm()
                        choiceRef.current?.scrollIntoView({ block: 'nearest' })
                      }}
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      className={primaryBtn}
                      disabled={confirmDisabled}
                      onClick={submitAction}
                    >
                      {starting
                        ? 'Confirm Start Repair'
                        : switching
                          ? 'Confirm Switch'
                          : isRecycle
                            ? 'Confirm & Move to Batch'
                            : 'Confirm Reuse'}
                    </button>
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </div>

      {historyOpen && (
        <OverlaySheet
          title="Activity History"
          subtitle={`${item.id} · ${itemLogs.length} events`}
          onRequestClose={() => setHistoryOpen(false)}
          footer={
            <button
              type="button"
              onClick={() => setHistoryOpen(false)}
              className="w-full h-10 rounded-lg border border-slate-200 hover:bg-slate-50 text-[13.5px] font-semibold text-[#334155]"
            >
              Close
            </button>
          }
        >
          <ActivityTimeline logs={itemLogs} accounts={data.accounts} />
        </OverlaySheet>
      )}

      {photoOpen && item.photo && (
        <LightboxModal
          media={{
            title: item.model,
            subtitle: `${item.id} · ${item.category} · Captured ${myt(item.createdAt)}`,
            content: (
              <img
                src={item.photo}
                alt={item.model}
                className="w-full max-h-[80vh] object-contain rounded-lg"
              />
            ),
          }}
          onClose={() => setPhotoOpen(false)}
        />
      )}

      {discardOpen && (
        <ConfirmDialog
          title="Leave this item?"
          tone="danger"
          icon={AlertTriangle}
          description="Leaving discards unsubmitted changes. Only the weight can be saved separately."
          cancelLabel="Keep editing"
          confirmLabel="Discard & leave"
          onCancel={() => setDiscardOpen(false)}
          onConfirm={() => {
            setDiscardOpen(false)
            back()
          }}
        >
          {weightDirty && (
            <button
              type="button"
              className={primaryBtn + ' w-full'}
              disabled={!weightValid}
              onClick={async () => {
                if (await run(() => api.tech.weigh({ id: item.id, kg: effectiveWeight }), 'Weight saved')) {
                  setDiscardOpen(false)
                  back()
                }
              }}
            >
              Save weight &amp; leave
            </button>
          )}
        </ConfirmDialog>
      )}
    </div>
  )
}
