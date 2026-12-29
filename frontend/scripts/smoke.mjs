import { createServer } from 'vite'
import assert from 'node:assert/strict'
import { checkAwards, checkOracle, checkSeed, checkSeedChronology } from './seed-checks.mjs'
const mode = process.env.VITE_DATA_MODE ?? 'mock'
const invalidReads = [null, [], { wrongId: 'N-1' }, { id: undefined }, { id: null }, { id: 1 }, { id: ' ' }]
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

async function checkReportExports(admin) {
  const { ApiError } = await server.ssrLoadModule('/src/services/contract.ts')
  const { mockApi } = await server.ssrLoadModule('/src/services/mockApi.ts')
  const { seed, activeDbKey, dbKey } = await server.ssrLoadModule('/src/data/mockDb.ts')
  const { getReportDataBounds, resolveReportItems } =
    await server.ssrLoadModule('/src/roles/admin/components/reportUtils.ts')
  const previous = { clock, fetch, localStorage, sessionStorage }
  try {
    // Generate real saved records in isolated storage, then replay their JSON through HTTP.
    globalThis.localStorage = new MemoryStorage()
    globalThis.sessionStorage = new MemoryStorage()
    clock = Date.parse('2026-12-26T12:00:00+08:00')
    const db = seed(clock)
    localStorage.setItem(activeDbKey(), JSON.stringify(db))
    sessionStorage.setItem(dbKey, 'A01')
    const { minYmd, maxYmd } = getReportDataBounds(resolveReportItems(db.items, db.batches), clock)
    globalThis.fetch = async () => Response.json([])
    assert.deepEqual(await admin.listReportExports(), [])
    for (const [period, dateStart, dateEnd] of [
      ['YEARLY', '2026-01-01', '2026-12-31'],
      ['MONTHLY', '2026-12-01', '2026-12-31'],
      ['CUSTOM', minYmd, maxYmd],
      ['ALL_TIME', null, null],
      ['MONTHLY', '2024-02-01', '2024-02-29'],
      ['YEARLY', '2024-01-01', '2024-12-31'],
      ['CUSTOM', '2024-02-29', '2024-02-29'],
    ]) {
      const input = { period, dateStart, dateEnd }
      const saved = await mockApi.admin.createReportExport(input)
      assert.equal(saved.dateStart, dateStart)
      assert.equal(saved.dateEnd, dateEnd)
      if (dateStart?.startsWith('2024')) assert.equal(saved.snapshot.report.totalItems, 0)
      globalThis.fetch = async () => Response.json(saved)
      assert.deepEqual(await admin.createReportExport(input), saved)
    }
    const history = await mockApi.admin.listReportExports()
    globalThis.fetch = async () => Response.json(history)
    assert.deepEqual(await admin.listReportExports(), history)
    const valid = history.at(-1)
    const { period, dateStart, dateEnd } = valid
    const malformed = [
      ['id', 'bad'], ['id', 'RPT-001'], ['period', 'ALL_TIME'], ['dateStart', null], ['dateEnd', null], ['period', 'Weekly'], ['periodLabel', ' '], ['format', 'CSV'],
      ['status', 'Pending'], ['generatedAt', '2026-02-30T00:00:00Z'],
      ['requestedBy.id', null], ['requestedBy.name'], ['dateStart', '2026-02-30'],
      ['dateStart', '2027-01-01'], ['dateEnd', '2026-12-30'], ['period', 'MONTHLY'],
      ['snapshot', null], ['snapshot.confirmedBatchesCount', -1], ['snapshot.dateDisplay'],
      ['snapshot.trendGranularityLabel', ''], ['snapshot.trend', {}], ['snapshot.trend.0', null],
      ['snapshot.trend.0.key'], ['snapshot.trend.0.label', ''], ['snapshot.trend.0.range', 1],
      ['snapshot.trend.0.items', 0.5], ['snapshot.trend.0.kg', -1], ['snapshot.trend.0.co2', '0'],
      ['snapshot.report', {}], ['snapshot.report.RECYCLED'], ['snapshot.report.RECYCLED.kg'],
      ['snapshot.report.REUSED.count', -1], ['snapshot.report.REUSED.directReuse', null],
      ['snapshot.report.REUSED.repaired.kg', '1'], ['snapshot.report.categories.LAPTOP'],
      ['snapshot.report.sizes.SMALL.count', 1.5], ['snapshot.report.materials.pcbKg'],
      ['snapshot.report.materials.otherKg', -1], ['snapshot.report.totalKg', 1.234],
      ['snapshot.report.totalItems', '9'], ['snapshot.report.co2Kg', null],
      ['snapshot.report.hazardousCount'], ['snapshot.report.reusedKgPercent', 101],
      ['snapshot.report.recycledKgPercent', -1],
    ]
    const invalidResponse = error => error instanceof ApiError && error.status === 502
    for (const [path, value] of malformed) {
      const broken = structuredClone(valid)
      const parts = path.split('.')
      const field = parts.pop()
      parts.reduce((obj, key) => obj[key], broken)[field] = value
      globalThis.fetch = async () => Response.json(broken)
      await assert.rejects(admin.createReportExport({ period, dateStart, dateEnd }), invalidResponse, path)
      globalThis.fetch = async () => Response.json([valid, broken])
      await assert.rejects(admin.listReportExports(), invalidResponse, path)
    }
    console.log('PASS report exports:', history.length, 'canonical snapshots,', malformed.length,
      'malformed cases per endpoint')
  } finally {
    clock = previous.clock
    globalThis.fetch = previous.fetch
    globalThis.localStorage = previous.localStorage
    globalThis.sessionStorage = previous.sessionStorage
  }
}

