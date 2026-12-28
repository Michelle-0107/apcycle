import type {
  Account,
  CreateReportExportInput,
  ReportExportRecord,
  BoothStatus,
  Device,
  Intake,
  Track,
  DataWipeStatus,
  PendingPhoto,
  Materials,
  CatalogReward,
  Settings,
  Dashboard,
  Ticket,
  QueueBoard,
  Booking,
  Item,
  Handover,
  RecyclingBatch,
  DigitalVoucher,
  RejectionReason,
  Payout,
  ISO,
} from '@/types'
export type QueueTicket = Ticket & { queueBoard: QueueBoard; booth?: BoothStatus }
export interface GuestQueueTicket {
  serverTime?: ISO
  id: string
  slotId: string
  ticketCode: string
  number: string
  status: Ticket['status']
  visitorType: 'GUEST'
  entrySource: Ticket['entrySource']
  donorUserId: null
  skips: number
  deadline: number | null
  remaining: number
  override: boolean
  cooldownUntil?: ISO
  queueBoard: QueueBoard
  booth?: BoothStatus
}
export type RealtimeScope =
  | { topic: 'dashboard' }
  | { topic: 'guest' }
  | { topic: 'pending-photo'; formId: string }
export type QueueSubscription = (
  refresh: () => void,
  disconnected: () => void,
  connected: (pollForDeadlines?: boolean) => void,
) => () => void
export interface Evidence {
  key: string
  url: string
}
export interface Challenge {
  email: string
  demoToken?: string
}
export interface ClockStatus {
  now: ISO
  isVirtual: boolean
  offsetMs: number
  allowRewind: boolean
  canReseed: boolean
}

