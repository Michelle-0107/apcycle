import type { CSSProperties, ReactNode } from 'react'

export type SkeletonTone = 'light' | 'dark' | 'blue'

const toneClass = (tone: SkeletonTone) =>
  tone === 'dark'
    ? 'ap-skeleton-dark'
    : tone === 'blue'
      ? 'ap-skeleton-blue'
      : 'ap-skeleton'

export function SkeletonBlock({
  className = '',
  style,
  tone = 'light',
}: {
  className?: string
  style?: CSSProperties
  tone?: SkeletonTone
}) {
  return (
    <span
      aria-hidden="true"
      style={style}
      className={`block shrink-0 rounded-[6px] motion-reduce:animate-none ${toneClass(tone)} ${className}`}
    />
  )
}

export function SkeletonText({
  lines = 1,
  className = '',
  lineClassName = 'h-3.5',
  gapClassName = 'gap-2',
  lastLineWidth = '72%',
  tone = 'light',
}: {
  lines?: number
  className?: string
  lineClassName?: string
  gapClassName?: string
  lastLineWidth?: string
  tone?: SkeletonTone
}) {
  const count = Math.max(1, lines)
  return (
    <span
      aria-hidden="true"
      className={`flex flex-col ${gapClassName} ${className}`}
    >
      {Array.from({ length: count }).map((_, idx) => {
        const isLast = count > 1 && idx === count - 1
        return (
          <SkeletonBlock
            key={idx}
            tone={tone}
            className={`w-full rounded-[4px] ${lineClassName}`}
            style={isLast ? { width: lastLineWidth } : undefined}
          />
        )
      })}
    </span>
  )
}

export function SkeletonCircle({
  size = 40,
  className = '',
  tone = 'light',
}: {
  size?: number
  className?: string
  tone?: SkeletonTone
}) {
  return (
    <SkeletonBlock
      tone={tone}
      className={`rounded-full ${className}`}
      style={{ width: size, height: size }}
    />
  )
}

const BUTTON_SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'h-[34px] w-24',
  md: 'h-[42px] w-32',
  lg: 'h-12 w-36',
}

export function SkeletonButton({
  size = 'md',
  full = false,
  pill = false,
  className = '',
  tone = 'light',
}: {
  size?: 'sm' | 'md' | 'lg'
  full?: boolean
  pill?: boolean
  className?: string
  tone?: SkeletonTone
}) {
  return (
    <SkeletonBlock
      tone={tone}
      className={`${pill ? 'rounded-full' : 'rounded-[var(--r-control)]'} ${
        full ? `${size === 'sm' ? 'h-[34px]' : size === 'lg' ? 'h-12' : 'h-[42px]'} w-full` : BUTTON_SIZE_CLASSES[size]
      } ${className}`}
    />
  )
}

export function SkeletonBadge({
  className = 'h-[22px] w-20',
  tone = 'light',
}: {
  className?: string
  tone?: SkeletonTone
}) {
  return (
    <SkeletonBlock
      tone={tone}
      className={`rounded-full ${className}`}
    />
  )
}

export function SkeletonCard({
  children,
  className = '',
  header = false,
  headerAction = false,
}: {
  children?: ReactNode
  className?: string
  header?: boolean
  headerAction?: boolean
}) {
  return (
    <div
      aria-hidden="true"
      className={`min-w-0 rounded-[var(--r-panel)] border border-solid border-[#DFE6F0] bg-white ${className}`}
    >
      {header && (
        <div className="flex items-center justify-between gap-3 border-b border-solid border-[#DFE6F0] px-5 py-4 max-[767px]:px-4">
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <SkeletonBlock className="h-4 w-40 max-w-[65%]" />
            <SkeletonBlock className="h-3 w-56 max-w-[85%]" />
          </div>
          {headerAction && <SkeletonButton size="sm" className="w-24" />}
        </div>
      )}
      {children}
    </div>
  )
}

