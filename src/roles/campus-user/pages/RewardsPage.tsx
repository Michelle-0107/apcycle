import { useAuthoritativeNow } from '@/shared/components/useAuthoritativeNow'
import { voucherStatus } from '@/lib/timeDisplay'
import { useState } from 'react'
import { Award, ChevronDown, Coins, Gift, QrCode, Ticket } from 'lucide-react'
import { getTierLabel } from '@/data/tiers'
import { useWorkspace } from '@/state/AppContext'
import { api } from '@/services'
import { formatPoints, myt } from '@/lib/format'
import type { CatalogReward } from '@/types'
import { CopyIdButton } from '@/shared/components/CopyIdButton'
import { Pill } from '@/shared/components/Pill'
import { QrCodeDisplay } from '@/shared/components/QrCodeDisplay'
import { CenteredModal } from '@/shared/components/CenteredModal'
import { ConfirmDialog } from '@/shared/components/ConfirmDialog'
import { formatEventLabel } from '@/shared/components/formatLabels'

const expiryMyt = (iso: string) => new Date(iso).toLocaleString('en-GB', {
  timeZone: 'Asia/Kuala_Lumpur',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
}) + ' MYT'

export function RewardsPage() {
  const { data, run, pending } = useWorkspace()
  const [view, setView] = useState<'Catalogue' | 'Vouchers' | 'History'>('Catalogue')
  const [stockFilter, setStockFilter] = useState<'All' | 'In stock' | 'Low'>('All')
  const [sortBy, setSortBy] = useState<'Recommended' | 'Low to high' | 'High to low'>('Recommended')
  const [redeemTarget, setRedeemTarget] = useState<(CatalogReward & { idempotencyKey: string }) | null>(null)
  const [qrVoucherId, setQrVoucherId] = useState<string | null>(null)
  const qrExpiry = data.vouchers.find(v => v.id === qrVoucherId)?.expiresAt
  const now = useAuthoritativeNow(1000, qrExpiry ? Date.parse(qrExpiry) : Infinity)
  const vouchers = data.vouchers.map(v => ({ ...v, status: voucherStatus(v, now) }))
  const qrVoucher = qrVoucherId ? vouchers.find((v) => v.id === qrVoucherId) ?? null : null

  const tierLabel = getTierLabel(data.me.ecoPoints)
  const activeAccount = data.me.status === 'ACTIVE'
  const visible = data.rewards
    .filter((r) => r.isActive)
    .filter((r) => {
      if (stockFilter === 'All') return true
      if (stockFilter === 'In stock') return r.stock > 0
      return r.stock > 0 && r.stock <= 5
    })
    .sort((a, b) =>
      sortBy === 'Recommended' ? 0 : sortBy === 'Low to high' ? a.cost - b.cost : b.cost - a.cost,
    )

  const ecoLogs = data.auditLogs.filter((l) => l.delta !== undefined && l.delta !== 0)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[20px] sm:text-[22px] font-extrabold text-[#0F172A] tracking-tight">
            Rewards
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3 bg-white border border-slate-200/90 rounded-lg px-3.5 py-2 text-[12.5px] shadow-[0_1px_2px_rgba(15,30,54,0.03)] tabular-nums">
          <span>
            Reward Points:{' '}
            <strong className="text-emerald-700">{data.me.rewardPoints.toLocaleString()} pts</strong>
          </span>
          <span className="text-slate-200">|</span>
          <span>
            Eco-Points:{' '}
            <strong className="text-[#1D4ED8]">{data.me.ecoPoints.toLocaleString()} pts</strong>
          </span>
          <span className="text-slate-200">|</span>
          <Pill tone="slate" icon={Award}>
            {tierLabel} Tier
          </Pill>
        </div>
      </div>

      {/* Tabs */}
      <div className="inline-flex flex-wrap items-center gap-1 bg-slate-100/90 p-1 rounded-lg">
        {(
          [
            { key: 'Catalogue', label: 'Digital Vouchers' },
            { key: 'Vouchers', label: `My Vouchers (${data.vouchers.length})` },
            { key: 'History', label: 'Points History' },
          ] as const
        ).map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setView(t.key)}
            className={`px-3.5 py-1.5 rounded-md text-[12.5px] font-semibold transition-all ${
              view === t.key
                ? 'bg-white text-[#1D4ED8] shadow-sm'
                : 'text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {view === 'Catalogue' && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <span className="text-[12.5px] text-[#64748B] tabular-nums">
              Showing {visible.length} digital voucher{visible.length === 1 ? '' : 's'} &amp; passes
            </span>
            <div className="flex items-center gap-2">
              <div className="relative">
                <select
                  aria-label="Filter stock"
                  value={stockFilter}
                  onChange={(e) => setStockFilter(e.target.value as typeof stockFilter)}
                  className="appearance-none h-9 pl-3 pr-8 rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-[#334155]"
                >
                  <option value="All">Stock: All</option>
                  <option value="In stock">Stock: In stock</option>
                  <option value="Low">Stock: Low (≤ 5)</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
              <div className="relative">
                <select
                  aria-label="Sort rewards"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                  className="appearance-none h-9 pl-3 pr-8 rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-[#334155]"
                >
                  <option value="Recommended">Sort: Recommended</option>
                  <option value="Low to high">Sort: Low to high</option>
                  <option value="High to low">Sort: High to low</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>
          </div>

          {visible.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 py-12 text-center text-[13px] text-slate-500">
              No digital vouchers match this filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {visible.map((r, i) => {
                const affordable = data.me.rewardPoints >= r.cost
                const outOfStock = r.stock <= 0
                return (
                  <article
                    key={r.id}
                    className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_3px_rgba(15,30,54,0.04)] flex flex-col"
                  >
                    <div
                      className={`relative grid h-32 place-items-center ${
                        i % 2 ? 'bg-indigo-50/80' : 'bg-blue-50/80'
                      }`}
                    >
                      <div className="absolute inset-x-3 top-3 flex justify-between text-[11px] font-semibold">
                        <span className="rounded-md bg-white/95 px-2 py-0.5 border border-slate-200/60 text-slate-700">
                          {r.category}
                        </span>
                        <span
                          className={`rounded-md bg-white/95 px-2 py-0.5 border tabular-nums ${
                            outOfStock
                              ? 'border-red-200 text-[#B91C1C]'
                              : r.stock <= 5
                                ? 'border-amber-200 text-amber-800'
                                : 'border-emerald-200 text-emerald-700'
                          }`}
                        >
                          {outOfStock ? 'Out of stock' : `${r.stock} left`}
                        </span>
                      </div>
                      <div className="grid size-14 place-items-center rounded-full bg-white text-[#1D4ED8] shadow-sm">
                        {i % 2 ? <Ticket className="w-6 h-6" /> : <Gift className="w-6 h-6" />}
                      </div>
                    </div>
                    <div className="p-4 flex-1 flex flex-col gap-3">
                      <div className="flex-1 space-y-1">
                        <h2 className="text-[14.5px] font-bold text-[#0F172A] leading-snug">
                          {r.name}
                        </h2>
                        <div className="text-[11.5px] text-slate-500">
                          Digital voucher · Valid {r.validityDays} day{r.validityDays === 1 ? '' : 's'}
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 font-extrabold text-[15px] text-emerald-700 tabular-nums">
                          <Coins className="w-4 h-4" />
                          {r.cost.toLocaleString()} pts
                        </span>
                        {!affordable && !outOfStock && (
                          <span className="text-[11px] text-slate-500 tabular-nums">
                            Need {(r.cost - data.me.rewardPoints).toLocaleString()} more
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={outOfStock || !affordable || !activeAccount || pending}
                        onClick={() => setRedeemTarget({ ...r, idempotencyKey: crypto.randomUUID() })}
                        className="w-full h-9 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed text-white text-[13px] font-semibold transition-colors"
                      >
                        {outOfStock ? 'Out of Stock' : 'Redeem Voucher'}
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </>
      )}

      {view === 'Vouchers' && (
        <section className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_3px_rgba(15,30,54,0.05)] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100">
            <h2 className="text-[14.5px] font-bold text-[#0F172A]">My Vouchers</h2>
            <p className="text-[12px] text-[#64748B]">
              Present your digital voucher QR code at participating campus outlets before expiry.
            </p>
          </div>
          {data.vouchers.length === 0 ? (
            <div className="py-12 text-center text-[13px] text-slate-500">
              No digital vouchers redeemed yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {vouchers.map((v) => (
                <div
                  key={v.id}
                  className="px-5 py-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-[14px] text-[#0F172A]">{v.name}</div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-[#64748B] tabular-nums mt-0.5">
                      <span className="font-mono font-semibold text-[#0F172A]">{v.code}</span>
                      <CopyIdButton value={v.code} label="Voucher code" />
                      <span>· {v.category}</span>
                      <span>· {v.cost.toLocaleString()} pts</span>
                      <span>· Expires {expiryMyt(v.expiresAt)}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <Pill tone={v.status === 'ACTIVE' ? 'emerald' : 'slate'}>
                      {v.status === 'ACTIVE' ? 'Active' : 'Expired'}
                    </Pill>
                    <button
                      type="button"
                      disabled={v.status === 'EXPIRED'}
                      onClick={() => setQrVoucherId(v.id)}
                      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed text-white text-[12px] font-semibold"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      {v.status === 'EXPIRED' ? 'Expired' : 'View QR'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {view === 'History' && (
        <section className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_3px_rgba(15,30,54,0.05)] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100">
            <h2 className="text-[14.5px] font-bold text-[#0F172A]">Points History</h2>
          </div>
          {ecoLogs.length === 0 ? (
            <div className="py-12 text-center text-[13px] text-slate-500">
              No points activity recorded yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {ecoLogs.map((l, i) => (
                <div
                  key={`${l.at}-${i}`}
                  className="px-5 py-3.5 flex items-center justify-between gap-3 text-[13px]"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[#0F172A]">
                      {formatEventLabel(l.action)}
                    </div>
                    <div className="text-[12px] text-[#64748B] tabular-nums">
                      {l.ref} · {myt(l.at)} MYT
                    </div>
                  </div>
                  <strong
                    className={`font-bold tabular-nums ${
                      (l.delta ?? 0) >= 0 ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {formatPoints(l.delta ?? 0)} pts
                  </strong>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {redeemTarget && (
        <ConfirmDialog
          title="Confirm Digital Voucher Redemption"
          tone="primary"
          icon={Ticket}
          description={`Spend ${redeemTarget.cost.toLocaleString()} Reward Points for "${redeemTarget.name}"? Your remaining Reward Points will be ${(data.me.rewardPoints - redeemTarget.cost).toLocaleString()} pts. Your Eco-Points (${data.me.ecoPoints.toLocaleString()} pts) and ${tierLabel} Tier stay unchanged.`}
          cancelLabel="Cancel"
          confirmLabel={`Redeem (${redeemTarget.cost.toLocaleString()} pts)`}
          confirmDisabled={pending}
          onCancel={() => setRedeemTarget(null)}
          onConfirm={async () => {
            await run(async () => {
              const v = await api.campus.redeem({
                id: redeemTarget.id,
                expectedVersion: redeemTarget.version,
                expectedCost: redeemTarget.cost,
                idempotencyKey: redeemTarget.idempotencyKey,
              })
              setRedeemTarget(null)
              setView('Vouchers')
              setQrVoucherId(v.id)
            }, 'Digital voucher issued!')
          }}
        />
      )}

      {qrVoucher && (
        <CenteredModal
          title="Digital Voucher QR"
          subtitle={`${qrVoucher.name} · Expires ${expiryMyt(qrVoucher.expiresAt)}`}
          maxWidthCls="sm:max-w-[380px]"
          onRequestClose={() => setQrVoucherId(null)}
          footer={
            <button
              type="button"
              onClick={() => setQrVoucherId(null)}
              className="w-full h-10 rounded-lg border border-slate-200 hover:bg-slate-50 font-semibold text-[13.5px] text-[#334155]"
            >
              Close
            </button>
          }
        >
          <div className="flex flex-col items-center gap-4 py-2 text-center">
            {qrVoucher.status === 'EXPIRED' ? (
              <div className="w-full rounded-xl border border-slate-200 bg-slate-50 p-6 text-sm text-slate-600">
                This digital voucher has expired and its QR code is no longer valid.
              </div>
            ) : (
              <QrCodeDisplay
                value={qrVoucher.code}
                size={188}
                label={qrVoucher.code}
                sublabel={`${qrVoucher.category} · ${qrVoucher.status === 'ACTIVE' ? 'Active' : 'Expired'}`}
              />
            )}
            <div className="flex items-center justify-center gap-2">
              <Pill tone={qrVoucher.status === 'ACTIVE' ? 'emerald' : 'slate'}>
                {qrVoucher.status === 'ACTIVE' ? 'Active' : 'Expired'}
              </Pill>
              {qrVoucher.status === 'ACTIVE' && <CopyIdButton value={qrVoucher.code} label="Voucher code" />}
            </div>
            <p className="m-0 text-[12px] text-[#64748B]">
              Valid until <strong>{expiryMyt(qrVoucher.expiresAt)}</strong>. Issued{' '}
              {myt(qrVoucher.redeemedAt)} MYT.
            </p>
          </div>
        </CenteredModal>
      )}
    </div>
  )
}
