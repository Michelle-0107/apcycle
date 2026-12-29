import type { ButtonHTMLAttributes, ReactNode } from 'react'
export const field =
  'h-10 w-full min-w-0 rounded-lg border border-solid border-slate-300 bg-white px-3 text-[13px] font-medium text-slate-800'
export const form =
  'grid min-w-0 gap-4 [&_label]:grid [&_label]:gap-1.5 [&_label]:text-xs [&_label]:font-semibold'
export function Action({
  secondary,
  className = '',
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { secondary?: boolean }) {
  return (
    <button
      type="button"
      {...p}
      className={
        'inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-solid px-3.5 py-2 text-[13px] font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ' +
        (secondary
          ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          : 'border-transparent bg-[var(--primary)] text-white hover:bg-blue-800') +
        ' ' +
        className
      }
    />
  )
}
export function Panel({
  title,
  children,
  action,
}: {
  title?: ReactNode
  children: ReactNode
  action?: ReactNode
}) {
  return (
    <section className="min-w-0 rounded-lg border border-solid border-slate-200 bg-white p-5 shadow-xs max-[460px]:p-4">
      {title && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="m-0 text-[15px] font-bold">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  )
}
export const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim()
