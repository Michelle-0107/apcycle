import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const origin = 'https://api.apcycle.tech'
const root = origin + '/api/v3/'
process.env.VITE_DATA_MODE = 'hybrid'
process.env.VITE_API_BASE_URL = origin + '///'
for (const enabled of [true, false]) {
  process.env.VITE_ENABLE_VIRTUAL_CLOCK = String(enabled)
  const server = await createServer({
    cacheDir: 'node_modules/.vite-hybrid',
    server: { host: '127.0.0.1', port: 5197, hmr: false },
  })
  let browser
  try {
    await server.listen()
    browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' })
    await checkHybrid(browser, server.resolvedUrls.local[0], enabled)
  } finally {
    await browser?.close()
    await server.close()
  }
}

async function checkHybrid(browser, base, enabled) {
  const context = await browser.newContext({ hasTouch: true })
  const errors = []
  const screens = [{ width: 375, height: 812 }, { width: 768, height: 1024 }]
  await context.route(origin + '/**', route => {
    errors.push('Unexpected outbound request ' + route.request().url())
    return route.abort()
  })
  await context.addInitScript(() => {
    const original = window.fetch
    window.calls = []
    window.streams = []
    window.realTime = Date.now
    window.EventSource = class extends EventTarget {
      constructor(url, options) {
        super()
        this.record = { url, ...options }
        window.streams.push(this.record)
        setTimeout(() => this.onopen?.(), 0)
      }
      close() { this.record.closed = true }
    }
    window.fetch = async (url, options) => {
      if (!String(url).includes('/api/v3/')) return original(url, options)
      const { method, credentials, headers, body } = options
      window.calls.push({ url, method, credentials, headers,
        body: body instanceof FormData ? [...body.keys()] : body })
      const path = url.split('/api/v3/')[1]
      const state = sessionStorage.getItem('response')
      const dashboard = JSON.parse(sessionStorage.getItem('fixture'))
      if (path === 'auth/session') {
        if (state === 'pending') return new Promise(() => {})
        if (state === 'network') throw new TypeError('Failed to fetch')
        if (state === 'invalid') return new Response('invalid')
        if (Number(state)) return new Response('', { status: Number(state) })
        return Response.json(dashboard?.me ?? null)
      }
      if (path === 'shared/dashboard' && state !== 'broken') return Response.json(dashboard)
      if (path === 'clock/status' || path === 'clock/shift') {
        const offsetMs = path === 'clock/shift' ? 60000 : 0
        return Response.json({
          now: new Date(Date.now() + offsetMs).toISOString(), isVirtual: offsetMs > 0,
          offsetMs, allowRewind: false, canReseed: false,
        })
      }
      if (path === 'guest/ticket') return Response.json(null)
      if (path === 'guest/booth') return Response.json({
        status: 'CLOSED', slotId: null, checkInOpen: false, checkInUntil: null, codeExpiresAt: null,
      })
      if (path === 'uploads/evidence') return Response.json({ key: 'proof', url: 'https://example.org/proof' })
      if (path === 'shared/read') return new Response(null, { status: 204 })
      if (path.startsWith('collector/getPendingPhoto')) return Response.json({
        formId: 'A B&1', version: 0, url: null, updatedAt: null,
      })
      return new Response('Unavailable', { status: 503 })
    }
  })
  const tab = await context.newPage()
  tab.setDefaultTimeout(15000)
  tab.on('pageerror', e => errors.push(e.message))
  const toggle = tab.getByRole('switch', { name: 'Use demo data' })
  const fab = tab.getByRole('button', { name: /^Data source,/ })
  const card = tab.getByRole('region', { name: 'Data source' })
  const openCard = async () => {
    if (!await card.isVisible()) await fab.click()
    await card.waitFor()
  }
  const panel = tab.getByRole('button', { name: 'Demo Mode data and UI state controls' })
  const reset = card.getByRole('button', { name: 'Reset Demo', exact: true })
  const presets = card.locator('button[aria-pressed]')
  const assertCleanTopbar = async () => {
    assert.equal(await panel.count(), 0)
    assert.equal(await tab.locator('header').getByText('Scenarios', { exact: true }).count(), 0)
    assert.equal(await tab.getByRole('switch', { name: 'Demo Data', exact: true }).count(), 0)
  }
  const clock = tab.getByRole('button', { name: 'Virtual Clock' })
  const login = tab.locator('form').getByRole('button', { name: 'Sign in', exact: true })
  const checkToggle = async on => {
    await fab.waitFor()
    assert.equal(await fab.count(), 1)
    await openCard()
    assert.equal(await toggle.count(), 1)
    assert.equal(await toggle.getAttribute('aria-checked'), String(on))
    assert.match(await card.innerText(), /api\.apcycle\.tech/)
    await assertCleanTopbar()
    assert.equal(await presets.count(), 0)
    assert.equal(await reset.count(), 0)
    assert.equal((await card.boundingBox()).width, 300)
    await tab.keyboard.press('Escape')
    await card.waitFor({ state: 'hidden' })
  }
  const switchMode = async (button = toggle) => {
    await openCard()
    await Promise.all([tab.waitForEvent('domcontentloaded'), button.click()])
  }
  async function checkClearance(target) {
    for (const size of screens) {
      await tab.setViewportSize(size)
      await target.waitFor()
      await tab.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      const a = await fab.boundingBox()
      const b = await target.boundingBox()
      assert.ok(a.x >= 0 && a.x + a.width <= size.width && a.y >= 0 && a.y + a.height <= size.height - 68 &&
        (a.y + a.height <= b.y || b.y + b.height <= a.y || a.x + a.width <= b.x || b.x + b.width <= a.x),
        JSON.stringify({ size, a, b }))
    }
  }
  await tab.goto(base)
  await checkToggle(true)
  const header = tab.locator('.public-site > header').first()
  await header.waitFor()
  const settle = () => tab.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  async function dragTo(x, y) {
    const start = await fab.boundingBox()
    await tab.mouse.move(start.x + 24, start.y + 24)
    await tab.mouse.down()
    await tab.mouse.move(x, y, { steps: 4 })
    await tab.mouse.up()
    await settle()
  }
  for (const size of [{ width: 1440, height: 900 }, { width: 1024, height: 768 }, ...screens]) {
    await tab.setViewportSize(size)
    await settle()
    const before = await header.boundingBox()
    assert.equal(before.y, 0)
    const box = await fab.boundingBox()
    assert.deepEqual([box.width, box.height], [48, 48])
    assert.equal(await fab.evaluate(el => getComputedStyle(el).zIndex), '60')
    if (size.width === 1440) {
      assert.equal(box.x, size.width - 68)
      assert.equal(box.y, size.height - 68)
      await dragTo(box.x + 29, box.y + 24)
      assert.ok(await card.isVisible())
      await fab.click()
      assert.equal(await card.isVisible(), false)
    }
    for (const x of [1, size.width - 1]) {
      for (const y of [1, size.height - 1]) {
        await dragTo(x, y)
        assert.equal(await card.isVisible(), false)
        const p = await fab.boundingBox()
        assert.equal(p.x, x === 1 ? 16 : size.width - 64)
        assert.equal(p.y, y === 1 ? 16 : size.height - (size.width < 1024 ? 132 : 64))
        await openCard()
        assert.deepEqual(await header.boundingBox(), before)
        const rect = await card.boundingBox()
        assert.ok(rect.x >= 16 && rect.y >= 16 && rect.x + rect.width <= size.width - 16 &&
          rect.y + rect.height <= size.height - 16)
        assert.equal(await card.evaluate(el => getComputedStyle(el).zIndex), '60')
        await tab.getByRole('button', { name: 'Close data source' }).click()
      }
    }
  }
  const saved = await fab.boundingBox()
  await tab.reload()
  await fab.waitFor()
  assert.deepEqual(await fab.boundingBox(), saved)
  const cdp = await context.newCDPSession(tab)
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: x == null ? [] : [{ x, y }],
  })
  for (const end of ['touchCancel', 'touchEnd']) {
    await touch('touchStart', saved.x + 24, saved.y + 24)
    await touch('touchMove', 110, 150)
    await settle()
    assert.equal((await fab.boundingBox()).x, 86)
    await touch(end)
    await settle()
    assert.equal(await card.isVisible(), false)
    assert.equal((await fab.boundingBox()).x, end === 'touchCancel' ? saved.x : 86)
  }
  await fab.tap()
  await card.waitFor()
  await tab.mouse.click(5, 200)
  await card.waitFor({ state: 'hidden' })
  await fab.focus()
  await tab.keyboard.press('Enter')
  await card.waitFor()
  await tab.keyboard.press('Escape')
  assert.ok(await fab.evaluate(el => el === document.activeElement))
  await tab.setViewportSize(screens[0])
  await settle()
  await dragTo(374, 811)
  await tab.evaluate(() => localStorage.removeItem('apcycle.hybrid.fabPos'))
  console.log('PASS zero offset, corners, drag threshold, touch cancellation, persistence and dismissal')
  await tab.evaluate(() => {
    localStorage.setItem('apcycle.demoMode', 'false')
    localStorage.setItem('apcycle.hybrid.demoEnabled', 'invalid')
    const original = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key === 'apcycle.hybrid.demoEnabled') throw new Error('Storage blocked')
      original.call(this, key, value)
    }
  })
  await openCard()
  const dialog = tab.waitForEvent('dialog')
  const click = toggle.click()
  const warning = await dialog
  assert.match(warning.message(), /browser storage/)
  await warning.dismiss()
  await click
  await checkToggle(true)
  await tab.goto(base + '?view=login')
  await tab.getByText('Demo access', { exact: true }).waitFor()
  await checkToggle(true)
  await checkClearance(login)
  assert.deepEqual(await tab.evaluate(() => [window.calls.length, window.streams.length]), [0, 0])
  await tab.evaluate(() => history.replaceState(null, '', '/invite?email=a&token=b&code=c&page=foo&view=activate'))
  await switchMode()
  assert.equal(tab.url(), base)
  await checkToggle(false)
  assert.equal((await header.boundingBox()).y, 0)
  await tab.goto(base + '?view=scanner')
  await checkToggle(false)
  await tab.goto(base + '?view=login')
  await checkClearance(login)
  assert.equal(await tab.getByText('Demo access', { exact: true }).count(), 0)
  assert.equal(await tab.evaluate(() => Date.now === window.realTime), true)
  const data = await tab.evaluate(async () => {
    const s = await import('/src/services/index.ts')
    const { simulateCameraPhoto } = await import('/src/lib/image.ts')
    const blocked = []
    for (const fn of [() => s.api.auth.demo({ id: 'A01' }), () => simulateCameraPhoto('test')]) {
      try { await fn() } catch (e) { blocked.push(e.status ?? e.message) }
    }
    for (const scope of [{ topic: 'dashboard' }, { topic: 'pending-photo', formId: 'A B&1' }]) {
      s.subscribeScope(scope)(() => {}, () => {}, () => {})()
    }
    await s.api.shared.read({ id: 'N-1' })
    await s.api.collector.getPendingPhoto({ formId: 'A B&1' })
    const canvas = document.createElement('canvas')
    canvas.width = 1280
    canvas.height = 720
    const file = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg'))
    const evidence = await s.api.shared.uploadEvidence(file)
    return { blocked, evidence, calls: window.calls, streams: window.streams,
      helpers: [s.mockMode, s.isDemoMode(), s.demoAccounts(), s.demoPasskeyHint ?? null, s.getDemoSeedExports()] }
  })
  assert.deepEqual(data.helpers, [false, false, [], null, []])
  assert.deepEqual(data.blocked, [403, 'Camera simulation is demo only.'])
  assert.equal(data.evidence.url, 'https://example.org/proof')
  assert.ok(data.calls.every(c => c.credentials === 'include' && c.url.startsWith(root) && !c.url.includes('/clock/')))
  assert.ok(data.calls.some(c => c.url === root + 'auth/session'))
  assert.ok(data.calls.some(c => c.url === root + 'shared/read' && c.body === '{"id":"N-1"}'))
  assert.ok(data.calls.some(c => c.url === root + 'collector/getPendingPhoto?formId=A+B%261'))
  const upload = data.calls.find(c => c.url === root + 'uploads/evidence')
  assert.deepEqual(upload.body, ['file'])
  assert.equal(upload.headers, undefined)
  for (const topic of ['guest', 'dashboard', 'pending-photo&formId=A+B%261']) {
    assert.ok(data.streams.some(s => s.url === root + 'events?topic=' + topic && s.withCredentials))
  }
  console.log('PASS signed-out switch, REST, upload, credentialed SSE and live isolation')
  for (const state of ['403', '404', '500', 'network', 'invalid', 'pending']) {
    await tab.evaluate(x => sessionStorage.setItem('response', x), state)
    await tab.goto(base + '?view=login')
    await fab.waitFor()
    if (state === 'pending') {
      await checkToggle(false)
      break
    }
    await login.waitFor()
    if (state !== '403') await card.waitFor()
    assert.equal(await tab.getByText('API session unavailable').count(), Number(state !== '403'))
    await checkToggle(false)
    await tab.evaluate(() => window.dispatchEvent(new PopStateEvent('popstate')))
    await settle()
    assert.equal(await card.isVisible(), false)
    if (state !== '403') assert.equal(await tab.evaluate(() => window.streams.length), 0)
    if (state === '500') {
      await openCard()
      await switchMode(card.getByText('Turn Demo ON'))
      await checkToggle(true)
      await switchMode()
      await card.waitFor()
    }
    if (state === 'network') {
      await openCard()
      await tab.getByRole('button', { name: 'Retry', exact: true }).click()
      await card.waitFor()
      assert.ok(await card.getByText('Turn Demo ON').isVisible())
      await tab.evaluate(() => sessionStorage.removeItem('response'))
      await tab.getByRole('button', { name: 'Retry', exact: true }).click()
      await tab.waitForFunction(() => window.streams.length > 0)
      assert.equal(await tab.getByText('API session unavailable').count(), 0)
    }
  }
  await switchMode()
  await checkToggle(true)
  await tab.goto(base + '?view=scanner')
  await checkToggle(true)
  async function checkRole(role, count) {
    await clock.waitFor()
    await assertCleanTopbar()
    await openCard()
    await card.getByText(role + ' UI States', { exact: true }).waitFor()
    assert.equal(await presets.count(), count)
    assert.equal(await toggle.count(), 1)
    assert.equal(await reset.count(), 1)
    assert.match(await card.innerText(), /wipes unsaved test changes/)
    assert.equal(await card.locator('[aria-pressed=true]').count(), 0)
  }
  async function checkExpandedBounds() {
    for (const { width, height } of [...screens, { width: 1024, height: 768 }, { width: 1440, height: 900 }]) {
      await tab.setViewportSize({ width, height })
      await settle()
      const bottom = height - (width < 1024 ? 84 : 16)
      for (const [x, y] of [[1, 1], [width - 1, 1], [width / 2, bottom / 2], [1, height - 1], [width - 1, height - 1]]) {
        await dragTo(x, y)
        await openCard()
        const rect = await card.boundingBox()
        assert.equal(rect.width, 340)
        assert.ok(rect.x >= 16 && rect.x + rect.width <= width - 16 &&
          rect.y >= 16 && rect.y + rect.height <= bottom, JSON.stringify(rect))
        const footer = await reset.boundingBox()
        const close = card.getByRole('button', { name: 'Close data source' })
        const head = await close.boundingBox()
        assert.ok(footer.y + footer.height <= rect.y + rect.height && head.y >= rect.y)
        for (const target of [presets.last(), presets.first(), toggle]) {
          await target.scrollIntoViewIfNeeded()
          const b = await target.boundingBox()
          assert.ok(b.y >= head.y + head.height - 1 && b.y + b.height <= footer.y + 1, JSON.stringify({ b, head, footer }))
          assert.deepEqual(await reset.boundingBox(), footer)
          assert.deepEqual(await close.boundingBox(), head)
        }
      }
    }
  }
  const status = async expected => tab.waitForFunction(async value => {
    const { api } = await import('/src/services/index.ts')
    return ((await api.auth.session())?.status ?? null) === value
  }, expected)
  for (const [role, count, empty] of [
    ['Collector', 5, 'Empty / No Shifts'], ['Technician', 4, 'Empty Workbench'],
    ['Campus User', 5, 'Empty / New Campus User'], ['Admin', 3, 'Empty / All Clear'],
  ]) {
    await tab.evaluate(async () => (await import('/src/services/index.ts')).api.auth.logout())
    await tab.goto(base + '?view=login')
    const access = tab.getByRole('button', { name: role, exact: true })
    await access.waitFor()
    if (role === 'Campus User') {
      // Keep the popover open through sign-in to exercise compact -> expanded layout.
      await openCard()
      assert.equal((await card.boundingBox()).width, 300)
      await access.evaluate(button => button.click())
      await reset.waitFor()
    } else await access.click()
    await checkRole(role, count)
    if (role === 'Campus User') await checkExpandedBounds()
    for (const preset of await presets.all()) {
      const name = await preset.locator('div').first().innerText()
      if (name === empty || /^(Active \(|Suspended \(|Banned \()/.test(name)) continue
      await preset.click()
      await status('ACTIVE')
      assert.equal(await preset.getAttribute('aria-pressed'), 'true', name)
    }
    await card.getByText(empty, { exact: true }).click()
    await status('ACTIVE')
    assert.equal(await card.locator('[aria-pressed=true]').count(), 1)
    assert.equal(await tab.evaluate(async () =>
      (await (await import('/src/services/index.ts')).api.shared.dashboard()).items.length), 0)
    await tab.evaluate(async () => (await import('/src/services/index.ts')).api.clock.shift({ deltaMs: 60000 }))
    await reset.click()
    await status('ACTIVE')
    assert.equal(await tab.evaluate(async () => {
      const { api } = await import('/src/services/index.ts')
      return !(await api.clock.status()).isVirtual && (await api.shared.dashboard()).items.length > 0
    }), true)
    assert.equal(await card.locator('[aria-pressed=true]').count(), 0)
    if (role === 'Campus User') {
      const suspended = tab.getByText(/Account suspended · Read-only mode/)
      await card.getByText('Suspended (3/5 Frozen)').click()
      await suspended.waitFor()
      await status('SUSPENDED')
      await card.getByText('Active (1/5 Strike)').click()
      await status('ACTIVE')
      await suspended.waitFor({ state: 'hidden' })
      await card.getByText('Banned (5/5 Blocked)').click()
      await status(null)
      await clock.waitFor({ state: 'hidden' })
      await reset.waitFor({ state: 'hidden' })
      await checkToggle(true)
    }
    if (role === 'Technician') {
      // The full seed contains a deactivated technician, without a dedicated preset.
      await tab.evaluate(async () => {
        const { dbKey } = await import('/src/data/mockDb.ts')
        sessionStorage.setItem(dbKey, 'T03')
      })
      await tab.reload()
      await tab.getByText(/Account deactivated · Navigation is restricted/).waitFor()
      assert.equal(await tab.getByRole('heading', { name: 'Unified Workbench' }).count(), 0)
      await tab.getByRole('heading', { name: 'Ops Points & Payouts', exact: true }).first().waitFor()
      await checkRole(role, count)
      await reset.click()
      await status('DEACTIVATED')
    }
  }
  console.log('PASS 17 role presets, reset, account restrictions, clean Topbar and bounded FAB scrolling')
  assert.equal(await tab.evaluate(() => localStorage.getItem('apcycle.demoMode')), 'false')
  await tab.evaluate(async () => {
    const { api } = await import('/src/services/index.ts')
    await api.clock.shift({ deltaMs: 60000 })
    sessionStorage.setItem('fixture', JSON.stringify(await api.shared.dashboard()))
    sessionStorage.removeItem('response')
  })
  await switchMode()
  await checkToggle(false)
  await checkClearance(tab.getByRole('navigation', { name: 'Mobile navigation' }))
  await openCard()
  await tab.emulateMedia({ media: 'print' })
  assert.equal(await fab.isVisible(), false)
  assert.equal(await toggle.isVisible(), false)
  await tab.emulateMedia({ media: 'screen' })
  await tab.keyboard.press('Escape')
  await tab.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await tab.waitForFunction(() => window.calls.filter(c => c.url.endsWith('/shared/dashboard')).length >= 2)
  if (enabled) {
    await clock.click()
    const controls = tab.getByRole('region', { name: 'Virtual Clock controls' })
    await controls.getByText(/advances time forward only/).waitFor()
    assert.equal(await controls.getByRole('button', { name: /^-/ }).count(), 0)
    await controls.getByRole('button', { name: '+1m', exact: true }).click()
    await controls.getByText('MYT Clock (virtual)').waitFor()
    await tab.keyboard.press('Escape')
  } else {
    assert.equal(await clock.count(), 0)
    const blocked = await tab.evaluate(async () => {
      const { api } = await import('/src/services/index.ts')
      return Promise.all(Object.values(api.clock).map(fn => fn().then(() => null, e => e.status)))
    })
    assert.deepEqual(blocked, [403, 403, 403, 403, 403])
  }
  const calls = await tab.evaluate(() => window.calls.filter(c => c.url.includes('/clock/'))
    .map(c => [c.method, c.url, c.credentials, c.body ?? null]))
  assert.deepEqual(calls, enabled ? [
    ['GET', root + 'clock/status', 'include', null],
    ['POST', root + 'clock/shift', 'include', '{"deltaMs":60000}'],
  ] : [])
  console.log('PASS hybrid live clock flag=' + enabled)
  assert.equal(await tab.evaluate(() => Date.now === window.realTime), true)
  await tab.evaluate(() => sessionStorage.setItem('response', 'broken'))
  await tab.reload()
  await tab.waitForFunction(() => window.calls.some(c => c.url.endsWith('/shared/dashboard')))
  await checkToggle(false)
  const other = await context.newPage()
  await other.goto(base + '?view=ticket')
  await other.getByRole('button', { name: 'Data source, Demo OFF' }).waitFor()
  await tab.evaluate(() => {
    // Capture the last document's stream count before the browser tears it down.
    window.addEventListener('pagehide', () => sessionStorage.setItem('previousStreams', String(window.streams.length)))
  })
  await switchMode()
  await checkRole('Admin', 3)
  assert.ok(await tab.evaluate(() => Number(sessionStorage.getItem('previousStreams')) > 0 && window.streams.length === 0))
  await other.getByRole('button', { name: 'Data source, Demo ON' }).waitFor()
  assert.equal(await tab.evaluate(() => localStorage.getItem('apcycle.demoMode')), 'false')
  assert.equal(await tab.evaluate(() => window.calls.length), 0)
  assert.deepEqual(errors, [])
  console.log('PASS session failures, pending recovery, guest, dashboard, clock, mobile clearance and cross-tab reload')
}
