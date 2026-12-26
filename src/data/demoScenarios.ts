import type { UserRole } from '@/types'
import { settlement, day, hour, iso, monday } from '@/lib/format'
import { getRealNow, setDemoEnabled, setDemoTime } from '@/lib/demoClock'
import {
  batchTotals,
  batchRevision,
  demoPhoto,
  reconcileSettlements,
  strikeHistory,
  expiry,
  emptySeed,
  saveDemoDb,
  seed,
} from './mockDb'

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
        desc: '10 accounts, 19 items, 3 batches, alerts and audit history',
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
          const now = getRealNow(),
            db = seed(now)
          const pending = db.handovers.find((h) => h.status === 'AWAITING')!
          pending.status = 'CONFIRMED'
          pending.confirmedAt = iso(now)
          for (const i of db.items) {
            if (i.status === 'REUSED' || i.status === 'RECYCLED') continue
            if (!i.handoverId) {
              i.handoverId = pending.id
              pending.items.push(i.id)
            }
            i.ownerTechId = 'T01'
            i.slaDueAt ??= iso(
              now + (i.isHazardous ? db.settings.hazardHours : db.settings.normalHours) * hour,
            )
            i.actualWeightKg ??= i.isHazardous ? 0.35 : 1.25
            i.initialWeightKg ??= i.actualWeightKg
            i.dataWipeStatus = i.isHazardous
              ? 'EXEMPT'
              : i.dataWipeStatus === 'PENDING'
                ? 'NO_STORAGE'
                : i.dataWipeStatus
            if (i.activeRepairTrack) i.tracks.push(i.activeRepairTrack)
            i.activeRepairTrack = null
            i.outcome ??= i.tracks.length ? 'BER_RECYCLE' : 'DIRECT_RECYCLE'
            const batteriesKg = i.isHazardous ? 0.25 : 0
            i.materials ??= {
              metalsKg: Math.round((i.actualWeightKg - batteriesKg) * 100) / 100,
              batteriesKg,
              plasticsKg: 0,
              pcbKg: 0,
              otherKg: 0,
              otherNote: null,
            }
            if (!i.slaEvaluated) Object.assign(i, settlement(i, db.settings, iso(now)))
            i.batchId ??= 'RB-006'
            i.status = 'RECYCLED'
          }
          const ids = db.items.filter((i) => i.batchId === 'RB-006').map((i) => i.id),
            recycler = db.settings.recyclers[0]
          db.batches.push({
            revision: '',
            id: 'RB-006',
            submittedAt: iso(now),
            techId: 'T01',
            items: ids,
            recyclerId: recycler.id,
            ...batchTotals(db.items, ids, recycler),
            handoverPhoto: demoPhoto,
            status: 'CONFIRMED',
            receipt: { id: 'RCP-RB-006', stamp: 'CONFIRMED', createdAt: iso(now) },
          })
          for (const b of db.batches) {
            b.status = b.receipt.stamp = 'CONFIRMED'
            b.revision = batchRevision(b)
          }
          reconcileSettlements(db)
          db.notifications = []
          db.slots = db.slots.map((s) =>
            s.status === 'PENDING_DROP' ? { ...s, status: 'CLAIMED', dropReason: undefined } : s,
          )
          for (const a of db.accounts) {
            if (a.role === 'COLLECTOR') a.depositStakePts = 75
            if (a.status === 'SUSPENDED') {
              a.status = 'ACTIVE'
              a.strikesPaused = false
              a.strikesExpireAt = iso(expiry(iso(now)))
            }
          }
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
        desc: 'Booth OPEN now with 2 users & 1 guest (Call/Skip/Collect/Reject)',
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
            ...db.tickets,
            {
              id: 'VIS-B001',
              ticketCode: 'B001',
              visitorType: 'PRIORITY',
              entrySource: 'PRE_BOOKED',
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
              id: 'VIS-Q001',
              ticketCode: 'Q001',
              visitorType: 'WALK_IN',
              entrySource: 'QR_WALK_IN',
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
              id: 'VIS-Q002',
              ticketCode: 'Q002',
              visitorType: 'GUEST',
              entrySource: 'QR_WALK_IN',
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
              ? { ...i, status: 'HANDOVER_SUBMITTED', handoverId: 'HND-201', ownerTechId: 'T01' }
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
      desc: 'Eco-Points, 1/5 warning, voucher VCH-00482, history',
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
          ...db.tickets,
          {
            id: 'VIS-B001',
            ticketCode: 'B001',
            visitorType: 'PRIORITY',
            entrySource: 'PRE_BOOKED',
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
          a.role === 'CAMPUS_USER' && a.id === 'TP068419'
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
      label: 'Banned (5/5 Blocked)',
      desc: 'Permanent ban state with 5/5 strikes and login blocked',
      apply: () => {
        setDemoEnabled(false)
        const now = getRealNow()
        const db = seed(now)
        db.accounts = db.accounts.map((a) =>
          a.role === 'CAMPUS_USER' && a.id === 'TP068419'
            ? {
                ...a,
                status: 'BANNED',
                strikeCount: 5,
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