export interface ApcycleApi {
  clock: {
    status(): Promise<ClockStatus>
    set(input: { now: ISO }): Promise<ClockStatus>
    shift(input: { deltaMs: number }): Promise<ClockStatus>
    jump(input: { target: 'SHIFT_OPEN' | 'SUN_LOCK' }): Promise<ClockStatus>
    reset(): Promise<ClockStatus>
  }
  auth: {
    resendVerification(input: { email: string }): Promise<Challenge>
    verifyEmail(input: { email: string; token: string }): Promise<Account>
    recover(input: { email: string }): Promise<Challenge>
    resetPassword(input: { email: string; token: string; password: string }): Promise<void>
    /** Email and password only. Normalize identity with trim().toLowerCase() before email lookup. */
    login(input: { identity: string; password: string; remember?: boolean }): Promise<Account>
    register(input: {
      id?: string
      name: string
      email: string
      password: string
    }): Promise<Challenge>
    activate(input: { email: string; token: string; password: string }): Promise<Account>
    logout(): Promise<void>
    session(): Promise<Account | null>
    demo(input: { id: string }): Promise<Account>
  }
  guest: {
    booth(): Promise<BoothStatus>
    join(input: { code: string }): Promise<GuestQueueTicket>
    ticket(): Promise<GuestQueueTicket | null>
    leave(): Promise<void>
  }
  shared: {
    uploadEvidence(file: Blob): Promise<Evidence>
    dashboard(): Promise<Dashboard>
    read(input?: { id?: string }): Promise<void>
  }
  campus: {
    leaveQueue(input: { id: string }): Promise<void>
    reschedule(input: { id: string; slotId: string }): Promise<Booking>
    updateProfile(input: { name: string }): Promise<void>
    book(input: { slotId: string; items: Device[]; ownershipConfirmed: boolean }): Promise<Booking>
    cancel(input: { id: string; expectedLate: boolean }): Promise<void>
    join(input: { code: string }): Promise<QueueTicket>
    optIn(input: { id: string }): Promise<void>
    redeem(input: {
      id: string
      expectedVersion: number
      expectedCost: number
      idempotencyKey: string
    }): Promise<DigitalVoucher>
  }
  collector: {
    clearPendingPhoto(input: { formId: string; expectedVersion: number }): Promise<PendingPhoto>
    getPendingPhoto(input: { formId: string }): Promise<PendingPhoto>
    uploadPendingPhoto(input: {
      formId: string
      photo: string
      expectedVersion: number
    }): Promise<PendingPhoto>
    claim(input: { id: string }): Promise<void>
    drop(input: { id: string; reason: string }): Promise<void>
    confirmOpening(input: { id: string }): Promise<void>
    open(input: { id: string }): Promise<void>
    call(input: { id: string }): Promise<void>
    pause(input: { id: string }): Promise<void>
    resume(input: { id: string }): Promise<void>
    skip(input: { id: string }): Promise<void>
    serve(input: { id: string }): Promise<void>
    direct(input: { visitor: string; override: boolean }): Promise<void>
    accept(input: {
      id: string
      declaration?: string
      device: Intake
      expectedVersion: number
    }): Promise<Item>
    reject(input: {
      id: string
      declaration?: string
      reason: RejectionReason
      notes: string
      photo: string
      expectedVersion: number
    }): Promise<void>
    missing(input: { id: string; declaration: string; expectedVersion: number }): Promise<void>
    completeVisitAndCallNext(input: { id: string }): Promise<void>
    finish(input: { id: string }): Promise<void>
    edit(input: {
      id: string
      device: Intake
      reason: string
      expectedVersion: number
    }): Promise<void>
    handover(input: {
      slotId: string
      ids: string[]
      placementConfirmed: boolean
      expectedRevision: number
    }): Promise<Handover>
    cancelHandover(input: { id: string }): Promise<void>
  }
  tech: {
    receive(input: { id: string; reviewedIds: string[] }): Promise<void>
    weigh(input: { id: string; kg: number }): Promise<void>
    repair(input: { id: string; track: Track }): Promise<void>
    wipe(input: { id: string; wipe: DataWipeStatus }): Promise<void>
    close(input: {
      id: string
      recycle: boolean
      wipe: DataWipeStatus
      berInspectionConfirmed?: boolean
      materials?: Materials
    }): Promise<void>
    batch(input: {
      ids: string[]
      recyclerId: string
      recyclerName: string
      reviewConfirmed: boolean
      handoverPhoto: string
    }): Promise<RecyclingBatch>
  }
  staff: {
    payout(input: { amount: number; idempotencyKey: string }): Promise<Payout>
  }
  admin: {
    updateProfile(input: { id: string; name: string; expectedName: string }): Promise<void>
    listReportExports(): Promise<ReportExportRecord[]>
    createReportExport(input: CreateReportExportInput): Promise<ReportExportRecord>
    invite(
      input: { name: string; email: string } & (
        | { role: 'COLLECTOR' | 'TECHNICIAN' }
        | { role: 'ADMIN'; passkey: string }
      ),
    ): Promise<Challenge>
    account(
      input: { id: string } & (
        | { action: 'RESEND_INVITE' | 'REACTIVATE' }
        | { action: 'UNSUSPEND' | 'RESET_STAKE'; reason: string }
        | { action: 'DEACTIVATE' | 'BAN'; reason: string; passkey: string }
      ),
    ): Promise<Challenge | void>
    schedule(
      input: { id: string } & (
        | { action: 'RELEASE' }
        | { action: 'REJECT' | 'CLOSE'; reason: string }
        | { action: 'ASSIGN'; collectorId: string; reason?: string }
      ),
    ): Promise<void>
    reassign(input: {
      ids: string[]
      targetType: 'HANDOVER' | 'ITEM'
      techId: string
      reason: string
    }): Promise<void>
    confirm(input: {
      id: string
      expectedRevision: string
      reviewedIds: string[]
      reviewConfirmed: boolean
    }): Promise<void>
    saveReward(input: { reward: CatalogReward }): Promise<void>
    deleteReward(input: { id: string; expectedVersion: number }): Promise<void>
    settings(input: { settings: Settings }): Promise<void>
  }
}
export type ApiErrorCode =
  | 'ACCOUNT_BANNED'
  | 'CUTOFF_CHANGED'
  | 'PHOTO_VERSION_CONFLICT'
  | 'PASSKEY_INVALID'
  | 'PASSKEY_LOCKED'
  | 'SETTINGS_VERSION_CONFLICT'
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: ApiErrorCode,
    public lockedUntil?: ISO,
    public remainingAttempts?: number,
  ) {
    super(message)
  }
}
