import { createServer } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'

assert.notEqual(process.env.VITE_DATA_MODE, 'api', 'Browser fixtures require mock mode')
const server = await createServer({
  // The SSR-only smoke runner disables dependency discovery. Keep its optimizer cache separate.
  cacheDir: 'node_modules/.vite-browser',
  optimizeDeps: {
    include: ['react', 'react-dom/client', 'lucide-react', 'jsqr', 'qrcode.react', 'recharts'],
  },
  server: { host: '127.0.0.1', port: 5189, hmr: false },
})
const action = (tab, name) => tab.getByRole('button', { name, exact: true }).first().click()
const menu = (tab, name) => tab.locator('aside').getByTitle(name, { exact: true }).click()
const painted = (tab) =>
  tab.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))),
      ),
  )
const serviceModule = '/src/services/index.ts'
// Exercise real image decoding with two distinct, SRS-sized captures.
async function uploadCapture(tab, label) {
  const url = await tab.evaluate(async label => {
    const { simulateCameraPhoto } = await import('/src/lib/image.ts')
    return simulateCameraPhoto(label)
  }, label)
  const mimeType = url.slice(5, url.indexOf(';'))
  await tab.locator('input[type=file]').first().setInputFiles({
    name: label + '.' + mimeType.split('/')[1], mimeType,
    buffer: Buffer.from(url.split(',')[1], 'base64'),
  })
}
let browser
try {
  await server.listen()
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || 'chrome',
    headless: true,
  })
  const desktop = { width: 1366, height: 850 }
  const context = await browser.newContext({ viewport: desktop })
  const errors = []
  const consoleErrors = []
  const monitor = (ctx) =>
    ctx.on('page', (tab) => {
      tab.setDefaultTimeout(12000)
      tab.setDefaultNavigationTimeout(30000)
      tab.on('pageerror', (e) => consoleErrors.push(e.message))
      tab.on('console', (m) => {
        if (m.type() === 'error' || (m.type() === 'warning' && /react|hydration/i.test(m.text())))
          consoleErrors.push(m.text().slice(0, 300))
      })
      tab.on('dialog', async (d) => {
        errors.push(d.message())
        await d.dismiss()
      })
    })
  monitor(context)
  const page = await context.newPage()
  const { emptySeed, REAL_DB_KEY, dbKey } = await server.ssrLoadModule('/src/data/mockDb.ts')
  const monday = Date.parse('2026-12-21T00:00:00+08:00')
  const db = emptySeed(monday)
  const slot = db.slots[0]
  Object.assign(slot, { collectorId: 'C01', status: 'CLAIMED' })
  Object.assign(db.slots[1], { collectorId: 'C01', status: 'CLAIMED' })
  db.accounts.find((a) => a.id === 'C02').depositStakePts = 0
  const start = Date.parse(slot.start)
  await page.addInitScript(
    ({ key, seed }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(seed))
    },
    { key: REAL_DB_KEY, seed: db },
  )
  const button = (name) => page.getByRole('button', { name, exact: true })
  const click = async (name) => {
    await button(name).first().click()
  }
  const nav = async (name) =>
    page
      .locator('aside nav')
      .getByRole('button', { name: new RegExp('^' + name) })
      .first()
      .click()
  const modal = page.getByRole('alertdialog')
  const confirm = async (name) => modal.getByRole('button', { name, exact: true }).click()
  const upload = () =>
    uploadCapture(page, 'intake')
  const state = async (table, status = '') => {
    const handle = await page.waitForFunction(
      ({ key, table, status }) =>
        JSON.parse(localStorage.getItem(key))[table].find(
          (row) => !status || row.status === status,
        ),
      { key: REAL_DB_KEY, table, status },
      { timeout: 5000 },
    )
    return handle.jsonValue()
  }
  const login = async (role, time = start + 2 * 3600000) => {
    await page.clock.setFixedTime(new Date(time))
    if (page.url() === 'about:blank') {
      await page.goto(server.resolvedUrls.local[0])
    } else {
      await page.evaluate((key) => sessionStorage.removeItem(key), dbKey)
      await page.reload()
    }
    await click(/^Sign in$/i)
    await click(role)
    await page.locator('aside nav').waitFor()
    console.log('Signed in:', role)
  }
  try {
    await login('Campus User', monday - 3600000)
    await nav('Book Slot')
    await click(/Bookable.*Select/i)
    const models = page.getByRole('textbox', { name: /Brand \/ Model/ })
    await models.first().fill('QA laptop')
    await page.getByLabel('Category').first().selectOption('Laptop')
    await click(/^Add Item/)
    await models.nth(1).fill('QA box')
    await page.getByRole('checkbox').check()
    await click('Review & Confirm Booking')
    await page.evaluate(async path => {
      const {api} = await import(path)
      const book = api.campus.book
      const dashboard = api.shared.dashboard
      let committed = false
      api.campus.book = async body => {
        const result = await book(body)
        committed = true
        return result
      }
      api.shared.dashboard = async () => {
        if (committed) throw Error('Test read unavailable')
        return dashboard()
      }
      window.addEventListener('restore-dashboard', () => {
        api.shared.dashboard = dashboard
        api.campus.book = book
      }, {once:true})
    }, serviceModule)
    await confirm('Confirm Booking')
    const retry = button('Retry refresh')
    await retry.waitFor()
    assert.equal(await models.first().inputValue(), 'QA laptop')
    assert.ok(await modal.getByRole('button', {name:'Confirm Booking'}).isDisabled())
    await page.evaluate(() => window.dispatchEvent(new Event('restore-dashboard')))
    await retry.click()
    await modal.waitFor({state:'hidden'})
    assert.equal(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).bookings.length, REAL_DB_KEY), 1)
    const booking = await state('bookings', 'CONFIRMED')
    assert.equal(booking.items.length, 2)
    console.log(
      'Booked',
      booking.number,
      booking.items.map((i) => i.id),
    )
    await login('Collector', start - 3600000)
    await click('Confirm Opening')
    await state('slots', 'CONFIRMED')
    await page.clock.setFixedTime(new Date(start))
    await page.reload()
    await click('Open Booth')
    await click('Call Next · ' + booking.number)
    await click('Start Counter Collection')
    for (const item of booking.items) await page.getByText(item.id).first().waitFor()
    if (await button('Complete Visit').isVisible())
      errors.push('Priority exposes generic Complete Visit before declarations are resolved')
    await click('Accept')
    const serving = await state('tickets', 'SERVING')
    const visitDb = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), REAL_DB_KEY)
    await upload()
    await click('Accept & Generate Tag')
    const item = await state('items', 'RECEIVED')
    await click('Close tag preview')
    await click('Reject')
    await page.getByLabel(/Rejection Reason/).selectOption('Cardboard / paper box')
    await page.getByLabel(/Notes/).fill('QA empty box')
    await upload()
    await click('Log Rejection')
    await state('rejections')
    await button('Print Tag').first().waitFor()
    if (await button('Complete Visit').isVisible())
      errors.push('Priority exposes generic Complete Visit alongside atomic completion')
    await click('Complete Visit & Call Next')
    await state('tickets', 'COMPLETED')
    console.log('Intake', item.id)
    await page.clock.setFixedTime(new Date(start + 2 * 3600000))
    await page.reload()
    await nav('Collected Items')
    await click(/^Submit Handover/)
    await modal.getByRole('checkbox').check()
    await confirm(/^Submit Handover/)
    const h = await state('handovers', 'AWAITING')
    console.log('Handover', h.id)
    await login('Technician')
    await nav('Receive Handover')
    await page
      .getByRole('row')
      .filter({ hasText: h.id })
      .getByRole('button', { name: 'Review' })
      .click()
    await page.getByRole('checkbox', { name: new RegExp('^Verify ' + item.id) }).check()
    await click(/^Confirm Receipt/)
    await state('handovers', 'CONFIRMED')
    await nav('Unified Workbench')
    await page
      .getByRole('row')
      .filter({ hasText: item.id })
      .getByText(item.id, { exact: true })
      .click()
    const weight = page.getByPlaceholder('Pending weighing')
    await weight.fill('1.00')
    const admin = await context.newPage()
    admin.setDefaultTimeout(6000)
    await admin.clock.setFixedTime(new Date(start + 2 * 3600000))
    await admin.goto(server.resolvedUrls.local[0], { timeout: 30000 })
    const adminClick = (name) => admin.getByRole('button', { name, exact: true }).first().click()
    await adminClick(/^Sign in$/i)
    await adminClick('Admin')
    await admin
      .locator('aside nav')
      .getByRole('button', { name: /Operations & Audits/ })
      .click()
    const transfer = async (target) => {
      await adminClick('Select ' + item.id)
      await adminClick(/^Reassign Selected/)
      const drawer = admin.getByRole('dialog')
      await drawer.getByRole('combobox').selectOption(target)
      await drawer.getByPlaceholder(/Explain why/).fill('QA custody transfer')
      await adminClick('Confirm Reassignment')
      await drawer.waitFor({ state: 'hidden' })
      await admin.waitForFunction(
        ({ key, target }) => JSON.parse(localStorage.getItem(key)).items[0].ownerTechId === target,
        { key: REAL_DB_KEY, target },
      )
    }
    await transfer('T02')
    await weight.waitFor({ state: 'hidden' })
    assert.ok(!(await page.locator('main').innerText()).includes(item.id))
    await nav('Receive Handover')
    await click(/^Confirmed/)
    await page.getByRole('row').filter({ hasText: h.id }).click()
    await page.getByText(/later reassigned/).waitFor()
    assert.ok(!(await page.getByRole('dialog').innerText()).includes(item.model))
    await page.keyboard.press('Escape')
    await transfer('T01')
    await admin.close()
    console.log('P0 verified live detail withdrawal and safe historical receipt')
    await nav('Unified Workbench')
    await page
      .getByRole('row')
      .filter({ hasText: item.id })
      .getByText(item.id, { exact: true })
      .click()
    await weight.fill('1.00')
    await page.getByRole('radio', { name: /Direct Recycle/ }).click()
    await click(/^Next/)
    await page.getByRole('radio', { name: /No Storage/i }).click()
    const materials = page.getByPlaceholder('0.00', { exact: true })
    for (let i = 0; i < 5; i++) await materials.nth(i).fill('0.20')
    await page.getByPlaceholder(/Describe 'Other'/).fill('Glass')
    await click('Confirm & Move to Batch')
    await state('items', 'AWAITING_BATCH')
    await nav('Recycling Batches')
    await page.getByRole('checkbox', { name: 'Select ' + item.id, exact: true }).check()
    await page.getByLabel(/Authorized 3rd Party Recycler/).selectOption({ index: 0 })
    await upload()
    await click(/^Review Batch/)
    const lock = modal.getByRole('button', { name: 'Lock Batch & Generate Receipt' })
    await lock.waitFor()
    assert.ok(await lock.isDisabled())
    await modal.getByRole('checkbox').check()
    // Withdraw the selected recycler between review and commit in the isolated mock database.
    const setRecycler = (active) =>
      page.evaluate(
        ({ key, active }) => {
          const data = JSON.parse(localStorage.getItem(key))
          data.settings.recyclers[0].isActive = active
          localStorage.setItem(key, JSON.stringify(data))
        },
        { key: REAL_DB_KEY, active },
      )
    await setRecycler(false)
    await lock.click()
    await page
      .getByText('Select items, recycler and handover photo.', { exact: true })
      .first()
      .waitFor({ state: 'attached' })
    if ((await modal.isVisible()) && (await modal.getByRole('checkbox').isChecked()))
      errors.push('Irreversible batch checkbox remains checked after failed submission')
    await setRecycler(true)
    if (await modal.isVisible()) await confirm('Keep reviewing')
    await click(/^Review Batch/)
    await lock.waitFor()
    assert.ok(await lock.isDisabled())
    await modal.getByRole('checkbox').check()
    await lock.click()
    const batch = await state('batches', 'PENDING_ADMIN')
    assert.equal(batch.itemSnapshots[0].materials.otherNote, 'Glass')
    console.log('Batch', batch.id, batch.receipt.id)
    const pendingDb = await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key)),
      REAL_DB_KEY,
    )
    await login('Admin')
    await nav('Operations & Audits')
    await page.getByRole('tab', { name: /Recycling Batches/ }).click()
    await page.getByText(batch.id, { exact: true }).first().waitFor()
    await click('Review Batch')
    await page.getByRole('checkbox').last().check()
    await click('Confirm Recycle')
    await state('batches', 'CONFIRMED')
    const finalDb = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), REAL_DB_KEY)
    await login('Campus User')
    await nav('My Items')
    const row = page.getByRole('row').filter({ hasText: item.id })
    await row.getByText('Confirmed recycled', { exact: true }).waitFor()
    await row.getByText(item.model).click()
    await page
      .getByRole('dialog')
      .getByText(/Confirmed recycled/)
      .first()
      .waitFor()
    const campus = await page.locator('body').innerText()
    await page.keyboard.press('Escape')
    for (const privateField of [batch.id, batch.receipt.id, batch.recyclerSnapshot.name])
      assert.ok(!campus.includes(privateField))
    console.log('Main workflow reached confirmed recycling and passed campus privacy checks')
    for (const role of ['Campus User', 'Collector', 'Technician', 'Admin']) {
      if (role !== 'Campus User') await login(role)
      const buttons = page.locator('aside button[title]')
      const names = await buttons.evaluateAll((els) => els.map((e) => e.getAttribute('title')))
      assert.ok(names.length > 1)
      for (const name of names) {
        await page.locator('aside').getByTitle(name, { exact: true }).click()
        await page.locator('main').waitFor()
        await page.setViewportSize({ width: 375, height: 812 })
        const overflow = await page.locator('main').evaluate(async (el) => {
          await new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
          )
          return el.scrollWidth - el.clientWidth
        })
        if (overflow > 1) errors.push('Overflow ' + role + ' ' + name + ' ' + overflow)
        await page.setViewportSize(desktop)
      }
      console.log(role, names.length, 'pages')
    }
    await nav('Schedule Oversight')
    await click('Previous week')
    await click('Manage')
    const candidates = page.getByRole('dialog').getByRole('combobox')
    await page.getByRole('dialog').waitFor()
    const options = await candidates
      .locator('option:enabled')
      .evaluateAll((nodes) =>
        nodes.filter((n) => n.getAttribute('value')).map((n) => n.textContent),
      )
    if (options.length) errors.push('Ineligible emergency backups: ' + options.join(', '))
    await page.keyboard.press('Escape')
    await page.locator('aside').getByTitle('System Settings & Rates').click()
    const directRate = page.getByRole('spinbutton').first()
    await directRate.waitFor()
    assert.equal(await directRate.inputValue(), '30')
    // Simulate a second authorized admin publishing a rate while this page has no edits.
    const publisher = await context.newPage()
    await publisher.clock.setFixedTime(new Date(start + 2 * 3600000))
    await publisher.goto(server.resolvedUrls.local[0], { timeout: 30000 })
    await publisher.evaluate((key) => {
      const remote = JSON.parse(localStorage.getItem(key))
      remote.settings.version++
      remote.settings.eco.directReuse = 31
      localStorage.setItem(key, JSON.stringify(remote))
    }, REAL_DB_KEY)
    await page.waitForFunction(
      () =>
        document.querySelector('main input[type=number]')?.getAttribute('value') === '31' ||
        document.body.innerText.includes('Remote settings changed'),
      null,
      { timeout: 6500 },
    )
    if ((await directRate.inputValue()) !== '31')
      errors.push('Clean System Settings draft rejects remote Direct Reuse update 30 -> 31')
    await directRate.fill('32')
    await publisher.evaluate((key) => {
      const remote = JSON.parse(localStorage.getItem(key))
      remote.settings.version++
      remote.settings.eco.directReuse = 33
      localStorage.setItem(key, JSON.stringify(remote))
    }, REAL_DB_KEY)
    await page.getByText('Remote settings changed', { exact: true }).waitFor()
    assert.equal(await directRate.inputValue(), '32')
    await click('Load Latest Remote')
    assert.equal(await directRate.inputValue(), '33')
    await directRate.fill('')
    assert.ok(await button('Publish Rates').isDisabled())
    await publisher.evaluate((key) => {
      const remote = JSON.parse(localStorage.getItem(key))
      remote.settings.version++
      remote.settings.eco.directReuse = 34
      localStorage.setItem(key, JSON.stringify(remote))
    }, REAL_DB_KEY)
    await page.waitForFunction(
      () =>
        document.querySelector('main input[type=number]')?.getAttribute('value') === '34' ||
        document.body.innerText.includes('Remote settings changed'),
    )
    if ((await directRate.inputValue()) !== '')
      errors.push(
        'B04 remote refresh overwrote unfinished empty Eco input with ' +
          (await directRate.inputValue()),
      )
    await click('Load Latest Remote')
    await directRate.fill('35')
    await publisher.evaluate(key => {
      const remote = JSON.parse(localStorage.getItem(key))
      remote.settings.version++
      remote.settings.tech[0] = 19
      localStorage.setItem(key, JSON.stringify(remote))
    }, REAL_DB_KEY)
    await button('Review merged changes').waitFor()
    assert.ok(await button('Publish Rates').isDisabled())
    await click('Review merged changes')
    assert.equal(await directRate.inputValue(),'35')
    assert.ok((await page.getByRole('spinbutton').evaluateAll(nodes => nodes.map(n => n.value))).includes('19'))
    await publisher.close()
    const fixtures = { visitDb, pendingDb, finalDb, serving, booking, slot, batch, start, item }
    // Keep independent scenarios running when another assertion fails.
    const checks = [terminalPopups, photoSync, deepLinks, reportExport, historicalReceipt]
    await context.close()
    for (const check of checks) {
      const isolated = await browser.newContext({
        viewport: desktop,
        timezoneId: 'Asia/Kuala_Lumpur',
      })
      monitor(isolated)
      try {
        await check(isolated, structuredClone(fixtures), {
          url: server.resolvedUrls.local[0],
          key: REAL_DB_KEY,
          dbKey,
        })
        console.log('PASS', check.name)
      } catch (e) {
        errors.push(check.name + ': ' + String(e.stack ?? e).slice(0, 850))
        for (const tab of isolated.pages())
          console.error(
            check.name,
            (
              await tab
                .locator('body')
                .ariaSnapshot({ timeout: 1500 })
                .catch(() => '')
            )
              .split('\n')
              .filter((x) => /heading|button|dialog|alert/.test(x))
              .slice(-16)
              .join('\n'),
          )
      } finally {
        await isolated.close()
      }
    }
    console.log('Browser console/page errors:', consoleErrors.length)
    errors.push(...consoleErrors)
    console.log('Browser failures:', errors.length)
    assert.deepEqual(errors, [])
  } catch (error) {
    if (!(error instanceof assert.AssertionError))
      console.error(
        errors,
        (
          await page
            .locator('body')
            .ariaSnapshot({ timeout: 1500 })
            .catch(() => 'Page unavailable')
        )
          .split('\n')
          .filter((x) => /button|heading|checkbox|radio|alert|textbox|spinbutton|dialog/.test(x))
          .slice(-30)
          .join('\n'),
      )
    throw error
  }
} finally {
  await browser?.close()
  await server.close()
}

