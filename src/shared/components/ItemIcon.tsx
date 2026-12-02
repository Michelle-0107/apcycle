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

export function ItemIcon({ category, status }: { category: string; status?: string }) {
  const Icon = category === 'Laptop' ? Laptop : category === 'Mobile phone' ? Smartphone : category === 'Tablet' ? Tablet : category === 'Battery' ? Zap : MousePointer2
  const tone = status ? itemTone(status) : ''
  return <span className={`item-icon ${tone ? toneClasses[tone] ?? '' : ''}`}><Icon size={19} /></span>
}
