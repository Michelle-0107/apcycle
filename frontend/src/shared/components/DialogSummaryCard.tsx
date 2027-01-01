import type { ReactNode } from 'react'

export function DialogSummaryCard({
  title,
  count,
  metadata,
  children,
}: {
  title: ReactNode
  count?: ReactNode
  metadata?: ReactNode
  children?: ReactNode
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white text-left [overflow-wrap:anywhere]">
      <div className="bg-slate-50/80 px-3.5 py-2.5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <strong className="text-sm font-semibold text-slate-900 tabular-nums">{title}</strong>
          {count && <span className="text-xs font-medium tabular-nums text-slate-600">{count}</span>}
        </div>
        {metadata && <div className="mt-1 text-xs leading-relaxed text-slate-500">{metadata}</div>}
      </div>
      {children && (
        <div className="ap-scroll max-h-[min(32dvh,16rem)] overflow-y-auto overscroll-contain divide-y divide-slate-100 border-t border-slate-100">
          {children}
        </div>
      )}
    </div>
  )
}

export function DialogSummaryRow({
  label,
  reference,
  value,
}: {
  label: ReactNode
  reference?: string
  value?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-3.5 py-3">
      <span className="text-sm font-medium text-slate-900">{label}</span>
      {reference && <span className="font-mono text-xs tabular-nums text-slate-500 max-[460px]:w-full">{reference}</span>}
      {value != null && <span className="text-xs font-medium tabular-nums text-slate-600">{value}</span>}
    </div>
  )
}
