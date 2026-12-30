import { hybridDemo } from '@/lib/dataMode'
import { ledgerDimension, reconcileSeedRoster, replaySeedHistory } from './seedHistory'
export { expiry, ledgerDimension } from './seedHistory'
import { CATEGORY_LABELS, REJECTION_LABELS, REWARD_LABELS, REPORT_PERIODS } from '@/shared/components/formatLabels'
import { keys } from '@/types'
import type { Account, StaffDashboard, UserRole, Slot, Item, Materials } from '@/types'
import { settlement, units, day, hour, iso, monday } from '@/lib/format'

export type Database = Omit<StaffDashboard, 'me' | 'code' | 'leaderboard'> & {
  batchChecks: Record<string, string>
  reportExports: import('@/types').ReportExportRecord[]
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
  if (import.meta.env.VITE_DATA_MODE === 'hybrid') return hybridDemo
  try {
    return localStorage.getItem(DEMO_MODE_KEY) === 'true'
  } catch {
    return false
  }
}

export function activeDbKey(): string {
  return isDemoMode() ? DEMO_DB_KEY : REAL_DB_KEY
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
// Mock-only tamper check, independent of the public optimistic version.
export function batchChecksum(batch: StaffDashboard['batches'][number]) {
  const content = JSON.stringify(batch)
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
  const current = roster(week)
  const next = roster(week + 7 * day)
  reconcileSeedRoster(current, now)
  reconcileSeedRoster(next, now)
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
    ...account(id, name, role, `${name.toLowerCase().replaceAll(' ', '.')}@${role === 'CAMPUS_USER' ? 'mail.' : ''}apu.edu.my`, now, index + 1),
    status: 'ACTIVE' as const,
    verified: true,
    depositStakePts: role === 'COLLECTOR' ? 75 : null,
  }))
  const db: Database = {
    registrations: {},
    emails: [],
    serial: 1,
    accounts,
    slots: [...current, ...next],
    items: [],
    bookings: [],
    tickets: [],
    handovers: [],
    batchChecks: {},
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
    reportExports: [],
  }
  addOpeningEntries(db)
  return db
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
    opsPointsBalance: role === 'ADMIN' ? null : 0,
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

export type SeedVariant =
  | 'full'
  | 'col-pre-lock'
  | 'col-stake-lock'
  | 'tech-overdue'
  | 'tech-handover'
  | 'admin-confirmed'
  | 'user-suspended'
  | 'user-banned'

