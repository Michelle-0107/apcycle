import { isAccountCode, validEmail } from '@/lib/accountIdentity'
import { authoritativeNow, syncServerTime } from '@/lib/authoritativeClock'
import {
  ApiError,
  type ApcycleApi,
  type ClockStatus,
  type GuestQueueTicket,
  type QueueSubscription,
  type QueueTicket,
  type RealtimeScope,
} from './contract'
import {
  projectAccount,
  projectBooking,
  projectBooth,
  projectTicket,
  projectGuestTicket,
  sanitizeDashboardDto,
} from './projection'
import { categories, rewardCategories, keys, rejectionReasons, type RejectionReason, type Settings } from '@/types'
import { evidenceDataUrl } from '@/lib/image'
import type { Account, Booking, BoothStatus, Dashboard } from '@/types'

function evidenceUrl(value: unknown) {
  if (typeof value !== 'string' || !value.startsWith('https://') || !URL.canParse(value))
    return false
  const url = new URL(value)
  return !url.username && !url.password && url.pathname.length > 1
}

type Row = Record<string, unknown>
const row = (v: unknown): v is Row => !!v && typeof v === 'object' && !Array.isArray(v)
const str = (v: unknown): v is string => typeof v === 'string' && !!v.trim()
const instant = (v: unknown): v is string =>
  str(v) &&
  /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)$/.test(v) &&
  Number.isFinite(Date.parse(v))
const optionalTime = (v: unknown) => v === undefined || instant(v)
const records = (v: unknown): v is Row[] => Array.isArray(v) && v.every(row)

function validAccount(a: unknown) {
  return (
    row(a) &&
    (a.role === 'ADMIN' || a.role === 'CAMPUS_USER'
      ? a.opsPointsBalance === null || a.opsPointsBalance === 0
      : Number.isFinite(a.opsPointsBalance)) &&
    Number.isFinite(a.ecoPoints) &&
    Number.isFinite(a.rewardPoints) &&
    str(a.id) &&
    str(a.name) &&
    str(a.email) &&
    str(a.accountCode) && isAccountCode(a.accountCode) &&
    instant(a.createdAt) &&
    typeof a.verified === 'boolean' &&
    (a.role === 'CAMPUS_USER'
      ? ['ACTIVE', 'SUSPENDED', 'BANNED'].includes(String(a.status)) &&
        Number.isInteger(a.strikeCount)
      : ['ADMIN', 'TECHNICIAN', 'COLLECTOR'].includes(String(a.role)) &&
        ['ACTIVE', 'DEACTIVATED', 'INVITED'].includes(String(a.status))) &&
    records(a.strikes) &&
    a.strikes.every(
      (s) =>
        str(s.id) && instant(s.at) && (s.active === undefined || typeof s.active === 'boolean'),
    ) &&
    (a.strikesExpireAt === null || instant(a.strikesExpireAt))
  )
}

function validBooth(b: unknown) {
  return (
    row(b) &&
    optionalTime(b.serverTime) &&
    ['OPEN', 'PAUSED', 'CLOSED'].includes(String(b.status)) &&
    typeof b.checkInOpen === 'boolean' &&
    (b.slotId === null || str(b.slotId)) &&
    (b.checkInUntil === null || instant(b.checkInUntil)) &&
    (b.codeExpiresAt === null || instant(b.codeExpiresAt)) &&
    (!b.checkInOpen || (b.status === 'OPEN' && b.slotId && b.checkInUntil && b.codeExpiresAt))
  )
}

function validBoard(b: unknown) {
  return (
    row(b) &&
    Array.isArray(b.upNext) &&
    b.upNext.every(str) &&
    (b.nowCalling === null || str(b.nowCalling)) &&
    (b.position === null || (Number.isInteger(b.position) && Number(b.position) > 0))
  )
}

const validCategory = (i: Row) => categories.some(c => c === i.category)
const validRewardCategory = (r: Row) => rewardCategories.some(c => c === r.category)
const validVisitor = (t: Row) =>
  t.visitorType === 'PRIORITY' || t.visitorType === 'NORMAL_REGISTERED' || t.visitorType === 'NORMAL_GUEST'

