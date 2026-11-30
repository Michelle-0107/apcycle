import type { QueuePerson } from './types'

export const queuePeople: QueuePerson[] = [
  { name: 'Michelle Lee', id: 'TP089491', joined: '4:18 PM', waited: '12 min', role: 'Student', tier: 'Silver' },
  { name: 'Jason Wong', id: 'TP081205', joined: '4:22 PM', waited: '8 min', role: 'Student', tier: 'Gold' },
  { name: 'Nur Aina', id: 'TP077421', joined: '4:24 PM', waited: '6 min', role: 'Staff', tier: 'Gold' },
  { name: 'Arjun Patel', id: 'TP092811', joined: '4:27 PM', waited: '3 min', role: 'Student', tier: 'Bronze' },
  { name: 'Siti Nur', id: 'TP080113', joined: '4:29 PM', waited: '1 min', role: 'Student', tier: 'Silver' },
]

export const handoverItems = [
  { id: 'APC-2026-00124', item: 'iPhone 12', category: 'Mobile Phone', user: 'Michelle Lee', time: '4:34 PM' },
  { id: 'APC-2026-00125', item: 'Dell XPS 13', category: 'Laptop', user: 'Michelle Lee', time: '4:34 PM' },
  { id: 'APC-2026-00126', item: 'Anker charger', category: 'Charger/Cable', user: 'Michelle Lee', time: '4:34 PM' },
  { id: 'APC-2026-00118', item: 'Samsung tablet', category: 'Tablet', user: 'Jason Wong', time: '3:52 PM' },
  { id: 'APC-2026-00117', item: 'Logitech mouse', category: 'Computer Accessory', user: 'Nur Aina', time: '3:41 PM' },
]