export function seed(now: number, variant: SeedVariant = 'full'): Database {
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
    },
    {
      ...account('C02', 'Farah Nabila', 'COLLECTOR', 'farah.nabila@apu.edu.my', now - 110 * day, 3),
      status: 'ACTIVE',
      verified: true,
    },
    {
      ...account('T01', 'Lim Wei Jie', 'TECHNICIAN', 'lim.weijie@apu.edu.my', now - 140 * day, 4),
      status: 'ACTIVE',
      verified: true,
    },
    {
      ...account('T02', 'Nurul Aina', 'TECHNICIAN', 'nurul.aina@apu.edu.my', now - 2 * day, 5),
      status: 'INVITED',
      verified: false,
    },
    {
      ...account('T03', 'Marcus Tan', 'TECHNICIAN', 'marcus.tan@apu.edu.my', now - 135 * day, 6),
      status: 'DEACTIVATED',
      verified: true,
    },
    {
      ...account(
        'TP068419',
        'Aisyah Rahman',
        'CAMPUS_USER',
        'aisyah.rahman@mail.apu.edu.my',
        now - 95 * day,
        7,
      ),
      status: 'ACTIVE',
      verified: true,
    },
    {
      ...account(
        'TP068420',
        'Kevin Nair',
        'CAMPUS_USER',
        'kevin.nair@mail.apu.edu.my',
        now - 82 * day,
        8,
      ),
      status: 'ACTIVE',
      verified: true,
    },
    {
      ...account(
        'TP068421',
        'Daniel Wong',
        'CAMPUS_USER',
        'daniel.wong@mail.apu.edu.my',
        now - 105 * day,
        9,
      ),
      status: 'ACTIVE',
      verified: true,
    },
    {
      ...account(
        'TP068422',
        'Jason Lim',
        'CAMPUS_USER',
        'jason.lim@mail.apu.edu.my',
        now - 150 * day,
        10,
      ),
      status: 'ACTIVE',
      verified: true,
    },
  ]

  const history = Array.from({ length: 9 }, (_, index) =>
    roster(prevWeek - index * 7 * day, true),
  ).flat()
  for (const s of history) {
    s.status = 'COMPLETED'
    s.emptySlotsAtLock = 0
  }
  // Two earlier partial rosters fund a partial payout and the following idle week's
  // weekly miss. Both collectors are past grace with one recent completion each.
  const opening = roster(week - 77 * day)
  const idle = roster(week - 70 * day)
  for (const slot of [...opening, ...idle]) {
    slot.status = 'TEMPORARILY_CLOSED'
    slot.emptySlotsAtLock = slot.week === opening[0].week ? 4 : 6
  }
  for (const [index, collector] of ['C01', 'C02'].entries()) {
    opening[index].collectorId = collector
    opening[index].status = 'COMPLETED'
  }
  function miss(slot: Slot) {
    slot.status = 'TEMPORARILY_CLOSED'
    slot.missed = true
  }
  // C01 replenishes 25 from the next Monday's 30. C02 misses all three
  // already-claimed shifts last week, so has no new assignments this week.
  miss(history[8 * 6 + 4])
  for (const index of [1, 3, 5]) miss(history[index])

  const thisWeekSlots = roster(week, true)
  thisWeekSlots.forEach((s, idx) => {
    const startMs = Date.parse(s.start)
    s.emptySlotsAtLock = 3
    if (idx % 2) {
      s.collectorId = null
      s.status = 'TEMPORARILY_CLOSED'
      return
    }
    if (variant === 'col-stake-lock') {
      miss(s)
      return
    }
    if (startMs + 2 * hour <= now) s.status = 'COMPLETED'
    else if (startMs <= now) s.status = 'OPEN'
    else if (startMs - now <= 0.5 * hour) s.status = 'CONFIRMED'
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
    } else if (idx === 2 && variant !== 'col-pre-lock') {
      s.collectorId = 'C01'
      s.status = 'CLAIMED'
    }
  })

  // The request belongs to this MYT claim week, even just after Monday midnight.
  const dropAt = iso(Math.max(week, Math.min(now - 18 * hour, nextWeek - day - 1)))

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
  const finalized = variant === 'admin-confirmed'
  const pairedIntake = variant === 'tech-handover' || finalized
  function visitSlot(createdAt: string, collectorId: string) {
    const slot = history.find(
      (s) => s.collectorId === collectorId && Date.parse(s.start) + hour === Date.parse(createdAt),
    )
    if (!slot) throw Error('Missing historical collection shift')
    return slot
  }

  const fixtures: Omit<Item, keyof import('@/types').Settlement>[] = [
    // RECYCLED — Batch RB-001 (CONFIRMED, 12.60 kg total)
    {
      id: 'APC-000102',
      donorUserId: 'TP068419',
      collectorId: 'C01',
      ticketId: 'VIS-102',
      createdAt: iso(visitAt(9, 57)),
      model: 'Dell OptiPlex 7070 Tower',
      category: 'DESKTOP',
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
      category: 'MONITOR',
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
      category: 'DESKTOP',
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
      category: 'BATTERY_POWERBANK',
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
      category: 'LAPTOP',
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
      category: 'PHONE_TABLET',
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
      category: 'LAPTOP',
      sizeTier: 'LARGE',
      isHazardous: false,
      photo: demoPhoto,
      status: 'REUSED',
      handoverId: 'HND-189',
      ownerTechId: 'T03',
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
      category: 'PERIPHERAL',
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
      category: 'LAPTOP',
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
      category: 'LAPTOP',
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
      tracks: ['HARDWARE'],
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
      category: 'EWASTE_METAL',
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
      category: 'CHARGER_CABLE',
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
      category: 'AUDIO_ACCESSORY',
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
      category: 'PHONE_TABLET',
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
      tracks: ['HARDWARE'],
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
      category: 'LAPTOP',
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
      category: 'BATTERY_POWERBANK',
      sizeTier: 'SMALL',
      isHazardous: true,
      photo: demoPhoto,
      status: 'INSPECTING',
      handoverId: 'HND-199',
      ownerTechId: 'T01',
      initialWeightKg: null,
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
      category: 'LAPTOP',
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
      createdAt: iso(pairedIntake ? lastVisit : visitAt(1, 57)),
      model: 'Logitech MX Master 3S',
      category: 'PERIPHERAL',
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
      category: 'CHARGER_CABLE',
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
  const handovers: Database['handovers'] = []
  for (const i of fixtures) {
    if (pairedIntake && i.id === 'APC-000128') {
      i.handoverId = 'HND-201'
      i.ownerTechId = 'T01'
      i.status = 'HANDOVER_SUBMITTED'
    }
    // Independent delayed receipts keep the two overdue clocks distinct without
    // moving the already settled devices on HND-199.
    if (variant === 'tech-overdue') {
      if (i.id === 'APC-000118') {
        i.createdAt = iso(visitAt(2, 105))
        i.handoverId = 'HND-202'
      }
      if (i.id === 'APC-000119') {
        i.createdAt = iso(visitAt(2, 9))
        i.handoverId = 'HND-203'
      }
    }
    const slot = visitSlot(i.createdAt, i.collectorId!)
    slot.handoverRevision++
    if (!i.handoverId) continue
    let h = handovers.find((h) => h.id === i.handoverId)
    if (!h) {
      const submitted = Date.parse(i.createdAt) + hour
      let confirmed: number | null = submitted + hour
      if (i.handoverId === 'HND-201') confirmed = finalized ? now - hour : null
      if (i.handoverId === 'HND-202') confirmed = now - (settings.normalHours + 4) * hour
      if (i.handoverId === 'HND-203') confirmed = now - (settings.hazardHours + 36) * hour
      h = {
        id: i.handoverId,
        slotId: slot.id,
        collectorId: i.collectorId!,
        assignedTechId: i.ownerTechId!,
        status: confirmed === null ? 'AWAITING' : 'CONFIRMED',
        submittedAt: iso(submitted),
        confirmedAt: confirmed === null ? null : iso(confirmed),
        items: [],
      }
      handovers.push(h)
      slot.handoverRevision++
    }
    h.items.push(i.id)
    if (h.confirmedAt)
      i.slaDueAt = iso(
        Date.parse(h.confirmedAt) +
          (i.isHazardous ? settings.hazardHours : settings.normalHours) * hour,
      )
  }
  const items: Item[] = fixtures.map((i) => {
    let closed = Date.parse(i.createdAt) + 3 * hour
    if (finalized && !i.outcome) {
      closed = now - hour / 2
      i.actualWeightKg ??= i.isHazardous ? 0.35 : 1.25
      i.initialWeightKg ??= i.actualWeightKg
      if (i.dataWipeStatus === 'PENDING') i.dataWipeStatus = 'NO_STORAGE'
      if (i.activeRepairTrack) i.tracks.push(i.activeRepairTrack)
      i.activeRepairTrack = null
      i.outcome = i.tracks.length ? 'BER_RECYCLE' : 'DIRECT_RECYCLE'
      const batteries = i.isHazardous ? 25 : 0
      i.materials = mat((units(i.actualWeightKg) - batteries) / 100, 0, 0, batteries / 100, 0)
      i.status = 'AWAITING_BATCH'
    }
    if (finalized && i.status === 'AWAITING_BATCH') i.batchId ??= 'RB-006'
    return { ...i, ...settlement(i, settings, iso(closed)) }
  })
  const db: Database = {
    registrations: {},
    emails: [],
    serial: 210,
    accounts,
    slots: [...opening, ...idle, ...history, ...thisWeekSlots, ...nextWeekSlots],
    items,
    bookings: [],
    tickets: items.map((i) => ({
      id: i.ticketId,
      ticketCode: 'Q' + i.ticketId.slice(-3),
      slotId: visitSlot(i.createdAt, i.collectorId!).id,
      visitor: i.donorUserId!,
      donorUserId: i.donorUserId,
      visitorType: 'NORMAL_REGISTERED',
      entrySource: 'QR_WALK_IN',
      number: 'Q' + i.ticketId.slice(-3),
      status: 'COMPLETED',
      skips: 0,
      deadline: null,
      remaining: 0,
      override: false,
    })),
    handovers,
    batchChecks: {},
    batches: [
      {
        version: 1,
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
        version: 1,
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
        version: 1,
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
        category: 'CAFETERIA_VOUCHER',
        cost: 20,
        stock: 12,
        isActive: true,
        validityDays: 30,
      },
      {
        version: 1,
        id: 'RWD-0002',
        name: 'Bookshop Voucher',
        category: 'BOOKSHOP_VOUCHER',
        cost: 80,
        stock: 8,
        isActive: true,
        validityDays: 30,
      },
      {
        version: 1,
        id: 'RWD-0003',
        name: 'Workshop Pass',
        category: 'WORKSHOP_PASS',
        cost: 40,
        stock: 3,
        isActive: true,
        validityDays: 30,
      },
      {
        version: 1,
        id: 'RWD-0004',
        name: 'Digital Voucher',
        category: 'DIGITAL_VOUCHER',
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
        category: 'BOOKSHOP_VOUCHER',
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
        category: 'CAFETERIA_VOUCHER',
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
        visitorType: 'NORMAL_REGISTERED',
        entrySource: 'QR_WALK_IN',
        createdAt: iso(oct2),
        reason: 'HOUSEHOLD_PLASTIC_PACKAGING',
        notes: 'Plastic laptop carrying sleeve submitted without device.',
        photo: demoPhoto,
      },
      {
        id: 'REJ-0109',
        ticketId: 'VIS-109',
        collectorId: 'C01',
        donorUserId: null,
        visitorType: 'NORMAL_GUEST',
        entrySource: 'QR_WALK_IN',
        createdAt: iso(nov),
        reason: 'OTHER_NON_EWASTE',
        notes: 'Box of 18 fluorescent tubes — redirected to campus facility.',
        photo: demoPhoto,
      },
    ],
    payouts: [
      {
        id: 'PAY-0001',
        userId: 'T03',
        amount: 5,
        status: 'PAID',
        at: iso(now - 30 * day),
      },
      { id: 'PAY-0002', userId: 'C01', amount: 15, status: 'PAID', at: iso(week - 76 * day) },
      { id: 'PAY-0003', userId: 'C02', amount: 24, status: 'PAID', at: iso(week - 76 * day) },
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
        at: dropAt,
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
        kind: 'BATCH_PENDING_ADMIN',
        category: 'OPERATIONS',
        refId: 'RB-005',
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
        kind: 'DROP_REQUESTED',
        category: 'SCHEDULE_COMPLIANCE',
        refId: nextWeekSlots[1].id,
        targetUrl: '/admin/schedule',
        title: 'Drop request submitted',
        message:
          'Drop request submitted · ' + nextWeekSlots[1].id + ' · Ahmad Faiz requested release',
        read: false,
        at: dropAt,
      },
      {
        userId: 'A01',
        id: 'N-3',
        kind: 'SLA_RISK',
        category: 'OPERATIONS',
        refId: 'APC-000119',
        targetUrl: '/admin/items',
        title: 'Hazardous item SLA overdue',
        message: 'Hazardous item SLA overdue · APC-000119 · Swollen Power Bank 20,000mAh',
        read: false,
        at: items.find((i) => i.id === 'APC-000119')!.slaDueAt!,
      },
      {
        userId: 'A01',
        id: 'N-7',
        kind: 'BATCH_CONFIRMED',
        category: 'OPERATIONS',
        refId: 'RB-002',
        targetUrl: '/admin/batches',
        title: 'Recycling batch confirmed',
        message: 'Recycling batch confirmed · RB-002 (12.40 kg) · RCP-RB-002',
        read: true,
        at: iso(nov2 + 6 * hour),
      },
      {
        userId: 'A01',
        id: 'N-8',
        kind: 'STAFF_INVITE_PENDING',
        category: 'ACCOUNTS_REWARDS',
        refId: 'T02',
        targetUrl: '/admin/accounts',
        title: 'Technician invitation pending',
        message: 'Technician invitation pending · Nurul Aina (T02) · Awaiting self-activation',
        read: true,
        at: iso(now - 2 * day),
      },
      {
        userId: 'TP068419',
        id: 'N-9',
        kind: 'POINTS_AWARDED',
        category: 'ACCOUNTS_REWARDS',
        refId: 'APC-000110',
        targetUrl: '/campus/items',
        title: 'MacBook Air M1',
        message:
          'MacBook Air M1 (2020) earned you 34 Eco-Points and Reward Points · Repaired to Reuse',
        read: false,
        at: iso(dec1 + 3 * hour),
      },
    ],
    settings,
    credentials: Object.fromEntries(accounts.map((a) => [a.id, 'password123'])),
    tokens: { T02: { token: 'invite-nurul-2026', expires: iso(now - day) } },
    pendingPhotos: {},
    passkeyAttempts: {},
    opsLedger: [],
    resets: {},
    settled: [],
    operations: [],
    attendance: [],
    weeklyEvaluations: [],
    reportExports: [],
  }

  db.tickets.push({
    id: 'VIS-109',
    number: 'Q109',
    ticketCode: 'Q109',
    slotId: visitSlot(iso(nov), 'C01').id,
    visitor: 'G-109',
    visitorType: 'NORMAL_GUEST',
    entrySource: 'QR_WALK_IN',
    donorUserId: null,
    status: 'COMPLETED',
    skips: 0,
    remaining: 0,
    deadline: null,
    override: false,
  })
  if (finalized) {
    const ids = items.filter((i) => i.batchId === 'RB-006').map((i) => i.id)
    const recycler = settings.recyclers[0]
    const submittedAt = iso(now - hour / 4)
    db.batches.push({
      version: 1,
      id: 'RB-006',
      submittedAt,
      techId: 'T01',
      items: ids,
      recyclerId: recycler.id,
      ...batchTotals(items, ids, recycler),
      handoverPhoto: demoPhoto,
      status: 'PENDING_ADMIN',
      receipt: { id: 'RCP-RB-006', stamp: 'PENDING_ADMIN', createdAt: submittedAt },
    })
    for (const b of db.batches) b.status = b.receipt.stamp = 'CONFIRMED'
    for (const i of items) if (i.status === 'AWAITING_BATCH') i.status = 'RECYCLED'
    nextWeekSlots[1].status = 'CLAIMED'
    delete nextWeekSlots[1].dropReason
  }
  replaySeedHistory(db, now, variant)
  for (const b of db.batches) {
    if (b.status === 'CONFIRMED') b.version++
    db.batchChecks[b.id] = batchChecksum(b)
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

export function saveDemoDb(db: Database, beforeNotify?: () => void) {
  if (import.meta.env.VITE_DATA_MODE !== 'hybrid') localStorage.setItem(DEMO_MODE_KEY, 'true')
  localStorage.setItem(DEMO_DB_KEY, JSON.stringify(db))
  beforeNotify?.()
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('apcycle-demo'))
}

export function resetDemoDb() {
  if (import.meta.env.VITE_DATA_MODE !== 'hybrid') localStorage.setItem(DEMO_MODE_KEY, 'true')
  localStorage.setItem(DEMO_DB_KEY, JSON.stringify(seed(Date.now())))
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('apcycle-demo'))
}

