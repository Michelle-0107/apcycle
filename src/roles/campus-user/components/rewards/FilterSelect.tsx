import { useEffect, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'

export function FilterSelect({
  value,
  onChange,
  options,
  label,
  ariaLabel,
}: {
  value: string
  onChange: (v: string) => void
  options: string[]
  label: (o: string) => string
  ariaLabel: string
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', esc)
    }
  }, [open])
  return (
    <div
      className="rewards-sort filter-select group relative inline-flex items-center m-0 min-w-0 gap-2 text-[14px] text-[var(--muted)] flex-none max-[767px]:last:flex-1 max-[767px]:last:min-w-0"
      ref={ref}
    >
      <button
        type="button"
        className="filter-select-trigger h-[34px] pl-[10px] pr-6 rounded-full border border-[#CBD5E1] bg-[#fff] text-[#334155] text-[12px] font-medium whitespace-nowrap overflow-hidden text-ellipsis max-w-full w-full text-left cursor-pointer [font-family:inherit] aria-[expanded=true]:border-[#2563EB] aria-[expanded=true]:shadow-[0_0_0_3px_rgba(37,99,235,0.12)]"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        {label(value)}
      </button>
      <ChevronDown
        size={16}
        className="absolute right-2 pointer-events-none text-[#334155] max-[767px]:right-[7px] max-[767px]:w-[13px] max-[767px]:h-[13px]"
      />
      {open && (
        <ul
          className="filter-select-menu absolute top-[calc(100%+6px)] left-0 group-last:left-auto group-last:right-0 z-50 min-w-full m-0 p-1 list-none bg-[#fff] border border-[#E2E8F0] rounded-[12px] shadow-[0_10px_24px_rgba(15,23,42,0.12)]"
          role="listbox"
        >
          {options.map((o) => (
            <li
              key={o}
              role="option"
              aria-selected={o === value}
              className={`py-2 px-3 text-[13px] text-[#334155] rounded-[8px] whitespace-nowrap cursor-pointer hover:bg-[#F1F5F9] ${o === value ? 'active bg-[#EFF6FF] text-[#2563EB] font-semibold' : ''}`}
              onClick={() => {
                onChange(o)
                setOpen(false)
              }}
            >
              {label(o)}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
