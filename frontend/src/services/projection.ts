import { categories, keys, type EnvironmentalReport, type Impact, type Booking } from '@/types'
import { isQueueNotification } from '@/lib/format'
import type {
  Account,
  StaffDashboard,
  Audit,
  BoothStatus,
  CampusDashboard,
  CampusItem,
  CampusRejection,
  CampusSlot,
  Dashboard,
  DeactivatedStaffDashboard,
  Item,
  QueueBoard,
  Rejection,
  Slot,
  Ticket,
} from '@/types'
import type { GuestQueueTicket } from './contract'

export function projectBooth({
  serverTime,
  slotId,
  status,
  checkInOpen,
  checkInUntil,
  codeExpiresAt,
}: BoothStatus): BoothStatus {
  return { serverTime, slotId, status, checkInOpen, checkInUntil, codeExpiresAt }
}

export function projectCampusSlot(slot: Slot | CampusSlot, availablePlaces?: number): CampusSlot {
  return {
    id: slot.id,
    start: slot.start,
    week: slot.week,
    status: slot.status === 'PENDING_DROP' ? 'CLAIMED' : slot.status,
    availablePlaces: availablePlaces ?? slot.availablePlaces ?? 0,
  }
}

export function projectCampusItem(item: Item): CampusItem {
  return {
    id: item.id,
    category: item.category,
    sizeTier: item.sizeTier,
    model: item.model,
    isHazardous: item.isHazardous,
    photo: item.photo,
    donorUserId: item.donorUserId,
    donorName: item.donorName,
    collectorId: null,
    ticketId: item.ticketId,
    createdAt: item.createdAt,
    status: item.status,
    handoverId: null,
    ownerTechId: null,
    initialWeightKg: item.initialWeightKg,
    actualWeightKg: item.actualWeightKg,
    slaDueAt: item.slaDueAt,
    dataWipeStatus: item.dataWipeStatus,
    tracks: [...item.tracks],
    batchId: null,
    materials: null,
    activeRepairTrack: item.activeRepairTrack,
    outcome: item.outcome,
    slaEvaluated: item.slaEvaluated,
    slaOutcome: null,
    disposedAt: item.disposedAt,
    settledEcoPoints: item.settledEcoPoints,
    settledRewardPoints: item.settledRewardPoints,
    settledOpsPoints: 0,
  }
}

export function projectCampusRejection(rejection: Rejection): CampusRejection {
  return {
    id: rejection.id,
    ticketId: rejection.ticketId,
    collectorId: null,
    visitorType: rejection.visitorType,
    entrySource: rejection.entrySource,
    donorUserId: rejection.donorUserId,
    createdAt: rejection.createdAt,
    reason: rejection.reason,
    notes: rejection.notes,
    photo: rejection.photo,
  }
}

export function projectCampusAudit(log: Audit, campusUserId: string): Audit {
  return {
    id: log.id,
    actor: log.actor === campusUserId ? campusUserId : '',
    action: log.action,
    ref: log.ref,
    detail: log.action === 'REWARD_POINTS_REDEEMED' ? log.detail : '',
    at: log.at,
    delta: log.delta,
    beneficiary: log.beneficiary,
  }
}

export function projectGuestTicket(
  ticket: Pick<
    Ticket,
    | 'id'
    | 'slotId'
    | 'ticketCode'
    | 'number'
    | 'status'
    | 'entrySource'
    | 'skips'
    | 'deadline'
    | 'remaining'
    | 'override'
    | 'cooldownUntil'
  >,
  queueBoard: QueueBoard,
  booth?: BoothStatus,
  serverTime = booth?.serverTime,
): GuestQueueTicket {
  const projected: GuestQueueTicket = {
    serverTime,
    id: ticket.id,
    slotId: ticket.slotId,
    ticketCode: ticket.ticketCode,
    number: ticket.number,
    status: ticket.status,
    visitorType: 'NORMAL_GUEST',
    entrySource: ticket.entrySource ?? 'UNKNOWN',
    donorUserId: null,
    skips: ticket.skips,
    deadline: ticket.deadline,
    remaining: ticket.remaining,
    override: ticket.override,
    queueBoard: {
      nowCalling: queueBoard.nowCalling,
      position: queueBoard.position,
      upNext: [...queueBoard.upNext],
    },
  }
  if (ticket.cooldownUntil !== undefined) projected.cooldownUntil = ticket.cooldownUntil
  if (booth !== undefined) projected.booth = projectBooth(booth)
  return projected
}

