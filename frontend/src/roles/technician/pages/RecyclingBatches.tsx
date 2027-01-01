import { DialogSummaryCard, DialogSummaryRow } from '@/shared/components/DialogSummaryCard'
import { CATEGORY_LABELS } from '@/shared/components/formatLabels'
import { BoundedSelect } from '@/shared/components/BoundedSelect'
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from 'react'
import { Camera, ChevronRight, ShieldAlert, Upload } from 'lucide-react'
import { useStaffWorkspace } from '@/state/AppContext'
import { api, mockMode } from '@/services'
import { kg } from '@/lib/format'
import { compressImage, simulateCameraPhoto } from '@/lib/image'
import type { Materials } from '@/types'
import { SearchBox } from '@/shared/components/SearchBox'
import { Pill } from '@/shared/components/Pill'
import { CopyIdButton } from '@/shared/components/CopyIdButton'
import { ConfirmDialog } from '@/shared/components/ConfirmDialog'
import { OverlaySheet } from '@/shared/components/OverlaySheet'
import { ItemThumbnail, LightboxModal, openFromRow } from '@/shared/components/uiHelpers'
import {
  aggregateMaterialsFromItems,
  BatchDetailDrawer,
  dataUrlBytes,
  formatKB,
  formatMYTShort,
  HandoverPhotoPreview,
  MATERIAL_FIELDS,
  PackagingAlert,
  SortedWeights,
  sumMaterialWeights,
} from '@/shared/components/BatchArtifacts'

type ConditionTab = 'AWAITING' | 'PENDING_ADMIN' | 'CONFIRMED'