try {
  const { api, mockMode } = await server.ssrLoadModule('/src/services/index.ts')
  const { computeDashboardMetrics } = await server.ssrLoadModule('/src/roles/admin/components/adminMetrics.ts')
  assert.equal(mockMode, mode !== 'api')
  const { queueCooldownMs, formatQueueCooldown } = await server.ssrLoadModule('/src/lib/queueCooldown.ts')
  for (const delta of [300000, 300001, 305000]) {
    const remaining = queueCooldownMs(new Date(clock + delta).toISOString(), clock)
    assert.equal(remaining, 300000)
    assert.equal(formatQueueCooldown(remaining), '05:00')
  }
  assert.equal(queueCooldownMs(new Date(clock + 305001).toISOString(), clock), null)
  assert.equal(queueCooldownMs('bad', clock), null)
  assert.equal(queueCooldownMs(new Date(clock).toISOString(), clock), 0)
  assert.equal(formatQueueCooldown(1), '00:01')
  if (!mockMode) {
    const { httpApi } = await server.ssrLoadModule('/src/services/httpApi.ts')
    assert.equal(api, httpApi)
    const { initRuntime, getDemoSeedExports, subscribeScope } =
      await server.ssrLoadModule('/src/services/index.ts')
    const before = Date.now
    localStorage.setItem('apcycle.demoClock', JSON.stringify({ enabled: true, baseMs: 0, startedAt: clock }))
    initRuntime()
    assert.equal(Date.now, before)
    assert.equal(Date.now(), clock)
    localStorage.removeItem('apcycle.demoClock')
    assert.deepEqual(getDemoSeedExports(), [])
    for (const body of ['', '<html>Unavailable</html>', '{broken']) {
      globalThis.fetch = async () => new Response(body, { status: 503 })
      await assert.rejects(api.shared.dashboard(), { status: 503 })
    }
    const lockedUntil = new Date(clock + 1800000).toISOString()
    globalThis.fetch = async () =>
      Response.json({ code: 'PASSKEY_LOCKED', lockedUntil, message: 'Locked' }, { status: 403 })
    await assert.rejects(api.admin.account({}), {
      status: 403,
      code: 'PASSKEY_LOCKED',
      lockedUntil,
    })
    const priorSource = globalThis.EventSource
    let source
    globalThis.EventSource = class {
      constructor(path, options) {
        this.path = path
        this.options = options
        source = this
      }
      addEventListener() {}
      removeEventListener() {}
      close() {
        this.closed = true
      }
    }
    try {
      for (const topic of ['dashboard', 'guest', 'pending-photo']) {
        let events = 0
        const stop = subscribeScope({ topic, formId: 'DEC-1' })(
          () => events++,
          assert.fail,
          () => {},
        )
        assert.equal(
          source.path,
          '/api/v3/events?topic=' + topic + (topic === 'pending-photo' ? '&formId=DEC-1' : ''),
        )
        assert.ok(source.options.withCredentials)
        source.onmessage()
        assert.equal(events, 1)
        stop()
        assert.ok(source.closed)
      }
    } finally {
      globalThis.EventSource = priorSource
    }
    // A missing body is a protocol error for data methods (including nullable JSON).
    const requiresBody = new Set([
      'auth/resendVerification', 'auth/verifyEmail', 'auth/recover', 'auth/login', 'auth/register',
      'auth/activate', 'auth/session', 'guest/booth', 'guest/join', 'guest/ticket', 'shared/dashboard',
      'campus/reschedule', 'campus/book', 'campus/join', 'campus/redeem', 'collector/clearPendingPhoto',
      'collector/getPendingPhoto', 'collector/uploadPendingPhoto', 'collector/accept', 'collector/handover',
      'tech/batch', 'staff/payout', 'admin/listReportExports', 'admin/createReportExport', 'admin/invite',
    ])
    const loginInput = { identity: '  Test@Example.com ', password: 'Password123!', remember: true }
    let calls = 0
    let expected = ''
    const { demoPhoto } = await server.ssrLoadModule('/src/data/mockDb.ts')
    const file = new Blob([Buffer.from(demoPhoto.split(',')[1], 'base64')], { type: 'image/png' })
    const url = 'https://evidence.example/collector/photo'
    globalThis.fetch = async (input, options) => {
      const path = String(input)
      assert.equal(options.credentials, 'include')
      calls++
      assert.equal(
        options.method,
        [
          'auth/session',
          'guest/booth',
          'guest/ticket',
          'shared/dashboard',
          'admin/listReportExports',
          'collector/getPendingPhoto',
        ].includes(expected)
          ? 'GET'
          : 'POST',
      )
      if (expected === 'shared/uploadEvidence') {
        assert.equal(path, '/api/v3/uploads/evidence')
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
      if (expected === 'auth/login')
        assert.deepEqual(JSON.parse(options.body), { ...loginInput, identity: 'test@example.com' })
      if (expected === 'auth/register') assert.deepEqual(JSON.parse(options.body), { name: 'Test', email: 'test@apu.edu.my', password: 'password123' })
      if (options.method === 'GET') assert.equal(options.body, undefined)
      return new Response(null, { status: 204 })
    }
    const { clock: clockApi, ...existing } = api
    for (const [g, methods] of Object.entries(existing))
      for (const [m, fn] of Object.entries(methods)) {
        if (g === 'auth' && m === 'demo') await assert.rejects(fn(), { status: 403 })
        else {
          expected = g + '/' + m
          const response = fn(
            m === 'login' ? loginInput : m === 'register' ? { id: 'ignored', name: 'Test', email: 'test@apu.edu.my', password: 'password123' } : m === 'createReportExport' ? { period: 'ALL_TIME', dateStart: null, dateEnd: null } : m === 'uploadEvidence'
              ? file
              : expected === 'shared/read'
                ? undefined
              : m === 'getPendingPhoto'
                ? { formId: 'x' }
                : {
                    photo: url,
                    device: { photo: url },
                    handoverPhoto: url,
                    reason: 'OTHER_NON_EWASTE',
                    recycle: false,
                    settings: { version: 1, recyclers: [] },
                  },
          )
          if (requiresBody.has(expected)) await assert.rejects(response, { status: 502 })
          else {
            const result = await response
            if (m === 'uploadEvidence') assert.equal(result.url, url)
            else assert.equal(result, undefined)
          }
        }
      }
    const beforeInvalidLogin = calls
    for (const identity of ['', 'bad@', 'a..b@example.com', 'ACC-2026-000001', 'acc-2026-000001',
      'TP068419', 'SF123456', 'A01', 'C01', 'T01', '42d07958-7b2f-43c5-bf85-33ac09b832fe'])
      await assert.rejects(api.auth.login({ ...loginInput, identity }), { status: 403, message: 'Invalid credentials.' })
    assert.equal(calls, beforeInvalidLogin)
    const readBodies = []
    globalThis.fetch = async (path, options) => {
      assert.equal(path, '/api/v3/shared/read')
      assert.equal(options.method, 'POST')
      readBodies.push(options.body)
      return new Response(null, { status: 204 })
    }
    await api.shared.read()
    await api.shared.read({})
    await api.shared.read({ id: 'N-1' })
    for (const input of invalidReads) await assert.rejects(api.shared.read(input), { status: 422 })
    assert.deepEqual(readBodies, [undefined, '{}', '{"id":"N-1"}'])
    for (const [method, body] of [
      [api.collector.missing, { id: 'V', declaration: 'D', expectedVersion: 2 }],
      [
        api.collector.handover,
        { slotId: 'S', ids: ['I'], placementConfirmed: true, expectedRevision: 1 },
      ],
      [api.tech.receive, { id: 'H', reviewedIds: ['I'] }],
      [
        api.tech.batch,
        {
          ids: ['I'],
          handoverPhoto: url,
          recyclerId: 'REC-001',
          recyclerName: 'R',
          reviewConfirmed: true,
        },
      ],
      [
        api.admin.confirm,
        { id: 'B', expectedVersion: 1, reviewedIds: ['I'], reviewConfirmed: true },
      ],
      [
        api.campus.redeem,
        { id: 'R', expectedVersion: 3, expectedCost: 20, idempotencyKey: 'voucher' },
      ],
      [api.admin.createReportExport, { period: 'YEARLY', dateStart: '2026-01-01', dateEnd: '2026-12-31' }],
      [api.staff.payout, { amount: 1.25, idempotencyKey: 'payment' }],
      [api.admin.updateProfile, { id: 'A01', name: 'Sarah Lee', expectedName: 'Sarah Tan' }],
    ]) {
      globalThis.fetch = async (_, options) => {
        assert.deepEqual(JSON.parse(options.body), body)
        return new Response(null, { status: 204 })
      }
      if ([api.collector.handover, api.tech.batch, api.campus.redeem, api.admin.createReportExport,
        api.staff.payout].includes(method)) await assert.rejects(method(body), { status: 502 })
      else await method(body)
    }
    await assert.rejects(api.tech.close({ wipe: 'NO_STORAGE' }), { status: 422 })
    await assert.rejects(api.collector.reject({ photo: url, reason: 'Invalid' }), { status: 422 })
    await assert.rejects(
      api.admin.settings({ settings: { version: 1, recyclers: [{ name: 'Missing' }] } }),
      { status: 422 },
    )
    globalThis.fetch = async () =>
      Response.json({ code: 'SETTINGS_VERSION_CONFLICT', message: 'Changed' }, { status: 409 })
    await assert.rejects(
      api.admin.settings({ settings: { version: 1, recyclers: [], guideSop: 'Obsolete' } }),
      { status: 422 },
    )
    await assert.rejects(api.admin.settings({ settings: { version: 1, recyclers: [] } }), {
      status: 409,
      code: 'SETTINGS_VERSION_CONFLICT',
    })
    const { authoritativeNow } = await server.ssrLoadModule('/src/lib/authoritativeClock.ts')
    const { seed } = await server.ssrLoadModule('/src/data/mockDb.ts')
    const db = seed(clock)
    const account = (id) => db.accounts.find((a) => a.id === id)
    const sample = '2026-12-19T16:44:00+08:00'
    const dashboard = { ...db, me: { ...account('C01'), password: 'private' }, code: '1234',
      serverTime: sample, leaderboard: [], unexpected: 'private' }
    const reply = (value) => { globalThis.fetch = async () => Response.json(value) }
    for (const id of ['A01', 'TP068419', 'C01', 'T01']) {
      for (const opsPointsBalance of [null, 0]) {
        reply({ ...account(id), opsPointsBalance })
        if (opsPointsBalance === null && (id === 'C01' || id === 'T01'))
          await assert.rejects(api.auth.session(), { status: 502 })
        else assert.equal((await api.auth.session()).id, id)
      }
    }
    for (const boothOnly of [false, true]) {
      const at = clock + (boothOnly ? -8 : 8) * 86400000
      const serverTime = new Date(at).toISOString()
      const ticket = {
        id: 'visit', slotId: 'slot', ticketCode: 'Q001', number: 'Q001', skips: 1,
        status: 'EVICTED', visitorType: 'NORMAL_GUEST', entrySource: 'QR_WALK_IN', donorUserId: null,
        deadline: null, remaining: 60000, override: false, cooldownUntil: new Date(at + 300000).toISOString(),
        queueBoard: { nowCalling: null, position: null, upNext: [] },
        serverTime: boothOnly ? undefined : serverTime,
        booth: { status: 'CLOSED', slotId: null, checkInOpen: false, checkInUntil: null,
          codeExpiresAt: null, serverTime: boothOnly ? serverTime : undefined },
      }
      reply(ticket)
      const guest = await api.guest.ticket()
      assert.equal(guest.serverTime, serverTime)
      assert.equal(formatQueueCooldown(queueCooldownMs(guest.cooldownUntil, authoritativeNow())), '05:00')
      reply({ ...ticket, cooldownUntil: new Date(at + 8 * 86400000).toISOString() })
      const stale = await api.guest.ticket()
      assert.equal(queueCooldownMs(stale.cooldownUntil, authoritativeNow()), null)
      assert.equal(stale.status, 'EVICTED')
    }
    for (const value of [null, [], {}, { ...dashboard, slots: null }, { ...dashboard, serverTime: 'bad' },
      { ...dashboard, me: account('TP068419'), serverTime: undefined },
      { ...dashboard, me: { ...dashboard.me, accountCode: 'C01' } },
      { ...dashboard, tickets: [{ ...db.tickets[0], visitorAccountCode: 'TP068419' }] },
      { ...dashboard, handovers: [{ ...db.handovers[0], assignedTechAccountCode: 'T01' }] },
      { ...dashboard, me: { ...dashboard.me, role: 'UNKNOWN' } }]) {
      reply(value)
      await assert.rejects(api.shared.dashboard(), { status: 502 })
    }
    reply(null)
    assert.equal(await api.guest.ticket(), null)
    assert.equal(await api.auth.session(), null)
    for (const method of [api.guest.ticket, api.guest.booth, api.auth.login, api.admin.listReportExports,
      api.campus.join, api.staff.payout]) {
      reply({})
      await assert.rejects(method(method === api.auth.login ? loginInput : {}), { status: 502 })
    }
    reply({ ...dashboard, settings: { ...dashboard.settings, guideSop: 'Obsolete' } })
    const projected = await api.shared.dashboard()
    assert.equal(projected.serverTime, sample)
    assert.ok(!('unexpected' in projected) && !('credentials' in projected) && !('password' in projected.me))
    assert.deepEqual(projected.accounts, [])
    assert.deepEqual(projected.batches, [])
    assert.deepEqual(projected.settings.recyclers, [])
    assert.deepEqual(projected.settings, { ...dashboard.settings, recyclers: [] })
    assert.ok(!('guideSop' in projected.settings))
    assert.ok(projected.items.every((i) => i.collectorId === 'C01'))
    assert.ok(projected.opsLedger.every((l) => l.userId === 'C01'))
    const { environmentalReport } = await server.ssrLoadModule('/src/lib/reporting.ts')
    const donor = account('TP068419')
    reply({ ...dashboard, me: donor, report: environmentalReport([]),
      queueBoard: { nowCalling: null, position: null, upNext: [] },
      items: [{ ...db.items[0], donorUserId: donor.id, handoverId: 'HND-999' }] })
    assert.equal((await api.shared.dashboard()).items[0].handoverId, null)
    const beforeDrift = authoritativeNow()
    clock += 86400000
    assert.ok(Math.abs(beforeDrift - Date.parse(sample)) < 1000)
    assert.ok(authoritativeNow() >= beforeDrift && authoritativeNow() - beforeDrift < 1000)
    clock -= 86400000
    reply({ ...dashboard, me: account('T01'), serverTime: undefined })
    const tech = await api.shared.dashboard()
    assert.equal(tech.serverTime, undefined)
    assert.deepEqual(tech.tickets, [])
    assert.ok(tech.batches.every((b) => b.techId === 'T01'))
    const pendingItem = { ...db.items.find(i => i.id === 'APC-000122'), ownerTechId: null, slaDueAt: null }
    const transfer = {
      id: 'HND-999', origin: 'ADMIN_REASSIGN', sourceAccountCode: account('T03').accountCode,
      sourceDisplayName: account('T03').name, reassignmentReason: 'Redistribute', status: 'AWAITING',
      submittedAt: sample, confirmedAt: null, assignedTechId: 'T01', collectorId: null, slotId: null, items: [pendingItem.id],
    }
    const pendingDto = { ...dashboard, me: account('T01'), items: [pendingItem], handovers: [transfer] }
    reply(pendingDto)
    const incoming = await api.shared.dashboard()
    assert.deepEqual(incoming.accounts, [])
    assert.deepEqual(incoming.handovers, [transfer])
    assert.equal(incoming.items[0].ownerTechId, null)
    for (const invalid of [{ slotId: '' }, { collectorId: '' }, { sourceAccountCode: 'T03' }, { origin: 'OTHER' }, { reassignmentReason: '' }]) {
      reply({ ...pendingDto, handovers: [{ ...transfer, ...invalid }] })
      await assert.rejects(api.shared.dashboard(), { status: 502 })
    }
    for (const invalid of [{ ownerTechId: 'T01' }, { slaDueAt: sample }, { batchId: 'RB-005' }]) {
      reply({ ...pendingDto, items: [{ ...pendingItem, ...invalid }] })
      await assert.rejects(api.shared.dashboard(), { status: 502 })
    }
    reply({ ...pendingDto, me: account('C01') })
    assert.deepEqual((await api.shared.dashboard()).handovers, [])
    const lock = Date.parse('2026-12-20T00:00:00+08:00')
    const slot = { ...db.slots.at(-6), week: '2026-12-21T00:00:00+08:00',
      start: '2026-12-21T01:00:00Z', status: 'PENDING_DROP', collectorId: 'C01' }
    const adminSnapshot = async (status, time, week = slot.week) => {
      reply({ ...dashboard, me: account('A01'), serverTime: new Date(time).toISOString(),
        slots: [{ ...slot, status, week }] })
      const data = await api.shared.dashboard()
      return computeDashboardMetrics(data, Date.parse(data.serverTime))
    }
    for (const week of [slot.week, '2026-12-20T16:00:00Z', '2026-12-21T00:00:00Z']) {
      assert.equal((await adminSnapshot('PENDING_DROP', lock - 1, week)).awaitingDrops[0].id, slot.id)
      assert.equal((await adminSnapshot('PENDING_DROP', lock, week)).awaitingDrops.length, 0)
    }
    assert.equal((await adminSnapshot('CLAIMED', lock - 1)).awaitingDrops.length, 0)
    const end = Date.parse(slot.start) + 15 * 60000
    for (const [time, count] of [[lock - 1, 0], [lock, 1], [end - 1, 1], [end, 0]])
      assert.equal((await adminSnapshot('TEMPORARILY_CLOSED', time)).actionableClosures.length, count)
    assert.equal(localStorage.length, 0)
    assert.equal(calls, 63)
    console.log(calls + ' existing HTTP methods dispatched without mock access')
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
    await assert.rejects(api.auth.login(loginInput), { status: 403, code: 'ACCOUNT_BANNED' })
    globalThis.fetch = async () =>
      Response.json({ email: 'admin@example.org', demoToken: 'secret' })
    assert.deepEqual(await api.admin.account({ action: 'RESEND_INVITE' }), {
      email: 'admin@example.org',
    })
    await checkReportExports(api.admin)
    // Exercise both build configurations even when the production flag is unset.
    const enabled = server.config.define['import.meta.env.VITE_ENABLE_VIRTUAL_CLOCK'] === '"true"'
    const alternate = await createServer({
      define: { 'import.meta.env.VITE_ENABLE_VIRTUAL_CLOCK': JSON.stringify(String(!enabled)) },
      server: { middlewareMode: true, hmr: false, ws: false, watch: null },
      optimizeDeps: { noDiscovery: true },
    })
    try {
      const other = (await alternate.ssrLoadModule('/src/services/index.ts')).api.clock
      const disabled = enabled ? other : clockApi
      const client = enabled ? clockApi : other
      const { authoritativeNow, syncServerTime } = await (enabled ? server : alternate)
        .ssrLoadModule('/src/lib/authoritativeClock.ts')
      const requests = []
      let time = Date.parse('2026-12-26T12:00:00+08:00')
      const iso = () => new Date(time).toISOString()
      const status = () => ({ now: iso(), offsetMs: 0, isVirtual: false, allowRewind: false, canReseed: false })
      syncServerTime(iso())
      globalThis.fetch = async (path, options) => {
        requests.push([path, options.method, options.credentials, options.body])
        return Response.json(status())
      }
      for (const fn of Object.values(disabled)) await assert.rejects(fn(), { status: 403 })
      assert.equal(requests.length, 0)
      for (const [name, body] of [
        ['status'], ['shift', { deltaMs: 60000 }], ['set', { now: '2026-12-26T12:02:00+08:00' }],
        ['jump', { target: 'SHIFT_OPEN' }], ['jump', { target: 'SUN_LOCK' }], ['reset'],
      ]) {
        time += 60000
        assert.deepEqual(await client[name](body), status())
        assert.deepEqual(requests.at(-1), ['/api/v3/clock/' + name,
          name === 'status' ? 'GET' : 'POST', 'include', JSON.stringify(body)])
        assert.ok(authoritativeNow() >= time && authoritativeNow() < time + 5000)
      }
      for (const deltaMs of [0, -1, NaN, Infinity, -Infinity])
        await assert.rejects(client.shift({ deltaMs }), { status: 422 })
      for (const now of ['bad', '2026-12-26T12:00:00+08:00', '2026-12-26T04:00:00Z',
        '2027-02-31T00:00:00Z', '2027-01-01T12:00'])
        await assert.rejects(client.set({ now }), { status: 422 })
      await assert.rejects(client.jump({ target: 'PAST' }), { status: 422 })
      assert.equal(requests.length, 6)
      globalThis.fetch = async () => Response.json({ ...status(), isVirtual: true, offsetMs: 60000 })
      await client.status()
      globalThis.fetch = async () => assert.fail('Unsafe reset dispatched')
      await assert.rejects(client.reset(), { status: 422 })
      for (const patch of [{ now: 'bad' }, { offsetMs: null }, { isVirtual: 0 },
        { allowRewind: true }, { canReseed: true }, { canReseed: undefined }]) {
        globalThis.fetch = async () => Response.json({ ...status(), ...patch })
        await assert.rejects(client.status(), { status: 502 })
      }
      for (const code of [204, 403, 404, 409, 422]) {
        globalThis.fetch = async () => new Response(null, { status: code })
        await assert.rejects(client.status(), { status: code === 204 ? 502 : code })
      }
      assert.equal(Date.now, before)
      assert.equal(localStorage.length, 0)
      console.log('PASS 5 clock routes, disabled stub, response checks and forward-only guards')
    } finally {
      await alternate.close()
    }
  } else {
    const {
      emptySeed,
      loadDb,
      account,
      batchChecksum,
      seed,
      saveDemoDb,
      activeDbKey,
      dbKey,
      demoPhoto: photo,
      expiry,
    } = await server.ssrLoadModule('/src/data/mockDb.ts')
    const format = await server.ssrLoadModule('/src/lib/format.ts')
    const { hour, day, iso, claimLimit } = format
    const reporting = await server.ssrLoadModule('/src/lib/reporting.ts')
    const { getRoleScenarios, reseedDemoAt } = await server.ssrLoadModule('/src/data/demoScenarios.ts')
    const { auth, collector: c, campus: u, guest: g, admin: a, tech: t, staff, shared } = api
    const get = shared.dashboard,
      user = 'TP068419',
      other = 'TP068420',
      mon = Date.parse('2026-12-21T00:00:00+08:00'),
      start = mon + 9 * hour
    const device = {
      category: 'LAPTOP',
      sizeTier: 'LARGE',
      model: 'Test',
      photo,
      isHazardous: false,
    }
    const rejection = { reason: 'CARDBOARD_PAPER_BOX', notes: 'Box', photo }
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
    const metrics = async () => computeDashboardMetrics(await get(), clock)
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
    await test('Authoritative samples, deadlines and immutable batch confirmation', async () => {
      setup('A01')
      save(seed(clock))
      const d = await get()
      assert.equal(d.serverTime, iso(clock))
      assert.equal(d.booth.serverTime, iso(clock))
      const b = d.batches.find((b) => b.status === 'PENDING_ADMIN')
      assert.equal(b.confirmedAt, null)
      await a.confirm({ id: b.id, expectedVersion: b.version, reviewedIds: b.items, reviewConfirmed: true })
      const stamp = iso(clock)
      clock += hour
      const confirmed = (await get()).batches.find((r) => r.id === b.id)
      assert.equal(confirmed.confirmedAt, stamp)
      assert.equal(confirmed.submittedAt, b.submittedAt)
      const { nextDashboardDeadline } = await server.ssrLoadModule('/src/lib/authoritativeClock.ts')
      setup('C01', start - hour)
      assert.equal(nextDashboardDeadline(await get(), clock), start - hour / 2)
      setup()
      const guest = await g.join({ code: (await get()).code })
      assert.equal(guest.serverTime, iso(clock))
      assert.equal((await g.ticket()).serverTime, guest.serverTime)
    })
    await test('Clock boundaries for strikes, booth admission, QR expiry, SLA and live reports', async () => {
      const { activeStrikeIds, acceptsCheckIn, voucherStatus } = await server.ssrLoadModule('/src/lib/timeDisplay.ts')
      const { getLiveSlaMeta } = await server.ssrLoadModule('/src/shared/components/BatchArtifacts.tsx')
      const { buildValidatedReportSummary } = await server.ssrLoadModule('/src/roles/admin/components/reportUtils.ts')
      const now = Date.parse('2026-12-26T12:00:00+08:00')
      const db = seed(now)
      const user = { strikeCount: 1, strikesExpireAt: iso(now), strikes: [
        { id: 'new', at: iso(now - day) }, { id: 'old', at: iso(now - 200 * day), active: false },
      ] }
      assert.deepEqual([...activeStrikeIds(user, now - 1)], ['new'])
      assert.equal(activeStrikeIds(user, now).size, 0)
      assert.deepEqual([...activeStrikeIds({ ...user, strikesPaused: true }, now)], ['new'])
      const booth = { status: 'OPEN', checkInOpen: true, checkInUntil: iso(now) }
      assert.ok(acceptsCheckIn(booth, now - 1))
      assert.equal(acceptsCheckIn({ ...booth, checkInOpen: false }, now - 1), false)
      assert.equal(acceptsCheckIn(booth, now), false)
      const voucher = { status: 'ACTIVE', expiresAt: iso(now) }
      assert.equal(voucherStatus(voucher, now - 1), 'ACTIVE')
      assert.equal(voucherStatus(voucher, now), 'EXPIRED')
      const live = { status: 'INSPECTING', slaDueAt: iso(now) }
      assert.equal(getLiveSlaMeta(live, now).label, 'Due now')
      assert.equal(getLiveSlaMeta(live, now + 1).label, 'Overdue <1h')
      const settled = db.items.find(i => i.id === 'APC-000113')
      assert.equal(settled.slaOutcome, 'ON_TIME')
      assert.equal(getLiveSlaMeta(settled, now).label, 'SLA Settled')
      const paused = getLiveSlaMeta({ ...live, slaDueAt: null }, now)
      assert.equal(paused.label, 'SLA Paused')
      assert.equal(paused.isOverdue, false)
      const totals = ms => buildValidatedReportSummary(db.items, db.batches, { period: 'Yearly', year: 2026 }, ms).totalItems
      const last = Math.max(...db.items.filter(i => ['REUSED', 'RECYCLED'].includes(i.status)).map(i => Date.parse(i.disposedAt)))
      assert.ok(totals(last - 1) < totals(last))
      assert.equal(totals(now), 9)
    })
    await test('Demo clock accepts signed shifts and strict MYT instants', async () => {
      const demo = await server.ssrLoadModule('/src/lib/demoClock.ts')
      const { formatDemoMytInput: formatInput, parseDemoMytInput: parseInput } = demo
      for (const value of ['', '2026-02-29T12:00', '2026-04-31T12:00', '2026-12-31T24:00',
        '2026-01-01T12:60', '2026-01-01T12:00Z']) assert.equal(parseInput(value), null)
      assert.equal(parseInput('2024-02-29T00:00'), Date.parse('2024-02-28T16:00:00Z'))
      demo.setDemoTime(parseInput('2027-01-01T00:15'))
      demo.advanceDemoClock(-day)
      assert.equal(formatInput(demo.getVirtualNow()), '2026-12-31T00:15')
      demo.advanceDemoClock(-7 * day)
      assert.equal(formatInput(demo.getVirtualNow()), '2026-12-24T00:15')
      demo.advanceDemoClock(8 * day)
      assert.equal(formatInput(demo.getVirtualNow()), '2027-01-01T00:15')
      const snapshot = demo.getDemoClockState()
      for (const invalid of [NaN, Infinity, -Infinity, Number.MAX_VALUE]) {
        demo.setDemoTime(invalid)
        demo.advanceDemoClock(invalid)
        assert.deepEqual(demo.getDemoClockState(), snapshot)
      }
      demo.setDemoEnabled(false)
      assert.equal(demo.getVirtualNow(), clock)
      localStorage.clear()
    })
    await test('Admin name changes are scoped, audited, retry safe and conflict checked', async () => {
      setup('A01')
      await get()
      const target = (id) => read().accounts.find((row) => row.id === id)
      const status = (id, value) => {
        const db = read()
        db.accounts.find((row) => row.id === id).status = value
        save(db)
      }
      const logs = () => read().auditLogs.filter((row) => row.action === 'ADMIN_PROFILE_UPDATED')
      status(other, 'SUSPENDED')
      for (const id of [user, other, 'C01', 'T01', 'A01']) {
        const before = target(id)
        const name = "李 Anne-Marie O'Neil"
        const input = { id, name: '  ' + name + '  ', expectedName: before.name }
        const countBefore = logs().length
        await a.updateProfile(input)
        await a.updateProfile(input)
        await fail(a.updateProfile({ ...input, name: 'Stale' }))
        assert.deepEqual(target(id), { ...before, name })
        assert.equal(logs().length, countBefore + 1)
        const entry = logs()[0]
        assert.equal(entry.actor, 'A01')
        assert.equal(entry.ref, id)
        assert.equal(entry.detail, `Name changed from "${before.name}" to "${name}"`)
      }
      assert.equal((await get()).me.name, target('A01').name)
      const edit = { id: user, expectedName: target(user).name, name: 'Correction' }
      for (const patch of [
        { name: ' ' }, { name: 'x'.repeat(101) }, { name: 'A\nB' }, { name: null },
        { id: '' }, { expectedName: undefined }, { email: 'a@apu.edu.my' },
        { role: 'ADMIN' }, { status: 'BANNED' }, { accountCode: 'X' },
      ]) await fail(a.updateProfile({ ...edit, ...patch }), 422)
      await fail(a.updateProfile({ ...edit, id: 'missing' }), 400)
      for (const [id, value] of [[other, 'BANNED'], ['C02', 'INVITED'], ['T02', 'DEACTIVATED']]) {
        status(id, value)
        await fail(a.updateProfile({ ...edit, id, expectedName: target(id).name }))
      }
      sessionStorage.clear()
      await fail(a.updateProfile(edit), 403)
      for (const id of [user, 'C01', 'T01', 'A01']) {
        if (id === 'A01') status(id, 'DEACTIVATED')
        actor(id)
        await fail(a.updateProfile(edit), 403)
      }
      assert.equal(logs().length, 5)
      assert.equal(target(user).name, edit.expectedName)
    })
    await test('Admin PDF exports persist verified snapshots across MYT years', async () => {
      setup('A01', Date.parse('2026-12-26T12:00:00+08:00'))
      const legacy = seed(clock)
      delete legacy.reportExports
      save(legacy)
      assert.deepEqual(await a.listReportExports(), [])
      const input = { period: 'YEARLY', dateStart: '2026-01-01', dateEnd: '2026-12-31' }
      for (const patch of [
        { period: 'ALL_TIME' }, { period: 'ALL_TIME', dateStart: null }, { dateStart: null }, { dateEnd: null },
        { period: 'Semester' }, { format: 'CSV' }, { dateStart: '2026-02-30' },
        { dateEnd: 'bad' }, { dateEnd: '2025-12-31' }, { dateEnd: '2026-12-30' },
      ]) await fail(a.createReportExport({ ...input, ...patch }), 422)
      const result = await a.createReportExport(input)
      assert.equal(result.id, 'RPT-0001')
      assert.equal(result.requestedBy.id, 'A01')
      assert.equal(result.format, 'PDF')
      assert.equal(result.status, 'COMPLETED')
      assert.equal(result.snapshot.report.totalKg, 30.66)
      assert.equal(result.snapshot.trend.length, 12)
      assert.deepEqual(read().reportExports, [result])
      const frozen = structuredClone(result)
      result.snapshot.report.totalKg = 0
      const db = read()
      db.items = db.items.filter((item) => item.status !== 'REUSED')
      save(db)
      clock = Date.parse('2026-12-31T16:01:00Z')
      const later = await a.createReportExport(input)
      assert.equal(later.id, 'RPT-0002')
      assert.equal(later.snapshot.report.totalKg, 25)
      assert.deepEqual(await a.listReportExports(), [later, frozen])
      for (const id of ['C01', 'T01', user]) {
        actor(id)
        await fail(a.listReportExports(), 403)
        await fail(a.createReportExport(input), 403)
      }
      assert.deepEqual(read().reportExports, [later, frozen])
      actor('A01')
      const allTime = await a.createReportExport({ period: 'ALL_TIME', dateStart: null, dateEnd: null })
      assert.equal(allTime.id, 'RPT-0003')
      assert.equal(allTime.period, 'ALL_TIME')
      assert.deepEqual([allTime.dateStart, allTime.dateEnd], [null, null])
      assert.match(allTime.snapshot.dateDisplay, /^\d{2} [A-Z][a-z]{2} \d{4} – \d{2} [A-Z][a-z]{2} \d{4}$/)
      const damaged = read()
      damaged.batches.find((batch) => batch.status === 'CONFIRMED').itemSnapshots = []
      save(damaged)
      await fail(a.createReportExport(input), 502)
      assert.deepEqual(await a.listReportExports(), [allTime, later, frozen])
    })

    const handoverInput = (ids) => ({
      ids,
      slotId: slot.id,
      placementConfirmed: true,
      expectedRevision: read().slots.find((s) => s.id === slot.id).handoverRevision,
    })
    const review = (h) => ({ id: h.id, reviewedIds: h.items })
    const batchInput = (ids) => ({
      ids,
      recyclerId: 'REC-001',
      recyclerName: 'GreenTech Certified Recycling',
      handoverPhoto: photo,
      reviewConfirmed: true,
    })
    const confirmation = (b) => ({
      ...review(b),
      expectedVersion: b.version,
      reviewConfirmed: true,
    })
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
    await test('Both Wednesday sessions close at 23:59 MYT on Tuesday', async () => {
      for (const hour of ['09', '15']) {
        const before = Date.parse('2026-12-29T23:58:59.999+08:00')
        setup(user, before)
        const db = emptySeed(before)
        const target = db.slots.find(s => Date.parse(s.start) === Date.parse(`2026-12-30T${hour}:00:00+08:00`))
        const friday = db.slots[4]
        for (const s of [target, friday]) Object.assign(s, { status: 'CLAIMED', collectorId: 'C01' })
        save(db)
        const reserve = (s) => u.book({ slotId: s.id, items: [device], ownershipConfirmed: true })
        assert.equal((await reserve(target)).slotId, target.id)
        save(db)
        const closed = { status: 409, message: 'Booking window closed.' }
        clock = before + 1
        await assert.rejects(reserve(target), closed)
        clock = Date.parse('2026-12-30T00:49:00+08:00')
        await assert.rejects(reserve(target), closed)
        const { id } = await reserve(friday)
        await assert.rejects(u.reschedule({ id, slotId: target.id }), closed)
        assert.equal(read().bookings.find(b => b.id === id).slotId, friday.id)
      }
    })
    async function priority(withThird = false) {
      const db = setup(user, mon - 2 * hour)
      if (withThird) {
        db.accounts.push(
          account('TP070001', 'Third donor', 'CAMPUS_USER', 'third@mail.apu.edu.my', clock, 8),
        )
        save(db)
      }
      await book()
      actor(other)
      await book()
      if (withThird) {
        actor('TP070001')
        await book()
      }
      actor('C01')
      clock = start - hour
      await c.confirmOpening(slot)
      clock = start
      await c.open(slot)
      const { code } = await get()
      await g.join({ code })
      localStorage.removeItem(dbKey + '.guest')
      await g.join({ code })
      if (withThird) {
        localStorage.removeItem(dbKey + '.guest')
        await g.join({ code })
      }
    }
    await test('D06–D08 five bookings, paused call and mixed declarations', async () => {
      const db = setup(user, mon - 2 * hour)
      for (let i = 1; i <= 3; i++) {
        const id = 'TP07000' + i
        db.accounts.push(
          account(id, 'Donor ' + i, 'CAMPUS_USER', id + '@mail.apu.edu.my', clock, 7 + i),
        )
      }
      save(db)
      const donors = db.accounts.filter((a) => a.role === 'CAMPUS_USER')
      for (const [i, donor] of donors.entries()) {
        actor(donor.id)
        const b = await u.book({
          slotId: slot.id,
          items: Array(i + 1).fill(device),
          ownershipConfirmed: true,
        })
        assert.equal(b.number, 'B00' + (i + 1))
        assert.equal(b.items.length, i + 1)
      }
      actor('C01')
      clock = start - hour
      await c.confirmOpening(slot)
      assert.equal(read().slots[0].status, 'CONFIRMED')
      clock = start
      await c.open(slot)
      await next()
      clock += 43000
      await c.pause(slot)
      const paused = read()
      assert.equal(paused.slots[0].status, 'PAUSED')
      assert.deepEqual(
        paused.tickets.map((t) => t.number),
        ['B001', 'B002', 'B003', 'B004', 'B005'],
      )
      assert.equal(paused.tickets[0].remaining, 17000)
      assert.equal(paused.tickets[0].deadline, null)
      clock += 60000
      await c.resume(slot)
      assert.equal(read().tickets[0].deadline, clock + 17000)
      for (const [index, ticket] of paused.tickets.entries()) {
        const { id } = ticket
        await c.serve({ id })
        for (const [j, dec] of paused.bookings[index].items.entries()) {
          const input = { id, declaration: dec.id, expectedVersion: 0 }
          if (index === 4 && j === 0) await c.accept({ ...input, device })
          else if (index === 4 && j === 1) await c.reject({ ...input, ...rejection })
          else await c.missing(input)
          if (index === 4 && j === 2) {
            const state = read()
            const rows = state.bookings[index].items
            assert.deepEqual(
              rows.map((i) => i.status),
              ['ACCEPTED', 'REJECTED', 'MISSING', 'PENDING', 'PENDING'],
            )
            assert.equal(rows[0].itemId, state.items[0].id)
            assert.equal(rows[1].rejectionId, state.rejections[0].id)
            await fail(c.completeVisitAndCallNext({ id }))
          }
        }
        assert.equal(read().tickets[index].status, 'SERVING')
        await c.completeVisitAndCallNext({ id })
      }
      assert.ok(read().bookings.every((b) => b.status === 'COMPLETED'))
    })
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
    await test('D07 completed P1 stays out of the skipped P2/P3 rotation', async () => {
      await priority(true)
      const first = await next()
      await c.serve(first)
      await c.missing({ ...first, declaration: 'DEC-001', expectedVersion: 0 })
      await c.completeVisitAndCallNext(first)
      clock += 60000
      await c.skip({ id: read().tickets.find((t) => t.status === 'CALLED').id })
      await skip()
      assert.equal(read().tickets[0].status, 'COMPLETED')
      assert.deepEqual((await g.ticket()).queueBoard.upNext, [
        'Q001',
        'B002',
        'B003',
        'Q002',
        'Q003',
      ])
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
      // Removed visits do not free previously issued slot-local numbers.
      assert.equal(read().tickets.at(-1).ticketCode, 'Q003')
      assert.equal(read().tickets.at(-1).entrySource, 'MISSED_BOOKING_OPT_IN')
    })
    await test('Priority explicit completion + atomic call', async () => {
      await priority()
      const x = await next()
      await c.serve(x)
      await fail(c.completeVisitAndCallNext(x))
      await c.missing({ ...x, declaration: 'DEC-001', expectedVersion: 0 })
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
    await test('Rewind reconciles guest and account cooldowns without changing strike history', async () => {
      for (const guest of [true, false]) {
        setup()
        const code = (await get()).code
        if (guest) await g.join({ code })
        else {
          actor(user)
          await u.join({ code })
          actor('C01')
          await skip()
        }
        await skip()
        const eviction = read().tickets[0]
        assert.equal(eviction.skips, guest ? 1 : 2)
        assert.equal(Date.parse(eviction.cooldownUntil) - clock, 300000)
        const strikes = read().accounts.flatMap(a => a.strikes)
        assert.equal(strikes.length, guest ? 0 : 1)
        const issued = clock
        clock -= 8 * day
        assert.equal(await g.ticket(), null)
        const db = read()
        assert.equal(db.tickets[0].cooldownUntil, undefined)
        assert.equal(db.tickets[0].status, 'EVICTED')
        assert.deepEqual(db.accounts.flatMap(a => a.strikes), strikes)
        clock = issued
        const fresh = (await get()).code
        if (guest) await g.join({ code: fresh })
        else {
          actor(user)
          await u.join({ code: fresh })
        }
      }
    })
    await test('Strict mock deadline repair, guest identity and demo replacement', async () => {
      const { resetDemoDb, saveDemoDb } = await server.ssrLoadModule('/src/data/mockDb.ts')
      setup()
      await g.join({ code: (await get()).code })
      await skip()
      const seed = read()
      const identity = localStorage.getItem(dbKey + '.guest')
      for (const until of ['bad', null, iso(clock + 300001), iso(clock + 8 * day)]) {
        const db = structuredClone(seed)
        db.tickets[0].cooldownUntil = until
        save(db)
        assert.equal(await g.ticket(), null)
        assert.equal(read().tickets[0].cooldownUntil, undefined)
      }
      for (const reset of [() => reseedDemoAt(clock), resetDemoDb]) {
        saveDemoDb(seed)
        assert.equal((await g.ticket()).status, 'EVICTED')
        reset()
        assert.equal(await g.ticket(), null)
        assert.equal(localStorage.getItem(dbKey + '.guest'), identity)
      }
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
      const code = visitor && read().accounts.find(x => x.id === visitor).accountCode
      await c.direct({ visitor: code, override })
      return { id: read().tickets.at(-1).id }
    }
    await test('5 combined submissions, rejection privacy and direct override', async () => {
      setup()
      let x = await direct()
      for (let j = 0; j < 3; j++) await c.accept({ ...x, device, expectedVersion: j })
      await c.reject({ ...x, ...rejection, expectedVersion: 3 })
      await c.reject({ ...x, ...rejection, expectedVersion: 4 })
      assert.equal(read().tickets[0].status, 'SERVING')
      await fail(c.accept({ ...x, device, expectedVersion: 5 }))
      await fail(c.reject({ ...x, ...rejection, expectedVersion: 5 }))
      await c.finish(x)
      actor(other)
      assert.equal((await get()).rejections.length, 0)
      actor(user)
      assert.equal((await get()).rejections.length, 2)
      actor('C01')
      x = await direct('', true)
      const reasons = [
        'HOUSEHOLD_PLASTIC_PACKAGING',
        'CARDBOARD_PAPER_BOX',
        'GENERAL_HOUSEHOLD_TRASH',
        'NON_ELECTRONIC_GLASS_METAL',
        'LIQUID_CHEMICAL_CONTAINER',
        'OTHER_NON_EWASTE',
      ]
      for (const [expectedVersion, reason] of reasons.entries())
        await c.reject({ ...x, ...rejection, reason, expectedVersion })
      const rows = read().rejections.filter((r) => r.ticketId === x.id)
      assert.deepEqual(rows.map((r) => r.reason).sort(), reasons.sort())
      assert.ok(
        rows.every(
          (r) =>
            r.photo &&
            r.donorUserId === null &&
            read().auditLogs.some((l) => l.action === 'COL-15' && l.ref === r.id),
        ),
      )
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
        return c.handover(handoverInput(ids))
      }
      assert.equal((await hand(3)).assignedTechId, 'T01')
      assert.equal((await hand(1)).assignedTechId, 'T02')
      const h = await hand(1)
      assert.equal(h.assignedTechId, 'T02')
      await c.cancelHandover(h)
      const cancelled = read()
      assert.equal(cancelled.handovers.find((row) => row.id === h.id).status, 'CANCELLED')
      for (const id of h.items) {
        const row = cancelled.items.find((i) => i.id === id)
        assert.deepEqual(
          [row.status, row.handoverId, row.ownerTechId, row.slaDueAt],
          ['RECEIVED', null, null, null],
        )
      }
      actor('T02')
      await fail(t.receive(review(h)))
    })
    await test('D01 stakes 75/50/25/0, reset floor and completion of an existing claim', async () => {
      const db = setup('C01', start - hour)
      // Two shifts in this week, then one missed and one already claimed next week.
      for (const s of db.slots.slice(6, 8))
        Object.assign(s, { collectorId: 'C01', status: 'CLAIMED' })
      save(db)
      const reset = { id: 'C01', action: 'RESET_STAKE', reason: 'Attendance reviewed' }
      for (const [n, s] of [null, slot, second, db.slots[6]].entries()) {
        if (s) clock = Date.parse(s.start) - hour / 2
        const { me } = await get()
        assert.equal(me.depositStakePts, 75 - 25 * n)
        assert.equal(claimLimit(me.depositStakePts), 3 - n)
        if (n === 2) {
          actor('A01')
          await fail(a.account(reset))
          actor('C01')
        }
      }
      const locked = read()
      const duty = db.slots[7]
      clock = Date.parse(duty.start) - hour
      await c.confirmOpening(duty)
      clock += hour
      await c.open(duty)
      clock += 2 * hour
      assert.equal((await get()).me.depositStakePts, 30)
      save(locked)
      clock = Date.parse(db.slots[6].start) - hour / 2
      actor('A01')
      assert.deepEqual((await metrics()).lockedCollectors.map(c => c.id), ['C01'])
      await a.account(reset)
      assert.equal((await metrics()).lockedCollectors.length, 0)
      assert.equal(read().accounts.find((a) => a.id === 'C01').depositStakePts, 75)
      assert.equal(read().opsLedger[0].type, 'STAKE_ADMIN_RESET')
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
        [5, 25, 75],
      )
      assert.deepEqual(
        d.opsLedger.map((l) => [l.dimension, l.creditAccount, l.amount]),
        [
          ['STAFF_OPS_POINTS', 'STAFF_OPS_POINTS', 5],
          ['COLLECTOR_DEPOSIT_STAKE', 'COLLECTOR_DEPOSIT_STAKE', 25],
          ['COLLECTOR_DEPOSIT_STAKE', 'COLLECTOR_DEPOSIT_STAKE', 75],
        ],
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
        const mail = read().emails[0]
        assert.equal(mail.purpose, 'URGENT_BOOTH_CLOSURE')
        assert.ok(
          read().notifications.some(
            (n) => n.kind === mail.purpose && n.refId === mail.ref && n.at === mail.at,
          ),
        )
        actor(user)
        assert.equal((await get()).me.strikeCount, 0)
      }
    })
    await test('Weekly miss requires all five conditions and settles once', async () => {
      for (const except of [
        'none',
        'full',
        'young',
        '27 days',
        'missed',
        'worked',
        'prior',
        'two prior',
      ]) {
        const db = setup()
        clock = mon + 7 * day - 60000
        const col = db.accounts.find((x) => x.id === 'C01')
        col.createdAt = iso(
          clock - 28 * day + (except === 'young' ? 1 : except === '27 days' ? day : 0),
        )
        col.opsPointsBalance = 15
        db.slots = db.slots.slice(0, 1)
        Object.assign(slot, {
          emptySlotsAtLock: except === 'full' ? 0 : 1,
          status: except === 'worked' ? 'COMPLETED' : 'TEMPORARILY_CLOSED',
          missed: except === 'missed',
        })
        if (except === 'prior' || except === 'two prior')
          for (let j = 1; j <= (except === 'prior' ? 3 : 2); j++)
            db.slots.push({
              ...slot,
              id: 'past' + j,
              status: 'COMPLETED',
              week: iso(mon - j * 7 * day),
              start: iso(start - j * 7 * day),
              emptySlotsAtLock: 0,
            })
        save(db)
        await get()
        assert.equal(
          (await get()).me.opsPointsBalance,
          ['none', 'two prior'].includes(except) ? 5 : 15,
          except,
        )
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
        await fail(shared.read({ id: 'N-1' }), 403)
        actor('A01')
        const cmd = { id: user, action: 'UNSUSPEND' }
        assert.deepEqual((await metrics()).suspendedUsers.map(u => u.id), [user])
        await fail(a.account({ ...cmd, reason: ' ' }), 422)
        await a.account({ ...cmd, reason: 'Reviewed' })
        assert.equal((await metrics()).suspendedUsers.length, 0)
        const restored = await login(user)
        assert.equal(restored.strikesExpireAt, iso(expiry(iso(clock))))
        assert.deepEqual(
          [restored.status, restored.strikeCount, restored.strikesPaused],
          ['ACTIVE', n, false],
        )
        assert.ok(
          read().auditLogs.some(
            (l) =>
              l.action === 'ACCOUNT_UNSUSPENDED' &&
              l.ref === user &&
              l.at === iso(clock) &&
              l.detail === 'Reviewed',
          ),
        )
        clock += 300000
      }
      clock += 365 * day
      await assert.rejects(auth.login({ identity: read().accounts.find(x => x.id === user).email, password: 'password123' }), {
        code: 'ACCOUNT_BANNED',
      })
    })
    async function receive(visitor = user) {
      setup()
      const x = await direct(visitor)
      const { id } = await c.accept({ ...x, device, expectedVersion: 0 })
      await c.finish(x)
      const h = await c.handover(handoverInput([id]))
      actor(h.assignedTechId)
      await t.receive(review(h))
      return { id }
    }
    const reuse = { recycle: false, wipe: 'NO_STORAGE' }
    await test('W01 same-unit retry before and after real edit, scoped audit', async () => {
      const x = await receive()
      for (const kg of [-0.001, 0, 0.011, NaN]) await fail(t.weigh({ ...x, kg }), 422)
      const edits = async () =>
        (await get()).auditLogs.filter((l) => l.action === 'WEIGHT_EDITED').length
      await t.weigh({ ...x, kg: 1 })
      await t.weigh({ ...x, kg: 1.0 })
      assert.equal(await edits(), 0)
      await t.weigh({ ...x, kg: 1.25 })
      await t.weigh({ ...x, kg: 1.25 })
      assert.equal(await edits(), 1)
      actor('T02')
      assert.equal(await edits(), 0)
    })
    await test('Overdue SLA zero once, repaired Eco unaffected', async () => {
      const x = await receive()
      await t.weigh({ ...x, kg: 1.25 })
      await t.repair({ ...x, track: 'SOFTWARE' })
      assert.equal(read().items[0].activeRepairTrack, 'SOFTWARE')
      clock += 120 * hour + 1000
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
      assert.equal(read().items[0].donorUserId, null)
      checkAwards(read(), read().items[0])
    })
    await test('RM 12.50, no rounding or overdraft', async () => {
      const db = setup()
      db.accounts.find((a) => a.id === 'C01').opsPointsBalance = 12.51
      save(db)
      await fail(staff.payout({ idempotencyKey: crypto.randomUUID(), amount: 12.501 }), 422)
      assert.equal(
        (await staff.payout({ idempotencyKey: crypto.randomUUID(), amount: 12.5 })).amount,
        12.5,
      )
      assert.equal((await get()).me.opsPointsBalance, 0.01)
      await fail(staff.payout({ idempotencyKey: crypto.randomUUID(), amount: 0.02 }), 422)
    })
    await test('Five explicit materials, immutable snapshot, confirm once and report', async () => {
      const x = await receive()
      await t.weigh({ ...x, kg: 1.25 })
      const close = (materials) => t.close({ ...x, ...reuse, recycle: true, materials })
      for (const pcbKg of [undefined, '', -0.001, 0.001, 1])
        await fail(close({ ...mat, pcbKg }), 422)
      await close(mat)
      const b = await t.batch(batchInput([x.id]))
      assert.deepEqual(b.materialsTotal, { ...mat, otherNote: null })
      assert.equal(b.itemSnapshots[0].materials.otherNote, 'glass')
      actor('A01')
      assert.equal((await get()).report.RECYCLED.count, 0)
      assert.deepEqual((await metrics()).pendingBatches.map(row => row.id), [b.id])
      await a.confirm(confirmation(b))
      assert.equal((await metrics()).pendingBatches.length, 0)
      await fail(a.confirm(confirmation(b)))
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
      const lockedUntil = iso(clock + 1800000)
      for (let j = 1; j <= 4; j++)
        await assert.rejects(a.account(cmd), {
          status: 403,
          code: 'PASSKEY_INVALID',
          remainingAttempts: 5 - j,
        })
      await assert.rejects(a.account(cmd), { status: 403, code: 'PASSKEY_LOCKED', lockedUntil })
      cmd.passkey = 'APCycle-Demo-2026'
      clock += 1800000 - 1
      await assert.rejects(a.account({ ...cmd, id: other }), {
        status: 403,
        code: 'PASSKEY_LOCKED',
        lockedUntil,
      })
      clock++
      await a.account(cmd)
    })
    await test('Campus identity, generated codes, exact email domains and public login', async () => {
      setup()
      const { campusUserLabel } = await server.ssrLoadModule('/src/lib/accountIdentity.ts')
      const password = 'password123'
      const register = email => auth.register({ name: 'Campus Test', email, password })
      for (const email of ['a@gmail.com', 'a@apu.edu.my.example.com', 'a@other.apu.edu.my', 'a..b@apu.edu.my'])
        await fail(register(email), 422)
      const codes = new Set()
      for (const [email, label] of [['a@mail.apu.edu.my', 'Student'], ['b@apu.edu.my', 'Staff']]) {
        const ch = await register(' ' + email.toUpperCase() + ' ')
        await fail(register(email))
        const account = await auth.verifyEmail({ email, token: ch.demoToken })
        assert.equal(account.role, 'CAMPUS_USER')
        assert.equal(campusUserLabel(account.email), label)
        assert.equal(account.campusId, undefined)
        assert.match(account.accountCode, /^ACC-2026-\d{6}$/)
        assert.notEqual(account.id, account.accountCode)
        codes.add(account.accountCode)
        await fail(register(email))
        for (const identity of [email, ' ' + email.toUpperCase() + ' ']) {
          await auth.logout()
          assert.equal((await auth.login({ identity, password })).id, account.id)
        }
        await auth.logout()
        await fail(auth.login({ identity: email, password: 'wrongpassword' }), 403)
        for (const identity of [account.accountCode, account.accountCode.toLowerCase(), account.id,
          user, 'TP068419', 'SF123456', 'A01', 'C01', 'T01', '', 'bad@', 'a..b@example.com', 'unknown@example.com'])
          await fail(auth.login({ identity, password }), 403)
      }
      assert.equal(codes.size, 2)
      const legacy = await auth.register({ id: 'A01', name: 'Legacy', email: 'legacy@apu.edu.my', password })
      assert.notEqual((await auth.verifyEmail({ email: legacy.email, token: legacy.demoToken })).id, 'A01')
    })
    await test('Consecutive campus verifications and invitations share the persisted MYT sequence', async () => {
      setup('A01')
      save(seed(clock))
      const verify = async email => {
        const ch = await auth.register({ name: 'New User', email, password: 'password123' })
        return auth.verifyEmail({ email, token: ch.demoToken })
      }
      const first = await verify('first@mail.apu.edu.my')
      const second = await verify('second@apu.edu.my')
      assert.notEqual(first.accountCode, second.accountCode)
      actor('A01')
      await a.invite({ role: 'TECHNICIAN', name: 'New Tech', email: 'newtech@example.com' })
      const db = read()
      const codes = db.accounts.map(a => a.accountCode)
      assert.equal(new Set(codes).size, codes.length)
      assert.deepEqual([first.accountCode, second.accountCode,
        db.accounts.find(a => a.email === 'newtech@example.com').accountCode],
        ['ACC-2026-000011', 'ACC-2026-000012', 'ACC-2026-000013'])
      db.sequences['ACC-2026-'] = 40
      save(db)
      assert.equal((await verify('third@apu.edu.my')).accountCode, 'ACC-2026-000041')
      clock = Date.parse('2027-01-01T00:00:00+08:00')
      assert.equal((await verify('fourth@apu.edu.my')).accountCode, 'ACC-2027-000001')
    })
    await test('Ambiguous legacy account codes cannot start a direct visit', async () => {
      const db = setup()
      const visitor = db.accounts.find(a => a.id === user).accountCode
      db.accounts.find(a => a.id === other).accountCode = visitor
      save(db)
      await fail(c.direct({ visitor, override: false }), 409)
      assert.deepEqual(read().tickets, [])
    })
    await test('AM and PM drops change exactly one claim, audit and recipient notification', async () => {
      for (const index of [0, 1]) {
        const db = setup()
        const pair = db.slots.slice(6, 8)
        for (const s of pair) Object.assign(s, { status: 'CLAIMED', collectorId: 'C01' })
        save(db)
        const { id } = pair[index]
        const sibling = pair[1 - index]
        await c.drop({ id, reason: 'Conflict' })
        const saved = read()
        assert.deepEqual(saved.slots.find(s => s.id === sibling.id), sibling)
        assert.deepEqual(saved.auditLogs.filter(l => l.action === 'DROP_REQUESTED').map(l => l.ref), [id])
        assert.deepEqual(saved.notifications.filter(n => n.kind === 'DROP_REQUESTED')
          .map(n => [n.userId, n.refId]), [['A01', id]])
        for (const role of ['C01', 'A01']) {
          actor(role)
          const { slots } = await get()
          assert.equal(slots.find(s => s.id === id).status, 'PENDING_DROP')
          assert.equal(slots.find(s => s.id === sibling.id).status, 'CLAIMED')
        }
      }
    })
    await test('Personal email invitations activate for every staff role', async () => {
      setup('A01')
      for (const role of ['ADMIN', 'TECHNICIAN', 'COLLECTOR']) {
        actor('A01')
        const email = role.toLowerCase() + '+staff@gmail.com'
        const invite = { role, name: 'Invited', email, ...(role === 'ADMIN' ? { passkey: 'APCycle-Demo-2026' } : {}) }
        await fail(a.invite({ ...invite, email: 'invalid@' }), 422)
        const ch = await a.invite(invite)
        await fail(a.invite({ ...invite, email: email.toUpperCase() }))
        const input = { email, token: ch.demoToken, password: 'activated123' }
        await fail(auth.activate({ ...input, token: 'bad' }), 403)
        const account = await auth.activate(input)
        assert.equal(account.role, role)
        assert.equal(account.status, 'ACTIVE')
        assert.match(account.accountCode, /^ACC-2026-\d{6}$/)
        await fail(auth.activate(input))
        await auth.logout()
        for (const identity of [account.accountCode, account.accountCode.toLowerCase(), account.id])
          await fail(auth.login({ identity, password: input.password }), 403)
        assert.equal((await auth.login({ identity: email, password: input.password })).id, account.id)
      }
    })
    await test('Direct walk-in resolves public identities and rejects private or ineligible ones', async () => {
      for (const domain of ['mail.apu.edu.my', 'apu.edu.my']) {
        for (const byCode of [true, false]) {
          const db = setup()
          const donor = db.accounts.find(x => x.id === user)
          donor.email = 'donor@' + domain
          save(db)
          const walk = visitor => c.direct({ visitor, override: false })
          for (const value of [user, 'SF123456', 'C01', ' ', db.accounts[0].accountCode, 'a@gmail.com'])
            await fail(walk(value))
          for (const status of ['SUSPENDED', 'BANNED', 'ACTIVE']) {
            donor.status = status
            donor.verified = status !== 'ACTIVE'
            save(db)
            await fail(walk(donor.accountCode))
          }
          donor.verified = true
          save(db)
          await walk(byCode ? donor.accountCode.toLowerCase() : donor.email.toUpperCase())
          const dashboard = await get()
          assert.equal(dashboard.tickets[0].visitorAccountCode, donor.accountCode)
          assert.equal(dashboard.tickets[0].donorUserId, user)
          assert.deepEqual(dashboard.accounts, [])
        }
      }
    })
    await test('Admin invite validates before counting failures and shares the actor lock', async () => {
      const db = setup('A01')
      const inv = { name: 'New Admin', email: 'new.admin@gmail.com', role: 'ADMIN' }
      const wrong = { ...inv, passkey: 'wrong' }
      const correct = { ...inv, passkey: 'APCycle-Demo-2026' }
      await fail(a.invite(inv), 422)
      await fail(a.invite({ ...wrong, name: ' ' }), 422)
      await fail(a.invite({ ...wrong, email: 'bad@@example.org' }), 422)
      await fail(a.invite({ ...wrong, email: db.accounts.find(x => x.id === 'A01').email }), 409)
      const pendingEmail = 'pending@apu.edu.my'
      await auth.register({ name: 'Pending', email: pendingEmail, password: 'password123' })
      await fail(a.invite({ ...wrong, email: pendingEmail.toUpperCase() }), 409)
      assert.equal(read().passkeyAttempts.A01, undefined)
      for (let remainingAttempts = 4; remainingAttempts > 0; remainingAttempts--) {
        await assert.rejects(a.invite(wrong), {
          status: 403, code: 'PASSKEY_INVALID', remainingAttempts,
        })
      }
      const lockedUntil = iso(clock + 1800000)
      const locked = { status: 403, code: 'PASSKEY_LOCKED', lockedUntil, remainingAttempts: 0 }
      await assert.rejects(a.invite(wrong), locked)
      clock += 1000
      await assert.rejects(a.invite(correct), locked)
      assert.equal(read().passkeyAttempts.A01.lockedUntil, Date.parse(lockedUntil))
      assert.equal(read().accounts.length, db.accounts.length)
      for (const role of ['COLLECTOR', 'TECHNICIAN']) {
        const email = role.toLowerCase() + '.new@gmail.com'
        assert.equal((await a.invite({ name: 'New Staff', email, role })).email, email)
      }
      clock = Date.parse(lockedUntil)
      assert.equal((await a.invite(correct)).email, inv.email)
      assert.equal(read().passkeyAttempts.A01, undefined)
    })
    await test('T02 requires activation, persists standing and invalidates Admin dashboards', async () => {
      const { demoAccounts, subscribeScope } = await server.ssrLoadModule('/src/services/index.ts')
      const technician = (db) => db.accounts.find((x) => x.id === 'T02')
      const switchable = () => demoAccounts().some((x) => x.id === 'T02')
      setup('A01')
      assert.ok(switchable())
      assert.equal((await login('T02')).status, 'ACTIVE')
      actor('A01')
      save(seed(clock))
      const before = await get()
      const invited = technician(before)
      assert.equal(invited.accountCode, 'ACC-2026-000005')
      assert.equal(invited.status, 'INVITED')
      assert.equal(invited.verified, false)
      assert.equal(before.accounts.filter((x) => x.status === 'INVITED').length, 1)
      assert.ok(!switchable())
      await fail(auth.login({ identity: invited.email, password: 'password123' }), 403)
      await fail(login('T02'), 403)
      assert.equal((await auth.session()).id, 'A01')
      actor('T02')
      assert.equal(await auth.session(), null)
      await fail(get(), 403)
      actor('A01')
      const activate = (token, password = 'activated123') =>
        auth.activate({ email: invited.email, token, password })
      await fail(activate(read().tokens.T02.token), 403)
      const { demoToken } = await a.account({ id: 'T02', action: 'RESEND_INVITE' })
      await fail(activate(demoToken, 'short'), 422)
      assert.equal(read().tokens.T02.token, demoToken)
      assert.equal(technician(read()).status, 'INVITED')
      assert.equal(technician(read()).verified, false)

      let events = 0
      const stop = subscribeScope({ topic: 'dashboard' })(() => events++, () => {}, () => {})
      try {
        const active = await activate(demoToken)
        assert.ok(events > 0)
        assert.equal(active.id, 'T02')
        assert.equal(active.status, 'ACTIVE')
        assert.equal(active.verified, true)
        assert.equal(technician(read()).status, 'ACTIVE')
        assert.equal(technician(read()).verified, true)
        assert.equal(read().tokens.T02, undefined)
        assert.equal((await auth.session()).id, 'T02')
        assert.ok(switchable())
        await fail(activate(demoToken), 409)
        await auth.logout()
        assert.equal((await auth.login({ identity: invited.email, password: 'activated123' })).id, 'T02')
        await login('A01')
        const after = await get()
        assert.equal(technician(after).status, 'ACTIVE')
        assert.equal(after.accounts.filter((x) => x.status === 'INVITED').length, 0)
        const signup = await auth.register({
          name: 'Test', email: 'test@mail.apu.edu.my', password: 'password123',
        })
        events = 0
        await auth.verifyEmail({ email: signup.email, token: signup.demoToken })
        assert.ok(events > 0)
      } finally {
        stop()
      }
    })
    await test('Verification separate from invited staff + Admin resend', async () => {
      setup('A01')
      const ch = await auth.register({
        name: 'Test',
        email: 'test@mail.apu.edu.my',
        password: 'password123',
      })
      assert.ok(!read().accounts.some((x) => x.email === ch.email))
      await auth.verifyEmail({ email: ch.email, token: ch.demoToken })
      actor('A01')
      const inv = { name: 'Test', role: 'ADMIN', email: 'admin@apu.edu.my', passkey: 'APCycle-Demo-2026' }
      await fail(a.invite({ ...inv, email: 'x..y@example.org' }), 422)
      const first = await a.invite(inv)
      const admin = read().accounts.at(-1)
      assert.equal(admin.strikeCount, null)
      const latest = await a.account({ id: admin.id, action: 'RESEND_INVITE' })
      const activate = (token) =>
        auth.activate({ email: inv.email, password: 'password123', token })
      await fail(activate(first.demoToken), 403)
      clock += 23 * hour
      const invited = read()
      assert.equal(Date.parse(invited.tokens[admin.id].expires), clock + hour)
      await activate(latest.demoToken)
      const reset = await auth.recover({ email: ch.email })
      const resetInput = { email: ch.email, token: reset.demoToken, password: 'updated123' }
      await auth.resetPassword(resetInput)
      await fail(auth.resetPassword(resetInput), 403)
      save(invited)
      clock += hour
      await fail(activate(latest.demoToken), 403)
      await auth.recover({ email: ch.email })
      assert.deepEqual(
        read().emails.map((x) => x.purpose),
        ['SIGNUP_VERIFICATION', 'STAFF_INVITE', 'STAFF_INVITE', 'PASSWORD_RESET'],
      )
    })
    await test('D01–D03, D13 full seed, all role presets, reset and MYT 2026 PDF oracle', async () => {
      setup('A01', mon + 5 * day + 12 * hour)
      const base = seed(clock)
      const { getVirtualNow } = await server.ssrLoadModule('/src/lib/demoClock.ts')
      assert.equal(base.items.length, 19)
      const { CATEGORY_LABELS, REJECTION_LABELS, REWARD_LABELS, VISITOR_LABELS, LEDGER_LABELS, humanizeUiEnums } =
        await server.ssrLoadModule('/src/shared/components/formatLabels.ts')
      for (const mapping of [CATEGORY_LABELS, REJECTION_LABELS, REWARD_LABELS, VISITOR_LABELS, LEDGER_LABELS]) {
        for (const [code, label] of Object.entries(mapping)) {
          assert.equal(humanizeUiEnums(code), label)
          assert.doesNotMatch(label, /[A-Z]+_[A-Z]+/)
        }
      }
      for (const r of [...base.rewards, ...base.vouchers]) assert.equal(r.name, REWARD_LABELS[r.category])
      assert.deepEqual(Object.keys(CATEGORY_LABELS), Object.keys(reporting.environmentalReport([]).categories))
      assert.deepEqual(base.batches.map((b) => [b.id, b.items]), [
        ['RB-005', ['APC-000111', 'APC-000112']],
        ['RB-002', ['APC-000106', 'APC-000107']],
        ['RB-001', ['APC-000102', 'APC-000104']],
      ])
      checkOracle(base, reporting)
      assert.deepEqual(
        base.opsLedger
          .filter((l) => l.type === 'WEEKLY_MISS_PENALTY')
          .map((l) => l.amount)
          .sort((a, b) => a - b),
        [6, 10],
      )
      const top = base.opsLedger.find((l) => l.type === 'STAKE_TOP_UP' && l.amount === 25)
      assert.ok(
        base.opsLedger.some(
          (l) => l.type === 'SHIFT_REWARD' && l.ref === top.ref && l.amount === 5,
        ),
      )
      const noShow = base.auditLogs.find((l) => l.id === 'LOG-1006')
      assert.equal(noShow.ref, 'BKG-2026-042')
      assert.ok(
        base.bookings.some(
          (b) => b.id === noShow.ref && b.status === 'NO_SHOW' && b.visitor === noShow.beneficiary,
        ),
      )
      assert.equal(
        base.notifications.find((n) => n.id === 'N-6').at,
        base.vouchers.find((v) => v.id === 'VCH-00482').redeemedAt,
      )
      for (const role of ['ADMIN', 'COLLECTOR', 'TECHNICIAN', 'CAMPUS_USER']) {
        for (const preset of getRoleScenarios(role)) {
          preset.apply()
          const db = read()
          checkSeed(db, { ...format, batchChecksum })
          checkSeedChronology(db, getVirtualNow())
          if (preset.id.endsWith('-empty')) assert.equal(db.items.length, 0)
          else if (preset.id !== 'admin-confirmed') checkOracle(db, reporting)
          if (preset.id === 'col-stake-lock')
            assert.equal(db.accounts.find((a) => a.id === 'C01').depositStakePts, 0)
          if (preset.id === 'tech-handover')
            assert.deepEqual(db.handovers.find((h) => h.id === 'HND-201').items, [
              'APC-000126',
              'APC-000128',
            ])
          if (preset.id === 'tech-overdue')
            for (const [id, hours] of [
              ['APC-000119', 36],
              ['APC-000118', 4],
            ])
              assert.equal(db.items.find((i) => i.id === id).slaDueAt, iso(clock - hours * hour))
        }
      }
      getRoleScenarios('ADMIN')
        .find((p) => p.id === 'admin-full')
        .apply()
      assert.deepEqual(read(), JSON.parse(JSON.stringify(base)))
      for (const identity of ['C01', 'T03', 'A01', 'T01'])
        await auth.login({ identity: base.accounts.find(x => x.id === identity).email, password: 'password123' })
      assert.deepEqual(read().opsLedger, base.opsLedger)
      const id = 'APC-000119'
      const before = read().items.find((i) => i.id === id)
      assert.deepEqual([before.initialWeightKg, before.actualWeightKg], [null, null])
      await t.weigh({ id, kg: 0.42 })
      assert.ok(!read().auditLogs.some((l) => l.action === 'WEIGHT_EDITED' && l.ref === id))
    })
    await test('Raw MYT seeds reconcile the snapshot, Sunday lock and Monday claim window', async () => {
      const lock = mon - day
      for (const time of [lock - 60001, lock - 60000, lock, mon - 1, mon, mon + hour]) {
        const db = seed(time)
        checkSeedChronology(db, time)
        checkSeedChronology(emptySeed(time), time)
        checkSeed(db, { ...format, batchChecksum })
        const next = db.slots.slice(-6)
        const locked = time >= lock && time < mon
        const snapped = time >= lock - 60000 && time < mon
        assert.ok(next.every((s) => s.emptySlotsAtLock === (snapped ? 3 : undefined)))
        assert.equal(next[1].status, locked ? 'CLAIMED' : 'PENDING_DROP')
        assert.equal(next.filter((s) => s.status === 'TEMPORARILY_CLOSED').length, locked ? 3 : 0)
        if (locked) {
          assert.equal(next[1].dropReason, undefined)
          assert.equal(db.auditLogs.filter((l) => l.action === 'DROP_REJECTED' && l.at === iso(lock)).length, 1)
          assert.equal(db.notifications.filter((n) => n.kind === 'DROP_DECISION' && n.at === iso(lock)).length, 1)
        }
      }
    })
    await test('Friday MYT re-seed keeps future shifts and Sunday lock in order', async () => {
      const target = Date.parse('2026-12-25T00:23:00+08:00')
      setup('A01', Date.parse('2026-12-28T12:00:00+08:00'))
      reseedDemoAt(target)
      // The harness supplies its own Date.now independently of the demo clock.
      clock = target
      const ids = ['SLT-7841', 'SLT-7842', 'SLT-7843']
      const empty = db => db.slots.filter(s => ids.includes(s.id))
      for (const db of [read(), await get(), await get()]) {
        assert.equal(db.slots.find(s => s.id === 'SLT-7836').status, 'CLAIMED')
        assert.deepEqual(empty(db).map(s => s.status), Array(3).fill('UNCLAIMED'))
      }
      checkSeedChronology(read(), target)
      await fail(a.schedule({ id: ids[0], action: 'ASSIGN', collectorId: 'C02' }))
      const lock = Date.parse('2026-12-27T00:00:00+08:00')
      clock = lock - 1
      assert.deepEqual(empty(await get()).map(s => s.status), Array(3).fill('UNCLAIMED'))
      clock = lock
      for (const db of [await get(), await get()]) {
        assert.deepEqual(empty(db).map(s => s.status), Array(3).fill('TEMPORARILY_CLOSED'))
      }
    })
    await test('Saturday re-seed, instant claim, pending drop and forward-only settlement', async () => {
      const demo = await server.ssrLoadModule('/src/lib/demoClock.ts')
      const sat = Date.parse('2026-12-19T16:44:00+08:00')
      setup('C01', mon + 5 * day + 12 * hour)
      reseedDemoAt(clock)
      assert.ok(read().attendance.some((a) => Date.parse(a.at) > sat))
      reseedDemoAt(sat)
      assert.equal(demo.getVirtualNow(), sat)
      checkSeedChronology(read(), sat)
      assert.deepEqual(read(), JSON.parse(JSON.stringify(seed(sat))))
      const preset = getRoleScenarios('COLLECTOR').find((p) => p.id === 'col-pre-lock')
      preset.apply()
      assert.equal(demo.getVirtualNow(), sat)
      // The smoke harness injects Date.now independently of the browser clock.
      clock = sat
      const db = await get()
      assert.equal(db.me.depositStakePts, 75)
      const next = db.slots.filter((s) => Date.parse(s.week) === mon)
      assert.deepEqual(next.map((s) => s.status), ['CLAIMED', 'PENDING_DROP', ...Array(4).fill('UNCLAIMED')])
      assert.deepEqual(next.slice(0, 2).map((s) => s.collectorId), ['C01', 'C01'])
      await c.claim(next[2])
      await fail(c.claim(next[3]))
      await c.drop({ id: next[0].id, reason: 'Saturday test' })
      actor('A01')
      await a.schedule({ id: next[1].id, action: 'RELEASE' })
      await a.schedule({ id: next[0].id, action: 'REJECT', reason: 'No backup' })
      actor('C01')
      await c.claim(next[3])
      clock = mon - day
      await g.booth()
      const locked = (await get()).slots.slice(-6)
      assert.equal(locked[1].status, 'TEMPORARILY_CLOSED')
      assert.equal(locked[2].collectorId, 'C01')
      assert.ok(locked.every((s) => s.emptySlotsAtLock === 3))
      await fail(c.drop({ id: next[2].id, reason: 'Locked' }))
      demo.setDemoEnabled(false)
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
              (i) =>
                i.disposedAt &&
                Date.parse(i.disposedAt) <= Date.parse(b.submittedAt) &&
                i.batchId === b.id,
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
          if (i.slaEvaluated) checkAwards(db, i)
        }
      }
    })
    await test('Admin feed follows roster decisions, Sunday lock and emergency coverage', async () => {
      const db = setup()
      const target = db.slots[6]
      const pending = async () => (await metrics()).awaitingDrops.map(s => s.id)
      const closed = async () => (await metrics()).actionableClosures.some(s => s.id === target.id)
      for (const action of ['REJECT', 'RELEASE', 'ASSIGN', 'LOCK']) {
        actor(action === 'LOCK' ? 'C02' : 'C01')
        if (read().slots[6].status === 'UNCLAIMED') await c.claim(target)
        await c.drop({ id: target.id, reason: 'Conflict' })
        actor('A01')
        assert.deepEqual(await pending(), [target.id])
        if (action === 'LOCK') clock = mon + 6 * day
        else if (action === 'REJECT') await a.schedule({ id: target.id, action, reason: 'No backup' })
        else if (action === 'RELEASE') await a.schedule({ id: target.id, action })
        else await a.schedule({ id: target.id, action, collectorId: 'C02' })
        assert.deepEqual(await pending(), [])
      }
      await a.schedule({ id: target.id, action: 'CLOSE', reason: 'Emergency' })
      assert.ok(await closed())
      await a.schedule({ id: target.id, action: 'ASSIGN', collectorId: 'C01' })
      assert.equal(await closed(), false)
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
          version: 0,
          category: 'WORKSHOP_PASS',
          name: 'Workshop',
          cost: 5,
          validityDays: 30,
          stock: 2,
          isActive: true,
        },
      })
      const { settings, rewards } = await get()
      await a.saveReward({ reward: { ...rewards[0], stock: 1 } })
      await fail(a.deleteReward({ id: rewards[0].id, expectedVersion: rewards[0].version }))
      await a.deleteReward({ id: rewards[0].id, expectedVersion: (await get()).rewards[0].version })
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
      await fail(a.settings({ settings: { ...(await get()).settings, cap: 2 } }), 422)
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
    async function pendingTransfer(ids) {
      const d = await get()
      const h = d.handovers.find(h => h.origin === 'ADMIN_REASSIGN' && h.status === 'AWAITING' && h.items.includes(ids[0]))
      assert.deepEqual([...h.items].sort(), [...ids].sort())
      assert.match(h.sourceAccountCode, /^ACC-\d{4}-\d{6}$/)
      assert.equal(h.reassignmentReason, 'workload')
      assert.deepEqual(d.accounts, [])
      for (const id of ids) {
        const i = d.items.find(i => i.id === id)
        assert.equal(i.ownerTechId, null)
        if (!i.slaEvaluated) assert.equal(i.slaDueAt, null)
      }
      return h
    }
    await test('Tier 1 whole handover and atomic invalid selection', async () => {
      setup()
      const x = await direct()
      const ids = []
      for (const expectedVersion of [0, 1])
        ids.push((await c.accept({ ...x, device, expectedVersion })).id)
      const h = await c.handover(handoverInput(ids))
      actor('A01')
      await fail(transfer(ids))
      await fail(transfer([h.id, 'invalid'], 'T02', 'HANDOVER'), 400)
      assert.ok(read().items.every((i) => i.ownerTechId === 'T01'))
      await transfer([h.id], 'T02', 'HANDOVER')
      actor('T01')
      assert.equal((await get()).items.length, 0)
      await fail(t.receive(review(h)))
      actor('T02')
      const d = await get()
      assert.equal(d.items.length, 2)
      assert.ok(d.items.every((i) => i.slaDueAt === null && i.ownerTechId === 'T02'))
      await t.receive(review(h))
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
      const h = await pendingTransfer([x.id])
      await fail(t.weigh({ ...x, kg: 2 }))
      actor(user)
      assert.equal((await get()).items[0].status, 'UNDER_REPAIR')
      assert.deepEqual((await get()).handovers, [])
      actor('C01')
      assert.ok(!(await get()).handovers.some(row => row.id === h.id))
      await fail(c.cancelHandover({ id: h.id }), 403)
      clock += 25 * hour
      actor('T02')
      await t.receive(review(h))
      await fail(t.receive(review(h)))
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
      const batch = (ids) => t.batch(batchInput(ids))
      await fail(batch([x.id]))
      actor('T02')
      const h = await pendingTransfer([x.id])
      await fail(batch([x.id]))
      const ledger = read()
      await t.receive(review(h))
      assert.deepEqual(read().opsLedger, ledger.opsLedger)
      assert.deepEqual(read().accounts, ledger.accounts)
      assert.deepEqual((await get()).items[0], { ...before.items[0], ownerTechId: 'T02' })
      await fail(batch([x.id, 'unknown']), 400)
      assert.equal(read().items[0].batchId, null)
      const b = await batch([x.id])
      assert.equal(b.submittedAt, b.receipt.createdAt)
      actor('A01')
      await fail(transfer([x.id], 'T01'))
      await a.confirm(confirmation(b))
      await fail(transfer([x.id], 'T01'))
      actor(user)
      const campus = await get()
      assert.equal(campus.me.ecoPoints, 19)
      assert.equal(campus.me.rewardPoints, 19)
      assert.ok(campus.items.length && campus.items.every(i => i.handoverId === null))
      assert.ok(read().items.some(i => i.donorUserId === user && i.handoverId))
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
        assert.equal(d.auditLogs.filter((l) => l.action === 'NO_SHOW').length, 1)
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
    await test('Pending custody, least load, redirect, deactivation and mixed SLA restart', async () => {
      setup()
      const x = await direct()
      const ids = []
      for (const expectedVersion of [0, 1])
        ids.push((await c.accept({ ...x, expectedVersion, device: { ...device, isHazardous: !!expectedVersion } })).id)
      await c.finish(x)
      const first = await c.handover(handoverInput(ids))
      actor('T01')
      await t.receive(review(first))
      actor('A01')
      await transfer(ids)
      await fail(transfer(ids, 'T01'))
      await fail(deactivate('T02'))
      actor('T02')
      const h = await pendingTransfer(ids)
      await fail(t.receive({ id: h.id, reviewedIds: ids.slice(1) }))
      actor(user)
      assert.ok((await get()).items.every(i => i.status === 'INSPECTING'))
      actor('C01')
      const next = await direct(other)
      const extra = await c.accept({ ...next, expectedVersion: 0, device })
      await c.finish(next)
      const least = await c.handover(handoverInput([extra.id]))
      assert.equal(least.assignedTechId, 'T01')
      await c.cancelHandover({ id: least.id })
      actor('A01')
      await deactivate('T01')
      await a.account({ id: 'T01', action: 'REACTIVATE' })
      const db = read()
      db.accounts.push({ ...db.accounts.find(a => a.id === 'T02'), id: 'T03', accountCode: 'ACC-2026-000099', email: 'third@example.com' })
      save(db)
      clock += 26 * hour
      await transfer([h.id], 'T03', 'HANDOVER')
      actor('T02')
      await fail(t.receive(review(h)))
      assert.equal((await get()).items.length, 0)
      actor('T03')
      const redirected = await pendingTransfer(ids)
      assert.equal(redirected.submittedAt, h.submittedAt)
      assert.equal(redirected.sourceAccountCode, h.sourceAccountCode)
      await t.receive(review(redirected))
      for (const i of (await get()).items) {
        assert.equal(i.ownerTechId, 'T03')
        assert.equal(i.slaDueAt, iso(clock + (i.isHazardous ? 72 : 120) * hour))
      }
    })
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
    await test('D04 deactivated Collector with 12.50 and Technician after final payout', async () => {
      const item = await receive('')
      await t.weigh({ ...item, kg: 1 })
      await t.close({ ...item, ...reuse })
      clock += 2 * hour
      actor('C01')
      assert.equal((await get()).me.opsPointsBalance, 30)
      await staff.payout({ idempotencyKey: 'partial', amount: 17.5 })
      // Resolve the remaining claimed duty before offboarding.
      clock = Date.parse(second.start) - hour / 2
      actor('A01')
      await deactivate('C01')
      await deactivate('T01')
      for (const [id, amount] of [
        ['C01', 12.5],
        ['T01', 5],
      ]) {
        const me = await login(id)
        assert.equal(me.status, 'DEACTIVATED')
        assert.equal(me.opsPointsBalance, amount)
        await fail(shared.uploadEvidence(new Blob()), 403)
        await fail(id === 'C01' ? c.claim(slot) : t.receive(slot), 403)
        await staff.payout({ idempotencyKey: 'final-' + id, amount })
        await fail(staff.payout({ idempotencyKey: 'excess-' + id, amount: 1 }), 422)
        const d = await get()
        assert.equal(d.me.opsPointsBalance, 0)
        assert.equal(d.payouts.length, id === 'T01' ? 1 : 2)
        assert.deepEqual(d.slots, [])
        assert.deepEqual(d.items, [])
      }
    })
    await test('D12 pending edit evidence stays with each Collector across shifts', async () => {
      const db = setup()
      second.collectorId = 'C02'
      save(db)
      async function capture() {
        const visit = await direct('')
        const item = await c.accept({ ...visit, device, expectedVersion: 0 })
        await c.finish(visit)
        const formId = item.id
        await c.uploadPendingPhoto({ formId, photo, expectedVersion: 0 })
        return formId
      }
      const firstId = await capture()
      clock = Date.parse(second.start) - hour
      actor('C02')
      await c.confirmOpening(second)
      clock += hour
      await c.open(second)
      const secondId = await capture()
      await fail(c.getPendingPhoto({ formId: firstId }))
      await c.edit({ id: secondId, device, reason: 'Evidence replaced', expectedVersion: 1 })
      const rows = read().pendingPhotos
      assert.equal(rows['C01:' + firstId].url, photo)
      assert.equal(rows['C02:' + secondId].url, null)
      assert.equal(rows['C02:' + secondId].version, 2)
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
      const { mytWindow, aggregateReport } = await server.ssrLoadModule('/src/lib/reporting.ts')
      const window = mytWindow('2026-12-21', '2026-12-22')
      const row = {
        ...device,
        status: 'REUSED',
        outcome: 'DIRECT_REUSE',
        actualWeightKg: 1,
        disposedAt: iso(mon),
      }
      const r = aggregateReport(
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
      const empty = aggregateReport([], window)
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
      const h = await c.handover(handoverInput([id]))
      actor('T01')
      await t.receive(review(h))
      actor('A01')
      await a.settings({ settings: { ...(await get()).settings, hazardHours: 11 } })
      await deactivate('T02')
      await fail(transfer([id]), 400)
      await a.account({ id: 'T02', action: 'REACTIVATE' })
      await fail(a.reassign({ ids: [id], targetType: 'ITEM', techId: 'T02', reason: ' ' }), 422)
      await transfer([id])
      actor('T02')
      const moved = await pendingTransfer([id])
      clock += hour
      await t.receive(review(moved))
      assert.equal((await get()).items[0].slaDueAt, iso(clock + 11 * hour))
      await t.weigh({ id, kg: 1.25 })
      actor('A01')
      clock += 11 * hour
      assert.equal((await metrics()).overdueHazardous.length, 0)
      clock++
      assert.deepEqual((await metrics()).overdueHazardous.map(i => i.id), [id])
      actor('T02')
      await t.close({ id, wipe: 'EXEMPT', recycle: true, materials: mat })
      actor('A01')
      assert.equal((await metrics()).overdueHazardous.length, 0)
    })
    await test('D09 healthy paired SLA clocks and hazardous material note bounds', async () => {
      setup()
      const visit = await direct('')
      const normal = await c.accept({ ...visit, device, expectedVersion: 0 })
      const hazard = await c.accept({
        ...visit,
        device: { ...device, category: 'BATTERY_POWERBANK', isHazardous: true },
        expectedVersion: 1,
      })
      assert.equal(hazard.dataWipeStatus, 'EXEMPT')
      const h = await c.handover(handoverInput([normal.id, hazard.id]))
      actor(h.assignedTechId)
      await t.receive(review(h))
      assert.deepEqual(
        read().items.map((i) => i.slaDueAt),
        [iso(clock + 120 * hour), iso(clock + 72 * hour)],
      )
      await t.weigh({ id: hazard.id, kg: 1.25 })
      await fail(t.repair({ id: hazard.id, track: 'HARDWARE' }))
      const close = (otherNote) =>
        t.close({
          id: hazard.id,
          recycle: true,
          wipe: 'EXEMPT',
          materials: { ...mat, metalsKg: 0, batteriesKg: 1, otherNote },
        })
      await fail(close('x'.repeat(121)), 422)
      await close('x'.repeat(120))
      const ready = read().items[1]
      assert.equal(ready.status, 'AWAITING_BATCH')
      assert.deepEqual(ready.tracks, [])
      checkAwards(read(), ready)
    })
    await test('D10 soft deletion leaves the confirmed REC-002 snapshot and report intact', async () => {
      setup('A01', mon + 5 * day)
      const db = seed(clock)
      save(db)
      const historical = db.batches.find((b) => b.id === 'RB-002')
      const settings = structuredClone(db.settings)
      const recycler = settings.recyclers.find((r) => r.id === 'REC-002')
      recycler.name = 'Former recycler'
      recycler.isActive = false
      await a.settings({ settings })
      assert.deepEqual(
        read().batches.find((b) => b.id === 'RB-002'),
        historical,
      )
      checkOracle(read(), reporting)
      actor('T01')
      await fail(
        t.batch({
          ...batchInput(['APC-000113']),
          recyclerId: recycler.id,
          recyclerName: recycler.name,
        }),
      )
      actor('A01')
      const invite = await a.account({ id: 'T02', action: 'RESEND_INVITE' })
      await auth.activate({ email: invite.email, token: invite.demoToken, password: 'password123' })
      actor('A01')
      await transfer(['APC-000113', 'APC-000122'])
      actor('T02')
      const mixed = await pendingTransfer(['APC-000113', 'APC-000122'])
      await t.receive(review(mixed))
      const secondBatch = await t.batch(batchInput(['APC-000113']))
      assert.equal(secondBatch.techId, 'T02')
      const after = read()
      assert.equal(after.items.find((i) => i.id === 'APC-000122').slaDueAt, iso(clock + 120 * hour))
      assert.deepEqual(after.opsLedger, db.opsLedger)
      checkOracle(after, reporting)
    })
    await test('D11 earned tier boundaries, unavailable rewards, last unit and expiry', async () => {
      const { getTierLabel } = await server.ssrLoadModule('/src/data/tiers.ts')
      for (const [target, tier] of [
        [499, 'Starter'],
        [500, 'Bronze'],
        [999, 'Bronze'],
        [1000, 'Silver'],
        [2999, 'Silver'],
        [3000, 'Gold'],
      ]) {
        const item = await receive()
        await t.weigh({ ...item, kg: Math.round((target * 100) / 30) / 100 })
        await t.close({ ...item, ...reuse })
        actor(user)
        const { me } = await get()
        assert.equal(me.ecoPoints, target)
        assert.equal(getTierLabel(me.ecoPoints), tier)
      }
      actor('A01')
      const reward = {
        id: '',
        version: 0,
        name: 'Test pass',
        category: 'WORKSHOP_PASS',
        cost: 10,
        validityDays: 1,
      }
      for (const [stock, isActive] of [
        [0, true],
        [1, false],
        [1, true],
      ])
        await a.saveReward({ reward: { ...reward, stock, isActive } })
      actor(user)
      const redeem = (r, key) =>
        u.redeem({
          id: r.id,
          expectedVersion: r.version,
          expectedCost: r.cost,
          idempotencyKey: key,
        })
      const [empty, inactive, last] = read().rewards
      await fail(redeem(empty, 'empty'))
      await fail(redeem(inactive, 'inactive'))
      const results = await Promise.allSettled([redeem(last, 'first'), redeem(last, 'second')])
      assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1)
      const state = read()
      assert.equal(state.vouchers.length, 1)
      assert.equal(state.vouchers[0].status, 'ACTIVE')
      assert.equal(state.rewards[2].stock, 0)
      clock += day
      const d = await get()
      assert.equal(d.vouchers[0].status, 'EXPIRED')
      assert.equal(d.me.rewardPoints, 2990)
      assert.equal(getTierLabel(d.me.ecoPoints), 'Gold')
    })
    await test('Edited Eco rates apply only to later dispositions', async () => {
      setup()
      const x = await direct()
      const ids = []
      for (const expectedVersion of [0, 1])
        ids.push((await c.accept({ ...x, device, expectedVersion })).id)
      const h = await c.handover(handoverInput(ids))
      actor('T01')
      await t.receive(review(h))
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
    await test('Q01 suspension releases future priority even after reinstatement', async () => {
      const db = setup('C01')
      const donor = db.accounts.find((a) => a.id === user)
      donor.strikes = [1, 2].map((id) => ({
        id: String(id),
        at: iso(clock),
        reason: 'BOOKING_NO_SHOW',
      }))
      donor.strikeCount = 2
      const future = db.slots[2]
      Object.assign(future, { status: 'CLAIMED', collectorId: 'C01' })
      save(db)
      const { code } = await get()
      actor(user)
      const reserve = () => u.book({ slotId: future.id, items: [device], ownershipConfirmed: true })
      const b = await reserve()
      await u.join({ code })
      actor(other)
      await reserve()
      actor('C01')
      await skip()
      await skip()
      assert.equal(read().bookings.find((r) => r.id === b.id).status, 'CANCELLED')
      await fail(direct(user))
      actor('A01')
      await a.account({ id: user, action: 'UNSUSPEND', reason: 'reviewed' })
      actor('C01')
      clock = Date.parse(future.start) - hour
      await c.confirmOpening(future)
      clock += hour
      await c.open(future)
      const state = read()
      assert.deepEqual(
        state.tickets.filter((v) => v.slotId === future.id).map((v) => v.visitor),
        [other],
      )
      assert.equal(state.accounts.find((r) => r.id === user).strikeCount, 3)
    })
    await test('Q01 ban resolves active visits and stale donors cannot block dispatch', async () => {
      await priority()
      const first = await next()
      await c.serve(first)
      actor('A01')
      await a.account({ id: user, action: 'BAN', reason: 'reviewed', passkey: 'APCycle-Demo-2026' })
      const db = read()
      assert.equal(db.accounts.find((a) => a.id === user).status, 'BANNED')
      assert.ok(
        db.auditLogs.some(
          (l) => l.action === 'ACCOUNT_BANNED' && l.ref === user && l.actor === 'A01',
        ),
      )
      assert.equal(db.bookings[0].status, 'CANCELLED')
      assert.equal(db.tickets[0].status, 'LEFT')
      assert.equal(db.accounts.find((a) => a.id === user).strikeCount, 0)
      db.accounts.find((a) => a.id === other).status = 'SUSPENDED'
      save(db)
      actor('C01')
      await c.call(db.tickets[2])
      assert.deepEqual(
        read()
          .tickets.slice(1, 3)
          .map((t) => t.status),
        ['LEFT', 'CALLED'],
      )
      setup(user, mon - 2 * hour)
      await book()
      actor(other)
      await book()
      const stale = read()
      stale.accounts.find((a) => a.id === user).status = 'BANNED'
      stale.slots[0].status = 'CONFIRMED'
      save(stale)
      actor('C01')
      clock = start
      await c.open(slot)
      assert.deepEqual(
        read().tickets.map((v) => v.visitor),
        [other],
      )
    })
    await test('P02 MISSING rejects stale evidence and consumes exactly one version', async () => {
      await priority()
      const visit = await next()
      await c.serve(visit)
      const formId = 'DEC-001'
      for (const expectedVersion of [0, 1])
        await c.uploadPendingPhoto({ formId, photo, expectedVersion })
      const missing = (expectedVersion) =>
        c.missing({ ...visit, declaration: formId, expectedVersion })
      await assert.rejects(missing(1), { status: 409, code: 'PHOTO_VERSION_CONFLICT' })
      assert.equal(read().bookings[0].items[0].status, 'PENDING')
      assert.equal((await c.getPendingPhoto({ formId })).url, photo)
      await missing(2)
      assert.equal(read().bookings[0].items[0].status, 'MISSING')
      assert.deepEqual(read().pendingPhotos['C01:' + formId], {
        formId,
        version: 3,
        url: null,
        updatedAt: iso(clock),
      })
    })
    await test('C01 closure before override, once at the deadline in either request order', async () => {
      for (const confirmed of [true, false])
        for (const dashboardFirst of [true, false]) {
          setup(user, mon - 2 * hour)
          await book()
          const db = read()
          db.slots = [db.slots[0]]
          if (confirmed) db.slots[0].status = 'CONFIRMED'
          const col = db.accounts.find((a) => a.id === 'C01')
          col.createdAt = iso(mon - 50 * day)
          col.opsPointsBalance = 30
          save(db)
          actor('A01')
          const deadline = start + (confirmed ? hour / 4 : -hour / 2)
          clock = deadline + 5 * 60000
          if (dashboardFirst) await get()
          const assign = { id: slot.id, action: 'ASSIGN', collectorId: 'C02' }
          if (confirmed) {
            await fail(a.schedule(assign))
            assert.equal(read().slots[0].status, 'TEMPORARILY_CLOSED')
            await a.schedule({ id: slot.id, action: 'CLOSE', reason: 'weather' })
          } else await a.schedule(assign)
          const state = read()
          assert.equal(state.accounts.find((a) => a.id === 'C01').depositStakePts, 50)
          assert.equal(state.accounts.find((a) => a.id === user).strikeCount, 0)
          assert.equal(state.emails.length, 1)
          assert.equal(state.notifications.filter((n) => n.userId === 'A01').length, 1)
          assert.deepEqual(
            state.opsLedger.map((l) => [l.at, l.dimension, l.amount]),
            [[iso(deadline), 'COLLECTOR_DEPOSIT_STAKE', 25], [iso(mon), 'COLLECTOR_DEPOSIT_STAKE', 75], [iso(mon), 'COLLECTOR_DEPOSIT_STAKE', 75]],
          )
          assert.equal(state.attendance[0].collectorId, 'C01')
          clock = mon + 7 * day - 60000
          await get()
          assert.equal(read().accounts.find((a) => a.id === 'C01').opsPointsBalance, 30)
          assert.ok(read().weeklyEvaluations.find((w) => w.collectorId === 'C01').missed)
        }
      setup('A01', start - hour / 2 - 1)
      await a.schedule({ id: slot.id, action: 'CLOSE', reason: 'weather' })
      clock = start
      assert.deepEqual((await get()).opsLedger.map(l => l.type), ['INITIAL_STAKE', 'INITIAL_STAKE'])
    })
    await test('C02 / L03 changing rates cannot bypass the weekly ceiling through stake', async () => {
      const db = setup('A01')
      db.accounts.find((a) => a.id === 'C01').depositStakePts = 50
      Object.assign(db.slots[2], { status: 'CLAIMED', collectorId: 'C01' })
      save(db)
      await fail(a.settings({ settings: { ...db.settings, first: 50, extra: 20 } }), 422)
      await a.settings({ settings: { ...db.settings, first: 50, extra: 10 } })
      clock += 2 * hour
      await a.settings({ settings: { ...db.settings, version: (await get()).settings.version } })
      actor('C01')
      for (const s of db.slots.slice(1, 3)) {
        clock = Date.parse(s.start) - hour
        await c.confirmOpening(s)
        clock += hour
        await c.open(s)
        clock += 2 * hour
        await get()
      }
      const d = await get()
      assert.deepEqual([d.me.depositStakePts, d.me.opsPointsBalance], [75, 45])
      assert.deepEqual(
        read().attendance.map((r) => [r.policy.first, r.awarded]),
        [
          [50, 50],
          [30, 20],
          [30, 0],
        ],
      )
      assert.equal(
        d.opsLedger.reduce((n, l) => n + (l.type === 'INITIAL_STAKE' ? 0 : l.amount), 0),
        70,
      )
    })
    await test('C02 late weekly evaluations use pre-edit policy and MYT event times once', async () => {
      const db = setup('A01')
      const col = db.accounts.find((r) => r.id === 'C02')
      col.createdAt = iso(mon - 40 * day)
      col.opsPointsBalance = 60
      save(db)
      clock = mon + 15 * day
      await a.settings({ settings: { ...db.settings, miss: 20 } })
      await get()
      const rows = read().weeklyEvaluations.filter((w) => w.collectorId === 'C02')
      assert.deepEqual(
        rows.map((w) => [w.at, w.miss, w.charged]),
        [7, 14].map((days) => [iso(mon + days * day - 60000), 10, 10]),
      )
      assert.equal(read().accounts.find((r) => r.id === 'C02').opsPointsBalance, 40)
    })
    await test('H01 complete inventory, placement, revision and reviewed custody', async () => {
      setup()
      const x = await direct()
      const ids = []
      for (const expectedVersion of [0, 1])
        ids.push((await c.accept({ ...x, device, expectedVersion })).id)
      const input = handoverInput(ids)
      await fail(c.handover({ ...input, ids: ids.slice(1) }))
      await fail(c.handover({ ...input, placementConfirmed: false }), 422)
      const db = read()
      db.tickets.push({ ...db.tickets[0], id: 'another', slotId: second.id })
      db.items[1].ticketId = 'another'
      save(db)
      await fail(c.handover(input))
      db.items[1].ticketId = x.id
      save(db)
      await c.edit({ id: ids[0], device, reason: 'review', expectedVersion: 0 })
      await fail(c.handover(input))
      const h = await c.handover(handoverInput(ids))
      actor(h.assignedTechId)
      await fail(t.receive({ id: h.id, reviewedIds: [ids[0]] }))
      assert.ok(read().items.every((i) => i.slaDueAt === null))
      await t.receive(review(h))
      clock += hour
      await fail(t.receive(review(h)))
      assert.ok(read().items.every((i) => i.slaDueAt === iso(start + 120 * hour)))
    })
    await test('H02 stale recycler and corrupted locked batch cannot cross confirmation', async () => {
      const x = await receive()
      await t.weigh({ ...x, kg: 1.25 })
      await t.close({ ...x, recycle: true, wipe: 'NO_STORAGE', materials: mat })
      const input = batchInput([x.id])
      await fail(t.batch({ ...input, recyclerName: 'old name' }))
      await fail(t.batch({ ...input, reviewConfirmed: false }), 422)
      const before = read()
      before.settings.recyclers[0].isActive = false
      save(before)
      await fail(t.batch(input))
      before.settings.recyclers[0].isActive = true
      save(before)
      const batch = await t.batch(input)
      const frozen = read()
      actor('A01')
      assert.equal(batch.version, 1)
      await fail(a.confirm({ ...confirmation(batch), expectedVersion: batch.version + 1 }))
      await fail(a.confirm({ ...confirmation(batch), reviewedIds: [] }))
      for (const corrupt of [
        (b) => (b.handoverPhoto = ''),
        (b) => (b.recyclerSnapshot.name = 'different recycler'),
        (b) => (b.recyclerSnapshot.id = 'REC-002'),
        (b) => (b.receipt = null),
        (b) => (b.materialsTotal.pcbKg = 0.01),
        (b) => (b.totalWeightKg = 2),
        (b) => (b.itemSnapshots[0].materials.otherNote = null),
        (b) => b.items.push(x.id),
        (_, db) => (db.items[0].actualWeightKg = 1.26),
        (_, db) => db.items.push({ ...db.items[0], id: 'extra' }),
      ]) {
        const db = structuredClone(frozen)
        corrupt(db.batches[0], db)
        save(db)
        await fail(a.confirm(confirmation(batch)))
        assert.ok(read().items.every((i) => i.status === 'AWAITING_BATCH'))
        assert.equal(read().batches[0].status, 'PENDING_ADMIN')
      }
      frozen.settings.recyclers[0].name = 'Later rename'
      save(frozen)
      await a.confirm(confirmation(batch))
      assert.equal(read().batches[0].recyclerSnapshot.name, input.recyclerName)
    })
    await test('L01 concurrent retries, stale terms, stale stock and principal-scoped keys', async () => {
      const db = setup('A01')
      db.accounts.find((r) => r.id === user).rewardPoints = 100
      for (const col of db.accounts.filter((r) => r.role === 'COLLECTOR')) col.opsPointsBalance = 25
      save(db)
      await a.saveReward({
        reward: {
          id: '',
          version: 0,
          name: 'Tea',
          category: 'CAFETERIA_VOUCHER',
          cost: 5,
          stock: 5,
          validityDays: 30,
          isActive: true,
        },
      })
      const r = (await get()).rewards[0]
      await a.saveReward({ reward: { ...r, cost: 10 } })
      const updated = (await get()).rewards[0]
      actor(user)
      const cmd = {
        id: r.id,
        expectedVersion: updated.version,
        expectedCost: 10,
        idempotencyKey: 'voucher',
      }
      await fail(u.redeem({ ...cmd, expectedVersion: r.version }))
      await fail(u.redeem({ ...cmd, expectedCost: 5 }))
      const [v, duplicate] = await Promise.all([u.redeem(cmd), u.redeem(cmd)])
      assert.deepEqual(v, duplicate)
      await fail(u.redeem({ ...cmd, expectedCost: 11 }))
      assert.equal(read().vouchers.length, 1)
      assert.equal((await get()).me.rewardPoints, 90)
      actor('A01')
      await fail(a.saveReward({ reward: updated }))
      assert.equal((await get()).rewards[0].stock, 4)
      const pay = { amount: 1.25, idempotencyKey: 'cash' }
      for (const id of ['C01', 'C02']) {
        actor(id)
        const [p, retry] = await Promise.all([staff.payout(pay), staff.payout(pay)])
        assert.deepEqual(p, retry)
        assert.equal(p.userId, id)
        await fail(staff.payout({ ...pay, amount: 2 }))
        assert.equal((await get()).me.opsPointsBalance, 23.75)
        assert.deepEqual((await get()).opsLedger.map(l => l.type), ['CASH_PAYOUT', 'INITIAL_STAKE'])
      }
      assert.equal(read().payouts.length, 2)
    })
    const offset = (ms) => iso(ms + 8 * hour).replace('Z', '+08:00')
    await test('L04 / L06 decimal half-up settlement and offset SLA', async () => {
      const x = await receive()
      await t.weigh({ ...x, kg: 2.05 })
      const db = read()
      db.items[0].slaDueAt = offset(clock - 1)
      save(db)
      await t.close({ ...x, ...reuse })
      assert.equal(read().items[0].slaOutcome, 'OVERDUE')
      const donor = await login(user)
      assert.deepEqual([donor.ecoPoints, donor.rewardPoints], [62, 62])
    })
    await test('L06 equivalent offsets for cooldown, expiry, and technician selection', async () => {
      const db = setup()
      db.vouchers.push({
        id: 'VCH-00001',
        userId: user,
        expiresAt: offset(clock),
        status: 'ACTIVE',
      })
      db.tickets.push({
        visitor: user,
        donorUserId: user,
        status: 'EVICTED',
        slotId: slot.id,
        cooldownUntil: offset(clock),
      })
      db.handovers = ['T01', 'T02'].map((assignedTechId, index) => ({
        assignedTechId,
        id: 'HND-00' + (1 + index),
        status: 'CONFIRMED',
        items: [],
        confirmedAt: index ? iso(clock - hour) : offset(clock - 2 * hour),
      }))
      save(db)
      const { code } = await get()
      actor(user)
      assert.equal((await get()).vouchers[0].status, 'EXPIRED')
      const ticket = await u.join({ code })
      actor('C01')
      await c.call(ticket)
      await c.serve(ticket)
      const item = await c.accept({ id: ticket.id, device, expectedVersion: 0 })
      assert.equal((await c.handover(handoverInput([item.id]))).assignedTechId, 'T01')
    })
    await test('U02 expiry preserves reasons and next strike starts from one', async () => {
      const db = setup()
      const monthEnd = Date.parse('2026-08-31T12:00:00+08:00')
      assert.equal(expiry(iso(monthEnd)), Date.parse('2027-02-28T12:00:00+08:00'))
      const donor = db.accounts.find((a) => a.id === user)
      const history = [1, 2].map((n) => ({
        id: String(n),
        reason: 'LATE_CANCELLATION',
        at: iso(clock - 185 * day),
      }))
      Object.assign(donor, {
        strikes: history,
        strikeCount: 2,
        strikesExpireAt: offset(clock + 1000),
      })
      save(db)
      actor(user)
      assert.equal((await get()).me.strikeCount, 2)
      clock += 1000
      actor('C01')
      const { code } = await get()
      actor(user)
      assert.equal((await get()).me.strikeCount, 0)
      await u.join({ code })
      actor('C01')
      await skip()
      await skip()
      const me = await login(user)
      assert.equal(me.strikeCount, 1)
      assert.deepEqual(me.strikes.slice(0, 2), history.map((s) => ({ ...s, active: false })))
      assert.equal(me.strikes[2].active, true)
      assert.equal(me.strikes.length, 3)
    })
    await test('H02 / L03 saved mock data upgrades once and preserves reviewed evidence', async () => {
      setup('A01')
      const old = seed(clock)
      delete old.batchChecks
      for (const b of old.batches) {
        delete b.version
        b.revision = batchChecksum(b)
      }
      old.items[0].category = 'Desktop'
      old.opsLedger = old.opsLedger.filter(l => l.type !== 'INITIAL_STAKE')
      old.auditLogs = old.auditLogs.filter(l => l.action !== 'INITIAL_STAKE')
      old.rewards[0].category = 'Cafeteria Voucher'
      old.rejections[0].reason = 'Household plastic / packaging'
      save(old)
      const migrated = loadDb(clock)
      assert.equal(migrated.items[0].category, 'DESKTOP')
      assert.equal(migrated.rewards[0].category, 'CAFETERIA_VOUCHER')
      assert.equal(migrated.rejections[0].reason, 'HOUSEHOLD_PLASTIC_PACKAGING')
      assert.equal(migrated.opsLedger.filter(l => l.type === 'INITIAL_STAKE').length, 2)
      assert.ok(migrated.batches.every(b => !('revision' in b) && migrated.batchChecks[b.id] === batchChecksum(b)))
      save(migrated)
      assert.deepEqual(loadDb(clock), migrated)
      const legacy = seed(clock)
      delete legacy.operations
      delete legacy.attendance
      delete legacy.weeklyEvaluations
      for (const r of legacy.rewards) delete r.version
      for (const b of legacy.batches) delete b.version
      for (const s of legacy.slots) delete s.handoverRevision
      for (const h of legacy.handovers) delete h.slotId
      for (const l of legacy.opsLedger) delete l.dimension
      save(legacy)
      const d = await get()
      for (const l of d.opsLedger) {
        const stake = ['INITIAL_STAKE', 'NO_SHOW_PENALTY', 'STAKE_TOP_UP', 'STAKE_ADMIN_RESET'].includes(l.type)
        assert.equal(l.dimension, stake ? 'COLLECTOR_DEPOSIT_STAKE' : 'STAFF_OPS_POINTS')
      }
      assert.ok(d.rewards.every((r) => r.version === 1))
      const b = d.batches.find((row) => row.status === 'PENDING_ADMIN')
      assert.ok(b.version)
      await a.confirm(confirmation(b))
      assert.equal(read().batches.find((row) => row.id === b.id).receipt.stamp, 'CONFIRMED')
      assert.equal(read().batches.find(row => row.id === b.id).version, b.version + 1)
      actor('T01')
      await t.receive(review(d.handovers.find((h) => h.status === 'AWAITING')))
    })
    await test('A03 private slot, recycler, staff and nested fields stay out of campus DTOs', async () => {
      setup(user)
      const db = seed(clock)
      db.slots[0].dropReason = 'PRIVATE_DROP'
      db.slots[0].collectorId = 'PRIVATE_COLLECTOR'
      for (const recycler of db.settings.recyclers) {
        recycler.name = 'PRIVATE_RECYCLER'
        recycler.isActive = false
      }
      for (const b of db.batches) {
        b.recyclerSnapshot.name = 'PRIVATE_SNAPSHOT'
        b.handoverPhoto = 'PRIVATE_PROOF'
      }
      db.accounts.find((a) => a.id === user).secret = 'PRIVATE_ACCOUNT'
      db.notifications.push({ ...db.notifications[0], userId: user, message: 'PRIVATE_BATCH' })
      db.notifications.find((n) => n.userId === user).handoverPhoto = 'PRIVATE_NESTED'
      save(db)
      const d = await get()
      assert.equal(d.settings, null)
      assert.ok(d.items.length)
      assert.ok(d.items.every((i) => i.collectorId === null && i.batchId === null))
      assert.ok(d.slots.every((s) => !('dropReason' in s) && !('collectorId' in s)))
      assert.doesNotMatch(
        JSON.stringify([d, await auth.session()]),
        /PRIVATE_|RCP-RB-|handoverPhoto|demoAccounts/,
      )
    })
    await test('A05 last Admin, separate lockout, restricted login and reactivation', async () => {
      const db = setup('A01')
      await fail(deactivate('A01'))
      db.accounts.push({
        ...db.accounts.find((a) => a.id === 'A01'),
        id: 'A02',
        email: 'second@example.org',
      })
      db.credentials.A02 = 'password123'
      save(db)
      for (let j = 0; j < 5; j++)
        await fail(
          a.account({ action: 'DEACTIVATE', id: 'A02', reason: 'test', passkey: 'wrong' }),
          403,
        )
      actor('A02')
      await deactivate('A01')
      await login('A01')
      const d = await get()
      assert.equal(d.settings, null)
      assert.deepEqual(d.accounts, [])
      assert.deepEqual(d.payouts, [])
      assert.equal(d.me.opsPointsBalance, null)
      await fail(a.settings({ settings: db.settings }), 403)
      await fail(staff.payout({ idempotencyKey: 'no-admin-pay', amount: 1 }), 403)
      actor('A02')
      await a.account({ id: 'A01', action: 'REACTIVATE' })
      assert.equal(read().accounts.find((x) => x.id === 'A01').status, 'ACTIVE')
    })
    await test('Retired guide field is discarded on load and rejected on publish', async () => {
      const db = setup('A01')
      assert.ok(!('guideSop' in db.settings))
      assert.ok(!('guideSop' in seed(clock).settings))
      db.settings.version = 7
      db.settings.normalHours = 17
      const legacy = { ...db.settings, guideSop: 'Obsolete' }
      save({ ...db, settings: legacy })
      assert.deepEqual(loadDb(clock), JSON.parse(JSON.stringify(db)))
      assert.deepEqual((await get()).settings, db.settings)
      await fail(a.settings({ settings: legacy }), 422)
      assert.deepEqual((await get()).settings, db.settings)
      assert.ok(!read().auditLogs.some(entry => entry.action === 'SETTINGS_UPDATED'))
      for (const id of ['C01', 'T01']) {
        actor(id)
        const { settings } = await get()
        assert.ok(!('guideSop' in settings))
        assert.deepEqual(settings.recyclers, id === 'C01' ? [] : db.settings.recyclers)
      }
    })
    await test('L02 A09 require registration/contact and reject stale full settings', async () => {
      const { settings } = setup('A01')
      for (const contact of [undefined, '', ' ']) {
        const bad = structuredClone(settings)
        bad.recyclers[0].contact = contact
        await fail(a.settings({ settings: bad }), 422)
      }
      const next = structuredClone(settings)
      next.tech[0]++
      next.recyclers[0].isActive = false
      await a.settings({ settings: next })
      await assert.rejects(a.settings({ settings: { ...settings, collectorGraceDays: 2 } }), {
        status: 409,
        code: 'SETTINGS_VERSION_CONFLICT',
      })
      assert.deepEqual((await get()).settings, { ...next, version: settings.version + 1 })
      const updates = read().auditLogs.filter(entry => entry.action === 'SETTINGS_UPDATED')
      assert.equal(updates.length, 1)
      assert.equal(updates[0].ref, 'system_settings')
    })
    await test('I02 sequences expand at 999 and survive removals without reusing IDs', async () => {
      const db = setup(user, mon - hour)
      db.sequences = { DEC: 998, 'BKG-2026': 998 }
      save(db)
      const b = await u.book({ slotId: slot.id, items: [device, device], ownershipConfirmed: true })
      assert.deepEqual(
        b.items.map((i) => i.id),
        ['DEC-999', 'DEC-1000'],
      )
      const after = read()
      after.bookings = []
      save(after)
      const next = await book()
      assert.equal(next.id, 'BKG-2026-1000')
      assert.equal(next.items[0].id, 'DEC-1001')
    })
    await test('Q03 Q04 cutoff, rotation, opaque guest IDs and visit source', async () => {
      setup()
      const { code, booth } = await get()
      assert.equal(booth.checkInUntil, iso(start + 2 * hour))
      clock = Date.parse(booth.codeExpiresAt)
      await fail(g.join({ code }))
      const guest = await g.join({ code: (await get()).code })
      assert.equal(guest.entrySource, 'QR_WALK_IN')
      assert.equal(guest.visitorType, 'NORMAL_GUEST')
      assert.ok(!('visitor' in guest))
      const db = read()
      db.tickets[0].visitor = 'opaque'
      localStorage.setItem(dbKey + '.guest', 'opaque')
      save(db)
      await c.pause(slot)
      assert.equal((await g.booth()).checkInOpen, false)
      await c.resume(slot)
      clock = start + 2 * hour
      assert.equal((await g.booth()).checkInOpen, false)
      assert.equal((await get()).code, '')
      assert.equal((await g.ticket()).id, guest.id)
      await skip()
      assert.equal((await g.ticket()).status, 'EVICTED')
    })
    await test('A07 Q04 validate reasons, true booleans and direct provenance', async () => {
      for (const visitor of [user, ''])
        for (const override of [true, false]) {
          setup()
          const x = await direct(visitor, override)
          const payload = { ...x, ...rejection, expectedVersion: 0 }
          await fail(c.reject({ ...payload, reason: 'unlisted' }), 422)
          await c.reject(payload)
          const {
            tickets: [visit],
            rejections: [row],
          } = read()
          assert.equal(row.entrySource, 'DIRECT_WALK_IN')
          assert.equal(row.entrySource, visit.entrySource)
          assert.equal(row.visitorType, visitor ? 'NORMAL_REGISTERED' : 'NORMAL_GUEST')
          assert.equal(visit.override, override)
        }
      const x = await receive()
      await t.weigh({ ...x, kg: 1 })
      for (const recycle of [undefined, null, 'false', 0])
        await fail(t.close({ ...x, recycle, wipe: 'NO_STORAGE' }), 422)
      assert.equal(read().items[0].status, 'INSPECTING')
    })
    await test('Individual notification reads are recipient-scoped and never widen on invalid IDs', async () => {
      const db = setup('A01')
      db.notifications = ['A01', 'A01', user].map((userId, index) => ({
        id: 'N-' + index, userId, kind: 'LEGACY', category: 'OPERATIONS', targetUrl: '',
        title: 'Update', message: 'Update', read: false, at: iso(clock),
      }))
      save(db)
      const flags = () => read().notifications.map(n => n.read)
      for (const input of invalidReads) await fail(shared.read(input), 422)
      for (const id of ['missing', 'N-2']) await shared.read({ id })
      assert.deepEqual(flags(), [false, false, false])
      await shared.read({ id: 'N-1' })
      await shared.read({ id: 'N-1' })
      assert.deepEqual(flags(), [false, true, false])
      assert.deepEqual((await get()).notifications.filter(n => !n.read).map(n => n.id), ['N-0'])
      await shared.read()
      assert.deepEqual(flags(), [true, true, false])
      actor(user)
      await shared.read({})
      assert.deepEqual(flags(), [true, true, true])
    })
    await test('N02 U01 typed notifications, active booking and priority leave', async () => {
      const { isQueueNotification } = await server.ssrLoadModule('/src/lib/format.ts')
      const { notificationTarget } = await server.ssrLoadModule('/src/lib/notificationTarget.ts')
      assert.equal(
        isQueueNotification({
          kind: 'STRIKE_ISSUED',
          message: 'Strike Issued · Normal Queue No Show',
        }),
        false,
      )
      assert.equal(isQueueNotification({ kind: 'QUEUE_CALLED', message: 'Welcome' }), true)
      assert.equal(notificationTarget('CAMPUS_USER', { targetUrl: '/admin/accounts' }), undefined)
      await priority()
      actor(user)
      const before = await get()
      const booking = before.bookings[0]
      await fail(u.cancel({ id: booking.id, expectedLate: true }))
      await u.leaveQueue({ id: before.tickets[0].id })
      const after = await get()
      const cancelled = after.notifications.filter((n) => n.kind === 'BOOKING_CANCELLED')
      assert.equal(cancelled.length, 1)
      assert.equal(cancelled[0].refId, booking.id)
      assert.equal(notificationTarget('CAMPUS_USER', cancelled[0]).page, 'Book Slot')
      assert.ok(after.notifications.some((n) => n.kind === 'STRIKE_ISSUED'))
      assert.equal(after.serverTime, iso(clock))
      assert.ok(after.notifications.every((n) => n.userId === user && !isQueueNotification(n)))
    })
    await test('P01 delayed photo results, null rows and actor/form generations', async () => {
      const { photoReducer } = await server.ssrLoadModule('/src/roles/collector/usePendingPhoto.ts')
      const key = { actor: 'C01', formId: 'x', requestGen: 3 }
      const first = photoReducer({}, key)
      const row = { formId: 'x', version: 2, url: 'second' }
      const second = photoReducer(first, { ...key, row })
      for (const stale of [
        { actor: 'C02' },
        { formId: 'y' },
        { requestGen: 2 },
        { row: { ...row, version: 1, url: 'old' } },
      ])
        assert.equal(
          photoReducer(second, { ...key, row: { ...row, version: 4 }, ...stale }),
          second,
        )
      const cleared = photoReducer(second, { ...key, row: { ...row, version: 3, url: null } })
      assert.equal(cleared.version, 3)
      assert.equal(cleared.photo, '')
      assert.equal(photoReducer(cleared, { ...key, row }), cleared)
      assert.equal(
        photoReducer(cleared, {
          ...key,
          row: { ...row, version: 4, url: null, savedUrl: 'new saved' },
        }).photo,
        'new saved',
      )
    })
    await test('R04 only verified confirmed snapshots contribute recycled weight', async () => {
      const { environmentalReport, BatchSnapshotError } =
        await server.ssrLoadModule('/src/lib/reporting.ts')
      const { resolveReportItems } = await server.ssrLoadModule(
        '/src/roles/admin/components/reportUtils.ts',
      )
      const db = seed(clock)
      const b = db.batches.find((x) => x.status === 'CONFIRMED' && x.items.length > 1)
      const report = () => environmentalReport(db.items, undefined, db.batches)
      const original = report()
      db.items.find((i) => i.id === b.items[0]).actualWeightKg = 999
      assert.deepEqual(report(), original)
      assert.throws(() => resolveReportItems(db.items), BatchSnapshotError)
      for (const mutate of [
        (x) => x.itemSnapshots.pop(),
        (x) => x.items.reverse().pop(),
        (x) => (x.itemSnapshots[0] = x.itemSnapshots[1]),
        (x) => (x.items[0] = 'alien'),
        (x) => (x.recyclerSnapshot = null),
        (x) => (x.recyclerSnapshot.id = 'REC-999'),
        (x) => x.totalWeightKg++,
        (x) => (x.itemSnapshots[0].actualWeightKg = -1),
        ...Object.keys(mat)
          .filter((k) => k !== 'otherNote')
          .map((k) => (x) => x.materialsTotal[k]++),
      ]) {
        const bad = structuredClone(b)
        mutate(bad)
        assert.throws(
          () => resolveReportItems([], [bad]),
          (e) => e instanceof BatchSnapshotError && e.batchId === b.id,
        )
      }
      assert.throws(() => resolveReportItems([], [b, b]), BatchSnapshotError)
    })
    await test('P03 strict edge and byte limits and invalid signatures', async () => {
      const { validPhoto, evidenceDataUrl } = await server.ssrLoadModule('/src/lib/image.ts')
      const png = Buffer.from(photo.split(',')[1], 'base64')
      const encoded = (bytes) => 'data:image/png;base64,' + bytes.toString('base64')
      assert.ok(validPhoto(photo))
      for (const width of [640, 1279, 1601]) {
        const bad = Buffer.from(png)
        bad.writeUInt32BE(width, 16)
        assert.equal(validPhoto(encoded(bad)), false)
      }
      assert.equal(validPhoto(encoded(png.subarray(0, -12))), false)
      const { crc32 } = await import('node:zlib')
      for (const length of [499999, 500000]) {
        const chunk = Buffer.alloc(length - png.length)
        chunk.writeUInt32BE(chunk.length - 12)
        chunk.write('tEXtNote', 4)
        chunk.writeUInt32BE(crc32(chunk.subarray(4, -4)), chunk.length - 4)
        const padded = Buffer.concat([png.subarray(0, -12), chunk, png.subarray(-12)])
        const blob = new Blob([padded], { type: 'image/png' })
        assert.equal(Boolean(await evidenceDataUrl(blob)), length < 500000)
      }
    })
    await test('A04 replace consumed auth paths and remove only challenge parameters', async () => {
      const { updateUrlParams } = await server.ssrLoadModule('/src/lib/urlState.ts')
      const savedWindow = globalThis.window
      try {
        for (const path of ['/verify-email', '/reset-password', '/activate/']) {
          let result
          globalThis.window = {
            location: new URL(
              'https://example.org' + path + '?email=a&token=x&code=y&action=z&keep=1',
            ),
            history: {
              replaceState: (_state, _title, url) => {
                result = url
              },
            },
          }
          updateUrlParams(
            { view: 'login', email: null, token: null, code: null, action: null },
            'replace',
          )
          assert.equal(result, '/?keep=1&view=login')
        }
      } finally {
        globalThis.window = savedWindow
      }
    })
    await test('Ledger balances reconcile by dimension, offset and stable posting order', async () => {
      const { ledgerBalances } = await server.ssrLoadModule('/src/lib/opsLedger.ts')
      const db = seed(start)
      for (const id of ['C01', 'T01']) {
        const me = db.accounts.find(a => a.id === id)
        const entries = db.opsLedger.filter(l => l.userId === id)
        const rows = ledgerBalances(entries, me.opsPointsBalance, me.depositStakePts ?? 0)
        assert.ok(rows.length)
        const balances = { STAFF_OPS_POINTS: 0, COLLECTOR_DEPOSIT_STAKE: 0 }
        for (const { entry, beforeBalance, delta, afterBalance } of rows.reverse()) {
          const key = entry.dimension
          assert.equal(format.units(beforeBalance), balances[key])
          balances[key] += format.units(delta)
          assert.equal(format.units(afterBalance), balances[key])
        }
        assert.equal(balances.STAFF_OPS_POINTS, format.units(me.opsPointsBalance))
      }
      const earned = db.opsLedger.find(l => l.type === 'SHIFT_REWARD')
      const paid = db.opsLedger.find(l => l.type === 'CASH_PAYOUT')
      const rows = ledgerBalances([
        { ...earned, at: '2026-12-29T23:59:59+08:00', amount: 25 },
        { ...paid, at: '2026-12-29T16:00:00Z', amount: 0.01 },
        { ...paid, at: '2026-12-30T00:00:00+08:00', amount: 24.99 },
      ], 595, 75)
      assert.deepEqual(rows.map(r => [r.beforeBalance, r.afterBalance]),
        [[595.01, 595], [620, 595.01], [595, 620]])
    })
    await test('Guest eviction on a shifted Demo clock then return to real time', async () => {
      const { installDemoClock, setDemoTime, setDemoEnabled } =
        await server.ssrLoadModule('/src/lib/demoClock.ts')
      setup()
      clock -= 8 * day
      installDemoClock()
      setDemoTime(start)
      assert.equal(Date.now(), start)
      await g.join({ code: (await get()).code })
      await skip()
      const ticket = await g.ticket()
      assert.equal(Date.parse(ticket.cooldownUntil) - Date.parse(ticket.serverTime), 300000)
      clock += 12000
      assert.equal(queueCooldownMs((await g.ticket()).cooldownUntil, Date.now()), 288000)
      setDemoEnabled(false)
      assert.equal(Date.now(), clock)
      assert.equal(await g.ticket(), null)
      assert.equal(read().tickets[0].cooldownUntil, undefined)
    })
    await test('Virtual booth, intake, payout and ledger share the same business instant', async () => {
      const db = setup()
      db.accounts.find(a => a.id === 'C01').opsPointsBalance = 20
      save(db)
      clock -= 2 * day
      await api.clock.set({ now: iso(start) })
      const dashboard = await get()
      assert.equal(dashboard.serverTime, iso(start))
      assert.equal(dashboard.booth.serverTime, iso(start))
      assert.equal((await g.booth()).serverTime, iso(start))
      const item = await c.accept({ ...await direct(), device, expectedVersion: 0 })
      assert.equal(item.createdAt, iso(start))
      const payout = await staff.payout({ amount: 1.23, idempotencyKey: 'clock-payout' })
      const after = await get()
      assert.equal(payout.at, iso(start))
      assert.equal(after.me.opsPointsBalance, 18.77)
      assert.equal(after.opsLedger[0].at, payout.at)
      assert.equal(after.opsLedger[0].ref, payout.id)
      assert.match(payout.id, /^PAY-\d{4,}$/)
      assert.equal(after.opsLedger[0].id, 'OPS-3')
      const saved = read()
      saved.opsLedger[0].id = crypto.randomUUID()
      save(saved)
      await staff.payout({ amount: 0.01, idempotencyKey: 'next-payout' })
      assert.equal(read().opsLedger[0].id, 'OPS-4')
    })
    await test('Demo OFF clock rejects rewinds without changing records or clock state', async () => {
      setup('C01')
      const service = api.clock
      const saved = read()
      assert.deepEqual(await service.status(), {
        now: iso(start), offsetMs: 0, isVirtual: false, allowRewind: false, canReseed: false,
      })
      assert.equal((await service.set({ now: iso(start) })).now, iso(start))
      assert.equal((await service.reset()).isVirtual, false)
      const shifted = await service.shift({ deltaMs: 60000 })
      assert.equal(shifted.offsetMs, 60000)
      assert.equal(shifted.now, iso(start + 60000))
      const before = [...localStorage]
      for (const deltaMs of [0, -1, -hour, NaN, Infinity, -Infinity])
        await fail(service.shift({ deltaMs }), 422)
      for (const now of ['bad', '2027-02-31T09:00:00+08:00', '2027-01-01T24:00Z',
        '2027-01-01T12:00', '2026-12-21T09:00:59+08:00', iso(start)])
        await fail(service.set({ now }), 422)
      await fail(service.reset(), 422)
      assert.deepEqual(await service.status(), shifted)
      assert.deepEqual([...localStorage], before)

      // The first slot is open. Both the dashboard and direct adapter must skip it.
      assert.equal((await service.jump({ target: 'SHIFT_OPEN' })).now, second.start)
      const sunday = mon + 6 * day
      assert.equal((await service.jump({ target: 'SUN_LOCK' })).now, iso(sunday))
      assert.equal((await service.jump({ target: 'SUN_LOCK' })).now, iso(sunday + 7 * day))
      assert.equal((await service.set({ now: iso(sunday + 8 * day) })).now, iso(sunday + 8 * day))
      await fail(service.reset(), 422)
      assert.deepEqual(read(), saved)
    })
    await test('Standalone mock clock preserves records and supports both directions', async () => {
      setup('C01')
      saveDemoDb(read())
      const demo = await server.ssrLoadModule('/src/lib/demoClock.ts')
      const saved = read()
      const service = api.clock
      await service.reset()
      assert.deepEqual(await service.status(), {
        now: iso(clock), offsetMs: 0, isVirtual: false, allowRewind: true, canReseed: true,
      })
      let time = clock
      for (const deltaMs of [-7 * day, -day, -hour, -900000, 60000, 900000, hour, day]) {
        time += deltaMs
        assert.equal((await service.shift({ deltaMs })).now, iso(time))
      }
      for (const ms of [clock - day, clock + day])
        assert.equal((await service.set({ now: iso(ms) })).now, iso(ms))
      const starts = saved.slots.filter(s => ['CLAIMED', 'CONFIRMED', 'OPEN'].includes(s.status)).map(s => s.start)
      const open = demo.getNextShiftOpenMs(starts)
      assert.equal((await service.jump({ target: 'SHIFT_OPEN' })).now, iso(open))
      const lock = demo.getUpcomingSundayLockMs()
      assert.equal((await service.jump({ target: 'SUN_LOCK' })).now, iso(lock))
      assert.equal((await service.reset()).now, iso(clock))
      assert.deepEqual(read(), saved)
    })
    console.log(count + ' regression scenarios passed')
  }
} finally {
  globalThis.fetch = originalFetch
  Date.now = original
  await server.close()
}
