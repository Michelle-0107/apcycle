import type { Audit, OpsLedgerEntry, Slot, StaffDashboard } from '@/types'
import { day, hour, iso, monday, units } from '@/lib/format'
import type { Database, SeedVariant } from './mockDb'

export function expiry(date: string) {
  const d = new Date(Date.parse(date) + 8 * hour),
    n = d.getUTCDate()
  d.setUTCDate(1)
  d.setUTCMonth(d.getUTCMonth() + 7)
  d.setUTCDate(0)
  d.setUTCDate(Math.min(n, d.getUTCDate()))
  return d.getTime() - 8 * hour
}

export function ledgerDimension(type: StaffDashboard['opsLedger'][number]['type']) {
  return ['INITIAL_STAKE', 'STAKE_TOP_UP', 'STAKE_ADMIN_RESET', 'NO_SHOW_PENALTY'].includes(type)
    ? ('COLLECTOR_DEPOSIT_STAKE' as const)
    : ('STAFF_OPS_POINTS' as const)
}

// The builder runs once, after the preset has chosen its rosters and receipts.
// Only source events may change balances. Keep the same dimensions as the mock API.
export function replaySeedHistory(db: Database, now: number, variant: SeedVariant) {
  const { accounts } = db
  let serial = 1012
  const log = (row: Omit<Audit, 'id'>, id = 'LOG-' + ++serial) => db.auditLogs.push({ id, ...row })
  function post(
    userId: string,
    type: OpsLedgerEntry['type'],
    amount: number,
    ref: string,
    at: string,
  ) {
    if (!amount) return
    const dimension = ledgerDimension(type)
    const debit = ['NO_SHOW_PENALTY', 'WEEKLY_MISS_PENALTY', 'CASH_PAYOUT'].includes(type)
    const delta = debit ? -amount : amount
    const a = accounts.find((a) => a.id === userId)!
    if (dimension === 'COLLECTOR_DEPOSIT_STAKE') a.depositStakePts = a.depositStakePts! + delta
    else a.opsPointsBalance = (units(a.opsPointsBalance ?? 0) + units(delta)) / 100
    if ((a.opsPointsBalance ?? 0) < 0 || (a.depositStakePts ?? 0) < 0)
      throw Error('Unfunded seed transaction ' + ref)
    db.opsLedger.push({
      id: 'OPS-' + (db.opsLedger.length + 1),
      type,
      userId,
      ref,
      at,
      amount,
      dimension,
      debitAccount: debit ? dimension : 'SYSTEM_OPS_POOL',
      creditAccount: type === 'CASH_PAYOUT' ? 'PAYOUT_DISBURSED' : debit ? 'SYSTEM_OPS_POOL' : dimension,
      note: type,
    })
    const action =
      type === 'NO_SHOW_PENALTY'
        ? 'NO_SHOW'
        : type === 'CASH_PAYOUT'
          ? 'OPS_POINTS_REDEEMED'
          : type === 'SHIFT_REWARD' || type === 'TECH_DISPOSITION_REWARD'
            ? 'OPS_POINTS_AWARDED'
            : type === 'STAKE_ADMIN_RESET' ? 'STAKE_RESET'
              : type === 'WEEKLY_MISS_PENALTY' ? 'WEEKLY_MISS' : type
    const actor =
      type === 'STAKE_ADMIN_RESET'
        ? 'A01'
        : type === 'TECH_DISPOSITION_REWARD' || type === 'CASH_PAYOUT'
          ? userId
          : 'SYSTEM'
    log({
      actor,
      ref,
      at,
      action,
      beneficiary: userId,
      delta,
      detail: type === 'STAKE_ADMIN_RESET' ? 'Attendance review completed' : type,
    })
  }

  for (const a of accounts) {
    if (a.role !== 'COLLECTOR') continue
    a.depositStakePts = 0
    post(a.id, 'INITIAL_STAKE', 75, a.id, a.createdAt)
  }
  replayRoster(db, now, log, post)
  replayWork(db, now, log, post)
  replayStanding(db, now, variant, log)
  if (variant === 'admin-confirmed') {
    post('C02', 'STAKE_ADMIN_RESET', 75, 'C02', iso(now))
    log({
      actor: 'A01',
      action: 'DROP_REJECTED',
      ref: db.auditLogs.find((l) => l.action === 'DROP_REQUESTED')!.ref,
      at: iso(Math.min(now, monday(now) + 6 * day - 1)),
      detail: 'No replacement available',
    })
    db.notifications = []
  }
  db.auditLogs.sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
  db.opsLedger.sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
}