export function RecyclingBatches() {
  const { data, run, pending } = useStaffWorkspace()
  const [tab, setTab] = useState<ConditionTab>('AWAITING')
  const [packSearch, setPackSearch] = useState('')
  const [histSearch, setHistSearch] = useState('')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const activeRecyclers = useMemo(
    () => data.settings.recyclers.filter((r) => r.isActive),
    [data.settings.recyclers],
  )
  const recyclersMap = useMemo(
    () => Object.fromEntries(data.settings.recyclers.map((r) => [r.id, r.name])),
    [data.settings.recyclers],
  )
  const [recyclerId, setRecyclerId] = useState(activeRecyclers[0]?.id ?? '')
  const [lockConfirmed, setLockConfirmed] = useState(false)
  const [photoUrl, setPhotoUrl] = useState('')
  const [photoName, setPhotoName] = useState('')
  const [photoCompressing, setPhotoCompressing] = useState(false)
  const [formError, setFormError] = useState('')
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [packingOpen, setPackingOpen] = useState(false)
  const [openBatchId, setOpenBatchId] = useState('')
  const [lightboxMedia, setLightboxMedia] = useState<{
    title: string
    subtitle?: string
    content: ReactNode
  } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const packableItems = useMemo(
    () =>
      data.items.filter(
        (i) => i.ownerTechId === data.me.id && i.status === 'AWAITING_BATCH' && !i.batchId,
      ),
    [data.items, data.me.id],
  )

  useEffect(() => {
    setSelectedIds((prev) => {
      const next = prev.filter((id) => packableItems.some((it) => it.id === id))
      if (next.length !== prev.length) {
        setLockConfirmed(false)
        return next
      }
      return prev
    })
  }, [packableItems])

  useEffect(() => {
    if (!recyclerId && activeRecyclers[0]?.id) setRecyclerId(activeRecyclers[0].id)
  }, [recyclerId, activeRecyclers])

  const qPack = packSearch.trim().toLowerCase()
  const filteredPackable = packableItems.filter((it) => {
    if (!qPack) return true
    return `${it.id} ${it.model} ${CATEGORY_LABELS[it.category]} ${it.materials?.otherNote || ''}`
      .toLowerCase()
      .includes(qPack)
  })
  const allPackSelected =
    filteredPackable.length > 0 && filteredPackable.every((i) => selectedIds.includes(i.id))

  const selectedItems = packableItems.filter((i) => selectedIds.includes(i.id))
  const materialTotals = useMemo(() => aggregateMaterialsFromItems(selectedItems), [selectedItems])
  const totalBatchWeight = useMemo(() => sumMaterialWeights(materialTotals), [materialTotals])
  const recyclerName = recyclersMap[recyclerId] || recyclerId

  useEffect(() => setLockConfirmed(false), [recyclerId, recyclerName])

  const pendingCount = data.batches.filter((b) => b.status === 'PENDING_ADMIN').length
  const confirmedCount = data.batches.filter((b) => b.status === 'CONFIRMED').length

  const qHist = histSearch.trim().toLowerCase()
  const filteredBatches = useMemo(() => {
    if (tab === 'AWAITING') return []
    return data.batches
      .filter((b) => {
        if (b.status !== tab) return false
        if (!qHist) return true
        const recName = b.recyclerSnapshot?.name ?? ''
        const recId = b.recyclerSnapshot?.id ?? ''
        return `${b.id} ${b.status} ${recName} ${recId} ${b.receipt.id} ${b.items.join(' ')}`
          .toLowerCase()
          .includes(qHist)
      })
      .map((b) => {
        return { batch: b, totalWeightKg: b.totalWeightKg }
      })
  }, [data.batches, tab, qHist])

  const toggleItem = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
    setLockConfirmed(false)
    setFormError('')
  }

  const toggleAllPack = () => {
    const ids = filteredPackable.map((i) => i.id)
    if (allPackSelected) setSelectedIds((prev) => prev.filter((x) => !ids.includes(x)))
    else setSelectedIds((prev) => Array.from(new Set([...prev, ...ids])))
    setLockConfirmed(false)
    setFormError('')
  }

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setPhotoCompressing(true)
    setFormError('')
    try {
      const blob = await compressImage(file)
      const uploaded = await api.shared.uploadEvidence(blob)
      setPhotoUrl(uploaded.url)
      setPhotoName(file.name)
      setLockConfirmed(false)
    } catch (err) {
      setFormError((err as Error).message)
    } finally {
      setPhotoCompressing(false)
    }
  }

  const handleSimulateCamera = () => {
    const url = simulateCameraPhoto(`NEW BATCH (${selectedIds.length} items)`, recyclerName)
    setPhotoUrl(url)
    setPhotoName(`handover_${Date.now().toString().slice(-4)}.jpg`)
    setLockConfirmed(false)
    setFormError('')
  }

  const canSubmit =
    Boolean(photoUrl) &&
    !photoCompressing &&
    selectedIds.length > 0 &&
    activeRecyclers.some((r) => r.id === recyclerId) &&
    totalBatchWeight > 0

  const submitBatch = async () => {
    setLockConfirmed(false)
    const ok = await run(async () => {
      const created = await api.tech.batch({
        ids: selectedIds,
        recyclerId,
        recyclerName,
        reviewConfirmed: lockConfirmed,
        handoverPhoto: photoUrl,
      })
      setSelectedIds([])
      setPhotoUrl('')
      setPhotoName('')
      setLockConfirmed(false)
      setPackingOpen(false)
      setTab('PENDING_ADMIN')
      setOpenBatchId(created.id)
    }, 'Recycling batch submitted for Admin confirmation')
    if (ok) {
      setConfirmOpen(false)
    }
  }

  const materialBreakdown = (mw: Partial<Materials>) =>
    MATERIAL_FIELDS.filter((f) => Number(mw[f.key] || 0) > 0).map((f) => (
      <span key={f.key} className="rounded bg-slate-100 px-1.5 py-0.5 tabular-nums">
        {f.shortLabel}: <strong className="text-slate-700">{Number(mw[f.key]).toFixed(2)}</strong>
      </span>
    ))

  const materialSummaryLine = (mw: Partial<Materials>) => {
    const parts = MATERIAL_FIELDS.filter((f) => Number(mw[f.key] || 0) > 0).map(
      (f) => `${f.shortLabel} ${Number(mw[f.key]).toFixed(2)}`,
    )
    if (!parts.length) return ''
    return `${parts.join(' · ')} kg${mw.otherNote ? ` · Other: ${mw.otherNote}` : ''}`
  }

  const tabs: { key: ConditionTab; label: string; count: number }[] = [
    { key: 'AWAITING', label: 'Ready to Pack', count: packableItems.length },
    { key: 'PENDING_ADMIN', label: 'Pending Admin', count: pendingCount },
    { key: 'CONFIRMED', label: 'Confirmed', count: confirmedCount },
  ]

  const batchHeader = (
    <div className="max-lg:pb-2.5 lg:px-3 lg:py-3 lg:border-b lg:border-slate-100 flex flex-wrap items-center justify-between gap-2">
      <div
        role="tablist"
        aria-label="Batch filter condition"
        className="flex w-full sm:w-auto sm:inline-flex items-center gap-0.5 lg:gap-1 bg-slate-200/70 lg:bg-[#F1F5F9] p-1 rounded-xl lg:rounded-lg lg:border lg:border-slate-200/80"
      >
        {tabs.map((t) => {
          const active = tab === t.key
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.key)}
              className={`flex-auto sm:flex-initial inline-flex items-center justify-center gap-1 lg:gap-1.5 px-1.5 min-[400px]:px-2 sm:px-3 lg:px-2.5 py-1.5 rounded-lg text-[11.5px] min-[400px]:text-[12px] font-semibold transition-all whitespace-nowrap ${
                active
                  ? 'bg-white text-[#1D4ED8] shadow-sm lg:shadow-none lg:bg-blue-50/80 lg:ring-1 lg:ring-blue-200'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <span>{t.label}</span>
              <span
                className={`px-1 lg:px-1.5 py-[1px] rounded-full text-[10.5px] lg:text-[11px] font-bold tabular-nums ${
                  active ? 'bg-blue-100 text-[#1D4ED8]' : 'bg-slate-200/80 text-slate-600'
                }`}
              >
                {t.count}
              </span>
            </button>
          )
        })}
      </div>
      {tab === 'AWAITING' && !selectedIds.length && (
        <span className="hidden lg:inline-block ml-auto rounded-md bg-slate-50 text-slate-600 text-[12px] py-1.5 px-2">
          Select items to start a batch.
        </span>
      )}
    </div>
  )

  const packingForm = (inDrawer = false) => (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (!canSubmit) {
          setFormError('Select items, an Authorized 3rd Party recycler, and upload a handover proof photo.')
          return
        }
        setLockConfirmed(false)
        setConfirmOpen(true)
      }}
      className={
        inDrawer
          ? 'space-y-4'
          : 'hidden lg:block min-w-0 lg:col-span-5 lg:sticky lg:top-[76px] bg-white rounded-lg border border-slate-200/90 shadow-sm p-4 space-y-3'
      }
    >
      <div className="flex items-center justify-between gap-2">
        {!inDrawer && <h2 className="text-[14.5px] font-bold text-[#0F172A]">Create Recycling Batch</h2>}
        <Pill tone="blue">{selectedIds.length} selected</Pill>
      </div>

      <PackagingAlert items={selectedItems} />

      <div className="space-y-1.5">
        <label htmlFor="batch-recycler" className="block text-[12px] font-semibold text-[#334155]">
          Authorized 3rd Party Recycler <span className="text-red-500">*</span>
        </label>
        <BoundedSelect
          id="batch-recycler"
          placeholder=""
          value={recyclerId}
          onChange={(value) => {
            if (value === recyclerId) return
            setRecyclerId(value)
            setLockConfirmed(false)
            setFormError('')
          }}
          options={activeRecyclers.map((r) => ({ value: r.id, label: `${r.name} (${r.id})` }))}
        />
      </div>

      <SortedWeights weights={materialTotals} total={totalBatchWeight} />

      {/* BatchProofField */}
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="proof-photo" className="text-[12px] font-semibold text-[#334155]">
            Handover Proof Photo <span className="text-red-500">*</span>
          </label>
          {import.meta.env.VITE_DATA_MODE !== 'api' && mockMode && !photoCompressing && !photoUrl && (
            <button
              type="button"
              onClick={handleSimulateCamera}
              className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#1D4ED8] hover:underline"
            >
              <Camera className="w-3 h-3" />
              Simulate camera photo
            </button>
          )}
        </div>
        <input
          id="proof-photo"
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={photoCompressing}
          onChange={handlePhotoUpload}
          className="hidden"
        />
        {photoUrl ? (
          <div className="rounded-lg border border-[#CBD5E1] overflow-hidden bg-slate-50">
            <button
              type="button"
              aria-label="Preview handover proof photo"
              className="h-24 w-full overflow-hidden flex items-center justify-center cursor-zoom-in"
              onClick={() =>
                setLightboxMedia({
                  title: 'Handover Proof Photo',
                  subtitle: photoName,
                  content: (
                    <HandoverPhotoPreview
                      photo={photoUrl}
                      batchId="NEW BATCH"
                      recyclerName={recyclerName}
                      large
                    />
                  ),
                })
              }
            >
              <HandoverPhotoPreview
                photo={photoUrl}
                batchId="NEW BATCH"
                recyclerName={recyclerName}
              />
            </button>
            <div className="px-3 py-1.5 bg-white border-t border-slate-200/90 flex items-center justify-between gap-2 text-[12px] tabular-nums">
              <span className="font-medium text-slate-600 truncate">
                {photoName} ·{' '}
                {photoUrl.startsWith('data:') ? formatKB(dataUrlBytes(photoUrl)) : 'Verified upload'}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  className="font-semibold text-[#1D4ED8] hover:underline"
                  disabled={photoCompressing}
                  onClick={() => fileRef.current?.click()}
                >
                  Replace
                </button>
                <button
                  type="button"
                  disabled={photoCompressing}
                  onClick={() => {
                    setPhotoUrl('')
                    setPhotoName('')
                    setLockConfirmed(false)
                  }}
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
            disabled={photoCompressing}
            onClick={() => fileRef.current?.click()}
            className="w-full h-[80px] rounded-lg border border-dashed border-slate-300 bg-[#F8FAFC] hover:bg-slate-100/80 flex flex-col items-center justify-center gap-1 text-slate-600 transition-colors"
          >
            <Upload className="w-4 h-4" />
            <span className="text-[12px] font-semibold">
              {photoCompressing ? 'Compressing photo...' : 'Upload JPEG / PNG / WebP (< 500 KB)'}
            </span>
          </button>
        )}
      </div>

      {formError && (
        <div className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-[12px] font-medium text-[#B91C1C] flex items-start gap-1.5">
          <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{formError}</span>
        </div>
      )}

      <button
        type="submit"
        disabled={!canSubmit || pending}
        className="w-full disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed h-10 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13.5px] font-semibold shadow-sm transition-colors"
      >
        {selectedIds.length ? `Review Batch (${selectedIds.length})` : 'Select items to continue'}
      </button>
    </form>
  )

  const activeDrawerBatch = data.batches.find((b) => b.id === openBatchId)

  return (
    <div className="space-y-4">
      <h1 className="text-[20px] sm:text-[22px] font-extrabold text-[#0F172A] tracking-tight">
        Recycling Batches
      </h1>

      {tab === 'AWAITING' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start pb-16 lg:pb-0">
          <div
            className={`${
              selectedIds.length > 0 ? 'lg:col-span-7' : 'lg:col-span-12'
            } lg:bg-white lg:rounded-lg lg:border lg:border-slate-200/90 lg:shadow-[0_1px_3px_rgba(15,30,54,0.05)] lg:overflow-hidden`}
          >
            {batchHeader}
            <div className="max-lg:mb-3 lg:px-5 lg:py-3.5 lg:border-b lg:border-slate-100 flex flex-col lg:flex-row lg:flex-wrap lg:items-center lg:justify-between gap-2 lg:gap-2.5">
              <SearchBox
                value={packSearch}
                onChange={setPackSearch}
                placeholder="Search unlocked items"
                className="w-full lg:flex-1 lg:min-w-[200px] lg:max-w-[300px] max-lg:[&_input]:h-10 max-lg:[&_input]:rounded-xl max-lg:[&_input]:bg-white max-lg:[&_input]:border-slate-200"
              />
              <div className="flex items-center justify-between lg:justify-end gap-3 max-lg:px-0.5 text-xs font-medium lg:font-normal tabular-nums">
                <span className="text-slate-500 lg:text-[#64748B]">
                  {filteredPackable.length} of {packableItems.length} unlocked
                </span>
                {filteredPackable.length > 0 && (
                  <button
                    type="button"
                    onClick={toggleAllPack}
                    className="text-[#1D4ED8] font-semibold hover:underline"
                  >
                    {allPackSelected ? 'Deselect all' : 'Select all'}
                  </button>
                )}
              </div>
            </div>

            {/* Mobile Cards */}
            <div className="lg:hidden space-y-2.5">
              {filteredPackable.length === 0 ? (
                <div className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,30,54,0.04)] py-10 text-center text-[12px] text-slate-500">
                  No unlocked items awaiting batch
                </div>
              ) : (
                filteredPackable.map((item) => {
                  const checked = selectedIds.includes(item.id)
                  const mw = item.materials || {
                    metalsKg: 0,
                    plasticsKg: 0,
                    pcbKg: 0,
                    batteriesKg: 0,
                    otherKg: 0,
                    otherNote: null,
                  }
                  const summary = materialSummaryLine(mw)
                  return (
                    <div
                      key={item.id}
                      onClick={() => toggleItem(item.id)}
                      className={`group rounded-xl border shadow-[0_1px_2px_rgba(15,30,54,0.04)] p-3.5 space-y-2.5 cursor-pointer transition-colors ${
                        checked ? 'border-blue-300 bg-blue-50/70' : 'bg-white border-slate-200/90'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          aria-label={`Select ${item.id}`}
                          checked={checked}
                          onChange={() => toggleItem(item.id)}
                          onClick={(e) => e.stopPropagation()}
                          className="w-4 h-4 shrink-0 rounded border-slate-300"
                        />
                        <ItemThumbnail item={item} size="sm" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline justify-between gap-2">
                            <div className="text-[13.5px] font-bold text-[#0F172A] truncate">
                              {item.model}
                            </div>
                            <span className="text-[12.5px] font-bold text-[#0F172A] tabular-nums shrink-0">
                              {kg(sumMaterialWeights(mw))}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 mt-0.5 text-[12px] text-[#64748B] tabular-nums min-w-0">
                            <span className="truncate">
                              <span className="whitespace-nowrap">{item.id}</span> ·{' '}
                              {item.outcome === 'BER_RECYCLE' ? 'BER Recycle' : 'Direct Recycle'}
                            </span>
                            {item.isHazardous && <Pill tone="red">Hazardous</Pill>}
                          </div>
                        </div>
                      </div>
                      {summary && (
                        <div className="pt-2 border-t border-slate-100 text-[11.5px] text-[#64748B] tabular-nums leading-snug">
                          {summary}
                        </div>
                      )}
                    </div>
                  )
                })
              )}
            </div>

            {/* Desktop Table */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[12px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="px-3 py-2.5 w-11">
                      <input
                        type="checkbox"
                        checked={allPackSelected}
                        disabled={filteredPackable.length === 0}
                        onChange={toggleAllPack}
                        className="w-4 h-4 rounded border-slate-300"
                        aria-label="Select all unlocked items"
                      />
                    </th>
                    <th className="py-2.5">Item &amp; materials (kg)</th>
                    <th className="px-4 py-2.5 w-[96px] text-right">Total Wt.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[13.5px]">
                  {filteredPackable.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="py-12 text-center text-[13.5px] text-slate-500">
                        No unlocked items awaiting batch
                      </td>
                    </tr>
                  ) : (
                    filteredPackable.map((item) => {
                      const checked = selectedIds.includes(item.id)
                      const mw = item.materials || {
                        metalsKg: 0,
                        plasticsKg: 0,
                        pcbKg: 0,
                        batteriesKg: 0,
                        otherKg: 0,
                        otherNote: null,
                      }
                      return (
                        <tr
                          key={item.id}
                          onClick={() => toggleItem(item.id)}
                          className={`group cursor-pointer transition-colors ${
                            checked ? 'bg-blue-50/70' : 'hover:bg-slate-50/75'
                          }`}
                        >
                          <td
                            className="px-3 py-3 align-middle"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="checkbox"
                              aria-label={`Select ${item.id}`}
                              checked={checked}
                              onChange={() => toggleItem(item.id)}
                              className="w-4 h-4 rounded border-slate-300"
                            />
                          </td>
                          <td className="py-3 align-middle">
                            <div className="flex items-start gap-2.5">
                              <ItemThumbnail item={item} />
                              <div className="min-w-0">
                                <div className="flex items-center flex-wrap gap-1.5">
                                  <strong className="font-bold text-[#0F172A]">{item.model}</strong>
                                  {item.isHazardous && <Pill tone="red">Hazardous</Pill>}
                                  <span className="text-[12px] text-slate-600">
                                    {item.outcome === 'BER_RECYCLE'
                                      ? 'BER Recycle'
                                      : 'Direct Recycle'}
                                  </span>
                                </div>
                                <div className="flex gap-1 items-center text-[12px] tabular-nums text-slate-500">
                                  {item.id}
                                  <CopyIdButton value={item.id} label="Item ID" />
                                </div>
                                <div className="text-[12px] text-[#64748B] mt-1 flex flex-wrap gap-1.5">
                                  {materialBreakdown(mw)}
                                </div>
                                {mw.otherNote && (
                                  <div className="text-[12px] text-slate-500 mt-0.5">
                                    Other note: {mw.otherNote}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 align-middle text-right font-bold text-[#0F172A] tabular-nums">
                            {kg(sumMaterialWeights(mw))}
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {selectedIds.length > 0 && packingForm(false)}

          {/* Mobile sticky bar */}
          {selectedIds.length > 0 && (
            <div className="lg:hidden fixed z-30 bottom-[78px] inset-x-3 rounded-lg shadow-xl bg-[#111C33] text-white flex items-center justify-between p-3 text-[12.5px] font-semibold">
              <span className="tabular-nums">
                {selectedIds.length} item{selectedIds.length === 1 ? '' : 's'} ·{' '}
                {kg(totalBatchWeight)}
              </span>
              <button
                type="button"
                onClick={() => setPackingOpen(true)}
                className="rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] px-3.5 h-9 text-white font-semibold"
              >
                Create Batch
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="lg:bg-white lg:rounded-lg lg:border lg:border-slate-200/90 lg:shadow-[0_1px_3px_rgba(15,30,54,0.05)] lg:overflow-hidden">
          {batchHeader}
          <div className="max-lg:mb-3 lg:px-5 lg:py-3.5 lg:border-b lg:border-slate-100 flex flex-col lg:flex-row lg:flex-wrap lg:items-center lg:justify-between gap-2 lg:gap-2.5">
            <SearchBox
              value={histSearch}
              onChange={setHistSearch}
              placeholder="Search batch ID, recycler, receipt, or item ID"
              className="w-full lg:flex-1 lg:min-w-[220px] lg:max-w-[380px] max-lg:[&_input]:h-10 max-lg:[&_input]:rounded-xl max-lg:[&_input]:bg-white max-lg:[&_input]:border-slate-200"
            />
            <div
              className={`items-center justify-between lg:justify-end gap-3 max-lg:px-0.5 text-xs font-medium lg:font-normal ${
                histSearch.trim() ? 'flex' : 'hidden lg:flex'
              }`}
            >
              <span className="text-slate-500 lg:text-[#64748B] tabular-nums">
                Showing {filteredBatches.length}{' '}
                {tab === 'PENDING_ADMIN' ? 'pending' : 'confirmed'} batch
                {filteredBatches.length === 1 ? '' : 'es'}
              </span>
              {histSearch.trim() && (
                <button
                  type="button"
                  onClick={() => setHistSearch('')}
                  className="text-[#1D4ED8] hover:underline font-semibold"
                >
                  Clear search
                </button>
              )}
            </div>
          </div>

          <div className="lg:hidden space-y-2.5">
            {filteredBatches.length === 0 ? (
              <div className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,30,54,0.04)] py-10 text-center text-[12px] text-slate-500">
                No batches match this filter
              </div>
            ) : (
              filteredBatches.map(({ batch: b, totalWeightKg }) => (
                <div
                  key={b.id}
                  onClick={(e) => openFromRow(e, () => setOpenBatchId(b.id))}
                  className="group bg-white rounded-xl border border-slate-200/90 p-3.5 space-y-2.5 cursor-pointer shadow-[0_1px_2px_rgba(15,30,54,0.04)]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <button
                          type="button"
                          data-row-action
                          className="text-[13.5px] font-bold text-[#0F172A] group-hover:text-[#1D4ED8] tabular-nums shrink-0"
                        >
                          {b.id}
                        </button>
                        <Pill tone={b.status === 'CONFIRMED' ? 'emerald' : 'amber'}>
                          {b.status === 'CONFIRMED' ? 'Confirmed' : 'Pending Admin'}
                        </Pill>
                      </div>
                      <div className="text-[12px] text-[#64748B] truncate mt-0.5 tabular-nums">
                        {b.recyclerSnapshot?.name ?? 'Snapshot unavailable'} ·{' '}
                        {formatMYTShort(b.receipt.createdAt)} MYT
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 shrink-0 text-slate-400 group-hover:text-[#1D4ED8]" />
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[12px] tabular-nums">
                    <span className="text-[#64748B]">
                      {b.items.length} item{b.items.length === 1 ? '' : 's'} ·{' '}
                      <strong className="text-[#0F172A]">{kg(totalWeightKg)}</strong>
                    </span>
                    <span className="font-semibold text-slate-600">{b.receipt.id}</span>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="hidden lg:block overflow-x-auto">
            <table className="ap-history w-full text-left border-collapse min-w-[660px]">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[12px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-2.5 w-[132px]">Batch ID</th>
                  <th className="px-4 py-2.5">Authorized Recycler</th>
                  <th className="px-4 py-2.5 w-[156px]">Submitted (MYT)</th>
                  <th className="px-4 py-2.5 w-[156px]">Items / Weight</th>
                  <th className="px-4 py-2.5 w-[156px]">Receipt No.</th>
                  <th className="w-12" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[13.5px]">
                {filteredBatches.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-[13.5px] text-slate-500">
                      No batches match this filter.
                    </td>
                  </tr>
                ) : (
                  filteredBatches.map(({ batch: b, totalWeightKg }) => (
                    <tr
                      key={b.id}
                      onClick={(e) => openFromRow(e, () => setOpenBatchId(b.id))}
                      className="hover:bg-blue-50/40 cursor-pointer transition-colors group"
                    >
                      <td className="px-5 py-3.5 align-middle">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            data-row-action
                            className="font-bold text-[12.5px] text-[#0F172A] group-hover:text-[#1D4ED8] tabular-nums"
                          >
                            {b.id}
                          </button>
                          <CopyIdButton value={b.id} label="Batch ID" />
                        </div>
                      </td>
                      <td className="px-4 py-3.5 align-middle">
                        <div className="font-semibold text-[#0F172A]">
                          {b.recyclerSnapshot?.name ?? 'Snapshot unavailable'}
                        </div>
                        <div className="text-[12px] text-[#64748B] mt-0.5 tabular-nums">
                          {b.recyclerSnapshot?.id ?? '—'}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 align-middle text-[12.5px] text-[#475569] tabular-nums">
                        {formatMYTShort(b.receipt.createdAt)}
                      </td>
                      <td className="px-4 py-3.5 align-middle font-semibold text-[#0F172A] tabular-nums">
                        {b.items.length} item{b.items.length === 1 ? '' : 's'} ·{' '}
                        {kg(totalWeightKg)}
                      </td>
                      <td className="px-4 py-3.5 align-middle font-mono text-[12.5px] text-slate-700">
                        {b.receipt.id}
                      </td>
                      <td className="px-5 py-3.5 align-middle text-right">
                        <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#1D4ED8] group-hover:translate-x-0.5 transition-all ml-auto" />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {packingOpen && (
        <OverlaySheet
          title="Create Recycling Batch"
          dismissOnBackdrop={false}
          onRequestClose={() => setPackingOpen(false)}
        >
          {packingForm(true)}
        </OverlaySheet>
      )}

      {confirmOpen && (
        <ConfirmDialog
          title="Lock Recycling Batch & Generate Receipt?"
          tone="amber"
          icon={ShieldAlert}
          description="Permanently lock these items for handover to the selected recycler?"
          cancelLabel="Keep reviewing"
          confirmLabel="Lock Batch & Generate Receipt"
          confirmDisabled={pending || !lockConfirmed || !canSubmit}
          onCancel={() => {
            setConfirmOpen(false)
            setLockConfirmed(false)
          }}
          onConfirm={submitBatch}
        >
          <div className="space-y-3 text-left">
            <DialogSummaryCard
              title={recyclerName}
              count={<>{selectedIds.length} item{selectedIds.length === 1 ? '' : 's'}</>}
              metadata={<>{recyclerId} · {kg(totalBatchWeight)}</>}
            >
              {selectedIds.map(id => {
                const item = selectedItems.find(i => i.id === id)
                return (
                  <DialogSummaryRow key={id} label={item?.model || 'Model unavailable'} reference={id}
                    value={item?.actualWeightKg != null ? kg(item.actualWeightKg) : undefined} />
                )
              })}
            </DialogSummaryCard>
            <SortedWeights weights={materialTotals} total={totalBatchWeight} />
            {photoUrl && (
              <div className="rounded-lg border border-slate-200 overflow-hidden bg-slate-50 h-28">
                <HandoverPhotoPreview
                  photo={photoUrl}
                  batchId="CONFIRM BATCH"
                  recyclerName={recyclerName}
                />
              </div>
            )}
            <label className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[12px] text-amber-950 cursor-pointer">
              <input
                type="checkbox"
                checked={lockConfirmed}
                onChange={(e) => setLockConfirmed(e.target.checked)}
                className="mt-0.5 w-4 h-4 shrink-0"
              />
              <span>
                I confirm this handover photo, recycler snapshot, and 5-material totals are accurate.
                Locking this batch generates <strong>RCP-RB-xxx</strong> and cannot be undone.
              </span>
            </label>
          </div>
        </ConfirmDialog>
      )}

      {activeDrawerBatch && (
        <BatchDetailDrawer
          batch={activeDrawerBatch}
          auditLogs={data.auditLogs}
          accounts={data.accounts}
          onPreview={setLightboxMedia}
          onClose={() => setOpenBatchId('')}
        />
      )}

      {lightboxMedia && (
        <LightboxModal media={lightboxMedia} onClose={() => setLightboxMedia(null)} />
      )}
    </div>
  )
}
