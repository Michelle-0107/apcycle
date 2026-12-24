import type { Account, Dashboard, UserRole, Slot, Item, Materials } from '@/types'
import { day, hour, iso, monday } from '@/lib/format'

export type Database = Omit<Dashboard, 'me' | 'code' | 'leaderboard'> & {
  serial: number
  credentials: Record<string, string>
  tokens: Record<string, string>
  resets: Record<string, { token: string; expires: string }>
  settled: string[]
}

export const dbKey = 'apcycle.v3.2'
export const REAL_DB_KEY = 'apcycle.real.v1'
export const DEMO_DB_KEY = 'apcycle.demo.v1'
export const DEMO_MODE_KEY = 'apcycle.demoMode'

export function isDemoMode(): boolean {
  try {
    return localStorage.getItem(DEMO_MODE_KEY) === 'true'
  } catch {
    return false
  }
}

export function activeDbKey(): string {
  return isDemoMode() ? DEMO_DB_KEY : REAL_DB_KEY
}

export function emptySeed(now: number): Database {
  const week = monday(now)
  const users: [string, string, UserRole][] = [
    ['A01', 'Sarah Tan', 'ADMIN'],
    ['C01', 'Ahmad Faiz', 'COLLECTOR'],
    ['C02', 'Farah Nabila', 'COLLECTOR'],
    ['T01', 'Lim Wei Jie', 'TECHNICIAN'],
    ['T02', 'Nurul Aina', 'TECHNICIAN'],
    ['TP068419', 'Aisyah Rahman', 'CAMPUS_USER'],
    ['TP068420', 'Kevin Nair', 'CAMPUS_USER'],
  ]
  const accounts = users.map(([id, name, role]) => ({
    ...account(id, name, role, `${id.toLowerCase()}@apu.edu.my`, now),
    status: 'ACTIVE' as const,
    verified: true,
    depositStakePts: role === 'COLLECTOR' ? 75 : 0,
  }))
  return {
    serial: 1,
    accounts,
    slots: [...roster(week, false), ...roster(week + 7 * day, false)],
    items: [],
    bookings: [],
    tickets: [],
    handovers: [],
    batches: [],
    rewards: [],
    pickups: [],
    auditLogs: [],
    notifications: [],
    rejections: [],
    payouts: [],
    settings: {
      first: 30,
      extra: 20,
      cap: 3,
      stakeLoss: 25,
      miss: 10,
      normalHours: 120,
      hazardHours: 72,
      tech: [10, 5, 3],
      eco: [50, 40, 20],
      recyclers: {
        'REC-001': 'GreenTech Certified Recycling',
        'REC-002': 'Eco Recovery Sdn Bhd',
        'REC-003': 'Urban Metals Recovery',
        'REC-004': 'Renew Resources MY',
      },
    },
    credentials: Object.fromEntries(accounts.map((a) => [a.id, 'password123'])),
    tokens: {},
    resets: {},
    settled: [],
  }
}

export function account(
  id: string,
  name: string,
  role: UserRole,
  email: string,
  now: number,
): Account {
  return {
    id,
    name,
    role,
    email,
    createdAt: iso(now),
    verified: false,
    status: 'INVITED',
    strikeCount: role === 'CAMPUS_USER' ? 0 : null,
    strikes: [],
    depositStakePts: role === 'COLLECTOR' ? 75 : 0,
    opsPointsBalance: 0,
    ecoPoints: 0,
    lifetimePoints: 0,
  }
}

export function roster(week: number, staffed = false) {
  return [9, 15, 57, 63, 105, 111].map((h, i): Slot => ({
    id: 'S-' + (week + h * hour),
    week: iso(week),
    start: iso(week + h * hour),
    collectorId: staffed ? (i % 2 ? 'C02' : 'C01') : null,
    status: staffed ? 'CLAIMED' : 'UNCLAIMED',
  }))
}

function mat(
  metalsKg: number,
  plasticsKg: number,
  pcbKg: number,
  batteriesKg: number,
  otherKg: number,
  otherNote: string | null = null,
): Materials {
  return { metalsKg, plasticsKg, pcbKg, batteriesKg, otherKg, otherNote }
}

const VALID_RECEIPT_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='

