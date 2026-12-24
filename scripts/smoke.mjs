import { createServer } from 'vite'
import assert from 'node:assert/strict'
const server = await createServer({
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
class Storage extends Map {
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
globalThis.localStorage = new Storage()
globalThis.sessionStorage = new Storage()
const original = Date.now
let clock = Date.parse('2026-12-20T10:00:00+08:00')
Date.now = () => clock
try {
  const { api, mockMode } = await server.ssrLoadModule('/src/services/index.ts')
  if (!mockMode) {
    const { httpApi } = await server.ssrLoadModule('/src/services/httpApi.ts')
    assert.equal(api, httpApi)
    let calls = 0
    globalThis.fetch = async (path, options) => {
      assert.ok(path.startsWith('/api/v3/'))
      assert.equal(options.credentials, 'include')
      calls++
      return new Response(null, { status: 204 })
    }
    for (const [g, methods] of Object.entries(api))
      for (const [m, fn] of Object.entries(methods)) {
        if (g === 'auth' && m === 'demo') await assert.rejects(fn(), { status: 403 })
        else await fn({})
      }
    assert.equal(localStorage.size, 0)
    console.log(calls + ' HTTP methods dispatched without mock access')
  } else {
    const { resetMockDb } = await server.ssrLoadModule('/src/data/mockDb.ts')
    const login = (id) => api.auth.demo({ id }),
      get = api.shared.dashboard
    const photo =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
    const device = { model: 'Test laptop', category: 'Laptop', sizeTier: 'LARGE' }
    const user = await login('TP068419')
    const slot = (await get()).slots.find((x) => Date.parse(x.start) > clock)
    const booking = await api.campus.book({
      slotId: slot.id,
      items: [device, { ...device, model: 'Second item' }],
    })
    assert.equal(booking.items.length, 2)
    await assert.rejects(api.admin.confirm({ id: 'RB-1' }), { status: 403 })
    clock = Date.parse(slot.start) - 3600000
    await login(slot.collectorId)
    await api.collector.confirmOpening({ id: slot.id })
    clock += 3600000
    await api.collector.open({ id: slot.id })
    const code = (await get()).code
    await login(user.id)
    const t = await api.campus.join({ code })
    assert.equal(t.number, 'B001')
    await login(slot.collectorId)
    const id = t.id
    await api.collector.call({ id })
    clock += 12345
    await api.collector.pause({ id })
    clock += 90000
    await api.collector.resume({ id })
    assert.equal((await get()).tickets.find((x) => x.id === id).deadline - clock, 47655)
    await assert.rejects(api.collector.skip({ id }), { status: 409 })
    await api.collector.serve({ id })
    const item = await api.collector.accept({
      id,
      declaration: booking.items[0].id,
      device: { ...device, isHazardous: false, photo },
    })
    assert.equal(item.actualWeightKg, null)
    await api.collector.reject({
      id,
      declaration: booking.items[1].id,
      reason: 'Non-electronic',
      notes: 'Plastic cover',
      photo,
    })
    assert.equal((await get()).rejections.length, 1)
    const h = await api.collector.handover({ ids: [item.id] })
    await login(h.assignedTechId)
    await api.tech.receive({ id: h.id })
    await login(slot.collectorId)
    await assert.rejects(api.collector.cancelHandover({ id: h.id }), { status: 409 })
    await login(h.assignedTechId)
    await api.tech.weigh({ id: item.id, kg: 1.1 })
    await api.tech.weigh({ id: item.id, kg: 1.11 })
    const payload = {
      id: item.id,
      recycle: true,
      parts: [{ name: 'Fan', kg: 0.11 }],
      wipe: 'DATA_WIPED',
      materials: {
        metalsKg: 0.4,
        plasticsKg: 0.3,
        pcbKg: 0.15,
        batteriesKg: 0.1,
        otherKg: 0.05,
        otherNote: 'Glass',
      },
    }
    await assert.rejects(api.tech.close({ ...payload, wipe: 'PENDING' }), { status: 422 })
    await assert.rejects(
      api.tech.close({ ...payload, materials: { ...payload.materials, otherKg: 0.04 } }),
      { status: 422 },
    )
    await api.tech.close(payload)
    await assert.rejects(api.tech.close(payload), { status: 409 })
    await login(user.id)
    const campus = await get()
    assert.equal(campus.me.ecoPoints, user.ecoPoints + 20)
    assert.equal(campus.items.find((i) => i.id === item.id).status, 'AWAITING_BATCH')
    await login(h.assignedTechId)
    const b = await api.tech.batch({ ids: [item.id], recyclerId: 'REC-001', handoverPhoto: photo })
    assert.equal(b.receipt.id, 'RCP-' + b.id)
    await login('A01')
    await api.admin.confirm({ id: b.id })
    await assert.rejects(api.admin.confirm({ id: b.id }), { status: 409 })
    const admin = await get()
    assert.equal(admin.batches[0].receipt.stamp, 'CONFIRMED')
    assert.equal(admin.batches[0].status, 'CONFIRMED')
    assert.equal(admin.auditLogs.filter((l) => l.action === 'SALVAGE_PART_RECORDED').length, 1)
    await login(user.id)
    const final = await get()
    assert.equal(final.items.find((i) => i.id === item.id).status, 'RECYCLED')
    assert.equal(final.batches.length, 0)
    assert.ok(!JSON.stringify(final).includes('Green Circuit'))
    const p = await api.campus.redeem({ id: final.rewards[0].id })
    await assert.rejects(api.admin.pickup({ id: p.id }), { status: 403 })
    await login('A01')
    await api.admin.pickup({ id: p.id })
    await assert.rejects(api.admin.pickup({ id: p.id }), { status: 409 })
    console.log(
      booking.items.map((d) => d.id),
      item.id,
      h.id,
      b.id,
      b.receipt.id,
      'RECYCLED +20',
      p.id,
    )
    resetMockDb()
    await login('A01')
    await assert.rejects(api.admin.account({ id: 'T01', action: 'DEACTIVATE' }), { status: 409 })
    await api.admin.account({ id: 'T02', action: 'DEACTIVATE' })
    await login('T02')
    assert.equal((await get()).items.length, 0)
    await assert.rejects(api.tech.receive({ id: 'HND-002' }), { status: 403 })
    console.log('Role guards OK')
    const email = 'tp099123@mail.apu.edu.my',
      password = 'example123'
    const c = await api.auth.register({ id: 'TP099123', email, name: 'Test Student', password })
    await assert.rejects(api.auth.login({ identity: email, password }), { status: 403 })
    await api.auth.activate({ email, token: c.demoToken, password: '' })
    assert.equal((await get()).me.verified, true)
    await api.auth.logout()
    const token = (await api.auth.recover({ email })).demoToken
    await api.auth.resetPassword({ email, token, password: 'changed123' })
    await assert.rejects(api.auth.resetPassword({ email, token, password }), { status: 403 })
    await api.auth.login({ identity: email, password: 'changed123' })
    await login('A01')
    const invite = await api.admin.invite({
      role: 'COLLECTOR',
      email: 'staff@apu.edu.my',
      name: 'Collector',
    })
    await api.auth.logout()
    await api.auth.activate({ email: invite.email, token: invite.demoToken, password })
    assert.equal((await get()).me.depositStakePts, 75)
    assert.equal((await get()).me.strikeCount, null)
    console.log('Verification, recovery and invitation OK')
    clock = Date.parse('2026-12-21T09:05:00+08:00')
    resetMockDb()
    await login('C01')
    const guest = await api.guest.join({ code: (await get()).code })
    const skip = async (id) => {
      await api.collector.call({ id })
      clock += 60000
      await api.collector.skip({ id })
    }
    await skip(guest.id)
    await assert.rejects(api.guest.join({ code: (await get()).code }), { status: 409 })
    let normalCode = (await get()).code
    await login(user.id)
    const normal = await api.campus.join({ code: normalCode })
    await login('C01')
    await skip(normal.id)
    await skip(normal.id)
    normalCode = (await get()).code
    await login(user.id)
    assert.equal((await get()).me.strikeCount, 1)
    await assert.rejects(api.campus.join({ code: normalCode }), { status: 409 })
    await login('C01')
    const next = (await get()).slots.filter((x) => x.status === 'UNCLAIMED')
    for (const x of next.slice(0, 3)) await api.collector.claim({ id: x.id })
    await assert.rejects(api.collector.claim({ id: next[3].id }), { status: 409 })
    await api.collector.drop({ id: next[2].id })
    await login('A01')
    await api.admin.schedule({ id: next[2].id, action: 'RELEASE' })
    clock = Date.parse('2026-12-27T00:00:00+08:00')
    await login('C01')
    await assert.rejects(api.collector.drop({ id: next[0].id }), { status: 409 })
    const locked = (await get()).slots.filter((x) => x.week === next[0].week)
    assert.equal(locked[0].emptySlotsAtLock, 4)
    assert.equal(locked.filter((x) => x.status === 'TEMPORARILY_CLOSED').length, 4)
    console.log('Skip limits, cooldown, weekly cap and Sunday lock OK')
    resetMockDb()
    const tech = await login('T01')
    const laptop = 'APC-000001'
    await api.tech.weigh({ id: laptop, kg: 2 })
    await api.tech.repair({ id: laptop, track: 'SOFTWARE' })
    await api.tech.wipe({ id: laptop, wipe: 'DATA_WIPED' })
    await api.tech.repair({ id: laptop, track: 'HARDWARE' })
    await assert.rejects(api.tech.repair({ id: laptop, track: 'SOFTWARE' }), { status: 409 })
    await api.tech.close({ id: laptop, recycle: false, wipe: 'DATA_WIPED', parts: [] })
    assert.equal((await get()).me.opsPointsBalance, tech.opsPointsBalance + 10)
    await login(user.id)
    assert.equal((await get()).me.ecoPoints, user.ecoPoints + 50)
    console.log('Dual-track repair and points OK')
  }
} finally {
  Date.now = original
  await server.close()
}