export function SkeletonTable({
  rows = 5,
  columns = 5,
  toolbar = true,
  header = true,
  pagination = false,
  className = '',
}: {
  rows?: number
  columns?: number
  toolbar?: boolean
  header?: boolean
  pagination?: boolean
  className?: string
}) {
  const colWidths = ['72%', '60%', '52%', '46%', '64%', '40%']
  return (
    <SkeletonCard className={`overflow-hidden ${className}`} header={header} headerAction={header}>
      {toolbar && (
        <div className="flex flex-wrap items-center gap-2.5 border-b border-solid border-[#EEF0EF] px-5 py-3.5 max-[767px]:px-4">
          <SkeletonBlock className="h-9 min-w-[180px] flex-1 rounded-[7px]" />
          <SkeletonBlock className="h-9 w-28 rounded-[var(--r-control)]" />
        </div>
      )}
      <div className="overflow-x-auto">
        <div className="min-w-[520px]">
          <div
            className="grid items-center gap-4 border-b border-solid border-[#EEF0EF] bg-[#F2F6FB] px-5 h-10 max-[767px]:px-4"
            style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: columns }).map((_, c) => (
              <SkeletonBlock
                key={c}
                className="h-3 rounded-[4px]"
                style={{ width: colWidths[c % colWidths.length] }}
              />
            ))}
          </div>
          {Array.from({ length: rows }).map((_, r) => (
            <div
              key={r}
              className="grid items-center gap-4 border-t border-solid border-[#EEF0EF] first:border-t-0 px-5 h-[60px] max-[767px]:px-4"
              style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
            >
              {Array.from({ length: columns }).map((_, c) => {
                if (c === columns - 1) {
                  return <SkeletonBadge key={c} className="h-6 w-20 justify-self-start" />
                }
                if (c === 0) {
                  return (
                    <div key={c} className="flex min-w-0 flex-col gap-1.5">
                      <SkeletonBlock className="h-3.5 w-[78%] rounded-[4px]" />
                      <SkeletonBlock className="h-3 w-[52%] rounded-[4px]" />
                    </div>
                  )
                }
                return (
                  <SkeletonBlock
                    key={c}
                    className="h-3.5 rounded-[4px]"
                    style={{ width: colWidths[(c + r) % colWidths.length] }}
                  />
                )
              })}
            </div>
          ))}
        </div>
      </div>
      {pagination && (
        <div className="flex items-center justify-between border-t border-solid border-[#DFE6F0] px-5 py-3.5 max-[767px]:justify-end max-[767px]:px-4">
          <SkeletonBlock className="h-3.5 w-36 max-[460px]:hidden" />
          <div className="flex items-center gap-1.5">
            <SkeletonBlock className="size-8 rounded-[6px]" />
            <SkeletonBlock className="size-8 rounded-[6px]" />
            <SkeletonBlock className="size-8 rounded-[6px]" />
          </div>
        </div>
      )}
    </SkeletonCard>
  )
}

const CHART_BAR_HEIGHTS = [42, 68, 54, 82, 62, 90, 48, 74]

export function SkeletonChart({
  bars = 7,
  heightClassName = 'h-[260px]',
  header = true,
  className = '',
}: {
  bars?: number
  heightClassName?: string
  header?: boolean
  className?: string
}) {
  return (
    <SkeletonCard header={header} className={`overflow-hidden ${className}`}>
      <div className={`flex flex-col justify-end gap-3 p-4 ${heightClassName}`}>
        <div className="flex flex-1 items-end gap-3 border-b border-solid border-[#E2E8F0] px-2 pb-2">
          {Array.from({ length: Math.max(3, bars) }).map((_, i) => (
            <div key={i} className="flex h-full flex-1 flex-col items-center justify-end">
              <SkeletonBlock
                className="w-full max-w-10 rounded-t-[6px] rounded-b-none"
                style={{ height: `${CHART_BAR_HEIGHTS[i % CHART_BAR_HEIGHTS.length]}%` }}
              />
            </div>
          ))}
        </div>
        <div className="flex items-center gap-3 px-2">
          {Array.from({ length: Math.max(3, bars) }).map((_, i) => (
            <div key={i} className="flex flex-1 justify-center">
              <SkeletonBlock className="h-2.5 w-8 max-w-full rounded-[4px]" />
            </div>
          ))}
        </div>
      </div>
    </SkeletonCard>
  )
}

export function SkeletonPageHeader({
  withSubtitle = true,
  withAction = false,
  className = '',
}: {
  withSubtitle?: boolean
  withAction?: boolean
  className?: string
}) {
  return (
    <div
      aria-hidden="true"
      className={`flex flex-wrap items-center justify-between gap-3 ${className}`}
    >
      <div className="flex min-w-0 flex-col gap-2">
        <SkeletonBlock className="h-7 w-52 max-w-[70vw] rounded-[6px]" />
        {withSubtitle && <SkeletonBlock className="h-3.5 w-72 max-w-[82vw] rounded-[4px]" />}
      </div>
      {withAction && <SkeletonButton size="md" className="w-32 max-[460px]:w-10" />}
    </div>
  )
}

export function SkeletonRegion({
  label = 'Loading content…',
  className = '',
  children,
}: {
  label?: string
  className?: string
  children: ReactNode
}) {
  return (
    <div role="status" aria-busy="true" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  )
}
