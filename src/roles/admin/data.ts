export const monthlyData = [
  { month: 'Jan', collected: 72, recycled: 38, reused: 18, weight: 36 }, { month: 'Feb', collected: 81, recycled: 44, reused: 21, weight: 41 },
  { month: 'Mar', collected: 94, recycled: 51, reused: 25, weight: 47 }, { month: 'Apr', collected: 89, recycled: 48, reused: 24, weight: 45 },
  { month: 'May', collected: 105, recycled: 58, reused: 28, weight: 53 }, { month: 'Jun', collected: 112, recycled: 64, reused: 31, weight: 56 },
  { month: 'Jul', collected: 98, recycled: 57, reused: 26, weight: 49 }, { month: 'Aug', collected: 118, recycled: 69, reused: 33, weight: 59 },
  { month: 'Sep', collected: 126, recycled: 73, reused: 35, weight: 63 }, { month: 'Oct', collected: 132, recycled: 78, reused: 37, weight: 66 },
  { month: 'Nov', collected: 141, recycled: 83, reused: 40, weight: 71 }, { month: 'Dec', collected: 116, recycled: 72, reused: 32, weight: 58 },
]

export const categoryData = [{ name: 'Phones', value: 318 }, { name: 'Laptops', value: 246 }, { name: 'Batteries', value: 231 }, { name: 'Cables', value: 205 }, { name: 'Accessories', value: 167 }, { name: 'Tablets', value: 117 }]

export const outcomeData = [{ name: 'Reusable', value: 28 }, { name: 'Repaired', value: 13 }, { name: 'Recycled', value: 52 }, { name: 'Not Accepted', value: 7 }]

export const boothData = [{ name: 'Block E', value: 392 }, { name: 'Atrium', value: 318 }, { name: 'Library', value: 264 }, { name: 'Tech Centre', value: 190 }, { name: 'Residence', value: 120 }]

export const CHART_COLORS = ['#2563EB', '#0EA5E9', '#93C5FD', '#DC2626']

export const adminUsers = [
  { name: 'Michelle Lee', id: 'TP089491', email: 'michelle.lee@mail.apu.edu.my', role: 'Student', status: 'Active', points: '1,240', joined: '12 Mar 2025' },
  { name: 'Jason Wong', id: 'TP081205', email: 'jason.wong@mail.apu.edu.my', role: 'Student', status: 'Active', points: '1,590', joined: '02 Feb 2025' },
  { name: 'Ahmad Rahman', id: 'ST00582', email: 'ahmad.rahman@apu.edu.my', role: 'Collector', status: 'Active', points: '—', joined: '18 Jan 2025' },
  { name: 'Lim Wei Jian', id: 'ST00314', email: 'lim.wj@apu.edu.my', role: 'Technician', status: 'Active', points: '—', joined: '10 Jan 2025' },
  { name: 'Sarah Tan', id: 'ST00102', email: 'sarah.tan@apu.edu.my', role: 'Admin', status: 'Inactive', points: '—', joined: '05 Jan 2025' },
]

export const adminBatches = [
  { code: 'RB-2026-011', status: 'Open', count: 24, weight: '17.6 kg', pickup: 'Not scheduled', recycler: '—' },
  { code: 'RB-2026-010', status: 'Scheduled', count: 38, weight: '29.4 kg', pickup: '18 Nov 2025', recycler: 'GreenTech Recycling' },
  { code: 'RB-2026-009', status: 'Picked Up', count: 51, weight: '42.8 kg', pickup: '10 Nov 2025', recycler: 'EcoCycle Malaysia' },
  { code: 'RB-2026-008', status: 'Completed', count: 46, weight: '38.1 kg', pickup: '28 Oct 2025', recycler: 'GreenTech Recycling' },
]
