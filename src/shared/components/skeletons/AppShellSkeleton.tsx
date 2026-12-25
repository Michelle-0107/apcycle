import {
  SkeletonBlock,
  SkeletonCard,
  SkeletonChart,
  SkeletonCircle,
  SkeletonPageHeader,
  SkeletonRegion,
  SkeletonTable,
} from './SkeletonPrimitives'

/**
 * Shared Phase 1 generic content-area skeleton (page header, 4 KPI cards,
 * 2-column table + circle/chart cards). Used inside `AppShell` and `AppShellSkeleton`.
 */
export function WorkspaceContentSkeleton({
  label = 'Loading page…',
}: {
  label?: string
}) {
  return (
    <SkeletonRegion label={label} className="space-y-5">
      <div aria-hidden="true" className="space-y-5">
        <SkeletonPageHeader withSubtitle withAction />

        {/* 4 KPI Stat Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <SkeletonCard
              key={i}
              className="p-4 flex items-center gap-3 max-[460px]:flex-col max-[460px]:items-start"
            >
              <SkeletonBlock className="size-10 max-[767px]:size-9 rounded-[10px]" />
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <SkeletonBlock className="h-3 w-20 max-w-full rounded-[4px]" />
                <SkeletonBlock className="h-6 w-14 rounded-[5px]" />
              </div>
            </SkeletonCard>
          ))}
        </div>

        {/* Primary 2-Column Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,2.2fr)_minmax(245px,0.8fr)] gap-4">
          <SkeletonTable rows={5} columns={5} toolbar header pagination />
          <div className="flex flex-col gap-4 max-[1000px]:grid max-[1000px]:grid-cols-2 max-[767px]:grid-cols-1">
            <SkeletonCard header className="pb-5">
              <div className="flex flex-col items-center gap-4 px-5 pt-5">
                <SkeletonCircle size={124} />
                <div className="w-full space-y-2">
                  <div className="flex justify-between">
                    <SkeletonBlock className="h-3 w-20 rounded-[4px]" />
                    <SkeletonBlock className="h-3 w-12 rounded-[4px]" />
                  </div>
                  <SkeletonBlock className="h-2 w-full rounded-full" />
                </div>
              </div>
            </SkeletonCard>
            <SkeletonChart bars={6} heightClassName="h-[220px]" />
          </div>
        </div>
      </div>
    </SkeletonRegion>
  )
}

/**
 * Full-shell skeleton matching `AppShell.tsx` (dark-blue `#111C33` sidebar,
 * 56px topbar, main canvas, and mobile bottom nav).
 * Reserved for top-level lazy role bundle Suspense & initial session hydration.
 */
export function AppShellSkeleton({
  variant = 'default',
  label = 'Loading workspace…',
}: {
  variant?: 'default' | 'admin'
  label?: string
}) {
  const admin = variant === 'admin'
  const sidebarWidth = admin ? 'w-[228px] px-[12px]' : 'w-[256px] px-[16px]'
  const navRowHeight = admin ? 'h-[40px]' : 'h-[44px]'
  const mainMaxWidth = admin ? 'max-w-[1156px]' : 'max-w-[1220px]'
  const navWidths = ['68%', '76%', '60%', '72%', '56%', '64%']

  return (
    <div
      role="status"
      aria-busy="true"
      className={`apcycle-app flex min-h-dvh text-sm text-[#0F172A] ${
        admin ? 'bg-[#F8FAFC]' : 'bg-[#F2F4F5]'
      }`}
    >
      <span className="sr-only">{label}</span>

      {/* Desktop Sticky Dark Navy Sidebar */}
      <aside
        aria-hidden="true"
        className={`hidden lg:flex sticky top-0 h-dvh shrink-0 flex-col justify-between bg-[#111C33] pt-[18px] pb-[14px] select-none ${sidebarWidth}`}
      >
        <div className="flex flex-col gap-[18px] w-full flex-1 min-h-0">
          {/* Brand row */}
          <div className="flex items-center justify-between px-[4px] pt-[2px] pb-[4px]">
            <div className="flex items-center gap-[10px]">
              <SkeletonBlock
                tone="dark"
                className={`${admin ? 'size-8' : 'size-9'} rounded-[9px]`}
              />
              <SkeletonBlock tone="dark" className="h-5 w-24 rounded-[5px]" />
            </div>
            <SkeletonBlock tone="dark" className="size-[28px] rounded-[7px]" />
          </div>

          {/* Primary nav items */}
          <div className="flex flex-col gap-[4px] w-full flex-1">
            {navWidths.map((width, idx) => (
              <div
                key={idx}
                className={`flex w-full items-center gap-[12px] rounded-[8px] px-[12px] ${navRowHeight} ${
                  idx === 0 ? 'bg-[#203C6A]' : ''
                }`}
              >
                <SkeletonBlock tone="dark" className="size-[19px] rounded-[5px]" />
                <SkeletonBlock
                  tone="dark"
                  className="h-3.5 rounded-[4px]"
                  style={{ width }}
                />
              </div>
            ))}
          </div>

          {/* Footer nav items */}
          <div className="mt-auto pt-2.5 border-t border-white/10 flex flex-col gap-[4px]">
            {['62%', '54%'].map((width, idx) => (
              <div
                key={idx}
                className={`flex w-full items-center gap-[12px] rounded-[8px] px-[12px] ${navRowHeight}`}
              >
                <SkeletonBlock tone="dark" className="size-[19px] rounded-[5px]" />
                <SkeletonBlock
                  tone="dark"
                  className="h-3.5 rounded-[4px]"
                  style={{ width }}
                />
              </div>
            ))}
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Topbar (56px) */}
        <header
          aria-hidden="true"
          className="h-[56px] shrink-0 bg-white border-b border-solid border-[#E2E8F0] px-4 sm:px-7 flex items-center justify-between gap-3 sticky top-0 z-30"
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <SkeletonBlock className="lg:hidden size-8 rounded-lg" />
            <div className="lg:hidden flex items-center gap-2">
              <SkeletonBlock className="size-7 rounded-[7px]" />
              <SkeletonBlock className="h-4 w-16 rounded-[4px]" />
            </div>
            <div className="hidden lg:flex items-center gap-2">
              <SkeletonBlock className="h-3.5 w-20 rounded-[4px]" />
              <span className="text-slate-200">/</span>
              <SkeletonBlock className="h-3.5 w-32 rounded-[4px]" />
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <SkeletonBlock className="size-9 rounded-lg" />
            {!admin && <SkeletonBlock className="h-9 w-[78px] sm:w-[92px] rounded-lg" />}
            <div className="flex items-center gap-2 pl-2 sm:pl-3 border-l border-solid border-[#E2E8F0]">
              <SkeletonCircle size={32} />
              <div className="hidden sm:flex flex-col gap-1.5">
                <SkeletonBlock className="h-3 w-20 rounded-[4px]" />
                <SkeletonBlock className="h-2.5 w-14 rounded-[4px]" />
              </div>
            </div>
          </div>
        </header>

        {/* Main Content Canvas */}
        <main
          aria-hidden="true"
          className={`flex-1 w-full mx-auto min-w-0 px-4 sm:px-7 py-5 sm:py-6 pb-[88px] lg:pb-9 space-y-5 ${mainMaxWidth}`}
        >
          <WorkspaceContentSkeleton label={label} />
        </main>
      </div>

      {/* Mobile Bottom Navigation (68px) */}
      <nav
        aria-hidden="true"
        className="lg:hidden fixed inset-x-0 bottom-0 z-30 h-[calc(68px+env(safe-area-inset-bottom))] pb-[env(safe-area-inset-bottom)] bg-white border-t border-solid border-[#E2E8F0] px-2 flex items-center"
      >
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="flex-1 h-[52px] flex flex-col items-center justify-center gap-1.5"
          >
            <SkeletonBlock
              className={`h-[26px] w-10 rounded-lg ${idx === 0 ? 'opacity-100' : 'opacity-70'}`}
            />
            <SkeletonBlock className="h-2.5 w-10 rounded-[3px]" />
          </div>
        ))}
      </nav>
    </div>
  )
}
