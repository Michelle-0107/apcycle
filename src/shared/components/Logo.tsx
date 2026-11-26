import {
  Leaf,
} from 'lucide-react'

export function Logo({ light = false, compact = false }: { light?: boolean; compact?: boolean }) {
  return (
    <div className={`logo ${light ? 'logo--light' : ''}`}>
      <span className="logo-mark"><Leaf size={20} fill="currentColor" /></span>
      {!compact && <span>AP<span>Cycle</span></span>}
    </div>
  )
}
