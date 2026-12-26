import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowLeft,
  Boxes,
  Camera,
  CheckCircle2,
  ChevronDown,
  Printer,
  ShieldAlert,
  Upload,
  X,
  XCircle,
} from 'lucide-react'
import { useWorkspace } from '@/state/AppContext'
import { api, mockMode } from '@/services'
import { ApiError } from '@/services/contract'
import { compressImage, simulateCameraPhoto } from '@/lib/image'
import {
  categories,
  type Category,
  type Device,
  type Intake,
  type Item,
  type SizeTier,
} from '@/types'
import { Pill } from '@/shared/components/Pill'
import { CopyIdButton } from '@/shared/components/CopyIdButton'
import { ConfirmDialog } from '@/shared/components/ConfirmDialog'
import { ItemPhoto, ItemThumbnail } from '@/shared/components/uiHelpers'
import { SIZE_TIER_OPTIONS } from '@/shared/components/DeviceFields'
import { ItemTagPrint } from '@/shared/components/ItemTagPrint'
import { dataUrlBytes, formatKB } from '@/shared/components/BatchArtifacts'

const REJECTION_REASONS = [
  'Household plastic / packaging',
  'Cardboard / paper box',
  'General household trash',
  'Non-electronic glass / metal',
  'Liquid / chemical container',
  'Other non-e-waste',
] as const

export function ItemTagLabelModal({
  item,
  onClose,
}: {
  item: Item
  onClose: () => void
}) {
  return createPortal(
    <div
      id="apcycle-print-tag-root"
      className="apcycle-app fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="apcycle-print-tag-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        id="apcycle-print-tag-shell"
        className="w-full max-w-[380px] rounded-xl bg-white border border-slate-200 shadow-2xl overflow-hidden ap-pop-in"
      >
        <div className="apcycle-no-print px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
          <div>
            <h2 id="apcycle-print-tag-title" className="text-[15px] font-extrabold text-[#0F172A]">
              Plain-Text Item Tag
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close tag preview"
            className="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-500 flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 flex justify-center">
          <ItemTagPrint
            id={item.id}
            category={item.category}
            sizeTier={item.sizeTier}
            isHazardous={item.isHazardous}
            model={item.model}
            showPrintButton={false}
          />
        </div>

        <div className="apcycle-no-print px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-lg border border-slate-200/90 bg-white hover:bg-slate-50 text-[13px] font-semibold text-[#334155] transition-colors"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="h-9 px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            <Printer className="w-4 h-4" />
            Print Tag
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

export function EvidencePhotoPanel({
  photo,
  photoName,
  onChange,
  label = 'Evidence Photo',
  error,
}: {
  photo: string
  photoName: string
  onChange: (url: string, name: string) => void
  label?: string
  error?: string
}) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [compressing, setCompressing] = useState(false)
  const [localErr, setLocalErr] = useState('')

  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setCompressing(true)
    setLocalErr('')
    try {
      const blob = await compressImage(file)
      const uploaded = await api.shared.uploadEvidence(blob)
      onChange(uploaded.url, file.name)
    } catch (err) {
      setLocalErr((err as Error).message)
    } finally {
      setCompressing(false)
    }
  }

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[12px] font-semibold text-[#334155]">
          {label} <span className="text-red-500">*</span>
        </span>
        {mockMode && !photo && !compressing && (
          <button
            type="button"
            onClick={() =>
              onChange(
                simulateCameraPhoto(label, 'Counter Intake Verification'),
                `intake_${Date.now().toString().slice(-4)}.jpg`,
              )
            }
            className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#1D4ED8] hover:underline"
          >
            <Camera className="w-3.5 h-3.5" />
            Simulate camera photo
          </button>
        )}
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={handleFile}
      />
      {photo ? (
        <div className="rounded-lg border border-slate-200 overflow-hidden bg-slate-50">
          <img src={photo} alt={label} className="w-full h-[140px] object-contain bg-slate-100" />
          <div className="px-3 py-2 bg-white border-t border-slate-200 flex items-center justify-between gap-2 text-[12px]">
            <span className="text-slate-600 truncate tabular-nums">
              {photoName} ·{' '}
              {photo.startsWith('data:') ? formatKB(dataUrlBytes(photo)) : 'Verified upload'}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="font-semibold text-[#1D4ED8] hover:underline"
              >
                Replace
              </button>
              <button
                type="button"
                onClick={() => onChange('', '')}
                className="font-semibold text-[#B91C1C] hover:underline"
              >
                Remove
              </button>
            </div>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={compressing}
          onClick={() => fileRef.current?.click()}
          className="w-full h-[96px] rounded-lg border border-dashed border-slate-300 bg-[#F8FAFC] hover:bg-slate-100/80 flex flex-col items-center justify-center gap-1 text-slate-600 transition-colors"
        >
          <Upload className="w-4 h-4" />
          <span className="text-[12px] font-semibold">
            {compressing ? 'Compressing photo...' : 'Upload JPEG / PNG / WebP (< 500 KB)'}
          </span>
        </button>
      )}
      {(localErr || error) && (
        <p className="text-[12px] text-[#B91C1C] font-medium">{localErr || error}</p>
      )}
    </div>
  )
}

