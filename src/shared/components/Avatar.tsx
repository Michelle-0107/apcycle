

export const AVATAR_TONES = ['sage', 'apricot', 'sky', 'peach', 'lavender'] as const

const TONE_CLASSES: Record<string, string> = {
  sage: '!bg-[#DCFCE7] !text-[#166534]',
  apricot: '!bg-[#FEF3C7] !text-[#92400E]',
  sky: '!bg-[#E0F2FE] !text-[#075985]',
  peach: '!bg-[#FFE4E6] !text-[#9F1239]',
  lavender: '!bg-[#F3E8FF] !text-[#6B21A8]',
}

export function Avatar({ name = 'Aisyah Rahman', small = false }: { name?: string; small?: boolean }) {
  const initials = name.split(' ').map((part) => part[0]).slice(0, 2).join('')
  // Same name always gets the same colour.
  const hash = [...name].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7)
  const tone = name === 'Michelle Lee' ? 'ice' : AVATAR_TONES[hash % AVATAR_TONES.length]
  return <span className={`avatar avatar--${tone} ${TONE_CLASSES[tone] || ''} ${small ? 'avatar--small' : ''}`}>{initials}</span>
}
