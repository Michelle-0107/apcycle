import {
  Leaf,
} from 'lucide-react'

export function Logo({ light = false, compact = false }: { light?: boolean; compact?: boolean }) {
  return (
    <div className={`logo flex items-center gap-[10px] text-[21px] font-extrabold tracking-[-0.02em] ${light ? 'logo--light text-[#fff] [&>span:last-child_span]:text-[#fff]' : 'text-[var(--solder)]'}`}>
      <span className={`logo-mark w-9 h-9 grid place-items-center rounded-[var(--r-control)] shadow-none ${light ? 'bg-[#fff] text-[var(--solder)]' : ''}`}><Leaf size={20} fill="currentColor" /></span>
      {!compact && <span>AP<span>Cycle</span></span>}
    </div>
  )
}
