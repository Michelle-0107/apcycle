import { useState } from 'react'
import { CheckCircle2, Plus, QrCode, Search, Trash2 } from 'lucide-react'
import { api } from '@/services'
import { useWorkspace } from '@/state/AppContext'
import { myt } from '@/lib/format'
import type { Audit, CatalogReward } from '@/types'
import { AdminBadge, EventPill } from '../components/AdminBadges'
import { AdminDrawer } from '../components/AdminDrawer'

export function RewardsLedger() {
  const { data, run, pending } = useWorkspace()
  const [tab, setTab] = useState<'catalog' | 'ledger'>('catalog')
  const [filter, setFilter] = useState<'All' | 'Low Stock'>('All')
  const [search, setSearch] = useState('')
  const [pickupCode, setPickupCode] = useState('')

  const [editModal, setEditModal] = useState<CatalogReward | null>(null)
  const [draftName, setDraftName] = useState('')
  const [draftCost, setDraftCost] = useState('20')
  const [draftStock, setDraftStock] = useState('10')

  const [ledgerRole, setLedgerRole] = useState<'ALL' | 'CAMPUS_USER' | 'STAFF'>('ALL')
  const [ledgerDrawer, setLedgerDrawer] = useState<Audit | null>(null)

  const openAdd = () => {
    setEditModal({ id: '', name: '', cost: 20, stock: 10 })
    setDraftName('')
    setDraftCost('20')
    setDraftStock('10')
  }

  const openEdit = (r: CatalogReward) => {
    setEditModal(r)
    setDraftName(r.name)
    setDraftCost(String(r.cost))
    setDraftStock(String(r.stock))
  }

  const lowStockCount = data.rewards.filter((r) => r.stock <= 5).length
  const filteredRewards = data.rewards.filter((r) => {
    if (filter === 'Low Stock' && r.stock > 5) return false
    const q = search.trim().toLowerCase()
    if (q && !`${r.id} ${r.name}`.toLowerCase().includes(q)) return false
    return true
  })

  const accById = (id?: string) => data.accounts.find((a) => a.id === id)
  const pointsLogs = data.auditLogs.filter((l) => l.delta !== undefined)
  const filteredLedger = pointsLogs.filter((l) => {
    if (ledgerRole === 'CAMPUS_USER' && accById(l.beneficiary)?.role !== 'CAMPUS_USER')
      return false
    if (
      ledgerRole === 'STAFF' &&
      !['COLLECTOR', 'TECHNICIAN'].includes(accById(l.beneficiary)?.role ?? '')
    )
      return false
    const q = search.trim().toLowerCase()
    if (q && !`${l.ref} ${l.action} ${l.detail} ${l.beneficiary ?? ''}`.toLowerCase().includes(q))
      return false
    return true
  })

  return (
    <div className="space-y-5 max-w-[1156px]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[22px] font-extrabold text-[#0F172A] tracking-tight">
          Rewards &amp; Ledger
        </h1>
        {tab === 'catalog' && (
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 px-4 py-[9px] rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[12.5px] font-semibold shadow-card transition-colors"
          >
            <Plus className="w-[15px] h-[15px]" />
            <span>Add Reward Item</span>
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1.5 border-b border-[#E2E8F0] pb-3">
        <button
          type="button"
          onClick={() => setTab('catalog')}
          className={`px-3.5 py-1.5 rounded-lg text-[12.5px] font-semibold transition-all ${
            tab === 'catalog'
              ? 'bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]'
              : 'text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] border border-transparent'
          }`}
        >
          Rewards Catalog
        </button>
        <button
          type="button"
          onClick={() => setTab('ledger')}
          className={`px-3.5 py-1.5 rounded-lg text-[12.5px] font-semibold transition-all ${
            tab === 'ledger'
              ? 'bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]'
              : 'text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] border border-transparent'
          }`}
        >
          Points History
        </button>
      </div>

      {tab === 'catalog' ? (
        <div className="space-y-4">
          {/* Admin QR Pickup Verification Card */}
          <section className="bg-white border border-[#E2E8F0] rounded-xl shadow-card p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-lg bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center shrink-0">
                  <QrCode className="w-[18px] h-[18px]" />
                </span>
                <div>
                  <h2 className="text-[14px] font-bold text-[#0F172A]">
                    Admin Pickup QR Verification
                  </h2>
                  <p className="text-[12px] text-[#64748B]">
                    Enter a student redemption code (e.g. RDM-00482) to confirm reward collection.
                  </p>
                </div>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  if (!pickupCode.trim()) return
                  run(async () => {
                    await api.admin.pickup({ id: pickupCode.trim() })
                    setPickupCode('')
                  }, `Pickup ${pickupCode.trim().toUpperCase()} verified & marked COLLECTED`)
                }}
                className="flex items-center gap-2 w-full sm:w-auto"
              >
                <input
                  type="text"
                  value={pickupCode}
                  onChange={(e) => setPickupCode(e.target.value)}
                  placeholder="RDM-00482"
                  className="h-9 px-3 rounded-lg border border-[#CBD5E1] text-[13px] font-medium text-[#0F172A] w-full sm:w-[170px] uppercase tabular-nums outline-none focus:border-[#1D4ED8]"
                />
                <button
                  type="submit"
                  disabled={pending || !pickupCode.trim()}
                  className="h-9 px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[12.5px] font-semibold whitespace-nowrap disabled:opacity-45"
                >
                  Verify Pickup
                </button>
              </form>
            </div>

            {data.pickups.length > 0 && (
              <div className="divide-y divide-[#F1F5F9] border-t border-[#F1F5F9] pt-2">
                {data.pickups.map((p) => (
                  <div
                    key={p.id}
                    className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-[13px]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-bold text-[#1D4ED8] tabular-nums">{p.id}</span>
                      <span className="text-[#0F172A] font-medium truncate">{p.name}</span>
                      <span className="text-[#64748B] text-[12px]">
                        ({accById(p.visitor)?.name ?? p.visitor})
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <AdminBadge value={p.status} />
                      {p.status === 'READY_FOR_PICKUP' && (
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() =>
                            run(
                              () => api.admin.pickup({ id: p.id }),
                              `${p.id} marked as COLLECTED`,
                            )
                          }
                          className="h-7 px-2.5 rounded-md bg-[#DCFCE7] hover:bg-[#BBF7D0] text-[#15803D] text-[11.5px] font-semibold inline-flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Confirm
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Catalog Table */}
          <section className="bg-white border border-[#E2E8F0] rounded-xl shadow-card overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1 bg-[#F1F5F9] p-1 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setFilter('All')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11.5px] font-semibold ${
                      filter === 'All'
                        ? 'bg-white text-[#0F172A] shadow-card'
                        : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    All
                    <span className="px-1.5 rounded-full text-[10.5px] font-bold tabular-nums bg-slate-200/80 text-slate-600">
                      {data.rewards.length}
                    </span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setFilter(filter === 'Low Stock' ? 'All' : 'Low Stock')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11.5px] font-semibold ${
                    filter === 'Low Stock'
                      ? 'bg-[#F97316] text-white border-[#F97316]'
                      : 'bg-[#FFF7ED] text-[#C2410C] border-[#FED7AA]'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      filter === 'Low Stock' ? 'bg-white' : 'bg-[#F97316]'
                    }`}
                  />
                  Low Stock
                  <span className="px-1.5 rounded-full text-[10.5px] font-bold tabular-nums bg-[#FFEDD5] text-[#9A3412]">
                    {lowStockCount}
                  </span>
                </button>
              </div>
              <div className="relative w-full sm:w-[220px]">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search rewards..."
                  className="w-full h-9 pl-9 pr-3 rounded-lg border border-[#E2E8F0] text-[12.5px] text-[#0F172A] outline-none"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11.5px] font-semibold text-[#64748B] uppercase">
                    <th className="px-5 py-3">Reward Item</th>
                    <th className="px-5 py-3 text-right">Points Cost</th>
                    <th className="px-5 py-3 text-right">Stock</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-[13.5px]">
                  {filteredRewards.map((r) => {
                    const low = r.stock <= 5
                    return (
                      <tr key={r.id} className="hover:bg-[#F8FAFC]">
                        <td className="px-5 py-3.5">
                          <div className="font-semibold text-[#0F172A]">{r.name}</div>
                          <div className="text-[11px] text-[#64748B] mt-0.5 tabular-nums">
                            {r.id}
                          </div>
                        </td>
                        <td className="px-5 py-3.5 text-right font-semibold tabular-nums text-[#0F172A]">
                          {r.cost} pts
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1.5 tabular-nums">
                            {low && (
                              <span className="px-1.5 py-0.5 rounded bg-[#FFF7ED] text-[#C2410C] text-[10.5px] font-bold">
                                Low
                              </span>
                            )}
                            <span
                              className={
                                low
                                  ? 'text-[#EA580C] font-bold'
                                  : 'text-[#0F172A] font-medium'
                              }
                            >
                              {r.stock}
                            </span>
                          </div>
                        </td>
                        <td className="px-5 py-3.5">
                          <AdminBadge
                            value={r.stock > 0 ? 'ACTIVE' : 'DEACTIVATED'}
                            label={r.stock > 0 ? 'Active' : 'Out of Stock'}
                          />
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openEdit(r)}
                              className="px-3.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F1F5F9] text-[#334155] text-[12px] font-semibold"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              disabled={pending}
                              aria-label={`Delete ${r.name}`}
                              onClick={() =>
                                run(
                                  () => api.admin.deleteReward({ id: r.id }),
                                  `Removed ${r.name}`,
                                )
                              }
                              className="p-1.5 rounded-lg border border-[#FECACA] text-[#B91C1C] hover:bg-[#FEF2F2]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : (
        /* TAB 2: POINTS HISTORY */
        <section className="bg-white border border-[#E2E8F0] rounded-xl shadow-card overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 bg-[#F1F5F9] p-1 rounded-lg">
              {(
                [
                  ['ALL', 'All Roles'],
                  ['CAMPUS_USER', 'Eco-Points'],
                  ['STAFF', 'Ops Points'],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setLedgerRole(k)}
                  className={`px-3 py-1 rounded-md text-[11.5px] font-semibold ${
                    ledgerRole === k
                      ? 'bg-white text-[#0F172A] shadow-card'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <div className="relative w-full sm:w-[220px]">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search ledger..."
                className="w-full h-9 pl-9 pr-3 rounded-lg border border-[#E2E8F0] text-[12.5px] text-[#0F172A] outline-none"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11.5px] font-semibold text-[#64748B] uppercase">
                  <th className="px-5 py-3">Time (MYT)</th>
                  <th className="px-4 py-3">Beneficiary</th>
                  <th className="px-4 py-3">Event</th>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-5 py-3 text-right">Delta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-[13.5px]">
                {filteredLedger.map((l, i) => (
                  <tr
                    key={l.at + l.ref + i}
                    onClick={() => setLedgerDrawer(l)}
                    className="hover:bg-[#F8FAFC] cursor-pointer"
                  >
                    <td className="px-5 py-3.5 text-[#475569] tabular-nums whitespace-nowrap">
                      {myt(l.at)}
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-[#0F172A]">
                      {accById(l.beneficiary)?.name ?? l.beneficiary ?? '—'}
                    </td>
                    <td className="px-4 py-3.5">
                      <EventPill action={l.action} />
                    </td>
                    <td className="px-4 py-3.5 font-medium text-[#1D4ED8] tabular-nums">
                      {l.ref}
                    </td>
                    <td
                      className={`px-5 py-3.5 text-right font-bold tabular-nums ${
                        (l.delta ?? 0) >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                      }`}
                    >
                      {(l.delta ?? 0) > 0 ? `+${l.delta}` : l.delta} pts
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Add / Edit Reward Drawer */}
      <AdminDrawer
        open={editModal !== null}
        onClose={() => setEditModal(null)}
        title={editModal?.id ? 'Edit Reward Item' : 'Add Reward Item'}
        subtitle={editModal?.id || 'Create a new Campus User Eco-Point reward'}
        footer={
          <>
            <button
              type="button"
              onClick={() => setEditModal(null)}
              className="h-[42px] px-4 rounded-[8px] border border-[#E2E8F0] bg-white text-[13.5px] font-semibold text-[#0F172A]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={pending || !draftName.trim()}
              onClick={() =>
                run(async () => {
                  await api.admin.saveReward({
                    reward: {
                      id: editModal?.id ?? '',
                      name: draftName.trim(),
                      cost: Math.max(1, parseInt(draftCost, 10) || 1),
                      stock: Math.max(0, parseInt(draftStock, 10) || 0),
                    },
                  })
                  setEditModal(null)
                }, 'Reward item saved')
              }
              className="h-[42px] px-5 rounded-[8px] bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13.5px] font-semibold disabled:opacity-50"
            >
              Save Reward
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="block text-[13px] font-bold text-[#0F172A] mb-1.5">
              Reward Name
            </label>
            <input
              type="text"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              placeholder="e.g. APCycle Bamboo Flask"
              className="w-full h-[42px] rounded-[8px] border border-[#64748B] px-3 text-[14px] text-[#0F172A]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[13px] font-bold text-[#0F172A] mb-1.5">
                Eco-Points Cost
              </label>
              <input
                type="number"
                min={1}
                value={draftCost}
                onChange={(e) => setDraftCost(e.target.value)}
                className="w-full h-[42px] rounded-[8px] border border-[#64748B] px-3 text-[14px] font-semibold text-[#0F172A] tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[13px] font-bold text-[#0F172A] mb-1.5">
                Stock Qty
              </label>
              <input
                type="number"
                min={0}
                value={draftStock}
                onChange={(e) => setDraftStock(e.target.value)}
                className="w-full h-[42px] rounded-[8px] border border-[#64748B] px-3 text-[14px] font-semibold text-[#0F172A] tabular-nums"
              />
            </div>
          </div>
        </div>
      </AdminDrawer>

      {/* Ledger Detail Drawer */}
      <AdminDrawer
        open={ledgerDrawer !== null}
        onClose={() => setLedgerDrawer(null)}
        title="Ledger Entry Detail"
        subtitle={ledgerDrawer?.ref}
        footer={
          <button
            type="button"
            onClick={() => setLedgerDrawer(null)}
            className="h-[42px] px-4 rounded-[8px] border border-[#E2E8F0] bg-white text-[13.5px] font-semibold text-[#0F172A]"
          >
            Close
          </button>
        }
      >
        {ledgerDrawer && (
          <dl className="divide-y divide-[#E2E8F0] rounded-[10px] border border-[#E2E8F0] bg-white text-[13.5px]">
            <div className="px-4 py-3 flex justify-between">
              <dt className="text-[#64748B]">Event</dt>
              <dd>
                <EventPill action={ledgerDrawer.action} />
              </dd>
            </div>
            <div className="px-4 py-3 flex justify-between">
              <dt className="text-[#64748B]">Beneficiary</dt>
              <dd className="font-semibold text-[#0F172A]">
                {accById(ledgerDrawer.beneficiary)?.name ?? ledgerDrawer.beneficiary ?? '—'}
              </dd>
            </div>
            <div className="px-4 py-3 flex justify-between">
              <dt className="text-[#64748B]">Points Delta</dt>
              <dd
                className={`font-bold tabular-nums ${
                  (ledgerDrawer.delta ?? 0) >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                }`}
              >
                {(ledgerDrawer.delta ?? 0) > 0 ? `+${ledgerDrawer.delta}` : ledgerDrawer.delta} pts
              </dd>
            </div>
            <div className="px-4 py-3 flex justify-between">
              <dt className="text-[#64748B]">Timestamp (MYT)</dt>
              <dd className="font-medium text-[#0F172A] tabular-nums">{myt(ledgerDrawer.at)}</dd>
            </div>
            <div className="px-4 py-3 space-y-1">
              <dt className="text-[#64748B]">Description</dt>
              <dd className="text-[#334155]">{ledgerDrawer.detail || ledgerDrawer.ref}</dd>
            </div>
          </dl>
        )}
      </AdminDrawer>
    </div>
  )
}
