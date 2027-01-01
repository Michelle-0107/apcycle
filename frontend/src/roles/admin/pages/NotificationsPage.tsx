import { BoundedSelect } from '@/shared/components/BoundedSelect'
import { notificationTarget } from '@/lib/notificationTarget'
import { useState } from 'react'
import {
  AlertTriangle,
  Calendar,
  ChevronRight,
  Info,
  Package,
  Search,
} from 'lucide-react'
import { api } from '@/services'
import { useWorkspace } from '@/state/AppContext'
import { isQueueNotification, myt } from '@/lib/format'
import { CenteredModal } from '@/shared/components/CenteredModal'
import { displayText, notificationMessage } from '@/shared/components/referenceLabels'
import type { Dashboard } from '@/types'
import type { AdminNavPayload } from './DashboardPage'

type NotifCategory =
  | 'All'
  | 'Unread'
  | 'Operations'
  | 'Schedule & Compliance'
  | 'Accounts & Rewards'

interface DecoratedNotif {
  id: string
  title: string
  message: string
  at: string
  unread: boolean
  category: Exclude<NotifCategory, 'All' | 'Unread'>
  badge: string
  tone: 'error' | 'warning' | 'info'
  icon: 'hazard' | 'drop' | 'batch'
  targetPage: string
  targetPayload?: AdminNavPayload
}

function resolveAdminNotificationRoute(
  n: Dashboard['notifications'][number],
): Pick<DecoratedNotif, 'category' | 'badge' | 'tone' | 'icon' | 'targetPage' | 'targetPayload'> {
  const route = notificationTarget('ADMIN', n)
  const urgent = ['STAKE_LOCKED','ACCOUNT_SUSPENDED','SLA_RISK'].includes(n.kind)
  const schedule = n.category === 'SCHEDULE_COMPLIANCE'
  const review = schedule || n.kind === 'BATCH_PENDING_ADMIN'
  return {
    category: schedule ? 'Schedule & Compliance' : n.category === 'ACCOUNTS_REWARDS' ? 'Accounts & Rewards' : 'Operations',
    badge: urgent || review ? 'Action Needed' : displayText(n.title),
    tone: urgent ? 'error' : review ? 'warning' : 'info',
    icon: urgent ? 'hazard' : schedule ? 'drop' : 'batch',
    targetPage: route?.page ?? 'Notifications',
    targetPayload: route?.payload,
  }
}