function validBatch(b: Row) {
  return (
    str(b.id) &&
    Number.isSafeInteger(b.version) && Number(b.version) >= 1 &&
    str(b.techId) &&
    instant(b.submittedAt) &&
    Array.isArray(b.items) &&
    b.items.every(str) &&
    records(b.itemSnapshots) && b.itemSnapshots.every(validCategory) &&
    row(b.receipt) &&
    row(b.recyclerSnapshot) &&
    row(b.materialsTotal) &&
    b.receipt.stamp === b.status &&
    (b.status === 'PENDING_ADMIN'
      ? b.confirmedAt == null
      : b.status === 'CONFIRMED' && optionalTime(b.confirmedAt))
  )
}

function validBooking(b: Row) {
  return (
    str(b.id) &&
    str(b.slotId) &&
    str(b.visitor) &&
    str(b.number) &&
    str(b.status) &&
    records(b.items) && b.items.every(validCategory) &&
    b.items.length >= 1 &&
    b.items.length <= 5
  )
}

function validTicket(t: Row) {
  return (
    str(t.id) &&
    str(t.slotId) &&
    validVisitor(t) && str(t.ticketCode) &&
    (t.visitorAccountCode === undefined || (str(t.visitorAccountCode) && isAccountCode(t.visitorAccountCode))) &&
    str(t.number) &&
    ['WAITING', 'CALLED', 'SERVING', 'SKIPPED', 'COMPLETED', 'NO_SHOW', 'EVICTED', 'LEFT'].includes(
      String(t.status),
    ) &&
    Number.isInteger(t.skips) &&
    Number.isFinite(t.remaining) &&
    (t.deadline === null || Number.isFinite(t.deadline)) &&
    optionalTime(t.cooldownUntil)
  )
}

function validItem(i: Row) {
  return (
    str(i.id) &&
    validCategory(i) && str(i.ticketId) &&
    instant(i.createdAt) &&
    str(i.status) &&
    Array.isArray(i.tracks) &&
    (i.slaDueAt === null || instant(i.slaDueAt)) &&
    (i.disposedAt === null || instant(i.disposedAt))
  )
}

function validHandover(h: Row) {
  return (
    str(h.id) &&
    (h.origin === 'ADMIN_REASSIGN'
      ? h.slotId === null && h.collectorId === null && str(h.sourceAccountCode) &&
        isAccountCode(h.sourceAccountCode) && str(h.sourceDisplayName) && str(h.reassignmentReason) &&
        ((h.status === 'AWAITING' && h.confirmedAt === null) ||
          (h.status === 'CONFIRMED' && instant(h.confirmedAt)))
      : (h.origin === undefined || h.origin === 'COLLECTOR') && str(h.slotId) && str(h.collectorId) &&
        h.sourceAccountCode === undefined && h.sourceDisplayName === undefined && h.reassignmentReason === undefined) &&
    str(h.assignedTechId) &&
    (h.collectorAccountCode === undefined || (str(h.collectorAccountCode) && isAccountCode(h.collectorAccountCode))) &&
    (h.assignedTechName === undefined || str(h.assignedTechName)) &&
    (h.assignedTechAccountCode === undefined || (str(h.assignedTechAccountCode) && isAccountCode(h.assignedTechAccountCode))) &&
    Array.isArray(h.items) &&
    h.items.every(str) &&
    instant(h.submittedAt) &&
    (h.confirmedAt === null || instant(h.confirmedAt))
  )
}

const reportCount = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0
const metric = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0
const percent = (v: unknown) => metric(v) && v <= 100
const weight = (v: unknown) => metric(v) && Math.round(v * 100) / 100 === v
const impact = (v: unknown): v is Row => row(v) && reportCount(v.count) && weight(v.kg)

