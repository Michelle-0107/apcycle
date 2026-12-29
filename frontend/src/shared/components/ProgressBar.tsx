const fills = {
  red: 'bg-red-500',
  amber: 'bg-amber-500',
  emerald: 'bg-emerald-500',
}

export function ProgressBar({ value, tone }: { value: number; tone?: keyof typeof fills }) {
  return (
    <div
      className="progress flex-1 w-full h-[6px] rounded-full bg-[#E2E8F0] overflow-hidden [&>span]:block [&>span]:h-full [&>span]:rounded-[inherit]"
      aria-label={`${value}% complete`}
    >
      <span
        className={tone && `${fills[tone]} motion-safe:transition-[width,background-color] motion-safe:duration-200`}
        style={{ width: `${value}%` }}
      />
    </div>
  )
}
