import { Check } from 'lucide-react'

export function RadioCards({ options, value, onChange, tone = '' }: { options: string[]; value: string; onChange: (value: string) => void; tone?: string }) {
  return <div className={`tech-radio-cards ${tone}`}>{options.map((option) => <button type="button" key={option} className={value === option ? 'active' : ''} onClick={() => onChange(option)}><i>{value === option && <Check />}</i><span>{option}</span></button>)}</div>
}
