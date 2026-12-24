import { httpApi } from './httpApi'
import { account, activeDbKey, dbKey, loadDb, roster, type Database } from '@/data/mockDb'
import { day, hour, iso, midnight, monday, units } from '@/lib/format'
import { validPhoto } from '@/lib/image'
import {
  categories,
  keys,
  type Account,
  type Device,
  type Intake,
  type Item,
  type Slot,
  type Ticket,
  type Booking,
  type UserRole,
  type DataWipeStatus,
} from '@/types'
import { ApiError, type ApcycleApi } from './contract'
type Sync<T> = {
  [K in keyof T]: T[K] extends (...args: infer P) => Promise<infer R>
    ? (...args: P) => R | Promise<R>
    : Sync<T[K]>
}
function check(
  value: unknown,
  msg = 'This action is no longer available.',
  status = 409,
): asserts value {
  if (!value) throw new ApiError(status, msg)
}
function valid(value: unknown, msg = 'Check the supplied values.') {
  check(value, msg, 422)
}
function find<T extends { id: string }>(list: T[], id?: string) {
  const row = list.find((x) => x.id === id)
  check(row, 'Record not found.', 400)
  return row
}
function device(d: Device): Device {
  valid(
    categories.includes(d.category) &&
      ['SMALL', 'MEDIUM', 'LARGE'].includes(d.sizeTier) &&
      d.model.trim(),
    'Enter category, size and model.',
  )
  return { category: d.category, sizeTier: d.sizeTier, model: d.model.trim() }
}
function intake(d: Intake) {
  valid(
    validPhoto(d.photo) && typeof d.isHazardous === 'boolean',
    'One evidence photo under 500 KB is required.',
  )
  return { ...device(d), isHazardous: d.isHazardous, photo: d.photo }
}
const openItem = (i: Item) => ['INSPECTING', 'UNDER_REPAIR', 'AWAITING_BATCH'].includes(i.status)
const editable = (i: Item) => ['INSPECTING', 'UNDER_REPAIR'].includes(i.status)
const active = (t: Ticket) => !['DONE', 'REMOVED'].includes(t.status)
const positive = (n: number) =>
  Number.isFinite(n) && n > 0 && Number.isSafeInteger(units(n)) && units(n) > 0
