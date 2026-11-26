export type CollectorPage = 'Live Queue' | 'Receive Items' | 'Handover' | 'History'

export type ReceiveStep = 'identify' | 'form' | 'success'

export type ReceiveRow = { id: number; category: string; quantity: number; note: string }
