

export const AVATAR_TONES = ['sage', 'apricot', 'sky', 'peach', 'lavender'] as const

const TONE_CLASSES: Record<string, string> = {
  sage: '!bg-[#DCFCE7] !text-[#166534]',
  apricot: '!bg-[#FEF3C7] !text-[#92400E]',
  sky: '!bg-[#E0F2FE] !text-[#075985]',
  peach: '!bg-[#FFE4E6] !text-[#9F1239]',
  lavender: '!bg-[#F3E8FF] !text-[#6B21A8]',
  ice: '!bg-[#DBEAFE] !text-[#1D4ED8]',
}

export function Avatar({ name = 'Aisyah Rahman', small = false }: { name?: string; small?: boolean }) {
  const initials = name.split(' ').map((part) => part[0]).slice(0, 2).join('')
  // Same name always gets the same colour.
  const hash = [...name].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7)
  const tone = name === 'Michelle Lee' ? 'ice' : AVATAR_TONES[hash % AVATAR_TONES.length]
  return (
    <span
      className={`avatar avatar--${tone} !grid place-items-center flex-none rounded-full bg-[var(--lichen)] text-[var(--solder)] border-0 shadow-none font-bold leading-none tracking-normal text-center p-0 m-0 ${small ? 'avatar--small w-9 h-9 text-[13px]' : 'w-[38px] h-[38px] text-[14px]'} ${TONE_CLASSES[tone] || ''}`}
    >
      {initials}
    </span>
  )
}