type Log = (row: Omit<Audit, 'id'>, id?: string) => void
type Post = (
  userId: string,
  type: OpsLedgerEntry['type'],
  amount: number,
  ref: string,
  at: string,
) => void

// Fresh rosters have no next-week bookings to cancel. Match the live snapshot
// and lock boundaries before returning a seed, even without a dashboard read.
export function reconcileSeedRoster(slots: Slot[], now: number) {
  const lock = Date.parse(slots[0].week) - day
  if (now < lock - 60000) return
  const empty = slots.filter((s) => !s.collectorId).length
  for (const s of slots) {
    s.emptySlotsAtLock ??= empty
    if (now >= lock && s.status === 'UNCLAIMED') s.status = 'TEMPORARILY_CLOSED'
  }
}

function replayRoster(db: Database, now: number, log: Log, post: Post) {
  const { settings: s, accounts, slots } = db
  const weeks = [...new Set(slots.map((x) => Date.parse(x.week)))].sort((a, b) => a - b)
  for (const start of weeks) {
    const week = iso(start)
    const end = start + 7 * day - 60000
    const roster = slots
      .filter((x) => Date.parse(x.week) === start)
      .sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
    reconcileSeedRoster(roster, now)
    for (const slot of roster) {
      if (slot.status === 'PENDING_DROP' && now >= start - day) {
        const at = iso(start - day)
        slot.status = 'CLAIMED'
        delete slot.dropReason
        log({ actor: 'SYSTEM', action: 'DROP_REJECTED', ref: slot.id, at, detail: 'Roster lock' })
        db.notifications.push({
          id: 'N-lock-' + slot.id,
          kind: 'DROP_DECISION',
          category: 'SCHEDULE_COMPLIANCE',
          userId: slot.collectorId!,
          refId: slot.id,
          title: 'Drop request declined at roster lock',
          message: 'Drop request declined at roster lock · ' + slot.id,
          targetUrl: '/collector/schedule/' + slot.id,
          read: false,
          at,
        })
      }
      if (!slot.collectorId || !(slot.missed || slot.status === 'COMPLETED')) continue
      const id = slot.collectorId
      const a = accounts.find((a) => a.id === id)!
      const at = iso(Date.parse(slot.start) + (slot.missed ? -hour / 2 : 2 * hour))
      const prior = db.attendance.filter(
        (r) => r.collectorId === id && r.week === week && r.outcome === 'COMPLETED',
      )
      const awarded = slot.missed || prior.length >= 3 ? 0 : prior.length ? s.extra : s.first
      db.attendance.push({
        collectorId: id,
        slotId: slot.id,
        week,
        at,
        awarded,
        outcome: slot.missed ? 'NO_SHOW' : 'COMPLETED',
        policy: { first: s.first, extra: s.extra, stakeLoss: s.stakeLoss },
      })
      if (slot.missed) {
        post(id, 'NO_SHOW_PENALTY', Math.min(s.stakeLoss, a.depositStakePts!), slot.id, at)
        log({ actor: 'SYSTEM', action: 'BOOTH_AUTO_CLOSED', ref: slot.id, at, detail: id })
        if (a.depositStakePts! < 25)
          db.notifications.push({
            id: id === 'C02' ? 'N-4' : 'N-lock-' + id,
            kind: 'STAKE_LOCKED',
            category: 'ACCOUNTS_REWARDS',
            userId: 'A01',
            refId: id,
            at,
            read: false,
            targetUrl: '/admin/accounts',
            title: 'Collector stake locked',
            message: a.name + ' (' + a.depositStakePts + ' pts) · Reset required before claiming',
          })
      } else {
        const topUp = Math.min(75 - a.depositStakePts!, awarded)
        post(id, 'STAKE_TOP_UP', topUp, slot.id, at)
        post(id, 'SHIFT_REWARD', awarded - topUp, slot.id, at)
      }
    }
    for (const p of db.payouts)
      if (
        Date.parse(p.at) >= start &&
        Date.parse(p.at) <= end &&
        accounts.find((a) => a.id === p.userId)?.role === 'COLLECTOR'
      )
        post(p.userId, 'CASH_PAYOUT', p.amount, p.id, p.at)
    if (now < end) continue
    db.settled.push(week)
    const emptySlots = Math.max(...roster.map((x) => x.emptySlotsAtLock ?? 0))
    for (const a of accounts.filter((a) => a.role === 'COLLECTOR')) {
      const own = db.attendance.filter((r) => r.collectorId === a.id)
      const worked = own.filter((r) => r.week === week && r.outcome === 'COMPLETED').length
      const missed = own.some((r) => r.week === week && r.outcome === 'NO_SHOW')
      const prior = own.filter(
        (r) => Date.parse(r.week) < start && Date.parse(r.week) >= start - 28 * day && r.outcome === 'COMPLETED',
      ).length
      const active = a.status === 'ACTIVE'
      const eligible =
        active &&
        emptySlots &&
        !worked &&
        !missed &&
        prior < 3 &&
        end - Date.parse(a.createdAt) >= s.collectorGraceDays * day
      const charged = eligible ? Math.min(s.miss, a.opsPointsBalance ?? 0) : 0
      db.weeklyEvaluations.push({
        collectorId: a.id,
        week,
        at: iso(end),
        active,
        graceDays: s.collectorGraceDays,
        miss: s.miss,
        emptySlots,
        worked,
        prior,
        missed,
        charged,
      })
      post(a.id, 'WEEKLY_MISS_PENALTY', charged, week, iso(end))
    }
  }
}