export function seed(now: number): Database {
  const week = monday(now)
  const nextWeek = week + 7 * day
  const prevWeek = week - 7 * day

  const accounts: Account[] = [
    {
      ...account('A01', 'Sarah Tan', 'ADMIN', 'sarah.tan@apu.edu.my', now - 160 * day),
      status: 'ACTIVE',
      verified: true,
    },
    {
      ...account('C01', 'Ahmad Faiz', 'COLLECTOR', 'ahmad.faiz@apu.edu.my', now - 120 * day),
      status: 'ACTIVE',
      verified: true,
      depositStakePts: 75,
      opsPointsBalance: 160,
    },
    {
      ...account('C02', 'Farah Nabila', 'COLLECTOR', 'farah.nabila@apu.edu.my', now - 110 * day),
      status: 'ACTIVE',
      verified: true,
      depositStakePts: 0,
      opsPointsBalance: 90,
    },
    {
      ...account('T01', 'Lim Wei Jie', 'TECHNICIAN', 'lim.weijie@apu.edu.my', now - 140 * day),
      status: 'ACTIVE',
      verified: true,
      opsPointsBalance: 440,
    },
    {
      ...account('T02', 'Nurul Aina', 'TECHNICIAN', 'nurul.aina@apu.edu.my', now - 2 * day),
      status: 'INVITED',
      verified: false,
      opsPointsBalance: 0,
    },
    {
      ...account('T03', 'Marcus Tan', 'TECHNICIAN', 'marcus.tan@apu.edu.my', now - 135 * day),
      status: 'DEACTIVATED',
      verified: true,
      opsPointsBalance: 35,
    },
    {
      ...account('TP068419', 'Aisyah Rahman', 'CAMPUS_USER', 'tp068419@mail.apu.edu.my', now - 95 * day),
      status: 'ACTIVE',
      verified: true,
      strikeCount: 1,
      strikes: [iso(now - 18 * day)],
      ecoPoints: 240,
      lifetimePoints: 360,
    },
    {
      ...account('TP068420', 'Kevin Nair', 'CAMPUS_USER', 'tp068420@mail.apu.edu.my', now - 82 * day),
      status: 'ACTIVE',
      verified: true,
      strikeCount: 2,
      strikes: [iso(now - 42 * day), iso(now - 14 * day)],
      ecoPoints: 185,
      lifetimePoints: 265,
    },
    {
      ...account('TP068421', 'Daniel Wong', 'CAMPUS_USER', 'tp068421@mail.apu.edu.my', now - 105 * day),
      status: 'SUSPENDED',
      verified: true,
      strikeCount: 3,
      strikes: [iso(now - 64 * day), iso(now - 31 * day), iso(now - 5 * day)],
      ecoPoints: 120,
      lifetimePoints: 200,
    },
    {
      ...account('TP068422', 'Jason Lim', 'CAMPUS_USER', 'tp068422@mail.apu.edu.my', now - 150 * day),
      status: 'BANNED',
      verified: true,
      strikeCount: 5,
      strikes: [
        iso(now - 110 * day),
        iso(now - 88 * day),
        iso(now - 60 * day),
        iso(now - 35 * day),
        iso(now - 9 * day),
      ],
      ecoPoints: 0,
      lifetimePoints: 120,
    },
  ]

  // Past week: 6 completed shifts
  const history = roster(prevWeek, true)
  for (const s of history) {
    s.status = 'COMPLETED'
    s.emptySlotsAtLock = 0
  }

  // This week: 6 slots (active/completed + 1 temporarily closed)
  const thisWeekSlots = roster(week, true)
  thisWeekSlots.forEach((s, idx) => {
    const startMs = Date.parse(s.start)
    s.emptySlotsAtLock = 1
    if (idx === 5) {
      s.collectorId = null
      s.status = 'TEMPORARILY_CLOSED'
      return
    }
    if (idx === 4) {
      s.collectorId = 'C01'
    }
    if (startMs + 2 * hour <= now) s.status = 'COMPLETED'
    else if (startMs <= now) s.status = 'OPEN'
    else if (startMs - now < 0.5 * hour) s.status = 'OPENING_CONFIRMED'
    else s.status = 'CLAIMED'
  })

  // Next week: 6 slots (1 DROP_REQUESTED, 2 UNCLAIMED, 1 TEMPORARILY_CLOSED, 2 CLAIMED for C01)
  const nextWeekSlots = roster(nextWeek, false)
  nextWeekSlots.forEach((s, idx) => {
    s.emptySlotsAtLock = 2
    if (idx === 0) {
      s.collectorId = 'C01'
      s.status = 'CLAIMED'
    } else if (idx === 1) {
      s.collectorId = 'C01'
      s.status = 'DROP_REQUESTED'
    } else if (idx === 2) {
      s.collectorId = 'C01'
      s.status = 'CLAIMED'
    } else if (idx === 3 || idx === 4) {
      s.collectorId = null
      s.status = 'UNCLAIMED'
    } else {
      s.collectorId = null
      s.status = 'TEMPORARILY_CLOSED'
    }
  })

  const oct = Date.parse('2026-10-14T10:30:00+08:00')
  const oct2 = Date.parse('2026-10-26T15:40:00+08:00')
  const nov = Date.parse('2026-11-09T10:15:00+08:00')
  const nov2 = Date.parse('2026-11-18T16:10:00+08:00')
  const nov3 = Date.parse('2026-11-27T09:45:00+08:00')
  const dec1 = Date.parse('2026-12-07T10:00:00+08:00')
  const dec2 = Date.parse('2026-12-14T15:25:00+08:00')
  const dec3 = now - 26 * hour
  const dec4 = now - 6 * hour

  const items: Item[] = [
    // RECYCLED — Batch RB-001 (CONFIRMED, 12.60 kg total)
    {
      id: 'APC-000102',
      visitor: 'TP068419',
      collectorId: 'C01',
      ticketId: 'V-102',
      createdAt: iso(oct),
      model: 'Dell OptiPlex 7070 Tower',
      category: 'Desktop',
      sizeTier: 'LARGE',
      isHazardous: false,
      photo: '/images/laptop.svg',
      status: 'RECYCLED',
      handoverId: 'HND-191',
      ownerTechId: 'T01',
      initialWeightKg: 8.5,
      actualWeightKg: 8.4,
      slaDueAt: null,
      dataWipeStatus: 'STORAGE_REMOVED',
      tracks: ['HARDWARE'],
      batchId: 'RB-001',
      parts: [{ name: 'DDR4 8GB Stick', kg: 0.1 }],
      materials: mat(5.6, 1.3, 1.1, 0.0, 0.4, 'Steel bracket & glass'),
      outcome: 'BER_RECYCLE',
    },
    {
      id: 'APC-000104',
      visitor: 'TP068420',
      collectorId: 'C02',
      ticketId: 'V-104',
      createdAt: iso(oct2),
      model: 'LG UltraGear 24" LCD',
      category: 'Monitor',
      sizeTier: 'LARGE',
      isHazardous: false,
      photo: '/images/laptop.svg',
      status: 'RECYCLED',
      handoverId: 'HND-192',
      ownerTechId: 'T01',
      initialWeightKg: 4.3,
      actualWeightKg: 4.2,
      slaDueAt: null,
      dataWipeStatus: 'NO_STORAGE',
      tracks: [],
      batchId: 'RB-001',
      parts: [],
      materials: mat(1.9, 1.1, 0.6, 0.0, 0.6, 'Tempered LCD panel'),
      outcome: 'DIRECT_RECYCLE',
    },
    // RECYCLED — Batch RB-002 (CONFIRMED, 12.40 kg total)
    {
      id: 'APC-000106',
      visitor: 'TP068419',
      collectorId: 'C01',
      ticketId: 'V-106',
      createdAt: iso(nov),
      model: 'HP EliteDesk 800 G5',
      category: 'Desktop',
      sizeTier: 'LARGE',
      isHazardous: false,
      photo: '/images/laptop.svg',
      status: 'RECYCLED',
      handoverId: 'HND-194',
      ownerTechId: 'T01',
      initialWeightKg: 6.9,
      actualWeightKg: 6.8,
      slaDueAt: null,
      dataWipeStatus: 'DATA_WIPED',
      tracks: ['SOFTWARE'],
      batchId: 'RB-002',
      parts: [{ name: 'Cooling Fan', kg: 0.12 }],
      materials: mat(4.5, 1.0, 0.9, 0.0, 0.4, 'Copper heatsink mount'),
      outcome: 'BER_RECYCLE',
    },
    {
      id: 'APC-000107',
      visitor: 'TP068421',
      collectorId: 'C02',
      ticketId: 'V-107',
      createdAt: iso(nov2),
      model: 'UPS Battery Cartridge Rack',
      category: 'Battery / Powerbank',
      sizeTier: 'LARGE',
      isHazardous: true,
      photo: '/images/powerbank.svg',
      status: 'RECYCLED',
      handoverId: 'HND-195',
      ownerTechId: 'T01',
      initialWeightKg: 5.6,
      actualWeightKg: 5.6,
      slaDueAt: null,
      dataWipeStatus: 'NO_STORAGE',
      tracks: [],
      batchId: 'RB-002',
      parts: [],
      materials: mat(1.1, 0.7, 0.4, 3.1, 0.3, 'Ceramic fuse housing'),
      outcome: 'DIRECT_RECYCLE',
    },
    // REUSED — 5 items across Oct, Nov, Dec 2026
    {
      id: 'APC-000101',
      visitor: 'TP068419',
      collectorId: 'C01',
      ticketId: 'V-101',
      createdAt: iso(oct),
      model: 'ThinkPad X1 Carbon Gen 8',
      category: 'Laptop',
      sizeTier: 'LARGE',
      isHazardous: false,
      photo: '/images/laptop.svg',
      status: 'REUSED',
      handoverId: 'HND-190',
      ownerTechId: 'T01',
      initialWeightKg: 1.4,
      actualWeightKg: 1.4,
      slaDueAt: null,
      dataWipeStatus: 'DATA_WIPED',
      tracks: ['SOFTWARE'],
      batchId: null,
      parts: [],
      materials: null,
      outcome: 'REPAIRED_TO_REUSE',
    },
    {
      id: 'APC-000103',
      visitor: 'TP068420',
      collectorId: 'C01',
      ticketId: 'V-103',
      createdAt: iso(oct2),
      model: 'iPad Air 4th Gen (64GB)',
      category: 'Phone / Tablet',
      sizeTier: 'MEDIUM',
      isHazardous: false,
      photo: '/images/laptop.svg',
      status: 'REUSED',
      handoverId: 'HND-192',
      ownerTechId: 'T01',
      initialWeightKg: 0.46,
      actualWeightKg: 0.46,
      slaDueAt: null,
      dataWipeStatus: 'DATA_WIPED',
      tracks: [],
      batchId: null,
      parts: [],
      materials: null,
      outcome: 'DIRECT_REUSE',
    },
    {
      id: 'APC-000105',
      visitor: 'TP068419',
      collectorId: 'C02',
      ticketId: 'V-105',
      createdAt: iso(nov),
      model: 'Dell Latitude 5420',
      category: 'Laptop',
      sizeTier: 'LARGE',
      isHazardous: false,
      photo: '/images/laptop.svg',
      status: 'REUSED',
      handoverId: 'HND-194',
      ownerTechId: 'T01',
      initialWeightKg: 1.65,
      actualWeightKg: 1.65,
      slaDueAt: null,
      dataWipeStatus: 'DATA_WIPED',
      tracks: ['SOFTWARE', 'HARDWARE'],
      batchId: null,
      parts: [],
      materials: null,
      outcome: 'REPAIRED_TO_REUSE',
    },
    {
      id: 'APC-000108',
      visitor: 'TP068420',
      collectorId: 'C01',
      ticketId: 'V-108',
      createdAt: iso(nov3),
      model: 'Keychron K2 Mechanical Keyboard',
      category: 'Peripheral',
      sizeTier: 'MEDIUM',
      isHazardous: false,
      photo: '/images/laptop.svg',
      status: 'REUSED',
      handoverId: 'HND-196',
      ownerTechId: 'T01',
      initialWeightKg: 0.85,
      actualWeightKg: 0.85,
      slaDueAt: null,
      dataWipeStatus: 'NO_STORAGE',
      tracks: [],
      batchId: null,
      parts: [],
      materials: null,
      outcome: 'DIRECT_REUSE',
    },
    {
      id: 'APC-000110',
      visitor: 'TP068419',
      collectorId: 'C01',
      ticketId: 'V-110',
      createdAt: iso(dec1),
      model: 'MacBook Air M1 (2020)',
      category: 'Laptop',
      sizeTier: 'LARGE',
      isHazardous: false,
      photo: '/images/laptop.svg',
      status: 'REUSED',
      handoverId: 'HND-197',
      ownerTechId: 'T01',
      initialWeightKg: 1.3,
      actualWeightKg: 1.3,
      slaDueAt: null,
      dataWipeStatus: 'DATA_WIPED',
      tracks: ['SOFTWARE'],
      batchId: null,
      parts: [],
      materials: null,
      outcome: 'REPAIRED_TO_REUSE',
    },
    // AWAITING_BATCH — 2 locked in RB-005 (PENDING_ADMIN)
    {
      id: 'APC-000111',
      visitor: 'TP068420',
      collectorId: 'C01',
      ticketId: 'V-111',
      createdAt: iso(dec1),
      model: 'Acer Aspire 5 Chassis',
      category: 'Laptop',
      sizeTier: 'LARGE',
      isHazardous: false,
      photo: '/images/laptop.svg',
      status: 'AWAITING_BATCH',
      handoverId: 'HND-197',
      ownerTechId: 'T01',
      initialWeightKg: 2.1,
      actualWeightKg: 2.0,
      slaDueAt: null,
      dataWipeStatus: 'STORAGE_REMOVED',
      tracks: [],
      batchId: 'RB-005',
      parts: [],
      materials: mat(0.95, 0.55, 0.35, 0.15, 0, null),
      outcome: 'BER_RECYCLE',
    },
    {
      id: 'APC-000112',
      visitor: 'TP068421',
      collectorId: 'C02',
      ticketId: 'V-112',
      createdAt: iso(dec2),
      model: 'Cisco 2960 Switch (Faulty PSU)',
      category: 'E-Waste / Metal',
      sizeTier: 'LARGE',
      isHazardous: false,
      photo: '/images/laptop.svg',
      status: 'AWAITING_BATCH',
      handoverId: 'HND-198',
      ownerTechId: 'T01',
      initialWeightKg: 3.4,
      actualWeightKg: 3.4,
      slaDueAt: null,
      dataWipeStatus: 'NO_STORAGE',
      tracks: [],
      batchId: 'RB-005',
      parts: [],
      materials: mat(2.15, 0.4, 0.65, 0, 0.2, 'Rubber feet & insulating sheet'),
      outcome: 'DIRECT_RECYCLE',
    },
    // AWAITING_BATCH — 3 unlocked
    {
      id: 'APC-000113',
      visitor: 'TP068419',
      collectorId: 'C01',
      ticketId: 'V-113',
      createdAt: iso(dec2),
      model: 'Lenovo 65W USB-C Chargers (x4)',
      category: 'Charger / Cable',
      sizeTier: 'SMALL',
      isHazardous: false,
      photo: '/images/powerbank.svg',
      status: 'AWAITING_BATCH',
      handoverId: 'HND-198',
      ownerTechId: 'T01',
      initialWeightKg: 0.9,
      actualWeightKg: 0.9,
      slaDueAt: null,
      dataWipeStatus: 'NO_STORAGE',
      tracks: [],
      batchId: null,
      parts: [],
      materials: mat(0.35, 0.35, 0.2, 0, 0, null),
      outcome: 'DIRECT_RECYCLE',
    },
    {
      id: 'APC-000114',
      visitor: 'TP068420',
      collectorId: 'C01',
      ticketId: 'V-114',
      createdAt: iso(dec3),
      model: 'Sony WH-1000XM3 (Cracked Hinge)',
      category: 'Audio / Accessory',
      sizeTier: 'SMALL',
      isHazardous: false,
      photo: '/images/powerbank.svg',
      status: 'AWAITING_BATCH',
      handoverId: 'HND-199',
      ownerTechId: 'T01',
      initialWeightKg: 0.26,
      actualWeightKg: 0.26,
      slaDueAt: null,
      dataWipeStatus: 'NO_STORAGE',
      tracks: [],
      batchId: null,
      parts: [],
      materials: mat(0.05, 0.11, 0.04, 0.06, 0, null),
      outcome: 'DIRECT_RECYCLE',
    },
    {
      id: 'APC-000115',
      visitor: 'TP068419',
      collectorId: 'C01',
      ticketId: 'V-115',
      createdAt: iso(dec3),
      model: 'Samsung Galaxy S10 (Cracked Board)',
      category: 'Phone / Tablet',
      sizeTier: 'SMALL',
      isHazardous: false,
      photo: '/images/laptop.svg',
      status: 'AWAITING_BATCH',
      handoverId: 'HND-199',
      ownerTechId: 'T01',
      initialWeightKg: 0.2,
      actualWeightKg: 0.2,
      slaDueAt: null,
      dataWipeStatus: 'DATA_WIPED',
      tracks: [],
      batchId: null,
      parts: [],
      materials: mat(0.06, 0.03, 0.05, 0.06, 0, null),
      outcome: 'BER_RECYCLE',
    },
    // UNDER_REPAIR
    {
      id: 'APC-000118',
      visitor: 'TP068420',
      collectorId: 'C01',
      ticketId: 'V-118',
      createdAt: iso(dec3),
      model: 'ASUS ZenBook 14 (No Display)',
      category: 'Laptop',
      sizeTier: 'LARGE',
      isHazardous: false,
      photo: '/images/laptop.svg',
      status: 'UNDER_REPAIR',
      handoverId: 'HND-199',
      ownerTechId: 'T01',
      initialWeightKg: 1.35,
      actualWeightKg: 1.35,
      slaDueAt: iso(now + 44 * hour),
      dataWipeStatus: 'PENDING',
      tracks: ['HARDWARE'],
      batchId: null,
      parts: [],
      materials: null,
      outcome: null,
    },
    // INSPECTING — including overdue Hazardous APC-000119 Swollen Power Bank
    {
      id: 'APC-000119',
      visitor: 'TP068421',
      collectorId: 'C01',
      ticketId: 'V-119',
      createdAt: iso(now - 96 * hour),
      model: 'Swollen Power Bank 20,000mAh',
      category: 'Battery / Powerbank',
      sizeTier: 'SMALL',
      isHazardous: true,
      photo: '/images/powerbank.svg',
      status: 'INSPECTING',
      handoverId: 'HND-199',
      ownerTechId: 'T01',
      initialWeightKg: 0.42,
      actualWeightKg: null,
      slaDueAt: iso(now - 24 * hour),
      dataWipeStatus: 'NO_STORAGE',
      tracks: [],
      batchId: null,
      parts: [],
      materials: null,
      outcome: null,
    },
    {
      id: 'APC-000122',
      visitor: 'TP068419',
      collectorId: 'C01',
      ticketId: 'V-122',
      createdAt: iso(dec4),
      model: 'Dell Latitude 5400',
      category: 'Laptop',
      sizeTier: 'LARGE',
      isHazardous: false,
      photo: '/images/laptop.svg',
      status: 'INSPECTING',
      handoverId: 'HND-200',
      ownerTechId: 'T01',
      initialWeightKg: null,
      actualWeightKg: null,
      slaDueAt: iso(now + 108 * hour),
      dataWipeStatus: 'PENDING',
      tracks: [],
      batchId: null,
      parts: [],
      materials: null,
      outcome: null,
    },
    // HANDOVER_SUBMITTED — HND-201
    {
      id: 'APC-000126',
      visitor: 'TP068420',
      collectorId: 'C01',
      ticketId: 'V-126',
      createdAt: iso(now - 3 * hour),
      model: 'Logitech MX Master 3S',
      category: 'Peripheral',
      sizeTier: 'SMALL',
      isHazardous: false,
      photo: '/images/laptop.svg',
      status: 'HANDOVER_SUBMITTED',
      handoverId: 'HND-201',
      ownerTechId: null,
      initialWeightKg: null,
      actualWeightKg: null,
      slaDueAt: null,
      dataWipeStatus: 'NO_STORAGE',
      tracks: [],
      batchId: null,
      parts: [],
      materials: null,
      outcome: null,
    },
    // RECEIVED
    {
      id: 'APC-000128',
      visitor: 'TP068419',
      collectorId: 'C01',
      ticketId: 'V-128',
      createdAt: iso(now - 45 * 60_000),
      model: 'Anker 737 USB-C Cable Set',
      category: 'Charger / Cable',
      sizeTier: 'SMALL',
      isHazardous: false,
      photo: '/images/powerbank.svg',
      status: 'RECEIVED',
      handoverId: null,
      ownerTechId: null,
      initialWeightKg: null,
      actualWeightKg: null,
      slaDueAt: null,
      dataWipeStatus: 'NO_STORAGE',
      tracks: [],
      batchId: null,
      parts: [],
      materials: null,
      outcome: null,
    },
  ]

  const db: Database = {
    serial: 210,
    accounts,
    slots: [...history, ...thisWeekSlots, ...nextWeekSlots],
    items,
    bookings: [],
    tickets: items.map((i, idx) => ({
      id: i.ticketId,
      slotId: history[idx % history.length].id,
      visitor: i.visitor,
      number: 'Q' + i.id.slice(-3),
      status: 'DONE',
      skips: 0,
      deadline: null,
      remaining: 0,
      override: false,
    })),
    handovers: [
      {
        id: 'HND-199',
        collectorId: 'C01',
        assignedTechId: 'T01',
        submittedAt: iso(now - 97 * hour),
        confirmedAt: iso(now - 96 * hour),
        status: 'CONFIRMED',
        items: ['APC-000114', 'APC-000115', 'APC-000118', 'APC-000119'],
      },
      {
        id: 'HND-200',
        collectorId: 'C01',
        assignedTechId: 'T01',
        submittedAt: iso(dec4 - hour),
        confirmedAt: iso(dec4),
        status: 'CONFIRMED',
        items: ['APC-000122'],
      },
      {
        id: 'HND-201',
        collectorId: 'C01',
        assignedTechId: 'T01',
        submittedAt: iso(now - 2 * hour),
        confirmedAt: null,
        status: 'AWAITING',
        items: ['APC-000126'],
      },
    ],
    batches: [
      {
        id: 'RB-005',
        techId: 'T01',
        items: ['APC-000111', 'APC-000112'],
        recyclerId: 'REC-001',
        handoverPhoto: VALID_RECEIPT_PNG,
        status: 'PENDING_ADMIN',
        receipt: {
          id: 'RCP-RB-005',
          stamp: 'PENDING_ADMIN',
          createdAt: iso(now - 14 * hour),
        },
      },
      {
        id: 'RB-002',
        techId: 'T01',
        items: ['APC-000106', 'APC-000107'],
        recyclerId: 'REC-002',
        handoverPhoto: VALID_RECEIPT_PNG,
        status: 'CONFIRMED',
        receipt: {
          id: 'RCP-RB-002',
          stamp: 'CONFIRMED',
          createdAt: iso(nov2 + 4 * hour),
        },
      },
      {
        id: 'RB-001',
        techId: 'T01',
        items: ['APC-000102', 'APC-000104'],
        recyclerId: 'REC-001',
        handoverPhoto: VALID_RECEIPT_PNG,
        status: 'CONFIRMED',
        receipt: {
          id: 'RCP-RB-001',
          stamp: 'CONFIRMED',
          createdAt: iso(oct2 + 5 * hour),
        },
      },
    ],
    rewards: [
      { id: 'RW-001', name: 'APCycle Canvas Tote Bag', cost: 20, stock: 12 },
      { id: 'RW-002', name: 'Stainless Steel Tumbler', cost: 80, stock: 8 },
      { id: 'RW-003', name: 'Recycled Cable Organiser', cost: 40, stock: 3 },
      { id: 'RW-004', name: 'APU Eco Lanyard & Badge', cost: 15, stock: 26 },
    ],
    pickups: [
      {
        id: 'RDM-00482',
        visitor: 'TP068419',
        name: 'Stainless Steel Tumbler',
        cost: 80,
        status: 'READY_FOR_PICKUP',
      },
      {
        id: 'RDM-00451',
        visitor: 'TP068420',
        name: 'APCycle Canvas Tote Bag',
        cost: 20,
        status: 'COLLECTED',
      },
    ],
    rejections: [
      {
        id: 'REJ-0104',
        ticketId: 'V-104',
        reason: 'Non-electronic item',
        notes: 'Plastic laptop carrying sleeve submitted without device.',
        photo: '/images/laptop.svg',
      },
      {
        id: 'REJ-0109',
        ticketId: 'V-109',
        reason: 'Commercial / bulk waste',
        notes: 'Box of 18 fluorescent tubes — redirected to campus facility.',
        photo: '/images/powerbank.svg',
      },
    ],
    payouts: [
      {
        id: 'PAY-001',
        userId: 'T03',
        amount: 45,
        status: 'PAID',
        at: iso(now - 30 * day),
      },
    ],
    auditLogs: [
      {
        actor: 'T01',
        action: 'BATCH_SUBMITTED',
        ref: 'RB-005',
        detail: '2 items (5.40 kg) handed to GreenTech Certified Recycling · RCP-RB-005',
        at: iso(now - 14 * hour),
      },
      {
        actor: 'C01',
        action: 'DROP_REQUESTED',
        ref: nextWeekSlots[1].id,
        detail: 'Ahmad Faiz requested drop for Wed 15:00–17:00 MYT slot',
        at: iso(now - 18 * hour),
      },
      {
        actor: 'T01',
        action: 'WEIGHT_EDITED',
        ref: 'APC-000111',
        detail: 'Actual weight adjusted from 2.10 kg to 2.00 kg before batching',
        at: iso(now - 22 * hour),
      },
      {
        actor: 'C01',
        action: 'HANDOVER_SUBMITTED',
        ref: 'HND-201',
        detail: '1 item (APC-000126) submitted for technician intake confirmation',
        at: iso(now - 2 * hour),
      },
      {
        actor: 'SYSTEM',
        action: 'SHIFT_MISSED',
        ref: history[1].id,
        beneficiary: 'C02',
        delta: -25,
        detail: 'Farah Nabila missed opening confirmation deadline · stake deducted',
        at: iso(now - 4 * day),
      },
      {
        actor: 'SYSTEM',
        action: 'ACCOUNT_SUSPENDED',
        ref: 'TP068421',
        beneficiary: 'TP068421',
        detail: 'Daniel Wong reached 3/5 strikes (no-show escalation); Eco-Points frozen',
        at: iso(now - 5 * day),
      },
      {
        actor: 'SYSTEM',
        action: 'NO_SHOW',
        ref: 'B-1042',
        beneficiary: 'TP068421',
        detail: 'Missed booked appointment at Atrium Booth A (strike 3 of 5)',
        at: iso(now - 5 * day - 10 * 60_000),
      },
      {
        actor: 'T01',
        action: 'ECO_POINTS_AWARDED',
        ref: 'APC-000110',
        beneficiary: 'TP068419',
        delta: 50,
        detail: 'MacBook Air M1 (2020) · Repaired to Reuse',
        at: iso(dec1 + 6 * hour),
      },
      {
        actor: 'T01',
        action: 'OPS_POINTS_AWARDED',
        ref: 'APC-000110',
        beneficiary: 'T01',
        delta: 10,
        detail: 'Completed dual-track repair to reuse',
        at: iso(dec1 + 6 * hour),
      },
      {
        actor: 'T01',
        action: 'SALVAGE_PART_RECORDED',
        ref: 'APC-000106',
        detail: 'Salvaged Cooling Fan (0.12 kg) prior to recycling split',
        at: iso(nov + 3 * hour),
      },
      {
        actor: 'A01',
        action: 'BATCH_CONFIRMED',
        ref: 'RB-002',
        detail: 'Confirmed 12.40 kg handover to Eco Recovery Sdn Bhd · RCP-RB-002',
        at: iso(nov2 + 6 * hour),
      },
      {
        actor: 'T01',
        action: 'SALVAGE_PART_RECORDED',
        ref: 'APC-000102',
        detail: 'Salvaged DDR4 8GB Stick (0.10 kg) for lab reuse',
        at: iso(oct + 4 * hour),
      },
      {
        actor: 'A01',
        action: 'BATCH_CONFIRMED',
        ref: 'RB-001',
        detail: 'Confirmed 12.60 kg handover to GreenTech Certified Recycling · RCP-RB-001',
        at: iso(oct2 + 7 * hour),
      },
      {
        actor: 'A01',
        action: 'ACCOUNT_DEACTIVATE',
        ref: 'T03',
        detail: 'Marcus Tan deactivated after clearing open items and pending batches',
        at: iso(now - 31 * day),
      },
    ],
    notifications: [
      {
        userId: 'A01',
        message: 'Recycling batch pending review · RB-005 (5.40 kg) · GreenTech Certified Recycling',
        read: false,
        at: iso(now - 14 * hour),
      },
      {
        userId: 'A01',
        message: 'Drop request submitted · ' + nextWeekSlots[1].id + ' · Ahmad Faiz requested release',
        read: false,
        at: iso(now - 18 * hour),
      },
      {
        userId: 'A01',
        message: 'Hazardous item SLA overdue · APC-000119 · Swollen Power Bank 20,000mAh',
        read: false,
        at: iso(now - 24 * hour),
      },
      {
        userId: 'A01',
        message: 'Collector stake locked · Farah Nabila (0 pts) · Reset required before claiming',
        read: false,
        at: iso(now - 4 * day),
      },
      {
        userId: 'A01',
        message: 'Account suspended at 3/5 strikes · Daniel Wong (TP068421) · Eco-Points frozen',
        read: true,
        at: iso(now - 5 * day),
      },
      {
        userId: 'A01',
        message: 'Reward ready for pickup · RDM-00482 · Stainless Steel Tumbler (Aisyah Rahman)',
        read: true,
        at: iso(now - 6 * day),
      },
      {
        userId: 'A01',
        message: 'Recycling batch confirmed · RB-002 (12.40 kg) · RCP-RB-002',
        read: true,
        at: iso(nov2 + 6 * hour),
      },
      {
        userId: 'A01',
        message: 'Technician invitation pending · Nurul Aina (T02) · Awaiting self-activation',
        read: true,
        at: iso(now - 2 * day),
      },
      {
        userId: 'TP068419',
        message: 'MacBook Air M1 (2020) earned you 50 Eco-Points · Repaired to Reuse',
        read: false,
        at: iso(dec1 + 6 * hour),
      },
      {
        userId: 'T01',
        message: 'Handover awaiting intake · HND-201 · 1 item from Ahmad Faiz',
        read: false,
        at: iso(now - 2 * hour),
      },
    ],
    settings: {
      first: 30,
      extra: 20,
      cap: 3,
      stakeLoss: 25,
      miss: 10,
      normalHours: 120,
      hazardHours: 72,
      tech: [10, 5, 3],
      eco: [50, 40, 20],
      recyclers: {
        'REC-001': 'GreenTech Certified Recycling',
        'REC-002': 'Eco Recovery Sdn Bhd',
        'REC-003': 'Urban Metals Recovery',
        'REC-004': 'Renew Resources MY',
      },
    },
    credentials: Object.fromEntries(accounts.map((a) => [a.id, 'password123'])),
    tokens: { T02: 'invite-nurul-2026' },
    resets: {},
    settled: [],
  }

  return db
}