// Each isolated context starts from a real visit captured above. Session storage
// is tab-local, while the mock database is shared by tabs of the same origin.
async function openTab(ctx, config, seed, user, time) {
  const tab = await ctx.newPage()
  await tab.clock.setFixedTime(new Date(time))
  await tab.addInitScript(
    ({ key, dbKey, seed, user }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(seed))
      if (user) sessionStorage.setItem(dbKey, user)
      else if (!localStorage.getItem(dbKey + '.guest'))
        localStorage.setItem(dbKey + '.guest', seed.tickets[0].visitor)
    },
    { ...config, seed, user },
  )
  await tab.goto(config.url)
  if (user) await tab.locator('aside nav').waitFor()
  return tab
}

async function photoSync(ctx, { visitDb, start, booking }, config) {
  const desktop = await openTab(ctx, config, visitDb, 'C01', start)
  const phone = await openTab(ctx, config, visitDb, 'C01', start)
  const formId = booking.items[0].id
  for (const tab of [desktop, phone]) {
    await menu(tab, 'Live Booth & Queue')
    await action(tab, 'Continue Collection')
    await action(tab, 'Accept')
    await tab.getByText('Phone Sync Ready (Same Account)').waitFor()
  }
  await phone.setViewportSize({ width: 390, height: 844 })
  const preview = (tab) => tab.getByRole('img', { name: 'Intake Evidence Photo' })
  const model = (tab) => tab.getByRole('textbox', { name: /Brand \/ Model/ })
  await model(desktop).fill('desktop-only draft')
  assert.equal(await model(phone).inputValue(), booking.items[0].model)
  const send = (label) => uploadCapture(phone, label)
  // Delay acknowledgement only. Both devices still see the committed photo on their next poll.
  await phone.evaluate(async (path) => {
    const { api } = await import(path)
    const upload = api.collector.uploadPendingPhoto
    api.collector.uploadPendingPhoto = async (request) => {
      api.collector.uploadPendingPhoto = upload
      const result = await upload(request)
      document.documentElement.dataset.uploadVersion = String(result.version)
      await new Promise((resolve) =>
        window.addEventListener('qa-release-upload', () => resolve(true), { once: true }),
      )
      return result
    }
  }, serviceModule)
  await send('original')
  await phone.waitForFunction(() => !!document.documentElement.dataset.uploadVersion)
  await preview(phone).waitFor()
  await preview(desktop).waitFor()
  const original = await preview(desktop).getAttribute('src')
  assert.equal(original, await preview(phone).getAttribute('src'))
  // Hold one real poll result, let the newer photo render, then deliver the older result.
  await desktop.evaluate(
    async ({ path, formId }) => {
      const { api } = await import(path)
      const get = api.collector.getPendingPhoto
      let held = false
      api.collector.getPendingPhoto = async (request) => {
        const result = await get(request)
        if (!held && request.formId === formId && result.url) {
          held = true
          document.documentElement.dataset.held = String(result.version)
          await new Promise((resolve) =>
            window.addEventListener('qa-release', () => resolve(true), { once: true }),
          )
          api.collector.getPendingPhoto = get
          document.documentElement.dataset.released = 'yes'
        }
        return result
      }
    },
    { path: serviceModule, formId },
  )
  await desktop.waitForFunction(() => !!document.documentElement.dataset.held)
  await send('replacement')
  await desktop.waitForFunction((old) => {
    const img = document.querySelector('img[alt="Intake Evidence Photo"]')
    return img && img.getAttribute('src') !== old
  }, original)
  const replacement = await preview(phone).getAttribute('src')
  assert.notEqual(replacement, original)
  await desktop.evaluate(() => {
    window.dispatchEvent(new Event('qa-release'))
  })
  await desktop.waitForFunction(() => document.documentElement.dataset.released === 'yes')
  await painted(desktop)
  assert.equal(
    (await preview(desktop).getAttribute('src')) === replacement,
    true,
    'Late GET restored the old photo',
  )
  assert.equal(await model(desktop).inputValue(), 'desktop-only draft')
  const conflict = await desktop.evaluate(
    async ({ path, formId, original }) => {
      const { api } = await import(path)
      try {
        await api.collector.uploadPendingPhoto({
          formId,
          photo: original,
          expectedVersion: Number(document.documentElement.dataset.held),
        })
      } catch (e) {
        return e.code
      }
    },
    { path: serviceModule, formId, original },
  )
  assert.equal(conflict, 'PHOTO_VERSION_CONFLICT')
  // A successful v1 upload response can also arrive after v2 has rendered.
  await phone.evaluate(() => {
    window.dispatchEvent(new Event('qa-release-upload'))
  })
  await painted(phone)
  const staleAck = (await preview(phone).getAttribute('src')) === original
  console.log('NEW-07 delayed upload v1 after v2, phone reverted:', staleAck)
  await action(desktop, 'Accept & Generate Tag')
  await desktop.getByRole('button', { name: 'Close tag preview' }).waitFor()
  const consumed = await desktop.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)),
    config.key,
  )
  assert.ok(consumed.items[0].photo === replacement)
  const pending = consumed.pendingPhotos['C01:' + formId]
  assert.equal(pending.url, null)
  assert.ok(pending.version >= 3)
  await phone.getByText(/Declared 1 \/ 2 resolved/).waitFor()
  await action(phone, 'Reject')
  assert.equal(await phone.getByRole('img', { name: 'Rejection Evidence Photo' }).count(), 0)
  console.log('NEW-07 synchronized two photos, rejected stale GET/write, verified consumption')
  assert.ok(!staleAck, 'NEW-07 delayed successful upload v1 replaced newer v2 preview on phone')
}