export function NotificationsPage({
  go,
}: {
  go?: (page: string, payload?: AdminNavPayload) => void
}) {
  const { data, run, unread, pending } = useWorkspace()
  const [tab, setTab] = useState<NotifCategory>('All')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [detail, setDetail] = useState<DecoratedNotif | null>(null)

  const decorated: DecoratedNotif[] = data.notifications
    .filter((n) => !isQueueNotification(n))
    .map((n) => {
      const route = resolveAdminNotificationRoute(n)

      return {
        id: n.id,
        title: displayText(n.title, data),
        message: notificationMessage(n, data),
        at: n.at,
        unread: !n.read,
        ...route,
      }
    })

  const q = search.trim().toLowerCase()
  const filtered = decorated.filter((n) => {
    if (tab === 'Unread' && !n.unread) return false
    if (tab !== 'All' && tab !== 'Unread' && n.category !== tab) return false
    if (q && !`${n.title} ${n.message} ${n.badge}`.toLowerCase().includes(q)) return false
    return true
  })

  const pageSize = 5
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const curPage = Math.min(Math.max(1, page), totalPages)
  const start = (curPage - 1) * pageSize
  const pageRows = filtered.slice(start, start + pageSize)

  const iconBox = (n: DecoratedNotif, size = 'w-[36px] h-[36px]') => {
    const cls =
      n.tone === 'error'
        ? 'bg-[#FCE8E6] text-[#C5221F]'
        : n.tone === 'warning'
          ? 'bg-[#FEF3C7] text-[#8A5A00]'
          : 'bg-[#DBEAFE] text-[#1E40AF]'
    return (
      <div className={`${size} rounded-[10px] ${cls} flex items-center justify-center shrink-0`}>
        {n.icon === 'hazard' ? (
          <AlertTriangle className="w-[18px] h-[18px]" />
        ) : n.icon === 'drop' ? (
          <Calendar className="w-[18px] h-[18px]" />
        ) : (
          <Package className="w-[18px] h-[18px]" />
        )}
      </div>
    )
  }

  const badgePill = (label: string, tone: DecoratedNotif['tone']) => {
    const cls =
      tone === 'error'
        ? 'bg-[#FCE8E6] text-[#C5221F]'
        : tone === 'warning'
          ? 'bg-[#FEF3C7] text-[#8A5A00]'
          : 'bg-[#DBEAFE] text-[#1E40AF]'
    return (
      <span
        className={`inline-flex items-center px-[10px] py-[3px] rounded-full text-[12px] font-semibold whitespace-nowrap ${cls}`}
      >
        {label}
      </span>
    )
  }

  return (
    <div className="space-y-[20px] max-w-[1156px]">
      <div className="flex items-center justify-between gap-2 lg:flex-wrap lg:gap-3">
        <h1 className="text-[22px] sm:text-[26px] font-bold text-[#0F172A] leading-tight">
          Notifications
        </h1>
        <button
          type="button"
          disabled={pending || unread === 0}
          onClick={() => run(api.shared.read, 'All notifications marked as read')}
          className="max-lg:h-8 max-lg:px-2.5 max-lg:py-0 max-lg:text-xs shrink-0 whitespace-nowrap h-[38px] px-[14px] rounded-[8px] bg-white border border-[#E2E8F0] hover:bg-[#F8FAFC] disabled:opacity-50 text-[13px] font-semibold text-[#0F172A] transition whitespace-nowrap"
        >
          Mark all as read
        </button>
      </div>

      {/* Category Underline Tabs + Search */}
      <div className="max-lg:gap-2 max-lg:border-0 border-b border-[#E2E8F0] flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="flex items-center gap-[20px] lg:overflow-x-auto max-lg:gap-3 no-scrollbar">
          {(
            [
              ['All', decorated.length],
              ['Unread', unread],
              ['Operations', null],
              ['Schedule & Compliance', null],
              ['Accounts & Rewards', null],
            ] as [NotifCategory, number | null][]
          ).map(([label, count]) => {
            const active = tab === label
            return (
              <button
                key={label}
                type="button"
                onClick={() => {
                  setTab(label)
                  setPage(1)
                }}
                className={`${count === null ? 'max-lg:hidden' : 'max-lg:text-xs max-lg:gap-1'} inline-flex items-center gap-[6px] pb-[12px] pt-[8px] border-b-2 text-[14px] whitespace-nowrap transition ${
                  active
                    ? 'border-[#1D4ED8] text-[#0F172A] font-semibold'
                    : 'border-transparent text-[#475569] font-medium hover:text-[#0F172A]'
                }`}
              >
                <span>{label}</span>
                {count !== null && (
                  <span
                    className={`px-[8px] py-[2px] rounded-full text-[11px] font-semibold tabular-nums ${
                      active ? 'bg-[#DBEAFE] text-[#1D4ED8]' : 'bg-[#F1F5F9] text-[#475569]'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            )
          })}
          <BoundedSelect
            ariaLabel="Notification category"
            value={tab === 'Unread' ? 'All' : tab}
            options={[
              { value: 'All', label: 'All categories' },
              { value: 'Operations', label: 'Operations' },
              { value: 'Schedule & Compliance', label: 'Schedule & Compliance' },
              { value: 'Accounts & Rewards', label: 'Accounts & Rewards' },
            ]}
            onChange={(value) => {
              if (value === 'All' || value === 'Operations' || value === 'Schedule & Compliance' || value === 'Accounts & Rewards') {
                setTab(value)
                setPage(1)
              }
            }}
            compact
            minMenuWidth={230}
            triggerClassName="lg:hidden ml-auto flex-1 max-w-[240px] rounded-xl font-medium bg-white border-slate-200 text-slate-800 shadow-[0_1px_2px_rgba(15,30,54,0.03)]"
          />
        </div>
        <div className="max-lg:order-first max-lg:pb-0 pb-[8px] shrink-0">
          <div className="h-[38px] w-full lg:w-[280px] rounded-[8px] bg-white border border-[#E2E8F0] px-[12px] flex items-center gap-[8px]">
            <Search className="w-4 h-4 text-[#64748B] shrink-0" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder="Search ID, ticket, or staff..."
              className="w-full text-[13px] text-[#0F172A] placeholder:text-[#64748B] focus:outline-none bg-transparent"
            />
          </div>
        </div>
      </div>

      {/* List */}
      <section className="bg-white border border-[#E2E8F0] rounded-[12px] divide-y divide-[#E2E8F0] overflow-hidden">
        {pageRows.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-2">
            <div className="text-[15px] font-bold text-[#0F172A]">No matching notifications</div>
            <p className="text-[13px] text-[#64748B]">
              Clear your search or choose another category.
            </p>
            <button
              type="button"
              onClick={() => {
                setTab('All')
                setSearch('')
              }}
              className="mt-2 h-9 px-4 rounded-[8px] bg-[#1D4ED8] text-white text-[13px] font-semibold"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          pageRows.map((n) => (
            <button
              key={n.id}
              type="button"
              disabled={pending && n.unread}
              onClick={() => {
                setDetail(n)
                if (n.unread) void run(() => api.shared.read({ id: n.id }), '')
              }}
              className="max-sm:p-3 max-lg:grid max-lg:grid-cols-[8px_minmax(0,1fr)_auto] max-lg:gap-x-2 max-lg:gap-y-0 max-lg:items-start w-full text-left px-[20px] py-[16px] flex items-center gap-[14px] hover:bg-[#F8FAFC] transition"
            >
              <span
                className={`max-lg:mt-1.5 max-lg:row-start-1 max-lg:col-start-1 w-[8px] h-[8px] rounded-full shrink-0 ${
                  n.unread ? 'bg-[#1D4ED8]' : 'bg-transparent'
                }`}
              >
                {n.unread && <span className="sr-only">Unread</span>}
              </span>
              <span className="hidden lg:contents">{iconBox(n)}</span>
              <div className="max-lg:contents flex-1 min-w-0 flex flex-wrap items-center gap-[10px]">
                <span
                  className={`max-lg:row-start-1 max-lg:col-start-2 text-[14px] max-lg:[overflow-wrap:anywhere] lg:truncate max-w-full ${
                    n.unread ? 'font-semibold text-[#0F172A]' : 'font-medium text-[#334155]'
                  }`}
                >
                  {n.title}
                </span>
                <span className="lg:contents max-lg:row-start-1 max-lg:col-start-3 max-lg:justify-self-end max-lg:[&_span]:text-[11px] max-lg:[&_span]:px-1.5">
                  {n.badge === n.title ? (
                    <>
                      <span className="hidden lg:contents">{badgePill(n.badge, n.tone)}</span>
                      <span className="lg:hidden">{badgePill(n.unread ? 'New' : 'Read', n.tone)}</span>
                    </>
                  ) : badgePill(n.badge, n.tone)}
                </span>
              </div>
              <div className="max-lg:row-start-2 max-lg:col-start-2 max-lg:col-end-4 max-lg:justify-between max-lg:mt-1.5 flex items-center gap-[12px] shrink-0">
                <span className="text-[12px] text-[#64748B] whitespace-nowrap tabular-nums">
                  {myt(n.at)}
                </span>
                <ChevronRight className="w-4 h-4 text-[#94A3B8]" />
              </div>
            </button>
          ))
        )}
      </section>

      {/* Pagination */}
      <div className="max-lg:justify-start max-lg:pr-14 flex flex-wrap items-center justify-between gap-3 pt-[4px]">
        <span className="text-[13px] text-[#64748B] tabular-nums">
          Showing {filtered.length === 0 ? 0 : start + 1}–{start + pageRows.length} of{' '}
          {filtered.length} notifications
        </span>
        <div className="max-lg:flex-wrap flex items-center gap-[6px]">
          {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPage(p)}
              className={`w-[32px] h-[32px] rounded-[8px] text-[13px] flex items-center justify-center tabular-nums transition ${
                curPage === p
                  ? 'bg-[#0F172A] text-white font-bold'
                  : 'bg-white border border-[#E2E8F0] text-[#475569] font-medium hover:bg-[#F8FAFC]'
              }`}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      {/* 656px Detail Modal */}
      {detail && (
        <CenteredModal
          title={detail.title}
          subtitle={myt(detail.at)}
          headerBadge={badgePill(detail.badge, detail.tone)}
          maxWidthCls="sm:max-w-[656px]"
          maxHeightCls="max-h-[90vh]"
          onRequestClose={() => setDetail(null)}
          footer={
            <div className="flex items-center justify-end gap-[12px]">
              <button
                type="button"
                onClick={() => setDetail(null)}
                className="h-[42px] px-[16px] rounded-[8px] bg-white border border-[#E2E8F0] hover:bg-[#F1F5F9] text-[14px] font-semibold text-[#334155]"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = detail
                  setDetail(null)
                  go?.(target.targetPage, target.targetPayload)
                }}
                className="h-[42px] px-[18px] rounded-[8px] bg-[#1D4ED8] hover:bg-[#1E40AF] text-[14px] font-semibold text-white"
              >
                Open {detail.targetPage.split(' ')[0]}
              </button>
            </div>
          }
        >
          <div className="flex items-start gap-[14px]">
            {iconBox(detail, 'w-[48px] h-[48px]')}
            <div className="flex-1 min-w-0 bg-[#F8FAFC] border border-[#E2E8F0] rounded-[9px] px-[14px] py-[12px] text-[14px] text-[#0F172A] leading-[21px]">
              {detail.message}
            </div>
          </div>
          <div className="border border-[#E2E8F0] rounded-[9px] px-[14px] divide-y divide-[#E2E8F0] text-[14px]">
            <div className="py-[10px] flex items-start gap-[12px]">
              <span className="text-[#475569] w-[138px] shrink-0">Category</span>
              <span className="font-medium text-[#0F172A]">{detail.category}</span>
            </div>
            <div className="py-[10px] flex items-start gap-[12px]">
              <span className="text-[#475569] w-[138px] shrink-0">Target Module</span>
              <span className="font-medium text-[#0F172A]">{detail.targetPage}</span>
            </div>
          </div>
          <div
            className={`rounded-[8px] px-[12px] py-[11px] flex items-start gap-[10px] text-[13px] font-medium leading-[19px] ${
              detail.tone === 'error'
                ? 'bg-[#FCE8E6] text-[#C5221F]'
                : detail.tone === 'warning'
                  ? 'bg-[#FEF3C7] text-[#8A5A00]'
                  : 'bg-[#DBEAFE] text-[#1E40AF]'
            }`}
          >
            <Info className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Open the linked page to take action.
            </span>
          </div>
        </CenteredModal>
      )}
    </div>
  )
}