function validExportReport(report: unknown) {
  if (!row(report)) return false
  const { REUSED, RECYCLED, categories: byCategory, sizes, materials } = report
  return (
    reportCount(report.totalItems) && reportCount(report.hazardousCount) &&
    weight(report.totalKg) && metric(report.co2Kg) &&
    percent(report.reusedKgPercent) && percent(report.recycledKgPercent) &&
    impact(REUSED) && impact(REUSED.directReuse) && impact(REUSED.repaired) &&
    impact(RECYCLED) &&
    row(byCategory) && categories.every(key => impact(byCategory[key])) &&
    row(sizes) && impact(sizes.SMALL) && impact(sizes.MEDIUM) && impact(sizes.LARGE) &&
    row(materials) && keys.every(key => weight(materials[key]))
  )
}

function reportDate(value: unknown): value is string {
  return str(value) && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().startsWith(value)
}

function validReportPeriod({ period, dateStart, dateEnd }: Row) {
  if (period === 'ALL_TIME') return dateStart === null && dateEnd === null
  if (!reportDate(dateStart) || !reportDate(dateEnd) || Date.parse(dateStart) > Date.parse(dateEnd))
    return false
  if (period === 'YEARLY')
    return dateStart.endsWith('-01-01') && dateEnd === dateStart.slice(0, 4) + '-12-31'
  if (period === 'MONTHLY') {
    const last = new Date(dateStart)
    last.setUTCMonth(last.getUTCMonth() + 1, 0)
    return dateStart.endsWith('-01') && dateEnd === last.toISOString().slice(0, 10)
  }
  return period === 'CUSTOM'
}

function validReportExport(r: Row) {
  const { requestedBy, snapshot } = r
  return (
    str(r.id) && /^RPT-[0-9]{4,}$/.test(r.id) &&
    validReportPeriod(r) && str(r.periodLabel) &&
    r.format === 'PDF' && r.status === 'COMPLETED' && clockInstant(r.generatedAt) &&
    row(requestedBy) && str(requestedBy.id) && str(requestedBy.name) &&
    row(snapshot) && validExportReport(snapshot.report) &&
    reportCount(snapshot.confirmedBatchesCount) &&
    str(snapshot.dateDisplay) && str(snapshot.trendGranularityLabel) &&
    records(snapshot.trend) && snapshot.trend.every(bucket =>
      str(bucket.key) && str(bucket.label) && str(bucket.range) &&
      weight(bucket.kg) && metric(bucket.co2) && reportCount(bucket.items),
    )
  )
}

function validLedgerEntry(l: Row) {
  const stake = 'COLLECTOR_DEPOSIT_STAKE'
  const points = 'STAFF_OPS_POINTS'
  const pool = 'SYSTEM_OPS_POOL'
  switch (l.type) {
    case 'INITIAL_STAKE':
    case 'STAKE_TOP_UP':
    case 'STAKE_ADMIN_RESET':
      return l.dimension === stake && l.debitAccount === pool && l.creditAccount === stake
    case 'NO_SHOW_PENALTY':
      return l.dimension === stake && l.debitAccount === stake && l.creditAccount === pool
    case 'SHIFT_REWARD':
    case 'TECH_DISPOSITION_REWARD':
      return l.dimension === points && l.debitAccount === pool && l.creditAccount === points
    case 'WEEKLY_MISS_PENALTY':
    case 'CASH_PAYOUT':
      return l.dimension === points && l.debitAccount === points &&
        l.creditAccount === (l.type === 'CASH_PAYOUT' ? 'PAYOUT_DISBURSED' : pool)
    default:
      return false
  }
}

