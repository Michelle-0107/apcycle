import { ApiError, type ApcycleApi } from './contract'
async function request<T>(path: string, body?: unknown, method = 'POST'): Promise<T> {
  const res = await fetch('/api/v3/' + path, {
    method,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const value = res.status === 204 ? undefined : await res.json()
  if (!res.ok) throw new ApiError(res.status, value?.message ?? res.statusText)
  return value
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
    join: (input) => request('guest/join', input),
    ticket: () => request('guest/ticket', undefined, 'GET'),
    leave: () => request('guest/leave'),
  },
  shared: {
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
    clearPendingPhoto: () => request('collector/clearPendingPhoto'),
    getPendingPhoto: () => request('collector/getPendingPhoto', undefined, 'GET'),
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
