import {
  Laptop,
  MousePointer2,
  Smartphone,
  Tablet,
  Zap,
} from 'lucide-react'
import { itemTone } from '../utils/itemTone'

export function ItemIcon({ category, status }: { category: string; status?: string }) {
  const Icon = category === 'Laptop' ? Laptop : category === 'Mobile phone' ? Smartphone : category === 'Tablet' ? Tablet : category === 'Battery' ? Zap : MousePointer2
  const tone = status ? itemTone(status) : ''
  return <span className={`item-icon ${tone ? `item-icon--${tone}` : ''}`}><Icon size={19} /></span>
}