function addOpeningEntries(db: Database) {
  let seq = db.opsLedger.reduce((n, l) => Math.max(n, Number(l.id.match(/^OPS-(\d+)$/)?.[1] ?? 0)), db.sequences?.OPS ?? 0)
  let logSeq = db.auditLogs.reduce((n, l) => Math.max(n, Number(l.id.match(/^LOG-(\d+)$/)?.[1] ?? 0)), db.sequences?.LOG ?? 0)
  for (const a of db.accounts) {
    if (a.role !== 'COLLECTOR' || db.opsLedger.some(l => l.userId === a.id && l.type === 'INITIAL_STAKE')) continue
    db.auditLogs.push({
      id: 'LOG-' + String(++logSeq).padStart(4, '0'), actor: 'SYSTEM', action: 'INITIAL_STAKE',
      ref: a.id, beneficiary: a.id, at: a.createdAt, delta: 75, detail: 'INITIAL_STAKE',
    })
    // These accounts already have the opening credit in their stored balance.
    db.opsLedger.push({
      id: 'OPS-' + ++seq, type: 'INITIAL_STAKE', ref: a.id, userId: a.id, amount: 75,
      at: a.createdAt, note: 'INITIAL_STAKE', dimension: 'COLLECTOR_DEPOSIT_STAKE',
      debitAccount: 'SYSTEM_OPS_POOL', creditAccount: 'COLLECTOR_DEPOSIT_STAKE',
    })
  }
}

