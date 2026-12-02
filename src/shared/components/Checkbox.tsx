import { type ReactNode } from 'react'

export function Checkbox({ label, checked, onChange }: { label: ReactNode; checked: boolean; onChange: () => void }) {
  return (
    <label className="checkbox flex items-start gap-[9px] text-[#475569] text-[14px] leading-[1.5]">
      <input type="checkbox" checked={checked} onChange={onChange} />
      <span>{label}</span>
    </label>
  )
}
