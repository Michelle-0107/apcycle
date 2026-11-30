export type CollectorPage = 'Live Queue' | 'Receive Items' | 'Handover' | 'History'

export type ReceiveStep = 'form' | 'success'

export type ReceiveRow = { id: number; category: string; quantity: number; note: string }

export type BoothStatus = 'Open' | 'Paused' | 'Closed'

export type QueuePerson = { name: string; id: string; joined: string; waited: string; role: string; tier: string; anonymous?: boolean }