function validDashboard(d: Row) {
  if (
    !row(d.me) ||
    !validAccount(d.me) ||
    !optionalTime(d.serverTime) ||
    (d.booth !== undefined && !validBooth(d.booth)) ||
    ![
      'accounts',
      'slots',
      'bookings',
      'tickets',
      'items',
      'handovers',
      'batches',
      'rewards',
      'vouchers',
      'auditLogs',
      'notifications',
      'payouts',
      'rejections',
      'opsLedger',
      'leaderboard',
    ].every((k) => records(d[k])) ||
    !records(d.slots) ||
    !d.slots.every((s) => str(s.id) && instant(s.start) && instant(s.week) && str(s.status)) ||
    !records(d.tickets) ||
    !d.tickets.every(validTicket) ||
    !records(d.items) ||
    !d.items.every(validItem) ||
    !records(d.handovers) ||
    !d.handovers.every(validHandover) ||
    !records(d.rewards) || !d.rewards.every(validRewardCategory) ||
    !records(d.rejections) || !d.rejections.every(r => validVisitor(r) && rejectionReasons.some(k => k === r.reason)) ||
    !records(d.opsLedger) || !d.opsLedger.every(validLedgerEntry) ||
    !records(d.vouchers) || !d.vouchers.every(validRewardCategory) ||
    !d.vouchers.every((v) => instant(v.redeemedAt) && instant(v.expiresAt)) ||
    !records(d.accounts) ||
    !d.accounts.every(validAccount) ||
    !records(d.batches) ||
    !d.batches.every(validBatch) ||
    !records(d.bookings) ||
    !d.bookings.every(validBooking)
  )
    return false
  // Reject inconsistent transfer snapshots before ownership-based bench selectors run.
  const pending = new Set<string>()
  for (const h of d.handovers) {
    if (h.origin !== 'ADMIN_REASSIGN' || h.status !== 'AWAITING') continue
    if (!Array.isArray(h.items) || !h.items.length) return false
    for (const key of h.items) {
      if (!str(key) || pending.has(key)) return false
      pending.add(key)
    }
  }
  for (const item of d.items) {
    if (!str(item.id) || !pending.has(item.id)) continue
    if (item.ownerTechId !== null || item.batchId !== null) return false
    if (item.status === 'AWAITING_BATCH') {
      if (item.slaEvaluated !== true) return false
    } else if (
      (item.status !== 'INSPECTING' && item.status !== 'UNDER_REPAIR') ||
      item.slaEvaluated !== false || item.slaDueAt !== null
    ) return false
    pending.delete(item.id)
  }
  if (pending.size) return false
  if (d.me.role === 'CAMPUS_USER')
    return (
      d.me.status !== 'BANNED' && instant(d.serverTime) && validBoard(d.queueBoard) && row(d.report)
    )
  return (
    d.me.status === 'DEACTIVATED' ||
    (d.me.status === 'ACTIVE' &&
      row(d.settings) &&
      Number.isInteger(d.settings.version) &&
      records(d.settings.recyclers) &&
      row(d.settings.eco) &&
      Array.isArray(d.settings.tech) &&
      typeof d.code === 'string')
  )
}

function validateResponse(path: string, value: unknown, resend: boolean) {
  if (value === null && (path === 'auth/session' || path === 'guest/ticket')) return true
  if (path === 'admin/listReportExports') return records(value) && value.every(validReportExport)
  if (path === 'admin/account' && !resend && value === undefined) return true
  const v = row(value) ? value : undefined
  switch (path) {
    case 'auth/session':
    case 'auth/login':
    case 'auth/activate':
    case 'auth/verifyEmail':
      return validAccount(v) && v?.status !== 'BANNED' && v?.status !== 'INVITED'
    case 'auth/resendVerification':
    case 'auth/recover':
    case 'auth/register':
    case 'admin/invite':
    case 'admin/account':
      return v && str(v.email)
    case 'guest/booth':
      return validBooth(v)
    case 'guest/ticket':
    case 'guest/join':
    case 'campus/join':
      return (
        v &&
        validTicket(v) &&
        (path === 'campus/join' || v.visitorType === 'NORMAL_GUEST') &&
        optionalTime(v.serverTime) &&
        validBoard(v.queueBoard) &&
        (v.booth === undefined || validBooth(v.booth))
      )
    case 'shared/dashboard':
      return v && validDashboard(v)
    case 'uploads/evidence':
      return !!v
    case 'campus/book':
    case 'campus/reschedule':
      return v && validBooking(v)
    case 'campus/redeem':
      return v && validRewardCategory(v) && str(v.id) && str(v.code) && instant(v.expiresAt) && instant(v.redeemedAt)
    case 'collector/getPendingPhoto':
    case 'collector/clearPendingPhoto':
    case 'collector/uploadPendingPhoto':
      return (
        v &&
        str(v.formId) &&
        Number.isInteger(v.version) &&
        (v.url === null || evidenceUrl(v.url)) &&
        (v.savedUrl === undefined || evidenceUrl(v.savedUrl)) &&
        (v.updatedAt === null || instant(v.updatedAt))
      )
    case 'collector/accept':
      return v && validItem(v)
    case 'collector/handover':
      return v && validHandover(v)
    case 'tech/batch':
      return v && validBatch(v)
    case 'staff/payout':
      return v && str(v.id) && v.status === 'PAID' && Number.isFinite(v.amount) && instant(v.at)
    case 'admin/createReportExport':
      return v && validReportExport(v)
    default:
      return value === undefined
  }
}

