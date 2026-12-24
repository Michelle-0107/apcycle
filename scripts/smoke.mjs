import { createServer } from 'vite'
import assert from 'node:assert/strict'
const mode = process.env.VITE_DATA_MODE ?? 'mock'
const server = await createServer({
  define: { 'import.meta.env.VITE_DATA_MODE': JSON.stringify(mode) },
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
class MemoryStorage extends Map {
  get length() {
    return this.size
  }
  key(index) {
    return [...this.keys()][index] ?? null
  }
  getItem(k) {
    return this.get(k) ?? null
  }
  setItem(k, v) {
    this.set(k, v)
  }
  removeItem(k) {
    this.delete(k)
  }
}
globalThis.localStorage = new MemoryStorage()
globalThis.sessionStorage = new MemoryStorage()
const originalFetch = globalThis.fetch
const original = Date.now
let clock = Date.parse('2026-12-20T10:00:00+08:00')
Date.now = () => clock
try {
  const { api, mockMode } = await server.ssrLoadModule('/src/services/index.ts')
  assert.equal(mockMode, mode !== 'api')
  if (!mockMode) {
    const { httpApi } = await server.ssrLoadModule('/src/services/httpApi.ts')
    assert.equal(api, httpApi)
    let calls = 0
    let expected = ''
    const file = new Blob([new Uint8Array([255, 216, 255])], { type: 'image/jpeg' })
    const url = 'https://evidence.example/collector/photo'
    globalThis.fetch = async (input, options) => {
      const path = String(input)
      assert.equal(options.credentials, 'include')
      calls++
      assert.equal(
        options.method,
        ['auth/session', 'guest/ticket', 'shared/dashboard', 'collector/getPendingPhoto'].includes(
          expected,
        )
          ? 'GET'
          : 'POST',
      )
      if (expected === 'shared/uploadEvidence') {
        assert.equal(path, '/v3/uploads/evidence')
        assert.equal(options.headers, undefined)
        assert.ok(options.body instanceof FormData)
        assert.deepEqual([...options.body.keys()], ['file'])
        const part = options.body.get('file')
        assert.ok(part instanceof Blob)
        assert.equal(part.size, file.size)
        return Response.json({
          key: 'collector/photo',
          url: 'https://evidence.example/collector/photo',
        })
      }
      assert.equal(
        path,
        '/api/v3/' + expected + (expected === 'collector/getPendingPhoto' ? '?formId=x' : ''),
      )
      if (options.method === 'GET') assert.equal(options.body, undefined)
      return new Response(null, { status: 204 })
    }
    for (const [g, methods] of Object.entries(api))
      for (const [m, fn] of Object.entries(methods)) {
        if (g === 'auth' && m === 'demo') await assert.rejects(fn(), { status: 403 })
        else {
          expected = g + '/' + m
          const result = await fn(
            m === 'uploadEvidence'
              ? file
              : m === 'getPendingPhoto'
                ? { formId: 'x' }
                : { photo: url, device: { photo: url }, handoverPhoto: url },
          )
          if (m === 'uploadEvidence') assert.equal(result.url, url)
          else assert.equal(result, undefined)
        }
      }
    assert.equal(localStorage.length, 0)
    console.log(calls + ' HTTP methods dispatched without mock access')
    globalThis.fetch = async () => Response.json({ key: '../bad', url: 'javascript:bad' })
    await assert.rejects(api.shared.uploadEvidence(file), { status: 502 })
    await assert.rejects(api.shared.uploadEvidence(new Blob(['bad'])), { status: 422 })
    for (const method of [
      api.collector.accept,
      api.collector.edit,
      api.collector.reject,
      api.collector.uploadPendingPhoto,
      api.tech.batch,
    ]) {
      const raw = 'data:image/png;base64,AAAA'
      await assert.rejects(method({ photo: raw, device: { photo: raw }, handoverPhoto: raw }), {
        status: 422,
      })
    }
    globalThis.fetch = async () =>
      Response.json({ message: 'Blocked', code: 'ACCOUNT_BANNED' }, { status: 403 })
    await assert.rejects(api.auth.login({}), { status: 403, code: 'ACCOUNT_BANNED' })
    globalThis.fetch = async () =>
      Response.json({ email: 'admin@example.org', demoToken: 'secret' })
    assert.deepEqual(await api.admin.account({ action: 'RESEND_INVITE' }), {
      email: 'admin@example.org',
    })
  } else {
    const {
      emptySeed,
      seed,
      activeDbKey,
      dbKey,
      demoPhoto: photo,
      expiry,
    } = await server.ssrLoadModule('/src/data/mockDb.ts')
    const { hour, day, iso, claimLimit } = await server.ssrLoadModule('/src/lib/format.ts')
    const { getRoleScenarios } = await server.ssrLoadModule('/src/data/demoScenarios.ts')
    const { auth, collector: c, campus: u, guest: g, admin: a, tech: t, staff, shared } = api
    const get = shared.dashboard,
      user = 'TP068419',
      other = 'TP068420',
      mon = Date.parse('2026-12-21T00:00:00+08:00'),
      start = mon + 9 * hour
    const device = {
      category: 'Laptop',
      sizeTier: 'LARGE',
      model: 'Test',
      photo,
      isHazardous: false,
    }
    const rejection = { reason: 'Cardboard / paper box', notes: 'Box', photo }
    const mat = {
      metalsKg: 1,
      plasticsKg: 0,
      pcbKg: 0,
      batteriesKg: 0,
      otherKg: 0.25,
      otherNote: 'glass',
    }
    const login = (id) => auth.demo({ id })
    const save = (db) => localStorage.setItem(activeDbKey(), JSON.stringify(db))
    const read = () => JSON.parse(localStorage.getItem(activeDbKey()))
    const actor = (id) => sessionStorage.setItem(dbKey, id)
    const fail = (p, status = 409) => assert.rejects(p, { status })
    let slot,
      second,
      count = 0
    function setup(id = 'C01', time = start) {
      localStorage.clear()
      sessionStorage.clear()
      clock = time
      const db = emptySeed(mon)
      ;[slot, second] = db.slots
      for (const x of [slot, second]) {
        x.collectorId = 'C01'
        x.status = 'CLAIMED'
      }
      if (time >= start) slot.status = 'OPEN'
      actor(id)
      save(db)
      return db
    }
    async function test(name, run) {
      await run()
      console.log(++count, name)
    }
    const book = () => u.book({ slotId: slot.id, items: [device], ownershipConfirmed: true })
    const next = async () => {
      const { id } = read().tickets.find((x) => ['WAITING', 'SKIPPED'].includes(x.status))
      await c.call({ id })
      return { id }
    }
    const skip = async () => {
      const x = await next()
      clock += 60000
      await c.skip(x)
    }
    await test('MYT cutoff for booking, reschedule and cancellation', async () => {
      setup(user, mon - 61000)
      let { id } = await book()
      await u.reschedule({ id, slotId: second.id })
      await u.cancel({ id, expectedLate: false })
      assert.equal((await get()).me.strikeCount, 0)
      ;({ id } = await book())
      clock += 1000
      await fail(u.reschedule({ id, slotId: second.id }))
      await assert.rejects(u.cancel({ id, expectedLate: false }), { code: 'CUTOFF_CHANGED' })
      assert.equal((await get()).me.strikeCount, 0)
      await u.cancel({ id, expectedLate: true })
      assert.equal((await get()).me.strikeCount, 1)
      await fail(book())
    })
    async function priority() {
      setup(user, mon - 2 * hour)
      await book()
      actor(other)
      await book()
      actor('C01')
      clock = start - hour
      await c.confirmOpening(slot)
      clock = start
      await c.open(slot)
      const { code } = await get()
      await g.join({ code })
      localStorage.removeItem(dbKey + '.guest')
      await g.join({ code })
    }
    await test('Priority rotation behind N1, anonymous board', async () => {
      await priority()
      await skip()
      await skip()
      assert.deepEqual((await g.ticket()).queueBoard, {
        nowCalling: null,
        position: 4,
        upNext: ['Q001', 'B001', 'B002', 'Q002'],
      })
      actor(user)
      assert.equal((await get()).tickets.length, 1)
      assert.equal((await get()).queueBoard.position, 2)
    })
    await test('Priority third skip and normal opt-in', async () => {
      await priority()
      const db = read()
      db.tickets = db.tickets.slice(0, 1)
      save(db)
      await skip()
      await skip()
      await skip()
      actor(user)
      assert.equal((await get()).me.strikeCount, 1)
      await u.optIn({ id: db.bookings[0].id })
      assert.equal(read().tickets.at(-1).ticketCode, 'Q001')
    })
    await test('Priority explicit completion + atomic call', async () => {
      await priority()
      const x = await next()
      await c.serve(x)
      await fail(c.completeVisitAndCallNext(x))
      await c.missing({ ...x, declaration: 'DEC-001' })
      assert.equal(read().tickets[0].status, 'SERVING')
      await fail(c.finish(x))
      await c.completeVisitAndCallNext(x)
      assert.deepEqual(
        read()
          .tickets.slice(0, 2)
          .map((x) => x.status),
        ['COMPLETED', 'CALLED'],
      )
    })
    await test('Guest 60s pause, eviction and exact 5min expiry', async () => {
      setup()
      await g.join({ code: (await get()).code })
      const x = await next()
      clock += 30000
      await c.pause(slot)
      clock += hour
      await c.resume(slot)
      await fail(c.skip(x))
      clock += 30000
      await c.skip(x)
      clock += 299999
      assert.equal((await g.ticket()).status, 'EVICTED')
      await fail(g.join({ code: (await get()).code }))
      clock++
      assert.equal(await g.ticket(), null)
      await g.join({ code: (await get()).code })
    })
    await test('Registered second skip, cooldown + strike', async () => {
      setup()
      const { code } = await get()
      actor(user)
      await u.join({ code })
      actor('C01')
      await skip()
      await skip()
      clock += 299999
      let fresh = (await get()).code
      actor(user)
      await fail(u.join({ code: fresh }))
      assert.equal((await get()).me.strikeCount, 1)
      clock++
      actor('C01')
      fresh = (await get()).code
      actor(user)
      await u.join({ code: fresh })
    })
    const direct = async (visitor = user, override = false) => {
      await c.direct({ visitor, override })
      return { id: read().tickets.at(-1).id }
    }
    await test('5 combined submissions, rejection privacy and direct override', async () => {
      setup()
      let x = await direct()
      for (let j = 0; j < 4; j++) await c.accept({ ...x, device, expectedVersion: j })
      await c.reject({ ...x, ...rejection, expectedVersion: 4 })
      assert.equal(read().tickets[0].status, 'SERVING')
      await fail(c.accept({ ...x, device, expectedVersion: 5 }))
      await fail(c.reject({ ...x, ...rejection, expectedVersion: 5 }))
      await c.finish(x)
      actor(other)
      assert.equal((await get()).rejections.length, 0)
      actor(user)
      assert.equal((await get()).rejections.length, 1)
      actor('C01')
      x = await direct('', true)
      for (let j = 0; j < 6; j++) await c.reject({ ...x, ...rejection, expectedVersion: j })
      await c.finish(x)
    })
    await test('Q001 reused in another slot, distinct visit keys', async () => {
      setup()
      const x = await direct()
      await c.accept({ ...x, device, expectedVersion: 0 })
      await c.finish(x)
      clock = Date.parse(second.start) - hour
      await c.confirmOpening(second)
      clock += hour
      await c.open(second)
      const y = await direct()
      await c.accept({ ...y, device, expectedVersion: 0 })
      assert.notEqual(x.id, y.id)
      assert.deepEqual(
        read().tickets.map((t) => t.ticketCode),
        ['Q001', 'Q001'],
      )
      assert.deepEqual(
        read().items.map((i) => i.ticketId),
        [x.id, y.id],
      )
    })
    await test('Pending evidence TTL and submission cleanup', async () => {
      setup()
      const file = new Blob([Buffer.from(photo.split(',')[1], 'base64')], { type: 'image/png' })
      const { url } = await shared.uploadEvidence(file)
      const { id: formId } = await direct()
      const upload = (expectedVersion) =>
        c.uploadPendingPhoto({ formId, photo: url, expectedVersion })
      await upload(0)
      await fail(upload(0))
      actor('C02')
      await fail(c.getPendingPhoto({ formId }))
      actor('C01')
      await fail(c.reject({ id: formId, ...rejection, expectedVersion: 0 }))
      await c.reject({ id: formId, ...rejection, expectedVersion: 1 })
      assert.deepEqual((await c.getPendingPhoto({ formId })).url, null)
      await fail(upload(1))
      await upload(2)
      await fail(c.clearPendingPhoto({ formId, expectedVersion: 2 }))
      await c.clearPendingPhoto({ formId, expectedVersion: 3 })
      await fail(upload(3))
      await upload(4)
      clock += day - 1
      assert.equal((await c.getPendingPhoto({ formId })).url, url)
      clock++
      assert.equal((await c.getPendingPhoto({ formId })).url, null)
      await fail(upload(5))
    })
    await test('Least loaded by item count, cancel then receive excluded', async () => {
      setup()
      const x = await direct('', true)
      const hand = async (n) => {
        const ids = []
        while (n--)
          ids.push((await c.accept({ ...x, device, expectedVersion: read().items.length })).id)
        return c.handover({ ids })
      }
      assert.equal((await hand(3)).assignedTechId, 'T01')
      assert.equal((await hand(1)).assignedTechId, 'T02')
      const h = await hand(1)
      assert.equal(h.assignedTechId, 'T02')
      await c.cancelHandover(h)
      actor('T02')
      await fail(t.receive(h))
    })
    await test('Stake replenishment before balance + fixed claim limit', async () => {
      const db = setup()
      const col = db.accounts.find((x) => x.id === 'C01')
      col.depositStakePts = 50
      save(db)
      clock += 2 * hour
      const d = await get()
      assert.deepEqual([d.me.depositStakePts, d.me.opsPointsBalance], [75, 5])
      assert.deepEqual(
        d.opsLedger.map((l) => l.amount),
        [5, 25],
      )
      assert.deepEqual([0, 24, 25, 50, 75, 100].map(claimLimit), [0, 0, 1, 2, 3, 3])
    })
    await test('T-30 and T+15 automatic closure, mail and audit', async () => {
      for (const confirmed of [false, true]) {
        setup(user, mon - 2 * hour)
        await book()
        actor('C01')
        if (confirmed) {
          clock = start - hour
          await c.confirmOpening(slot)
        }
        clock = start + (confirmed ? hour / 4 : -hour / 2) - 1
        assert.equal((await get()).me.depositStakePts, 75)
        clock++
        assert.equal((await get()).me.depositStakePts, 50)
        actor('A01')
        const d = await get()
        assert.ok(d.notifications.length)
        for (const event of ['NO_SHOW', 'BOOTH_AUTO_CLOSED'])
          assert.ok(d.auditLogs.some((l) => l.action === event))
        assert.equal(read().emails[0].purpose, 'URGENT_BOOTH_CLOSURE')
        actor(user)
        assert.equal((await get()).me.strikeCount, 0)
      }
    })
    await test('Weekly miss requires all five conditions and settles once', async () => {
      for (const except of ['none', 'full', 'young', 'missed', 'worked', 'prior']) {
        const db = setup()
        clock = mon + 7 * day - 60000
        const col = db.accounts.find((x) => x.id === 'C01')
        col.createdAt = iso(clock - 28 * day + (except === 'young' ? 1 : 0))
        col.opsPointsBalance = 15
        db.slots = db.slots.slice(0, 1)
        Object.assign(slot, {
          emptySlotsAtLock: except === 'full' ? 0 : 1,
          status: except === 'worked' ? 'COMPLETED' : 'TEMPORARILY_CLOSED',
          missed: except === 'missed',
        })
        if (except === 'prior')
          for (let j = 1; j <= 3; j++)
            db.slots.push({
              ...slot,
              id: 'past' + j,
              status: 'COMPLETED',
              week: iso(mon - j * 7 * day),
              emptySlotsAtLock: 0,
            })
        save(db)
        await get()
        assert.equal((await get()).me.opsPointsBalance, except === 'none' ? 5 : 15, except)
      }
    })
    await test('Strikes 3/4 freeze, mandatory note, fifth permanent ban', async () => {
      const db = setup(user)
      const person = db.accounts.find((a) => a.id === user)
      person.strikes = [1, 2].map((n) => ({
        id: String(n),
        at: iso(clock),
        reason: 'BOOKING_NO_SHOW',
      }))
      person.strikeCount = 2
      save(db)
      for (let n = 3; n <= 5; n++) {
        actor('C01')
        const { code } = await get()
        actor(user)
        await u.join({ code })
        actor('C01')
        await skip()
        await skip()
        const p = read().accounts.find((a) => a.id === user)
        assert.equal(p.strikeCount, n)
        if (n === 5) break
        assert.equal(p.status, 'SUSPENDED')
        assert.equal(p.strikesExpireAt, null)
        actor(user)
        assert.equal((await get()).me.status, 'SUSPENDED')
        await fail(u.join({ code }), 403)
        await fail(shared.read(), 403)
        actor('A01')
        const cmd = { id: user, action: 'UNSUSPEND' }
        await fail(a.account({ ...cmd, reason: ' ' }), 422)
        await a.account({ ...cmd, reason: 'Reviewed' })
        assert.equal((await login(user)).strikesExpireAt, iso(expiry(iso(clock))))
        clock += 300000
      }
      clock += 365 * day
      await assert.rejects(auth.login({ identity: user, password: 'password123' }), {
        code: 'ACCOUNT_BANNED',
      })
    })
    async function receive(visitor = user) {
      setup()
      const x = await direct(visitor)
      const { id } = await c.accept({ ...x, device, expectedVersion: 0 })
      await c.finish(x)
      const h = await c.handover({ ids: [id] })
      actor(h.assignedTechId)
      await t.receive(h)
      return { id }
    }
    const reuse = { recycle: false, wipe: 'NO_STORAGE' }
    await test('Weight precision, first entry, edit and scoped audit', async () => {
      const x = await receive()
      for (const kg of [-0.001, 0, 0.011, NaN]) await fail(t.weigh({ ...x, kg }), 422)
      const edits = async () =>
        (await get()).auditLogs.filter((l) => l.action === 'WEIGHT_EDITED').length
      await t.weigh({ ...x, kg: 1 })
      assert.equal(await edits(), 0)
      await t.weigh({ ...x, kg: 1.25 })
      assert.equal(await edits(), 1)
      actor('T02')
      assert.equal(await edits(), 0)
    })
    await test('Overdue SLA zero once, repaired Eco unaffected', async () => {
      const x = await receive()
      await t.weigh({ ...x, kg: 1.25 })
      await t.repair({ ...x, track: 'SOFTWARE' })
      clock += 120 * hour + 1
      await t.close({ ...x, ...reuse })
      await fail(t.close({ ...x, ...reuse }))
      const d = await get()
      assert.equal(d.items[0].slaOutcome, 'OVERDUE')
      assert.equal(
        d.auditLogs.filter((l) => l.action === 'SLA_EVALUATED' && l.delta === 0).length,
        1,
      )
      assert.equal((await login(user)).ecoPoints, 33)
    })
    await test('Guest zero, direct SLA deadline inclusive', async () => {
      const x = await receive('')
      await t.weigh({ ...x, kg: 1 })
      clock += 120 * hour
      await t.close({ ...x, ...reuse })
      const d = await get()
      assert.equal(d.me.opsPointsBalance, 5)
      assert.equal(d.items[0].settledEcoPoints, 0)
      assert.ok(!read().auditLogs.some((l) => l.action === 'ECO_POINTS_AWARDED'))
    })
    await test('RM 12.50, no rounding or overdraft', async () => {
      const db = setup()
      db.accounts.find((a) => a.id === 'C01').opsPointsBalance = 12.51
      save(db)
      await fail(staff.payout({ amount: 12.501 }), 422)
      assert.equal((await staff.payout({ amount: 12.5 })).amount, 12.5)
      assert.equal((await get()).me.opsPointsBalance, 0.01)
      await fail(staff.payout({ amount: 0.02 }), 422)
    })
    await test('Five explicit materials, immutable snapshot, confirm once and report', async () => {
      const x = await receive()
      await t.weigh({ ...x, kg: 1.25 })
      const close = (materials) => t.close({ ...x, ...reuse, recycle: true, materials })
      for (const pcbKg of [undefined, '', -0.001, 0.001, 1])
        await fail(close({ ...mat, pcbKg }), 422)
      await close(mat)
      const b = await t.batch({ ids: [x.id], recyclerId: 'REC-001', handoverPhoto: photo })
      assert.deepEqual(b.materialsTotal, { ...mat, otherNote: null })
      assert.equal(b.itemSnapshots[0].materials.otherNote, 'glass')
      actor('A01')
      assert.equal((await get()).report.RECYCLED.count, 0)
      await a.confirm(b)
      await fail(a.confirm(b))
      const d = await get()
      assert.equal(d.report.RECYCLED.kg, 1.25)
      assert.equal(d.report.co2Kg, 1.7375)
      assert.equal(d.batches[0].receipt.stamp, 'CONFIRMED')
      assert.deepEqual(d.batches[0].itemSnapshots, b.itemSnapshots)
      actor('T01')
      assert.equal((await get()).notifications.filter((n) => n.message.includes(b.id)).length, 1)
      actor(user)
      assert.equal((await get()).me.rewardPoints, 19)
      assert.deepEqual((await get()).batches, [])
    })
    await test('Fifth passkey failure locks for 30 minutes', async () => {
      setup('A01')
      const cmd = { id: user, action: 'BAN', reason: 'test', passkey: 'wrong' }
      for (let j = 0; j < 5; j++) await fail(a.account(cmd), 403)
      cmd.passkey = 'APCycle-Demo-2026'
      clock += 1800000 - 1
      await fail(a.account(cmd), 403)
      clock++
      await a.account(cmd)
    })
    await test('Verification separate from invited staff + Admin resend', async () => {
      setup('A01')
      const ch = await auth.register({
        id: 'TP000001',
        name: 'Test',
        email: 'test@mail.apu.edu.my',
        password: 'password123',
      })
      assert.ok(!read().accounts.some((x) => x.email === ch.email))
      await auth.verifyEmail({ email: ch.email, token: ch.demoToken })
      actor('A01')
      const inv = { name: 'Test', role: 'ADMIN', email: 'admin@apu.edu.my' }
      await fail(a.invite({ ...inv, email: 'x@example.org' }), 422)
      const first = await a.invite(inv)
      const admin = read().accounts.at(-1)
      assert.equal(admin.strikeCount, null)
      const latest = await a.account({ id: admin.id, action: 'RESEND_INVITE' })
      const activate = (token) =>
        auth.activate({ email: inv.email, password: 'password123', token })
      await fail(activate(first.demoToken), 403)
      await activate(latest.demoToken)
      await auth.recover({ email: ch.email })
      assert.deepEqual(
        read().emails.map((x) => x.purpose),
        ['SIGNUP_VERIFICATION', 'STAFF_INVITE', 'STAFF_INVITE', 'PASSWORD_RESET'],
      )
    })
    await test('Seed and finalized scenario referential integrity', async () => {
      setup()
      const base = seed(clock)
      assert.ok(
        base.slots
          .filter((s) => Date.parse(s.week) > clock)
          .every((s) => s.emptySlotsAtLock === undefined && s.status !== 'TEMPORARILY_CLOSED'),
      )
      getRoleScenarios('ADMIN')
        .find((x) => x.id === 'admin-confirmed')
        .apply()
      const finalized = read()
      assert.ok(finalized.items.every((i) => ['REUSED', 'RECYCLED'].includes(i.status)))
      for (const db of [base, finalized]) {
        assert.equal(new Set(db.slots.map((s) => s.id)).size, db.slots.length)
        for (const r of db.rejections) {
          const visit = db.tickets.find((t) => t.id === r.ticketId)
          const shift = db.slots.find((s) => s.id === visit.slotId)
          assert.equal(visit.donorUserId, r.donorUserId)
          assert.equal(shift.collectorId, r.collectorId)
          assert.ok(
            Date.parse(r.createdAt) >= Date.parse(shift.start) &&
              Date.parse(r.createdAt) < Date.parse(shift.start) + 2 * hour,
          )
        }
        for (const b of db.batches) {
          assert.equal(b.submittedAt, b.receipt.createdAt)
          assert.ok(
            b.itemSnapshots.every(
              (i) => i.disposedAt && i.disposedAt <= b.submittedAt && i.batchId === b.id,
            ),
          )
        }
        for (const i of db.items) {
          const ticket = db.tickets.find((t) => t.id === i.ticketId)
          const shift = db.slots.find((s) => s.id === ticket.slotId)
          assert.equal(shift.status, 'COMPLETED')
          assert.equal(ticket.donorUserId, i.donorUserId)
          assert.equal(shift.collectorId, i.collectorId)
          assert.ok(
            Date.parse(i.createdAt) >= Date.parse(shift.start) &&
              Date.parse(i.createdAt) < Date.parse(shift.start) + 2 * hour,
          )
          if (i.handoverId) {
            const h = db.handovers.find((h) => h.id === i.handoverId)
            assert.equal(h.collectorId, i.collectorId)
            assert.equal(h.assignedTechId, i.ownerTechId)
            assert.ok(
              i.createdAt <= h.submittedAt &&
                (!h.confirmedAt ||
                  (h.confirmedAt >= h.submittedAt &&
                    (!i.disposedAt || i.disposedAt >= h.confirmedAt))),
            )
          }
          if (i.handoverId)
            assert.ok(db.handovers.some((h) => h.id === i.handoverId && h.items.includes(i.id)))
          if (i.status === 'RECYCLED')
            assert.ok(
              i.actualWeightKg &&
                i.outcome &&
                db.batches.some(
                  (b) => b.id === i.batchId && b.status === 'CONFIRMED' && b.items.includes(i.id),
                ),
            )
          if (i.slaEvaluated)
            assert.equal(
              db.auditLogs.filter((l) => l.ref === i.id && l.action === 'ECO_POINTS_AWARDED')
                .length,
              1,
            )
        }
      }
    })
    await test('Roster drop decisions, audit and Saturday snapshot', async () => {
      const db = setup()
      const future = db.slots.slice(6)
      const { id } = future[0]
      await c.claim({ id })
      await c.drop({ id, reason: 'Conflict' })
      actor('A01')
      await a.schedule({ id, action: 'REJECT', reason: 'No backup' })
      actor('C01')
      assert.ok((await get()).notifications.some((n) => n.message.includes(id)))
      await c.drop({ id, reason: 'Conflict' })
      actor('A01')
      await a.schedule({ id, action: 'ASSIGN', collectorId: 'C02' })
      const logs = (await get()).auditLogs
      for (const action of [
        'SLOT_CLAIMED',
        'DROP_REQUESTED',
        'DROP_REJECTED',
        'DROP_APPROVED',
        'SLOT_REASSIGNED',
      ])
        assert.ok(logs.some((l) => l.action === action && l.ref === id))
      clock = mon + 6 * day - 60000
      actor('C01')
      await c.claim(future[1])
      clock += 60000
      await fail(c.claim(future[2]))
      const locked = (await get()).slots.find((s) => s.id === future[2].id)
      assert.equal(locked.emptySlotsAtLock, 5)
      assert.equal(locked.status, 'TEMPORARILY_CLOSED')
    })
    await test('Catalog audit, named rates and immutable claim cap', async () => {
      setup('A01')
      await a.saveReward({
        reward: {
          id: '',
          category: 'Workshop Pass',
          name: 'Workshop',
          cost: 5,
          validityDays: 30,
          stock: 2,
          isActive: true,
        },
      })
      const { settings, rewards } = await get()
      await a.saveReward({ reward: { ...rewards[0], stock: 1 } })
      await a.deleteReward(rewards[0])
      assert.deepEqual(
        (await get()).auditLogs.slice(0, 3).map((l) => l.action),
        ['REWARD_DEACTIVATED', 'REWARD_UPDATED', 'REWARD_CREATED'],
      )
      for (const key of Object.keys(settings.eco))
        for (const value of [0, -1, 1.2, undefined])
          await fail(
            a.settings({ settings: { ...settings, eco: { ...settings.eco, [key]: value } } }),
            422,
          )
      await fail(a.settings({ settings: { ...settings, eco: [] } }), 422)
      await a.settings({ settings: { ...settings, extra: 0 } })
      await fail(a.settings({ settings: { ...settings, cap: 2 } }), 422)
      assert.deepEqual(settings.eco, { directReuse: 30, repairedToReuse: 26, recycled: 15 })
    })
    await test('Realtime disconnect starts one poller and cleanup stops it', async () => {
      const { watchQueue } = await server.ssrLoadModule('/src/services/index.ts')
      const originalSet = globalThis.setInterval,
        originalClear = globalThis.clearInterval
      let polls = 0,
        delay = 0,
        stopped = false,
        disconnect = () => {
          throw Error('missing disconnect')
        },
        reconnect = () => {
          throw Error('missing reconnect')
        },
        cleared = 0
      try {
        Object.assign(globalThis, {
          setInterval(_fn, ms) {
            delay = ms
            return ++polls
          },
          clearInterval(id) {
            assert.equal(id, ++cleared)
          },
        })
        const stop = watchQueue(
          async () => {},
          assert.fail,
          (_refresh, lost, connected) => {
            reconnect = connected
            disconnect = lost
            return () => {
              stopped = true
            }
          },
        )
        assert.equal(polls, 0)
        disconnect()
        disconnect()
        assert.equal(delay, 2500)
        assert.equal(polls, 1)
        reconnect()
        assert.equal(cleared, 1)
        disconnect()
        stop()
        assert.equal(cleared, 2)
        assert.ok(stopped)
      } finally {
        globalThis.setInterval = originalSet
        globalThis.clearInterval = originalClear
      }
    })
    const transfer = (ids, techId = 'T02', targetType = 'ITEM') =>
      a.reassign({ ids, techId, targetType, reason: 'workload' })
    await test('Tier 1 whole handover and atomic invalid selection', async () => {
      setup()
      const x = await direct()
      const ids = []
      for (const expectedVersion of [0, 1])
        ids.push((await c.accept({ ...x, device, expectedVersion })).id)
      const h = await c.handover({ ids })
      actor('A01')
      await fail(transfer(ids))
      await fail(transfer([h.id, 'invalid'], 'T02', 'HANDOVER'), 400)
      assert.ok(read().items.every((i) => i.ownerTechId === 'T01'))
      await transfer([h.id], 'T02', 'HANDOVER')
      actor('T01')
      assert.equal((await get()).items.length, 0)
      await fail(t.receive(h))
      actor('T02')
      const d = await get()
      assert.equal(d.items.length, 2)
      assert.ok(d.items.every((i) => i.slaDueAt === null && i.ownerTechId === 'T02'))
      await t.receive(h)
    })
    await test('Tier 2 raw projection, dual tracks, new SLA and old writer denial', async () => {
      const x = await receive()
      await t.weigh({ ...x, kg: 1.25 })
      await t.repair({ ...x, track: 'SOFTWARE' })
      await t.wipe({ ...x, wipe: 'DATA_WIPED' })
      await t.repair({ ...x, track: 'HARDWARE' })
      const before = (await get()).items[0]
      actor('A01')
      await a.settings({ settings: { ...(await get()).settings, normalHours: 17 } })
      await fail(transfer([x.id], 'T01'))
      await transfer([x.id])
      actor('T02')
      assert.deepEqual((await get()).items[0], {
        ...before,
        ownerTechId: 'T02',
        slaDueAt: iso(clock + 17 * hour),
      })
      await t.weigh({ ...x, kg: 1.5 })
      assert.ok((await get()).auditLogs.some((l) => l.ref === x.id && l.action === 'WEIGHT_EDITED'))
      actor('T01')
      const d = await get()
      assert.deepEqual(d.items, [])
      assert.deepEqual(
        d.auditLogs.filter((l) => l.ref === x.id),
        [],
      )
      assert.deepEqual(d.handovers[0].items, [])
      assert.equal(d.handovers[0].itemCount, 1)
      await fail(t.weigh({ ...x, kg: 2 }))
    })
    await test('BER and tier 3 preserve settled ledger, recheck batch and deny locked transfers', async () => {
      const x = await receive()
      await t.weigh({ ...x, kg: 1.25 })
      await t.repair({ ...x, track: 'HARDWARE' })
      await t.close({ ...x, ...reuse, recycle: true, materials: mat, berInspectionConfirmed: true })
      const before = await get()
      assert.equal(before.items[0].outcome, 'BER_RECYCLE')
      actor('A01')
      await transfer([x.id])
      actor('T01')
      const d = await get()
      assert.deepEqual(d.opsLedger, before.opsLedger)
      assert.ok(d.opsLedger.length)
      assert.deepEqual(d.items, [])
      assert.deepEqual(d.auditLogs, [])
      const batch = (ids) => t.batch({ ids, recyclerId: 'REC-001', handoverPhoto: photo })
      await fail(batch([x.id]))
      actor('T02')
      assert.deepEqual((await get()).items[0], { ...before.items[0], ownerTechId: 'T02' })
      await fail(batch([x.id, 'unknown']), 400)
      assert.equal(read().items[0].batchId, null)
      const b = await batch([x.id])
      assert.equal(b.submittedAt, b.receipt.createdAt)
      actor('A01')
      await fail(transfer([x.id], 'T01'))
      await a.confirm(b)
      await fail(transfer([x.id], 'T01'))
      actor(user)
      const campus = await get()
      assert.equal(campus.me.ecoPoints, 19)
      assert.equal(campus.me.rewardPoints, 19)
      assert.ok(!JSON.stringify(campus).includes(b.id))
    })
    await test('Priority completes without successor, pause blocks writes', async () => {
      setup(user, mon - 2 * hour)
      const b = await book()
      actor('C01')
      clock = start - 2 * hour
      await c.confirmOpening(slot)
      clock = start
      await c.open(slot)
      const x = await next()
      await c.serve(x)
      const input = { ...x, declaration: b.items[0].id, device, expectedVersion: 0 }
      await c.pause(slot)
      await fail(c.accept(input))
      await c.resume(slot)
      await c.accept(input)
      await fail(c.finish(x))
      await c.completeVisitAndCallNext(x)
      assert.equal(read().tickets[0].status, 'COMPLETED')
    })
    await test('Emergency assignment boundaries and no synthetic confirmation', async () => {
      for (const delta of [-hour / 2, 0, hour / 4 - 1, hour / 4]) {
        setup('A01', start - hour)
        clock = start + delta
        const cmd = { id: slot.id, action: 'ASSIGN', collectorId: 'C02' }
        if (delta === hour / 4) {
          await fail(a.schedule(cmd))
          await a.schedule({ id: slot.id, action: 'CLOSE', reason: 'weather' })
          assert.equal(read().slots[0].status, 'TEMPORARILY_CLOSED')
          continue
        }
        await a.schedule(cmd)
        const d = await get()
        assert.equal(d.slots[0].status, 'CLAIMED')
        assert.ok(d.slots[0].emergencyReady)
        assert.ok(d.auditLogs.some((l) => l.action === 'SLOT_REASSIGNED'))
        assert.ok(!d.auditLogs.some((l) => l.action === 'NO_SHOW'))
        actor('C02')
        if (delta < 0) {
          await fail(c.open(slot))
          clock = start + hour / 4
          await fail(c.open(slot))
          assert.equal((await get()).me.depositStakePts, 50)
          assert.equal((await get()).me.depositStakePts, 50)
        } else await c.open(slot)
      }
    })
    const deactivate = (id) =>
      a.account({ id, action: 'DEACTIVATE', passkey: 'APCycle-Demo-2026', reason: 'end duty' })
    await test('Eight independent staff deactivation guards', async () => {
      for (const [id, prepare] of [
        ['C01', (db) => db.slots.push({ ...slot, status: 'OPEN' })],
        ['C01', (db) => db.slots.push({ ...second, status: 'CLAIMED' })],
        ['C01', (db) => db.items.push({ collectorId: 'C01', status: 'RECEIVED' })],
        ['C01', (db) => db.handovers.push({ collectorId: 'C01', status: 'AWAITING' })],
        ['T01', (db) => (db.accounts.find((x) => x.id === 'T02').status = 'DEACTIVATED')],
        ['T01', (db) => db.items.push({ ownerTechId: 'T01', status: 'INSPECTING' })],
        ['T01', (db) => db.batches.push({ techId: 'T01', status: 'PENDING_ADMIN' })],
        ['T01', (db) => db.handovers.push({ assignedTechId: 'T01', status: 'AWAITING' })],
      ]) {
        const db = setup('A01')
        db.slots = []
        assert.ok(typeof prepare === 'function')
        prepare(db)
        save(db)
        await fail(deactivate(id))
      }
    })
    await test('Deactivated staff cash out then read history only', async () => {
      for (const id of ['C02', 'T02']) {
        const db = setup('A01')
        db.accounts.find((a) => a.id === id).opsPointsBalance = 2
        save(db)
        await deactivate(id)
        await login(id)
        await fail(shared.uploadEvidence(new Blob()), 403)
        await fail(id === 'C02' ? c.claim(slot) : t.receive(slot), 403)
        await staff.payout({ amount: 2 })
        await fail(staff.payout({ amount: 1 }), 422)
        const d = await get()
        assert.equal(d.payouts.length, 1)
        assert.deepEqual(d.slots, [])
        assert.deepEqual(d.items, [])
      }
    })
    await test('Evidence signatures, size, permissions and stale concurrent edits', async () => {
      setup()
      for (const file of [
        new Blob(['bad'], { type: 'image/jpeg' }),
        new Blob([new Uint8Array(500000)], { type: 'image/png' }),
        new Blob([photo]),
      ])
        await fail(shared.uploadEvidence(file), 422)
      const x = await direct()
      const row = await c.accept({ ...x, device, expectedVersion: 0 })
      const edit = () => c.edit({ id: row.id, device, reason: 'model', expectedVersion: 0 })
      const results = await Promise.allSettled([edit(), edit()])
      assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1)
      actor(user)
      await fail(shared.uploadEvidence(new Blob()), 403)
    })
    await test('MYT inclusive days and terminal report dimensions', async () => {
      const { mytWindow, environmentalReport } = await server.ssrLoadModule('/src/lib/reporting.ts')
      const window = mytWindow('2026-12-21', '2026-12-22')
      const row = {
        ...device,
        status: 'REUSED',
        outcome: 'DIRECT_REUSE',
        actualWeightKg: 1,
        disposedAt: iso(mon),
      }
      const r = environmentalReport(
        [
          row,
          { ...row, outcome: 'REPAIRED_TO_REUSE', disposedAt: iso(mon + 2 * day - 1) },
          { ...row, disposedAt: iso(mon + 2 * day) },
          { ...row, disposedAt: iso(mon - 1) },
          { ...row, status: 'RECYCLED', isHazardous: true, materials: mat, actualWeightKg: 1.25 },
          ...['INSPECTING', 'AWAITING_BATCH', 'REJECTED'].map((status) => ({ ...row, status })),
        ],
        window,
      )
      assert.equal(r.REUSED.directReuse.count, 1)
      assert.equal(r.REUSED.repaired.count, 1)
      assert.equal(r.RECYCLED.kg, 1.25)
      assert.equal(r.hazardousCount, 1)
      assert.equal(r.materials.otherKg, 0.25)
      assert.equal(r.co2Kg, 4.5175)
      assert.equal(Object.keys(r.categories).length, 9)
      assert.equal(Object.keys(r.sizes).length, 3)
      const empty = environmentalReport([], window)
      assert.equal(empty.co2Kg, 0)
      assert.equal(empty.reusedKgPercent, 0)
      assert.equal(empty.recycledKgPercent, 0)
      assert.equal(r.totalItems, 3)
      assert.equal(r.totalKg, 3.25)
    })
    await test('Hazard reassignment uses the current hazard rate and refuses inactive targets', async () => {
      setup()
      const x = await direct()
      const { id } = await c.accept({
        ...x,
        device: { ...device, isHazardous: true },
        expectedVersion: 0,
      })
      const h = await c.handover({ ids: [id] })
      actor('T01')
      await t.receive(h)
      actor('A01')
      await a.settings({ settings: { ...(await get()).settings, hazardHours: 11 } })
      await deactivate('T02')
      await fail(transfer([id]), 400)
      await a.account({ id: 'T02', action: 'REACTIVATE' })
      await fail(a.reassign({ ids: [id], targetType: 'ITEM', techId: 'T02', reason: ' ' }), 422)
      await transfer([id])
      actor('T02')
      assert.equal((await get()).items[0].slaDueAt, iso(clock + 11 * hour))
    })
    await test('Edited Eco rates apply only to later dispositions', async () => {
      setup()
      const x = await direct()
      const ids = []
      for (const expectedVersion of [0, 1])
        ids.push((await c.accept({ ...x, device, expectedVersion })).id)
      const h = await c.handover({ ids })
      actor('T01')
      await t.receive(h)
      for (const id of ids) {
        await t.weigh({ id, kg: 1 })
        await t.close({ id, ...reuse })
        actor('A01')
        const { settings } = await get()
        settings.eco.directReuse = 45
        await a.settings({ settings })
        actor('T01')
      }
      actor(user)
      const d = await get()
      assert.deepEqual(
        d.items.map((i) => i.settledEcoPoints),
        [30, 45],
      )
      assert.equal(d.me.rewardPoints, 75)
    })
    console.log(count + ' regression scenarios passed')
  }
} finally {
  globalThis.fetch = originalFetch
  Date.now = original
  await server.close()
}
