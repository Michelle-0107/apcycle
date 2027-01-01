import { useState } from 'react'
import { Crown, Medal } from 'lucide-react'
import { useWorkspace } from '@/state/AppContext'
import { getTier } from '@/data/tiers'
import { kg } from '@/lib/format'

export function LeaderboardPage() {
  const { data } = useWorkspace()
  const [view, setView] = useState<'This Month' | 'All Time'>('This Month')
  const [expanded, setExpanded] = useState(false)

  const key = view === 'This Month' ? 'monthly' : 'points'
  const sorted = data.leaderboard.slice().sort((a, b) => b[key] - a[key])
  const rank = sorted.findIndex((a) => a.mine) + 1
  const p1 = sorted[0]
  const p2 = sorted[1]
  const p3 = sorted[2]
  const rest = sorted.slice(3)
  const visibleRest = expanded ? rest : rest.slice(0, 3)

  const initials = (name: string) =>
    name
      .trim()
      .split(/\s+/)
      .map((n) => n[0])
      .join('')
      .slice(0, 2)
      .toUpperCase()

  return (
    <div className="max-w-[920px] mx-auto space-y-6">
      <div className="grid grid-cols-[1fr_auto] items-center gap-2 sm:flex sm:justify-between sm:gap-4">
        <div className="contents sm:flex sm:items-center sm:gap-3">
          <h1 className="text-[20px] sm:text-[22px] font-extrabold text-[#0F172A] tracking-tight">
            Leaderboard
          </h1>
          <div className="col-span-full row-start-2 grid grid-cols-2 sm:inline-flex items-center bg-slate-100 p-1 rounded-lg border border-slate-200 text-xs font-semibold">
            {(['This Month', 'All Time'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setView(tab)}
                className={`px-3.5 py-1.5 rounded-md transition-colors ${
                  view === tab
                    ? 'bg-white text-[#0F172A] shadow-sm'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>
        <span className="col-start-2 row-start-1 text-[12.5px] font-semibold text-[#1D4ED8] tabular-nums">
          Your Rank: {rank ? `#${rank}` : '—'}
        </span>
      </div>

      {/* 3-Column Podium (2nd Silver / 1st Gold w/ Crown / 3rd Bronze) */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-5 items-end max-w-[660px] mx-auto pt-10">
        {/* 2nd Silver */}
        <div className="bg-gradient-to-b from-[#F1F5F9] to-white rounded-2xl border border-[#CBD5E1] pt-8 pb-5 px-2 sm:px-4 text-center relative shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
          {p2 && (
            <>
              <div className="w-12 h-12 rounded-full bg-slate-50 border-2 border-[#94A3B8] text-slate-700 font-bold text-sm flex items-center justify-center mx-auto -mt-14 shadow-sm">
                {initials(p2.name)}
              </div>
              <div className="mt-2.5 flex justify-center">
                <Medal className="w-5 h-5 text-[#64748B]" />
              </div>
              <div className="text-[13.5px] font-bold text-[#0F172A] mt-1 truncate">
                {p2.name}
                {p2.mine ? ' (You)' : ''}
              </div>
              <div className="text-xs text-[#64748B] tabular-nums mt-0.5">
                {p2[key].toLocaleString()} pts
              </div>
              <div className="w-6 h-6 rounded-full bg-[#64748B] text-white text-xs font-bold flex items-center justify-center mx-auto mt-3">
                2
              </div>
            </>
          )}
        </div>

        {/* 1st Gold */}
        <div className="bg-gradient-to-b from-[#FFFDF2] to-white rounded-2xl border border-[#FDE68A] pt-10 pb-6 px-2 sm:px-4 text-center relative shadow-[0_4px_14px_rgba(245,158,11,0.12)]">
          {p1 && (
            <>
              <div className="flex justify-center -mt-16 mb-0.5">
                <Crown className="w-6 h-6 text-[#F59E0B] fill-[#FDE68A]" />
              </div>
              <div className="w-14 h-14 rounded-full bg-[#FEF9C3] border-2 border-[#F59E0B] text-[#92400E] font-bold text-base flex items-center justify-center mx-auto shadow-sm">
                {initials(p1.name)}
              </div>
              <div className="mt-2.5 flex justify-center">
                <Medal className="w-5 h-5 text-[#D97706]" />
              </div>
              <div className="text-sm font-bold text-[#0F172A] mt-1 truncate">
                {p1.name}
                {p1.mine ? ' (You)' : ''}
              </div>
              <div className="text-xs font-semibold text-[#B45309] tabular-nums mt-0.5">
                {p1[key].toLocaleString()} pts
              </div>
              <div className="w-6 h-6 rounded-full bg-[#F59E0B] text-white text-xs font-bold flex items-center justify-center mx-auto mt-3">
                1
              </div>
            </>
          )}
        </div>

        {/* 3rd Bronze */}
        <div className="bg-gradient-to-b from-[#FFF7ED] to-white rounded-2xl border border-[#FDBA74] pt-8 pb-5 px-2 sm:px-4 text-center relative shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
          {p3 && (
            <>
              <div className="w-12 h-12 rounded-full bg-[#FFF7ED] border-2 border-[#D97706] text-[#9A3412] font-bold text-sm flex items-center justify-center mx-auto -mt-14 shadow-sm">
                {initials(p3.name)}
              </div>
              <div className="mt-2.5 flex justify-center">
                <Medal className="w-5 h-5 text-[#C2410C]" />
              </div>
              <div className="text-[13.5px] font-bold text-[#0F172A] mt-1 truncate">
                {p3.name}
                {p3.mine ? ' (You)' : ''}
              </div>
              <div className="text-xs text-[#64748B] tabular-nums mt-0.5">
                {p3[key].toLocaleString()} pts
              </div>
              <div className="w-6 h-6 rounded-full bg-[#C2410C] text-white text-xs font-bold flex items-center justify-center mx-auto mt-3">
                3
              </div>
            </>
          )}
        </div>
      </div>

      {/* Rankings Table */}
      {rest.length > 0 && (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11.5px] font-semibold text-[#64748B] uppercase tracking-wider">
                  <th className="py-3 px-5">Rank</th>
                  <th className="py-3 px-4">Member</th>
                  <th className="py-3 px-4">Tier</th>
                  <th className="py-3 px-4 text-right">Points</th>
                  <th className="py-3 px-5 text-right">Recycled</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[13.5px]">
                {visibleRest.map((r, i) => (
                  <tr
                    key={`${r.name}-${i}`}
                    className={r.mine ? 'bg-[#EFF6FF]/80 font-semibold' : 'hover:bg-slate-50/60'}
                  >
                    <td className="py-3.5 px-5 font-bold text-[#475569] tabular-nums">#{i + 4}</td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`w-8 h-8 rounded-full text-[11px] font-bold grid place-items-center shrink-0 ${
                            r.mine
                              ? 'bg-[#DBEAFE] text-[#1D4ED8]'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {initials(r.name)}
                        </span>
                        <span className="text-[#0F172A]">
                          {r.name}
                          {r.mine && (
                            <span className="ml-1.5 text-[11.5px] font-bold text-[#1D4ED8]">
                              (You)
                            </span>
                          )}
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-slate-600">{getTier(r.points).name ?? 'Starter'}</td>
                    <td className="py-3.5 px-4 text-right font-bold text-[#0F172A] tabular-nums">
                      {r[key].toLocaleString()} pts
                    </td>
                    <td className="py-3.5 px-5 text-right text-xs text-[#64748B] tabular-nums">
                      {kg(r.recycledKg)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="lg:hidden divide-y divide-slate-100">
            {visibleRest.map((r, i) => (
              <div
                key={`${r.name}-${i}`}
                className={`px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 ${
                  r.mine ? 'bg-[#EFF6FF]/80' : ''
                }`}
              >
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                  <span className="w-7 text-[12.5px] font-bold text-[#475569] tabular-nums shrink-0">
                    #{i + 4}
                  </span>
                  <span
                    className={`w-8 h-8 rounded-full text-[11px] font-bold grid place-items-center shrink-0 ${
                      r.mine ? 'bg-[#DBEAFE] text-[#1D4ED8]' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {initials(r.name)}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-semibold text-[#0F172A] truncate">
                      {r.name}
                      {r.mine && (
                        <span className="ml-1.5 text-[11.5px] font-bold text-[#1D4ED8]">
                          (You)
                        </span>
                      )}
                    </div>
                    <div className="text-[12px] text-[#64748B] truncate">
                      {getTier(r.points).name ?? 'Starter'}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0 tabular-nums">
                  <div className="text-[13.5px] font-bold text-[#0F172A]">
                    {r[key].toLocaleString()} pts
                  </div>
                  <div className="text-[11.5px] text-[#64748B]">
                    {kg(r.recycledKg)}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {rest.length > 3 && (
            <div className="py-2.5 text-center border-t border-slate-100 bg-slate-50/40">
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="text-xs font-semibold text-[#1D4ED8] hover:underline"
              >
                {expanded ? 'Show fewer' : `··· Show ${rest.length - 3} more ranks`}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Pinned "You" Row */}
      {(() => {
        const me = sorted.find((a) => a.mine)
        if (!me) return null
        return (
          <div className="sticky bottom-20 lg:bottom-4 z-10 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-5 py-3 shadow-md flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="text-sm font-extrabold text-[#1D4ED8] tabular-nums">
                #{rank}
              </span>
              <span className="w-8 h-8 rounded-full bg-[#1D4ED8] text-white text-[11px] font-bold grid place-items-center shrink-0">
                {initials(me.name)}
              </span>
              <div className="min-w-0">
                <div className="text-[13.5px] font-bold text-[#0F172A] truncate">
                  {me.name} <span className="text-[#1D4ED8]">(You)</span>
                </div>
                <div className="text-[11.5px] text-[#475569]">
                  {getTier(me.points).name ?? 'Starter'} Tier · {kg(me.recycledKg)} recycled
                </div>
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-[14px] font-extrabold text-[#1D4ED8] tabular-nums">
                {me[key].toLocaleString()} pts
              </div>
              <div className="text-[11px] text-slate-600">{view} Eco-Points</div>
            </div>
          </div>
        )
      })()}
    </div>
  )
}