export function validateNotificationRead(input: unknown) {
  if (input === undefined) return
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      Object.keys(input).some(key => key !== 'id') ||
      ('id' in input && (typeof input.id !== 'string' || !input.id.trim())))
    throw new ApiError(422, 'Invalid notification ID.')
}

const apiRoot = (import.meta.env.VITE_API_BASE_URL ?? '').trim().replace(/\/+$/, '') + '/api/v3/'

async function request<T>(path: string, body?: unknown, method = 'POST', validate?: (value: unknown) => boolean): Promise<T> {
  if (path === 'shared/read') validateNotificationRead(body)
  const fields = body as Record<string, unknown> | undefined
  if (path === 'admin/createReportExport' && (!fields || !validReportPeriod(fields)))
    throw new ApiError(422, 'Invalid report period or dates.')
  if (path === 'auth/login') {
    const identity = typeof fields?.identity === 'string' ? fields.identity.trim().toLowerCase() : ''
    if (!validEmail(identity)) throw new ApiError(403, 'Invalid credentials.')
    body = { ...fields, identity }
  }
  if (path === 'collector/reject' && !rejectionReasons.includes(fields?.reason as RejectionReason))
    throw new ApiError(422, 'Choose a listed rejection reason.')
  if (path === 'tech/close' && typeof fields?.recycle !== 'boolean')
    throw new ApiError(422, 'Choose reuse or recycling.')
  if (path === 'admin/settings') {
    const settings = fields?.settings as Settings | undefined
    if (
      !row(settings) ||
      'guideSop' in settings ||
      !Number.isSafeInteger(settings.version) ||
      settings.version < 1 ||
      !Array.isArray(settings.recyclers) ||
      !settings.recyclers.every(
        (r) =>
          typeof r?.contact === 'string' &&
          r.contact.trim() &&
          typeof r.name === 'string' &&
          r.name.trim(),
      )
    )
      throw new ApiError(
        422,
        'Supply a settings version and recycler name and registration or contact.',
      )
  }
  const upload = path === 'uploads/evidence'
  let query = ''
  if (upload) {
    if (!(body instanceof Blob) || !(await evidenceDataUrl(body)))
      throw new ApiError(422, 'Invalid evidence file.')
    const form = new FormData()
    form.append('file', body)
    body = form
  } else if (method === 'GET' && body) {
    query = '?' + new URLSearchParams(body as Record<string, string>)
    body = undefined
  } else if (body && typeof body === 'object') {
    const data = body as { photo?: string; handoverPhoto?: string; device?: { photo?: string } }
    const url =
      path === 'tech/batch'
        ? data.handoverPhoto
        : path === 'collector/accept' || path === 'collector/edit'
          ? data.device?.photo
          : data.photo
    if (
      [
        'collector/accept',
        'collector/edit',
        'collector/reject',
        'collector/uploadPendingPhoto',
        'tech/batch',
      ].includes(path) &&
      !evidenceUrl(url)
    )
      throw new ApiError(422, 'Upload evidence before submitting.')
  }
  const res = await fetch(apiRoot + path + query, {
    method,
    credentials: 'include',
    headers: upload ? undefined : { 'Content-Type': 'application/json' },
    body: body instanceof FormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
  })
  const rawText = res.status === 204 ? '' : await res.text()
  let value: Record<string, unknown> | undefined
  let parseFailed = false
  if (rawText.trim()) {
    try {
      value = JSON.parse(rawText) as Record<string, unknown>
    } catch {
      parseFailed = true
    }
  }
  if (!res.ok) {
    const message =
      typeof value?.message === 'string' && value.message.trim()
        ? value.message
        : res.statusText || `Request failed (${res.status})`
    throw new ApiError(
      res.status,
      message,
      typeof value?.code === 'string' ? (value.code as ApiError['code']) : undefined,
      typeof value?.lockedUntil === 'string' ? value.lockedUntil : undefined,
      typeof value?.remainingAttempts === 'number' ? value.remainingAttempts : undefined,
    )
  }
  if (parseFailed || !(validate ? validate(value) : validateResponse(path, value, fields?.action === 'RESEND_INVITE'))) {
    throw new ApiError(502, 'Invalid response from server.')
  }
  if (value && typeof value === 'object') {
    if (
      [
        'auth/register',
        'auth/resendVerification',
        'auth/recover',
        'admin/invite',
        'admin/account',
      ].includes(path)
    )
      return { email: value.email } as T
    delete value.demoToken
    delete value.demoAccounts
  }
  if (upload) {
    const key = value?.key,
      url = value?.url
    if (
      typeof key !== 'string' ||
      !key.trim() ||
      key.split('/').some((part: string) => !part || part === '..' || part === '.') ||
      !evidenceUrl(url)
    )
      throw new ApiError(502, 'Invalid evidence object reference.')
  }
  if (value && typeof value === 'object') {
    if (['auth/login', 'auth/session', 'auth/activate', 'auth/verifyEmail'].includes(path))
      return projectAccount(value as unknown as Account) as T
    if (path === 'guest/booth') {
      const booth = projectBooth(value as unknown as BoothStatus)
      if (booth.serverTime) syncServerTime(booth.serverTime)
      return booth as T
    }
    if (path === 'campus/book' || path === 'campus/reschedule')
      return projectBooking(value as unknown as Booking) as T
    if (path === 'campus/join') {
      const row = value as unknown as QueueTicket
      if (row.booth?.serverTime) syncServerTime(row.booth.serverTime)
      const { nowCalling, position, upNext } = row.queueBoard
      return {
        ...projectTicket(row),
        queueBoard: { nowCalling, position, upNext },
        booth: row.booth && projectBooth(row.booth),
      } as T
    }
  }
  if (path === 'shared/dashboard' && value && typeof value === 'object') {
    try {
      const dashboard = sanitizeDashboardDto(value as unknown as Dashboard)
      const sample =
        ('serverTime' in dashboard && dashboard.serverTime) || dashboard.booth?.serverTime
      if (sample) syncServerTime(sample)
      return dashboard as T
    } catch {
      throw new ApiError(502, 'Invalid dashboard response.')
    }
  }
  if ((path === 'guest/join' || path === 'guest/ticket') && value && typeof value === 'object') {
    const guestVal = value as unknown as GuestQueueTicket
    const ticket = projectGuestTicket(
      guestVal,
      guestVal.queueBoard,
      guestVal.booth,
      guestVal.serverTime,
    )
    if (ticket.serverTime) syncServerTime(ticket.serverTime)
    return ticket as T
  }
  return value as unknown as T
}