const wiped = (w: DataWipeStatus) => ['DATA_WIPED', 'STORAGE_REMOVED', 'NO_STORAGE'].includes(w)
function expiry(date: string) {
  const d = new Date(Date.parse(date) + 8 * hour),
    n = d.getUTCDate()
  d.setUTCDate(1)
  d.setUTCMonth(d.getUTCMonth() + 7)
  d.setUTCDate(0)
  d.setUTCDate(Math.min(n, d.getUTCDate()))
  return d.getTime() - 8 * hour
}
// Mock credentials are local to this browser. Production authentication lives on the server.
async function encodePassword(password: string, salt = crypto.randomUUID() as string) {
  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, [
    'deriveBits',
  ])
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: encoder.encode(salt), iterations: 600000, hash: 'SHA-256' },
    key,
    256,
  )
  return salt + ':' + btoa(String.fromCharCode(...new Uint8Array(bits)))
}
function service(db: Database, now: number) {
  const { accounts, slots, items, handovers, tickets, bookings, settings: s } = db
  const at = iso(now),
    week = monday(now),
    session = sessionStorage.getItem(dbKey) ?? localStorage.getItem(dbKey + '.remember')
  let actor = 'SYSTEM'
  const id = (prefix: string, width = 3) => prefix + '-' + String(++db.serial).padStart(width, '0')
  const log = (action: string, ref: string, detail = '', beneficiary?: string, delta?: number) => {
    db.auditLogs.unshift({ actor, action, ref, detail, beneficiary, delta, at })
  }
  const notify = (userId: string, message: string) => {
    db.notifications.unshift({ userId, message, at, read: false })
  }
  function points(a: Account, n: number, ref: string, eco = false) {
    if (eco) {
      a.ecoPoints += n
      a.lifetimePoints += Math.max(0, n)
    } else a.opsPointsBalance += n
    log((eco ? 'ECO' : 'OPS') + '_POINTS_' + (n < 0 ? 'REDEEMED' : 'AWARDED'), ref, '', a.id, n)
    notify(a.id, (n > 0 ? '+' : '') + n + (eco ? ' Eco' : ' Ops') + ' Points · ' + ref)
  }
  function strike(visitor: string, reason: string, ref: string) {
    const a = find(accounts, visitor)
    a.strikes.push(at)
    a.strikeCount = a.strikes.length
    if (a.strikeCount === 3) a.status = 'SUSPENDED'
    if (a.strikeCount >= 5) a.status = 'BANNED'
    log(reason, ref, visitor)
    notify(visitor, reason + ' · ' + ref)
  }
  function cancelBookings(slot: Slot) {
    for (const b of bookings.filter((b) => b.slotId === slot.id && b.status === 'BOOKED')) {
      b.status = 'CANCELLED'
      notify(
        b.visitor,
        'Atrium Booth A · ' + b.id + ' cancelled due to a roster change. No strike.',
      )
      log('EMAIL_4', b.id, b.visitor)
    }
  }
  function closeSlot(slot: Slot) {
    slot.status = 'TEMPORARILY_CLOSED'
    cancelBookings(slot)
  }
  function tick() {
    for (const a of accounts)
      if (a.role === 'CAMPUS_USER') {
        a.strikes = a.strikes.filter((x) => expiry(x) > now)
        a.strikeCount = a.strikes.length
      }
    const last = Math.max(...slots.map((x) => Date.parse(x.week)))
    for (let w = last + 7 * day; w <= week + 7 * day; w += 7 * day) slots.push(...roster(w))
    for (const slot of slots) {
      const start = Date.parse(slot.start),
        lock = Date.parse(slot.week) - day
      if (now >= lock - 60000 && slot.emptySlotsAtLock === undefined)
        slot.emptySlotsAtLock = slots.filter((x) => x.week === slot.week && !x.collectorId).length
      if (now < lock) continue
      if (slot.status === 'UNCLAIMED') closeSlot(slot)
      if (slot.status === 'DROP_REQUESTED') slot.status = 'CLAIMED'
      if (
        (slot.status === 'CLAIMED' && now > start - hour / 2) ||
        (slot.status === 'OPENING_CONFIRMED' && now > start + hour / 4)
      ) {
        const a = find(accounts, slot.collectorId!)
        slot.missed = true
        closeSlot(slot)
        a.depositStakePts = Math.max(0, a.depositStakePts - s.stakeLoss)
        log('SHIFT_MISSED', slot.id, a.id)
      }
      if (slot.status === 'OPEN' && now >= start + 2 * hour) {
        slot.status = 'COMPLETED'
        const a = find(accounts, slot.collectorId!),
          worked = slots.filter(
            (x) => x.week === slot.week && x.status === 'COMPLETED' && x.collectorId === a.id,
          ).length
        if (worked <= s.cap) points(a, worked === 1 ? s.first : s.extra, slot.id)
        for (const b of bookings.filter((b) => b.slotId === slot.id && b.status === 'BOOKED')) {
          b.status = 'BOOKING_NO_SHOW'
          strike(b.visitor, b.status, b.id)
        }
        for (const t of tickets.filter(
          (t) => t.slotId === slot.id && active(t) && t.status !== 'SERVING',
        ))
          t.status = 'REMOVED'
      }
    }
    for (const w of new Set(slots.map((x) => x.week))) {
      const end = Date.parse(w) + 7 * day - 60000
      if (now < end || db.settled.includes(w)) continue
      db.settled.push(w)
      if (!slots.some((x) => x.week === w && x.emptySlotsAtLock)) continue
      for (const a of accounts.filter(
        (a) =>
          a.role === 'COLLECTOR' &&
          a.status === 'ACTIVE' &&
          end - Date.parse(a.createdAt) >= 28 * day,
      )) {
        const own = slots.filter((x) => x.collectorId === a.id)
        if (
          !own.some((x) => x.week === w && (x.missed || x.status === 'COMPLETED')) &&
          own.filter(
            (x) =>
              x.week < w &&
              Date.parse(x.week) >= Date.parse(w) - 28 * day &&
              x.status === 'COMPLETED',
          ).length < 3
        ) {
          const n = Math.min(s.miss, a.opsPointsBalance)
          a.opsPointsBalance -= n
          log('EMPTY_SLOT_MISS', w, '', a.id, -n)
        }
      }
    }
  }
  const me = accounts.find((a) => a.id === session)
  function allowed(a?: Account) {
    return (
      a &&
      (a.status === 'ACTIVE' ||
        a.status === 'SUSPENDED' ||
        (a.status === 'DEACTIVATED' && ['TECHNICIAN', 'COLLECTOR'].includes(a.role)))
    )
  }
  function guard(group: string, method: string) {
    if (group === 'auth' || group === 'guest') return
    check(me && allowed(me), 'Please sign in again.', 403)
    const roles: Record<string, UserRole[]> = {
      admin: ['ADMIN'],
      collector: ['COLLECTOR'],
      tech: ['TECHNICIAN'],
      staff: ['TECHNICIAN', 'COLLECTOR'],
      campus: ['CAMPUS_USER'],
    }
    check(
      group === 'shared' ||
        (roles[group]?.includes(me.role) && (me.status === 'ACTIVE' || group === 'staff')),
      'Access restricted.',
      403,
    )
    if (me.status !== 'ACTIVE' && method === 'read') throw new ApiError(403, 'Read-only account')
    actor = me.id
  }
  function login(a: Account, remember = false) {
    check(allowed(a), 'Account unavailable.', 403)
    sessionStorage.setItem(dbKey, a.id)
    if (remember) localStorage.setItem(dbKey + '.remember', a.id)
    return a
  }
  function challenge(a: Account) {
    const token = crypto.randomUUID().slice(0, 8)
    db.tokens[a.id] = token
    accounts.push(a)
    log('INVITED', a.id)
    return { email: a.email, demoToken: token }
  }
  const live = () => slots.find((x) => x.status === 'OPEN')
  const code = live()
    ? Math.floor(now / 30000)
        .toString(36)
        .slice(-4)
        .toUpperCase()
    : ''
  function browser() {
    let key = localStorage.getItem(dbKey + '.guest')
    if (!key) {
      key = 'G-' + crypto.randomUUID()
      localStorage.setItem(dbKey + '.guest', key)
    }
    return key
  }
  function join(visitor: string, input: string, direct = false, override = false, opt = false) {
    const slot = live()
    check(
      slot && (direct || opt || code === input.trim().toUpperCase()),
      'Booth closed or code expired.',
    )
    check(
      !tickets.some(
        (t) => t.visitor === visitor && (active(t) || (t.cooldownUntil && t.cooldownUntil > at)),
      ),
      'Already queued or on a five-minute cooldown.',
    )
    const b = bookings.find(
      (b) => b.visitor === visitor && b.slotId === slot.id && b.status === 'BOOKED',
    )
    if (b) b.status = 'JOINED'
    if (
      !b &&
      !opt &&
      !direct &&
      bookings.some(
        (b) => b.slotId === slot.id && b.visitor === visitor && b.status === 'BOOKING_NO_SHOW',
      ) &&
      !tickets.some((t) => t.visitor === visitor && t.slotId === slot.id && !t.bookingId)
    )
      throw new ApiError(409, 'Choose normal queue after a missed booking.')
    const number =
      b?.number ??
      'Q' +
        String(1 + tickets.filter((t) => t.slotId === slot.id && !t.bookingId).length).padStart(
          3,
          '0',
        )
    const t: Ticket = {
      id: id('V'),
      visitor,
      number,
      slotId: slot.id,
      status: direct ? 'SERVING' : 'WAITING',
      bookingId: b?.id,
      skips: 0,
      deadline: null,
      remaining: 60000,
      override: direct && !b && override,
    }
    const first = tickets.findIndex((x) => x.status === 'WAITING' && !x.bookingId)
    if (b && first >= 0) tickets.splice(first, 0, t)
    else tickets.push(t)
    return t
  }
  function ticket(key: string, status: Ticket['status'] = 'CALLED') {
    const t = find(tickets, key)
    check(t.status === status && find(slots, t.slotId).collectorId === actor)
    return t
  }
  function finish(t: Ticket) {
    if (t.bookingId) {
      const b = find(bookings, t.bookingId)
      check(
        b.items.every((i) => i.result),
        'Resolve each declaration first.',
      )
      b.status = 'COMPLETED'
    }
    t.status = 'DONE'
  }
  function resolve(t: Ticket, dec: string | undefined, result: string) {
    if (!t.bookingId) {
      check(!dec && result !== 'MISSING')
      return
    }
    const b = find(bookings, t.bookingId),
      d = find(b.items, dec)
    check(!d.result)
    d.result = result
    if (b.items.every((i) => i.result)) finish(t)
  }
  function workload(a: Account) {
    return (
      handovers.filter((h) => h.assignedTechId === a.id && h.status === 'AWAITING').length +
      items.filter((i) => i.ownerTechId === a.id && openItem(i)).length
    )
  }
  const latest = (a: Account) =>
    handovers
      .filter((h) => h.assignedTechId === a.id && h.confirmedAt)
      .map((h) => h.confirmedAt!)
      .sort()
      .pop() ?? ''
  const techs = () => accounts.filter((a) => a.role === 'TECHNICIAN' && a.status === 'ACTIVE')
  const due = (i: Item) => iso(now + (i.isHazardous ? s.hazardHours : s.normalHours) * hour)
  function owned(key: string) {
    const i = find(items, key)
    check(i.ownerTechId === actor && editable(i))
    return i
  }
  function slotFor(key: string, status: Slot['status']) {
    const x = find(slots, key)
    check(x.status === status && x.collectorId === actor)
    return x
  }
  function assign(x: Slot, a: Account) {
    check(a.role === 'COLLECTOR' && a.status === 'ACTIVE' && x.collectorId !== a.id)
    check(
      slots.filter(
        (y) => y.week === x.week && y.collectorId === a.id && y.status !== 'TEMPORARILY_CLOSED',
      ).length < Math.min(s.cap, Math.floor(a.depositStakePts / 25)),
      'Weekly stake limit reached.',
    )
    x.collectorId = a.id
    x.status = 'CLAIMED'
  }
  const handlers: Sync<ApcycleApi> = {
    auth: {
      session: () => (me && allowed(me) ? me : null),
      recover({ email }) {
        email = email.trim().toLowerCase()
        const a = accounts.find((a) => a.email === email && a.verified)
        if (!a) return { email }
        const token = crypto.randomUUID().slice(0, 8)
        db.resets ??= {}
        db.resets[a.id] = { token, expires: iso(now + hour / 4) }
        return { email, demoToken: token }
      },
      async resetPassword({ email, token, password }) {
        const a = accounts.find((a) => a.email === email.trim().toLowerCase() && a.verified)
        const reset = a && db.resets?.[a.id]
        check(
          a && reset && reset.token === token && reset.expires > at,
          'Invalid or expired code.',
          403,
        )
        valid(password.length >= 8, 'Use at least eight characters.')
        db.credentials[a.id] = await encodePassword(password)
        delete db.resets[a.id]
      },
      async login({ identity, password, remember }) {
        const a = accounts.find((a) =>
          [a.id, a.email].some((v) => v.toLowerCase() === identity.trim().toLowerCase()),
        )
        const saved = a && db.credentials[a.id]
        check(
          a &&
            saved &&
            (saved.includes(':')
              ? await encodePassword(password, saved.split(':')[0])
              : password) === saved,
          'Invalid credentials.',
          403,
        )
        return login(a, remember)
      },
      logout() {
        sessionStorage.removeItem(dbKey)
        localStorage.removeItem(dbKey + '.remember')
      },
      demo: ({ id }) => {
        check(
          ['A01', 'T01', 'T02', 'C01', 'C02', 'TP068419', 'TP068420'].includes(id),
          'Demo accounts only.',
          403,
        )
        return login(find(accounts, id))
      },
      async register({ id, name, email, password }) {
        id = id.trim().toUpperCase()
        email = email.trim().toLowerCase()
        valid(
          /^[A-Z]+\d+$/.test(id) &&
            name.trim() &&
            /^[^@\s]+@(?:mail\.)?apu\.edu\.my$/.test(email) &&
            password.length >= 8,
          'Use an APU ID, APU email and at least eight password characters.',
        )
        check(!accounts.some((a) => a.id === id || a.email === email), 'Account exists.')
        db.credentials[id] = await encodePassword(password)
        return challenge(account(id, name, 'CAMPUS_USER', email, now))
      },
      async activate({ email, token, password }) {
        const a = accounts.find((a) => a.email === email.trim().toLowerCase())
        check(
          a && a.status === 'INVITED' && token && db.tokens[a.id] === token,
          'Invalid verification code.',
          403,
        )
        if (a.role !== 'CAMPUS_USER') {
          valid(password.length >= 8, 'Use at least eight characters.')
          db.credentials[a.id] = await encodePassword(password)
        }
        delete db.tokens[a.id]
        a.status = 'ACTIVE'
        a.verified = true
        return login(a)
      },
    },
    guest: {
      join: ({ code }) => join(browser(), code),
      ticket: () =>
        tickets
          .slice()
          .reverse()
          .find((t) => t.visitor === browser() && t.status !== 'DONE') ?? null,
      leave() {
        const t = tickets.find((t) => t.visitor === browser() && active(t))
        check(t && t.status === 'WAITING')
        t.status = 'DONE'
      },
    },
    shared: {
      dashboard() {
        const admin = me!.role === 'ADMIN',
          campus = me!.role === 'CAMPUS_USER',
          staff = me!.status === 'ACTIVE' && !campus,
          col = staff && me!.role === 'COLLECTOR',
          tech = staff && me!.role === 'TECHNICIAN'
        const ownItems = items.filter(
          (i) =>
            admin ||
            (campus && i.visitor === actor) ||
            (col && i.collectorId === actor) ||
            (tech &&
              (i.ownerTechId === actor ||
                handovers.some((h) => h.id === i.handoverId && h.assignedTechId === actor))),
        )
        return {
          me: me!,
          demoAccounts: accounts
            .filter((a) => ['C01', 'C02', 'T01', 'T02', 'A01', 'TP068419'].includes(a.id))
            .map(({ id, name }) => ({ id, name })),
          accounts: admin ? accounts : [],
          slots: staff||campus?slots.map(slot=>({...slot,
 collectorName:staff?accounts.find(a=>a.id===slot.collectorId)?.name:undefined,
 availablePlaces:5-bookings.filter(b=>b.slotId===slot.id&&b.status!=='CANCELLED').length})):[],
          bookings: bookings.filter(
            (b) =>
              admin ||
              (col && slots.some((x) => x.id === b.slotId && x.collectorId === actor)) ||
              (campus && b.visitor === actor),
          ),
          tickets: tickets.filter(
            (t) =>
              admin ||
              (col && find(slots, t.slotId).collectorId === actor) ||
              (campus && t.visitor === actor),
          ),
          items: campus
            ? ownItems.map((i) => ({
                ...i,
                batchId: null,
                ownerTechId: null,
                parts: [],
                materials: null,
              }))
            : ownItems,
          handovers: handovers.filter(
            (h) =>
              admin || (col && h.collectorId === actor) || (tech && h.assignedTechId === actor),
          ),
          batches: db.batches.filter((b) => admin || (tech && b.techId === actor)),
          rewards: admin || campus ? db.rewards : [],
          pickups: db.pickups.filter((p) => admin || p.visitor === actor),
          auditLogs: db.auditLogs.filter((l) => admin || l.beneficiary === actor),
          settings: admin || tech ? s : { ...s, recyclers: {} },
          notifications: db.notifications.filter((n) => n.userId === actor),
          payouts: db.payouts.filter((p) => admin || p.userId === actor),
          rejections: db.rejections.filter(
            (r) =>
              admin ||
              (col &&
                tickets.some(
                  (t) => t.id === r.ticketId && find(slots, t.slotId).collectorId === actor,
                )),
          ),
          leaderboard: campus
            ? accounts
                .filter((a) => a.role === 'CAMPUS_USER' && a.verified)
                .map(a=>({name:a.name,points:a.lifetimePoints,mine:a.id===actor,
 monthly:db.auditLogs.filter(l=>l.beneficiary===a.id&&l.action==='ECO_POINTS_AWARDED'&&iso(Date.parse(l.at)+8*hour).slice(0,7)===iso(now+8*hour).slice(0,7)).reduce((n,l)=>n+(l.delta??0),0),
 recycledKg:items.filter(i=>i.visitor===a.id&&i.status==='RECYCLED').reduce((n,i)=>n+units(i.actualWeightKg!),0)/100}))
                .sort((a, b) => b.points - a.points)
            : [],
          code: col && live()?.collectorId === actor ? code : '',
        }
      },
      read() {
        db.notifications.forEach((n) => {
          if (n.userId === actor) n.read = true
        })
      },
    },
    campus: {
      updateProfile({name}){valid(name.trim(),'Enter your full name.');me!.name=name.trim();log('PROFILE_UPDATED',actor)},
      book({ slotId, items }) {
        const x = find(slots, slotId)
        check(
          now >= Date.parse(x.week) - day &&
            now < midnight(Date.parse(x.start)) &&
            x.status === 'CLAIMED',
          'Booking window closed.',
        )
        valid(items.length >= 1 && items.length <= 5)
        const booked = bookings.filter((b) => b.slotId === slotId && b.status === 'BOOKED')
        check(
          booked.length < 5 && !booked.some((b) => b.visitor === actor),
          'Already booked or full.',
        )
        const b: Booking = {
          id: id('BK'),
          visitor: actor,
          slotId,
          status: 'BOOKED',
          number: ['B001', 'B002', 'B003', 'B004', 'B005'].find(
            (n) => !booked.some((b) => b.number === n),
          )!,
          items: items.map((d) => ({ ...device(d), id: id('DEC') })),
        }
        bookings.push(b)
        return b
      },
      cancel({ id }) {
        const b = find(bookings, id)
        check(
          b.visitor === actor &&
            b.status === 'BOOKED' &&
            now < midnight(Date.parse(find(slots, b.slotId).start)),
        )
        b.status = 'CANCELLED'
      },
      join: ({ code }) => join(actor, code),
      optIn({ id }) {
        const b = find(bookings, id)
        check(
          b.visitor === actor &&
            b.status === 'BOOKING_NO_SHOW' &&
            live()?.id === b.slotId &&
            !tickets.some((t) => t.visitor === actor && t.slotId === b.slotId && !t.bookingId),
        )
        join(actor, '', false, false, true)
      },
      redeem({ id: key }) {
        const r = find(db.rewards, key)
        check(r.stock > 0 && me!.ecoPoints >= r.cost, 'Insufficient points or stock.')
        const p = {
          id: id('RDM', 5),
          visitor: actor,
          name: r.name,
          cost: r.cost,
          status: 'READY_FOR_PICKUP' as const,
        }
        r.stock--
        points(me!, -r.cost, p.id, true)
        db.pickups.unshift(p)
        return p
      },
    },

    collector: {
      claim({ id }) {
        const x = find(slots, id)
        check(x.status === 'UNCLAIMED' && now < Date.parse(x.week) - day)
        assign(x, me!)
      },
      drop({ id }) {
        const x = slotFor(id, 'CLAIMED')
        check(now < Date.parse(x.week) - day)
        x.status = 'DROP_REQUESTED'
        notify('A01', 'Drop requested · ' + id)
      },
      confirmOpening({ id }) {
        const x = slotFor(id, 'CLAIMED'),
          diff = Date.parse(x.start) - now
        check(
          diff >= hour / 2 && diff <= 2 * hour,
          'Confirm between 120 and 30 minutes before opening.',
        )
        x.status = 'OPENING_CONFIRMED'
      },
      open({ id }) {
        const x = slotFor(id, 'OPENING_CONFIRMED'),
          diff = now - Date.parse(x.start)
        check(diff >= 0 && diff <= hour / 4, 'Open from start time through +15 minutes.')
        x.status = 'OPEN'
      },
      call({ id }) {
        const t = ticket(id, 'WAITING')
        check(
          live()?.id === t.slotId &&
            tickets.find(active) === t &&
            !tickets.some((x) => ['CALLED', 'SERVING'].includes(x.status)),
        )
        t.status = 'CALLED'
        t.deadline = now + 60000
        notify(t.visitor, 'Please approach the counter · ' + t.number)
      },
      pause({ id }) {
        const t = ticket(id)
        check(t.deadline !== null)
        t.remaining = Math.max(0, t.deadline - now)
        t.deadline = null
      },
      resume({ id }) {
        const t = ticket(id)
        check(t.deadline === null)
        t.deadline = now + t.remaining
      },
      skip({ id }) {
        const t = ticket(id)
        check(t.deadline && now >= t.deadline, 'Wait for the countdown.')
        t.skips++
        t.deadline = null
        t.remaining = 60000
        const guest = t.visitor.startsWith('G-')
        if (t.skips >= (t.bookingId ? 3 : guest ? 1 : 2)) {
          t.status = 'REMOVED'
          if (t.bookingId) {
            const b = find(bookings, t.bookingId)
            b.status = 'BOOKING_NO_SHOW'
            strike(t.visitor, b.status, b.id)
          } else {
            t.cooldownUntil = iso(now + 300000)
            if (!guest) strike(t.visitor, 'NORMAL_QUEUE_NO_SHOW', id)
          }
          return
        }
        t.status = 'WAITING'
        tickets.splice(tickets.indexOf(t), 1)
        const waiting = tickets.filter(active),
          n = waiting.findIndex((x) => !x.bookingId)
        if (t.bookingId && n !== -1) {
          let p = n + 1
          while (waiting[p]?.bookingId) p++
          tickets.splice(waiting[p] ? tickets.indexOf(waiting[p]) : tickets.length, 0, t)
        } else tickets.push(t)
      },
      serve({ id }) {
        ticket(id).status = 'SERVING'
      },
      direct({ visitor, override }) {
        check(live()?.collectorId === actor && !tickets.some(active), 'The queue must be empty.')
        if (visitor) {
          const a = find(accounts, visitor.trim().toUpperCase())
          check(
            a.role === 'CAMPUS_USER' && a.status === 'ACTIVE' && a.verified,
            'Verified active campus account required.',
          )
          visitor = a.id
        }
        join(visitor || id('G'), '', true, override)
      },
      accept({ id: key, declaration, device }) {
        const t = ticket(key, 'SERVING')
        check(
          t.override || items.filter((i) => i.ticketId === key).length < 5,
          'Five accepted items per visit.',
        )
        const i: Item = {
          ...intake(device),
          id: id('APC', 6),
          visitor: t.visitor,
          collectorId: actor,
          ticketId: key,
          createdAt: at,
          status: 'RECEIVED',
          handoverId: null,
          ownerTechId: null,
          initialWeightKg: null,
          actualWeightKg: null,
          slaDueAt: null,
          dataWipeStatus: 'PENDING',
          tracks: [],
          batchId: null,
          materials: null,
          parts: [],
          outcome: null,
        }
        resolve(t, declaration, i.id)
        items.push(i)
        log('COL-16', i.id, key)
        notify(t.visitor, 'Received · ' + i.id)
        return i
      },
      reject({ id: key, declaration, reason, notes, photo }) {
        const t = ticket(key, 'SERVING')
        valid(
          reason.trim() && notes.trim() && validPhoto(photo),
          'Provide a reason, notes and photo.',
        )
        const ref = id('REJ', 4)
        resolve(t, declaration, ref)
        db.rejections.push({ id: ref, ticketId: key, reason, notes, photo })
        log('COL-15', ref, reason + ' · ' + notes)
      },
      missing({ id, declaration }) {
        resolve(ticket(id, 'SERVING'), declaration, 'MISSING')
        log('MISSING', declaration)
      },
      finish({ id }) {
        finish(ticket(id, 'SERVING'))
      },
      edit({ id, device, reason }) {
        const i = find(items, id)
        check(i.collectorId === actor && i.status === 'RECEIVED')
        valid(reason.trim(), 'Explain the edit.')
        Object.assign(i, intake(device))
        log('INTAKE_EDITED', id, reason)
      },
      handover({ ids }) {
        valid(ids.length && new Set(ids).size === ids.length)
        const a = techs().sort(
          (a, b) =>
            workload(a) - workload(b) ||
            latest(a).localeCompare(latest(b)) ||
            a.id.localeCompare(b.id),
        )[0]
        check(a, 'No active technician.')
        const h = {
          id: id('HND'),
          collectorId: actor,
          assignedTechId: a.id,
          status: 'AWAITING' as const,
          items: ids,
          submittedAt: at,confirmedAt: null,
        }
        for (const key of ids) {
          const i = find(items, key)
          check(i.collectorId === actor && i.status === 'RECEIVED')
          i.status = 'HANDOVER_SUBMITTED'
          i.handoverId = h.id
        }
        handovers.push(h)
        notify(a.id, 'Handover awaiting receipt · ' + h.id)
        log('HANDOVER_SUBMITTED', h.id)
        return h
      },
      cancelHandover({ id }) {
        const h = find(handovers, id)
        check(h.collectorId === actor && h.status === 'AWAITING')
        h.status = 'CANCELLED'
        for (const key of h.items) {
          const i = find(items, key)
          i.status = 'RECEIVED'
          i.handoverId = null
        }
        log('HANDOVER_CANCELLED', id)
      },
    },
    tech: {
      receive({ id }) {
        const h = find(handovers, id)
        check(h.assignedTechId === actor && h.status === 'AWAITING')
        h.status = 'CONFIRMED'
        h.confirmedAt = at
        for (const key of h.items) {
          const i = find(items, key)
          check(i.handoverId === id && i.status === 'HANDOVER_SUBMITTED')
          i.status = 'INSPECTING'
          i.ownerTechId = actor
          i.slaDueAt = due(i)
          i.initialWeightKg = i.actualWeightKg = null
        }
        log('HANDOVER_CONFIRMED', id)
      },
      weigh({ id, kg }) {
        const i = owned(id)
        valid(positive(kg), 'Weight must be at least 0.01 kg.')
        if (i.initialWeightKg === null) {
          check(i.status === 'INSPECTING')
          i.initialWeightKg = units(kg) / 100
        } else log('WEIGHT_EDITED', id, i.actualWeightKg + ' → ' + units(kg) / 100)
        i.actualWeightKg = units(kg) / 100
      },
      repair({ id, track }) {
        const i = owned(id)
        check(
          !i.isHazardous &&
            i.actualWeightKg &&
            ['SOFTWARE', 'HARDWARE'].includes(track) &&
            !i.tracks.includes(track),
          'Weigh first. Each repair track is available once.',
        )
        i.tracks.push(track)
        i.status = 'UNDER_REPAIR'
        log('REPAIR_STARTED', id, track)
      },
      wipe({ id, wipe }) {
        const i = owned(id)
        check(i.tracks.slice(-1)[0] === 'SOFTWARE')
        valid(wiped(wipe))
        i.dataWipeStatus = wipe
      },
      close({ id, recycle, wipe, parts, materials: m }) {
        const i = owned(id)
        check(i.actualWeightKg, 'Weigh the item first.')
        const repaired = i.status === 'UNDER_REPAIR'
        if (i.isHazardous) valid(recycle && !parts.length)
        else {
          if (i.tracks.slice(-1)[0] !== 'SOFTWARE') i.dataWipeStatus = wipe
          valid(wiped(i.dataWipeStatus), 'Complete the data wipe check.')
        }
        if (recycle) {
          check(m, 'Enter five material weights.', 422)
          let net = units(i.actualWeightKg)
          for (const p of parts) {
            valid(p.name.trim() && positive(p.kg))
            net -= units(p.kg)
            log('SALVAGE_PART_RECORDED', id, p.name + ' · ' + units(p.kg) / 100 + ' kg')
          }
          valid(
            net > 0 &&
              keys.every((k) => Number.isFinite(m[k]) && m[k] >= 0) &&
              keys.reduce((total, k) => total + units(m[k]), 0) === net,
            'Material total must equal the remaining net weight.',
          )
          if (m.otherKg > 0)
            valid(
              m.otherNote?.trim() && m.otherNote.trim().length <= 120,
              'Describe Other in 1–120 characters.',
            )
          for (const k of keys) m[k] = units(m[k]) / 100
          i.materials = m
          i.parts = parts.map((p) => ({ ...p, kg: units(p.kg) / 100 }))
          i.actualWeightKg = net / 100
        } else valid(!parts.length && !m)
        i.outcome = recycle
          ? repaired
            ? 'BER_RECYCLE'
            : 'DIRECT_RECYCLE'
          : repaired
            ? 'REPAIRED_TO_REUSE'
            : 'DIRECT_REUSE'
        i.status = recycle ? 'AWAITING_BATCH' : 'REUSED'
        const index = recycle ? 2 : repaired ? 0 : 1
        points(me!, at <= i.slaDueAt! ? s.tech[index] : 0, id)
        const a = accounts.find((a) => a.id === i.visitor)
        if (a) points(a, s.eco[index], id, true)
        log(i.outcome, id)
      },
      batch({ ids, recyclerId, handoverPhoto }) {
        valid(
          ids.length &&
            new Set(ids).size === ids.length &&
            Object.hasOwnProperty.call(s.recyclers, recyclerId) &&
            validPhoto(handoverPhoto),
          'Select items, recycler and handover photo.',
        )
        const ref = id('RB')
        for (const key of ids) {
          const i = find(items, key)
          check(i.status === 'AWAITING_BATCH' && !i.batchId && i.ownerTechId === actor)
          i.batchId = ref
        }
        const b = {
          id: ref,
          techId: actor,
          items: ids,
          recyclerId,
          handoverPhoto,
          status: 'PENDING_ADMIN' as const,
          receipt: { id: 'RCP-' + ref, stamp: 'PENDING_ADMIN' as const, createdAt: at },
        }
        db.batches.unshift(b)
        log('BATCH_SUBMITTED', ref)
        notify('A01', 'Confirm recycling · ' + ref)
        return b
      },
    },
    staff: {
      payout({ amount }) {
        valid(
          Number.isSafeInteger(amount) && amount > 0 && amount <= me!.opsPointsBalance,
          'Enter a whole amount within your earned balance.',
        )
        const p = { id: id('PAY'), amount, userId: actor, status: 'PAID' as const, at }
        points(me!, -amount, p.id)
        db.payouts.unshift(p)
        return p
      },
    },

    admin: {
      invite({ name, email, role }) {
        email = email.trim().toLowerCase()
        valid(
          name.trim() && /^\S+@\S+\.\S+$/.test(email) && ['COLLECTOR', 'TECHNICIAN'].includes(role),
        )
        check(!accounts.some((a) => a.email === email), 'Email already in use.')
        return challenge(account(id(role === 'COLLECTOR' ? 'C' : 'T'), name, role, email, now))
      },
      account({ id, action }) {
        const a = find(accounts, id)
        if (action === 'UNSUSPEND') {
          check(a.status === 'SUSPENDED' && a.role === 'CAMPUS_USER')
          a.status = 'ACTIVE'
        } else {
          check(['TECHNICIAN', 'COLLECTOR'].includes(a.role))
          if (action === 'RESET') {
            check(a.role === 'COLLECTOR' && a.depositStakePts < 25)
            a.depositStakePts = 75
          } else if (action === 'REVOKE') {
            check(a.status === 'INVITED')
            accounts.splice(accounts.indexOf(a), 1)
            delete db.tokens[id]
          } else if (action === 'REACTIVATE') {
            check(a.status === 'DEACTIVATED')
            a.status = 'ACTIVE'
          } else {
            check(action === 'DEACTIVATE' && a.status === 'ACTIVE')
            if (a.role === 'TECHNICIAN') {
              check(techs().length > 1, 'Keep one active technician.')
              check(!items.some((i) => i.ownerTechId === id && openItem(i)), 'Reassign open items.')
              check(
                !db.batches.some((b) => b.techId === id && b.status === 'PENDING_ADMIN'),
                'Confirm pending batches.',
              )
            } else
              check(
                !slots.some(
                  (x) =>
                    x.collectorId === id && !['COMPLETED', 'TEMPORARILY_CLOSED'].includes(x.status),
                ),
                'Resolve claimed duties.',
              )
            check(
              !handovers.some(
                (h) => h.status === 'AWAITING' && [h.collectorId, h.assignedTechId].includes(id),
              ),
              'Resolve awaiting handovers.',
            )
            a.status = 'DEACTIVATED'
          }
        }
        log(action === 'REACTIVATE' ? 'ACCOUNT_REACTIVATED' : 'ACCOUNT_' + action, id)
      },
      schedule({ id, action, collectorId }) {
        const x = find(slots, id),
          locked = now >= Date.parse(x.week) - day
        check(
          at < x.start &&
            (!locked
              ? x.status === 'DROP_REQUESTED'
              : ['CLAIMED', 'OPENING_CONFIRMED', 'TEMPORARILY_CLOSED'].includes(x.status)),
        )
        if (action === 'REJECT' && !locked) x.status = 'CLAIMED'
        else if (action === 'RELEASE' && !locked) {
          x.status = 'UNCLAIMED'
          x.collectorId = null
        } else if (action === 'CLOSE' && locked) closeSlot(x)
        else {
          check(action === 'ASSIGN')
          assign(x, find(accounts, collectorId))
          if (locked) {
            cancelBookings(x)
            if (Date.parse(x.start) - now < hour / 2) x.status = 'OPENING_CONFIRMED'
          }
        }
        log('SCHEDULE_' + action, id, collectorId)
      },
      reassign({ id, techId }) {
        find(techs(), techId)
        const h = handovers.find((h) => h.id === id)
        if (h) {
          check(h.status === 'AWAITING' && h.assignedTechId !== techId)
          h.assignedTechId = techId
        } else {
          const i = find(items, id)
          check(i.ownerTechId !== techId && openItem(i) && !i.batchId)
          i.ownerTechId = techId
          if (editable(i)) i.slaDueAt = due(i)
        }
        log('REASSIGNED', id, techId)
        notify(techId, 'Assigned · ' + id)
      },
      confirm({ id }) {
        const b = find(db.batches, id)
        check(b.techId !== actor && b.status === 'PENDING_ADMIN')
        for (const key of b.items) {
          const i = find(items, key)
          check(i.batchId === id && i.status === 'AWAITING_BATCH')
          i.status = 'RECYCLED'
          notify(i.visitor, 'Recycled · ' + i.id)
        }
        b.status = b.receipt.stamp = 'CONFIRMED'
        log('BATCH_CONFIRMED', id)
      },
      saveReward({ reward: r }) {
        valid(
          r.name.trim() &&
            Number.isSafeInteger(r.cost) &&
            r.cost > 0 &&
            Number.isSafeInteger(r.stock) &&
            r.stock >= 0,
        )
        if (r.id) Object.assign(find(db.rewards, r.id), r)
        else db.rewards.push({ ...r, id: id('RW') })
      },
      deleteReward({ id }) {
        db.rewards.splice(db.rewards.indexOf(find(db.rewards, id)), 1)
        log('REWARD_DELETED', id)
      },
      pickup({ id }) {
        const p = find(db.pickups, id.trim().toUpperCase())
        check(p.status === 'READY_FOR_PICKUP')
        p.status = 'COLLECTED'
        log('COLLECTED', p.id)
        notify(p.visitor, 'Collected · ' + p.name)
      },
      settings({ settings: v }) {
        valid(
          v.tech.length === 3 &&
            v.eco.length === 3 &&
            [
              v.first,
              v.extra,
              v.cap,
              v.stakeLoss,
              v.miss,
              v.normalHours,
              v.hazardHours,
              ...v.tech,
              ...v.eco,
            ].every((n) => Number.isSafeInteger(n) && n >= 0) &&
            v.normalHours &&
            v.hazardHours &&
            v.cap >= 1 &&
            v.cap <= 3 &&
            Object.keys(v.recyclers).length === 4 &&
            Object.keys(s.recyclers).every((k) => v.recyclers[k]?.trim()),
        )
        db.settings = v
        log('SETTINGS_UPDATED', 'system_settings')
      },
    },
  }
  return { handlers, tick, guard }
}
// Re-read inside the lock. A failing command never persists a partial mutation.
function bind(): ApcycleApi {
  const groups: Record<string, Record<string, unknown>> = {}
  for (const [group, methods] of Object.entries(httpApi)) {
    const target = (groups[group] = {} as Record<string, unknown>)
    for (const method of Object.keys(methods))
      target[method] = async (input: unknown) => {
        const execute = async () => {
          const now = Date.now(),
            db = loadDb(now),
            ctx = service(db, now)
          ctx.tick()
          ctx.guard(group, method)
          const fn = (
            ctx.handlers[group as keyof ApcycleApi] as unknown as Record<
              string,
              (v: unknown) => unknown
            >
          )[method]
          const result = await fn(structuredClone(input))
          const raw = JSON.stringify(db)
          const targetKey = activeDbKey()
          if (localStorage.getItem(targetKey) !== raw) {
            try {
              localStorage.setItem(targetKey, raw)
            } catch (e) {
              if (e instanceof DOMException && e.name === 'QuotaExceededError')
                throw new ApiError(409, 'Browser storage is full. Try a smaller evidence photo.')
              throw e
            }
          }
          return structuredClone(result)
        }
        return globalThis.navigator?.locks ? navigator.locks.request(dbKey, execute) : execute()
      }
  }
  return groups as unknown as ApcycleApi
}
export const mockApi = bind()
