import { hour, kg, myt } from '@/lib/format'
import type { AppNotification, Dashboard } from '@/types'
import { humanizeUiEnums } from './formatLabels'

export function shiftWindow(start: string) {
  return `${myt(start)}–${myt(Date.parse(start) + 2 * hour).slice(-5)} MYT`
}

function ticketLabel(id: string, data: Dashboard) {
  const ticket = data.tickets.find(t => t.id === id)
  if (!ticket) return ''
  const slot = data.slots.find(s => s.id === ticket.slotId)
  return [`Ticket ${ticket.ticketCode || ticket.number}`, slot && shiftWindow(slot.start)].filter(Boolean).join(' · ')
}

export function strikeReference(ref: string | undefined, data: Dashboard) {
  if (!ref) return ''
  const label = /^BKG-\d{4}-\d+$/.test(ref) ? ref : ticketLabel(ref, data)
  return label ? ` · ${label}` : ''
}

// Visit keys can occur inside legacy messages as well as structured audit fields.
export function displayText(text: string, data?: Dashboard) {
  return humanizeUiEnums(text.replace(
    /\b(?:[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}|VIS-\d+|[ACT]0\d|(?:TP|SF)\d{6})\b/gi,
    id => (data && ticketLabel(id, data)) || 'Unavailable',
  ))
}

export function notificationMessage(n: AppNotification, data: Dashboard) {
  const ref = n.refId
  const message = displayText(n.message, data)
  if (!ref) return message
  const withContext = (...parts: (string | undefined)[]) =>
    [message, ...parts.filter(part => part && !message.includes(part))].join(' · ')
  if (n.kind === 'BOOKING_CONFIRMED' || n.kind === 'BOOKING_RESCHEDULED' || n.kind === 'BOOKING_CANCELLED') {
    const booking = data.bookings.find(b => b.id === ref)
    if (!booking) return message
    const slot = data.slots.find(s => s.id === booking.slotId)
    return withContext(booking.id, slot && `Booking time · ${shiftWindow(slot.start)}`,
      `${booking.items.length} item${booking.items.length === 1 ? '' : 's'}`)
  }
  if (n.kind === 'ITEM_RECEIVED' || n.kind === 'ITEM_RECYCLED' || n.kind === 'POINTS_AWARDED') {
    return withContext(data.items.find(i => i.id === ref)?.model)
  }
  if (data.me.role === 'CAMPUS_USER' || data.me.status !== 'ACTIVE') return message
  if (n.kind === 'HANDOVER_AWAITING' || n.kind === 'HANDOVER_CONFIRMED') {
    const h = data.handovers.find(row => row.id === ref)
    if (!h) return message
    const count = h.itemCount ?? h.items.length
    const slot = data.slots.find(s => s.id === h.slotId)
    return withContext(h.id, `${count} item${count === 1 ? '' : 's'}`, slot && shiftWindow(slot.start))
  }
  if (n.kind === 'BATCH_PENDING_ADMIN' || n.kind === 'BATCH_CONFIRMED') {
    const batch = data.batches.find(b => b.id === ref)
    if (!batch) return message
    const count = batch.itemSnapshots?.length
    return withContext(batch.id, batch.recyclerSnapshot?.name,
      count === undefined ? undefined : `${count} item${count === 1 ? '' : 's'}`, kg(batch.totalWeightKg))
  }
  if (['DROP_REQUESTED', 'DROP_DECISION', 'SLOT_ASSIGNED', 'BOOTH_CLOSED_ALERT'].includes(n.kind)) {
    const slot = data.slots.find(s => s.id === ref)
    if (slot) return withContext(slot.id, shiftWindow(slot.start),
      n.kind === 'DROP_REQUESTED' && slot.status === 'PENDING_DROP' ? slot.collectorName : undefined)
  }
  return message
}