function clockInstant(value: unknown): value is string {
  if (!instant(value)) return false
  const date = value.slice(0, 10)
  return new Date(date).toISOString().startsWith(date) && Number(value.slice(11, 13)) < 24
}

let lastClock: ClockStatus | undefined
let clockBusy = false

async function clockRequest(path: string, body?: unknown, method = 'POST'): Promise<ClockStatus> {
  if (clockBusy) throw new ApiError(409, 'Clock request in progress.')
  const before = authoritativeNow()
  const input = row(body) ? body : {}
  if (path === 'clock/set' && (!clockInstant(input.now) || Date.parse(input.now) < before))
    throw new ApiError(422, 'Choose a future time.')
  if (path === 'clock/shift' && (typeof input.deltaMs !== 'number' ||
      !Number.isFinite(input.deltaMs) || input.deltaMs <= 0))
    throw new ApiError(422, 'Time must advance.')
  if (path === 'clock/jump' && input.target !== 'SHIFT_OPEN' && input.target !== 'SUN_LOCK')
    throw new ApiError(422, 'Invalid clock target.')
  if (path === 'clock/reset' && (!lastClock || lastClock.offsetMs > 0))
    throw new ApiError(422, 'Cannot safely return to real time.')
  clockBusy = true
  lastClock = undefined
  try {
    const result = await request<ClockStatus>(path, body, method, (v) =>
      row(v) && clockInstant(v.now) && typeof v.isVirtual === 'boolean' &&
      typeof v.offsetMs === 'number' && Number.isFinite(v.offsetMs) &&
      (v.isVirtual || v.offsetMs === 0) && v.allowRewind === false && v.canReseed === false &&
      (path === 'clock/status' || Date.parse(v.now) >= before) &&
      (path !== 'clock/jump' || Date.parse(v.now) > before) &&
      (path !== 'clock/reset' || !v.isVirtual))
    lastClock = { ...result }
    syncServerTime(result.now)
    return result
  } finally {
    clockBusy = false
  }
}