type DashboardInput = Omit<StaffDashboard, 'me' | 'queueBoard' | 'settings' | 'slots'> & {
  me: Account
  settings: StaffDashboard['settings'] | null
  slots: (CampusSlot | Slot)[]
  queueBoard?: QueueBoard
  serverTime?: string
}

export function projectAccount(account: Account): Account {
  const {
    id,
    accountCode,
    name,
    email,
    createdAt,
    verified,
    strikesExpireAt,
    strikesPaused,
    depositStakePts,
    opsPointsBalance,
    ecoPoints,
    rewardPoints,
  } = account
  const profile = {
    id,
    accountCode,
    name,
    email,
    createdAt,
    verified,
    strikesExpireAt,
    strikesPaused,
    depositStakePts,
    opsPointsBalance,
    ecoPoints,
    rewardPoints,
    strikes: account.strikes.map(({ id, at, reason, ref, active }) => ({
      id,
      at,
      reason,
      ...(ref === undefined ? {} : { ref }),
      ...(active === undefined ? {} : { active }),
    })),
  }

  if (account.role === 'CAMPUS_USER')
    return {
      ...profile,
      role: account.role,
      status: account.status,
      strikeCount: account.strikeCount,
    }
  const restricted = account.status === 'DEACTIVATED'
  return {
    ...profile,
    role: account.role,
    status: account.status,
    strikeCount: null,
    strikes: [],
    depositStakePts: restricted ? null : depositStakePts,
    opsPointsBalance: account.role === 'ADMIN' ? null : opsPointsBalance,
  }
}

export function projectBooking({ id, slotId, visitor, number, status, items }: Booking): Booking {
  return {
    id,
    slotId,
    visitor,
    number,
    status,
    items: items.map(({ id, status, category, sizeTier, model, itemId, rejectionId }) => ({
      id,
      status,
      category,
      sizeTier,
      model,
      itemId,
      rejectionId,
    })),
  }
}

export function projectTicket({
  id,
  ticketCode,
  slotId,
  visitor,
  visitorAccountCode,
  number,
  bookingId,
  status,
  visitorType,
  entrySource,
  donorUserId,
  skips,
  deadline,
  remaining,
  override,
  cooldownUntil,
}: Ticket): Ticket {
  return {
    id,
    ticketCode,
    slotId,
    visitor,
    ...(visitorType !== 'NORMAL_GUEST' && visitorAccountCode ? { visitorAccountCode } : {}),
    number,
    bookingId,
    status,
    visitorType,
    entrySource,
    donorUserId,
    skips,
    deadline,
    remaining,
    override,
    cooldownUntil,
  }
}

function projectReport(report: EnvironmentalReport): EnvironmentalReport {
  const impact = ({ count, kg }: Impact) => ({ count, kg })
  const { totalItems, totalKg, reusedKgPercent, recycledKgPercent, hazardousCount, co2Kg, REUSED } =
    report
  return {
    totalItems,
    totalKg,
    reusedKgPercent,
    recycledKgPercent,
    hazardousCount,
    co2Kg,
    REUSED: {
      ...impact(REUSED),
      directReuse: impact(REUSED.directReuse),
      repaired: impact(REUSED.repaired),
    },
    RECYCLED: impact(report.RECYCLED),
    categories: Object.fromEntries(
      categories.map((c) => [c, impact(report.categories[c])]),
    ) as EnvironmentalReport['categories'],
    sizes: {
      SMALL: impact(report.sizes.SMALL),
      MEDIUM: impact(report.sizes.MEDIUM),
      LARGE: impact(report.sizes.LARGE),
    },
    materials: Object.fromEntries(
      keys.map((k) => [k, report.materials[k]]),
    ) as EnvironmentalReport['materials'],
  }
}