function canonical<K extends string>(labels: Record<K, string>, value: K): K {
  return (Object.keys(labels) as K[]).find(key => labels[key] === value) ?? value
}

function migrateWireValues(db: Database, preRevision: boolean) {
  db.batchChecks = {}
  for (const a of db.accounts) if (a.role === 'ADMIN') a.opsPointsBalance = null
  for (const b of db.batches) {
    const legacy = b as typeof b & { revision?: string }
    const checksum = legacy.revision
    delete legacy.revision
    const intact = preRevision || checksum === batchChecksum(b)
    b.version = b.status === 'CONFIRMED' ? 2 : 1
    b.itemSnapshots = b.itemSnapshots.map(i => ({ ...i, category: canonical(CATEGORY_LABELS, i.category) }))
    if (intact) db.batchChecks[b.id] = batchChecksum(b)
  }
  for (const i of [...db.items, ...db.bookings.flatMap(b => b.items)])
    i.category = canonical(CATEGORY_LABELS, i.category)
  for (const r of [...db.rewards, ...db.vouchers]) r.category = canonical(REWARD_LABELS, r.category)
  for (const r of db.rejections) r.reason = canonical(REJECTION_LABELS, r.reason)
  for (const t of [...db.tickets, ...db.rejections]) {
    if (String(t.visitorType) === 'GUEST') t.visitorType = 'NORMAL_GUEST'
    if (String(t.visitorType) === 'WALK_IN') t.visitorType = 'NORMAL_REGISTERED'
  }
  for (const h of db.handovers)
    if (h.origin === 'ADMIN_REASSIGN') h.slotId = h.collectorId = null
  const legacyTypes: Record<string, StaffDashboard['opsLedger'][number]['type']> = {
    STAKE_RESET: 'STAKE_ADMIN_RESET', WEEKLY_MISS: 'WEEKLY_MISS_PENALTY',
    PAYOUT: 'CASH_PAYOUT', TECH_DISPOSITION: 'TECH_DISPOSITION_REWARD',
  }
  for (const l of db.opsLedger) {
    l.type = legacyTypes[l.type] ?? l.type
    l.note = legacyTypes[l.note] ?? l.note
    l.dimension = ledgerDimension(l.type)
    if (String(l.creditAccount) === 'DEPOSIT_STAKE_PTS') l.creditAccount = l.dimension
    if (String(l.debitAccount) === 'DEPOSIT_STAKE_PTS') l.debitAccount = l.dimension
  }
  addOpeningEntries(db)
  let seq = db.reportExports.reduce((n, r) => Math.max(n, Number(r.id.match(/^RPT-(\d+)$/)?.[1] ?? 0)), db.sequences?.RPT ?? 0)
  for (const r of [...db.reportExports].reverse()) {
    if (r.id.startsWith('EXP-')) r.id = 'RPT-' + String(++seq).padStart(4, '0')
    r.period = canonical(REPORT_PERIODS, r.period)
    if (r.period === 'ALL_TIME') r.dateStart = r.dateEnd = null
    r.status = 'COMPLETED'
    const rows = r.snapshot.report.categories
    for (const key of Object.keys(rows) as (keyof typeof rows)[]) {
      const code = canonical(CATEGORY_LABELS, key)
      if (code === key) continue
      rows[code] = rows[key]
      delete rows[key]
    }
  }
}