async function terminalPopups(ctx, { visitDb, booking, serving, start }, config) {
  for (const guest of [false, true]) {
    const seed = structuredClone(visitDb)
    const t = seed.tickets[0]
    if (guest) {
      seed.bookings = []
      Object.assign(t, {
        visitor: 'G-' + randomUUID(),
        visitorType: 'GUEST',
        bookingId: undefined,
        donorUserId: null,
        entrySource: 'QR_WALK_IN',
        status: 'CALLED',
        skips: 0,
        deadline: start + 60000,
        remaining: 60000,
        ticketCode: 'Q001',
        number: 'Q001',
      })
    } else {
      seed.bookings[0].status = 'NO_SHOW'
      Object.assign(t, { status: 'NO_SHOW', skips: 3 })
    }
    // Reuse the display number; a new visit still deserves a fresh prompt.
    const tab = await openTab(ctx, config, seed, guest ? null : booking.visitor, start)
    const enter = () => (guest ? action(tab, /Join as a Guest/i) : menu(tab, 'Live Queue'))
    const dismiss = guest ? 'Dismiss' : 'Not Now'
    const popup = tab.getByRole('button', { name: dismiss, exact: true })
    const evicted = tab.getByRole('alert').filter({ hasText: 'Ticket Q001 was evicted' })
    const assertGuestTicket = async () => {
      assert.equal(new URL(tab.url()).searchParams.get('view'), 'ticket')
      await evicted.waitFor()
      await tab.getByText('Guest ticket skipped (1/1)', { exact: true }).waitFor()
      assert.equal(
        await tab.evaluate(async (path) => {
          const { api } = await import(path)
          return (await api.guest.ticket())?.id
        }, serviceModule),
        t.id,
      )
    }
    if (guest) {
      await tab.getByRole('alert').filter({ hasText: 'Q001 is NOW CALLED' }).waitFor()
      await enter()
      await tab.locator('main').getByText('Q001', { exact: true }).first().waitFor()
      // Evict while the document is away so the first prompt belongs to the restored visit.
      await tab.evaluate(
        ({ key, until }) => {
          window.addEventListener(
            'pagehide',
            () => {
              const db = JSON.parse(localStorage.getItem(key))
              Object.assign(db.tickets[0], {
                status: 'EVICTED',
                skips: 1,
                deadline: null,
                remaining: 0,
                cooldownUntil: until,
              })
              localStorage.setItem(key, JSON.stringify(db))
            },
            { once: true },
          )
        },
        { key: config.key, until: new Date(start + 300000).toISOString() },
      )
      await tab.reload()
      await assertGuestTicket()
      await tab.getByRole('dialog', { name: /Guest Ticket Removed/ }).waitFor()
    } else await enter()
    await popup.click()
    await popup.waitFor({ state: 'hidden' })
    await tab.reload()
    if (guest) {
      await assertGuestTicket()
      await painted(tab)
      assert.equal(await popup.count(), 0, 'Reload repeated the guest prompt')
      await action(tab, 'Home')
      await evicted.waitFor()
      assert.notEqual(new URL(tab.url()).searchParams.get('view'), 'ticket')
      await enter()
      await assertGuestTicket()
    } else {
      await enter()
      await tab
        .getByText(/marked NO_SHOW/)
        .first()
        .waitFor()
    }
    await painted(tab)
    assert.equal(await popup.count(), 0, 'Remount repeated the terminal prompt')
    const next = randomUUID()
    assert.notEqual(next, serving.id)
    await tab.evaluate(
      ({ key, next, guest }) => {
        const db = JSON.parse(localStorage.getItem(key))
        db.tickets[0].id = next
        if (!guest) db.bookings[0].id = db.tickets[0].bookingId = crypto.randomUUID()
        localStorage.setItem(key, JSON.stringify(db))
        window.dispatchEvent(new StorageEvent('storage', { key }))
      },
      { key: config.key, next, guest },
    )
    await popup.click()
    await popup.waitFor({ state: 'hidden' })
    console.log('NEW-08', guest ? 'guest' : 'priority', 'remount suppressed, new visit prompted')
    await tab.evaluate((key) => localStorage.removeItem(key), config.key)
    await tab.close()
  }
}