function replayWork(db: Database, now: number, log: Log, post: Post) {
  const { accounts } = db
  for (const h of db.handovers) {
    if (!h.collectorId) throw Error('Missing seed handover collector')
    const count = h.items.length + (h.items.length === 1 ? ' item' : ' items')
    const detail = count + ' (' + h.items.join(', ') + ')'
    log(
      { actor: h.collectorId, action: 'HANDOVER_SUBMITTED', ref: h.id, detail, at: h.submittedAt },
      h.id === 'HND-201' ? 'LOG-1009' : undefined,
    )
    if (h.confirmedAt)
      log({
        actor: h.assignedTechId,
        action: 'HANDOVER_CONFIRMED',
        ref: h.id,
        detail,
        at: h.confirmedAt,
      })
    else
      db.notifications.push({
        id: 'N-10',
        kind: 'HANDOVER_AWAITING',
        category: 'OPERATIONS',
        refId: h.id,
        userId: h.assignedTechId,
        targetUrl: '/technician/handovers',
        title: 'Handover awaiting intake',
        message: 'Handover awaiting intake · ' + h.id + ' · ' + count + ' from Ahmad Faiz',
        read: false,
        at: h.submittedAt,
      })
  }

  for (const i of db.items) {
    if (!i.handoverId) continue
    const h = db.handovers.find((h) => h.id === i.handoverId)!
    if (!h.confirmedAt) continue
    const received = Date.parse(h.confirmedAt)
    const actor = h.assignedTechId
    const ref = i.id
    if (i.initialWeightKg !== i.actualWeightKg)
      log(
        {
          actor,
          ref,
          at: iso(received + 60000),
          action: 'WEIGHT_EDITED',
          detail: i.initialWeightKg + ' → ' + i.actualWeightKg,
        },
        ref === 'APC-000111' ? 'LOG-1010' : undefined,
      )
    const tracks = i.activeRepairTrack ? [...i.tracks, i.activeRepairTrack] : i.tracks
    tracks.forEach((track, index) =>
      log({
        actor,
        ref,
        action: 'REPAIR_STARTED',
        detail: track,
        at: iso(received + (index + 2) * 60000),
      }),
    )
    if (!i.disposedAt || !i.outcome) continue
    const at = i.disposedAt
    log({ actor, ref, at, action: i.outcome, detail: i.tracks.join(' → ') })
    if (i.donorUserId !== null) {
      const donor = accounts.find((a) => a.id === i.donorUserId)!
      donor.ecoPoints += i.settledEcoPoints
      donor.rewardPoints += i.settledRewardPoints
      log({
        actor,
        ref,
        at,
        action: 'ECO_POINTS_AWARDED',
        detail: i.outcome,
        beneficiary: donor.id,
        delta: i.settledEcoPoints,
      })
    }
    if (i.slaOutcome === 'OVERDUE')
      log({
        actor,
        ref,
        at,
        action: 'SLA_EVALUATED',
        detail: 'OVERDUE',
        beneficiary: actor,
        delta: 0,
      })
    else post(actor, 'TECH_DISPOSITION_REWARD', i.settledOpsPoints, ref, at)
  }
  for (const p of db.payouts)
    if (accounts.find((a) => a.id === p.userId)?.role === 'TECHNICIAN')
      post(p.userId, 'CASH_PAYOUT', p.amount, p.id, p.at)
  for (const v of db.vouchers) {
    const donor = accounts.find((a) => a.id === v.userId)!
    // Stock in the fixture is the remaining inventory after these redemptions.
    const reward = db.rewards.find((r) => r.id === v.rewardId)!
    reward.version++
    donor.rewardPoints -= v.cost
    if (v.status === 'ACTIVE')
      db.notifications.push({
        id: 'N-6',
        userId: 'A01',
        kind: 'VOUCHER_ISSUED',
        category: 'ACCOUNTS_REWARDS',
        refId: v.id,
        at: v.redeemedAt,
        targetUrl: '/admin/rewards',
        title: 'Digital voucher issued',
        message: 'Digital voucher issued · ' + v.id + ' · ' + v.name + ' (' + donor.name + ')',
        read: true,
      })
    log({
      actor: v.userId,
      action: 'REWARD_POINTS_REDEEMED',
      at: v.redeemedAt,
      ref: v.id,
      beneficiary: v.userId,
      delta: -v.cost,
      detail: v.name,
    })
  }
  for (const r of db.rejections)
    log({
      actor: r.collectorId!,
      action: 'COL-15',
      ref: r.id,
      at: r.createdAt,
      detail: r.reason + ' · ' + r.notes,
    })
  const invited = accounts.find((a) => a.id === 'T02')!
  db.emails.push({
    purpose: 'STAFF_INVITE',
    ref: invited.id,
    email: invited.email,
    at: invited.createdAt,
  })
  log({
    actor: 'A01',
    action: 'ACCOUNT_INVITED',
    ref: invited.id,
    at: invited.createdAt,
    detail: invited.email,
  })
  for (const b of db.batches) {
    if (b.id !== 'RB-005')
      log({
        actor: b.techId,
        action: 'BATCH_SUBMITTED',
        ref: b.id,
        at: b.submittedAt,
        detail: b.receipt.id,
      })
    if (
      b.status === 'CONFIRMED' &&
      !db.auditLogs.some((l) => l.action === 'BATCH_CONFIRMED' && l.ref === b.id)
    )
      log({
        actor: 'A01',
        action: 'BATCH_CONFIRMED',
        ref: b.id,
        at: iso(now),
        detail: b.receipt.id,
      })
  }
}

