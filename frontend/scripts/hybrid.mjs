import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const origin = 'https://api.apcycle.tech'
const root = origin + '/api/v3/'
process.env.VITE_DATA_MODE = 'hybrid'
process.env.VITE_API_BASE_URL = origin + '///'
process.env.VITE_ENABLE_VIRTUAL_CLOCK = 'true'
const server = await createServer({
  cacheDir: 'node_modules/.vite-hybrid',
  server: { host: '127.0.0.1', port: 5197, hmr: false },
})
let browser
try {
  await server.listen()
  const base = server.resolvedUrls.local[0]
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' })
  const context = await browser.newContext()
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
  const panel = tab.getByRole('button', { name: 'Demo Mode data and UI state controls' })
  const clock = tab.getByRole('button', { name: 'Virtual Clock' })
  const login = tab.locator('form').getByRole('button', { name: 'Sign in', exact: true })
  const checkToggle = async on => {
    await toggle.waitFor()
    assert.equal(await toggle.count(), 1)
    assert.equal(await toggle.getAttribute('aria-checked'), String(on))
    assert.equal(await panel.count(), 0)
  }
  const switchMode = async (button = toggle) => {
    await Promise.all([tab.waitForEvent('domcontentloaded'), button.click()])
  }
  async function checkClearance(target) {
    for (const size of screens) {
      await tab.setViewportSize(size)
      await target.waitFor()
      const a = await toggle.boundingBox()
      const b = await target.boundingBox()
      assert.ok(a.x >= 0 && a.x + a.width <= size.width && a.y >= 0 && a.y + a.height <= b.y,
        JSON.stringify({ size, a, b }))
    }
  }
  await tab.goto(base)
  await checkToggle(true)
  await tab.evaluate(() => {
    localStorage.setItem('apcycle.demoMode', 'false')
    localStorage.setItem('apcycle.hybrid.demoEnabled', 'invalid')
    const original = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key === 'apcycle.hybrid.demoEnabled') throw new Error('Storage blocked')
      original.call(this, key, value)
    }
  })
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
    for (const fn of [() => s.api.auth.demo({ id: 'A01' }), () => s.api.clock.status(), () => simulateCameraPhoto('test')]) {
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
  assert.deepEqual(data.blocked, [403, 403, 'Camera simulation is demo only.'])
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
    await checkToggle(false)
    if (state === 'pending') break
    await login.waitFor()
    assert.equal(await tab.getByText('API session unavailable').count(), Number(state !== '403'))
    if (state !== '403') assert.equal(await tab.evaluate(() => window.streams.length), 0)
    if (state === 'network') {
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
  await tab.goto(base + '?view=login')
  await tab.getByRole('button', { name: 'Admin', exact: true }).click()
  await panel.waitFor()
  assert.equal(await toggle.count(), 0)
  await clock.waitFor()
  await panel.click()
  await tab.getByRole('button', { name: 'Reset Demo', exact: true }).click()
  await tab.getByRole('button', { name: 'Close demo panel' }).click()
  assert.equal(await tab.evaluate(() => localStorage.getItem('apcycle.demoMode')), 'false')
  await tab.evaluate(async () => {
    const { api } = await import('/src/services/index.ts')
    await api.clock.shift({ deltaMs: 60000 })
    sessionStorage.setItem('fixture', JSON.stringify(await api.shared.dashboard()))
    sessionStorage.removeItem('response')
  })
  await panel.click()
  await switchMode(tab.getByRole('switch', { name: 'Demo Data' }))
  await checkToggle(false)
  await checkClearance(tab.getByRole('navigation', { name: 'Mobile navigation' }))
  await tab.emulateMedia({ media: 'print' })
  assert.equal(await toggle.isVisible(), false)
  await tab.emulateMedia({ media: 'screen' })
  await tab.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await tab.waitForFunction(() => window.calls.filter(c => c.url.endsWith('/shared/dashboard')).length >= 2)
  assert.equal(await clock.count(), 0)
  assert.equal(await tab.evaluate(() => Date.now === window.realTime), true)
  await tab.evaluate(() => sessionStorage.setItem('response', 'broken'))
  await tab.reload()
  await tab.waitForFunction(() => window.calls.some(c => c.url.endsWith('/shared/dashboard')))
  await checkToggle(false)
  const other = await context.newPage()
  await other.goto(base + '?view=ticket')
  await other.getByText('Demo OFF', { exact: true }).waitFor()
  await tab.evaluate(() => {
    // Capture the last document's stream count before the browser tears it down.
    window.addEventListener('pagehide', () => sessionStorage.setItem('previousStreams', String(window.streams.length)))
  })
  await switchMode()
  await panel.waitFor()
  assert.ok(await tab.evaluate(() => Number(sessionStorage.getItem('previousStreams')) > 0 && window.streams.length === 0))
  await other.getByText('Demo ON', { exact: true }).waitFor()
  assert.equal(await tab.evaluate(() => localStorage.getItem('apcycle.demoMode')), 'false')
  assert.equal(await tab.evaluate(() => window.calls.length), 0)
  assert.deepEqual(errors, [])
  console.log('PASS session failures, pending recovery, guest, dashboard, clock, mobile clearance and cross-tab reload')
} finally {
  await browser?.close()
  await server.close()
}
