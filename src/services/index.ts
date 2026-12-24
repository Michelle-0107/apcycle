import { httpApi } from './httpApi'
import { mockApi } from './mockApi'
export { watchQueue } from './httpApi'
export type { QueueSubscription, QueueTicket, Evidence, Challenge } from './contract'
export const mockMode = import.meta.env.VITE_DATA_MODE !== 'api'
export const api = mockMode ? mockApi : httpApi
