import { keys } from '@/types'
import type { Account, StaffDashboard, UserRole, Slot, Item, Materials } from '@/types'
import { settlement, units, day, hour, iso, monday } from '@/lib/format'

export type Database = Omit<StaffDashboard, 'me' | 'code' | 'leaderboard'> & {
  registrations: Record<string, { id: string; name: string; email: string; credential: string }>
  emails: { purpose: import('@/types').EmailPurpose; email: string; at: string; ref: string }[]
  serial: number
  sequences?: Record<string, number>
  credentials: Record<string, string>
  tokens: Record<string, { token: string; expires: string }>
  pendingPhotos: Record<string, import('@/types').PendingPhoto>
  passkeyAttempts: Record<string, { failures: number; lockedUntil: number }>
  resets: Record<string, { token: string; expires: string }>
  settled: string[]
  operations: { userId: string; key: string; request: string; ref: string }[]
  attendance: {
    slotId: string
    collectorId: string
    week: string
    at: string
    outcome: 'COMPLETED' | 'NO_SHOW'
    policy: Pick<StaffDashboard['settings'], 'first' | 'extra' | 'stakeLoss'>
    awarded: number
  }[]
  weeklyEvaluations: {
    collectorId: string
    week: string
    at: string
    active: boolean
    graceDays: number
    miss: number
    emptySlots: number
    worked: number
    prior: number
    missed: boolean
    charged: number
  }[]
}

export const dbKey = 'apcycle.v3.3'
export const REAL_DB_KEY = 'apcycle.real.v3'
const DEMO_DB_KEY = 'apcycle.demo.v3'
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

export function expiry(date: string) {
  const d = new Date(Date.parse(date) + 8 * hour),
    n = d.getUTCDate()
  d.setUTCDate(1)
  d.setUTCMonth(d.getUTCMonth() + 7)
  d.setUTCDate(0)
  d.setUTCDate(Math.min(n, d.getUTCDate()))
  return d.getTime() - 8 * hour
}

export function strikeHistory(userId: string, dates: string[]): Account['strikes'] {
  return dates.map((at, i) => ({ id: userId + '-' + (i + 1), at, reason: 'BOOKING_NO_SHOW' }))
}
function defaultSettings(): StaffDashboard['settings'] {
  return {
    version: 1,
    first: 30,
    extra: 20,
    stakeLoss: 25,
    miss: 10,
    normalHours: 120,
    hazardHours: 72,
    tech: [10, 5, 3],
    collectorGraceDays: 28,
    eco: { directReuse: 30, repairedToReuse: 26, recycled: 15 },
    recyclers: [
      { id: 'REC-001', contact: 'recycler1@example.org', name: 'GreenTech Certified Recycling', isActive: true },
      { id: 'REC-002', contact: 'recycler2@example.org', name: 'Eco Recovery Sdn Bhd', isActive: true },
      { id: 'REC-003', contact: 'recycler3@example.org', name: 'Urban Metals Recovery', isActive: true },
      { id: 'REC-004', contact: 'recycler4@example.org', name: 'Renew Resources MY', isActive: true },
    ],
  }
}
// Opaque change detector for the local mock. Hash the persisted JSON representation,
// including evidence and notes, so even a well-formed replacement invalidates review.
export function batchRevision(batch: Omit<StaffDashboard['batches'][number], 'revision'>) {
  const content = JSON.stringify({ ...batch, revision: undefined })
  let hash = 2166136261
  for (let i = 0; i < content.length; i++) hash = Math.imul(hash ^ content.charCodeAt(i), 16777619)
  return (hash >>> 0).toString(16)
}

export function batchTotals(
  items: Item[],
  ids: string[],
  recycler: StaffDashboard['batches'][number]['recyclerSnapshot'],
) {
  const materialsTotal = mat(0, 0, 0, 0, 0)
  const itemSnapshots: StaffDashboard['batches'][number]['itemSnapshots'][number][] = []
  let weight = 0
  for (const id of ids) {
    const item = items.find((i) => i.id === id)
    if (!item?.materials || !item.actualWeightKg) throw new Error('Incomplete batch item')
    itemSnapshots.push(structuredClone({ ...item, materials: item.materials }))
    weight += units(item.actualWeightKg)
    for (const key of keys) materialsTotal[key] += units(item.materials[key])
  }
  for (const key of keys) materialsTotal[key] /= 100
  return {
    itemSnapshots,
    materialsTotal,
    totalWeightKg: weight / 100,
    recyclerSnapshot: { id: recycler.id, name: recycler.name },
  }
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
  const accounts = users.map(([id, name, role], index) => ({
    ...account(id, name, role, `${id.toLowerCase()}@apu.edu.my`, now, index + 1),
    status: 'ACTIVE' as const,
    verified: true,
    depositStakePts: role === 'COLLECTOR' ? 75 : null,
  }))
  return {
    registrations: {},
    emails: [],
    serial: 1,
    accounts,
    slots: [...roster(week, false), ...roster(week + 7 * day, false)],
    items: [],
    bookings: [],
    tickets: [],
    handovers: [],
    batches: [],
    rewards: [],
    vouchers: [],
    auditLogs: [],
    notifications: [],
    rejections: [],
    payouts: [],
    settings: defaultSettings(),
    credentials: Object.fromEntries(accounts.map((a) => [a.id, 'password123'])),
    tokens: {},
    pendingPhotos: {},
    passkeyAttempts: {},
    opsLedger: [],
    resets: {},
    settled: [],
    operations: [],
    attendance: [],
    weeklyEvaluations: [],
  }
}

export function account(
  id: string,
  name: string,
  role: 'CAMPUS_USER',
  email: string,
  now: number,
  sequence: number,
): import('@/types').CampusAccount
export function account(
  id: string,
  name: string,
  role: Exclude<UserRole, 'CAMPUS_USER'>,
  email: string,
  now: number,
  sequence: number,
): import('@/types').StaffAccount
export function account(
  id: string,
  name: string,
  role: UserRole,
  email: string,
  now: number,
  sequence: number,
): Account
export function account(
  id: string,
  name: string,
  role: UserRole,
  email: string,
  now: number,
  sequence: number,
): Account {
  return {
    id,
    accountCode: 'ACC-' + iso(now + 8 * hour).slice(0, 4) + '-' + String(sequence).padStart(6, '0'),
    campusId: role === 'CAMPUS_USER' ? id : undefined,
    name,
    ...(role === 'CAMPUS_USER'
      ? { role, status: 'ACTIVE' as const, strikeCount: 0 }
      : { role, status: 'INVITED' as const, strikeCount: null }),
    email,
    createdAt: iso(now),
    verified: role === 'CAMPUS_USER',
    strikes: [],
    strikesExpireAt: null,
    strikesPaused: false,
    depositStakePts: role === 'COLLECTOR' ? 75 : null,
    opsPointsBalance: 0,
    rewardPoints: 0,
    ecoPoints: 0,
  }
}