const clockRoutes: ApcycleApi['clock'] = {
  status: () => clockRequest('clock/status', undefined, 'GET'),
  set: (input) => clockRequest('clock/set', input),
  shift: (input) => clockRequest('clock/shift', input),
  jump: (input) => clockRequest('clock/jump', input),
  reset: () => clockRequest('clock/reset'),
}

async function unavailable(): Promise<never> {
  throw new ApiError(403, 'Unavailable.')
}

export const httpApi: ApcycleApi = {
  clock: (import.meta.env.VITE_DATA_MODE === 'hybrid' ? false : import.meta.env.VITE_ENABLE_VIRTUAL_CLOCK === 'true')
    ? clockRoutes
    : { status: unavailable, set: unavailable, shift: unavailable, jump: unavailable, reset: unavailable },
  auth: {
    resendVerification: (input) => request('auth/resendVerification', input),
    verifyEmail: (input) => request('auth/verifyEmail', input),
    recover: (input) => request('auth/recover', input),
    resetPassword: (input) => request('auth/resetPassword', input),
    login: (input) => request('auth/login', input),
    register: ({ name, email, password }) => request('auth/register', { name, email, password }),
    activate: (input) => request('auth/activate', input),
    logout: () => request('auth/logout'),
    session: () => request('auth/session', undefined, 'GET'),
    demo: () => Promise.reject(new ApiError(403, 'Mock mode only')),
  },
  guest: {
    booth: () => request('guest/booth', undefined, 'GET'),
    join: (input) => request('guest/join', input),
    ticket: () => request('guest/ticket', undefined, 'GET'),
    leave: () => request('guest/leave'),
  },
  shared: {
    uploadEvidence: (file) => request('uploads/evidence', file),
    dashboard: () => request('shared/dashboard', undefined, 'GET'),
    read: (input) => request('shared/read', input),
  },
  campus: {
    leaveQueue: (input) => request('campus/leaveQueue', input),
    reschedule: (input) => request('campus/reschedule', input),
    updateProfile: (input) => request('campus/updateProfile', input),
    book: (input) => request('campus/book', input),
    cancel: (input) => request('campus/cancel', input),
    join: (input) => request('campus/join', input),
    optIn: (input) => request('campus/optIn', input),
    redeem: (input) => request('campus/redeem', input),
  },
  collector: {
    clearPendingPhoto: (input) => request('collector/clearPendingPhoto', input),
    getPendingPhoto: (input) => request('collector/getPendingPhoto', input, 'GET'),
    uploadPendingPhoto: (input) => request('collector/uploadPendingPhoto', input),
    claim: (input) => request('collector/claim', input),
    drop: (input) => request('collector/drop', input),
    confirmOpening: (input) => request('collector/confirmOpening', input),
    open: (input) => request('collector/open', input),
    call: (input) => request('collector/call', input),
    pause: (input) => request('collector/pause', input),
    resume: (input) => request('collector/resume', input),
    skip: (input) => request('collector/skip', input),
    serve: (input) => request('collector/serve', input),
    direct: (input) => request('collector/direct', input),
    accept: (input) => request('collector/accept', input),
    reject: (input) => request('collector/reject', input),
    missing: (input) => request('collector/missing', input),
    completeVisitAndCallNext: (input) => request('collector/completeVisitAndCallNext', input),
    finish: (input) => request('collector/finish', input),
    edit: (input) => request('collector/edit', input),
    handover: (input) => request('collector/handover', input),
    cancelHandover: (input) => request('collector/cancelHandover', input),
  },
  tech: {
    receive: (input) => request('tech/receive', input),
    weigh: (input) => request('tech/weigh', input),
    repair: (input) => request('tech/repair', input),
    wipe: (input) => request('tech/wipe', input),
    close: (input) => request('tech/close', input),
    batch: (input) => request('tech/batch', input),
  },
  staff: {
    payout: (input) => request('staff/payout', input),
  },
  admin: {
    updateProfile: (input) => request('admin/updateProfile', input),
    listReportExports: () => request('admin/listReportExports', undefined, 'GET'),
    createReportExport: (input) => request('admin/createReportExport', input),
    invite: (input) => request('admin/invite', input),
    account: (input) => request('admin/account', input),
    schedule: (input) => request('admin/schedule', input),
    reassign: (input) => request('admin/reassign', input),
    confirm: (input) => request('admin/confirm', input),
    saveReward: (input) => request('admin/saveReward', input),
    deleteReward: (input) => request('admin/deleteReward', input),
    settings: (input) => request('admin/settings', input),
  },
}