function replayStanding(db: Database, now: number, variant: SeedVariant, log: Log) {
  const week = monday(now)
  // A closure cancels a booking without issuing a strike.
  const closed = db.slots.find((s) => s.week === iso(week - 7 * day) && s.missed)!
  const at = iso(Date.parse(closed.start) - hour / 2)
  const visitor = db.accounts.find((a) => a.id === 'TP068420')!
  const ref = 'BKG-' + iso(Date.parse(at) + 8 * hour).slice(0, 4) + '-041'
  db.bookings.push({
    id: ref,
    slotId: closed.id,
    visitor: visitor.id,
    number: 'B001',
    status: 'CANCELLED',
    items: [
      {
        id: 'DEC-041',
        model: 'USB hub',
        category: 'PERIPHERAL',
        sizeTier: 'SMALL',
        status: 'PENDING',
      },
    ],
  })
  db.emails.push({ purpose: 'URGENT_BOOTH_CLOSURE', email: visitor.email, ref, at })
  db.notifications.push({
    id: 'N-11',
    kind: 'URGENT_BOOTH_CLOSURE',
    category: 'SCHEDULE_COMPLIANCE',
    refId: ref,
    userId: visitor.id,
    targetUrl: '/campus/bookings/' + ref,
    title: 'Urgent booth closure',
    message: ref + ' cancelled due to a roster change. No strike.',
    at,
    read: false,
  })
  // Each entry selects a real Wednesday from the previous nine weeks.
  // The campus sanction presets finish with a late cancellation on Monday,
  // after the donor's last Friday collection.
  const history: Record<string, number[]> = {
    TP068419:
      variant === 'user-banned' ? [9, 7, 5, 3, 0] : variant === 'user-suspended' ? [9, 7, 0] : [9],
    TP068420: [9, 7],
    TP068421: [5, 3, 1],
    TP068422: [9, 7, 5, 3, 1],
  }
  let bookingNumber = 50
  for (const a of db.accounts) {
    if (a.role !== 'CAMPUS_USER') continue
    const weeks = history[a.id]
    const count = weeks.length
    for (const [index, weeksAgo] of weeks.entries()) {
      const n = index + 1
      const start = week - weeksAgo * 7 * day + (weeksAgo ? 57 : 9) * hour
      const slot = db.slots.find((s) => s.start === iso(start))!
      const cancelled = n === 1 || !weeksAgo
      const normal = n === 2
      const reason = cancelled
        ? 'LATE_CANCELLATION'
        : normal
          ? 'NORMAL_QUEUE_NO_SHOW'
          : 'BOOKING_NO_SHOW'
      const at = iso(!weeksAgo ? week : start + (cancelled ? -1 : 1) * hour)
      const issued = normal
        ? db.tickets.filter((t) => t.slotId === slot.id && !t.bookingId)
        : db.bookings.filter((b) => b.slotId === slot.id)
      const number = (normal ? 'Q' : 'B') + String(issued.length + 1).padStart(3, '0')
      const ticketId = 'VIS-' + a.id + '-' + n
      const special = a.id === 'TP068421' && n === 3
      const bookingId =
        'BKG-' +
        iso(Date.parse(at) + 8 * hour).slice(0, 4) +
        '-0' +
        (special ? 42 : ++bookingNumber)
      const ref = normal ? ticketId : bookingId
      if (!normal)
        db.bookings.push({
          id: bookingId,
          slotId: slot.id,
          visitor: a.id,
          number,
          status: cancelled ? 'CANCELLED' : 'NO_SHOW',
          items: [
            {
              id: 'DEC-' + bookingId.slice(-3),
              model: 'USB charger',
              category: 'CHARGER_CABLE',
              sizeTier: 'SMALL',
              status: 'PENDING',
            },
          ],
        })
      if (!cancelled)
        db.tickets.push({
          id: ticketId,
          slotId: slot.id,
          visitor: a.id,
          donorUserId: a.id,
          number,
          ticketCode: number,
          visitorType: normal ? 'NORMAL_REGISTERED' : 'PRIORITY',
          entrySource: normal ? 'QR_WALK_IN' : 'PRE_BOOKED',
          bookingId: normal ? undefined : bookingId,
          status: normal ? 'EVICTED' : 'NO_SHOW',
          skips: normal ? 2 : 3,
          deadline: null,
          remaining: 60000,
          override: false,
          cooldownUntil: normal ? iso(Date.parse(at) + 300000) : undefined,
        })
      a.strikes.push({ id: a.id + '-' + n, at, reason, ref })
      a.strikeCount = n
      a.strikesExpireAt = n < 3 ? iso(expiry(at)) : null
      log(
        {
          actor: 'SYSTEM',
          action: reason,
          ref,
          at,
          beneficiary: a.id,
          detail: 'Strike ' + n + ' of 5',
        },
        special ? 'LOG-1006' : undefined,
      )
      db.notifications.push({
        id: 'N-' + a.id + '-' + n,
        kind: 'STRIKE_ISSUED',
        category: 'ACCOUNTS_REWARDS',
        refId: ref,
        userId: a.id,
        targetUrl: '/campus/status/' + ref,
        title: 'Strike issued',
        message: reason + ' · ' + ref,
        at,
        read: n < count,
      })
      if (n < 3) continue
      a.strikesPaused = n < 5
      a.status = n === 5 ? 'BANNED' : 'SUSPENDED'
      log({
        actor: 'SYSTEM',
        action: 'ACCOUNT_' + a.status,
        ref: a.id,
        at,
        detail: reason,
        beneficiary: a.id,
      })
      if (special)
        db.notifications.push({
          id: 'N-5',
          kind: 'ACCOUNT_SUSPENDED',
          category: 'ACCOUNTS_REWARDS',
          refId: a.id,
          userId: 'A01',
          targetUrl: '/admin/accounts',
          title: 'Account suspended at 3/5 strikes',
          message: a.name + ' (' + a.id + ') · Strike expiry paused',
          read: true,
          at,
        })
      if (n < count || (variant === 'admin-confirmed' && n === 3)) {
        const restored = n < count ? iso(Date.parse(at) + day) : iso(now)
        a.status = 'ACTIVE'
        a.strikesPaused = false
        a.strikesExpireAt = iso(expiry(restored))
        log({
          actor: 'A01',
          action: 'ACCOUNT_UNSUSPENDED',
          ref: a.id,
          at: restored,
          detail: 'Attendance appeal reviewed',
        })
      }
    }
  }
}
