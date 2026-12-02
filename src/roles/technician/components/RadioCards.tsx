import { Check } from 'lucide-react'

export function RadioCards({ options, value, onChange, tone = '' }: { options: string[]; value: string; onChange: (value: string) => void; tone?: string }) {
  return (
    <div className={`grid grid-cols-4 max-[700px]:grid-cols-2 gap-2 ${tone}`}>
      {options.map((option) => {
        const active = value === option
        return (
          <button
            type="button"
            key={option}
            className={`min-h-[49px] flex items-center gap-2 px-[10px] border rounded-[8px] text-[13px] hover:border-[#a9c8af] ${
              active
                ? 'text-[var(--primary)] border-[var(--primary)] bg-[var(--primary-light)] shadow-[0_0_0_1px_var(--primary)]'
                : 'border-[var(--border)] text-[#475569] bg-[#fff]'
            }`}
            onClick={() => onChange(option)}
          >
            <i
              className={`w-[17px] h-[17px] grid place-items-center border rounded-full not-italic [&_svg]:w-[11px] ${
                active ? 'text-[#fff] border-[var(--primary)] bg-[var(--primary)]' : 'border-[#bfc6c1]'
              }`}
            >
              {active && <Check />}
            </i>
            <span>{option}</span>
          </button>
        )
      })}
    </div>
  )
}
