import { useEffect, useMemo, useState } from 'react'
import {
  ArrowRightLeft,
  CheckSquare,
  Download,
  Lock,
  RotateCcw,
  Search,
  Square,
} from 'lucide-react'
import { api } from '@/services'
import { useWorkspace } from '@/state/AppContext'
import { myt } from '@/lib/format'
import type { Audit, Item, RecyclingBatch } from '@/types'
import { AdminBadge, AvatarCircle, EventPill, RoleLabel } from '../components/AdminBadges'
import { AdminDrawer } from '../components/AdminDrawer'
import { MATERIAL_META } from '../components/adminMetrics'
import type { AdminNavPayload } from './DashboardPage'

type OpsTab = 'Tech Workload' | '3rd-Party Batches' | 'Audit Logs'

export function Operations({
  initialTab,
  initialBatchId,
  go,
}: {
  initialTab?: OpsTab
  initialBatchId?: string
  go?: (page: string, payload?: AdminNavPayload) => void
}) {
  const { data, run, pending } = useWorkspace()
  const [tab, setTab] = useState<OpsTab>(initialTab ?? 'Tech Workload')
  const [holderFilter, setHolderFilter] = useState('ALL')
  const [stageFilter, setStageFilter] = useState('All')
  const [itemSearch, setItemSearch] = useState('')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [reassignOpen, setReassignOpen] = useState(false)
  const [reassignIds, setReassignIds] = useState<string[]>([])
  const [targetTechId, setTargetTechId] = useState('')
  const [reassignReason, setReassignReason] = useState('')

  const [batchDrawer, setBatchDrawer] = useState<RecyclingBatch | null>(null)
  const [verifiedCheck, setVerifiedCheck] = useState(false)

  const [auditSearch, setAuditSearch] = useState('')
  const [auditActorRole, setAuditActorRole] = useState('ALL')
  const [auditEvent, setAuditEvent] = useState('ALL')
  const [auditDrawer, setAuditDrawer] = useState<Audit | null>(null)

  useEffect(() => {
    if (initialTab) setTab(initialTab)
    if (initialBatchId) {
      const b = data.batches.find((x) => x.id === initialBatchId)
      if (b) {
        setBatchDrawer(b)
        setVerifiedCheck(false)
      }
    }
  }, [initialTab, initialBatchId, data.batches])

  const openTechItems = useMemo(
    () =>
      data.items.filter((i) =>
        ['INSPECTING', 'UNDER_REPAIR', 'AWAITING_BATCH'].includes(i.status),
      ),
    [data.items],
  )
  const activeTechs = data.accounts.filter((a) => a.role === 'TECHNICIAN' && a.status === 'ACTIVE')
  const allTechs = data.accounts.filter((a) => a.role === 'TECHNICIAN')
  const pendingBatchesCount = data.batches.filter((b) => b.status === 'PENDING_ADMIN').length
  const confirmedBatchesCount = data.batches.filter((b) => b.status === 'CONFIRMED').length

  const accById = (id: string | null) => data.accounts.find((a) => a.id === id)
  const accName = (id: string | null) =>
    id === 'SYSTEM' ? 'System' : accById(id)?.name ?? id ?? '—'

  const filteredItems = openTechItems.filter((i) => {
    if (holderFilter !== 'ALL' && i.ownerTechId !== holderFilter) return false
    if (stageFilter === 'Inspecting' && i.status !== 'INSPECTING') return false
    if (stageFilter === 'Under Repair' && i.status !== 'UNDER_REPAIR') return false
    if (stageFilter === 'Awaiting Batch' && i.status !== 'AWAITING_BATCH') return false
    const q = itemSearch.trim().toLowerCase()
    if (q && !`${i.id} ${i.model} ${i.category}`.toLowerCase().includes(q)) return false
    return true
  })

  const toggleItem = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    )
  }

  const openReassign = (ids: string[]) => {
    const eligible = ids.filter((id) => {
      const it = openTechItems.find((x) => x.id === id)
      return it && !it.batchId
    })
    if (!eligible.length) return
    setReassignIds(eligible)
    const firstOwner = openTechItems.find((x) => x.id === eligible[0])?.ownerTechId
    setTargetTechId(
      activeTechs.find((t) => t.id !== firstOwner)?.id ?? activeTechs[0]?.id ?? '',
    )
    setReassignOpen(true)
  }

  const batchItems = (b: RecyclingBatch): Item[] =>
    data.items.filter((i) => b.items.includes(i.id))

  const batchWeight = (b: RecyclingBatch) =>
    batchItems(b).reduce((s, i) => s + (i.actualWeightKg ?? 0), 0)

  const uniqueEvents = Array.from(new Set(data.auditLogs.map((l) => l.action))).sort()

  const filteredAudit = data.auditLogs.filter((l) => {
    if (auditEvent !== 'ALL' && l.action !== auditEvent) return false
    if (auditActorRole !== 'ALL') {
      const role = l.actor === 'SYSTEM' ? 'SYSTEM' : accById(l.actor)?.role ?? 'OTHER'
      if (role !== auditActorRole) return false
    }
    const q = auditSearch.trim().toLowerCase()
    if (q && !`${l.ref} ${l.action} ${l.detail} ${accName(l.actor)}`.toLowerCase().includes(q))
      return false
    return true
  })

  const groupedAudit: { label: string; rows: Audit[] }[] = []
  for (const row of filteredAudit) {
    const d = myt(row.at).slice(0, -5).trim()
    let g = groupedAudit.find((x) => x.label === d)
    if (!g) {
      g = { label: d, rows: [] }
      groupedAudit.push(g)
    }
    g.rows.push(row)
  }

  const exportCsv = () => {
    const header = ['Time (MYT)', 'Actor', 'Action', 'Ref', 'Detail']
    const lines = [
      header.join(','),
      ...filteredAudit.map((l) =>
        [myt(l.at), accName(l.actor), l.action, l.ref, l.detail]
          .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
          .join(','),
      ),
    ]
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'apcycle-audit-logs.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  const tabs: { name: OpsTab; badge: string | number }[] = [
    { name: 'Tech Workload', badge: openTechItems.length },
    {
      name: '3rd-Party Batches',
      badge: pendingBatchesCount > 0 ? `${pendingBatchesCount} pending` : data.batches.length,
    },
    { name: 'Audit Logs', badge: data.auditLogs.length },
  ]

  const eligibleSelected = selectedIds.filter((id) => {
    const it = openTechItems.find((x) => x.id === id)
    return it && !it.batchId
  })

  return (
    <div className="space-y-5 max-w-[1156px]">
      <h1 className="text-[24px] sm:text-[30px]/[38px] font-bold text-[#0F172A] tracking-[-0.02em]">
        Operations &amp; Audits
      </h1>

      <div role="tablist" className="inline-flex flex-wrap items-center gap-1 p-1 rounded-[10px] bg-[#F1F5F9] border border-[#E2E8F0]">
        {tabs.map((t) => {
          const active = tab === t.name
          return (
            <button
              key={t.name}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.name)}
              className={`px-4 py-2 rounded-[7px] text-[13px] font-semibold transition inline-flex items-center gap-2 whitespace-nowrap ${
                active
                  ? 'bg-white text-[#1D4ED8] border border-[#E2E8F0]'
                  : 'text-[#64748B] hover:text-[#0F172A] border border-transparent'
              }`}
            >
              <span>{t.name}</span>
              <span
                className={`px-1.5 py-0.5 rounded text-[11px] font-bold tabular-nums ${
                  active ? 'bg-[#DBEAFE] text-[#1D4ED8]' : 'bg-slate-200 text-slate-600'
                }`}
              >
                {t.badge}
              </span>
            </button>
          )
        })}
      </div>

      {/* TAB 1: TECH WORKLOAD */}
      {tab === 'Tech Workload' && (
        <section className="bg-white border border-[#E2E8F0] rounded-[14px] overflow-hidden">
          <div className="p-4 sm:px-5 sm:py-4 space-y-3 border-b border-[#E2E8F0]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5 text-[13px]">
                <span className="text-[#64748B] font-medium">Holder:</span>
                <select
                  value={holderFilter}
                  onChange={(e) => setHolderFilter(e.target.value)}
                  className="h-9 rounded-[8px] border border-[#E2E8F0] bg-white px-3 text-[13px] font-semibold text-[#0F172A] tabular-nums"
                >
                  <option value="ALL">All Technicians · {openTechItems.length} Open</option>
                  {allTechs.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ·{' '}
                      {openTechItems.filter((i) => i.ownerTechId === t.id).length} Open Items
                    </option>
                  ))}
                </select>
                <span className="text-[#64748B] tabular-nums">
                  · Active techs: <strong className="text-[#0F172A]">{activeTechs.length}</strong>
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {activeTechs.length > 1 ? (
                  <button
                    type="button"
                    disabled={eligibleSelected.length === 0}
                    onClick={() => openReassign(eligibleSelected)}
                    className="h-9 px-3.5 rounded-[8px] bg-[#DBEAFE] text-[#1D4ED8] text-[13px] font-semibold inline-flex items-center gap-1.5 tabular-nums disabled:opacity-45"
                  >
                    <ArrowRightLeft className="w-3.5 h-3.5" />
                    Reassign Selected ({eligibleSelected.length})
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => go?.('Accounts & Moderation')}
                    className="h-9 px-3.5 rounded-[8px] bg-[#FEF9C3] border border-[#FACC15] text-[#854D0E] text-[13px] font-semibold inline-flex items-center gap-1.5"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    Activate 2nd Tech to Reassign
                  </button>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {['All', 'Inspecting', 'Under Repair', 'Awaiting Batch'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStageFilter(st)}
                    className={`px-3 py-1.5 rounded-[8px] text-[12.5px] font-semibold transition ${
                      stageFilter === st
                        ? 'bg-[#DBEAFE] text-[#1D4ED8]'
                        : 'bg-[#F1F5F9] text-[#334155] hover:bg-slate-200'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
              <div className="relative w-full sm:w-[228px] shrink-0">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B] pointer-events-none" />
                <input
                  type="text"
                  value={itemSearch}
                  onChange={(e) => setItemSearch(e.target.value)}
                  placeholder="Search item ID or model..."
                  className="w-full h-9 pl-9 pr-3 rounded-[8px] border border-[#E2E8F0] bg-white text-[13px] text-[#0F172A] outline-none"
                />
              </div>
            </div>
          </div>

          {filteredItems.length === 0 ? (
            <div className="p-10 text-center text-[14px] text-[#64748B]">
              No open workbench items match this filter.
            </div>
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {filteredItems.map((item) => {
                const locked = Boolean(item.batchId)
                const checked = !locked && selectedIds.includes(item.id)
                const overdue =
                  item.slaDueAt !== null && Date.parse(item.slaDueAt) < Date.now()
                return (
                  <div
                    key={item.id}
                    className={`px-4 sm:px-5 py-3.5 flex flex-wrap items-center gap-3 text-[13.5px] transition ${
                      locked
                        ? 'bg-slate-50/70'
                        : checked
                          ? 'bg-blue-50/40'
                          : 'hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <button
                      type="button"
                      disabled={locked}
                      onClick={() => toggleItem(item.id)}
                      className={`shrink-0 ${
                        locked
                          ? 'text-slate-400 cursor-not-allowed'
                          : checked
                            ? 'text-[#1D4ED8]'
                            : 'text-[#94A3B8] hover:text-[#0F172A]'
                      }`}
                      aria-label={`Select ${item.id}`}
                    >
                      {locked ? (
                        <Lock className="w-4 h-4" />
                      ) : checked ? (
                        <CheckSquare className="w-4 h-4" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>
                    <span className="w-[100px] font-semibold text-[#1D4ED8] tabular-nums shrink-0">
                      {item.id}
                    </span>
                    <div className="flex-1 min-w-[160px] font-semibold text-[#0F172A] truncate">
                      {item.model}
                    </div>
                    <div className="shrink-0">
                      <AdminBadge value={item.status} />
                    </div>
                    <div className="w-[120px] text-[12.5px] font-medium shrink-0">
                      {item.isHazardous ? (
                        <span className="text-[#B91C1C] font-semibold">Hazardous</span>
                      ) : (
                        <span className="text-[#64748B]">{item.category}</span>
                      )}
                    </div>
                    <div
                      className={`w-[110px] text-[12.5px] font-medium tabular-nums shrink-0 ${
                        overdue ? 'text-[#B91C1C] font-bold' : 'text-[#475569]'
                      }`}
                    >
                      {locked ? (
                        <button
                          type="button"
                          onClick={() => {
                            const b = data.batches.find((x) => x.id === item.batchId)
                            if (b) {
                              setTab('3rd-Party Batches')
                              setBatchDrawer(b)
                              setVerifiedCheck(false)
                            }
                          }}
                          className="text-[#1D4ED8] hover:underline font-semibold"
                        >
                          {item.batchId}
                        </button>
                      ) : overdue ? (
                        'SLA Overdue'
                      ) : (
                        accName(item.ownerTechId)
                      )}
                    </div>
                    <div className="w-[90px] text-right shrink-0">
                      {locked ? (
                        <span className="text-[12px] font-medium text-[#94A3B8]">Locked</span>
                      ) : activeTechs.length > 1 ? (
                        <button
                          type="button"
                          onClick={() => openReassign([item.id])}
                          className="text-[13px] font-semibold text-[#1D4ED8] hover:underline"
                        >
                          Reassign ›
                        </button>
                      ) : (
                        <span className="text-[12px] text-[#64748B]">Single tech</span>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 2: 3RD-PARTY BATCHES (v1.2: NO Sale Amount, NO Return Batch, sole Confirm Recycle) */}
      {tab === '3rd-Party Batches' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-white border border-[#E2E8F0] rounded-[12px] p-4">
              <div className="text-[12px] font-medium text-[#64748B]">Pending Review</div>
              <div className="text-[24px] font-bold text-[#0F172A] tabular-nums mt-0.5">
                {pendingBatchesCount}
              </div>
            </div>
            <div className="bg-white border border-[#E2E8F0] rounded-[12px] p-4">
              <div className="text-[12px] font-medium text-[#64748B]">Confirmed</div>
              <div className="text-[24px] font-bold text-[#0F172A] tabular-nums mt-0.5">
                {confirmedBatchesCount}
              </div>
            </div>
            <div className="bg-white border border-[#E2E8F0] rounded-[12px] p-4">
              <div className="text-[12px] font-medium text-[#64748B]">Total Batch Weight</div>
              <div className="text-[24px] font-bold text-[#0F172A] tabular-nums mt-0.5">
                {data.batches.reduce((s, b) => s + batchWeight(b), 0).toFixed(2)} kg
              </div>
            </div>
          </div>

          <section className="bg-white border border-[#E2E8F0] rounded-[12px] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[12px] font-semibold text-[#475569]">
                    <th className="py-3 px-6">Batch ID</th>
                    <th className="py-3 px-4">Recycler</th>
                    <th className="py-3 px-4">Items</th>
                    <th className="py-3 px-4">Auto Weight</th>
                    <th className="py-3 px-4">E-Receipt</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-6 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-[13.5px]">
                  {data.batches.map((b) => (
                    <tr key={b.id} className="hover:bg-[#F8FAFC] transition">
                      <td className="py-4 px-6 font-bold text-[#0F172A] tabular-nums">{b.id}</td>
                      <td className="py-4 px-4 text-[#334155]">
                        {b.recyclerSnapshot?.name ||
                          data.settings.recyclers.find((r) => r.id === b.recyclerId)?.name ||
                          b.recyclerId}
                      </td>
                      <td className="py-4 px-4 tabular-nums">{b.items.length}</td>
                      <td className="py-4 px-4 font-semibold text-[#0F172A] tabular-nums">
                        {batchWeight(b).toFixed(2)} kg
                      </td>
                      <td className="py-4 px-4 font-medium text-[#1D4ED8] tabular-nums">
                        {b.receipt.id}
                      </td>
                      <td className="py-4 px-4">
                        <AdminBadge value={b.status} />
                      </td>
                      <td className="py-4 px-6 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setBatchDrawer(b)
                            setVerifiedCheck(false)
                          }}
                          className={`h-9 px-3.5 rounded-[8px] text-[13px] font-semibold ${
                            b.status === 'PENDING_ADMIN'
                              ? 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-white'
                              : 'border border-[#E2E8F0] bg-white hover:bg-[#F1F5F9] text-[#0F172A]'
                          }`}
                        >
                          {b.status === 'PENDING_ADMIN' ? 'Review Batch' : 'View Details'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: AUDIT LOGS */}
      {tab === 'Audit Logs' && (
        <section className="bg-white border border-[#E2E8F0] rounded-[12px] overflow-hidden">
          <div className="p-4 sm:px-6 border-b border-[#E2E8F0] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-[16px] font-bold text-[#0F172A]">Audit Logs</h2>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[6px] bg-[#F1F5F9] border border-[#E2E8F0] text-[11.5px] font-semibold text-[#64748B]">
                  <Lock className="w-3 h-3" />
                  Immutable · Read-Only
                </span>
              </div>
              <button
                type="button"
                onClick={exportCsv}
                className="h-8 px-3 rounded-[8px] border border-[#E2E8F0] bg-white hover:bg-[#F1F5F9] text-[12px] font-semibold text-[#0F172A] inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B]" />
                <input
                  type="text"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="Search Record ID, Item ID, or Name"
                  className="w-full h-9 pl-9 pr-3 rounded-[8px] border border-[#E2E8F0] text-[13px] text-[#0F172A] outline-none"
                />
              </div>
              <select
                value={auditActorRole}
                onChange={(e) => setAuditActorRole(e.target.value)}
                className="h-9 px-2.5 rounded-[8px] border border-[#E2E8F0] bg-white text-[12.5px] text-[#0F172A]"
              >
                <option value="ALL">Actor: All</option>
                <option value="ADMIN">Admin</option>
                <option value="TECHNICIAN">Technician</option>
                <option value="COLLECTOR">Collector</option>
                <option value="SYSTEM">System</option>
              </select>
              <select
                value={auditEvent}
                onChange={(e) => setAuditEvent(e.target.value)}
                className="h-9 px-2.5 rounded-[8px] border border-[#E2E8F0] bg-white text-[12.5px] text-[#0F172A]"
              >
                <option value="ALL">Event: All</option>
                {uniqueEvents.map((ev) => (
                  <option key={ev} value={ev}>
                    {ev.replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  setAuditSearch('')
                  setAuditActorRole('ALL')
                  setAuditEvent('ALL')
                }}
                className="h-9 px-3 rounded-[8px] border border-[#E2E8F0] bg-white hover:bg-[#F1F5F9] text-[12.5px] font-semibold text-[#0F172A] inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11.5px] font-bold text-[#64748B] uppercase">
                  <th className="py-3 px-6">Time (MYT)</th>
                  <th className="py-3 px-4">Actor</th>
                  <th className="py-3 px-4">Event</th>
                  <th className="py-3 px-4">Activity</th>
                  <th className="py-3 px-6 text-right">Record ID</th>
                </tr>
              </thead>
              <tbody className="text-[13.5px]">
                {groupedAudit.map((g) => (
                  <GroupRows key={g.label} label={g.label} rows={g.rows} accById={accById} accName={accName} onSelect={setAuditDrawer} />
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Reassign Custody Drawer */}
      <AdminDrawer
        open={reassignOpen}
        onClose={() => setReassignOpen(false)}
        title="Reassign Technician Custody"
        subtitle={`Transferring ${reassignIds.length} eligible item(s)`}
        footer={
          <>
            <button
              type="button"
              onClick={() => setReassignOpen(false)}
              className="h-[42px] px-4 rounded-[8px] border border-[#E2E8F0] bg-white text-[13.5px] font-semibold text-[#0F172A]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={pending || !targetTechId || !reassignReason.trim()}
              onClick={() =>
                run(async () => {
                  await api.admin.reassign({
                    ids: reassignIds,
                    targetType: 'ITEM',
                    techId: targetTechId,
                    reason: reassignReason.trim(),
                  })
                  setSelectedIds([])
                  setReassignReason('')
                  setReassignOpen(false)
                }, `Reassigned ${reassignIds.length} item(s)`)
              }
              className="h-[42px] px-5 rounded-[8px] bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13.5px] font-semibold disabled:opacity-50"
            >
              Confirm Reassignment
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <div className="text-[13px] font-bold text-[#0F172A] mb-1.5 tabular-nums">
              Eligible Items ({reassignIds.length})
            </div>
            <div className="flex flex-wrap gap-1.5 p-3 rounded-[10px] bg-[#F8FAFC] border border-[#E2E8F0]">
              {reassignIds.map((id) => (
                <span
                  key={id}
                  className="px-2 py-0.5 rounded bg-white border border-[#E2E8F0] text-[12px] font-semibold text-[#0F172A] tabular-nums"
                >
                  {id}
                </span>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-[13px] font-bold text-[#0F172A] mb-1.5">
              Receiving Unified Technician
            </label>
            <select
              value={targetTechId}
              onChange={(e) => setTargetTechId(e.target.value)}
              className="w-full h-[44px] rounded-[8px] border border-[#64748B] bg-white px-3 text-[14px] text-[#0F172A]"
            >
              {activeTechs.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.id})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[13px] font-bold text-[#0F172A] mb-1.5">
              Mandatory Reason <span className="text-red-600">*</span>
            </label>
            <textarea
              rows={2}
              value={reassignReason}
              onChange={(e) => setReassignReason(e.target.value)}
              placeholder="Explain why custody is being reassigned..."
              className="w-full rounded-[8px] border border-[#64748B] bg-white px-3 py-2 text-[13px] text-[#0F172A]"
            />
          </div>
        </div>
      </AdminDrawer>

      {/* Batch Detail Drawer (v1.2: sole Confirm Recycle action, 5 materials, E-Receipt) */}
      <AdminDrawer
        open={batchDrawer !== null}
        onClose={() => setBatchDrawer(null)}
        title="3rd-Party Batch Confirmation"
        subtitle={batchDrawer?.id}
        badge={batchDrawer ? <AdminBadge value={batchDrawer.status} /> : undefined}
        footer={
          batchDrawer?.status === 'PENDING_ADMIN' ? (
            <>
              <button
                type="button"
                onClick={() => setBatchDrawer(null)}
                className="h-[42px] px-4 rounded-[8px] border border-[#E2E8F0] bg-white text-[13.5px] font-semibold text-[#0F172A]"
              >
                Close
              </button>
              <button
                type="button"
                disabled={pending || !verifiedCheck || data.me.id === batchDrawer.techId}
                onClick={() =>
                  run(async () => {
                    await api.admin.confirm({ id: batchDrawer.id })
                    setBatchDrawer(null)
                  }, `Batch ${batchDrawer.id} confirmed & locked as RECYCLED`)
                }
                className="h-[42px] px-5 rounded-[8px] bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13.5px] font-semibold disabled:opacity-45"
              >
                Confirm Recycle
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setBatchDrawer(null)}
              className="h-[42px] px-4 rounded-[8px] border border-[#E2E8F0] bg-white text-[13.5px] font-semibold text-[#0F172A]"
            >
              Close
            </button>
          )
        }
      >
        {batchDrawer && (() => {
          const items = batchItems(batchDrawer)
          const totalW = batchWeight(batchDrawer)
          const matTotals = { metalsKg: 0, pcbKg: 0, plasticsKg: 0, batteriesKg: 0, otherKg: 0 }
          for (const it of items) {
            if (!it.materials) continue
            matTotals.metalsKg += it.materials.metalsKg
            matTotals.pcbKg += it.materials.pcbKg
            matTotals.plasticsKg += it.materials.plasticsKg
            matTotals.batteriesKg += it.materials.batteriesKg
            matTotals.otherKg += it.materials.otherKg
          }
          return (
            <div className="space-y-4">
              <div className="rounded-[10px] bg-[#F8FAFC] border border-[#E2E8F0] p-4 grid grid-cols-2 gap-3 text-[13px]">
                <div>
                  <div className="text-[11.5px] text-[#64748B]">Recycler</div>
                  <div className="font-bold text-[#0F172A] mt-0.5">
                    {batchDrawer.recyclerSnapshot?.name ||
                      data.settings.recyclers.find((r) => r.id === batchDrawer.recyclerId)?.name ||
                      batchDrawer.recyclerId}
                  </div>
                </div>
                <div>
                  <div className="text-[11.5px] text-[#64748B]">Submitted by</div>
                  <div className="font-semibold text-[#0F172A] mt-0.5">
                    {accName(batchDrawer.techId)}
                  </div>
                </div>
                <div>
                  <div className="text-[11.5px] text-[#64748B]">E-Receipt</div>
                  <div className="font-bold text-[#1D4ED8] mt-0.5 tabular-nums">
                    {batchDrawer.receipt.id}
                  </div>
                </div>
                <div>
                  <div className="text-[11.5px] text-[#64748B]">Created (MYT)</div>
                  <div className="font-medium text-[#0F172A] mt-0.5 tabular-nums">
                    {myt(batchDrawer.receipt.createdAt)}
                  </div>
                </div>
              </div>

              <div className="rounded-[10px] border border-[#E2E8F0] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-[12px] text-[#64748B]">Total Auto-Summed Weight</div>
                    <div className="text-[22px] font-bold text-[#0F172A] tabular-nums">
                      {totalW.toFixed(2)} kg
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#F1F5F9] border border-[#E2E8F0] text-[11.5px] font-semibold text-[#64748B]">
                    <Lock className="w-3 h-3" />
                    5-Material Split
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#E2E8F0]">
                  {MATERIAL_META.map((m) => (
                    <div
                      key={m.key}
                      className="flex justify-between px-2.5 py-1.5 rounded bg-[#F8FAFC] text-[12.5px]"
                    >
                      <span className="text-[#64748B]">{m.name}</span>
                      <span className="font-bold text-[#0F172A] tabular-nums">
                        {matTotals[m.key].toFixed(2)} kg
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-2">
                <div className="text-[12.5px] font-bold text-[#0F172A]">
                  Linked Items ({items.length})
                </div>
                {items.map((it) => (
                  <div
                    key={it.id}
                    className="flex items-center justify-between text-[12.5px] bg-white border border-[#E2E8F0] rounded-md px-3 py-2"
                  >
                    <span className="font-semibold text-[#0F172A] tabular-nums">
                      {it.id} · {it.model}
                    </span>
                    <span className="text-[#475569] tabular-nums">
                      {(it.actualWeightKg ?? 0).toFixed(2)} kg
                    </span>
                  </div>
                ))}
              </div>

              <div className="rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] p-3 flex items-center gap-3">
                <img
                  src={batchDrawer.handoverPhoto}
                  alt={`Handover proof ${batchDrawer.id}`}
                  className="w-16 h-12 rounded-md border border-[#E2E8F0] object-cover bg-white shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-[13px] font-bold text-[#0F172A] truncate">
                    {batchDrawer.receipt.id} · Handover Proof Attached
                  </div>
                  <div className="text-[11.5px] text-[#64748B]">
                    Verified stamp: {batchDrawer.receipt.stamp}
                  </div>
                </div>
              </div>

              {batchDrawer.status === 'CONFIRMED' ? (
                <div className="rounded-[10px] bg-[#DCFCE7] border border-[#86EFAC] p-4 text-[13px] text-[#15803D]">
                  <strong>Confirmed &amp; Locked:</strong> All linked items have transitioned to
                  RECYCLED.
                </div>
              ) : (
                <label className="flex items-start gap-2.5 p-3.5 rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={verifiedCheck}
                    onChange={(e) => setVerifiedCheck(e.target.checked)}
                    className="mt-0.5 w-4 h-4"
                  />
                  <span className="text-[12.5px] font-medium text-[#0F172A]">
                    I verified the handover photo, E-Receipt ({batchDrawer.receipt.id}), and
                    5-material weight totals.
                  </span>
                </label>
              )}
            </div>
          )
        })()}
      </AdminDrawer>

      {/* Audit Detail Drawer */}
      <AdminDrawer
        open={auditDrawer !== null}
        onClose={() => setAuditDrawer(null)}
        title="Audit Log Detail"
        subtitle={auditDrawer?.ref}
        footer={
          <button
            type="button"
            onClick={() => setAuditDrawer(null)}
            className="h-[42px] px-4 rounded-[8px] border border-[#E2E8F0] bg-white text-[13.5px] font-semibold text-[#0F172A]"
          >
            Close
          </button>
        }
      >
        {auditDrawer && (
          <div className="space-y-4">
            <div className="rounded-[10px] bg-[#F8FAFC] border border-[#E2E8F0] p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <EventPill action={auditDrawer.action} />
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#64748B]">
                  <Lock className="w-3 h-3" />
                  Immutable
                </span>
              </div>
              <div className="text-[13.5px] font-bold text-[#0F172A] tabular-nums">
                {myt(auditDrawer.at)}
              </div>
              <div className="text-[12.5px] text-[#64748B] tabular-nums">
                Record ID: <strong className="text-[#1D4ED8]">{auditDrawer.ref}</strong>
              </div>
            </div>
            <div className="rounded-[10px] border border-[#E2E8F0] p-4 space-y-2 text-[13px]">
              <div className="flex justify-between gap-2">
                <span className="text-[#64748B]">Actor</span>
                <span className="font-semibold text-[#0F172A]">{accName(auditDrawer.actor)}</span>
              </div>
              {auditDrawer.beneficiary && (
                <div className="flex justify-between gap-2 pt-2 border-t border-[#E2E8F0]">
                  <span className="text-[#64748B]">Beneficiary</span>
                  <span className="font-semibold text-[#0F172A]">
                    {accName(auditDrawer.beneficiary)}
                  </span>
                </div>
              )}
              {auditDrawer.delta !== undefined && (
                <div className="flex justify-between gap-2 pt-2 border-t border-[#E2E8F0]">
                  <span className="text-[#64748B]">Points Delta</span>
                  <span className="font-bold text-[#0F172A] tabular-nums">
                    {auditDrawer.delta > 0 ? '+' : ''}
                    {auditDrawer.delta} pts
                  </span>
                </div>
              )}
            </div>
            <div className="rounded-[10px] border border-[#E2E8F0] p-4 text-[13px] text-[#334155] leading-relaxed">
              {auditDrawer.detail || 'No additional description recorded.'}
            </div>
          </div>
        )}
      </AdminDrawer>
    </div>
  )
}

function GroupRows({
  label,
  rows,
  accById,
  accName,
  onSelect,
}: {
  label: string
  rows: Audit[]
  accById: (id: string | null) => { role: string } | undefined
  accName: (id: string | null) => string
  onSelect: (r: Audit) => void
}) {
  return (
    <>
      <tr className="bg-slate-50 border-y border-[#E2E8F0]">
        <td colSpan={5} className="py-2 px-6 text-[12px] font-bold text-[#64748B]">
          {label}
        </td>
      </tr>
      {rows.map((r, i) => {
        const actorObj = accById(r.actor)
        const role = r.actor === 'SYSTEM' ? 'SYSTEM' : actorObj?.role ?? 'SYSTEM'
        return (
          <tr
            key={r.at + r.ref + i}
            onClick={() => onSelect(r)}
            className="border-b border-[#E2E8F0] last:border-b-0 hover:bg-blue-50/40 cursor-pointer"
          >
            <td className="py-3.5 px-6 tabular-nums whitespace-nowrap text-[#334155]">
              {myt(r.at).slice(-5)}
            </td>
            <td className="py-3.5 px-4">
              <div className="flex items-center gap-2.5">
                <AvatarCircle name={accName(r.actor)} role={role} />
                <div>
                  <div className="font-semibold text-[#0F172A]">{accName(r.actor)}</div>
                  <div className="text-[11.5px] text-[#64748B]">
                    {r.actor === 'SYSTEM' ? 'Automated' : RoleLabel(role as 'ADMIN')}
                  </div>
                </div>
              </div>
            </td>
            <td className="py-3.5 px-4 whitespace-nowrap">
              <EventPill action={r.action} />
            </td>
            <td className="py-3.5 px-4 text-[#334155]">{r.detail || r.ref}</td>
            <td className="py-3.5 px-6 text-right whitespace-nowrap">
              <span className="px-2.5 py-0.5 rounded-[6px] bg-[#DBEAFE] text-[#1D4ED8] text-[12px] font-bold tabular-nums">
                {r.ref}
              </span>
            </td>
          </tr>
        )
      })}
    </>
  )
}
