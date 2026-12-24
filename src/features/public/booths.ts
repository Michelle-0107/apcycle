export const booths = [
  {
    id: 'A',
    name: 'Atrium Booth A',
    location: 'Main Atrium',
    days: 'Mon, Wed & Fri',
    hours: '09:00–11:00 / 15:00–17:00 MYT',
  },
] as const
export type PublicBooth = (typeof booths)[number]
