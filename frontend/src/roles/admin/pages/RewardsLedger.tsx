import { BoundedSelect } from '@/shared/components/BoundedSelect'
import { useEffect, useState } from 'react'
import { Plus, Search, Trash2, Ticket, X } from 'lucide-react'
import { api } from '@/services'
import { useWorkspace } from '@/state/AppContext'
import { myt, rm } from '@/lib/format'
import { rewardCategories, type Audit, type CatalogReward } from '@/types'
import { AdminBadge, EventPill } from '../components/AdminBadges'
import { AdminDrawer } from '../components/AdminDrawer'
import { REWARD_LABELS, ledgerReference, formatEventLabel, humanizeUiEnums } from '@/shared/components/formatLabels'

type LedgerRow = Omit<Audit, 'actor'>

export function RewardsLedger({
  initialTab,
  initialLedgerRole,
  initialUserId,
  initialSearch,
}: {
  initialTab?: 'catalog' | 'ledger' | 'payouts'
  initialLedgerRole?: 'ALL' | 'CAMPUS_USER' | 'STAFF'
  initialUserId?: string
  initialSearch?: string
} = {}) {
  const { data, run, pending } = useWorkspace()
  const [tab, setTab] = useState<'catalog' | 'ledger' | 'payouts'>(initialTab ?? 'catalog')
  const [filter, setFilter] = useState<'All' | 'Low Stock' | 'Inactive'>('All')
  const [search, setSearch] = useState(initialSearch ?? '')

  const [editModal, setEditModal] = useState<CatalogReward | null>(null)
  const [draftName, setDraftName] = useState('')
  const [draftCategory, setDraftCategory] = useState<CatalogReward['category']>('DIGITAL_VOUCHER')
  const [draftCost, setDraftCost] = useState('200')
  const [draftStock, setDraftStock] = useState('25')
  const [draftValidity, setDraftValidity] = useState('30')
  const [draftActive, setDraftActive] = useState(true)

  const [ledgerRole, setLedgerRole] = useState<'ALL' | 'CAMPUS_USER' | 'STAFF'>(
    initialLedgerRole ?? 'ALL',
  )
  const [userFilter, setUserFilter] = useState<string | null>(initialUserId ?? null)
  const [ledgerDrawer, setLedgerDrawer] = useState<LedgerRow | null>(null)

  useEffect(() => {
    if (initialTab) setTab(initialTab)
    if (initialLedgerRole) setLedgerRole(initialLedgerRole)
    if (initialUserId !== undefined) setUserFilter(initialUserId || null)
    if (initialSearch !== undefined) setSearch(initialSearch)
  }, [initialTab, initialLedgerRole, initialUserId, initialSearch])

  const openAdd = () => {
    setEditModal({
      id: '',
      version: 0,
      name: '',
      cost: 200,
      stock: 25,
      category: 'DIGITAL_VOUCHER',
      validityDays: 30,
      isActive: true,
    })
    setDraftName('')
    setDraftCategory('DIGITAL_VOUCHER')
    setDraftCost('200')
    setDraftStock('25')
    setDraftValidity('30')
    setDraftActive(true)
  }

  const openEdit = (r: CatalogReward) => {
    setEditModal(r)
    setDraftName(r.name)
    setDraftCategory(r.category)
    setDraftCost(String(r.cost))
    setDraftStock('0')
    setDraftValidity(String(r.validityDays))
    setDraftActive(r.isActive)
  }

  const editing = Boolean(editModal?.id)
  const currentStock = editModal?.stock ?? 0
  const adjustment = /^[+-]?\d+$/.test(draftStock) ? Number(draftStock) : NaN
  const newStock = Math.max(0, currentStock + adjustment)
  const validAdjustment = Number.isSafeInteger(adjustment) && Number.isSafeInteger(newStock)
  const stepStock = (step: number) => {
    const total = validAdjustment ? newStock : currentStock
    setDraftStock(String(Math.max(0, total + step) - currentStock))
  }

  const lowStockCount = data.rewards.filter((r) => r.isActive && r.stock <= 5).length
  const filteredRewards = data.rewards.filter((r) => {
    if (filter === 'Low Stock' && !(r.isActive && r.stock <= 5)) return false
    if (filter === 'Inactive' && r.isActive) return false
    const q = search.trim().toLowerCase()
    if (q && !`${r.id} ${r.name} ${REWARD_LABELS[r.category]}`.toLowerCase().includes(q)) return false
    return true
  })

  const accById = (id?: string) => data.accounts.find((a) => a.id === id)
  const filteredUserAccount = userFilter ? accById(userFilter) : undefined
  const pointsLogs: LedgerRow[] = [
    ...data.auditLogs.filter((l) => l.delta !== undefined && accById(l.beneficiary)?.role === 'CAMPUS_USER'),
    ...data.opsLedger.map((l) => ({
      id: l.id,
      at: l.at,
      action: l.type,
      beneficiary: l.userId,
      ref: ledgerReference(l, accById(l.userId)?.accountCode),
      detail: [l.dimension === 'STAFF_OPS_POINTS' ? 'Ops Points' : 'Deposit Stake', l.note].join(' · '),
      delta: l.creditAccount === l.dimension ? l.amount : -l.amount,
    })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
  const filteredLedger = pointsLogs.filter((l) => {
    if (userFilter && l.beneficiary !== userFilter) return false
    if (ledgerRole === 'CAMPUS_USER' && accById(l.beneficiary)?.role !== 'CAMPUS_USER')
      return false
    if (
      ledgerRole === 'STAFF' &&
      !['COLLECTOR', 'TECHNICIAN'].includes(accById(l.beneficiary)?.role ?? '')
    )
      return false
    const q = search.trim().toLowerCase()
    const hay = `${l.ref} ${formatEventLabel(l.action)} ${humanizeUiEnums(l.detail)} ${accById(l.beneficiary)?.accountCode ?? ''} ${accById(l.beneficiary)?.name ?? ''}`.toLowerCase()
    if (q && !hay.includes(q)) return false
    return true
  })

  const filteredPayouts = data.payouts.filter((p) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    return `${p.id} ${accById(p.userId)?.accountCode ?? ''} ${accById(p.userId)?.name ?? ''}`.toLowerCase().includes(q)
  })

  return (
    <div className="max-lg:pb-14 space-y-5 max-w-[1156px]">
      <div className="flex items-center justify-between gap-2 lg:flex-wrap lg:gap-3">
        <div>
          <h1 className="text-[22px] font-extrabold text-[#0F172A] tracking-tight">
            Rewards &amp; Ledger
          </h1>
        </div>
        {tab === 'catalog' && (
          <button
            type="button"
            onClick={openAdd}
            aria-label="Add Digital Voucher"
            className="max-lg:h-8 max-lg:px-2.5 max-lg:py-0 max-lg:text-xs shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 px-4 py-[9px] rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[12.5px] font-semibold shadow-card transition-colors"
          >
            <Plus className="w-[15px] h-[15px]" />
            <span>Add <span className="max-lg:hidden">Digital </span>Voucher</span>
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="max-lg:w-full max-lg:gap-1 flex items-center gap-1.5 border-b border-[#E2E8F0] pb-3">
        {(
          [
            ['catalog', 'Digital Voucher Catalog'],
            ['ledger', 'Points Ledger'],
            ['payouts', `Staff Payouts`],
          ] as const
        ).map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            aria-label={lbl}
            aria-pressed={tab === k}
            onClick={() => setTab(k)}
            className={`whitespace-nowrap max-sm:px-2 max-sm:text-xs max-lg:grow px-3.5 py-1.5 rounded-lg text-[12.5px] font-semibold transition-all ${
              tab === k
                ? 'bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]'
                : 'text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] border border-transparent'
            }`}
          >
            {k === 'catalog' ? <><span className="max-sm:hidden">Digital Voucher </span>Catalog</> : lbl}
          </button>
        ))}
      </div>

      {tab === 'catalog' ? (
        <section className="max-lg:border-0 max-lg:bg-transparent max-lg:overflow-visible max-lg:shadow-none max-lg:space-y-2.5 bg-white border border-[#E2E8F0] rounded-xl shadow-card overflow-hidden">
          <div className="max-lg:p-0 max-lg:border-0 max-lg:gap-2 px-5 py-3.5 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
            <div className="max-sm:w-full sm:max-lg:flex-1 flex items-center gap-2">
              <div className="max-lg:grid max-lg:grid-cols-3 max-lg:w-full max-lg:bg-slate-200/70 max-lg:rounded-xl whitespace-nowrap flex items-center gap-1 bg-[#F1F5F9] p-1 rounded-lg">
                {(['All', 'Low Stock', 'Inactive'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    aria-pressed={filter === f}
                    onClick={() => setFilter(f)}
                    className={`max-lg:whitespace-nowrap max-lg:text-[12px] max-lg:px-1.5 max-lg:justify-center max-lg:rounded-lg max-lg:gap-1 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11.5px] font-semibold ${
                      filter === f
                        ? 'max-lg:shadow-sm bg-white text-[#0F172A] shadow-card'
                        : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    {f}
                    {f === 'Low Stock' && (
                      <span className="px-1.5 rounded-full text-[10.5px] font-bold tabular-nums bg-[#FFEDD5] text-[#9A3412]">
                        {lowStockCount}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>
            <div className="max-sm:order-first relative w-full sm:w-[220px]">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search vouchers..."
                className="max-lg:bg-white max-lg:h-10 max-lg:rounded-xl w-full h-9 pl-9 pr-3 rounded-lg border border-[#E2E8F0] text-[12.5px] text-[#0F172A] outline-none"
              />
            </div>
          </div>

          <div className="lg:overflow-x-auto">
            <table className="max-lg:block max-lg:min-w-0 max-lg:[&_td]:h-auto max-lg:[&_td]:border-0 max-lg:[&_td]:p-0 max-lg:[&_td]:text-[13px] w-full text-left border-collapse">
              <thead className="max-lg:sr-only">
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11.5px] font-semibold text-[#64748B] uppercase">
                  <th className="px-5 py-3">Voucher / Pass</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3 text-right">Reward Cost</th>
                  <th className="px-4 py-3 text-right">Stock</th>
                  <th className="px-4 py-3 text-right">Validity</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="max-lg:block max-lg:space-y-2.5 lg:divide-y divide-[#E2E8F0] text-[13.5px]">
                {filteredRewards.map((r) => {
                  const low = r.isActive && r.stock <= 5
                  return (
                    <tr key={r.id} className="max-lg:rounded-xl max-lg:border max-lg:border-slate-200 max-lg:bg-white max-lg:p-3.5 max-lg:shadow-[0_1px_2px_rgba(15,30,54,0.03)] max-lg:[overflow-wrap:anywhere] max-lg:grid max-lg:grid-cols-[auto_minmax(0,1fr)_auto] max-lg:items-center max-lg:gap-x-2 max-lg:before:col-span-full max-lg:before:row-start-4 max-lg:before:mt-2.5 max-lg:before:border-t max-lg:before:border-slate-100 max-lg:before:pt-2.5 hover:bg-[#F8FAFC]">
                      <td className="max-lg:contents px-5 py-3.5">
                        <div className="max-lg:row-start-1 max-lg:col-span-2 max-lg:self-start flex items-center gap-2 font-semibold text-[#0F172A]">
                          <Ticket className="w-4 h-4 text-[#1D4ED8] shrink-0" />
                          <span>{r.name}</span>
                        </div>
                        <div className="max-lg:row-start-2 max-lg:col-span-2 text-[11px] text-[#64748B] mt-0.5 tabular-nums">
                          {r.id}
                        </div>
                      </td>
                      <td className={`max-lg:row-start-3 max-lg:col-span-full ${r.name === REWARD_LABELS[r.category] ? 'max-lg:hidden' : ''} px-4 py-3.5 text-[#475569]`}>{REWARD_LABELS[r.category]}</td>
                      <td className="max-lg:row-start-2 max-lg:col-start-3 max-lg:mt-0.5 px-4 py-3.5 text-right font-semibold tabular-nums text-[#0F172A]">
                        {r.cost.toLocaleString()} pts
                      </td>
                      <td className="max-lg:row-start-5 max-lg:col-start-1 px-4 py-3.5 text-right tabular-nums">
                        <span className={low ? 'text-[#EA580C] font-bold' : 'text-[#0F172A]'}>
                          {r.stock}<span className="lg:hidden"> in stock</span>
                        </span>
                      </td>
                      <td className="max-lg:row-start-5 max-lg:col-start-2 max-lg:text-left px-4 py-3.5 text-right text-[#475569] tabular-nums">
                        <span className="lg:hidden">· Valid for </span>{r.validityDays}d
                      </td>
                      <td className="max-lg:row-start-1 max-lg:col-start-3 max-lg:self-start max-lg:justify-self-end max-lg:[&>span]:text-[11px] max-lg:[&>span]:px-1.5 px-4 py-3.5">
                        <AdminBadge
                          value={r.isActive && r.stock > 0 ? 'ACTIVE' : 'DEACTIVATED'}
                          label={!r.isActive ? 'Inactive' : r.stock > 0 ? 'Active' : 'Out of Stock'}
                        />
                      </td>
                      <td className="max-lg:row-start-5 max-lg:col-start-3 max-lg:justify-self-end max-lg:whitespace-nowrap px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEdit(r)}
                            className="max-lg:px-2 px-3.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F1F5F9] text-[#334155] text-[12px] font-semibold"
                          >
                            Edit
                          </button>
                          {r.isActive && (
                            <button
                              type="button"
                              disabled={pending}
                              aria-label={`Deactivate ${r.name}`}
                              onClick={() =>
                                run(
                                  () => api.admin.deleteReward({ id: r.id, expectedVersion: r.version }),
                                  `Deactivated ${r.name}`,
                                )
                              }
                              className="p-1.5 rounded-lg border border-[#FECACA] text-[#B91C1C] hover:bg-[#FEF2F2]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : tab === 'payouts' ? (
        <section className="max-lg:border-0 max-lg:bg-transparent max-lg:overflow-visible max-lg:shadow-none max-lg:space-y-2.5 bg-white border border-[#E2E8F0] rounded-xl shadow-card overflow-hidden">
          <div className="max-lg:p-0 max-lg:border-0 max-lg:gap-2 px-5 py-3.5 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
            <span className="text-[13px] font-bold text-[#0F172A]">
              Disbursed Staff Payouts
            </span>
            <div className="relative w-full sm:w-[220px]">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search PAY-xxxx or staff..."
                className="max-lg:bg-white max-lg:h-10 max-lg:rounded-xl w-full h-9 pl-9 pr-3 rounded-lg border border-[#E2E8F0] text-[12.5px] text-[#0F172A] outline-none"
              />
            </div>
          </div>
          <div className="lg:overflow-x-auto">
            <table className="max-lg:block max-lg:min-w-0 max-lg:[&_td]:h-auto max-lg:[&_td]:border-0 max-lg:[&_td]:p-0 max-lg:[&_td]:text-[13px] w-full text-left border-collapse">
              <thead className="max-lg:sr-only">
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11.5px] font-semibold text-[#64748B] uppercase">
                  <th className="px-5 py-3">Payout ID</th>
                  <th className="px-4 py-3">Staff Member</th>
                  <th className="px-4 py-3">Processed (MYT)</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="max-lg:block max-lg:space-y-2.5 lg:divide-y divide-[#E2E8F0] text-[13.5px]">
                {filteredPayouts.length === 0 ? (
                  <tr className="max-lg:block max-lg:text-center max-lg:rounded-xl max-lg:border max-lg:border-slate-200 max-lg:bg-white max-lg:p-3.5 max-lg:shadow-[0_1px_2px_rgba(15,30,54,0.03)] max-lg:[overflow-wrap:anywhere]">
                    <td colSpan={5} className="py-10 text-center text-slate-500">
                      No payouts recorded.
                    </td>
                  </tr>
                ) : (
                  filteredPayouts.map((p) => (
                    <tr key={p.id} className="max-lg:rounded-xl max-lg:border max-lg:border-slate-200 max-lg:bg-white max-lg:p-3.5 max-lg:shadow-[0_1px_2px_rgba(15,30,54,0.03)] max-lg:[overflow-wrap:anywhere] max-lg:grid max-lg:grid-cols-[minmax(0,1fr)_auto] max-lg:items-center max-lg:gap-x-2 max-lg:before:col-span-full max-lg:before:row-start-3 max-lg:before:mt-2.5 max-lg:before:border-t max-lg:before:border-slate-100 max-lg:before:pt-2.5 hover:bg-[#F8FAFC]">
                      <td className="max-lg:row-start-2 max-lg:col-span-full max-lg:mt-1 max-lg:font-medium max-lg:text-slate-500 px-5 py-3.5 lg:font-mono font-bold text-[#0F172A]">{p.id}</td>
                      <td className="max-lg:row-start-1 max-lg:col-start-1 max-lg:font-semibold px-4 py-3.5 text-[#334155]">
                        {accById(p.userId)?.name ?? 'Staff'}
                      </td>
                      <td className="max-lg:row-start-4 max-lg:col-start-1 px-4 py-3.5 text-[#475569] tabular-nums">{myt(p.at)}</td>
                      <td className="max-lg:row-start-4 max-lg:col-start-2 px-4 py-3.5 text-right font-bold text-[#0F172A] tabular-nums">
                        {rm(p.amount)}
                      </td>
                      <td className="max-lg:row-start-1 max-lg:col-start-2 max-lg:self-start max-lg:justify-self-end max-lg:[&>span]:text-[11px] max-lg:[&>span]:px-1.5 px-5 py-3.5">
                        <AdminBadge value="CONFIRMED" label={p.status === 'PAID' ? 'Paid' : p.status} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <section className="max-lg:border-0 max-lg:bg-transparent max-lg:overflow-visible max-lg:shadow-none max-lg:space-y-2.5 bg-white border border-[#E2E8F0] rounded-xl shadow-card overflow-hidden">
          <div className="max-lg:p-0 max-lg:border-0 max-lg:gap-2 px-5 py-3.5 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
            <div className="max-sm:w-full sm:max-lg:flex-1 flex flex-wrap items-center gap-2">
              <div className="max-lg:grid max-lg:grid-cols-3 max-lg:w-full max-lg:bg-slate-200/70 max-lg:rounded-xl whitespace-nowrap flex items-center gap-1 bg-[#F1F5F9] p-1 rounded-lg">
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
                    aria-pressed={ledgerRole === k}
                    onClick={() => {
                      setLedgerRole(k)
                      if (userFilter) setUserFilter(null)
                    }}
                    className={`max-lg:whitespace-nowrap max-lg:text-[12px] max-lg:px-1.5 max-lg:justify-center max-lg:rounded-lg max-lg:gap-1 px-3 py-1 rounded-md text-[11.5px] font-semibold ${
                      ledgerRole === k
                        ? 'max-lg:shadow-sm bg-white text-[#0F172A] shadow-card'
                        : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
              {userFilter && (
                <span className="max-lg:h-auto max-lg:py-1 max-lg:[overflow-wrap:anywhere] inline-flex items-center gap-1.5 h-8 pl-2.5 pr-1.5 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] text-[12px] font-semibold text-[#1D4ED8]">
                  <span>
                    {filteredUserAccount?.name ?? 'Account'}{filteredUserAccount?.accountCode && ` (${filteredUserAccount.accountCode})`}
                  </span>
                  <button
                    type="button"
                    aria-label="Clear user filter"
                    onClick={() => setUserFilter(null)}
                    className="w-5 h-5 rounded-md hover:bg-[#DBEAFE] flex items-center justify-center transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </span>
              )}
            </div>
            <div className="max-sm:order-first relative w-full sm:w-[220px]">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search ledger..."
                className="max-lg:bg-white max-lg:h-10 max-lg:rounded-xl w-full h-9 pl-9 pr-3 rounded-lg border border-[#E2E8F0] text-[12.5px] text-[#0F172A] outline-none"
              />
            </div>
          </div>

          <div className="lg:overflow-x-auto">
            <table className="max-lg:block max-lg:min-w-0 max-lg:[&_td]:h-auto max-lg:[&_td]:border-0 max-lg:[&_td]:p-0 max-lg:[&_td]:text-[13px] w-full text-left border-collapse">
              <thead className="max-lg:sr-only">
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11.5px] font-semibold text-[#64748B] uppercase">
                  <th className="px-5 py-3">Time (MYT)</th>
                  <th className="px-4 py-3">Beneficiary</th>
                  <th className="px-4 py-3">Event</th>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-5 py-3 text-right">Delta</th>
                </tr>
              </thead>
              <tbody className="max-lg:block max-lg:space-y-2.5 lg:divide-y divide-[#E2E8F0] text-[13.5px]">
                {filteredLedger.length === 0 ? (
                  <tr className="max-lg:block max-lg:text-center max-lg:rounded-xl max-lg:border max-lg:border-slate-200 max-lg:bg-white max-lg:p-3.5 max-lg:shadow-[0_1px_2px_rgba(15,30,54,0.03)] max-lg:[overflow-wrap:anywhere]">
                    <td colSpan={5} className="py-10 text-center text-slate-500">
                      <div className="space-y-2">
                        <div>
                          {userFilter
                            ? `No point ledger entries recorded for ${filteredUserAccount?.name ?? 'Account'}${filteredUserAccount?.accountCode ? ` (${filteredUserAccount.accountCode})` : ''} yet.`
                            : 'No point ledger entries match this filter.'}
                        </div>
                        {(userFilter || search.trim()) && (
                          <button
                            type="button"
                            onClick={() => {
                              setUserFilter(null)
                              setSearch('')
                              setLedgerRole('ALL')
                            }}
                            className="text-[12.5px] font-semibold text-[#1D4ED8] hover:underline"
                          >
                            Show all ledger entries
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredLedger.map((l) => (
                  <tr
                    key={l.id}
                    onClick={() => setLedgerDrawer(l)}
                    className="max-lg:rounded-xl max-lg:border max-lg:border-slate-200 max-lg:bg-white max-lg:p-3.5 max-lg:shadow-[0_1px_2px_rgba(15,30,54,0.03)] max-lg:[overflow-wrap:anywhere] max-lg:grid max-lg:grid-cols-[minmax(0,1fr)_auto] max-lg:items-center max-lg:gap-x-2 max-lg:before:col-span-full max-lg:before:row-start-4 max-lg:before:mt-2.5 max-lg:before:border-t max-lg:before:border-slate-100 max-lg:before:pt-2.5 hover:bg-[#F8FAFC] cursor-pointer"
                  >
                    <td className="max-lg:row-start-2 max-lg:col-span-full max-lg:mt-1 px-5 py-3.5 text-[#475569] tabular-nums whitespace-nowrap">
                      {myt(l.at)}
                    </td>
                    <td className={`max-lg:row-start-1 max-lg:col-start-1 max-lg:self-start px-4 py-3.5 font-semibold text-[#0F172A] ${accById(l.beneficiary)?.name ? '' : 'max-lg:hidden'}`}>
                      {accById(l.beneficiary)?.name ?? '—'}
                    </td>
                    <td className="max-lg:row-start-1 max-lg:col-start-2 max-lg:self-start max-lg:justify-self-end max-lg:[&>span]:text-[11px] max-lg:[&>span]:px-1.5 max-lg:max-w-36 max-lg:[&_span]:whitespace-normal px-4 py-3.5">
                      <EventPill action={l.action} />
                    </td>
                    <td className="max-lg:row-start-3 max-lg:col-span-full max-lg:text-slate-500 px-4 py-3.5 font-medium text-[#1D4ED8] tabular-nums">
                      {l.ref}
                    </td>
                    <td
                      className={`max-lg:row-start-5 max-lg:col-start-1 max-lg:text-left px-5 py-3.5 text-right font-bold tabular-nums ${
                        (l.delta ?? 0) >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                      }`}
                    >
                      {(l.delta ?? 0) > 0 ? `+${l.delta}` : l.delta} pts
                    </td>
                      <td className="lg:hidden max-lg:row-start-5 max-lg:col-start-2 max-lg:justify-self-end">
                        <button type="button" className="font-semibold text-blue-700">Details ›</button>
                      </td>
                  </tr>
                )))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Add / Edit Digital Voucher Drawer */}
      <AdminDrawer
        open={editModal !== null}
        onClose={() => setEditModal(null)}
        title={editModal?.id ? 'Edit Digital Voucher' : 'Add Digital Voucher'}
        subtitle={editModal?.id || 'Create a new digital voucher or campus pass'}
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
              disabled={pending || !draftName.trim() || (editing && !validAdjustment)}
              onClick={() =>
                run(async () => {
                  await api.admin.saveReward({
                    reward: {
                      id: editModal?.id ?? '',
                      version: editModal?.version ?? 0,
                      name: draftName.trim(),
                      category: draftCategory,
                      cost: Math.max(1, parseInt(draftCost, 10) || 1),
                      stock: editing ? newStock : Math.max(0, parseInt(draftStock, 10) || 0),
                      validityDays: Math.max(1, parseInt(draftValidity, 10) || 30),
                      isActive: draftActive,
                    },
                  })
                  setEditModal(null)
                }, 'Digital voucher saved')
              }
              className="h-[42px] px-5 rounded-[8px] bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13.5px] font-semibold disabled:opacity-50"
            >
              Save Voucher
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="block text-[13px] font-bold text-[#0F172A] mb-1.5">
              Voucher / Pass Name
            </label>
            <input
              type="text"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              placeholder="e.g. RM 5 APU Cafeteria e-Voucher"
              className="w-full h-[42px] rounded-[8px] border border-[#64748B] px-3 text-[14px] text-[#0F172A]"
            />
          </div>
          <div>
            <label className="block text-[13px] font-bold text-[#0F172A] mb-1.5">Category</label>
            <BoundedSelect
              ariaLabel="Category"
              value={draftCategory}
              onChange={(value) => setDraftCategory(value as CatalogReward['category'])}
              options={rewardCategories.map((value) => ({ value, label: REWARD_LABELS[value] }))}
            />
          </div>
          <div className={editing ? 'grid grid-cols-2 gap-3' : 'grid grid-cols-3 gap-3'}>
            <div>
              <label className="block text-[12.5px] font-bold text-[#0F172A] mb-1.5">
                Cost (pts)
              </label>
              <input
                type="number"
                min={1}
                value={draftCost}
                onChange={(e) => setDraftCost(e.target.value)}
                className="w-full h-[42px] rounded-[8px] border border-[#64748B] px-3 text-[14px] font-semibold text-[#0F172A] tabular-nums"
              />
            </div>
            {!editing && <div>
              <label htmlFor="voucher-stock" className="block text-[12.5px] font-bold text-[#0F172A] mb-1.5">Stock</label>
              <input
                type="number"
                min={0}
                id="voucher-stock"
                value={draftStock}
                onChange={(e) => setDraftStock(e.target.value)}
                className="w-full h-[42px] rounded-[8px] border border-[#64748B] px-3 text-[14px] font-semibold text-[#0F172A] tabular-nums"
              />
            </div>}
            <div>
              <label className="block text-[12.5px] font-bold text-[#0F172A] mb-1.5">
                Valid Days
              </label>
              <input
                type="number"
                min={1}
                value={draftValidity}
                onChange={(e) => setDraftValidity(e.target.value)}
                className="w-full h-[42px] rounded-[8px] border border-[#64748B] px-3 text-[14px] font-semibold text-[#0F172A] tabular-nums"
              />
            </div>
          </div>
          {editing && (
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-[13px] tabular-nums">
              <div className="flex items-center justify-between gap-2">
                <strong>Stock Adjustment</strong>
                <span>Current: {currentStock}</span>
              </div>
              <label htmlFor="stock-adjustment" className="block font-medium">Adjust (+/-)</label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Decrease stock"
                  disabled={validAdjustment && newStock === 0}
                  onClick={() => stepStock(-1)}
                  className="size-10 shrink-0 rounded-lg border border-slate-300 bg-white text-lg disabled:opacity-40"
                >−</button>
                <input
                  id="stock-adjustment"
                  type="text"
                  inputMode="numeric"
                  value={draftStock}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => setDraftStock(e.target.value)}
                  aria-invalid={!validAdjustment}
                  aria-describedby="stock-preview"
                  className="h-10 min-w-0 flex-1 rounded-lg border border-slate-500 bg-white text-center text-base font-semibold"
                />
                <button
                  type="button"
                  aria-label="Increase stock"
                  disabled={newStock === Number.MAX_SAFE_INTEGER}
                  onClick={() => stepStock(1)}
                  className="size-10 shrink-0 rounded-lg border border-slate-300 bg-white text-lg disabled:opacity-40"
                >+</button>
              </div>
              <output id="stock-preview" htmlFor="stock-adjustment" className="block font-semibold">
                {validAdjustment ? `New stock: ${newStock}` : 'Enter a whole number.'}
              </output>
            </div>
          )}
          <label className="flex items-center gap-2 text-[13px] font-semibold text-[#0F172A] cursor-pointer">
            <input
              type="checkbox"
              checked={draftActive}
              onChange={(e) => setDraftActive(e.target.checked)}
              className="w-4 h-4"
            />
            Active in Campus User catalog
          </label>
        </div>
      </AdminDrawer>

      {/* Ledger Detail Drawer */}
      <AdminDrawer
        dismissOnBackdrop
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
                {accById(ledgerDrawer.beneficiary)?.name ?? '—'}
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
              <dd className="text-[#334155]">{humanizeUiEnums(ledgerDrawer.detail || ledgerDrawer.ref)}</dd>
            </div>
          </dl>
        )}
      </AdminDrawer>
    </div>
  )
}