export function sanitizeDashboardDto(raw: DashboardInput): Dashboard {
  if (!raw?.me) throw new Error('Missing dashboard account.')
  const profile = projectAccount(raw.me)
  if (raw.me.role !== 'CAMPUS_USER' && raw.me.status === 'DEACTIVATED') {
    const canHoldOps = raw.me.role === 'COLLECTOR' || raw.me.role === 'TECHNICIAN'
    const projected: DeactivatedStaffDashboard = {
      me: {
        ...profile,
        role: raw.me.role,
        status: 'DEACTIVATED',
        strikeCount: null,
        opsPointsBalance: canHoldOps ? profile.opsPointsBalance : null,
        depositStakePts: null,
      },
      accounts: [],
      slots: [],
      bookings: [],
      tickets: [],
      items: [],
      handovers: [],
      batches: [],
      rewards: [],
      vouchers: [],
      auditLogs: [],
      settings: null,
      notifications: [],
      payouts: canHoldOps
        ? (raw.payouts ?? [])
            .filter((p) => p.userId === raw.me.id)
            .map(({ id, userId, amount, status, at }) => ({ id, userId, amount, status, at }))
        : [],
      rejections: [],
      opsLedger: canHoldOps
        ? (raw.opsLedger ?? [])
            .filter((l) => l.userId === raw.me.id && l.type === 'CASH_PAYOUT')
            .map(
              ({
                id,
                userId,
                type,
                dimension,
                debitAccount,
                creditAccount,
                amount,
                ref,
                note,
                at,
              }) => ({
                id,
                userId,
                type,
                dimension,
                debitAccount,
                creditAccount,
                amount,
                ref,
                note,
                at,
              }),
            )
        : [],
      leaderboard: [],
      code: '',
    }
    return projected
  }

  if (raw.me.role === 'CAMPUS_USER') {
    const projected: CampusDashboard = {
      me: {
        ...profile,
        role: 'CAMPUS_USER',
        status: raw.me.status,
        strikeCount: raw.me.strikeCount,
      },
      serverTime: raw.serverTime!,
      booth: raw.booth && projectBooth(raw.booth),
      queueBoard: {
        nowCalling: raw.queueBoard?.nowCalling ?? null,
        position: raw.queueBoard?.position ?? null,
        upNext: raw.queueBoard?.upNext ?? [],
      },
      report: projectReport(raw.report!),
      accounts: [],
      slots: (raw.slots ?? []).map((s) => projectCampusSlot(s)),
      bookings: (raw.bookings ?? []).filter((b) => b.visitor === raw.me.id).map(projectBooking),
      tickets: (raw.tickets ?? [])
        .filter((t) => t.visitor === raw.me.id && t.donorUserId === raw.me.id)
        .map(projectTicket),
      items: (raw.items ?? [])
        .filter((i) => i.donorUserId === raw.me.id)
        .map((i) => projectCampusItem(i)),
      handovers: [],
      batches: [],
      rewards: (raw.rewards ?? [])
        .filter((r) => r.isActive)
        .map(({ version, id, name, cost, stock, category, validityDays, isActive }) => ({
          version,
          id,
          name,
          cost,
          stock,
          category,
          validityDays,
          isActive,
        })),
      vouchers: (raw.vouchers ?? [])
        .filter((v) => v.userId === raw.me.id)
        .map(
          ({
            id,
            code,
            rewardId,
            userId,
            name,
            category,
            cost,
            status,
            redeemedAt,
            expiresAt,
          }) => ({
            id,
            code,
            rewardId,
            userId,
            name,
            category,
            cost,
            status,
            redeemedAt,
            expiresAt,
          }),
        ),
      auditLogs: (raw.auditLogs ?? [])
        .filter(
          (l) =>
            l.beneficiary === raw.me.id &&
            ['ECO_POINTS_AWARDED', 'REWARD_POINTS_REDEEMED'].includes(l.action),
        )
        .map((l) => projectCampusAudit(l, raw.me.id)),
      settings: null,
      notifications: (raw.notifications ?? [])
        .filter(
          (n) =>
            n.userId === raw.me.id &&
            !isQueueNotification(n) &&
            [
              'BOOKING_CONFIRMED',
              'BOOKING_RESCHEDULED',
              'BOOKING_CANCELLED',
              'STRIKE_ISSUED',
              'ACCOUNT_SUSPENDED',
              'ACCOUNT_UNSUSPENDED',
              'URGENT_BOOTH_CLOSURE',
              'ITEM_RECEIVED',
              'ITEM_RECYCLED',
              'POINTS_AWARDED',
              'VOUCHER_ISSUED',
              'LEGACY',
            ].includes(n.kind),
        )
        .map(({ id, kind, category, title, targetUrl, refId, userId, message, read, at }) => ({
          id,
          kind,
          category,
          title,
          targetUrl,
          refId,
          userId,
          message,
          read,
          at,
        })),
      payouts: [],
      rejections: (raw.rejections ?? [])
        .filter((r) => r.donorUserId === raw.me.id)
        .map((r) => projectCampusRejection(r)),
      opsLedger: [],
      leaderboard: (raw.leaderboard ?? []).map(({ name, points, monthly, recycledKg, mine }) => ({
        name,
        points,
        monthly,
        recycledKg,
        mine,
      })),
      code: '',
    }
    return projected
  }

  if (raw.me.status !== 'ACTIVE' || !raw.settings) throw new Error('Invalid staff dashboard.')
  const { id, role } = raw.me
  const admin = role === 'ADMIN'
  const collector = role === 'COLLECTOR'
  const tech = role === 'TECHNICIAN'
  const ownsSlot = (slotId: string) =>
    collector &&
    raw.slots.some((slot) => slot.id === slotId && 'collectorId' in slot && slot.collectorId === id)
  const handovers = raw.handovers.filter(
    (h) =>
      admin ||
      (collector ? h.origin !== 'ADMIN_REASSIGN' && h.collectorId === id : h.assignedTechId === id && h.status !== 'CANCELLED'),
  )
  const items = raw.items.filter(
    (i) =>
      admin ||
      (collector
        ? i.collectorId === id
        : i.status === 'HANDOVER_SUBMITTED'
          ? handovers.some(
              (h) => h.id === i.handoverId && h.status === 'AWAITING' && h.items.includes(i.id),
            )
          : i.ownerTechId === id || (i.ownerTechId === null && handovers.some(
              (h) => h.origin === 'ADMIN_REASSIGN' && h.status === 'AWAITING' && h.items.includes(i.id),
            ))),
  )
  const owned = new Set(items.map((i) => i.id))
  return {
    me: { ...profile, role, status: 'ACTIVE', strikeCount: null },
    serverTime: raw.serverTime,
    booth: raw.booth && projectBooth(raw.booth),
    report: admin && raw.report ? projectReport(raw.report) : undefined,
    accounts: admin ? raw.accounts.map(projectAccount) : [],
    slots: (raw.slots as Slot[]).map(
      ({
        id: slotId,
        start,
        week,
        collectorId,
        collectorName,
        status,
        availablePlaces,
        handoverRevision,
        dropReason,
        missed,
        emptySlotsAtLock,
        emergencyReady,
      }) => ({
        id: slotId,
        start,
        week,
        collectorId,
        collectorName,
        status,
        availablePlaces,
        handoverRevision,
        ...(admin || collectorId === id ? { dropReason } : {}),
        missed,
        emptySlotsAtLock,
        emergencyReady,
      }),
    ),
    bookings: raw.bookings.filter((b) => admin || ownsSlot(b.slotId)).map(projectBooking),
    tickets: raw.tickets.filter((t) => admin || ownsSlot(t.slotId)).map(projectTicket),
    items,
    handovers: handovers.map((h) =>
      tech && h.status === 'CONFIRMED'
        ? {
            ...h,
            itemCount: h.itemCount ?? h.items.length,
            items: h.items.filter((key) => owned.has(key)),
          }
        : h,
    ),
    batches: raw.batches.filter((b) => admin || (tech && b.techId === id)),
    rewards: admin ? raw.rewards : [],
    vouchers: admin ? raw.vouchers : [],
    auditLogs: raw.auditLogs.filter(
      (l) => admin || (tech ? owned.has(l.ref) : l.beneficiary === id),
    ),
    settings: {
      version: raw.settings.version,
      first: raw.settings.first,
      extra: raw.settings.extra,
      stakeLoss: raw.settings.stakeLoss,
      miss: raw.settings.miss,
      normalHours: raw.settings.normalHours,
      hazardHours: raw.settings.hazardHours,
      tech: raw.settings.tech,
      eco: raw.settings.eco,
      collectorGraceDays: raw.settings.collectorGraceDays,
      recyclers: collector ? [] : raw.settings.recyclers,
    },
    notifications: raw.notifications.filter((n) => n.userId === id && !isQueueNotification(n)),
    payouts: raw.payouts.filter((p) => admin || p.userId === id),
    rejections: raw.rejections.filter((r) => admin || (collector && r.collectorId === id)),
    opsLedger: raw.opsLedger.filter((l) => admin || l.userId === id),
    leaderboard: [],
    code: raw.booth?.slotId && ownsSlot(raw.booth.slotId) ? raw.code : '',
  }
}
