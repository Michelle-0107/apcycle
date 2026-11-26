

export const AVATAR_TONES = ['sage', 'apricot', 'sky', 'peach', 'lavender'] as const

export function Avatar({ name = 'Aisyah Rahman', small = false }: { name?: string; small?: boolean }) {
  const initials = name.split(' ').map((part) => part[0]).slice(0, 2).join('')
  // Same name always gets the same colour.
  const hash = [...name].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7)
  const tone = name === 'Michelle Lee' ? 'ice' : AVATAR_TONES[hash % AVATAR_TONES.length]
  return <span className={`avatar avatar--${tone} ${small ? 'avatar--small' : ''}`}>{initials}</span>
}
