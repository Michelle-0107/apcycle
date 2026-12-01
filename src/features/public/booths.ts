// Public demo schedule, shared with the existing Admin Booths page.
export const booths = [
  { id: 'A', name: 'Booth A – Block E', location: 'Ground Floor, Block E', days: 'Mon–Fri', hours: '10:00–17:00' },
  { id: 'B', name: 'Booth B – Atrium', location: 'Main Atrium, Level 1', days: 'Tue & Thu', hours: '11:00–16:00' },
  { id: 'C', name: 'Booth C – Library', location: 'Library entrance, Level 3', days: 'Wed', hours: '12:00–18:00' },
  { id: 'D', name: 'Booth D – Tech Centre', location: 'Innovation Lab, Level 2', days: 'Mon & Fri', hours: '09:00–15:00' },
] as const
export type PublicBooth = typeof booths[number]
export function parseBoothCode(raw: string): PublicBooth | undefined {
  // Explicit demo QR payload contract; replace with backend validation in production.
  const code = /^APCYCLE:BOOTH:([A-D])$/i.exec(raw.trim())?.[1].toUpperCase()
  return booths.find(b => b.id === code)
}
