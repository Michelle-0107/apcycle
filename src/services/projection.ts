import type {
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
    handoverId: item.handoverId,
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
): GuestQueueTicket {
  const projected: GuestQueueTicket = {
    id: ticket.id,
    slotId: ticket.slotId,
    ticketCode: ticket.ticketCode,
    number: ticket.number,
    status: ticket.status,
    visitorType: 'GUEST',
    entrySource: ticket.entrySource ?? 'QR_WALK_IN',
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
  if (booth !== undefined) projected.booth = booth
  return projected
}

export function sanitizeDashboardDto(raw: Dashboard): Dashboard {
  if (!raw || typeof raw !== 'object' || !('me' in raw) || !raw.me) return raw
  const record = raw as unknown as Record<string, unknown>
  delete record.demoAccounts

  if (raw.me.role !== 'CAMPUS_USER' && raw.me.status === 'DEACTIVATED') {
    const canHoldOps = raw.me.role === 'COLLECTOR' || raw.me.role === 'TECHNICIAN'
    const projected: DeactivatedStaffDashboard = {
      me: raw.me,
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
      payouts: canHoldOps ? (raw.payouts ?? []).filter((p) => p.userId === raw.me.id) : [],
      rejections: [],
      opsLedger: canHoldOps ? (raw.opsLedger ?? []).filter((l) => l.userId === raw.me.id) : [],
      leaderboard: [],
      code: '',
    }
    return projected
  }

  if (raw.me.role === 'CAMPUS_USER') {
    const projected: CampusDashboard = {
      me: raw.me,
      booth: raw.booth,
      queueBoard: raw.queueBoard ?? { nowCalling: null, position: null, upNext: [] },
      report: raw.report!,
      accounts: [],
      slots: (raw.slots ?? []).map((s) => projectCampusSlot(s)),
      bookings: (raw.bookings ?? []).filter((b) => b.visitor === raw.me.id),
      tickets: (raw.tickets ?? []).filter(
        (t) => t.visitor === raw.me.id || t.donorUserId === raw.me.id,
      ),
      items: (raw.items ?? [])
        .filter((i) => i.donorUserId === raw.me.id)
        .map((i) => projectCampusItem(i)),
      handovers: [],
      batches: [],
      rewards: (raw.rewards ?? []).filter((r) => r.isActive),
      vouchers: (raw.vouchers ?? []).filter((v) => v.userId === raw.me.id),
      auditLogs: (raw.auditLogs ?? [])
        .filter((l) => l.beneficiary === raw.me.id)
        .map((l) => projectCampusAudit(l, raw.me.id)),
      settings: null,
      notifications: (raw.notifications ?? []).filter((n) => n.userId === raw.me.id),
      payouts: [],
      rejections: (raw.rejections ?? [])
        .filter((r) => r.donorUserId === raw.me.id)
        .map((r) => projectCampusRejection(r)),
      opsLedger: [],
      leaderboard: raw.leaderboard ?? [],
      code: '',
    }
    return projected
  }

  return raw
}
