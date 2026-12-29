import type { UserRole } from '@/types'
import { hour, iso, monday } from '@/lib/format'
import { getRealNow, setDemoEnabled, setDemoTime } from '@/lib/demoClock'
import { type Database, dbKey, emptySeed, saveDemoDb, seed } from './mockDb'

export interface DemoScenario {
  id: string
  label: string
  desc: string
  apply: () => void
}

export function reseedDemoAt(now: number, variant: 'full' | 'col-pre-lock' = 'full') {
  // Both clock and database subscribers must see the new seed at its target time.
  saveDemoDb(seed(now, variant), () => setDemoTime(now))
}

function liveQueue(preset: 'col-live-queue' | 'user-live-queue') {
  const now = monday(getRealNow()) + 9.25 * hour
  setDemoTime(now)
  const db = seed(now)
  const slotId = db.slots.find((s) => s.status === 'OPEN')!.id
  const collector = preset === 'col-live-queue'
  const bookingId = 'BKG-' + iso(now + 8 * hour).slice(0, 4) + '-001'
  const booking: Database['bookings'][number] = {
    id: bookingId,
    slotId,
    visitor: 'TP068419',
    number: 'B001',
    status: 'CONFIRMED',
    items: [
      {
        id: 'DEC-001',
        status: 'PENDING',
        model: collector ? 'Dell Latitude 5420' : 'ThinkPad T14s',
        category: 'LAPTOP',
        sizeTier: 'LARGE',
      },
    ],
  }
  if (collector)
    booking.items.push({
      id: 'DEC-002',
      status: 'PENDING',
      model: 'Anker PowerCore 10K',
      category: 'BATTERY_POWERBANK',
      sizeTier: 'SMALL',
    })
  db.bookings.push(booking)
  db.tickets.push({
    id: 'VIS-B001',
    ticketCode: booking.number,
    number: booking.number,
    visitorType: 'PRIORITY',
    entrySource: 'PRE_BOOKED',
    donorUserId: booking.visitor,
    visitor: booking.visitor,
    slotId,
    bookingId,
    status: 'CALLED',
    skips: 0,
    deadline: now + 60000,
    remaining: 60000,
    override: false,
  })
  if (collector) {
    const guestKey = dbKey + '.guest'
    const guest = localStorage.getItem(guestKey) ?? 'G-1'
    localStorage.setItem(guestKey, guest)
    db.tickets.push(
      {
        id: 'VIS-Q001',
        ticketCode: 'Q001',
        number: 'Q001',
        visitorType: 'NORMAL_REGISTERED',
        entrySource: 'QR_WALK_IN',
        donorUserId: 'TP068420',
        visitor: 'TP068420',
        slotId,
        status: 'WAITING',
        skips: 0,
        deadline: null,
        remaining: 0,
        override: false,
      },
      {
        id: 'VIS-Q002',
        ticketCode: 'Q002',
        number: 'Q002',
        visitorType: 'NORMAL_GUEST',
        entrySource: 'QR_WALK_IN',
        donorUserId: null,
        visitor: guest,
        slotId,
        status: 'WAITING',
        skips: 0,
        deadline: null,
        remaining: 0,
        override: false,
      },
    )
  }
  saveDemoDb(db)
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
        desc: 'Illustrative snapshot with all batches confirmed and escalations resolved',
        apply: () => {
          setDemoEnabled(false)
          saveDemoDb(seed(getRealNow(), 'admin-confirmed'))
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
        id: 'col-pre-lock',
        label: 'Pre-Lock Claim & Drop (Sat 19 Dec)',
        desc: '19 Dec 2026, 16:44 MYT · C01 has one claim left and one pending drop next week.',
        apply: () => reseedDemoAt(Date.parse('2026-12-19T16:44:00+08:00'), 'col-pre-lock'),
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
        apply: () => liveQueue('col-live-queue'),
      },
      {
        id: 'col-stake-lock',
        label: 'Stake Locked (< 25 pts)',
        desc: 'Sets Ahmad Faiz stake to 0 pts to preview locked claiming state',
        apply: () => {
          const now = monday(getRealNow()) + 114 * hour // Friday 18:00 MYT, all three deadlines passed
          setDemoTime(now)
          saveDemoDb(seed(now, 'col-stake-lock'))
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
          saveDemoDb(seed(getRealNow(), 'tech-overdue'))
        },
      },
      {
        id: 'tech-handover',
        label: 'Awaiting Handover Intake',
        desc: 'Adds multiple items awaiting intake confirmation in Receive Handover',
        apply: () => {
          setDemoEnabled(false)
          saveDemoDb(seed(getRealNow(), 'tech-handover'))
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
      label: 'Empty / New Campus User',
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
      apply: () => liveQueue('user-live-queue'),
    },
    {
      id: 'user-suspended',
      label: 'Suspended (3/5 Frozen)',
      desc: 'Read-only account with 3/5 strikes and paused expiry',
      apply: () => {
        setDemoEnabled(false)
        saveDemoDb(seed(getRealNow(), 'user-suspended'))
      },
    },
    {
      id: 'user-banned',
      label: 'Banned (5/5 Blocked)',
      desc: 'Permanent ban state with 5/5 strikes and login blocked',
      apply: () => {
        setDemoEnabled(false)
        saveDemoDb(seed(getRealNow(), 'user-banned'))
      },
    },
  ]
}
