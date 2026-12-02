

export function ProgressBar({ value }: { value: number }) {
  return <div className="progress flex-1 w-full h-[6px] rounded-full bg-[#E2E8F0] overflow-hidden [&>span]:block [&>span]:h-full [&>span]:rounded-[inherit]" aria-label={`${value}% complete`}><span style={{ width: `${value}%` }} /></div>
}
