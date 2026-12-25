import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Award,
  Bell,
  Coins,
  Lock,
  Menu,
  PanelLeft,
  X,
  type LucideIcon,
} from 'lucide-react'
import { getTier } from '@/data/tiers'
import { useWorkspace } from '@/state/AppContext'
import { api } from '@/services'
import { myt } from '@/lib/format'
import { StaffUserMenu } from './StaffUserMenu'
import { DemoControl } from './DemoControl'
import { LiveQueueBanner } from './LiveQueueBanner'
import { Action, List, Tabs } from './Controls'
import { APCycleLogo } from './uiHelpers'
import { WorkspaceContentSkeleton, useSkeletonPreview } from './skeletons'

const isQueueNotification = (n: { title?: string; message: string }) =>
  /\b(queue|ticket\s+(?:called|skipped|evicted)|now calling)\b/i.test(`${n.title ?? ''} ${n.message}`)

export function Notifications({ page = false }: { page?: boolean }) {
  const { data, run } = useWorkspace()
  const [filter, setFilter] = useState<'All' | 'Unread'>('All')
  const admin = data.me.role === 'ADMIN'
  const notifications = data.notifications.filter((n) => !isQueueNotification(n))
  const visibleUnread = notifications.filter((n) => !n.read).length
  const list = notifications.filter((n) => filter === 'All' || !n.read)
  const markRead = (
    <Action
      secondary
      disabled={!visibleUnread || data.me.status !== 'ACTIVE'}
      onClick={() => run(api.shared.read, 'All notifications marked as read')}
    >
      Mark all as read
    </Action>
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {page && (
          <h1
            className={`m-0 font-extrabold tracking-tight text-[#0F172A] ${
              admin ? 'text-[24px]' : 'text-[22px]'
            }`}
          >
            Notifications
          </h1>
        )}
        {markRead}
      </div>
      <div className={admin ? 'grid gap-4' : 'grid max-w-[820px] gap-4'}>
        <Tabs
          options={[`All (${notifications.length})`, `Unread (${visibleUnread})`]}
          value={`${filter} (${filter === 'All' ? notifications.length : visibleUnread})`}
          set={(v) => setFilter(v.startsWith('Unread') ? 'Unread' : 'All')}
        />
        {!list.length && <List empty="No notifications match this filter.">{null}</List>}
        {(['Today', 'Earlier'] as const).map((label) => {
          const todayKey = myt(Date.now()).slice(0, -5)
          const group = list.filter((n) => (myt(n.at).slice(0, -5) === todayKey) === (label === 'Today'))
          if (!group.length) return null
          return (
            <section key={label}>
              <h2 className="mb-2 text-[11.5px] font-bold uppercase tracking-wider text-slate-500">
                {label}
              </h2>
              <div className="overflow-hidden rounded-xl border border-slate-200/90 bg-white divide-y divide-slate-100 shadow-[0_1px_3px_rgba(15,30,54,0.04)]">
                {group.map((n, i) => {
                  const [head, ...rest] = n.message.split(' · ')
                  return (
                    <div
                      key={`${n.at}-${i}`}
                      className={`flex gap-3 px-4 py-3.5 ${
                        !n.read ? 'border-l-[3px] border-l-[#1D4ED8] bg-blue-50/30' : ''
                      }`}
                    >
                      <div className="w-8 h-8 shrink-0 rounded-lg bg-blue-50 text-[#1D4ED8] flex items-center justify-center mt-0.5">
                        <Bell className="w-4 h-4" />
                      </div>
                      <div className="grow min-w-0">
                        <div className="flex flex-wrap justify-between gap-2">
                          <span className={`text-[13px] ${!n.read ? 'font-bold text-[#0F172A]' : 'font-semibold text-slate-700'}`}>
                            {head}
                          </span>
                          <span className="text-[11.5px] text-slate-500 tabular-nums">
                            {myt(n.at)}
                          </span>
                        </div>
                        {rest.length > 0 && (
                          <p className="mt-0.5 text-[12.5px] text-[#64748B] leading-snug">
                            {rest.join(' · ')}
                          </p>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}

function NotificationPopover({
  onClose,
  onViewAll,
  showViewAll,
}: {
  onClose: () => void
  onViewAll?: () => void
  showViewAll?: boolean
}) {
  const { data, run } = useWorkspace()
  const ref = useRef<HTMLDivElement>(null)
  const notifications = data.notifications.filter((n) => !isQueueNotification(n))
  const unread = notifications.filter((n) => !n.read).length

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  return (
    <div
      ref={ref}
      className="fixed lg:absolute right-3 left-3 lg:left-auto lg:right-0 top-[60px] lg:top-[calc(100%+8px)] lg:w-[340px] bg-white rounded-xl border border-[#E2E8F0] shadow-xl z-40 overflow-hidden ap-pop-in"
    >
      <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-[13px] font-bold text-[#0F172A]">Notifications</span>
          {unread > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-red-50 text-[#B91C1C] text-[10.5px] font-bold tabular-nums">
              {unread} new
            </span>
          )}
        </div>
        {unread > 0 && data.me.status === 'ACTIVE' && (
          <button
            type="button"
            onClick={() => void run(api.shared.read, 'Marked all read')}
            className="text-[11px] font-semibold text-[#1D4ED8] hover:underline"
          >
            Mark all read
          </button>
        )}
      </div>

      <div className="max-h-[300px] overflow-y-auto ap-scroll divide-y divide-slate-100">
        {notifications.length === 0 ? (
          <div className="py-8 text-center text-[12px] text-slate-500">No notifications</div>
        ) : (
          notifications.slice(0, 12).map((n, idx) => {
            const [head, ...rest] = n.message.split(' · ')
            return (
              <div
                key={`${n.at}-${idx}`}
                className={`px-4 py-3 flex items-start gap-2.5 ${!n.read ? 'bg-blue-50/30' : ''}`}
              >
                <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 bg-blue-50 text-[#1D4ED8]">
                  <Bell className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[12px] truncate ${
                        !n.read ? 'font-bold text-[#0F172A]' : 'font-semibold text-slate-700'
                      }`}
                    >
                      {head}
                    </span>
                    {!n.read && (
                      <span className="w-2 h-2 rounded-full bg-[#1D4ED8] shrink-0" />
                    )}
                  </div>
                  {rest.length > 0 && (
                    <p className="text-[11px] text-[#64748B] mt-0.5 leading-snug">
                      {rest.join(' · ')}
                    </p>
                  )}
                  <span className="text-[11px] text-slate-500 mt-1 block tabular-nums">
                    {myt(n.at)}
                  </span>
                </div>
              </div>
            )
          })
        )}
      </div>

      {showViewAll && onViewAll && (
        <button
          type="button"
          onClick={() => {
            onClose()
            onViewAll()
          }}
          className="w-full h-10 border-t border-slate-100 text-[12px] font-semibold text-[#1D4ED8] hover:bg-blue-50/40 transition-colors"
        >
          View all notifications
        </button>
      )}
    </div>
  )
}

export type Page = [string, LucideIcon, ReactNode, string?]

const HIDE_DEFAULT_HEADER = new Set([
  'Unified Workbench',
  'Receive Handover',
  'Recycling Batches',
  'Ops Points & Payouts',
  'Duty Schedule',
  'Live Booth & Queue',
  'Counter Collection',
  'Collected Items',
  'Booth Guide',
  'Leaderboard',
  'Account Status',
  'Notifications',
  'Book Slot',
  'Live Queue',
  'Rewards',
  'My Items',
  // Admin pages render verbatim <h1> headers ported from admin.html
  'Executive Dashboard',
  'Environmental Impact',
  'Reports & Export',
  'Accounts & Moderation',
  'Schedule Oversight',
  'Operations & Audits',
  'Rewards & Ledger',
  'System Settings & Rates',
  'Admin Guide',
])

export function AppShell({
  pages,
  page,
  set,
}: {
  pages: Page[]
  page: string
  set: (v: string) => void
}) {
  const { data, pending, signOut, switchUser } = useWorkspace()
  const { me, demoAccounts } = data
  const admin = me.role === 'ADMIN'
  const campus = me.role === 'CAMPUS_USER'
  const tech = me.role === 'TECHNICIAN'
  const collector = me.role === 'COLLECTOR'
  const unread = data.notifications.filter((n) => !n.read && !isQueueNotification(n)).length
  const nowMs = Date.now()
  const activeCampusTicket = campus
    ? data.tickets.find(
        (t) =>
          (t.donorUserId === me.id || t.visitor === me.id) &&
          (['CALLED', 'SKIPPED'].includes(t.status) ||
            (t.status === 'EVICTED' &&
              Boolean(t.cooldownUntil && Date.parse(t.cooldownUntil) > nowMs))),
      ) ?? null
    : null

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const previewSkeleton = useSkeletonPreview()

  const restricted = me.status === 'DEACTIVATED'
  const nav = restricted ? pages.filter((p) => p[0] === 'Ops Points & Payouts') : pages
  const [title, , body, description] = nav.find((p) => p[0] === page) ?? nav[0]

  const go = (v: string) => {
    set(v)
    setDrawerOpen(false)
    setNotifOpen(false)
    window.scrollTo(0, 0)
  }

  const roleLabel = {
    CAMPUS_USER: 'Campus User',
    COLLECTOR: 'Collector',
    TECHNICIAN: 'Technician',
    ADMIN: 'Admin',
  }[me.role]

  const activeNav = title === 'Counter Collection' ? 'Live Booth & Queue' : title
  const footerNames = new Set([
    'Collection Guide',
    'Booth Guide',
    'Admin Guide',
    'System Settings & Rates',
  ])
  const hiddenNav = new Set([
    'Notifications',
    'Profile',
    'Account Status',
    'Counter Collection',
  ])
  const sidebarItems = pages.filter(([name]) => !hiddenNav.has(name))
  const mainSidebarItems = sidebarItems.filter(([name]) => !footerNames.has(name))
  const footerSidebarItems = sidebarItems.filter(([name]) => footerNames.has(name))

  const bottomShortLabels: Record<typeof me.role, string[]> = {
    CAMPUS_USER: ['Home', 'Book', 'Queue', 'Items'],
    COLLECTOR: ['Schedule', 'Live Booth', 'Items', 'Points'],
    TECHNICIAN: ['Workbench', 'Handovers', 'Batches', 'Ops Pts'],
    ADMIN: ['Dashboard', 'Operations', 'Accounts', 'Schedule'],
  }
  const mobileTabs = restricted
    ? nav.slice(0, 1)
    : admin
      ? [sidebarItems[0], sidebarItems[5], sidebarItems[3], sidebarItems[4]].filter(Boolean)
      : sidebarItems.slice(0, 4)

  const getBadge = (name: string) => {
    const count =
      name === 'Collected Items'
        ? data.items.filter((i) => i.status === 'RECEIVED').length
        : name === 'Receive Handover'
          ? data.handovers.filter((h) => h.status === 'AWAITING').length
          : name === 'Recycling Batches'
            ? data.batches.filter((b) => b.status === 'PENDING_ADMIN').length
            : 0
    const liveDot = name === 'Live Booth & Queue' && Boolean(data.code)
    const cls =
      name === 'Receive Handover'
        ? 'bg-blue-500 text-white'
        : 'bg-amber-400 text-slate-950'
    return { count, liveDot, cls }
  }

  const renderSidebarContent = (inDrawer = false) => {
    const isCollapsed = !inDrawer && collapsed
    const widthCls = inDrawer ? 'w-[256px] h-full' : isCollapsed ? 'w-[72px]' : admin ? 'w-[228px]' : 'w-[256px]'

    const renderNavButton = ([name, Icon]: Page) => {
      const active = name === activeNav
      const isRestrictedItem = restricted && name !== 'Ops Points & Payouts'
      const { count, liveDot, cls } = getBadge(name)
      return (
        <button
          key={name}
          type="button"
          title={name}
          aria-label={isCollapsed ? name + (count ? `, ${count} pending` : '') : undefined}
          aria-current={active ? 'page' : undefined}
          onClick={() => {
            if (!isRestrictedItem) go(name)
          }}
          className={`w-full ${admin ? 'h-[40px]' : 'h-[44px]'} flex items-center ${
            isCollapsed ? 'justify-center px-0' : 'justify-between px-[12px]'
          } rounded-[8px] ${admin ? 'text-[13px]' : 'text-[14.5px]'} leading-none transition-colors ${
            active
              ? 'bg-[#203C6A] text-white font-semibold'
              : isRestrictedItem
                ? 'text-slate-400/75 hover:bg-white/[0.04] cursor-not-allowed'
                : 'text-[#BAC6D8] font-medium hover:bg-[#182846] hover:text-white'
          }`}
        >
          <span className={`relative flex items-center ${admin ? 'gap-[10px]' : 'gap-[12px]'} min-w-0`}>
            <Icon
              className={`${admin ? 'w-[18px] h-[18px]' : 'w-[19px] h-[19px]'} shrink-0 ${
                active ? 'text-white' : isRestrictedItem ? 'text-slate-400/75' : 'text-[#BAC6D8]'
              }`}
              strokeWidth={1.85}
            />
            {isCollapsed && count > 0 && (
              <span
                className={`absolute -top-1 -right-1 translate-x-1 -translate-y-1 min-w-[16px] h-4 px-1 rounded-full grid place-items-center text-[10px] font-bold tabular-nums ${cls}`}
              >
                {count}
              </span>
            )}
            {isCollapsed && liveDot && count === 0 && (
              <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-[#111C33] ap-pulse-dot" />
            )}
            {!isCollapsed && <span className="truncate">{name}</span>}
          </span>
          {!isCollapsed &&
            (isRestrictedItem ? (
              <Lock className="w-3.5 h-3.5 text-slate-400/75 shrink-0" />
            ) : count > 0 ? (
              <span
                className={`h-[18px] min-w-[18px] px-1.5 rounded-full text-[10.5px] font-bold inline-flex items-center justify-center tabular-nums shrink-0 ${cls}`}
              >
                {count}
              </span>
            ) : liveDot ? (
              <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0 ap-pulse-dot" />
            ) : null)}
        </button>
      )
    }

    return (
      <aside
        className={`${widthCls} shrink-0 bg-[#111C33] text-[#BAC6D8] flex flex-col justify-between pt-[18px] pb-[14px] ${
          admin && !inDrawer && !isCollapsed ? 'px-[12px]' : 'px-[16px]'
        } select-none transition-all duration-150 print:hidden`}
      >
        <div className="flex flex-col gap-[18px] w-full flex-1 min-h-0">
          <div
            className={`flex items-center ${
              isCollapsed ? 'justify-center' : 'justify-between px-[4px]'
            } pt-[2px] pb-[4px]`}
          >
            <button
              type="button"
              aria-label={isCollapsed ? 'Expand sidebar' : 'APCycle Home'}
              onClick={
                isCollapsed
                  ? () => setCollapsed(false)
                  : () => go(nav[0][0])
              }
              className="group relative flex items-center gap-[10px] min-w-0 text-left"
            >
              <span className={isCollapsed ? 'group-hover:opacity-0 group-focus-visible:opacity-0' : ''}>
                <APCycleLogo size={admin ? 32 : 36} />
              </span>
              {isCollapsed && (
                <span className="absolute inset-0 flex items-center justify-center rounded-[8px] bg-[#182846] text-white opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100">
                  <PanelLeft className="w-[18px] h-[18px]" />
                </span>
              )}
              {!isCollapsed && (
                <span
                  className={`${
                    admin ? 'text-[18px]' : 'text-[21px]'
                  } font-extrabold text-white tracking-[-0.02em] leading-none truncate`}
                >
                  APCycle
                </span>
              )}
            </button>

            {inDrawer ? (
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close navigation"
                className="w-7 h-7 rounded-[7px] text-slate-300 bg-white/10 hover:bg-white/15 flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            ) : !isCollapsed ? (
              <button
                type="button"
                onClick={() => setCollapsed(true)}
                aria-label="Collapse sidebar"
                className="size-[28px] rounded-[7px] p-[5px] text-[#94A3B8] hover:text-white hover:bg-[#182846] flex items-center justify-center transition-colors shrink-0"
              >
                <PanelLeft className="w-[18px] h-[18px]" />
              </button>
            ) : null}
          </div>

          <nav
            aria-label={`${roleLabel} navigation`}
            className="flex flex-col gap-[4px] w-full flex-1 overflow-y-auto ap-no-scrollbar"
          >
            {mainSidebarItems.map(renderNavButton)}
          </nav>

          {footerSidebarItems.length > 0 && (
            <div className="mt-auto pt-2.5 border-t border-white/10 flex flex-col gap-[4px]">
              {footerSidebarItems.map(renderNavButton)}
            </div>
          )}
        </div>
      </aside>
    )
  }

  return (
    <div
      className={`apcycle-app flex min-h-dvh text-sm text-[#0F172A] ${
        admin ? 'bg-[#F8FAFC]' : 'bg-[#F2F4F5]'
      }`}
    >
      {/* Desktop Collapsible Dark Navy Sidebar */}
      <div className="hidden lg:flex sticky top-0 h-dvh shrink-0 print:hidden">
        {renderSidebarContent(false)}
      </div>

      {/* Mobile Navigation Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex bg-slate-900/50 backdrop-blur-[1.5px] ap-fade-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false)
          }}
        >
          {renderSidebarContent(true)}
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Topbar (56px) */}
        <header className="h-[56px] shrink-0 bg-white border-b border-[#E2E8F0] px-4 sm:px-7 flex items-center justify-between gap-3 sticky top-0 z-30 print:hidden">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            {(collector || campus || admin) && !restricted && (
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Open menu"
                className="lg:hidden w-8 h-8 rounded-lg border border-[#E2E8F0] hover:bg-slate-50 flex items-center justify-center text-slate-600 shrink-0"
              >
                <Menu className="w-4 h-4" />
              </button>
            )}

            {/* Mobile brand logo */}
            <button
              type="button"
              onClick={() => go(nav[0][0])}
              className="lg:hidden flex items-center gap-2 min-w-0 text-left"
            >
              <APCycleLogo size={28} />
              <span className="text-[14.5px] font-extrabold tracking-[-0.02em] text-[#0F172A] truncate">
                APCycle
              </span>
            </button>

            {/* Desktop Breadcrumb */}
            <nav
              aria-label="Breadcrumb"
              className="hidden lg:flex items-center gap-1.5 text-[13px] min-w-0 overflow-x-auto ap-no-scrollbar whitespace-nowrap"
            >
              <button
                type="button"
                onClick={() => go(nav[0][0])}
                className="text-[#64748B] hover:text-[#1D4ED8] font-medium shrink-0 transition-colors"
              >
                {roleLabel}
              </button>
              <span className="text-slate-300 shrink-0">/</span>
              {title === 'Counter Collection' && (
                <>
                  <button
                    type="button"
                    onClick={() => go('Live Booth & Queue')}
                    className="text-[#64748B] hover:text-[#1D4ED8] font-medium shrink-0 transition-colors"
                  >
                    Live Booth & Queue
                  </button>
                  <span className="text-slate-300 shrink-0">/</span>
                </>
              )}
              <span className="text-[#0F172A] font-semibold shrink-0 tabular-nums">{title}</span>
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <DemoControl />
            {!restricted && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((v) => !v)}
                  aria-label="Notifications"
                  className="relative w-9 h-9 rounded-lg border border-[#E2E8F0] bg-white hover:bg-slate-50 flex items-center justify-center text-[#334155] transition-colors"
                >
                  <Bell className="w-4 h-4" />
                  {unread > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-[#DC2626] text-white text-[10.5px] font-bold flex items-center justify-center border-2 border-white tabular-nums">
                      {unread}
                    </span>
                  )}
                </button>
                {notifOpen && (
                  <NotificationPopover
                    onClose={() => setNotifOpen(false)}
                    showViewAll={campus || admin}
                    onViewAll={() => go('Notifications')}
                  />
                )}
              </div>
            )}

            {!admin && (
              <button
                type="button"
                onClick={() => go(campus ? 'Rewards' : 'Ops Points & Payouts')}
                className="h-9 px-2.5 sm:px-3 rounded-lg bg-white hover:bg-slate-50 border border-[#E2E8F0] text-[#0F172A] text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors tabular-nums"
              >
                <Coins className="w-3.5 h-3.5 text-blue-700" />
                <span>{campus ? me.ecoPoints : me.opsPointsBalance} pts</span>
              </button>
            )}

            <div className="pl-2 sm:pl-3 border-l border-[#E2E8F0]">
              <StaffUserMenu
                me={me}
                signOut={signOut}
                switchUser={switchUser}
                demoAccounts={demoAccounts}
                go={go}
              />
            </div>
          </div>
        </header>

        {/* Mobile context breadcrumb strip for Technician */}
        {tech && (
          <div className="lg:hidden h-[34px] flex items-center gap-1.5 border-b border-slate-200 bg-white px-4 text-[12px] text-[#64748B] print:hidden">
            <span>Technician</span>
            <span className="text-slate-300">/</span>
            <strong className="text-[#0F172A] font-semibold">{title}</strong>
          </div>
        )}

        {/* Main Content Canvas */}
        <main
          key={title}
          aria-busy={pending}
          className={`flex-1 w-full mx-auto min-w-0 px-4 sm:px-7 py-5 sm:py-6 pb-[88px] lg:pb-9 space-y-5 ${
            admin ? 'max-w-[1156px]' : 'max-w-[1220px]'
          }`}
        >
          {!HIDE_DEFAULT_HEADER.has(title) && !previewSkeleton && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1
                className={`m-0 tracking-tight text-[#0F172A] ${
                  admin
                    ? 'text-[22px] sm:text-[24px] font-bold leading-tight'
                    : 'text-[20px] sm:text-[22px] font-extrabold leading-[30px]'
                }`}
              >
                {title === 'Profile' ? 'Profile & Campus ID' : title}
              </h1>

              {title === 'Dashboard' && campus ? (
                <div className="flex flex-wrap items-center gap-3 text-[13px] text-slate-700">
                  <span className="flex items-center gap-1.5">
                    Level:{' '}
                    <strong className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-slate-100 px-2 py-0.5 text-xs font-bold">
                      <Award className="w-3 h-3" />
                      {getTier(me.ecoPoints).name ?? 'New Recycler'}
                    </strong>
                  </span>
                  <span>
                    Eco-Points: <strong className="text-[#1D4ED8] tabular-nums">{me.ecoPoints} pts</strong>
                  </span>
                  <span>
                    Strikes:{' '}
                    <strong className="text-emerald-700 tabular-nums">{me.strikeCount ?? 0}/5</strong>
                  </span>
                </div>
              ) : description && admin ? (
                <p className="text-[13px] text-[#64748B]">{description}</p>
              ) : null}
            </div>
          )}

          {me.status !== 'ACTIVE' && (
            <div
              role="alert"
              className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] font-medium text-amber-900"
            >
              {restricted
                ? me.opsPointsBalance === 0
                  ? 'Account deactivated · Navigation is restricted to Ops Points & Payouts (read-only payout history).'
                  : 'Account deactivated · Navigation is restricted to Ops Points & Payouts. Only remaining earned points can be withdrawn.'
                : 'Account suspended · Read-only mode. Booking, Live Queue Check-In, Reward Redemption, and Profile Name Editing are disabled.'}
            </div>
          )}

          {campus && activeCampusTicket && (
            <LiveQueueBanner
              ticket={activeCampusTicket}
              roleLabel="campus"
              onOpenQueue={page !== 'Live Queue' ? () => go('Live Queue') : undefined}
            />
          )}

          {previewSkeleton ? (
            <WorkspaceContentSkeleton label={`Loading ${title}…`} />
          ) : (
            body
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation (68px) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed inset-x-0 bottom-0 z-30 h-[calc(68px+env(safe-area-inset-bottom))] pb-[env(safe-area-inset-bottom)] bg-white border-t border-[#E2E8F0] px-2 flex items-center print:hidden"
      >
        {[
          ...mobileTabs,
          ...(campus || admin ? ([['More', Menu, null] as Page]) : []),
        ].map(([n, Icon], i) => {
          const isMore = n === 'More'
          const current = isMore
            ? !mobileTabs.some((t) => t[0] === activeNav)
            : activeNav === n
          const { count, liveDot } = getBadge(n)
          const label = isMore
            ? 'More'
            : restricted
              ? 'Points'
              : bottomShortLabels[me.role][i] ?? n
          return (
            <button
              key={n}
              type="button"
              onClick={() => (isMore ? setDrawerOpen(true) : go(n))}
              className="flex-1 h-[52px] flex flex-col items-center justify-center gap-1 relative"
            >
              <span
                className={`relative w-10 h-[26px] rounded-lg flex items-center justify-center transition-colors ${
                  current ? 'bg-[#DBEAFE] text-[#1D4ED8]' : 'text-[#334155]'
                }`}
              >
                <Icon className="w-[18px] h-[18px]" />
                {count > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[14px] h-[14px] px-0.5 rounded-full bg-[#DC2626] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {count}
                  </span>
                )}
                {liveDot && count === 0 && (
                  <span className="absolute -top-0.5 right-0.5 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white ap-pulse-dot" />
                )}
              </span>
              <span
                className={`text-[11px] leading-none ${
                  current ? 'text-[#1D4ED8] font-semibold' : 'text-[#334155] font-medium'
                }`}
              >
                {label}
              </span>
            </button>
          )
        })}
      </nav>
    </div>
  )
}