export function setDemoMode(enabled: boolean) {
  try {
    localStorage.setItem(DEMO_MODE_KEY, enabled ? 'true' : 'false')
    if (enabled && !localStorage.getItem(DEMO_DB_KEY)) {
      localStorage.setItem(DEMO_DB_KEY, JSON.stringify(seed(Date.now())))
    }
    if (!enabled && !localStorage.getItem(REAL_DB_KEY)) {
      localStorage.setItem(REAL_DB_KEY, JSON.stringify(emptySeed(Date.now())))
    }
  } catch {
    // ignore storage errors
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('apcycle-demo'))
}

export function saveDemoDb(db: Database) {
  localStorage.setItem(DEMO_MODE_KEY, 'true')
  localStorage.setItem(DEMO_DB_KEY, JSON.stringify(db))
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('apcycle-demo'))
}

export function resetDemoDb() {
  localStorage.setItem(DEMO_MODE_KEY, 'true')
  localStorage.setItem(DEMO_DB_KEY, JSON.stringify(seed(Date.now())))
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('apcycle-demo'))
}

export function resetMockDb() {
  localStorage.removeItem(dbKey + '.remember')
  localStorage.removeItem(dbKey + '.guest')
  localStorage.setItem(activeDbKey(), JSON.stringify(isDemoMode() ? seed(Date.now()) : emptySeed(Date.now())))
  sessionStorage.removeItem(dbKey)
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('apcycle-demo'))
}

export function loadDb(now: number): Database {
  const key = activeDbKey()
  const raw = localStorage.getItem(key)
  if (raw) return JSON.parse(raw)
  return isDemoMode() ? seed(now) : emptySeed(now)
}
