import {
  Laptop,
  MousePointer2,
  Smartphone,
  Tablet,
  Zap,
} from 'lucide-react'
import { itemTone } from '@/lib/itemTone'

const toneClasses: Record<string, string> = {
  good: 'item-icon--good bg-[#ECFDF5] text-[#059669]',
  progress: 'item-icon--progress bg-[#EFF6FF] text-[#2563EB]',
  danger: 'item-icon--danger bg-[#FEF2F2] text-[#DC2626]',
}

export function ItemIcon({ category, status, className = '' }: { category: string; status?: string; className?: string }) {
  const Icon = category === 'Laptop' ? Laptop : category === 'Mobile phone' ? Smartphone : category === 'Tablet' ? Tablet : category === 'Battery' ? Zap : MousePointer2
  const tone = status ? itemTone(status) : ''
  const toneCls = tone ? (toneClasses[tone] ?? 'text-[var(--primary)] bg-[var(--primary-light)]') : 'text-[var(--primary)] bg-[var(--primary-light)]'
  return <span className={`item-icon w-[39px] h-[39px] grid place-items-center rounded-[9px] flex-none ${toneCls} ${className}`}><Icon size={19} /></span>
}
