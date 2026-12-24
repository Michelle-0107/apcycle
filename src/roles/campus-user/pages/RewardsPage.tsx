import { useState } from 'react'
import { Award, ChevronDown, Coins, Gift, QrCode, ShoppingBag } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { getTier } from '@/data/tiers'
import { useWorkspace } from '@/state/AppContext'
import { api } from '@/services'
import { formatPoints, myt } from '@/lib/format'
import type { CatalogReward, Pickup } from '@/types'
import { CopyIdButton } from '@/shared/components/CopyIdButton'
import { Pill } from '@/shared/components/Pill'
import { CenteredModal } from '@/shared/components/CenteredModal'
import { ConfirmDialog } from '@/shared/components/ConfirmDialog'

export function RewardsPage() {
  const { data, run, pending } = useWorkspace()
  const [view, setView] = useState<'Catalogue' | 'Redemptions' | 'History'>('Catalogue')
  const [stockFilter, setStockFilter] = useState<'All' | 'In stock' | 'Low'>('All')
  const [sortBy, setSortBy] = useState<'Recommended' | 'Low to high' | 'High to low'>('Recommended')
  const [redeemTarget, setRedeemTarget] = useState<CatalogReward | null>(null)
  const [qrPickup, setQrPickup] = useState<Pickup | null>(null)

  const tier = getTier(data.me.lifetimePoints)
  const visible = data.rewards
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
          <p className="text-[12.5px] text-[#64748B] mt-0.5">
            Redeem Eco-Points for campus merchandise &amp; vouchers. Present pickup QR to Admin.
          </p>
        </div>
        <div className="flex items-center gap-3 bg-white border border-slate-200/90 rounded-lg px-3.5 py-2 text-[12.5px] shadow-[0_1px_2px_rgba(15,30,54,0.03)] tabular-nums">
          <span>
            Available: <strong className="text-[#1D4ED8]">{data.me.ecoPoints} pts</strong>
          </span>
          <span className="text-slate-200">|</span>
          <Pill tone="slate" icon={Award}>
            {tier.name} Tier
          </Pill>
        </div>
      </div>

      {/* Tabs */}
      <div className="inline-flex flex-wrap items-center gap-1 bg-slate-100/90 p-1 rounded-lg">
        {(
          [
            { key: 'Catalogue', label: 'Catalogue' },
            { key: 'Redemptions', label: `My Redemptions (${data.pickups.length})` },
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
              Showing {visible.length} of {data.rewards.length} rewards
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
              No rewards match this filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {visible.map((r, i) => {
                const affordable = data.me.ecoPoints >= r.cost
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
                          Campus Pickup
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
                        {i % 2 ? <Gift className="w-6 h-6" /> : <ShoppingBag className="w-6 h-6" />}
                      </div>
                    </div>
                    <div className="p-4 flex-1 flex flex-col gap-3">
                      <h2 className="text-[14.5px] font-bold text-[#0F172A] leading-snug flex-1">
                        {r.name}
                      </h2>
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 font-extrabold text-[15px] text-[#1D4ED8] tabular-nums">
                          <Coins className="w-4 h-4" />
                          {r.cost} pts
                        </span>
                        {!affordable && !outOfStock && (
                          <span className="text-[11px] text-slate-500 tabular-nums">
                            Need {r.cost - data.me.ecoPoints} more
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={outOfStock || !affordable || data.me.status !== 'ACTIVE' || pending}
                        onClick={() => setRedeemTarget(r)}
                        className="w-full h-9 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed text-white text-[13px] font-semibold transition-colors"
                      >
                        {outOfStock ? 'Out of Stock' : 'Redeem'}
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </>
      )}

      {view === 'Redemptions' && (
        <section className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_3px_rgba(15,30,54,0.05)] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100">
            <h2 className="text-[14.5px] font-bold text-[#0F172A]">
              My Redemptions &amp; Pickup QR
            </h2>
            <p className="text-[12px] text-[#64748B]">
              Show your pickup QR to an Administrator at Atrium Booth A to claim your reward.
            </p>
          </div>
          {data.pickups.length === 0 ? (
            <div className="py-12 text-center text-[13px] text-slate-500">
              No rewards redeemed yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.pickups.map((p) => (
                <div
                  key={p.id}
                  className="px-5 py-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-[14px] text-[#0F172A]">{p.name}</div>
                    <div className="flex items-center gap-1.5 text-[12px] text-[#64748B] tabular-nums mt-0.5">
                      <span>{p.id}</span>
                      <CopyIdButton value={p.id} label="Redemption ID" />
                      <span>· {p.cost} pts</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <Pill tone={p.status === 'COLLECTED' ? 'emerald' : 'amber'}>
                      {p.status === 'COLLECTED' ? 'Collected' : 'Ready for Pickup'}
                    </Pill>
                    {p.status === 'READY_FOR_PICKUP' && (
                      <button
                        type="button"
                        onClick={() => setQrPickup(p)}
                        className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[12px] font-semibold"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        Show QR
                      </button>
                    )}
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
            <h2 className="text-[14.5px] font-bold text-[#0F172A]">Eco-Points History</h2>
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
                    <div className="font-semibold text-[#0F172A] capitalize">
                      {l.action.replaceAll('_', ' ').toLowerCase()}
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
          title="Confirm Reward Redemption"
          tone="primary"
          icon={Gift}
          description={`Spend ${redeemTarget.cost} Eco-Points to redeem "${redeemTarget.name}"? Remaining balance will be ${data.me.ecoPoints - redeemTarget.cost} pts.`}
          cancelLabel="Cancel"
          confirmLabel={`Redeem (${redeemTarget.cost} pts)`}
          confirmDisabled={pending}
          onCancel={() => setRedeemTarget(null)}
          onConfirm={async () => {
            const ok = await run(async () => {
              const p = await api.campus.redeem({ id: redeemTarget.id })
              setRedeemTarget(null)
              setView('Redemptions')
              setQrPickup(p)
            }, 'Reward redeemed! Show pickup QR to Admin.')
            if (!ok) setRedeemTarget(null)
          }}
        />
      )}

      {qrPickup && (
        <CenteredModal
          title="Reward Pickup QR"
          subtitle={`${qrPickup.name} · ${qrPickup.id}`}
          maxWidthCls="sm:max-w-[380px]"
          onRequestClose={() => setQrPickup(null)}
          footer={
            <button
              type="button"
              onClick={() => setQrPickup(null)}
              className="w-full h-10 rounded-lg border border-slate-200 hover:bg-slate-50 font-semibold text-[13.5px] text-[#334155]"
            >
              Close
            </button>
          }
        >
          <div className="text-center space-y-4 py-2">
            <div className="mx-auto w-[212px] p-3 rounded-xl border border-slate-200 bg-white shadow-sm grid place-items-center">
              <QRCodeSVG value={qrPickup.id} size={184} marginSize={2} />
            </div>
            <div className="bg-[#F2F4F5] border border-slate-200 rounded-lg py-2.5 px-4 flex items-center justify-center gap-2">
              <span className="font-mono text-[18px] font-extrabold text-[#0F172A] tabular-nums">
                {qrPickup.id}
              </span>
              <CopyIdButton value={qrPickup.id} label="Pickup code" />
            </div>
            <p className="text-[12px] text-[#64748B]">
              Present this QR code to an Administrator to collect your reward. Each code can only be
              redeemed once.
            </p>
          </div>
        </CenteredModal>
      )}
    </div>
  )
}
