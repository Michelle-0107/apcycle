import {
  ApiError,
  type ApcycleApi,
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
import { rejectionReasons, type RejectionReason, type Settings } from '@/types'
import { evidenceDataUrl } from '@/lib/image'
import type { Account, Booking, BoothStatus, Dashboard } from '@/types'

function evidenceUrl(value: unknown) {
  if (typeof value !== 'string' || !value.startsWith('https://') || !URL.canParse(value))
    return false
  const url = new URL(value)
  return !url.username && !url.password && url.pathname.length > 1
}

async function request<T>(path: string, body?: unknown, method = 'POST'): Promise<T> {
  const fields = body as Record<string, unknown> | undefined
  if (path === 'collector/reject' && !rejectionReasons.includes(fields?.reason as RejectionReason))
    throw new ApiError(422, 'Choose a listed rejection reason.')
  if (path === 'tech/close' && typeof fields?.recycle !== 'boolean')
    throw new ApiError(422, 'Choose reuse or recycling.')
  if (path === 'admin/settings') {
    const settings = fields?.settings as Settings | undefined
    if (
      !settings ||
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
  const res = await fetch((upload ? '/v3/' : '/api/v3/') + path + query, {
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
  if (parseFailed) {
    throw new ApiError(502, 'Malformed JSON response from server.')
  }
  if (value && typeof value === 'object') {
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
    if (path === 'guest/booth') return projectBooth(value as unknown as BoothStatus) as T
    if (path === 'campus/book' || path === 'campus/reschedule')
      return projectBooking(value as unknown as Booking) as T
    if (path === 'campus/join') {
      const row = value as unknown as QueueTicket
      const { nowCalling, position, upNext } = row.queueBoard
      return {
        ...projectTicket(row),
        queueBoard: { nowCalling, position, upNext },
        booth: row.booth && projectBooth(row.booth),
      } as T
    }
  }
  if (path === 'shared/dashboard' && value && typeof value === 'object') {
    return sanitizeDashboardDto(value as unknown as Dashboard) as unknown as T
  }
  if ((path === 'guest/join' || path === 'guest/ticket') && value && typeof value === 'object') {
    const guestVal = value as unknown as GuestQueueTicket
    if (!guestVal.queueBoard) throw new ApiError(502, 'Missing guest queue board.')
    return projectGuestTicket(guestVal, guestVal.queueBoard, guestVal.booth) as T
  }
  return value as unknown as T
}

export const httpApi: ApcycleApi = {
  auth: {
    resendVerification: (input) => request('auth/resendVerification', input),
    verifyEmail: (input) => request('auth/verifyEmail', input),
    recover: (input) => request('auth/recover', input),
    resetPassword: (input) => request('auth/resetPassword', input),
    login: (input) => request('auth/login', input),
    register: (input) => request('auth/register', input),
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
    read: () => request('shared/read'),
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
      source = new EventSource('/api/v3/events?' + params.toString(), { withCredentials: true })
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