export function loadDb(now: number): Database {
  const key = activeDbKey()
  const raw = localStorage.getItem(key)
  if (raw) {
    const db: Database = JSON.parse(raw)
    // Discard retired guidance from existing browser databases without resetting settings.
    if ('guideSop' in db.settings) delete db.settings.guideSop
    db.reportExports ??= []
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
    if (!db.batchChecks || !db.operations) migrateWireValues(db, !db.operations)
    if (!db.operations) {
      db.operations = []
      db.attendance = []
      db.weeklyEvaluations = []
      for (const r of db.rewards) r.version = 1
      for (const slot of db.slots) slot.handoverRevision = 0
      for (const h of db.handovers) {
        const item = db.items.find((i) => i.id === h.items[0])
        h.slotId = h.origin === 'ADMIN_REASSIGN' ? null : db.tickets.find(t => t.id === item?.ticketId)?.slotId ?? null
      }
      for (const l of db.opsLedger) {
        l.dimension = ledgerDimension(l.type)
        if (l.type === 'NO_SHOW_PENALTY') l.debitAccount = l.dimension
        if (l.type === 'STAKE_ADMIN_RESET' || l.type === 'STAKE_TOP_UP') l.creditAccount = l.dimension
      }
    }
    return db
  }
  return isDemoMode() ? seed(now) : emptySeed(now)
}
