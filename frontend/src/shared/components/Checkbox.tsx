import type { ReactNode } from 'react'

export function Checkbox({ label, checked, onChange, disabled = false }: {
  label: ReactNode
  checked: boolean
  onChange: () => void
  disabled?: boolean
}) {
  return (
    <label className="checkbox flex items-start gap-[9px] text-[#475569] text-[14px] leading-[1.5] has-disabled:cursor-not-allowed has-disabled:text-slate-500">
      <span className="relative mt-[1.5px] flex size-[18px] shrink-0 items-center justify-center">
        <input
          type="checkbox"
          className="peer m-0 size-full cursor-pointer appearance-none rounded-[5px] border border-solid border-[#CBD5E1] bg-white transition-colors enabled:not-checked:hover:border-[#94A3B8] checked:border-[var(--primary)] checked:bg-[var(--primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-100 disabled:checked:border-slate-400 disabled:checked:bg-slate-400"
          checked={checked}
          onChange={onChange}
          disabled={disabled}
        />
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute block size-[14px] opacity-0 peer-checked:opacity-100"
          viewBox="0 0 16 16"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M2.5 8.25 6.25 12 13.5 4" />
        </svg>
      </span>
      <span className="min-w-0">{label}</span>
    </label>
  )
}
