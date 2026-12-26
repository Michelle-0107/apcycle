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
import type { Dashboard } from '@/types'
import type { AdminNavPayload } from './DashboardPage'

type NotifCategory =
  | 'All'
  | 'Unread'
  | 'Operations'
  | 'Schedule & Compliance'
  | 'Accounts & Rewards'

interface DecoratedNotif {
  idx: number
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
  data: Dashboard,
): Pick<
  DecoratedNotif,
  'category' | 'badge' | 'tone' | 'icon' | 'targetPage' | 'targetPayload'
> {
  const lower = `${n.title ?? ''} ${n.message}`.toLowerCase()
  const isHazardText = /hazard|overdue|swollen/.test(lower)
  const isUrgentAccount = /locked|suspend|ban/.test(lower)

  const matchAccountId = (segment?: string) => {
    if (segment) return segment
    return (
      data.accounts.find((a) => n.message.includes(a.id) || n.message.includes(a.name))?.id
    )
  }
  const matchBatchId = (segment?: string) => {
    if (segment) return segment
    return data.batches.find((b) => n.message.includes(b.id))?.id
  }
  const matchSlotId = (segment?: string) => {
    if (segment) return segment
    return data.slots.find((s) => n.message.includes(s.id))?.id
  }

  if (n.targetUrl) {
    try {
      const parsed = new URL(n.targetUrl, 'https://apcycle.local')
      const path = parsed.pathname.replace(/\/+$/, '')
      const parts = path.split('/').filter(Boolean)
      const thirdSegment = parts.length >= 3 ? decodeURIComponent(parts[2]) : undefined

      if (path === '/admin/accounts' || path.startsWith('/admin/accounts/')) {
        const accountId = matchAccountId(thirdSegment ?? parsed.searchParams.get('accountId') ?? undefined)
        return {
          category: 'Accounts & Rewards',
          badge: isUrgentAccount ? 'Action Needed' : 'Account',
          tone: isUrgentAccount ? 'error' : 'info',
          icon: isUrgentAccount ? 'hazard' : 'batch',
          targetPage: 'Accounts & Moderation',
          targetPayload: accountId ? { accountId } : undefined,
        }
      }
      if (path === '/admin/schedule' || path.startsWith('/admin/schedule/')) {
        const slotId = matchSlotId(thirdSegment ?? parsed.searchParams.get('slotId') ?? undefined)
        return {
          category: 'Schedule & Compliance',
          badge: 'Schedule',
          tone: 'warning',
          icon: 'drop',
          targetPage: 'Schedule Oversight',
          targetPayload: slotId ? { slotId } : undefined,
        }
      }
      if (path === '/admin/batches' || path.startsWith('/admin/batches/')) {
        const batchId = matchBatchId(thirdSegment ?? parsed.searchParams.get('batchId') ?? undefined)
        return {
          category: 'Operations',
          badge: /pending/.test(lower) ? 'Action Needed' : 'Batch',
          tone: /pending/.test(lower) ? 'warning' : 'info',
          icon: 'batch',
          targetPage: 'Operations & Audits',
          targetPayload: batchId
            ? { opsTab: 'Recycling Batches', batchId }
            : { opsTab: 'Recycling Batches' },
        }
      }
      if (
        path === '/admin/items' ||
        path.startsWith('/admin/items/') ||
        path === '/admin/operations' ||
        path.startsWith('/admin/operations/')
      ) {
        return {
          category: 'Operations',
          badge: isHazardText ? 'Action Needed' : 'Operations',
          tone: isHazardText ? 'error' : 'info',
          icon: isHazardText ? 'hazard' : 'batch',
          targetPage: 'Operations & Audits',
          targetPayload: { opsTab: 'Tech Workload' },
        }
      }
      if (path === '/admin/audits' || path.startsWith('/admin/audits/')) {
        return {
          category: 'Operations',
          badge: 'Audit',
          tone: 'info',
          icon: 'batch',
          targetPage: 'Operations & Audits',
          targetPayload: { opsTab: 'Audit Logs' },
        }
      }
      if (path === '/admin/rewards' || path.startsWith('/admin/rewards/')) {
        return {
          category: 'Accounts & Rewards',
          badge: 'Rewards',
          tone: 'info',
          icon: 'batch',
          targetPage: 'Rewards & Ledger',
        }
      }
      if (path === '/admin/settings' || path.startsWith('/admin/settings/')) {
        return {
          category: 'Operations',
          badge: 'Settings',
          tone: 'info',
          icon: 'batch',
          targetPage: 'System Settings & Rates',
        }
      }
      if (path === '/admin/reports' || path.startsWith('/admin/reports/')) {
        return {
          category: 'Operations',
          badge: 'Reports',
          tone: 'info',
          icon: 'batch',
          targetPage: 'Reports & Export',
        }
      }
      if (path === '/admin/impact' || path.startsWith('/admin/impact/')) {
        return {
          category: 'Operations',
          badge: 'Impact',
          tone: 'info',
          icon: 'batch',
          targetPage: 'Environmental Impact',
        }
      }
    } catch {
      // Fall through to message text heuristics if targetUrl is malformed
    }
  }

  const isReward = /reward|voucher/.test(lower)
  const isAccount = /account|suspend|invite|stake/.test(lower)
  const isSchedule = /drop|slot|shift|booth/.test(lower)
  const isBatch = /batch|recycl/.test(lower)

  if (isHazardText) {
    return {
      category: 'Operations',
      badge: 'Action Needed',
      tone: 'error',
      icon: 'hazard',
      targetPage: 'Operations & Audits',
      targetPayload: { opsTab: 'Tech Workload' },
    }
  }
  if (isReward) {
    return {
      category: 'Accounts & Rewards',
      badge: 'Rewards',
      tone: 'info',
      icon: 'batch',
      targetPage: 'Rewards & Ledger',
    }
  }
  if (isAccount) {
    const accountId = matchAccountId()
    return {
      category: 'Accounts & Rewards',
      badge: isUrgentAccount ? 'Action Needed' : 'Account',
      tone: isUrgentAccount ? 'error' : 'info',
      icon: isUrgentAccount ? 'hazard' : 'batch',
      targetPage: 'Accounts & Moderation',
      targetPayload: accountId ? { accountId } : undefined,
    }
  }
  if (isSchedule) {
    const slotId = matchSlotId()
    return {
      category: 'Schedule & Compliance',
      badge: 'Schedule',
      tone: 'warning',
      icon: 'drop',
      targetPage: 'Schedule Oversight',
      targetPayload: slotId ? { slotId } : undefined,
    }
  }
  const batchId = isBatch ? matchBatchId() : undefined
  return {
    category: 'Operations',
    badge: isBatch ? 'Batch' : 'Operations',
    tone: 'info',
    icon: 'batch',
    targetPage: 'Operations & Audits',
    targetPayload: isBatch
      ? batchId
        ? { opsTab: 'Recycling Batches', batchId }
        : { opsTab: 'Recycling Batches' }
      : undefined,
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
    .map((n, idx) => {
      const [head, ...rest] = n.message.split(' · ')
      const route = resolveAdminNotificationRoute(n, data)

      return {
        idx,
        title: head,
        message: rest.length ? rest.join(' · ') : n.message,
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[22px] sm:text-[26px] font-bold text-[#0F172A] leading-tight">
          Notifications
        </h1>
        <button
          type="button"
          disabled={pending || unread === 0}
          onClick={() => run(api.shared.read, 'All notifications marked as read')}
          className="h-[38px] px-[14px] rounded-[8px] bg-white border border-[#E2E8F0] hover:bg-[#F8FAFC] disabled:opacity-50 text-[13px] font-semibold text-[#0F172A] transition whitespace-nowrap"
        >
          Mark all as read
        </button>
      </div>

      {/* Category Underline Tabs + Search */}
      <div className="border-b border-[#E2E8F0] flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="flex items-center gap-[20px] overflow-x-auto no-scrollbar">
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
                className={`inline-flex items-center gap-[6px] pb-[12px] pt-[8px] border-b-2 text-[14px] whitespace-nowrap transition ${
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
        </div>
        <div className="pb-[8px] shrink-0">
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
              Try clearing your search query or switching category tabs.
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
              key={n.idx}
              type="button"
              onClick={() => setDetail(n)}
              className="w-full text-left px-[20px] py-[16px] flex items-center gap-[14px] hover:bg-[#F8FAFC] transition"
            >
              <span
                className={`w-[8px] h-[8px] rounded-full shrink-0 ${
                  n.unread ? 'bg-[#1D4ED8]' : 'bg-transparent'
                }`}
              />
              {iconBox(n)}
              <div className="flex-1 min-w-0 flex flex-wrap items-center gap-[10px]">
                <span
                  className={`text-[14px] truncate max-w-full ${
                    n.unread ? 'font-semibold text-[#0F172A]' : 'font-medium text-[#334155]'
                  }`}
                >
                  {n.title}
                </span>
                {badgePill(n.badge, n.tone)}
              </div>
              <div className="flex items-center gap-[12px] shrink-0">
                <span className="hidden sm:inline text-[12px] text-[#64748B] whitespace-nowrap tabular-nums">
                  {myt(n.at)}
                </span>
                <ChevronRight className="w-4 h-4 text-[#94A3B8]" />
              </div>
            </button>
          ))
        )}
      </section>

      {/* Pagination */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-[4px]">
        <span className="text-[13px] text-[#64748B] tabular-nums">
          Showing {filtered.length === 0 ? 0 : start + 1}–{start + pageRows.length} of{' '}
          {filtered.length} notifications
        </span>
        <div className="flex items-center gap-[6px]">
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
              Open the target console page to take live APCycle v3 administrative action.
            </span>
          </div>
        </CenteredModal>
      )}
    </div>
  )
}
