import { Minus, Plus } from 'lucide-react'

export function QuantityStepper({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  return <div className="quantity-stepper"><button onClick={() => onChange(Math.max(1, value - 1))}><Minus /></button><strong>{value}</strong><button onClick={() => onChange(value + 1)}><Plus /></button></div>
}
