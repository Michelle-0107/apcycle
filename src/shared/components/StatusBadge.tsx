

const STATUS_TONE: Record<string, string> = {
  reusable: 'text-[#137333] bg-[#E6F4EA]',
  repaired: 'text-[#137333] bg-[#E6F4EA]',
  open: 'text-[#137333] bg-[#E6F4EA]',
  approved: 'text-[#137333] bg-[#E6F4EA]',
  fulfilled: 'text-[#137333] bg-[#E6F4EA]',
  completed: 'text-[#137333] bg-[#E6F4EA]',
  'not-accepted': 'text-[#C5221F] bg-[#FCE8E6]',
  rejected: 'text-[#C5221F] bg-[#FCE8E6]',
}

export function StatusBadge({ children }: { children: string }) {
  const key = children.toLowerCase().replaceAll(' ', '-')
  return <span className={`status status--${key} font-semibold border-0 ${STATUS_TONE[key] || ''}`}>{children}</span>
}