export function createSseSubscription(scope: RealtimeScope): QueueSubscription {
  return (refresh, disconnected, connected) => {
    if (typeof EventSource !== 'function') {
      disconnected()
      return () => {}
    }
    const params = new URLSearchParams({ topic: scope.topic })
    if (scope.topic === 'pending-photo') params.set('formId', scope.formId)
    let source: EventSource
    try {
      source = new EventSource(apiRoot + 'events?' + params.toString(), { withCredentials: true })
    } catch {
      disconnected()
      return () => {}
    }
    const onInvalidate = () => refresh()
    const timeout = setTimeout(disconnected, 5000)
    source.onopen = () => {
      clearTimeout(timeout)
      connected()
    }
    source.onmessage = onInvalidate
    source.addEventListener('invalidate', onInvalidate)
    source.onerror = () => {
      clearTimeout(timeout)
      disconnected()
    }
    return () => {
      clearTimeout(timeout)
      source.removeEventListener('invalidate', onInvalidate)
      source.close()
    }
  }
}

// Realtime delivers invalidations only. Reload the session-scoped projection.
export function watchQueue(
  refresh: () => Promise<void>,
  onError: (error: unknown) => void,
  subscribe?: QueueSubscription,
  options?: {
    versioned?: boolean
    intervalMs?: number
    onStateChange?: (connected: boolean) => void
  },
) {
  const intervalMs = options?.intervalMs ?? 2500
  let timer: ReturnType<typeof setInterval> | undefined
  let closed = false,
    busy = false,
    dirty = false
  async function update() {
    if (closed) return
    if (busy && !options?.versioned) {
      dirty = true
      return
    }
    busy = true
    try {
      await refresh()
    } catch (error) {
      if (!closed) onError(error)
    } finally {
      busy = false
      if (dirty) {
        dirty = false
        void update()
      }
    }
  }
  function poll() {
    if (closed) return
    options?.onStateChange?.(false)
    timer ??= setInterval(update, intervalMs)
  }
  let stop: (() => void) | undefined
  let subscribed = false
  if (subscribe) {
    try {
      stop = subscribe(update, poll, (pollForDeadlines = false) => {
        if (closed) return
        subscribed = true
        options?.onStateChange?.(true)
        if (timer !== undefined) clearInterval(timer)
        timer = pollForDeadlines ? setInterval(update, intervalMs) : undefined
        void update()
      })
    } catch (error) {
      poll()
      onError(error)
    }
  } else poll()
  if (!subscribed) void update()
  return () => {
    if (closed) return
    closed = true
    if (timer !== undefined) clearInterval(timer)
    stop?.()
  }
}