async function deepLinks(ctx, { pendingDb, batch, start }, config) {
  const drop = pendingDb.slots.find((s) => Date.parse(s.start) > start + 7 * 86400000 - 1)
  Object.assign(drop, { status: 'PENDING_DROP', collectorId: 'C01', dropReason: 'QA schedule' })
  const tab = await openTab(ctx, config, pendingDb, 'A01', start + 7200000)
  await tab.evaluate(async (path) => {
    const { api } = await import(path)
    const dashboard = api.shared.dashboard
    let n = 0
    api.shared.dashboard = async () => {
      const data = await dashboard()
      document.documentElement.dataset.refresh = String(++n)
      return data
    }
  }, serviceModule)
  for (const [name, id] of [
    [/^Review Batch/, batch.id],
    [/^Assign →/, drop.id],
  ]) {
    const row = tab.getByRole('row').filter({ hasText: id })
    await row.getByRole('button', { name }).click()
    const drawer = tab.getByRole('dialog')
    await drawer.waitFor()
    assert.ok((await drawer.innerText()).includes(id))
    if (id === drop.id) {
      const choices = await drawer
        .locator('option:enabled')
        .evaluateAll((nodes) =>
          nodes.filter((n) => n.getAttribute('value')).map((n) => n.textContent),
        )
      console.log('B03 drop review candidate options:', choices)
    }
    await tab.keyboard.press('Escape')
    await drawer.waitFor({ state: 'hidden' })
    const prior = await tab.evaluate(() => Number(document.documentElement.dataset.refresh || 0))
    await tab.waitForFunction(
      (n) => Number(document.documentElement.dataset.refresh) >= n + 2,
      prior,
      { timeout: 8500 },
    )
    await painted(tab)
    assert.equal(await drawer.count(), 0, 'Deep link reopened after polling: ' + id)
    console.log('NEW-04', id, 'remained closed through two refreshes')
    await menu(tab, 'Executive Dashboard')
  }
}
async function reportExport(ctx, { finalDb, start }, config) {
  const tab = await openTab(ctx, config, finalDb, 'A01', start + 7200000)
  const failures = []
  const check = (ok, message) => {
    if (!ok) failures.push(message)
  }
  await menu(tab, 'Operations & Audits')
  await tab.getByRole('tab', { name: /Audit Logs/ }).click()
  const [audit] = await Promise.all([tab.waitForEvent('download'), action(tab, 'Export CSV')])
  assert.equal(audit.suggestedFilename(), 'apcycle-audit-logs.csv')
  const auditCsv = await readFile(await audit.path(), 'utf8')
  const [header, ...entries] = auditCsv.trimEnd().split(/\r?\n/)
  assert.equal(header, 'Time (MYT),Actor,Action,Ref,Detail')
  assert.ok(entries.length > 0)
  assert.equal(entries.length, finalDb.auditLogs.length)
  for (const [i, log] of finalDb.auditLogs.entries()) {
    const suffix = [log.action, log.ref, log.detail]
      .map((v) => '"' + String(v ?? '').replace(/"/g, '""') + '"')
      .join(',')
    assert.ok(entries[i].endsWith(',' + suffix), 'Audit CSV mismatch at row ' + (i + 2))
  }
  console.log('Audit Logs CSV verified:', entries.length, 'rows')

  await menu(tab, 'Environmental Impact')
  await tab.getByText('Yearly (2026) · Live Totals').waitFor()
  const screen = await tab.locator('main').innerText()
  const download = tab.waitForEvent('download')
  await action(tab, 'Export CSV')
  const csv = await readFile(await (await download).path(), 'utf8')
  const rows = csv
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => line.slice(1, -1).split('","'))
  const values = Object.fromEntries(rows.map(([label, ...v]) => [label.trim(), v]))
  const range = values['Range (MYT)'][0]
  assert.equal(range, '01 Jan – 31 Dec 2026 (MYT)')
  assert.ok(screen.includes(range))
  assert.deepEqual(values['TOTAL FINALIZED'], ['1', '1.00'])
  assert.deepEqual(values['RECYCLED (Confirmed)'], ['1', '1.00'])
  assert.deepEqual(values['REUSED (Total)'], ['0', '0.00'])
  assert.equal(values['Estimated CO2 Saved (kg)'][1], '1.39')
  const compact = screen.replace(/\s+/g, ' ')
  assert.match(compact, /Total Diverted Mass 1\.00 kg/)
  assert.match(compact, /Estimated CO₂ Saved 1\.39 kg/)
  assert.match(compact, /Finalized \/ Hazardous 1 0 hazardous/)
  const materials = ['Metals', 'PCB', 'Plastics', 'Batteries', 'Other']
  for (const label of materials) {
    assert.equal(values[label][0], '0.20')
    assert.match(compact, new RegExp(label + '\\s+0[.]20 kg'))
  }
  console.log(
    'NEW-05 screen and CSV:',
    range,
    '1 item, 1.00 kg, 1.39 kg CO2, five materials 0.20 kg each',
  )
  // Compute expectations independently of the UI and report aggregators.
  const finalized = finalDb.items.filter((item) => {
    const ms = Date.parse(item.disposedAt)
    return ['REUSED', 'RECYCLED'].includes(item.status) &&
      ms >= Date.parse('2026-01-01T00:00:00+08:00') && ms < Date.parse('2027-01-01T00:00:00+08:00')
  })
  const kg = finalized.reduce((sum, item) => sum + item.actualWeightKg, 0)
  const co2 = kg * 1.39
  assert.deepEqual([finalized.length, finalized[0]?.status, kg, co2], [1, 'RECYCLED', 1, 1.39])
  const keys = ['metalsKg', 'pcbKg', 'plasticsKg', 'batteriesKg', 'otherKg']
  const weights = keys.map((key) => finalized.reduce((sum, item) => sum + item.materials[key], 0))
  assert.deepEqual(weights, materials.map(() => 0.2))
  console.log('NEW-05 disposedAt:', finalized[0].disposedAt, kg, co2, weights)

  const formats = new Set()
  async function inspectExports() {
    const controls = await tab.locator('button,a,[role=button],[role=menuitem],option,[download]')
      .evaluateAll((nodes) => nodes.map((el) => [
        el.textContent, ...['title', 'aria-label', 'download', 'href'].map((k) => el.getAttribute(k)),
      ].join(' ').trim()))
    for (const control of controls) {
      if (/\b(csv|html?|png|xlsx?)\b/i.test(control)) formats.add(control)
    }
  }
  await menu(tab, 'Reports & Export')
  await inspectExports()
  await action(tab, 'Monthly')
  await action(tab, 'Yearly')
  await inspectExports()
  const period = await tab.getByText('Date Range (MYT)', { exact: true })
    .locator('../..').innerText()
  check(/2026-01-01\s*→\s*2026-12-31/.test(period) && !/18 Dec|2026-12-18/.test(period),
    'Yearly selector: ' + period)
  await action(tab, 'Generate PDF Export')
  const row = tab.getByRole('row').filter({ hasText: 'Yearly (2026)' })
  await row.getByRole('button', { name: 'View Charts' }).click()
  const drawer = tab.getByRole('dialog')
  await drawer.getByText('Metals', { exact: true }).waitFor()
  const charts = await drawer.innerText()
  await inspectExports()
  await action(tab, 'Preview A4')
  await tab.getByRole('heading', { name: 'Sustainability Export' }).waitFor()
  await inspectExports()
  console.log('NEW-05 non-PDF controls:', [...formats])
  check(![...formats].some((s) => /\bcsv\b/i.test(s)), 'ReportsPage exposes CSV')
  check(!formats.size, 'PDF-only violation: ' + [...formats].join(', '))
  // The print stylesheet hides the toolbar. Click on screen, then capture the sheet
  // under print media only if the button actually invoked window.print().
  await tab.evaluate(() => {
    window.print = () => {
      window.matchMedia('print').addEventListener('change', () => {
        const title = [...document.querySelectorAll('h2')].find(
          (el) => el.textContent === 'Sustainability Export',
        )
        document.documentElement.dataset.printed = title.parentElement.parentElement.innerText
      }, { once: true })
    }
  })
  await action(tab, 'Print PDF')
  await tab.emulateMedia({ media: 'print' })
  await tab.waitForFunction(() => document.documentElement.dataset.printed !== undefined)
  const printed = await tab.evaluate(() => document.documentElement.dataset.printed)
  assert.ok(printed, 'Print control did not invoke window.print')
  const text = printed.replace(/\s+/g, ' ')
  const pdf = await tab.pdf({ format: 'A4', printBackground: true })
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-')
  console.log('NEW-05 print:', text.slice(0, 550))
  // Preserve the original one-decimal check alongside the exact raw KPI checks below.
  const oneDecimal = text.replace(/CO₂e saved (\d+\.\d+) kg/g,
    (_, value) => 'CO₂e saved ' + Number(value).toFixed(1) + ' kg')
  const missing = [
    '01 Jan 2026 – 31 Dec 2026',
    'Total diverted 1.0 kg',
    'CO₂e saved 1.4 kg',
    'Total items 1',
    'Recycled 1 items',
    ...materials.map((label) => label + ' 0.2 kg'),
  ].filter((v) => !oneDecimal.includes(v))
  // Chromium paints each row in order. Keep that order instead of grouping table columns.
  const { execFileSync } = await import('node:child_process')
  const extracted = execFileSync(process.env.PYTHON || 'python', ['-c', [
    'import sys, io, pdfplumber',
    'with pdfplumber.open(io.BytesIO(sys.stdin.buffer.read())) as pdf:',
    '    for page in pdf.pages:',
    '        sys.stdout.buffer.write("".join(c["text"] for c in page.chars).encode("utf-8"))',
  ].join('\n')], { input: pdf, encoding: 'utf8' })
  console.log('NEW-05 PDF:', extracted.replace(/\s+/g, ' ').slice(0, 1300))
  console.log('NEW-05 charts:', charts.replace(/\s+/g, ' ').slice(0, 700))
  const sheet = extracted.split(/Sustainability\s*Export/i)
  const pdfText = extracted.normalize('NFKC').replace(/\s+/g, '')
  check(!/Reports&Export|StateCatalog|GenerateNewExport|ExportHistory|ViewCharts|PrintableReport|PrintPDF|HTML|PNG|CSV/i.test(pdfText),
    'PDF contains background page or toolbar text')
  check(sheet.length === 2, 'PDF must contain exactly one Sustainability Export')
  check(!/18\s*Dec|2026-12-18/i.test(extracted), 'PDF contains stale December cutoff')
  for (const [source, content] of [['charts', charts], ['print', text], ['PDF', sheet[1] ?? '']]) {
    const s = content.normalize('NFKC').replace(/\s+/g, '')
    const expect = (condition, label) => check(condition, source + ': ' + label)
    expect(s.includes('01Jan2026–31Dec2026') && !s.includes('18Dec'), 'MYT range')
    if (source !== 'charts') expect(s.includes('(MYT)'), 'MYT label')
    const metric = (pattern, expected, label) => {
      const match = s.match(pattern)
      expect(match && Number(match[1]) === expected,
        label + ' expected ' + expected + ', got ' + (match?.[1] ?? 'missing'))
    }
    metric(/Recycled(\d+)items/, finalized.length, 'recycled count')
    metric(/Reused(\d+)items/, 0, 'reused count')
    metric(source === 'charts' ? /Distribution(\d+)Items/ : /Totalitems(\d+)/,
      finalized.length, 'total count')
    metric(/([\d.]+)kgdiverted/, kg, 'weight')
    metric(/kgdiverted·([\d.]+)kgCO2esaved/, co2, 'CO2 trend')
    if (source !== 'charts') {
      metric(/Totaldiverted([\d.]+)kg/, kg, 'total weight')
      metric(/CO2esaved([\d.]+)kg/, co2, 'CO2 KPI')
    }
    materials.forEach((name, i) => metric(new RegExp(name + '([0-9.]+)kg'), weights[i], name))
  }
  console.log('NEW-05 discrepancies:', failures)
  assert.deepEqual(missing, [], 'Print disagrees with yearly screen/CSV (print uses one decimal)')
  assert.deepEqual(failures, [], 'ReportsPage PDF-only parity')
}

async function historicalReceipt(ctx, { finalDb, batch, start }, config) {
  const marker = 'QA-LIVE-RECYCLER'
  finalDb.settings.recyclers.find((r) => r.id === batch.recyclerId).name = marker
  finalDb.items[0].model = 'QA-LIVE-ITEM'
  // A historical record with missing fields must never borrow current data.
  delete finalDb.batches[0].recyclerSnapshot
  delete finalDb.batches[0].itemSnapshots
  const tab = await openTab(ctx, config, finalDb, 'T01', start + 7200000)
  await menu(tab, 'Recycling Batches')
  await tab.getByRole('tab', { name: /Confirmed/ }).click()
  const row = tab.getByRole('row').filter({ hasText: batch.id })
  const list = await row.innerText()
  await row.getByText(batch.receipt.id, { exact: true }).click()
  const drawer = tab.getByRole('dialog')
  await drawer.getByText(/Historical snapshot unavailable\. Live item/).waitFor()
  assert.doesNotMatch(await drawer.innerText(), /QA-LIVE-/)
  console.log('B06 missing snapshot drawer protected. History row:', list)
  assert.ok(
    !list.includes(marker),
    'B06 history list displays current recycler when snapshot missing',
  )
}
