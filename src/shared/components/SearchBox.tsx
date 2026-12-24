import { useEffect, useState } from 'react'
import { Search, X } from 'lucide-react'

export function SearchBox({
  value,
  onChange,
  placeholder = 'Search records',
  className = '',
}: {
  value?: string
  onChange: (v: string) => void
  placeholder?: string
  className?: string
}) {
  const isControlled = value !== undefined
  const [inner, setInner] = useState('')
  const current = isControlled ? value : inner

  useEffect(() => {
    if (isControlled) return
    const timer = setTimeout(() => onChange(inner.trim().toLowerCase()), 220)
    return () => clearTimeout(timer)
  }, [inner, isControlled, onChange])

  const handleChange = (next: string) => {
    if (isControlled) {
      onChange(next)
    } else {
      setInner(next)
    }
  }

  return (
    <div className={`relative min-w-0 grow ${className}`}>
      <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input
        type="text"
        value={current}
        onChange={(e) => handleChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="w-full h-9 rounded-lg border border-slate-200/90 bg-[#F8FAFC] pl-8 pr-10 text-[13.5px] text-[#0F172A] placeholder:text-slate-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700 transition-colors"
      />
      {current && (
        <button
          type="button"
          onClick={() => {
            handleChange('')
            if (!isControlled) onChange('')
          }}
          aria-label="Clear search"
          className="absolute right-0.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full text-slate-500 hover:text-slate-700 hover:bg-slate-200/70 flex items-center justify-center transition-colors"
        >
          <X className="w-3 h-3" />
        </button>
      )}
    </div>
  )
}
