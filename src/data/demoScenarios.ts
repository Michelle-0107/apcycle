import type { UserRole } from '@/types'
import { day, hour, iso, monday } from '@/lib/format'
import { getRealNow, setDemoEnabled, setDemoTime } from '@/lib/demoClock'
import { strikeHistory, expiry, emptySeed, saveDemoDb, seed } from './mockDb'

export interface DemoScenario {
  id: string
  label: string
  desc: string
  apply: () => void
}

function makeOpenSlotNow() {
  const now = getRealNow()
  const week = monday(now)
  const slotStart = week + 9 * hour // Mon 09:00 MYT
  // Place virtual clock 15 minutes into an OPEN slot so live queue works immediately!
  const openNow = slotStart + 15 * 60_000
  return { now: openNow, week, slotStart }
}

export function getRoleScenarios(role: UserRole): DemoScenario[] {
  if (role === 'ADMIN') {
    return [
      {
        id: 'admin-full',
        label: 'Full Operational',
        desc: '10 accounts, 19 items, 3 batches, 5 live alerts, 12 audit logs',
        apply: () => {
          setDemoEnabled(false)
          saveDemoDb(seed(getRealNow()))
        },
      },
      {
        id: 'admin-empty',
        label: 'Empty / All Clear',
        desc: '0 items, 0 batches, 0 alerts, 0 logs (clean empty console)',
        apply: () => {
          setDemoEnabled(false)
          saveDemoDb(emptySeed(getRealNow()))
        },
      },
      {
        id: 'admin-confirmed',
        label: 'All Finalized (0 Alerts)',
        desc: 'All items finalized, all batches confirmed, zero escalations',
        apply: () => {
          setDemoEnabled(false)
          const db = seed(getRealNow())
          db.items = db.items.map((i) => ({
            ...i,
            activeRepairTrack: null,
            status: i.outcome?.includes('REUSE') ? 'REUSED' : 'RECYCLED',
            slaDueAt: null,
          }))
          db.batches = db.batches.map((b) => ({
            ...b,
            status: 'CONFIRMED',
            receipt: { ...b.receipt, stamp: 'CONFIRMED' },
          }))
          db.slots = db.slots.map((s) =>
            s.status === 'PENDING_DROP' ? { ...s, status: 'CLAIMED' } : s,
          )
          db.accounts = db.accounts.map((a) => ({
            ...a,
            depositStakePts: a.role === 'COLLECTOR' ? 75 : a.depositStakePts,
            strikesPaused: false,
            strikesExpireAt: a.strikesPaused ? iso(expiry(iso(getRealNow()))) : a.strikesExpireAt,
            status: a.status === 'SUSPENDED' ? 'ACTIVE' : a.status,
          }))
          saveDemoDb(db)
        },
      },
    ]
  }

  if (role === 'COLLECTOR') {
    return [
      {
        id: 'col-full',
        label: 'Full Shift Demo',
        desc: 'Rich roster, collected items, awaiting handover HND-201',
        apply: () => {
          setDemoEnabled(false)
          saveDemoDb(seed(getRealNow()))
        },
      },
      {
        id: 'col-empty',
        label: 'Empty / No Shifts',
        desc: '0 items, 0 handovers, unclaimed booth roster',
        apply: () => {
          setDemoEnabled(false)
          saveDemoDb(emptySeed(getRealNow()))
        },
      },
      {
        id: 'col-live-queue',
        label: 'Live Booth + Queue',
        desc: 'Booth OPEN now with 3 users & 1 guest (Call/Skip/Collect/Reject)',
        apply: () => {
          const { now, week, slotStart } = makeOpenSlotNow()
          setDemoTime(now)
          const db = seed(now)
          const openSlot = db.slots.find((s) => s.week === iso(week)) ?? db.slots[0]
          openSlot.collectorId = 'C01'
          openSlot.status = 'OPEN'
          openSlot.start = iso(slotStart)
          db.bookings = [
            {
              id: 'BKG-' + iso(now + 8 * hour).slice(0, 4) + '-001',
              slotId: openSlot.id,
              visitor: 'TP068419',
              number: 'B001',
              status: 'CONFIRMED',
              items: [
                {
                  status: 'PENDING',
                  id: 'DEC-001',
                  model: 'Dell Latitude 5420',
                  category: 'Laptop',
                  sizeTier: 'LARGE',
                },
                {
                  status: 'PENDING',
                  id: 'DEC-002',
                  model: 'Anker PowerCore 10K',
                  category: 'Battery / Powerbank',
                  sizeTier: 'SMALL',
                },
              ],
            },
          ]
          db.tickets = [
            {
              id: 'B001',
              visitorType: 'PRIORITY',
              donorUserId: 'TP068419',
              slotId: openSlot.id,
              visitor: 'TP068419',
              number: 'B001',
              bookingId: 'BKG-' + iso(now + 8 * hour).slice(0, 4) + '-001',
              status: 'CALLED',
              skips: 0,
              deadline: now + 60_000,
              remaining: 60_000,
              override: false,
            },
            {
              id: 'Q001',
              visitorType: 'WALK_IN',
              donorUserId: 'TP068420',
              slotId: openSlot.id,
              visitor: 'TP068420',
              number: 'Q001',
              status: 'WAITING',
              skips: 0,
              deadline: null,
              remaining: 0,
              override: false,
            },
            {
              id: 'Q002',
              visitorType: 'GUEST',
              donorUserId: null,
              slotId: openSlot.id,
              visitor: 'G-1',
              number: 'Q002',
              status: 'WAITING',
              skips: 0,
              deadline: null,
              remaining: 0,
              override: false,
            },
          ]
          saveDemoDb(db)
        },
      },
      {
        id: 'col-stake-lock',
        label: 'Stake Locked (< 25 pts)',
        desc: 'Sets Ahmad Faiz stake to 0 pts to preview locked claiming state',
        apply: () => {
          setDemoEnabled(false)
          const db = seed(getRealNow())
          db.accounts = db.accounts.map((a) => (a.id === 'C01' ? { ...a, depositStakePts: 0 } : a))
          saveDemoDb(db)
        },
      },
    ]
  }

  if (role === 'TECHNICIAN') {
    return [
      {
        id: 'tech-full',
        label: 'Full Workbench',
        desc: 'Inspecting, Under Repair, Awaiting Batch, HND-201 & RB-005',
        apply: () => {
          setDemoEnabled(false)
          saveDemoDb(seed(getRealNow()))
        },
      },
      {
        id: 'tech-empty',
        label: 'Empty Workbench',
        desc: '0 open items, 0 awaiting handovers, 0 recycling batches',
        apply: () => {
          setDemoEnabled(false)
          saveDemoDb(emptySeed(getRealNow()))
        },
      },
      {
        id: 'tech-overdue',
        label: 'Overdue Hazard SLA',
        desc: 'Swollen Power Bank breached 72h SLA + urgent repair item',
        apply: () => {
          setDemoEnabled(false)
          const now = getRealNow()
          const db = seed(now)
          db.items = db.items.map((i) =>
            i.id === 'APC-000119'
              ? { ...i, status: 'INSPECTING', isHazardous: true, slaDueAt: iso(now - 36 * hour) }
              : i.id === 'APC-000118'
                ? { ...i, status: 'UNDER_REPAIR', slaDueAt: iso(now - 4 * hour) }
                : i,
          )
          saveDemoDb(db)
        },
      },
      {
        id: 'tech-handover',
        label: 'Awaiting Handover Intake',
        desc: 'Adds multiple items awaiting intake confirmation in Receive Handover',
        apply: () => {
          setDemoEnabled(false)
          const now = getRealNow()
          const db = seed(now)
          db.items = db.items.map((i) =>
            i.id === 'APC-000128'
              ? { ...i, status: 'HANDOVER_SUBMITTED', handoverId: 'HND-201' }
              : i,
          )
          const h = db.handovers.find((x) => x.id === 'HND-201')
          if (h && !h.items.includes('APC-000128')) h.items.push('APC-000128')
          saveDemoDb(db)
        },
      },
    ]
  }

  // CAMPUS_USER
  return [
    {
      id: 'user-active',
      label: 'Active (1/5 Strike)',
      desc: '360 Eco-Points, 1/5 warning, voucher VCH-00482, history',
      apply: () => {
        setDemoEnabled(false)
        saveDemoDb(seed(getRealNow()))
      },
    },
    {
      id: 'user-empty',
      label: 'Empty / New Student',
      desc: '0 items, 0 strikes, 0 Eco-Points, 0 notifications, 0 vouchers',
      apply: () => {
        setDemoEnabled(false)
        saveDemoDb(emptySeed(getRealNow()))
      },
    },
    {
      id: 'user-live-queue',
      label: 'Live Queue + Booked',
      desc: 'Booth OPEN with active ticket B001 (CALLED) + booked item',
      apply: () => {
        const { now, week, slotStart } = makeOpenSlotNow()
        setDemoTime(now)
        const db = seed(now)
        const openSlot = db.slots.find((s) => s.week === iso(week)) ?? db.slots[0]
        openSlot.collectorId = 'C01'
        openSlot.status = 'OPEN'
        openSlot.start = iso(slotStart)
        db.bookings = [
          {
            id: 'BKG-' + iso(now + 8 * hour).slice(0, 4) + '-001',
            slotId: openSlot.id,
            visitor: 'TP068419',
            number: 'B001',
            status: 'CONFIRMED',
            items: [
              {
                status: 'PENDING',
                id: 'DEC-001',
                model: 'ThinkPad T14s',
                category: 'Laptop',
                sizeTier: 'LARGE',
              },
            ],
          },
        ]
        db.tickets = [
          {
            id: 'B001',
            visitorType: 'PRIORITY',
            donorUserId: 'TP068419',
            slotId: openSlot.id,
            visitor: 'TP068419',
            number: 'B001',
            bookingId: 'BKG-' + iso(now + 8 * hour).slice(0, 4) + '-001',
            status: 'CALLED',
            skips: 0,
            deadline: now + 60_000,
            remaining: 60_000,
            override: false,
          },
        ]
        saveDemoDb(db)
      },
    },
    {
      id: 'user-suspended',
      label: 'Suspended (3/5 Frozen)',
      desc: 'Eco-Points frozen at 3/5 strikes (read-only preview)',
      apply: () => {
        setDemoEnabled(false)
        const now = getRealNow()
        const db = seed(now)
        db.accounts = db.accounts.map((a) =>
          a.id === 'TP068419'
            ? {
                ...a,
                status: 'SUSPENDED',
                strikeCount: 3,
                strikesPaused: true,
                strikesExpireAt: null,
                strikes: strikeHistory('TP068419', [
                  iso(now - 60 * day),
                  iso(now - 30 * day),
                  iso(now - 3 * day),
                ]),
              }
            : a,
        )
        saveDemoDb(db)
      },
    },
    {
      id: 'user-banned',
      label: 'Banned (5/5 Voided)',
      desc: 'Permanent ban state with 5/5 strikes and 0 pts',
      apply: () => {
        setDemoEnabled(false)
        const now = getRealNow()
        const db = seed(now)
        db.accounts = db.accounts.map((a) =>
          a.id === 'TP068419'
            ? {
                ...a,
                status: 'BANNED',
                strikeCount: 5,
                ecoPoints: 0,
                rewardPoints: 0,
                strikesExpireAt: null,
                strikes: strikeHistory('TP068419', [
                  iso(now - 100 * day),
                  iso(now - 80 * day),
                  iso(now - 55 * day),
                  iso(now - 25 * day),
                  iso(now - 2 * day),
                ]),
              }
            : a,
        )
        saveDemoDb(db)
      },
    },
  ]
}
