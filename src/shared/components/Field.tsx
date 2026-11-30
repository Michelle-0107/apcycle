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
    <label className="field">
      <span className="text-[14px] font-semibold text-[var(--solder)]">{label}</span>
      <span className={`input-wrap ${error ? 'input-wrap--error' : ''}`}>
        {icon && <span className="input-icon">{icon}</span>}
        <input className="input" {...props} />
        {action && <span className="input-action">{action}</span>}
      </span>
      {error && <span className="field-error">{error}</span>}
      {!error && hint && <span className="text-[13px] text-[var(--muted)]">{hint}</span>}
    </label>
  )
}
