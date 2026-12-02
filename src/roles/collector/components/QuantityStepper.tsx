import { Minus, Plus } from 'lucide-react'

export function QuantityStepper({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  return <div className="h-[44px] grid grid-cols-[42px_1fr_42px] border border-[#CBD5E1] rounded-[8px] overflow-hidden"><button className="border-0 text-[var(--primary)] bg-[#f4f8f5] grid place-items-center active:bg-[var(--primary-light)] [&_svg]:w-[17px]" onClick={() => onChange(Math.max(1, value - 1))}><Minus /></button><strong className="grid place-items-center text-[14px]">{value}</strong><button className="border-0 text-[var(--primary)] bg-[#f4f8f5] grid place-items-center active:bg-[var(--primary-light)] [&_svg]:w-[17px]" onClick={() => onChange(value + 1)}><Plus /></button></div>
}
