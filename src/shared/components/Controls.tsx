import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Children } from 'react'
import { Empty } from './EmptyErrorLoading'
export const field =
  'h-10 w-full min-w-0 rounded-lg border border-solid border-slate-300 bg-white px-3 text-[13px] font-medium text-slate-800'
export const grid = 'grid gap-4 sm:grid-cols-2 xl:grid-cols-3'
export const form =
  'grid min-w-0 gap-4 [&_label]:grid [&_label]:gap-1.5 [&_label]:text-xs [&_label]:font-semibold'
export const row = 'flex flex-wrap items-center gap-3'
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
export function List({ children, empty }: { children: ReactNode; empty?: string }) {
  return Children.toArray(children).length ? (
    <div className="divide-x-0 divide-y divide-solid divide-slate-100 [&>div]:flex [&>div]:flex-wrap [&>div]:items-center [&>div]:gap-3 [&>div]:py-3 [&>div>span:first-child]:grow">
      {children}
    </div>
  ) : (
    <Empty text={empty} />
  )
}
export function Stats({ values }: { values: Record<string, ReactNode> }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-flow-col lg:auto-cols-fr lg:grid-cols-none">
      {Object.entries(values).map(([label, value]) => (
        <Panel key={label}>
          <div className="mb-1 text-xs font-semibold text-slate-500">{label}</div>
          <strong className="text-2xl font-extrabold tracking-tight text-slate-900 max-[460px]:text-lg">
            {value}
          </strong>
        </Panel>
      ))}
    </div>
  )
}
export function Tabs({
  options,
  value,
  set,
}: {
  options: string[]
  value: string
  set: (v: string) => void
}) {
  return (
    <div className="flex w-fit max-w-full gap-1 overflow-auto rounded-lg bg-slate-100 p-1">
      {options.map((o) => (
        <button
          key={o}
          type="button"
          onClick={() => set(o)}
          className={
            'whitespace-nowrap rounded-md border-0 px-3 py-2 text-xs font-bold ' +
            (value === o ? 'bg-white text-blue-700 shadow-sm' : 'bg-transparent text-slate-600')
          }
        >
          {o}
        </button>
      ))}
    </div>
  )
}
export const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim()