export function roster(week: number, staffed = false) {
  return [9, 15, 57, 63, 105, 111].map((h, i): Slot => ({
    handoverRevision: 0,
    id: 'SLT-' + String(Math.floor(week / (7 * day)) * 6 + i - 10000).padStart(4, '0'),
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

// 1280 × 720 indexed PNG for offline evidence fixtures.
export const demoPhoto =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAABQAAAALQAQMAAAD1s08VAAAABlBMVEXb6v4dTtgrT+OHAAABbElEQVR42u3csQkAIAxFwey/tG5goUT8eK+1udYEUiVJkiRJkiRJkiRJkiRJkiRJkiRJkiRJkiRJkiRJkiRJkiRJim1cCBAQEBAQEBAQEBAQEBAQcB/YPhkABAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEXD0e3+EEBAQEBAQEBAQEBAQEBAQEfBRoeAQICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIGAJsDxAQEBAQEBAQEBAQEBAQUJIkSZL0Yf7FgICAgICAgICAgICAgICAgDbukiRJkiRJkiRJkiRJkiRJkiRJkiRJkiRJkiRJkiRJkiRJkiRJkiRJkiQprAkfvoq2d5rr2AAAAABJRU5ErkJggg=='

export function seed(now: number): Database {
  const week = monday(now)
  const nextWeek = week + 7 * day
  const prevWeek = week - 7 * day

  const accounts: Account[] = [
    {
      ...account('A01', 'Sarah Tan', 'ADMIN', 'sarah.tan@apu.edu.my', now - 160 * day, 1),
      status: 'ACTIVE',
      verified: true,
    },
    {
      ...account('C01', 'Ahmad Faiz', 'COLLECTOR', 'ahmad.faiz@apu.edu.my', now - 120 * day, 2),
      status: 'ACTIVE',
      verified: true,
      depositStakePts: 75,
      opsPointsBalance: 160,
    },
    {
      ...account('C02', 'Farah Nabila', 'COLLECTOR', 'farah.nabila@apu.edu.my', now - 110 * day, 3),
      status: 'ACTIVE',
      verified: true,
      depositStakePts: 0,
      opsPointsBalance: 90,
    },
    {
      ...account('T01', 'Lim Wei Jie', 'TECHNICIAN', 'lim.weijie@apu.edu.my', now - 140 * day, 4),
      status: 'ACTIVE',
      verified: true,
      opsPointsBalance: 440,
    },
    {
      ...account('T02', 'Nurul Aina', 'TECHNICIAN', 'nurul.aina@apu.edu.my', now - 2 * day, 5),
      status: 'INVITED',
      verified: false,
      opsPointsBalance: 0,
    },
    {
      ...account('T03', 'Marcus Tan', 'TECHNICIAN', 'marcus.tan@apu.edu.my', now - 135 * day, 6),
      status: 'DEACTIVATED',
      verified: true,
      opsPointsBalance: 35,
    },
    {
      ...account(
        'TP068419',
        'Aisyah Rahman',
        'CAMPUS_USER',
        'tp068419@mail.apu.edu.my',
        now - 95 * day,
        7,
      ),
      status: 'ACTIVE',
      verified: true,
      strikeCount: 1,
      strikes: strikeHistory('TP068419', [iso(now - 18 * day)]),
      rewardPoints: 240,
      ecoPoints: 360,
    },
    {
      ...account(
        'TP068420',
        'Kevin Nair',
        'CAMPUS_USER',
        'tp068420@mail.apu.edu.my',
        now - 82 * day,
        8,
      ),
      status: 'ACTIVE',
      verified: true,
      strikeCount: 2,
      strikes: strikeHistory('TP068420', [iso(now - 42 * day), iso(now - 14 * day)]),
      rewardPoints: 185,
      ecoPoints: 265,
    },
    {
      ...account(
        'TP068421',
        'Daniel Wong',
        'CAMPUS_USER',
        'tp068421@mail.apu.edu.my',
        now - 105 * day,
        9,
      ),
      status: 'SUSPENDED',
      verified: true,
      strikeCount: 3,
      strikes: strikeHistory('TP068421', [
        iso(now - 64 * day),
        iso(now - 31 * day),
        iso(now - 5 * day),
      ]),
      rewardPoints: 120,
      ecoPoints: 200,
    },
    {
      ...account(
        'TP068422',
        'Jason Lim',
        'CAMPUS_USER',
        'tp068422@mail.apu.edu.my',
        now - 150 * day,
        10,
      ),
      status: 'BANNED',
      verified: true,
      strikeCount: 5,
      strikes: strikeHistory('TP068422', [
        iso(now - 110 * day),
        iso(now - 88 * day),
        iso(now - 60 * day),
        iso(now - 35 * day),
        iso(now - 9 * day),
      ]),
      rewardPoints: 0,
      ecoPoints: 120,
    },
  ]

  for (const a of accounts) {
    a.strikesPaused = a.status === 'SUSPENDED'
    if (a.strikes.length && a.status === 'ACTIVE')
      a.strikesExpireAt = iso(expiry(a.strikes[a.strikes.length - 1].at))
  }
  const history = Array.from({ length: 9 }, (_, index) =>
    roster(prevWeek - index * 7 * day, true),
  ).flat()
  for (const s of history) {
    s.status = 'COMPLETED'
    s.emptySlotsAtLock = 0
  }
  const missed = history[1]
  missed.status = 'TEMPORARILY_CLOSED'
  missed.missed = true
  const missedAt = iso(Date.parse(missed.start) - hour / 2)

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
    else if (startMs - now < 0.5 * hour) s.status = 'CONFIRMED'
    else s.status = 'CLAIMED'
  })

  const nextWeekSlots = roster(nextWeek, false)
  nextWeekSlots.forEach((s, idx) => {
    if (idx === 0) {
      s.collectorId = 'C01'
      s.status = 'CLAIMED'
    } else if (idx === 1) {
      s.collectorId = 'C01'
      s.status = 'PENDING_DROP'
      s.dropReason = 'Requested release'
    } else if (idx === 2) {
      s.collectorId = 'C01'
      s.status = 'CLAIMED'
    }
  })

  // Place each visit one hour into a real historical shift, even under the demo clock.
  const visitAt = (weeksAgo: number, shiftHour: number) =>
    week - weeksAgo * 7 * day + (shiftHour + 1) * hour
  const oct = visitAt(9, 9)
  const oct2 = visitAt(8, 15)
  const nov = visitAt(7, 9)
  const nov2 = visitAt(6, 63)
  const nov3 = visitAt(5, 105)
  const dec1 = visitAt(4, 9)
  const dec2 = visitAt(3, 15)
  const dec3 = visitAt(2, 57)
  const dec4 = visitAt(1, 9)
  const lastVisit = visitAt(1, 105)
  function visitSlot(createdAt: string, collectorId: string) {
    const slot = history.find(
      (s) => s.collectorId === collectorId && Date.parse(s.start) + hour === Date.parse(createdAt),
    )
    if (!slot) throw Error('Missing historical collection shift')
    return slot.id
  }

  const fixtures: Omit<Item, keyof import('@/types').Settlement>[] = [
    // RECYCLED — Batch RB-001 (CONFIRMED, 12.60 kg total)
    {
      id: 'APC-000102',
      donorUserId: 'TP068419',
      collectorId: 'C01',
      ticketId: 'VIS-102',
      createdAt: iso(oct),
      model: 'Dell OptiPlex 7070 Tower',
      category: 'Desktop',
      sizeTier: 'LARGE',
      isHazardous: false,
      photo: demoPhoto,
      status: 'RECYCLED',
      handoverId: 'HND-191',
      ownerTechId: 'T01',
      initialWeightKg: 8.5,
      actualWeightKg: 8.4,
      slaDueAt: null,
      dataWipeStatus: 'STORAGE_REMOVED',
      tracks: ['HARDWARE'],
      batchId: 'RB-001',
      activeRepairTrack: null,
      materials: mat(5.6, 1.3, 1.1, 0.0, 0.4, 'Steel bracket & glass'),
      outcome: 'BER_RECYCLE',
    },
    {
      id: 'APC-000104',
      donorUserId: 'TP068420',
      collectorId: 'C02',
      ticketId: 'VIS-104',
      createdAt: iso(oct2),
      model: 'LG UltraGear 24" LCD',
      category: 'Monitor',
      sizeTier: 'LARGE',
      isHazardous: false,
      photo: demoPhoto,
      status: 'RECYCLED',
      handoverId: 'HND-192',
      ownerTechId: 'T01',
      initialWeightKg: 4.3,
      actualWeightKg: 4.2,
      slaDueAt: null,
      dataWipeStatus: 'NO_STORAGE',
      tracks: [],
      batchId: 'RB-001',
      activeRepairTrack: null,
      materials: mat(1.9, 1.1, 0.6, 0.0, 0.6, 'Tempered LCD panel'),
      outcome: 'DIRECT_RECYCLE',
    },
    // RECYCLED — Batch RB-002 (CONFIRMED, 12.40 kg total)
    {
      id: 'APC-000106',
      donorUserId: 'TP068419',
      collectorId: 'C01',
      ticketId: 'VIS-106',
      createdAt: iso(nov),
      model: 'HP EliteDesk 800 G5',
      category: 'Desktop',
      sizeTier: 'LARGE',
      isHazardous: false,
      photo: demoPhoto,
      status: 'RECYCLED',
      handoverId: 'HND-194',
      ownerTechId: 'T01',
      initialWeightKg: 6.9,
      actualWeightKg: 6.8,
      slaDueAt: null,
      dataWipeStatus: 'DATA_WIPED',
      tracks: ['SOFTWARE'],
      batchId: 'RB-002',
      activeRepairTrack: null,
      materials: mat(4.5, 1.0, 0.9, 0.0, 0.4, 'Copper heatsink mount'),
      outcome: 'BER_RECYCLE',
    },
    {
      id: 'APC-000107',
      donorUserId: 'TP068421',
      collectorId: 'C02',
      ticketId: 'VIS-107',
      createdAt: iso(nov2),
      model: 'UPS Battery Cartridge Rack',
      category: 'Battery / Powerbank',
      sizeTier: 'LARGE',
      isHazardous: true,
      photo: demoPhoto,
      status: 'RECYCLED',
      handoverId: 'HND-195',
      ownerTechId: 'T01',
      initialWeightKg: 5.6,
      actualWeightKg: 5.6,
      slaDueAt: null,
      dataWipeStatus: 'EXEMPT',
      tracks: [],
      batchId: 'RB-002',
      activeRepairTrack: null,
      materials: mat(1.1, 0.7, 0.4, 3.1, 0.3, 'Ceramic fuse housing'),
      outcome: 'DIRECT_RECYCLE',
    },
    // REUSED — 5 items across Oct, Nov, Dec 2026
    {
      id: 'APC-000101',
      donorUserId: 'TP068419',
      collectorId: 'C01',
      ticketId: 'VIS-101',
      createdAt: iso(oct),
      model: 'ThinkPad X1 Carbon Gen 8',
      category: 'Laptop',
      sizeTier: 'LARGE',
      isHazardous: false,
      photo: demoPhoto,
      status: 'REUSED',
      handoverId: 'HND-190',
      ownerTechId: 'T01',
      initialWeightKg: 1.4,
      actualWeightKg: 1.4,
      slaDueAt: null,
      dataWipeStatus: 'DATA_WIPED',
      tracks: ['SOFTWARE'],
      batchId: null,
      activeRepairTrack: null,
      materials: null,
      outcome: 'REPAIRED_TO_REUSE',
    },
    {
      id: 'APC-000103',
      donorUserId: 'TP068420',
      collectorId: 'C01',
      ticketId: 'VIS-103',
      createdAt: iso(visitAt(8, 9)),
      model: 'iPad Air 4th Gen (64GB)',
      category: 'Phone / Tablet',
      sizeTier: 'MEDIUM',
      isHazardous: false,
      photo: demoPhoto,
      status: 'REUSED',
      handoverId: 'HND-193',
      ownerTechId: 'T01',
      initialWeightKg: 0.46,
      actualWeightKg: 0.46,
      slaDueAt: null,
      dataWipeStatus: 'DATA_WIPED',
      tracks: [],
      batchId: null,
      activeRepairTrack: null,
      materials: null,
      outcome: 'DIRECT_REUSE',
    },
    {
      id: 'APC-000105',
      donorUserId: 'TP068419',
      collectorId: 'C02',
      ticketId: 'VIS-105',
      createdAt: iso(visitAt(7, 15)),
      model: 'Dell Latitude 5420',
      category: 'Laptop',
      sizeTier: 'LARGE',
      isHazardous: false,
      photo: demoPhoto,
      status: 'REUSED',
      handoverId: 'HND-189',
      ownerTechId: 'T01',
      initialWeightKg: 1.65,
      actualWeightKg: 1.65,
      slaDueAt: null,
      dataWipeStatus: 'DATA_WIPED',
      tracks: ['SOFTWARE', 'HARDWARE'],
      batchId: null,
      activeRepairTrack: null,
      materials: null,
      outcome: 'REPAIRED_TO_REUSE',
    },
    {
      id: 'APC-000108',
      donorUserId: 'TP068420',
      collectorId: 'C01',
      ticketId: 'VIS-108',
      createdAt: iso(nov3),
      model: 'Keychron K2 Mechanical Keyboard',
      category: 'Peripheral',
      sizeTier: 'MEDIUM',
      isHazardous: false,
      photo: demoPhoto,
      status: 'REUSED',
      handoverId: 'HND-196',
      ownerTechId: 'T01',
      initialWeightKg: 0.85,
      actualWeightKg: 0.85,
      slaDueAt: null,
      dataWipeStatus: 'NO_STORAGE',
      tracks: [],
      batchId: null,
      activeRepairTrack: null,
      materials: null,
      outcome: 'DIRECT_REUSE',
    },
    {
      id: 'APC-000110',
      donorUserId: 'TP068419',
      collectorId: 'C01',
      ticketId: 'VIS-110',
      createdAt: iso(dec1),
      model: 'MacBook Air M1 (2020)',
      category: 'Laptop',
      sizeTier: 'LARGE',
      isHazardous: false,
      photo: demoPhoto,
      status: 'REUSED',
      handoverId: 'HND-197',
      ownerTechId: 'T01',
      initialWeightKg: 1.3,
      actualWeightKg: 1.3,
      slaDueAt: null,
      dataWipeStatus: 'DATA_WIPED',
      tracks: ['SOFTWARE'],
      batchId: null,
      activeRepairTrack: null,
      materials: null,
      outcome: 'REPAIRED_TO_REUSE',
    },
    // AWAITING_BATCH — 2 locked in RB-005 (PENDING_ADMIN)
    {
      id: 'APC-000111',
      donorUserId: 'TP068420',
      collectorId: 'C01',
      ticketId: 'VIS-111',
      createdAt: iso(dec1),
      model: 'Acer Aspire 5 Chassis',
      category: 'Laptop',
      sizeTier: 'LARGE',
      isHazardous: false,
      photo: demoPhoto,
      status: 'AWAITING_BATCH',
      handoverId: 'HND-197',
      ownerTechId: 'T01',
      initialWeightKg: 2.1,
      actualWeightKg: 2.0,
      slaDueAt: null,
      dataWipeStatus: 'STORAGE_REMOVED',
      tracks: [],
      batchId: 'RB-005',
      activeRepairTrack: null,
      materials: mat(0.95, 0.55, 0.35, 0.15, 0, null),
      outcome: 'BER_RECYCLE',
    },
    {
      id: 'APC-000112',
      donorUserId: 'TP068421',
      collectorId: 'C02',
      ticketId: 'VIS-112',
      createdAt: iso(dec2),
      model: 'Cisco 2960 Switch (Faulty PSU)',
      category: 'E-Waste / Metal',
      sizeTier: 'LARGE',
      isHazardous: false,
      photo: demoPhoto,
      status: 'AWAITING_BATCH',
      handoverId: 'HND-198',
      ownerTechId: 'T01',
      initialWeightKg: 3.4,
      actualWeightKg: 3.4,
      slaDueAt: null,
      dataWipeStatus: 'NO_STORAGE',
      tracks: [],
      batchId: 'RB-005',
      activeRepairTrack: null,
      materials: mat(2.15, 0.4, 0.65, 0, 0.2, 'Rubber feet & insulating sheet'),
      outcome: 'DIRECT_RECYCLE',
    },
    // AWAITING_BATCH — 3 unlocked
    {
      id: 'APC-000113',
      donorUserId: 'TP068419',
      collectorId: 'C01',
      ticketId: 'VIS-113',
      createdAt: iso(visitAt(3, 9)),
      model: 'Lenovo 65W USB-C Chargers (x4)',
      category: 'Charger / Cable',
      sizeTier: 'SMALL',
      isHazardous: false,
      photo: demoPhoto,
      status: 'AWAITING_BATCH',
      handoverId: 'HND-188',
      ownerTechId: 'T01',
      initialWeightKg: 0.9,
      actualWeightKg: 0.9,
      slaDueAt: null,
      dataWipeStatus: 'NO_STORAGE',
      tracks: [],
      batchId: null,
      activeRepairTrack: null,
      materials: mat(0.35, 0.35, 0.2, 0, 0, null),
      outcome: 'DIRECT_RECYCLE',
    },
    {
      id: 'APC-000114',
      donorUserId: 'TP068420',
      collectorId: 'C01',
      ticketId: 'VIS-114',
      createdAt: iso(dec3),
      model: 'Sony WH-1000XM3 (Cracked Hinge)',
      category: 'Audio / Accessory',
      sizeTier: 'SMALL',
      isHazardous: false,
      photo: demoPhoto,
      status: 'AWAITING_BATCH',
      handoverId: 'HND-199',
      ownerTechId: 'T01',
      initialWeightKg: 0.26,
      actualWeightKg: 0.26,
      slaDueAt: null,
      dataWipeStatus: 'NO_STORAGE',
      tracks: [],
      batchId: null,
      activeRepairTrack: null,
      materials: mat(0.05, 0.11, 0.04, 0.06, 0, null),
      outcome: 'DIRECT_RECYCLE',
    },
    {
      id: 'APC-000115',
      donorUserId: 'TP068419',
      collectorId: 'C01',
      ticketId: 'VIS-115',
      createdAt: iso(dec3),
      model: 'Samsung Galaxy S10 (Cracked Board)',
      category: 'Phone / Tablet',
      sizeTier: 'SMALL',
      isHazardous: false,
      photo: demoPhoto,
      status: 'AWAITING_BATCH',
      handoverId: 'HND-199',
      ownerTechId: 'T01',
      initialWeightKg: 0.2,
      actualWeightKg: 0.2,
      slaDueAt: null,
      dataWipeStatus: 'DATA_WIPED',
      tracks: [],
      batchId: null,
      activeRepairTrack: null,
      materials: mat(0.06, 0.03, 0.05, 0.06, 0, null),
      outcome: 'BER_RECYCLE',
    },
    // UNDER_REPAIR
    {
      id: 'APC-000118',
      donorUserId: 'TP068420',
      collectorId: 'C01',
      ticketId: 'VIS-118',
      createdAt: iso(dec3),
      model: 'ASUS ZenBook 14 (No Display)',
      category: 'Laptop',
      sizeTier: 'LARGE',
      isHazardous: false,
      photo: demoPhoto,
      status: 'UNDER_REPAIR',
      handoverId: 'HND-199',
      ownerTechId: 'T01',
      initialWeightKg: 1.35,
      actualWeightKg: 1.35,
      slaDueAt: null,
      dataWipeStatus: 'PENDING',
      tracks: [],
      batchId: null,
      activeRepairTrack: 'HARDWARE',
      materials: null,
      outcome: null,
    },
    // INSPECTING — including overdue Hazardous APC-000119 Swollen Power Bank
    {
      id: 'APC-000119',
      donorUserId: 'TP068421',
      collectorId: 'C01',
      ticketId: 'VIS-119',
      createdAt: iso(dec3),
      model: 'Swollen Power Bank 20,000mAh',
      category: 'Battery / Powerbank',
      sizeTier: 'SMALL',
      isHazardous: true,
      photo: demoPhoto,
      status: 'INSPECTING',
      handoverId: 'HND-199',
      ownerTechId: 'T01',
      initialWeightKg: 0.42,
      actualWeightKg: null,
      slaDueAt: null,
      dataWipeStatus: 'EXEMPT',
      tracks: [],
      batchId: null,
      activeRepairTrack: null,
      materials: null,
      outcome: null,
    },
    {
      id: 'APC-000122',
      donorUserId: 'TP068419',
      collectorId: 'C01',
      ticketId: 'VIS-122',
      createdAt: iso(dec4),
      model: 'Dell Latitude 5400',
      category: 'Laptop',
      sizeTier: 'LARGE',
      isHazardous: false,
      photo: demoPhoto,
      status: 'INSPECTING',
      handoverId: 'HND-200',
      ownerTechId: 'T01',
      initialWeightKg: null,
      actualWeightKg: null,
      slaDueAt: null,
      dataWipeStatus: 'PENDING',
      tracks: [],
      batchId: null,
      activeRepairTrack: null,
      materials: null,
      outcome: null,
    },
    // HANDOVER_SUBMITTED — HND-201
    {
      id: 'APC-000126',
      donorUserId: 'TP068420',
      collectorId: 'C01',
      ticketId: 'VIS-126',
      createdAt: iso(lastVisit),
      model: 'Logitech MX Master 3S',
      category: 'Peripheral',
      sizeTier: 'SMALL',
      isHazardous: false,
      photo: demoPhoto,
      status: 'HANDOVER_SUBMITTED',
      handoverId: 'HND-201',
      ownerTechId: 'T01',
      initialWeightKg: null,
      actualWeightKg: null,
      slaDueAt: null,
      dataWipeStatus: 'PENDING',
      tracks: [],
      batchId: null,
      activeRepairTrack: null,
      materials: null,
      outcome: null,
    },
    // RECEIVED
    {
      id: 'APC-000128',
      donorUserId: 'TP068419',
      collectorId: 'C01',
      ticketId: 'VIS-128',
      createdAt: iso(lastVisit),
      model: 'Anker 737 USB-C Cable Set',
      category: 'Charger / Cable',
      sizeTier: 'SMALL',
      isHazardous: false,
      photo: demoPhoto,
      status: 'RECEIVED',
      handoverId: null,
      ownerTechId: null,
      initialWeightKg: null,
      actualWeightKg: null,
      slaDueAt: null,
      dataWipeStatus: 'PENDING',
      tracks: [],
      batchId: null,
      activeRepairTrack: null,
      materials: null,
      outcome: null,
    },
  ]

  const settings = defaultSettings()
  const items: Item[] = fixtures.map((i) => {
    if (i.ownerTechId && i.status !== 'HANDOVER_SUBMITTED')
      i.slaDueAt = iso(
        Date.parse(i.createdAt) +
          2 * hour +
          (i.isHazardous ? settings.hazardHours : settings.normalHours) * hour,
      )
    return { ...i, ...settlement(i, settings, iso(Date.parse(i.createdAt) + 3 * hour)) }
  })
  const db: Database = {
    registrations: {},
    emails: [],
    serial: 210,
    accounts,
    slots: [...history, ...thisWeekSlots, ...nextWeekSlots],
    items,
    bookings: [],
    tickets: items.map((i) => ({
      id: i.ticketId,
      ticketCode: 'Q' + i.ticketId.slice(-3),
      slotId: visitSlot(i.createdAt, i.collectorId!),
      visitor: i.donorUserId!,
      donorUserId: i.donorUserId,
      visitorType: 'WALK_IN',
      entrySource: 'QR_WALK_IN',
      number: 'Q' + i.ticketId.slice(-3),
      status: 'COMPLETED',
      skips: 0,
      deadline: null,
      remaining: 0,
      override: false,
    })),
    handovers: [
      {
        id: 'HND-199',
        slotId: visitSlot(iso(dec3), 'C01'),
        collectorId: 'C01',
        assignedTechId: 'T01',
        submittedAt: iso(dec3 + hour),
        confirmedAt: iso(dec3 + 2 * hour),
        status: 'CONFIRMED',
        items: ['APC-000114', 'APC-000115', 'APC-000118', 'APC-000119'],
      },
      {
        id: 'HND-200',
        slotId: visitSlot(iso(dec4), 'C01'),
        collectorId: 'C01',
        assignedTechId: 'T01',
        submittedAt: iso(dec4 + hour),
        confirmedAt: iso(dec4 + 2 * hour),
        status: 'CONFIRMED',
        items: ['APC-000122'],
      },
      {
        id: 'HND-201',
        slotId: visitSlot(iso(lastVisit), 'C01'),
        collectorId: 'C01',
        assignedTechId: 'T01',
        submittedAt: iso(lastVisit + hour),
        confirmedAt: null,
        status: 'AWAITING',
        items: ['APC-000126'],
      },
    ],
    batches: [
      {
        revision: '',
        id: 'RB-005',
        submittedAt: iso(now - 14 * hour),
        techId: 'T01',
        items: ['APC-000111', 'APC-000112'],
        recyclerId: 'REC-001',
        ...batchTotals(
          items,
          ['APC-000111', 'APC-000112'],
          settings.recyclers.find((r) => r.id === 'REC-001')!,
        ),
        handoverPhoto: demoPhoto,
        status: 'PENDING_ADMIN',
        receipt: {
          id: 'RCP-RB-005',
          stamp: 'PENDING_ADMIN',
          createdAt: iso(now - 14 * hour),
        },
      },
      {
        revision: '',
        id: 'RB-002',
        submittedAt: iso(nov2 + 4 * hour),
        techId: 'T01',
        items: ['APC-000106', 'APC-000107'],
        recyclerId: 'REC-002',
        ...batchTotals(
          items,
          ['APC-000106', 'APC-000107'],
          settings.recyclers.find((r) => r.id === 'REC-002')!,
        ),
        handoverPhoto: demoPhoto,
        status: 'CONFIRMED',
        receipt: {
          id: 'RCP-RB-002',
          stamp: 'CONFIRMED',
          createdAt: iso(nov2 + 4 * hour),
        },
      },
      {
        revision: '',
        id: 'RB-001',
        submittedAt: iso(oct2 + 5 * hour),
        techId: 'T01',
        items: ['APC-000102', 'APC-000104'],
        recyclerId: 'REC-001',
        ...batchTotals(
          items,
          ['APC-000102', 'APC-000104'],
          settings.recyclers.find((r) => r.id === 'REC-001')!,
        ),
        handoverPhoto: demoPhoto,
        status: 'CONFIRMED',
        receipt: {
          id: 'RCP-RB-001',
          stamp: 'CONFIRMED',
          createdAt: iso(oct2 + 5 * hour),
        },
      },
    ],
    rewards: [
      {
        version: 1,
        id: 'RWD-0001',
        name: 'Cafeteria Voucher',
        category: 'Cafeteria Voucher',
        cost: 20,
        stock: 12,
        isActive: true,
        validityDays: 30,
      },
      {
        version: 1,
        id: 'RWD-0002',
        name: 'Bookshop Voucher',
        category: 'Bookshop Voucher',
        cost: 80,
        stock: 8,
        isActive: true,
        validityDays: 30,
      },
      {
        version: 1,
        id: 'RWD-0003',
        name: 'Workshop Pass',
        category: 'Workshop Pass',
        cost: 40,
        stock: 3,
        isActive: true,
        validityDays: 30,
      },
      {
        version: 1,
        id: 'RWD-0004',
        name: 'Digital Voucher',
        category: 'Digital Voucher',
        cost: 15,
        stock: 26,
        isActive: true,
        validityDays: 30,
      },
    ],
    vouchers: [
      {
        id: 'VCH-00482',
        code: 'VCH-00482',
        rewardId: 'RWD-0002',
        userId: 'TP068419',
        name: 'Bookshop Voucher',
        category: 'Bookshop Voucher',
        cost: 80,
        status: 'ACTIVE',
        redeemedAt: iso(now - day),
        expiresAt: iso(now + 29 * day),
      },
      {
        id: 'VCH-00451',
        code: 'VCH-00451',
        rewardId: 'RWD-0001',
        userId: 'TP068420',
        name: 'Cafeteria Voucher',
        category: 'Cafeteria Voucher',
        cost: 20,
        status: 'EXPIRED',
        redeemedAt: iso(now - 31 * day),
        expiresAt: iso(now - day),
      },
    ],
    rejections: [
      {
        id: 'REJ-0104',
        ticketId: 'VIS-104',
        collectorId: 'C02',
        donorUserId: 'TP068420',
        visitorType: 'WALK_IN',
        entrySource: 'QR_WALK_IN',
        createdAt: iso(oct2),
        reason: 'Household plastic / packaging',
        notes: 'Plastic laptop carrying sleeve submitted without device.',
        photo: demoPhoto,
      },
      {
        id: 'REJ-0109',
        ticketId: 'VIS-109',
        collectorId: 'C01',
        donorUserId: null,
        visitorType: 'GUEST',
        entrySource: 'QR_WALK_IN',
        createdAt: iso(nov),
        reason: 'Other non-e-waste',
        notes: 'Box of 18 fluorescent tubes — redirected to campus facility.',
        photo: demoPhoto,
      },
    ],
    payouts: [
      {
        id: 'PAY-0001',
        userId: 'T03',
        amount: 45,
        status: 'PAID',
        at: iso(now - 30 * day),
      },
    ],
    auditLogs: [
      {
        actor: 'T01',
        id: 'LOG-1012',
        action: 'BATCH_SUBMITTED',
        ref: 'RB-005',
        detail: '2 items (5.40 kg) handed to GreenTech Certified Recycling · RCP-RB-005',
        at: iso(now - 14 * hour),
      },
      {
        actor: 'C01',
        id: 'LOG-1011',
        action: 'DROP_REQUESTED',
        ref: nextWeekSlots[1].id,
        detail: 'Ahmad Faiz requested drop for Mon 15:00–17:00 MYT slot',
        at: iso(now - 18 * hour),
      },
      {
        actor: 'T01',
        id: 'LOG-1010',
        action: 'WEIGHT_EDITED',
        ref: 'APC-000111',
        detail: 'Actual weight adjusted from 2.10 kg to 2.00 kg before batching',
        at: iso(dec1 + 2.5 * hour),
      },
      {
        actor: 'C01',
        id: 'LOG-1009',
        action: 'HANDOVER_SUBMITTED',
        ref: 'HND-201',
        detail: '1 item (APC-000126) submitted for technician intake confirmation',
        at: iso(lastVisit + hour),
      },
      {
        actor: 'SYSTEM',
        id: 'LOG-1008',
        action: 'NO_SHOW',
        ref: missed.id,
        beneficiary: 'C02',
        delta: -25,
        detail: 'Farah Nabila missed opening confirmation deadline · stake deducted',
        at: missedAt,
      },
      {
        actor: 'SYSTEM',
        id: 'LOG-1007',
        action: 'ACCOUNT_SUSPENDED',
        ref: 'TP068421',
        beneficiary: 'TP068421',
        detail: 'Daniel Wong reached 3/5 strikes (no-show escalation); Eco-Points frozen',
        at: iso(now - 5 * day),
      },
      {
        actor: 'SYSTEM',
        id: 'LOG-1006',
        action: 'NO_SHOW',
        ref: 'BKG-2026-042',
        beneficiary: 'TP068421',
        detail: 'Missed booked appointment at Atrium Booth A (strike 3 of 5)',
        at: iso(now - 5 * day - 10 * 60_000),
      },
      {
        actor: 'A01',
        id: 'LOG-1003',
        action: 'BATCH_CONFIRMED',
        ref: 'RB-002',
        detail: 'Confirmed 12.40 kg handover to Eco Recovery Sdn Bhd · RCP-RB-002',
        at: iso(nov2 + 6 * hour),
      },
      {
        actor: 'A01',
        id: 'LOG-1002',
        action: 'BATCH_CONFIRMED',
        ref: 'RB-001',
        detail: 'Confirmed 12.60 kg handover to GreenTech Certified Recycling · RCP-RB-001',
        at: iso(oct2 + 7 * hour),
      },
      {
        actor: 'A01',
        id: 'LOG-1001',
        action: 'ACCOUNT_DEACTIVATED',
        ref: 'T03',
        detail: 'Marcus Tan deactivated after clearing open items and pending batches',
        at: iso(now - 31 * day),
      },
    ],
    notifications: [
      {
        userId: 'A01',
        id: 'N-1',
        kind: 'BATCH_PENDING_ADMIN', category: 'OPERATIONS', refId: 'RB-005',
        targetUrl: '/admin/batches',
        title: 'Recycling batch pending review',
        message:
          'Recycling batch pending review · RB-005 (5.40 kg) · GreenTech Certified Recycling',
        read: false,
        at: iso(now - 14 * hour),
      },
      {
        userId: 'A01',
        id: 'N-2',
        kind: 'DROP_REQUESTED', category: 'SCHEDULE_COMPLIANCE', refId: nextWeekSlots[1].id,
        targetUrl: '/admin/schedule',
        title: 'Drop request submitted',
        message:
          'Drop request submitted · ' + nextWeekSlots[1].id + ' · Ahmad Faiz requested release',
        read: false,
        at: iso(now - 18 * hour),
      },
      {
        userId: 'A01',
        id: 'N-3',
        kind: 'SLA_RISK', category: 'OPERATIONS', refId: 'APC-000119',
        targetUrl: '/admin/items',
        title: 'Hazardous item SLA overdue',
        message: 'Hazardous item SLA overdue · APC-000119 · Swollen Power Bank 20,000mAh',
        read: false,
        at: iso(now - 24 * hour),
      },
      {
        userId: 'A01',
        id: 'N-4',
        kind: 'STAKE_LOCKED', category: 'ACCOUNTS_REWARDS', refId: 'C02',
        targetUrl: '/admin/accounts',
        title: 'Collector stake locked',
        message: 'Collector stake locked · Farah Nabila (0 pts) · Reset required before claiming',
        read: false,
        at: missedAt,
      },
      {
        userId: 'A01',
        id: 'N-5',
        kind: 'ACCOUNT_SUSPENDED', category: 'ACCOUNTS_REWARDS', refId: 'TP068421',
        targetUrl: '/admin/accounts',
        title: 'Account suspended at 3/5 strikes',
        message: 'Account suspended at 3/5 strikes · Daniel Wong (TP068421) · Eco-Points frozen',
        read: true,
        at: iso(now - 5 * day),
      },
      {
        userId: 'A01',
        id: 'N-6',
        kind: 'VOUCHER_ISSUED', category: 'ACCOUNTS_REWARDS', refId: 'VCH-00482',
        targetUrl: '/admin/rewards',
        title: 'Digital voucher issued',
        message: 'Digital voucher issued · VCH-00482 · Bookshop Voucher (Aisyah Rahman)',
        read: true,
        at: iso(now - 6 * day),
      },
      {
        userId: 'A01',
        id: 'N-7',
        kind: 'BATCH_CONFIRMED', category: 'OPERATIONS', refId: 'RB-002',
        targetUrl: '/admin/batches',
        title: 'Recycling batch confirmed',
        message: 'Recycling batch confirmed · RB-002 (12.40 kg) · RCP-RB-002',
        read: true,
        at: iso(nov2 + 6 * hour),
      },
      {
        userId: 'A01',
        id: 'N-8',
        kind: 'STAFF_INVITE_PENDING', category: 'ACCOUNTS_REWARDS', refId: 'T02',
        targetUrl: '/admin/accounts',
        title: 'Technician invitation pending',
        message: 'Technician invitation pending · Nurul Aina (T02) · Awaiting self-activation',
        read: true,
        at: iso(now - 2 * day),
      },
      {
        userId: 'TP068419',
        id: 'N-9',
        kind: 'POINTS_AWARDED', category: 'ACCOUNTS_REWARDS', refId: 'APC-000110',
        targetUrl: '/campus/items',
        title: 'MacBook Air M1',
        message:
          'MacBook Air M1 (2020) earned you 34 Eco-Points and Reward Points · Repaired to Reuse',
        read: false,
        at: iso(dec1 + 6 * hour),
      },
      {
        userId: 'T01',
        id: 'N-10',
        kind: 'HANDOVER_AWAITING', category: 'OPERATIONS', refId: 'HND-201',
        targetUrl: '/technician/handovers',
        title: 'Handover awaiting intake',
        message: 'Handover awaiting intake · HND-201 · 1 item from Ahmad Faiz',
        read: false,
        at: iso(lastVisit + hour),
      },
    ],
    settings,
    credentials: Object.fromEntries(accounts.map((a) => [a.id, 'password123'])),
    tokens: { T02: { token: 'invite-nurul-2026', expires: iso(now - day) } },
    pendingPhotos: {},
    passkeyAttempts: {},
    opsLedger: [
      {
        id: 'OPS-001',
        userId: 'T03',
        type: 'PAYOUT',
        dimension: 'STAFF_OPS_POINTS',
        debitAccount: 'STAFF_OPS_POINTS',
        creditAccount: 'PAYOUT_DISBURSED',
        amount: 45,
        ref: 'PAY-0001',
        note: 'Payout',
        at: iso(now - 30 * day),
      },
    ],
    resets: {},
    settled: [],
    operations: [],
    attendance: [],
    weeklyEvaluations: [],
  }

  db.tickets.push({
    id: 'VIS-109',
    number: 'Q109',
    ticketCode: 'Q109',
    slotId: visitSlot(iso(nov), 'C01'),
    visitor: 'G-109',
    visitorType: 'GUEST',
    entrySource: 'QR_WALK_IN',
    donorUserId: null,
    status: 'COMPLETED',
    skips: 0,
    remaining: 0,
    deadline: null,
    override: false,
  })
  for (const i of items) {
    if (!i.handoverId || db.handovers.some((h) => h.id === i.handoverId)) continue
    db.handovers.push({
      id: i.handoverId,
      slotId: visitSlot(i.createdAt, i.collectorId!),
      collectorId: i.collectorId!,
      assignedTechId: i.ownerTechId!,
      status: 'CONFIRMED',
      submittedAt: iso(Date.parse(i.createdAt) + hour),
      confirmedAt: iso(Date.parse(i.createdAt) + 2 * hour),
      items: items.filter((x) => x.handoverId === i.handoverId).map((x) => x.id),
    })
  }
  for (const b of db.batches) b.revision = batchRevision(b)
  reconcileSettlements(db)
  return db
}

export function reconcileSettlements(db: Database) {
  db.auditLogs = db.auditLogs.filter(
    (l) =>
      !['ECO_POINTS_AWARDED', 'OPS_POINTS_AWARDED', 'SLA_EVALUATED'].includes(l.action) ||
      !l.ref.startsWith('APC-'),
  )
  db.opsLedger = db.opsLedger.filter((l) => l.type !== 'TECH_DISPOSITION')
  for (const a of db.accounts) {
    if (a.role === 'CAMPUS_USER') a.ecoPoints = a.rewardPoints = 0
    if (a.id === 'T01') a.opsPointsBalance = 0
  }
  let serial = Math.max(0, ...db.auditLogs.map((l) => Number(l.id.slice(4))))
  for (const i of db.items) {
    if (!i.disposedAt) continue
    const tech = db.accounts.find((a) => a.id === i.ownerTechId)!
    const audit = (action: string, beneficiary: string, delta: number) =>
      db.auditLogs.push({
        id: 'LOG-' + ++serial,
        actor: tech.id,
        action,
        ref: i.id,
        detail: i.slaOutcome!,
        beneficiary,
        delta,
        at: i.disposedAt!,
      })
    const donor = db.accounts.find((a) => a.id === i.donorUserId)
    if (donor) {
      donor.ecoPoints += i.settledEcoPoints
      donor.rewardPoints += i.settledRewardPoints
      audit('ECO_POINTS_AWARDED', donor.id, i.settledEcoPoints)
    }
    tech.opsPointsBalance += i.settledOpsPoints
    audit(
      i.slaOutcome === 'OVERDUE' ? 'SLA_EVALUATED' : 'OPS_POINTS_AWARDED',
      tech.id,
      i.settledOpsPoints,
    )
    if (i.settledOpsPoints)
      db.opsLedger.push({
        id: 'OPS-' + i.id,
        userId: tech.id,
        type: 'TECH_DISPOSITION',
        dimension: 'STAFF_OPS_POINTS',
        debitAccount: 'SYSTEM_OPS_POOL',
        creditAccount: 'STAFF_OPS_POINTS',
        amount: i.settledOpsPoints,
        ref: i.id,
        note: i.outcome!,
        at: i.disposedAt,
      })
  }
  for (const v of db.vouchers) db.accounts.find((a) => a.id === v.userId)!.rewardPoints -= v.cost
  db.auditLogs.sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
  db.opsLedger.sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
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

export function ledgerDimension(type: StaffDashboard['opsLedger'][number]['type']) {
  return ['STAKE_TOP_UP', 'STAKE_RESET', 'NO_SHOW_PENALTY'].includes(type)
    ? ('DEPOSIT_STAKE_PTS' as const)
    : ('STAFF_OPS_POINTS' as const)
}

export function loadDb(now: number): Database {
  const key = activeDbKey()
  const raw = localStorage.getItem(key)
  if (raw) {
    const db: Database = JSON.parse(raw)
    if (db.settings.version === undefined) {
      db.settings.version = 1
      for (const recycler of db.settings.recyclers)
        if (!recycler.contact?.trim()) recycler.contact = recycler.id.toLowerCase() + '@example.org'
      for (const ticket of db.tickets)
        ticket.entrySource ??= ticket.bookingId ? 'PRE_BOOKED' : ticket.override ? 'DIRECT_WALK_IN' : 'UNKNOWN'
      for (const row of db.rejections)
        row.entrySource ??= db.tickets.find(t => t.id === row.ticketId)?.entrySource ?? 'UNKNOWN'
      for (const n of db.notifications) {
        n.kind ??= 'LEGACY'
        n.category ??= 'OPERATIONS'
      }
    }
    // Upgrade pre-revision browser databases once. Never regenerate a missing lock on review.
    if (!db.operations) {
      db.operations = []
      db.attendance = []
      db.weeklyEvaluations = []
      for (const r of db.rewards) r.version = 1
      for (const slot of db.slots) slot.handoverRevision = 0
      for (const h of db.handovers) {
        const item = db.items.find((i) => i.id === h.items[0])
        h.slotId = db.tickets.find((t) => t.id === item?.ticketId)?.slotId ?? ''
      }
      for (const b of db.batches) b.revision = batchRevision(b)
      for (const l of db.opsLedger) {
        l.dimension = ledgerDimension(l.type)
        if (l.type === 'NO_SHOW_PENALTY') l.debitAccount = l.dimension
        if (l.type === 'STAKE_RESET' || l.type === 'STAKE_TOP_UP') l.creditAccount = l.dimension
      }
    }
    return db
  }
  return isDemoMode() ? seed(now) : emptySeed(now)
}
