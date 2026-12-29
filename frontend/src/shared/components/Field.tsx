import React, { type ReactNode } from 'react'

export function Field({
  label,
  error,
  hint,
  icon,
  action,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & {
  label: string
  error?: string
  hint?: string
  icon?: ReactNode
  action?: ReactNode
}) {
  return (
    <label className="field flex flex-col gap-[6px]">
      <span className="text-[14px] font-semibold text-[var(--solder)]">{label}</span>
      <span className={`input-wrap relative flex items-center w-full ${error ? 'input-wrap--error' : ''}`}>
        {icon && <span className="input-icon absolute left-[13px] top-1/2 -translate-y-1/2 flex text-[var(--muted)] pointer-events-none z-[1] [&_svg]:w-[17px] [&_svg]:h-[17px]">{icon}</span>}
        <input className="input w-full h-[44px] min-h-[44px] text-[15px] rounded-[var(--r-control)] border border-[#CBD5E1] px-[14px] focus:outline-none disabled:text-[var(--muted)] disabled:bg-[var(--bench)] disabled:border-[var(--border)] [.input-wrap:has(.input-icon)_&]:pl-[40px]" {...props} />
        {action && <span className="input-action">{action}</span>}
      </span>
      {error && <span className="field-error text-[var(--signal)] text-[13px]">{error}</span>}
      {!error && hint && <span className="text-[13px] text-[var(--muted)]">{hint}</span>}
    </label>
  )
}