export function CounterCollection({ go }: { go: (s: string) => void }) {
  const { data, run, pending } = useWorkspace()
  const ticket = data.tickets.find((x) => x.status === 'SERVING')
  const booking = ticket?.bookingId
    ? data.bookings.find((x) => x.id === ticket.bookingId)
    : undefined
  const accepted = ticket ? data.items.filter((i) => i.ticketId === ticket.id) : []
  const rejected = ticket ? data.rejections.filter((r) => r.ticketId === ticket.id) : []
  const combinedCount = accepted.length + rejected.length
  const atCap = Boolean(ticket && !ticket.override && combinedCount >= 5)

  const pendingDecs = booking ? booking.items.filter((x) => x.status === 'PENDING') : []
  const initialPendingDec = pendingDecs[0]

  const [activeDec, setActiveDec] = useState<string | undefined>(initialPendingDec?.id)
  const [mode, setMode] = useState<'accept' | 'reject'>('accept')
  const [category, setCategory] = useState<Category>(initialPendingDec?.category ?? 'Laptop')
  const [sizeTier, setSizeTier] = useState<SizeTier>(initialPendingDec?.sizeTier ?? 'MEDIUM')
  const [model, setModel] = useState(initialPendingDec?.model ?? '')
  const [isHazardous, setIsHazardous] = useState(
    initialPendingDec?.category === 'Battery / Powerbank',
  )
  const [reason, setReason] = useState<string>(REJECTION_REASONS[0])
  const [notes, setNotes] = useState('')
  const [photo, setPhoto] = useState('')
  const [photoName, setPhotoName] = useState('')
  const [photoNotice, setPhotoNotice] = useState('')
  const [printItem, setPrintItem] = useState<Item | null>(null)
  const [finishConfirm, setFinishConfirm] = useState(false)
  const [missing, setMissing] = useState<{ declaration: string; expectedVersion: number } | null>(null)
  const missingDecId = missing?.declaration
  const activeDecPending = Boolean(activeDec && pendingDecs.some((d) => d.id === activeDec))
  const firstPendingDecId = pendingDecs[0]?.id
  const formId = ticket ? (booking ? (activeDecPending ? activeDec! : '') : ticket.id) : ''
  const photoVersionRef = useRef<number>(0)
  const hasSyncedVersionRef = useRef<boolean>(false)
  const activeFormIdRef = useRef<string>(formId)
  activeFormIdRef.current = formId

  useEffect(() => {
    if (!booking) {
      if (activeDec !== undefined) setActiveDec(undefined)
      return
    }
    if (activeDec && booking.items.some((d) => d.id === activeDec && d.status === 'PENDING')) {
      return
    }
    const nextDec = booking.items.find((d) => d.status === 'PENDING')
    if (nextDec) {
      setActiveDec(nextDec.id)
      setMode('accept')
      setCategory(nextDec.category)
      setSizeTier(nextDec.sizeTier)
      setModel(nextDec.model)
      setIsHazardous(nextDec.category === 'Battery / Powerbank')
      setPhoto('')
      setPhotoName('')
      setPhotoNotice('')
      setNotes('')
    } else if (activeDec !== undefined) {
      setActiveDec(undefined)
    }
  }, [booking, activeDec, firstPendingDecId])

  useEffect(() => {
    photoVersionRef.current = 0
    hasSyncedVersionRef.current = false
    if (!formId) return
    let cancelled = false
    const syncPending = async () => {
      try {
        const synced = await api.collector.getPendingPhoto({ formId })
        if (cancelled || activeFormIdRef.current !== formId) return
        if (
          synced.version < photoVersionRef.current ||
          (hasSyncedVersionRef.current && synced.version === photoVersionRef.current)
        ) {
          return
        }
        hasSyncedVersionRef.current = true
        photoVersionRef.current = synced.version
        if (synced.url) {
          setPhoto(synced.url)
          setPhotoName(
            synced.updatedAt
              ? `phone_sync_${synced.updatedAt.slice(11, 16)}.jpg`
              : 'phone_sync.jpg',
          )
        } else {
          setPhoto('')
          setPhotoName('')
        }
      } catch {
        // ignore transient polling errors
      }
    }
    void syncPending()
    const timer = setInterval(() => void syncPending(), 2000)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [formId])

  const handlePhotoChange = async (url: string, name: string) => {
    setPhotoNotice('')
    if (!formId) {
      if (booking) {
        setPhotoNotice('Select a pending declaration before uploading an evidence photo.')
        return
      }
      setPhoto(url)
      setPhotoName(name)
      return
    }
    const targetFormId = formId
    const expectedVersion = photoVersionRef.current
    try {
      if (url) {
        const next = await api.collector.uploadPendingPhoto({
          formId: targetFormId,
          photo: url,
          expectedVersion,
        })
        if (
          activeFormIdRef.current === targetFormId &&
          next.version > photoVersionRef.current
        ) {
          hasSyncedVersionRef.current = true
          photoVersionRef.current = next.version
          setPhoto(next.url ?? url)
          setPhotoName(name)
        }
      } else {
        const next = await api.collector.clearPendingPhoto({
          formId: targetFormId,
          expectedVersion,
        })
        if (
          activeFormIdRef.current === targetFormId &&
          next.version > photoVersionRef.current
        ) {
          hasSyncedVersionRef.current = true
          photoVersionRef.current = next.version
          setPhoto('')
          setPhotoName('')
        }
      }
    } catch (e) {
      if (e instanceof ApiError && e.code === 'PHOTO_VERSION_CONFLICT') {
        const latest = await api.collector.getPendingPhoto({ formId: targetFormId }).catch(() => null)
        if (
          latest &&
          activeFormIdRef.current === targetFormId &&
          latest.version > photoVersionRef.current
        ) {
          hasSyncedVersionRef.current = true
          photoVersionRef.current = latest.version
          setPhoto(latest.url ?? '')
          setPhotoName(latest.url ? 'phone_sync.jpg' : '')
        }
        setPhotoNotice(
          'Photo was updated on another device. Latest preview loaded — review before submitting.',
        )
      } else {
        setPhotoNotice((e as Error).message || 'Could not sync evidence photo. Please try again.')
      }
    }
  }

  const back = () => go('Live Booth & Queue')

  const loadDeclared = (d: Device & { id: string }, targetMode: 'accept' | 'reject') => {
    const switchingDec = activeDec !== d.id
    setActiveDec(d.id)
    setMode(targetMode)
    setCategory(d.category)
    setSizeTier(d.sizeTier)
    setModel(d.model)
    setIsHazardous(d.category === 'Battery / Powerbank')
    if (switchingDec) {
      setPhoto('')
      setPhotoName('')
    }
    setPhotoNotice('')
    setNotes('')
  }

  const resetForm = () => {
    setActiveDec(undefined)
    setModel('')
    setPhoto('')
    setPhotoName('')
    setPhotoNotice('')
    setNotes('')
    setIsHazardous(false)
    photoVersionRef.current = 0
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!ticket || !photo || (booking && !activeDecPending)) return
    const expectedVersion = photoVersionRef.current
    if (mode === 'accept') {
      const device: Intake = {
        category,
        sizeTier,
        model: model.trim(),
        isHazardous,
        photo,
      }
      let created: Item | null = null
      const ok = await run(async () => {
        try {
          created = await api.collector.accept({
            id: ticket.id,
            declaration: activeDec,
            device,
            expectedVersion,
          })
        } catch (err) {
          if (err instanceof ApiError && err.code === 'PHOTO_VERSION_CONFLICT') {
            const latest = await api.collector.getPendingPhoto({ formId }).catch(() => null)
            if (latest) {
              photoVersionRef.current = latest.version
              setPhoto(latest.url ?? '')
              setPhotoName(latest.url ? 'phone_sync.jpg' : '')
            }
            setPhotoNotice(
              'Photo updated from another device. Review the latest preview and submit again.',
            )
          }
          throw err
        }
      }, 'Item accepted & plain-text tag generated')
      if (ok) {
        if (created) setPrintItem(created)
        resetForm()
      }
    } else {
      const ok = await run(async () => {
        try {
          await api.collector.reject({
            id: ticket.id,
            declaration: activeDec,
            reason,
            notes: notes.trim(),
            photo,
            expectedVersion,
          })
        } catch (err) {
          if (err instanceof ApiError && err.code === 'PHOTO_VERSION_CONFLICT') {
            const latest = await api.collector.getPendingPhoto({ formId }).catch(() => null)
            if (latest) {
              photoVersionRef.current = latest.version
              setPhoto(latest.url ?? '')
              setPhotoName(latest.url ? 'phone_sync.jpg' : '')
            }
            setPhotoNotice(
              'Photo updated from another device. Review the latest preview and submit again.',
            )
          }
          throw err
        }
      }, 'Item rejected & logged')
      if (ok) resetForm()
    }
  }

  const resolvedCount = booking?.items.filter((x) => x.status !== 'PENDING').length ?? 0
  const priorityAllResolved = Boolean(booking && resolvedCount >= booking.items.length)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={back}
          className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-slate-600 hover:text-[#1D4ED8] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Live Booth &amp; Queue
        </button>
      </div>

      <h1 className="text-[20px] sm:text-[22px] font-extrabold text-[#0F172A] tracking-tight">
        Counter Collection
      </h1>

      {!ticket ? (
        <div className="bg-white rounded-lg border border-slate-200/90 shadow-sm p-8 text-center space-y-3">
          <h2 className="text-[16px] font-bold text-[#0F172A]">No Active Visitor at Counter</h2>
          <p className="text-[13px] text-[#64748B]">
            Call a visitor or start a Direct Walk-In session from Live Booth &amp; Queue.
          </p>
          <button
            type="button"
            onClick={back}
            className="h-10 px-5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13.5px] font-semibold"
          >
            Back to Live Booth
          </button>
        </div>
      ) : (
        <>
          {/* Active Visitor Context Bar */}
          <section className="bg-white rounded-lg border border-slate-200/90 shadow-[0_1px_3px_rgba(15,30,54,0.05)] px-4 sm:px-5 py-3.5 flex flex-wrap items-center gap-3">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
              Active Visitor
            </span>
            <strong className="text-[20px] font-extrabold text-[#0F172A] tabular-nums leading-none">
              {ticket.number}
            </strong>
            <Pill tone={booking ? 'blue' : 'slate'}>{booking ? 'Priority' : 'Normal'}</Pill>
            <span className="text-[13px] text-slate-600 grow tabular-nums">
              {ticket.visitor.startsWith('G-') ? 'Anonymous Guest' : ticket.visitor} ·{' '}
              {combinedCount} / {ticket.override ? '∞' : '5'} items logged ({accepted.length} accepted, {rejected.length} rejected)
            </span>
            {booking && (
              <Pill tone={resolvedCount === booking.items.length ? 'emerald' : 'amber'}>
                Declared {resolvedCount} / {booking.items.length} resolved
              </Pill>
            )}
            {!booking && (
              <button
                type="button"
                disabled={pending}
                onClick={() => setFinishConfirm(true)}
                className="h-9 px-3.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[12.5px] font-semibold transition-colors"
              >
                Complete Visit
              </button>
            )}
          </section>

          {/* Priority Declared Items List */}
          {booking && (
            <section className="bg-white rounded-lg border border-slate-200/90 shadow-[0_1px_3px_rgba(15,30,54,0.05)] overflow-hidden">
              <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
                <h2 className="text-[14.5px] font-bold text-[#0F172A]">
                  Declared Items ({booking.id})
                </h2>
                <span className="text-[12px] text-[#64748B]">Verify each pre-declared item</span>
              </div>
              <div className="divide-y divide-slate-100">
                {booking.items.map((d) => {
                  const verifying = activeDec === d.id
                  return (
                    <div
                      key={d.id}
                      className={`px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 transition-colors ${
                        verifying ? 'bg-blue-50/60 shadow-[inset_3px_0_0_#1D4ED8]' : ''
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <strong className="text-[13.5px] font-bold text-[#0F172A]">
                            {d.model}
                          </strong>
                          {verifying && <Pill tone="blue">Verifying</Pill>}
                        </div>
                        <div className="text-[12px] text-[#64748B] tabular-nums mt-0.5">
                          {d.id} · {d.category} · {d.sizeTier}
                        </div>
                      </div>
                      {d.status !== 'PENDING' ? (
                        <Pill
                          tone={
                            d.status === 'ACCEPTED'
                              ? 'emerald'
                              : d.status === 'REJECTED'
                                ? 'red'
                                : 'slate'
                          }
                        >
                          {d.status.replaceAll('_', ' ')}
                        </Pill>
                      ) : (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={atCap}
                            onClick={() => loadDeclared(d, 'accept')}
                            className="h-8 px-3 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-500 text-white text-[12px] font-semibold"
                          >
                            Accept
                          </button>
                          <button
                            type="button"
                            onClick={() => loadDeclared(d, 'reject')}
                            className="h-8 px-3 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-[#B91C1C] text-[12px] font-semibold"
                          >
                            Reject
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const expectedVersion = d.id === formId && hasSyncedVersionRef.current
                                  ? photoVersionRef.current
                                  : (await api.collector.getPendingPhoto({ formId: d.id })).version
                                setMissing({ declaration: d.id, expectedVersion })
                              } catch (error) {
                                setPhotoNotice((error as Error).message)
                              }
                            }}
                            className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[#334155] text-[12px] font-semibold"
                          >
                            Mark Not Brought
                          </button>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </section>
          )}

          {/* Priority Resolved Summary (stays visible until Complete Visit & Call Next) */}
          {priorityAllResolved && booking ? (
            <section className="bg-emerald-50/70 rounded-lg border border-emerald-200 p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-emerald-900">
                    <CheckCircle2 className="w-5 h-5 text-emerald-700" />
                    <h2 className="text-[16px] font-extrabold">
                      All Declared Items Resolved ({resolvedCount} / {booking.items.length})
                    </h2>
                  </div>
                  <p className="text-[13px] text-emerald-800">
                    Print plain-text <strong>APC-XXXXXX</strong> tags for every accepted item
                    below, then click <strong>Complete Visit &amp; Call Next</strong>.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={pending}
                  onClick={async () => {
                    const ok = await run(
                      () => api.collector.completeVisitAndCallNext({ id: ticket.id }),
                      'Visit completed & next visitor called',
                    )
                    if (ok) back()
                  }}
                  className="h-10 px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-500 text-white text-[13.5px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  Complete Visit &amp; Call Next
                </button>
              </div>
              {accepted.length === 0 ? (
                <p className="m-0 text-[13px] text-emerald-900">
                  No e-waste items were accepted in this visit. Ready to call the next visitor.
                </p>
              ) : (
                <div className="rounded-lg border border-emerald-200 bg-white divide-y divide-slate-100">
                  {accepted.map((item) => (
                    <div
                      key={item.id}
                      className="px-4 py-3 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[13.5px] text-[#0F172A] tabular-nums">
                          {item.id} · {item.model}
                        </div>
                        <div className="text-[12px] text-[#64748B]">
                          {item.category} · {item.isHazardous ? 'Fireproof Box' : 'Normal Box'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPrintItem(item)}
                        className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[12px] font-semibold text-[#334155]"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        Print Tag
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          ) : (
          /* Segmented Accept / Reject Intake Form */
          <form
            onSubmit={handleSubmit}
            className="bg-white rounded-lg border border-slate-200/90 shadow-[0_1px_3px_rgba(15,30,54,0.05)] p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex p-1 rounded-lg bg-slate-100 border border-slate-200/80">
                <button
                  type="button"
                  onClick={() => setMode('accept')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-[12.5px] font-semibold transition-all ${
                    mode === 'accept'
                      ? 'bg-white text-[#1D4ED8] shadow-sm'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Accept E-Waste Item (COL-16)
                </button>
                <button
                  type="button"
                  onClick={() => setMode('reject')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-[12.5px] font-semibold transition-all ${
                    mode === 'reject'
                      ? 'bg-white text-[#B91C1C] shadow-sm'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  <XCircle className="w-3.5 h-3.5" />
                  Reject Non-E-Waste (COL-15)
                </button>
              </div>
              {activeDec && booking && <Pill tone="blue">Verifying {activeDec}</Pill>}
            </div>

            {mode === 'accept' ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <label className="block">
                    <span className="block text-[12px] font-semibold text-[#334155] mb-1.5">
                      Category <span className="text-red-500">*</span>
                    </span>
                    <div className="relative">
                      <select
                        value={category}
                        onChange={(e) => setCategory(e.target.value as Category)}
                        className="appearance-none w-full h-10 pl-3 pr-9 rounded-lg border border-slate-300 bg-white text-[13.5px] font-medium text-[#0F172A]"
                      >
                        {categories.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-500 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </label>

                  <label className="block">
                    <span className="block text-[12px] font-semibold text-[#334155] mb-1.5">
                      Size Tier <span className="text-red-500">*</span>
                    </span>
                    <div className="relative">
                      <select
                        value={sizeTier}
                        onChange={(e) => setSizeTier(e.target.value as SizeTier)}
                        className="appearance-none w-full h-10 pl-3 pr-9 rounded-lg border border-slate-300 bg-white text-[13.5px] font-medium text-[#0F172A]"
                      >
                        {SIZE_TIER_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-500 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </label>
                </div>

                <label className="block">
                  <span className="block text-[12px] font-semibold text-[#334155] mb-1.5">
                    Brand / Model Description <span className="text-red-500">*</span>
                  </span>
                  <input
                    required
                    type="text"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    placeholder="e.g. Dell Latitude 5420"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-[13.5px] text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-[#1D4ED8]"
                  />
                </label>

                {/* 2-Box Segregation Radio Cards */}
                <div className="space-y-1.5">
                  <span className="block text-[12px] font-semibold text-[#334155]">
                    Storage Box &amp; Hazard Flag <span className="text-red-500">*</span>
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5" role="radiogroup">
                    <button
                      type="button"
                      role="radio"
                      aria-checked={!isHazardous}
                      onClick={() => setIsHazardous(false)}
                      className={`p-3.5 rounded-lg border text-left transition-all ${
                        !isHazardous
                          ? 'bg-blue-50/70 border-blue-300 ring-1 ring-[#1D4ED8]'
                          : 'bg-white border-slate-200 hover:border-blue-300'
                      }`}
                    >
                      <div className="flex items-center gap-2 font-bold text-[13.5px] text-[#0F172A]">
                        <Boxes className="w-4 h-4 text-[#1D4ED8]" />
                        Normal Box
                      </div>
                      <p className="text-[12px] text-[#64748B] mt-1">
                        Standard electronics · {data.settings.normalHours}h Technician SLA
                      </p>
                    </button>

                    <button
                      type="button"
                      role="radio"
                      aria-checked={isHazardous}
                      onClick={() => setIsHazardous(true)}
                      className={`p-3.5 rounded-lg border text-left transition-all ${
                        isHazardous
                          ? 'bg-red-50/70 border-red-300 ring-1 ring-red-600'
                          : 'bg-white border-slate-200 hover:border-red-300'
                      }`}
                    >
                      <div className="flex items-center gap-2 font-bold text-[13.5px] text-[#B91C1C]">
                        <ShieldAlert className="w-4 h-4" />
                        Fireproof Box (Hazardous)
                      </div>
                      <p className="text-[12px] text-[#64748B] mt-1">
                        Swollen / leaking batteries · {data.settings.hazardHours}h Technician SLA
                      </p>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <label className="block">
                  <span className="block text-[12px] font-semibold text-[#334155] mb-1.5">
                    Rejection Reason <span className="text-red-500">*</span>
                  </span>
                  <div className="relative">
                    <select
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      className="appearance-none w-full h-10 pl-3 pr-9 rounded-lg border border-slate-300 bg-white text-[13.5px] font-medium text-[#0F172A]"
                    >
                      {REJECTION_REASONS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-500 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </label>
                <label className="block">
                  <span className="block text-[12px] font-semibold text-[#334155] mb-1.5">
                    Notes <span className="text-red-500">*</span>
                  </span>
                  <input
                    required
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Briefly describe why item was returned"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-[13.5px] text-[#0F172A]"
                  />
                </label>
              </div>
            )}

            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[12px]">
              <span className="font-semibold text-[#0F172A]">
                Phone Sync Ready (Same Account)
              </span>
              <span className="text-[#64748B]">
                Auto-syncs photo previews every 2s
              </span>
            </div>

            <EvidencePhotoPanel
              photo={photo}
              photoName={photoName}
              onChange={handlePhotoChange}
              label={mode === 'accept' ? 'Intake Evidence Photo' : 'Rejection Evidence Photo'}
              error={photoNotice}
            />

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="submit"
                disabled={
                  pending ||
                  !photo ||
                  atCap ||
                  Boolean(booking && !activeDecPending) ||
                  (mode === 'accept' && !model.trim()) ||
                  (mode === 'reject' && !notes.trim())
                }
                className={`h-10 px-5 rounded-lg text-white text-[13.5px] font-semibold transition-colors disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed ${
                  mode === 'accept'
                    ? 'bg-[#1D4ED8] hover:bg-[#1E40AF]'
                    : 'bg-[#B91C1C] hover:bg-red-800'
                }`}
              >
                {mode === 'accept' ? 'Accept & Generate Tag' : 'Log Rejection'}
              </button>
            </div>
          </form>
          )}

          {/* Accepted Items in This Visit */}
          {accepted.length > 0 && (
            <section className="bg-white rounded-lg border border-slate-200/90 shadow-[0_1px_3px_rgba(15,30,54,0.05)] overflow-hidden">
              <div className="px-5 py-3 border-b border-slate-100">
                <h2 className="text-[14.5px] font-bold text-[#0F172A]">
                  Accepted in This Visit ({accepted.length})
                </h2>
              </div>
              <div className="divide-y divide-slate-100">
                {accepted.map((item) => (
                  <div
                    key={item.id}
                    className="px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {item.photo ? (
                        <ItemPhoto imageUrl={item.photo} alt={item.model} size="sm" />
                      ) : (
                        <ItemThumbnail item={item} size="sm" />
                      )}
                      <div className="min-w-0">
                        <div className="font-bold text-[13.5px] text-[#0F172A] truncate">
                          {item.model}
                        </div>
                        <div className="flex items-center gap-1.5 text-[12px] text-[#64748B] tabular-nums">
                          <span>{item.id}</span>
                          <CopyIdButton value={item.id} label="Item ID" />
                          <span>·</span>
                          <span>{item.category}</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Pill tone={item.isHazardous ? 'red' : 'blue'}>
                        {item.isHazardous ? 'Fireproof Box' : 'Normal Box'}
                      </Pill>
                      <button
                        type="button"
                        onClick={() => setPrintItem(item)}
                        className="inline-flex items-center gap-1 h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[12px] font-semibold text-[#334155]"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        Print Tag
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {printItem && <ItemTagLabelModal item={printItem} onClose={() => setPrintItem(null)} />}

      {!booking && finishConfirm && ticket && (
        <ConfirmDialog
          title="Complete Visit?"
          tone="emerald"
          icon={CheckCircle2}
          description={`Finish serving ${ticket.number} with ${accepted.length} accepted item${accepted.length === 1 ? '' : 's'}?`}
          cancelLabel="Keep serving"
          confirmLabel="Complete Visit"
          confirmDisabled={pending}
          onCancel={() => setFinishConfirm(false)}
          onConfirm={async () => {
            const ok = await run(
              () => api.collector.finish({ id: ticket.id }),
              'Visit completed',
            )
            if (ok) {
              setFinishConfirm(false)
              back()
            }
          }}
        />
      )}

      {missing && ticket && (
        <ConfirmDialog
          title="Mark Not Brought?"
          tone="amber"
          icon={ShieldAlert}
          description={`Mark pre-declared item ${missingDecId} as not brought by the visitor?`}
          cancelLabel="Cancel"
          confirmLabel="Mark Not Brought"
          confirmDisabled={pending}
          onCancel={() => setMissing(null)}
          onConfirm={async () => {
            const ok = await run(
              async () => {
                try {
                  await api.collector.missing({ id: ticket.id, ...missing })
                } catch (error) {
                  if (error instanceof ApiError && error.code === 'PHOTO_VERSION_CONFLICT') {
                    setMissing(null)
                    const latest = await api.collector.getPendingPhoto({ formId: missing.declaration })
                    if (latest.formId === activeFormIdRef.current && latest.version > photoVersionRef.current) {
                      photoVersionRef.current = latest.version
                      hasSyncedVersionRef.current = true
                      setPhoto(latest.url ?? '')
                      setPhotoName(latest.url ? 'phone_sync.jpg' : '')
                    }
                  }
                  throw error
                }
              },
              `${missingDecId} marked not brought`,
            )
            if (ok) setMissing(null)
          }}
        />
      )}
    </div>
  )
}
