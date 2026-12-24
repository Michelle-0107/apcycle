import type {
  Account,
  Device,
  Intake,
  Track,
  DataWipeStatus,
  Part,
  Materials,
  CatalogReward,
  Settings,
  Dashboard,
  Ticket,
  Booking,
  Item,
  Handover,
  RecyclingBatch,
  Pickup,
} from '@/types'
export interface Challenge {
  email: string
  demoToken?: string
}
export interface ApcycleApi {
  auth: {
    recover(input: { email: string }): Promise<Challenge>
    resetPassword(input: { email: string; token: string; password: string }): Promise<void>
    login(input: { identity: string; password: string; remember?: boolean }): Promise<Account>
    register(input: {
      id: string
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
    join(input: { code: string }): Promise<Ticket>
    ticket(): Promise<Ticket | null>
    leave(): Promise<void>
  }
  shared: {
    dashboard(): Promise<Dashboard>
    read(): Promise<void>
  }
  campus: {
    updateProfile(input:{name:string}):Promise<void>
    book(input: { slotId: string; items: Device[] }): Promise<Booking>
    cancel(input: { id: string }): Promise<void>
    join(input: { code: string }): Promise<Ticket>
    optIn(input: { id: string }): Promise<void>
    redeem(input: { id: string }): Promise<Pickup>
  }
  collector: {
    claim(input: { id: string }): Promise<void>
    drop(input: { id: string }): Promise<void>
    confirmOpening(input: { id: string }): Promise<void>
    open(input: { id: string }): Promise<void>
    call(input: { id: string }): Promise<void>
    pause(input: { id: string }): Promise<void>
    resume(input: { id: string }): Promise<void>
    skip(input: { id: string }): Promise<void>
    serve(input: { id: string }): Promise<void>
    direct(input: { visitor: string; override: boolean }): Promise<void>
    accept(input: { id: string; declaration?: string; device: Intake }): Promise<Item>
    reject(input: {
      id: string
      declaration?: string
      reason: string
      notes: string
      photo: string
    }): Promise<void>
    missing(input: { id: string; declaration: string }): Promise<void>
    finish(input: { id: string }): Promise<void>
    edit(input: { id: string; device: Intake; reason: string }): Promise<void>
    handover(input: { ids: string[] }): Promise<Handover>
    cancelHandover(input: { id: string }): Promise<void>
  }
  tech: {
    receive(input: { id: string }): Promise<void>
    weigh(input: { id: string; kg: number }): Promise<void>
    repair(input: { id: string; track: Track }): Promise<void>
    wipe(input: { id: string; wipe: DataWipeStatus }): Promise<void>
    close(input: {
      id: string
      recycle: boolean
      wipe: DataWipeStatus
      parts: Part[]
      materials?: Materials
    }): Promise<void>
    batch(input: {
      ids: string[]
      recyclerId: string
      handoverPhoto: string
    }): Promise<RecyclingBatch>
  }
  staff: {
    payout(input: { amount: number }): Promise<Dashboard['payouts'][number]>
  }
  admin: {
    invite(input: {
      name: string
      email: string
      role: 'COLLECTOR' | 'TECHNICIAN'
    }): Promise<Challenge>
    account(input: {
      id: string
      action: 'REVOKE' | 'REACTIVATE' | 'DEACTIVATE' | 'RESET' | 'UNSUSPEND'
    }): Promise<void>
    schedule(input: {
      id: string
      action: 'REJECT' | 'RELEASE' | 'ASSIGN' | 'CLOSE'
      collectorId?: string
    }): Promise<void>
    reassign(input: { id: string; techId: string }): Promise<void>
    confirm(input: { id: string }): Promise<void>
    saveReward(input: { reward: CatalogReward }): Promise<void>
    deleteReward(input: { id: string }): Promise<void>
    pickup(input: { id: string }): Promise<void>
    settings(input: { settings: Settings }): Promise<void>
  }
}
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}
