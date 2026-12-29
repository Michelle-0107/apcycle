import { createServer } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { checkSeedChronology } from './seed-checks.mjs'

assert.notEqual(process.env.VITE_DATA_MODE, 'api', 'Browser fixtures require mock mode')
const server = await createServer({
  // The SSR-only smoke runner disables dependency discovery. Keep its optimizer cache separate.
  cacheDir: 'node_modules/.vite-browser',
  optimizeDeps: {
    include: ['react', 'react-dom/client', 'lucide-react', 'jsqr', 'qrcode.react', 'recharts'],
  },
  server: {
    host: '127.0.0.1', port: 5189, hmr: false,
    // Compile the lazy Admin entry before the first cross-role navigation.
    warmup: { clientFiles: ['./src/roles/admin/AdminApp.tsx'] },
  },
})
const privateIdentity = /\b(?:[ACT]0\d|(?:TP|SF)\d{6})\b|APU (?:Student \/ Staff )?ID/i
const action = (tab, name) => tab.getByRole('button', { name, exact: true }).first().click()
const menu = (tab, name) => tab.locator('aside').getByTitle(name, { exact: true }).click()
async function openOptions(trigger) {
  await trigger.click()
  const list = trigger.page().getByRole('listbox')
  await list.waitFor()
  return list.getByRole('option')
}
async function chooseOption(trigger, value) {
  const options = await openOptions(trigger)
  const choice = value === undefined ? options.first() : options.and(trigger.page().locator(`[value="${value}"]`))
  await choice.click()
}
async function candidateLabels(trigger) {
  if (await trigger.isDisabled()) {
    assert.equal(await trigger.getAttribute('value'), '')
    return []
  }
  const options = await openOptions(trigger)
  const labels = await options.evaluateAll(nodes => nodes.filter(n => n.value).map(n => n.textContent))
  await trigger.press('Escape')
  return labels
}
async function selectAdminWeek(tab, label) {
  const selector = tab.getByRole('combobox', { name: 'Select week' })
  const option = (await openOptions(selector)).filter({ hasText: label + ' ·' })
  const value = await option.getAttribute('value')
  await option.click()
  assert.equal(await selector.getAttribute('value'), value)
}
const painted = (tab) =>
  tab.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))),
      ),
  )
const serviceModule = '/src/services/index.ts'
const forwardHint = 'Virtual Clock advances time forward only. Saved database records are preserved.'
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
  const { seed, emptySeed, REAL_DB_KEY, dbKey } = await server.ssrLoadModule('/src/data/mockDb.ts')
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
    await page.getByRole('combobox', { name: /Category/ }).first().click(); await page.getByRole('option', { name: 'Laptop', exact: true }).click()
    await page.getByRole('combobox', { name: /Size Tier/ }).first().click(); await page.getByRole('option', { name: /^Medium/ }).click()
    await click(/^Add Item/)
    await models.nth(1).fill('QA box')
    await page.getByRole('combobox', { name: /Category/ }).nth(1).click(); await page.getByRole('option', { name: 'Phone / Tablet', exact: true }).click()
    await page.getByRole('combobox', { name: /Size Tier/ }).nth(1).click(); await page.getByRole('option', { name: /^Small/ }).click()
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
    await chooseOption(page.getByLabel(/Rejection Reason/), 'CARDBOARD_PAPER_BOX')
    assert.match(await page.getByLabel(/Rejection Reason/).innerText(), /Cardboard \/ paper box/)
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
      if (target === 'T02') {
        await adminClick('Select ' + item.id)
        await adminClick(/^Reassign Selected/)
      } else {
        await adminClick('Awaiting Handover')
        await adminClick('Reassign Handover')
      }
      const drawer = admin.getByRole('dialog')
      await chooseOption(drawer.getByRole('combobox'), target)
      await drawer.getByPlaceholder(/Explain why/).fill('QA custody transfer')
      await adminClick('Confirm Reassignment')
      await drawer.waitFor({ state: 'hidden' })
      await admin.waitForFunction(
        ({ key, target }) => {
          const db = JSON.parse(localStorage.getItem(key))
          return db.items[0].ownerTechId === null && db.items[0].slaDueAt === null &&
            db.handovers.some(h => h.status === 'AWAITING' && h.origin === 'ADMIN_REASSIGN' && h.assignedTechId === target)
        },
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
    await click(/^Awaiting/)
    await page.getByRole('row').filter({ hasText: 'Admin Reassigned' }).click()
    await page.getByText(/QA custody transfer/).waitFor()
    await page.getByText(/Fresh 120h Standard SLA/).waitFor()
    await page.getByText('Mark all checked', { exact: false }).click()
    await click(/^Confirm Receipt/)
    await admin.waitForFunction(key => JSON.parse(localStorage.getItem(key)).items[0].ownerTechId === 'T01', REAL_DB_KEY)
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
    await chooseOption(page.getByLabel(/Authorized 3rd Party Recycler/))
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
    const lockedRow = page.getByText(batch.id, { exact: true }).first().locator('..')
    await lockedRow.getByText('1 item').waitFor()
    await lockedRow.getByText('Pending Confirmation', { exact: true }).waitFor()
    await lockedRow.getByText('SLA Settled', { exact: true }).waitFor()
    assert.equal(await button('Select ' + item.id).count(), 0)
    await lockedRow.getByRole('button', { name: 'Review Batch ›', exact: true }).click()
    const batchDialog = page.getByRole('dialog')
    await batchDialog.waitFor()
    await batchDialog.getByText(item.id).waitFor()
    await page.keyboard.press('Escape')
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
    assert.doesNotMatch(campus, /HND-\d+/)
    assert.match(campus, /Received by technician/)
    await page.keyboard.press('Escape')
    for (const privateField of [batch.id, batch.receipt.id, batch.recyclerSnapshot.name])
      assert.ok(!campus.includes(privateField))
    console.log('Main workflow reached confirmed recycling and passed campus privacy checks')
    const guides = {
      'Campus User': ['Collection Guide', 'Accepted e-waste categories'],
      Collector: ['Booth Guide', 'Intake, Rejections & Evidence Photo'],
      Admin: ['Admin Guide', '1. Account Moderation, Self-Activation & 4-Guard Removal'],
    }
    for (const role of ['Campus User', 'Collector', 'Technician', 'Admin']) {
      if (role === 'Collector') {
        await page.evaluate(key => {
          const legacy = JSON.parse(localStorage.getItem(key))
          legacy.settings.guideSop = 'Retired booth instructions'
          localStorage.setItem(key, JSON.stringify(legacy))
        }, REAL_DB_KEY)
      }
      if (role !== 'Campus User') await login(role)
      const buttons = page.locator('aside button[title]')
      const names = await buttons.evaluateAll((els) => els.map((e) => e.getAttribute('title')))
      assert.ok(names.length > 1)
      const guide = guides[role]
      if (guide) assert.ok(names.includes(guide[0]))
      for (const name of names) {
        await page.locator('aside').getByTitle(name, { exact: true }).click()
        await page.locator('main').waitFor()
        if (guide && name === guide[0]) {
          await page.getByText(guide[1], { exact: true }).first().waitFor()
          assert.equal(await page.getByText(/Admin Published Booth SOP|Retired booth instructions/).count(), 0)
        }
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
    await page.getByText('Roster Locked', { exact: true }).waitFor()
    assert.equal(await page.getByText('Sunday Lock Active').count(), 0)
    await selectAdminWeek(page, 'Next Week')
    await page.getByText('Open Pre-Lock Window').waitFor()
    await selectAdminWeek(page, 'This Week')
    await click('Manage')
    const candidates = page.getByRole('dialog').getByRole('combobox')
    await page.getByRole('dialog').waitFor()
    const options = await candidateLabels(candidates)
    if (options.length) errors.push('Ineligible emergency backups: ' + options.join(', '))
    await page.keyboard.press('Escape')
    await page.locator('aside').getByTitle('System Settings & Rates').click()
    const directRate = page.getByRole('spinbutton').first()
    await directRate.waitFor()
    assert.equal(await directRate.inputValue(), '30')
    assert.equal(await page.getByText('Editable Guide SOP').count(), 0)
    assert.equal(await page.getByPlaceholder(/booth operating SOP/).count(), 0)
    const schedule = page.locator('section').filter({ hasText: 'Fixed Booth Schedule (Read-Only)' }).last()
    await schedule.getByText('Atrium Booth A · Level 3 Atrium').waitFor()
    assert.equal(await schedule.locator('input, textarea, select, button').count(), 0)
    for (const size of [{ width: 375, height: 812 }, desktop]) {
      await page.setViewportSize(size)
      await painted(page)
      assert.ok(await schedule.evaluate(el => Math.abs(el.offsetWidth - el.parentElement.clientWidth) <= 1))
    }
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
    await click('Publish Rates')
    const preview = page.getByRole('dialog')
    await preview.getByText(/Eco · Direct Reuse/).waitFor()
    assert.equal(await preview.getByText(/Guide SOP/).count(), 0)
    await click('Confirm & Publish')
    await preview.waitFor({ state: 'hidden' })
    await page.reload()
    await menu(page, 'System Settings & Rates')
    assert.equal(await directRate.inputValue(), '35')

    await nav('Accounts & Moderation')
    const inviteDialog = page.getByRole('dialog')
    const sendInvite = inviteDialog.getByRole('button', { name: 'Send Invite' })
    const passkeyField = page.getByPlaceholder('Enter admin passkey')
    for (const role of ['COLLECTOR', 'TECHNICIAN', 'ADMIN']) {
      const email = 'invite.' + role.toLowerCase() + '@gmail.com'
      await click('Invite Staff')
      await chooseOption(inviteDialog.getByRole('combobox'), role)
      const emailField = inviteDialog.getByPlaceholder('amir.hakim@gmail.com')
      if (role === 'TECHNICIAN') await page.setViewportSize({ width: 390, height: 844 })
      await emailField.fill(email)
      assert.ok(await sendInvite.isDisabled())
      await inviteDialog.getByPlaceholder('e.g. Amir Hakim').fill('Invite Test')
      if (role === 'ADMIN') {
        for (const invalid of ['bad@@example.org', 'Invite.Collector@gmail.com']) {
          await emailField.fill(invalid)
          assert.ok(await sendInvite.isDisabled())
          assert.equal(await passkeyField.count(), 0)
        }
        await emailField.fill(email)
        await sendInvite.click()
        await passkeyField.waitFor()
        assert.ok(await sendInvite.isDisabled())
        assert.equal(await inviteDialog.locator('textarea').count(), 0)
        await passkeyField.fill('wrong')
        await sendInvite.click()
        await page.getByText('Attempts used: 1/5').waitFor()
        await passkeyField.fill('APCycle-Demo-2026')
      }
      await sendInvite.click()
      await page.getByText('Mock Staff Invite Created · ' + email).waitFor()
      const link = (await page.getByRole('status').filter({ hasText: email }).innerText()).match(/Link: (https?:\/\/\S+)/)[1]
      const staff = await context.newPage()
      await staff.clock.setFixedTime(new Date(await page.evaluate(() => Date.now())))
      await staff.goto(link)
      await staff.getByLabel('New password').fill('activated123')
      await action(staff, 'Activate account')
      await staff.locator('aside nav').waitFor()
      const invited = await staff.evaluate(({ key, email }) =>
        JSON.parse(localStorage.getItem(key)).accounts.find(a => a.email === email), { key: REAL_DB_KEY, email })
      assert.equal(invited.role, role)
      assert.equal(invited.status, 'ACTIVE')
      assert.match(invited.accountCode, /^ACC-\d{4}-\d{6}$/)
      await staff.close()
      if (role === 'TECHNICIAN') await page.setViewportSize(desktop)
      assert.equal(await passkeyField.count(), 0)
    }
    const fixtures = { visitDb, pendingDb, finalDb, serving, booking, slot, batch, start, item }
    // Keep independent scenarios running when another assertion fails.
    const checks = [mixedTransferReceipt, campusRegistration, directLookup, notificationReads, liveAlerts, terminalPopups, photoSync, deepLinks, reportExport, historicalReceipt]
    checks.push(queueCooldowns, adminProfile, sameDayBooking, historicalSchedule)
    checks.push(ledgerReferences)
    checks.push(technicianActivation, technicianActivationStorage)
    checks.push(localClockPolicy, clockPanel, apiClockPanel, demoTime, mixedWeekAndRevocation, reseedAndClaim, scheduleReseed, timeDisplays, uiCrossRoleParity)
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
          seed,
          newTimezoneContext: async (timezoneId) => {
            const ctx = await browser.newContext({ viewport: desktop, timezoneId })
            monitor(ctx)
            return ctx
          },
        })
        console.log('PASS', check.name)
      } catch (e) {
        console.error(check.name, e.message)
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

async function campusRegistration(ctx, { start }, config) {
  const accounts = []
  for (const [email, label] of [['test.student@mail.apu.edu.my', 'Student'], ['test.staff@apu.edu.my', 'Staff']]) {
    const tab = await ctx.newPage()
    await tab.clock.setFixedTime(new Date(start))
    if (label === 'Staff') await tab.setViewportSize({ width: 390, height: 844 })
    await tab.goto(config.url + '?view=register')
    await tab.locator('[name=name]').fill('Test ' + label)
    assert.equal(await tab.locator('input[name=id], input[placeholder*="TP"]').count(), 0)
    assert.doesNotMatch(await tab.locator('body').innerText(), privateIdentity)
    await tab.locator('[name=email]').fill('test@gmail.com')
    for (const field of ['password', 'confirm']) await tab.locator('[name=' + field + ']').fill('TestPassword123!')
    await tab.getByRole('checkbox').check()
    await action(tab, 'Create account')
    await tab.getByText('Use an @mail.apu.edu.my or @apu.edu.my email address.').waitFor()
    await tab.locator('[name=email]').fill(email)
    await action(tab, 'Create account')
    await action(tab, 'Use code')
    await action(tab, 'Verify Email')
    const code = await tab.getByText(/^ACC-\d{4}-\d{6}$/).first().innerText()
    accounts.push({ code, label })
    await action(tab, 'Continue to APCycle')
    await tab.getByRole('button', { name: 'Account menu' }).getByText(label, { exact: true }).waitFor({ state: 'attached' })
    await action(tab, 'Account menu')
    await tab.getByText(code + ' · ' + label, { exact: true }).waitFor()
    await tab.getByRole('menuitem', { name: 'Profile & Account Code' }).click()
    await tab.getByText('Personal Information').waitFor()
    assert.ok(await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    assert.equal(await tab.locator('input[disabled]').evaluateAll((els, code) => els.filter(e => e.value === code).length, code), 1)
    assert.doesNotMatch(await tab.locator('body').innerText(), privateIdentity)
    assert.doesNotMatch((await tab.locator('input').evaluateAll(els => els.map(e => e.value))).join(' '), privateIdentity)
    const login = await ctx.newPage()
    await login.clock.setFixedTime(new Date(start))
    await login.goto(config.url + '?view=login')
    if (label === 'Staff') await login.setViewportSize({ width: 390, height: 844 })
    const field = login.locator('[name=identity]')
    await login.locator('form').getByText('Email', { exact: true }).waitFor()
    assert.equal(await field.getAttribute('type'), 'email')
    assert.equal(await field.getAttribute('autocomplete'), 'email')
    assert.equal(await field.getAttribute('placeholder'), 'Enter your email address')
    assert.doesNotMatch(await login.locator('form').innerText(), /account code/i)
    await action(login, 'Help')
    await login.getByText('Sign in with your registered email address and password.', { exact: false }).waitFor()
    await action(login, 'Got it')
    await login.getByRole('checkbox', { name: 'Remember me' }).uncheck()
    await login.locator('[name=password]').fill('TestPassword123!')
    const id = await tab.evaluate(({ key, email }) =>
      JSON.parse(localStorage.getItem(key)).accounts.find(a => a.email === email).id, { key: config.key, email })
    const invalid = login.getByText('Please enter a valid email address.', { exact: true })
    for (const value of [code, code.toLowerCase(), 'TP068419', 'SF123456', 'A01', 'C01', 'T01', id, 'bad@', 'a..b@example.com', '']) {
      await field.fill(value)
      await invalid.waitFor({ state: 'hidden' })
      await action(login.locator('form'), 'Sign in')
      await invalid.waitFor()
      assert.equal(await login.locator('aside nav').count(), 0)
    }
    await field.fill(email.toUpperCase())
    await action(login.locator('form'), 'Sign in')
    await login.locator('aside nav').waitFor({ state: 'attached' })
    if (label === 'Staff') await login.setViewportSize({ width: 1366, height: 850 })
    await login.locator('aside nav').waitFor()
    await action(login, 'Account menu')
    await login.getByText(code + ' · ' + label, { exact: true }).waitFor()
    await login.close()
    await tab.close()
  }
  const admin = await openTab(ctx, config, config.seed(start), 'A01', start)
  await menu(admin, 'Accounts & Moderation')
  for (const { code, label } of accounts) {
    const row = admin.getByRole('row').filter({ hasText: code })
    await row.getByText(label, { exact: true }).waitFor()
    assert.doesNotMatch(await admin.locator('main').innerText(), privateIdentity)
    await row.click()
    await admin.getByText(code, { exact: true }).first().waitFor()
    assert.doesNotMatch(await admin.locator('main').innerText(), privateIdentity)
    await action(admin, 'Back to Accounts & Moderation')
  }
}

async function directLookup(ctx, { visitDb, slot, start }, config) {
  visitDb.tickets = []
  visitDb.bookings = []
  const donor = visitDb.accounts.find(a => a.role === 'CAMPUS_USER')
  async function lookupIdentity(context, identity) {
    const tab = await openTab(context, config, visitDb, 'C01', start)
    await menu(tab, 'Live Booth & Queue')
    if (identity === donor.email) await tab.setViewportSize({ width: 390, height: 844 })
    const state = await tab.evaluate(key => JSON.parse(localStorage.getItem(key)), config.key)
    const booth = state.slots.find(s => s.id === slot.id)
    assert.equal(booth?.status, 'OPEN')
    assert.equal(booth.collectorId, 'C01')
    assert.deepEqual(state.tickets.filter(t =>
      t.slotId === slot.id && ['WAITING', 'CALLED', 'SERVING'].includes(t.status)), [])
    await tab.getByText('Empty Queue', { exact: true }).waitFor()
    const startWalkIn = tab.getByRole('button', { name: 'Start Direct Walk-In', exact: true })
    await startWalkIn.waitFor()
    assert.ok(await startWalkIn.isEnabled())
    await startWalkIn.click()
    const lookup = tab.getByPlaceholder('ACC-2026-000001 or APU email')
    await lookup.fill('TP068419')
    assert.ok(await tab.getByRole('button', { name: 'Start Collection' }).isDisabled())
    await lookup.fill(identity)
    await action(tab, 'Start Collection')
    await tab.locator('main').getByText(donor.accountCode, { exact: false }).first().waitFor()
    assert.doesNotMatch(await tab.locator('main').innerText(), privateIdentity)
    await tab.close()
  }
  await lookupIdentity(ctx, donor.accountCode)
  const mobile = await config.newTimezoneContext('Asia/Kuala_Lumpur')
  try {
    await lookupIdentity(mobile, donor.email)
  } finally {
    await mobile.close()
  }
}

async function technicianActivationStorage(ctx, fixtures, config) {
  await ctx.addInitScript(() => { window.BroadcastChannel = undefined })
  await technicianActivation(ctx, fixtures, config, true)
}

async function technicianActivation(ctx, _, config, storageOnly = false) {
  const now = Date.parse('2026-12-26T12:00:00+08:00')
  const db = config.seed(now)
  const technician = db.accounts.find(a => a.id === 'T02')
  if (!storageOnly) technician.email = 'nurul.aina+staff@gmail.com'
  // Prevent watchQueue's deadline poll from masking a missed cross-tab invalidation.
  await ctx.addInitScript(() => {
    const interval = window.setInterval.bind(window)
    window.setInterval = (fn, ms, ...args) => ms === 2500 ? 0 : interval(fn, ms, ...args)
  })
  const admin = await openTab(ctx, config, db, 'A01', now)
  assert.equal(await admin.evaluate(() => typeof BroadcastChannel), storageOnly ? 'undefined' : 'function')
  await menu(admin, 'Accounts & Moderation')
  const row = admin.getByRole('row').filter({ hasText: 'ACC-2026-000005' })
  const tab = (name) => admin.getByRole('tab', { name, exact: true })
  const activeCount = db.accounts.filter((a) => a.status === 'ACTIVE').length
  await row.getByText('Nurul Aina').waitFor()
  await row.getByText('Invited', { exact: true }).waitFor()
  await tab('Invited 1').waitFor()
  await tab('Active ' + activeCount).waitFor()
  await action(admin, 'Account menu')
  await admin.getByRole('menuitem', { name: /Lim Wei Jie.*ACC-2026-000004/ }).waitFor()
  const entry = admin.getByRole('menuitem', { name: /Nurul Aina.*ACC-2026-000005/ })
  assert.equal(await entry.count(), 0)
  await admin.keyboard.press('Escape')

  const tech = await ctx.newPage()
  await tech.clock.setFixedTime(new Date(now))
  await tech.goto(config.url)
  const signIn = tech.getByRole('button', { name: /^Sign in$/i }).first()
  await signIn.waitFor()
  const workbench = tech.locator('aside').getByTitle('Unified Workbench', { exact: true })
  assert.equal(await tech.evaluate(async (path) => {
    const { api } = await import(path)
    return api.auth.demo({ id: 'T02' }).then(() => 200, (error) => error.status)
  }, serviceModule), 403)
  await tech.evaluate((key) => sessionStorage.setItem(key, 'T02'), config.dbKey)
  await tech.reload()
  await signIn.waitFor()
  assert.equal(await workbench.count(), 0)
  await tech.evaluate((key) => sessionStorage.removeItem(key), config.dbKey)

  await row.click()
  await action(admin, 'Resend Invite')
  const invite = await admin.getByRole('status').filter({ hasText: 'Latest Mock Invite Link' }).innerText()
  const url = invite.match(/Link: (https?:\/\/\S+)/)[1]
  await action(admin, 'Back to Accounts & Moderation')
  await row.getByText('Invited', { exact: true }).waitFor()
  const original = await admin.evaluateHandle(() => document)
  await tech.goto(url)
  await tech.getByLabel('New password').fill('activated123')
  await action(tech, 'Activate account')
  await workbench.waitFor()
  await row.getByText('Active', { exact: true }).waitFor()
  await tab('Invited 0').waitFor()
  await tab('Active ' + (activeCount + 1)).waitFor()
  assert.ok(await admin.evaluate((doc) => document === doc, original))
  const identity = (page) => page.getByRole('button', { name: 'Account menu' }).locator('strong').innerText()
  assert.equal(await identity(admin), 'Sarah Tan')
  assert.equal(await identity(tech), 'Nurul Aina')
  await tab('Invited 0').click()
  await admin.getByText('No matching accounts found').waitFor()
  assert.equal(await row.count(), 0)
  await tab('Active ' + (activeCount + 1)).click()
  await row.click()
  await admin.getByRole('heading', { name: 'Nurul Aina' }).waitFor()
  await admin.locator('main').getByText('Active', { exact: true }).first().waitFor()
  assert.equal(await admin.getByRole('button', { name: 'Resend Invite' }).count(), 0)
  await action(admin, 'Account menu')
  await entry.waitFor()
  await tech.reload()
  await workbench.waitFor()
  assert.equal(await identity(tech), 'Nurul Aina')

  const login = await ctx.newPage()
  await login.clock.setFixedTime(new Date(now))
  await login.goto(config.url + '?view=login')
  await login.locator('[name=identity]').fill(technician.email)
  await login.locator('[name=password]').fill('activated123')
  await action(login.locator('form'), 'Sign in')
  await login.locator('aside').getByTitle('Unified Workbench', { exact: true }).waitFor()
  assert.equal(await identity(login), 'Nurul Aina')
  await login.close()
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

async function mixedTransferReceipt(ctx, _, config) {
  const now = Date.parse('2026-12-26T12:00:00+08:00')
  const db = config.seed(now)
  db.accounts.find(a => a.id === 'T02').status = 'ACTIVE'
  const ids = ['APC-000113', 'APC-000118', 'APC-000119']
  const admin = await openTab(ctx, config, db, 'A01', now)
  await menu(admin, 'Operations & Audits')
  const holder = admin.getByRole('combobox', { name: 'Holder' })
  assert.equal(await holder.getAttribute('value'), 'ALL')
  const count = db.handovers.filter(h => h.status === 'AWAITING').length +
    db.batches.filter(b => b.status === 'PENDING_ADMIN').length +
    db.items.filter(i => ['INSPECTING', 'UNDER_REPAIR', 'AWAITING_BATCH'].includes(i.status) && !i.batchId).length
  await admin.getByRole('tab', { name: new RegExp('^Tech Workload\\s*' + count + '$') }).waitFor()
  await admin.getByText(new RegExp(count + ' of ' + count + ' rows')).waitFor()
  assert.equal(await admin.getByText(/Tier 1 · Awaiting Handovers/).count(), 0)
  const batchRow = admin.getByText('RB-005', { exact: true }).first().locator('..')
  await batchRow.getByText(/2 items/).waitFor()
  await batchRow.getByText('Pending Confirmation', { exact: true }).waitFor()
  await batchRow.getByText('SLA Settled', { exact: true }).waitFor()
  assert.equal(await admin.getByRole('button', { name: 'Select APC-000111' }).count(), 0)
  assert.equal(await admin.getByRole('button', { name: 'Select APC-000112' }).count(), 0)
  await action(admin, 'Awaiting Batch')
  await admin.getByText('RB-005', { exact: true }).waitFor()
  const workloadSearch = admin.getByPlaceholder('Search ID, model, or tech...')
  await workloadSearch.fill('APC-000111')
  await admin.getByText('RB-005', { exact: true }).waitFor()
  await admin.getByText('1 of ' + count + ' rows').waitFor()
  await workloadSearch.fill('')
  await action(admin, 'All')
  await batchRow.getByRole('button', { name: 'Review Batch ›', exact: true }).click()
  const rbDrawer = admin.getByRole('dialog')
  await rbDrawer.waitFor()
  const rbText = await rbDrawer.innerText()
  assert.ok(rbText.includes('RB-005') && rbText.includes('APC-000111') && rbText.includes('APC-000112'))
  await admin.keyboard.press('Escape')
  await rbDrawer.waitFor({ state: 'hidden' })
  assert.equal(await admin.getByText('Total Batch Weight').count(), 0)
  await admin.getByRole('button', { name: /^Pending Review \(\d+\)$/ }).click()
  await admin.getByRole('row').filter({ hasText: 'RB-005' }).waitFor()
  await admin.getByRole('button', { name: /^Confirmed \(\d+\)$/ }).click()
  assert.equal(await admin.getByRole('row').filter({ hasText: 'RB-005' }).count(), 0)
  await admin.getByRole('button', { name: /^All \(\d+\)$/ }).click()
  await admin.getByRole('tab', { name: /^Tech Workload/ }).click()
  for (const id of ids) await action(admin, 'Select ' + id)
  await admin.getByRole('button', { name: /^Reassign Selected/ }).click()
  const drawer = admin.getByRole('dialog')
  await chooseOption(drawer.getByRole('combobox'), 'T02')
  await drawer.getByPlaceholder(/Explain why/).fill('Mixed shift coverage')
  await action(admin, 'Confirm Reassignment')
  await drawer.waitFor({ state: 'hidden' })
  const snapshot = () => admin.evaluate(key => JSON.parse(localStorage.getItem(key)), config.key)
  const pending = await snapshot()
  const transfers = pending.handovers.filter(h => h.origin === 'ADMIN_REASSIGN')
  assert.equal(transfers.length, 1)
  const h = transfers[0]
  assert.deepEqual([...h.items].sort(), ids)
  await chooseOption(holder, 'T02')
  await action(admin, 'Awaiting Handover')
  await admin.getByText(h.id, { exact: true }).waitFor()
  assert.equal(await admin.getByRole('button', { name: /^Select APC-/ }).count(), 0)
  const later = now + 25 * 3600000
  const tech = await openTab(ctx, config, db, 'T02', later)
  await menu(tech, 'Unified Workbench')
  for (const id of ids) assert.ok(!(await tech.locator('main').innerText()).includes(id))
  await menu(tech, 'Recycling Batches')
  const pack = tech.getByRole('checkbox', { name: 'Select ' + ids[0], exact: true })
  assert.equal(await pack.count(), 0)
  await menu(tech, 'Receive Handover')
  const row = tech.getByRole('row').filter({ hasText: h.id })
  await row.getByText('Pending > 24h').waitFor()
  const summary = await row.innerText()
  for (const label of ['Standard · 120h', 'Hazardous · 72h', 'SLA Settled', 'Admin Reassigned', h.sourceAccountCode])
    assert.ok(summary.includes(label), summary)
  assert.doesNotMatch(summary, privateIdentity)
  await tech.setViewportSize({ width: 390, height: 844 })
  await tech.getByText('Admin Reassigned').filter({ visible: true }).first().waitFor()
  await tech.setViewportSize({ width: 1366, height: 850 })
  await row.click()
  const review = tech.getByRole('dialog')
  const detail = await review.innerText()
  for (const label of ['Mixed shift coverage', 'Under Repair · Hardware', '1.35 kg', 'Data Wipe',
    'Fresh 120h Standard SLA', 'Fresh 72h Hazardous SLA', 'SLA Already Settled', 'Awaiting Batch · Ready to Pack'])
    assert.ok(detail.includes(label), detail)
  await review.getByText(/Mark all checked/).click()
  await review.getByRole('button', { name: /^Confirm Receipt/ }).click()
  await review.waitFor({ state: 'hidden' })
  await menu(tech, 'Recycling Batches')
  await pack.waitFor()
  const after = await snapshot()
  assert.deepEqual(after.opsLedger, pending.opsLedger)
  assert.deepEqual(after.accounts, pending.accounts)
  const receipt = after.handovers.find(row => row.id === h.id)
  for (const id of ids) {
    const before = pending.items.find(i => i.id === id)
    const due = before.slaEvaluated ? before.slaDueAt :
      new Date(Date.parse(receipt.confirmedAt) + (before.isHazardous ? 72 : 120) * 3600000).toISOString()
    assert.deepEqual(after.items.find(i => i.id === id), { ...before, ownerTechId: 'T02', slaDueAt: due })
  }
}

async function ledgerReferences(ctx, _, config) {
  const now = Date.parse('2026-12-26T12:00:00+08:00')
  const db = config.seed(now)
  const uuid = crypto.randomUUID()
  const payout = db.opsLedger.find(l => l.userId === 'C01' && l.type === 'CASH_PAYOUT')
  payout.id = uuid
  const tab = await openTab(ctx, config, db, 'C01', now)
  await tab.locator('aside nav').getByRole('button', { name: /^Ops Points/ }).click()
  const row = tab.locator('table.ap-ledger tbody tr').filter({ hasText: payout.ref })
  await row.waitFor()
  const balance = await row.locator('td').nth(4).innerText()
  await tab.getByPlaceholder('Search record or event').fill(payout.ref)
  assert.equal(await row.locator('td').nth(4).innerText(), balance)
  for (const width of [1366, 390]) {
    await tab.setViewportSize({ width, height: 850 })
    await tab.getByText(payout.ref, { exact: true }).filter({ visible: true }).first().click()
    const drawer = tab.getByRole('dialog')
    await drawer.getByText(payout.ref, { exact: true }).first().waitFor()
    assert.ok(!(await tab.locator('body').innerText()).includes(uuid))
    await tab.keyboard.press('Escape')
    await drawer.waitFor({ state: 'hidden' })
  }
  const download = tab.waitForEvent('download')
  await tab.getByRole('button', { name: /CSV/ }).first().click()
  const stream = await (await download).createReadStream()
  let csv = ''
  for await (const chunk of stream) csv += chunk
  assert.ok(csv.includes(payout.ref) && !csv.includes(uuid))
}

async function sameDayBooking(ctx, _, config) {
  const before = Date.parse('2026-12-29T23:58:59+08:00')
  const db = config.seed(before)
  const afternoon = db.slots.find(s => Date.parse(s.start) === Date.parse('2026-12-30T15:00:00+08:00'))
  // Staff both sessions so the cutoff alone prevents booking.
  Object.assign(afternoon, { status: 'CLAIMED', collectorId: 'C02' })
  const tab = await openTab(ctx, config, db, 'TP068419', before)
  const open = () => tab.locator('aside nav').getByRole('button', { name: /^Book Slot/ }).click()
  await open()
  const cards = tab.getByRole('button').filter({ hasText: 'Wed 30 Dec' })
  const sessions = ['09:00–11:00', '15:00–17:00'].map(time => cards.filter({ hasText: time }))
  for (const card of sessions) {
    await card.getByText('Bookable', { exact: true }).waitFor()
    assert.ok(await card.isEnabled())
  }
  await tab.clock.setFixedTime(new Date('2026-12-30T00:49:00+08:00'))
  await tab.reload()
  await open()
  for (const card of sessions) {
    await card.getByText('Booking closed', { exact: true }).waitFor()
    assert.ok(await card.isDisabled())
    assert.match(await card.innerText(), /Walk-ins only.*Booth QR/)
  }
  const temporary = tab.getByRole('button').filter({ hasText: 'Temporarily Closed' }).first()
  await temporary.waitFor()
  for (const card of [...sessions, temporary]) {
    assert.equal(await card.locator('.bg-slate-300').count(), 1)
    assert.equal(await card.locator('.bg-emerald-500').count(), 0)
    assert.doesNotMatch(await card.innerText(), /spots left/)
  }
  await tab.getByRole('button').filter({ hasText: /Fri 1 Jan.*Bookable/ }).first().waitFor()
  await tab.getByRole('button', { name: 'Wed 30 Dec', exact: true }).click()
  await tab.evaluate(async () => {
    const { api } = await import('/src/services/index.ts')
    await api.clock.set({ now: '2026-12-31T09:00:00+08:00' })
  })
  await tab.getByRole('button').filter({ hasText: /Fri 1 Jan.*Bookable/ }).first().waitFor()
  assert.equal(await cards.count(), 0)
}

async function historicalSchedule(ctx, _, config) {
  const now = Date.parse('2026-12-25T00:23:00+08:00')
  const db = config.seed(now)
  const old = db.slots.find(s => s.status === 'TEMPORARILY_CLOSED' &&
    Date.parse(s.week) < Date.parse('2026-12-14T00:00:00+08:00'))
  db.notifications.unshift({
    id: 'N-OLD', userId: 'A01', title: 'Historical slot', message: 'Review closure',
    read: false, at: new Date(now).toISOString(), category: 'SCHEDULE_COMPLIANCE',
    kind: 'DROP_REQUESTED', targetUrl: '/admin/schedule/' + old.id,
  })
  const tab = await openTab(ctx, config, db, 'A01', now)
  await tab.getByLabel('Notifications', { exact: true }).click()
  await tab.getByRole('button').filter({ hasText: 'Historical slot' }).click()
  const drawer = tab.getByRole('dialog')
  await drawer.getByText('Slot Closure Log').waitFor()
  const week = tab.getByLabel('Select week')
  assert.equal(await week.getAttribute('value'), old.week)
  await action(drawer, 'Close')
  await selectAdminWeek(tab, 'This Week')
  const options = await openOptions(week)
  assert.ok(!(await options.evaluateAll(nodes => nodes.map(n => n.value))).includes(old.week))
  await tab.keyboard.press('Escape')
}

async function notificationReads(ctx, _, config) {
  const now = Date.parse('2026-12-19T16:44:00+08:00')
  const db = config.seed(now, 'col-pre-lock')
  const drop = db.slots.find(s => s.status === 'PENDING_DROP')
  const users = ['A01', 'TP068419']
  db.notifications = users.flatMap(userId => [1, 2, 3, 4].map(i => ({
    id: 'N-' + userId + '-' + i, userId, title: 'Notice ' + i, message: 'Details ' + i,
    read: false, at: new Date(now - i * 1000).toISOString(),
    category: 'SCHEDULE_COMPLIANCE',
    kind: userId === 'A01' ? 'DROP_REQUESTED' : 'BOOKING_CONFIRMED',
    targetUrl: userId === 'A01' ? '/admin/schedule/' + drop.id : '/campus/bookings',
  })))
  for (const user of users) {
    const tab = await openTab(ctx, config, db, user, now)
    const bell = tab.locator('button[aria-label="Notifications"]')
    const modal = tab.getByRole('dialog')
    const row = i => tab.getByRole('button').filter({ hasText: 'Notice ' + i })
    const badge = n => bell.getByText(String(n), { exact: true })
    const unread = n => tab.getByRole('button', { name: new RegExp('^Unread\\s*' + n + '$') })
    const counts = async n => {
      await unread(n).waitFor()
      assert.equal((await bell.innerText()).trim(), n ? String(n) : '')
    }
    const openList = async () => {
      await bell.click()
      await action(tab, 'View all notifications')
    }
    await bell.click()
    await row(1).click()
    await badge(3).waitFor()
    assert.equal(await tab.getByRole('status').count(), 0)
    if (user === 'A01') {
      await modal.waitFor()
      assert.ok((await modal.innerText()).includes(drop.id))
      assert.equal(await tab.getByLabel('Select week').getAttribute('value'), new Date(drop.week).toISOString())
      await action(modal, 'Close drawer')
    } else await tab.getByRole('heading', { name: 'Book Slot' }).first().waitFor()
    await openList()
    await counts(3)
    await row(2).click()
    await modal.getByText('Details 2').waitFor()
    await badge(2).waitFor()
    if (user !== 'A01') await modal.getByText('Read', { exact: true }).waitFor()
    await action(modal, 'Close')
    await counts(2)
    assert.equal(await tab.getByRole('status').count(), 0)
    const indicator = i => row(i).getByText('Unread', { exact: true })
    assert.equal(await indicator(2).count(), 0)
    assert.equal(await indicator(3).count(), 1)
    await row(2).click()
    await action(modal, 'Close')
    await counts(2)
    await unread(2).click()
    assert.equal(await row(2).count(), 0)
    await row(3).click()
    await modal.getByText('Details 3').waitFor()
    await badge(1).waitFor()
    await action(modal, 'Close')
    await counts(1)
    assert.equal(await row(3).count(), 0)
    await row(4).waitFor()
    await tab.evaluate(async path => {
      const { api } = await import(path)
      api.shared.read = async () => { throw new Error('Notification update failed') }
    }, serviceModule)
    await row(4).click()
    await tab.getByText('Notification update failed', { exact: true }).waitFor()
    await action(modal, 'Close')
    await counts(1)
    await tab.reload()
    await tab.locator('aside nav').waitFor()
    await openList()
    await counts(1)
    await action(tab, 'Mark all as read')
    await counts(0)
    await tab.getByText('All notifications marked as read').waitFor()
    await tab.close()
  }
}

async function liveAlerts(ctx, _, config) {
  const now = Date.parse('2026-12-19T16:44:00+08:00')
  const db = config.seed(now, 'col-pre-lock')
  const [target, existing] = db.slots.slice(-6)
  const admin = await openTab(ctx, config, db, 'A01', now)
  const collector = await openTab(ctx, config, db, 'C01', now)
  const feed = tab => tab.locator('section').filter({ hasText: 'Live Operational Alert Feed' })
  const row = tab => feed(tab).getByRole('row').filter({ hasText: target.id })
  const badge = (tab, label) => feed(tab).getByRole('button', { name: new RegExp('^' + label + '\\s*\\d+$') })
  const counts = async tab => {
    const result = {}
    for (const label of ['All', 'Urgent', 'Review', 'Pending'])
      result[label] = Number(await badge(tab, label).locator('span').last().innerText())
    assert.equal(result.All, result.Urgent + result.Review + result.Pending)
    await feed(tab).getByText(result.All + ' active', { exact: true }).waitFor()
    return result
  }
  const resolve = async (tab, id, decision) => {
    await action(feed(tab).getByRole('row').filter({ hasText: id }), 'Assign →')
    const drawer = tab.getByRole('dialog')
    await drawer.waitFor()
    assert.ok((await drawer.innerText()).includes(id))
    assert.equal(await tab.getByLabel('Select week').getAttribute('value'), new Date(target.week).toISOString())
    await drawer.getByRole('radio', { name: new RegExp('^' + decision) }).check()
    if (decision === 'Reject Request') await drawer.locator('textarea').fill('Coverage required')
    await action(drawer, decision)
    await drawer.waitFor({ state: 'detached' })
    await menu(tab, 'Executive Dashboard')
    await feed(tab).waitFor()
  }
  await resolve(admin, existing.id, 'Approve & Release')
  const base = await counts(admin)
  assert.equal(base.Pending, 0)
  const submit = async () => {
    await chooseOption(collector.getByLabel('Select week'), '1')
    await action(collector, 'Request Drop')
    await collector.getByPlaceholder('Explain why you need to drop this duty slot...').fill('Schedule conflict')
    await action(collector, 'Submit Drop Request')
    await collector.getByText('Drop request submitted for ' + target.id, { exact: true }).waitFor()
  }
  const pending = async tab => {
    await row(tab).waitFor()
    await row(tab).getByText('Pending Drop', { exact: true }).waitFor()
    assert.deepEqual(await counts(tab), { ...base, All: base.All + 1, Pending: 1 })
    await badge(tab, 'Pending').click()
    assert.equal(await feed(tab).locator('tbody tr').count(), 1)
    await row(tab).waitFor()
  }
  await badge(admin, 'Pending').click()
  await submit()
  await pending(admin)
  await resolve(admin, target.id, 'Reject Request')
  assert.deepEqual(await counts(admin), base)
  assert.equal(await row(admin).count(), 0)
  await admin.close()
  await submit()
  await action(collector, 'Account menu')
  await collector.getByRole('menuitem', { name: new RegExp(db.accounts.find(a => a.id === 'A01').accountCode) }).click()
  await pending(collector)
  await resolve(collector, target.id, 'Approve & Release')
  assert.deepEqual(await counts(collector), base)
  assert.equal(await row(collector).count(), 0)
  const setTime = async time => {
    await collector.clock.setFixedTime(new Date(time))
    await collector.evaluate(() => window.dispatchEvent(new Event('apcycle-clock')))
  }
  await setTime(Date.parse('2026-12-20T00:00:00+08:00'))
  await badge(collector, 'Urgent').click()
  await row(collector).getByText('Temp. Closed', { exact: true }).waitFor()
  const locked = await counts(collector)
  await action(row(collector), 'Reassign →')
  const drawer = collector.getByRole('dialog')
  await drawer.getByText('Emergency Backup Reassignment').waitFor()
  assert.ok((await drawer.innerText()).includes(target.id))
  await action(drawer, 'Reassign Backup')
  await drawer.waitFor({ state: 'detached' })
  await menu(collector, 'Executive Dashboard')
  await feed(collector).waitFor()
  assert.equal(await row(collector).count(), 0)
  assert.deepEqual(await counts(collector), { ...locked, Urgent: locked.Urgent - 1, All: locked.All - 1 })
  const cutoff = Date.parse(existing.start) + 15 * 60000
  const closure = feed(collector).getByRole('row').filter({ hasText: existing.id })
  await setTime(cutoff - 1)
  await closure.waitFor()
  await setTime(cutoff)
  await closure.waitFor({ state: 'detached' })
}

async function timeDisplays(ctx, _, config) {
  const now = Date.parse('2026-12-19T16:44:00+08:00')
  const db = config.seed(now, 'col-pre-lock')
  const user = db.accounts.find(a => a.id === 'TP068419')
  user.strikes = [{ id: 'history', at: '2026-01-01T00:00:00Z', reason: 'LATE_CANCELLATION', active: false }]
  user.strikeCount = 0
  user.strikesExpireAt = null
  const sync = (tab, ms) => tab.evaluate(async iso => {
    const { syncServerTime } = await import('/src/lib/authoritativeClock.ts')
    syncServerTime(iso)
  }, new Date(ms).toISOString())
  const campus = await openTab(ctx, config, db, user.id, now)
  await campus.evaluate(async () => {
    const { api } = await import('/src/services/index.ts')
    const dashboard = api.shared.dashboard
    api.shared.dashboard = async () => {
      const d = await dashboard()
      d.bookings = []
      d.tickets = []
      d.slots[0].status = 'OPEN'
      d.booth = { status: 'OPEN', slotId: d.slots[0].id, checkInOpen: false, checkInUntil: '2026-12-19T08:43:00Z' }
      d.me.name = 'Draining Test'
      return d
    }
    window.dispatchEvent(new Event('apcycle-clock'))
  })
  await campus.getByText(/Draining Test/).first().waitFor()
  await campus.getByText('Atrium Booth A · Drop-Off Schedule').waitFor()
  assert.equal(await campus.getByText(/ready to drop off e-waste/).count(), 0)
  await action(campus, 'Account menu')
  await campus.getByText('Account Status', { exact: true }).first().click()
  await campus.getByText('Expired', { exact: true }).waitFor()
  await menu(campus, 'Rewards')
  await campus.getByText(/My Vouchers/).first().click()
  await action(campus, 'View QR')
  const qr = campus.locator('svg[aria-label="VCH-00482"]')
  await qr.waitFor()
  await sync(campus, Date.parse(db.vouchers.find(v => v.id === 'VCH-00482').expiresAt))
  await qr.waitFor({ state: 'detached' })
  await campus.getByText(/QR code is no longer valid/).waitFor()
  await campus.close()

  const admin = await openTab(ctx, config, db, 'A01', now)
  await menu(admin, 'Accounts & Moderation')
  await action(admin, 'View ' + user.name)
  await admin.getByText('Expired', { exact: true }).waitFor()
  await menu(admin, 'Operations & Audits')
  const row = admin.getByText('APC-000113', { exact: true }).first().locator('..')
  assert.match(await row.innerText(), /SLA Settled/)
  assert.doesNotMatch(await row.innerText(), /On Time/)
  assert.doesNotMatch(await row.innerText(), /Overdue/)
  await menu(admin, 'Schedule Oversight')
  await selectAdminWeek(admin, 'Next Week')
  assert.equal(await admin.getByRole('button', { name: 'Assign', exact: true }).count(), 0)
  await action(admin, 'Review Drop')
  await admin.getByRole('dialog').waitFor()
  await sync(admin, Date.parse('2026-12-20T00:00:00+08:00'))
  await admin.getByRole('dialog').waitFor({ state: 'detached' })
  assert.equal(await admin.getByRole('button', { name: 'Review Drop' }).count(), 0)
  await menu(admin, 'Reports & Export')
  await admin.getByText('Yearly (2026) · Live Summary').waitFor()
  await sync(admin, Date.parse('2027-01-01T00:00:00+08:00'))
  await admin.getByText('Yearly (2027) · Live Summary').waitFor()
  await action(admin, '2027')
  await action(admin, '2026')
  await sync(admin, Date.parse('2028-01-01T00:00:00+08:00'))
  await admin.getByText('Yearly (2026) · Live Summary').waitFor()
  await admin.close()

  const tech = await openTab(ctx, config, db, 'T01', now)
  await menu(tech, 'Unified Workbench')
  const due = Date.parse(db.items.find(i => i.id === 'APC-000119').slaDueAt)
  await sync(tech, due - 30000)
  await tech.getByText('<1m left', { exact: true }).filter({ visible: true }).first().waitFor()
  await sync(tech, due + 1)
  await tech.getByText('Overdue <1h', { exact: true }).filter({ visible: true }).first().waitFor()
  await tech.close()
}

async function mixedWeekAndRevocation(ctx, _, config) {
  const now = Date.parse('2026-12-19T16:44:00+08:00')
  const db = config.seed(now)
  const next = db.slots.slice(-6)
  next[0].week = '2026-12-21T00:00:00+08:00'
  next[1].week = '2026-12-21T00:00:00.000+08:00'
  for (const status of [401, 403]) {
    const tab = await openTab(ctx, config, db, 'C01', now)
    await chooseOption(tab.getByLabel('Select week'), '1')
    await tab.getByText('Showing 6 of 6 slots').waitFor()
    assert.equal(await tab.getByRole('button', { name: 'Request Drop' }).count(), 2)
    await tab.evaluate(async (status) => {
      const { api } = await import('/src/services/index.ts')
      const { ApiError } = await import('/src/services/contract.ts')
      api.shared.dashboard = async () => { throw new ApiError(status, 'Session revoked') }
      window.dispatchEvent(new Event('apcycle-clock'))
    }, status)
    await tab.locator('aside nav').waitFor({ state: 'detached' })
    assert.equal(await tab.getByLabel('Select week').count(), 0)
    await tab.close()
  }
}

async function scheduleReseed(ctx, _, config) {
  const later = Date.parse('2026-12-28T12:00:00+08:00')
  const target = Date.parse('2026-12-25T00:23:00+08:00')
  const tab = await openTab(ctx, config, config.seed(later), 'A01', later)
  await menu(tab, 'Schedule Oversight')
  await action(tab, 'Demo Mode data and UI state controls')
  await tab.getByRole('switch').click()
  await action(tab, 'Virtual Clock')
  await tab.getByLabel('Jump to date and time (MYT)').fill('2026-12-25T00:23')
  await tab.evaluate(() => {
    window.addEventListener('apcycle-demo', () => {
      document.documentElement.dataset.publishedAt = String(Date.now())
    }, { once: true })
  })
  await action(tab, 'Apply & Re-seed at Date')
  await action(tab, 'Close virtual clock')
  const slots = await tab.evaluate(async () => {
    const { api } = await import('/src/services/index.ts')
    return (await api.shared.dashboard()).slots
  })
  const status = id => slots.find(s => s.id === id).status
  assert.equal(status('SLT-7836'), 'CLAIMED')
  const empty = ['SLT-7841', 'SLT-7842', 'SLT-7843']
  assert.deepEqual(empty.map(status), Array(3).fill('UNCLAIMED'))
  assert.equal(await tab.evaluate(() => Number(document.documentElement.dataset.publishedAt)), target)
  const row = id => tab.getByRole('row').filter({ hasText: id })
  await row('SLT-7836').getByText('Claimed', { exact: true }).waitFor()
  await tab.getByText('Roster Locked', { exact: true }).waitFor()
  const week = tab.getByLabel('Select week')
  const earliest = Date.parse('2026-12-14T00:00:00+08:00')
  const starts = [...new Set(slots.map(s => Date.parse(s.week)))]
  assert.ok(starts.some(start => start < earliest), 'Dashboard must retain historical weeks')
  const expected = starts.filter(start => start >= earliest).sort((a, b) => a - b)
  const actual = await (await openOptions(week)).evaluateAll(options => options.map(o => Date.parse(o.value)))
  await tab.keyboard.press('Escape')
  assert.deepEqual(actual, expected)
  assert.ok(actual.every(start => start >= earliest))
  assert.match(await week.textContent(), /This Week · 21 Dec–27 Dec/)
  assert.equal(await tab.getByRole('button', { name: /^(Next|Previous) week$/ }).count(), 0)
  const toolbar = week.locator('xpath=ancestor::section[1]')
  const controls = [week, toolbar.getByRole('tablist'), toolbar.getByPlaceholder('Search slot or collector...')]
  await tab.setViewportSize({ width: 1366, height: 850 })
  const boxes = await Promise.all(controls.map(control => control.boundingBox()))
  assert.ok(boxes.every(b => Math.abs(b.y + b.height / 2 - boxes[0].y - boxes[0].height / 2) < 2))
  assert.ok(boxes[0].x < boxes[1].x && boxes[1].x < boxes[2].x)
  await tab.setViewportSize({ width: 390, height: 844 })
  for (const control of controls) {
    const box = await control.boundingBox()
    assert.ok(box.x >= 0 && box.x + box.width <= 390)
  }
  await tab.setViewportSize({ width: 1366, height: 850 })
  await selectAdminWeek(tab, 'Last Week')
  await tab.getByText('Roster Locked', { exact: true }).waitFor()
  await selectAdminWeek(tab, 'Next Week')
  assert.match(await week.textContent(), /28 Dec 2026–3 Jan 2027/)
  await tab.getByText('Open Pre-Lock Window').waitFor()
  const drawer = tab.getByRole('dialog')
  const closeOnly = async () => {
    assert.equal(await drawer.locator('select, [role="combobox"], textarea, input').count(), 0)
    assert.deepEqual(await drawer.locator('button:not([aria-label])').allTextContents(), ['Close'])
    await action(drawer, 'Close')
  }
  for (const id of empty) {
    await action(row(id), 'View')
    await drawer.getByText('Slot Details').waitFor()
    assert.ok((await drawer.innerText()).includes(id))
    await closeOnly()
  }
  await selectAdminWeek(tab, 'This Week')
  const afternoon = row('SLT-7837')
  const setTime = time => tab.evaluate(async time => {
    const { setDemoTime } = await import('/src/lib/demoClock.ts')
    setDemoTime(time)
  }, time)
  const cutoff = Date.parse('2026-12-25T15:15:00+08:00')
  await setTime(cutoff - 1)
  await action(afternoon, 'Reassign')
  await drawer.getByText('Emergency Backup Reassignment').waitFor()
  await drawer.getByRole('combobox').waitFor()
  await drawer.getByRole('button', { name: 'Reassign Backup' }).waitFor()
  await drawer.getByRole('button', { name: 'Close', exact: true }).waitFor()
  await setTime(cutoff)
  await drawer.getByText('Slot Closure Log').waitFor()
  await closeOnly()
  await action(afternoon, 'View Log')
  await drawer.getByText('Closure Reason').waitFor()
  assert.doesNotMatch(await drawer.innerText(), /Empty Slots at Lock|Emergency Backup Reassignment/)
  await closeOnly()
}

async function reseedAndClaim(ctx, _, config) {
  const pin = Date.parse('2026-12-26T12:00:00+08:00')
  const sat = Date.parse('2026-12-19T16:44:00+08:00')
  const tab = await openTab(ctx, config, config.seed(pin), 'C01', pin)
  const panel = 'Demo Mode data and UI state controls'
  const picker = tab.getByLabel('Jump to date and time (MYT)')
  const read = () => tab.evaluate(async () => {
    const { activeDbKey } = await import('/src/data/mockDb.ts')
    return JSON.parse(localStorage.getItem(activeDbKey()))
  })
  await action(tab, panel)
  await tab.getByRole('switch').click()
  await action(tab, 'Virtual Clock')
  await picker.fill('2026-12-19T16:44')
  await action(tab, 'Apply Time')
  assert.ok((await read()).attendance.some((r) => Date.parse(r.at) > sat))
  await action(tab, 'Apply & Re-seed at Date')
  assert.equal(await tab.evaluate(() => Date.now()), sat)
  checkSeedChronology(await read(), sat)
  assert.equal((await read()).slots.slice(-6)[2].status, 'CLAIMED')
  await action(tab, panel)
  await action(tab, /Pre-Lock Claim & Drop/)
  await action(tab, 'Close demo panel')
  await tab.getByText(/Weekly roster locked/).waitFor()
  const week = tab.getByLabel('Select week')
  assert.match(await week.innerText(), /14 Dec.*20 Dec/)
  await chooseOption(week, '1')
  assert.match(await week.innerText(), /21 Dec.*27 Dec/)
  assert.equal(await tab.getByText(/Weekly roster locked/).count(), 0)
  const claim = tab.getByRole('button', { name: 'Claim Slot' })
  await claim.first().click()
  await tab.waitForFunction(() => document.body.innerText.includes('Claimed slot'))
  assert.equal(await tab.getByRole('button', { name: 'Request Drop' }).count(), 2)
  await action(tab, 'Request Drop')
  await tab.getByPlaceholder('Explain why you need to drop this duty slot...').fill('Forward step test')
  await action(tab, 'Submit Drop Request')
  await tab.getByRole('alertdialog').waitFor({ state: 'detached' })
  await action(tab, 'Virtual Clock')
  await action(tab, '+15m')
  await tab.reload()
  await tab.locator('aside nav').waitFor()
  assert.equal(await tab.evaluate(() => Date.now()), sat + 15 * 60000)
  const advanced = await read()
  assert.deepEqual(advanced.slots.slice(-6, -3).map((s) => s.status),
    ['PENDING_DROP', 'PENDING_DROP', 'CLAIMED'])
  assert.equal(advanced.slots.at(-6).dropReason, 'Forward step test')
  assert.equal(advanced.auditLogs.filter((l) => l.action === 'SLOT_CLAIMED' &&
    l.ref === advanced.slots.at(-4).id).length, 1)
  await action(tab, panel)
  await action(tab, 'Reset Demo')
  assert.equal(await tab.evaluate(() => Date.now()), pin)
  assert.deepEqual((await read()).slots, config.seed(pin).slots)
}

async function localClockPolicy(ctx, { start }, config) {
  const { emptySeed } = await server.ssrLoadModule('/src/data/mockDb.ts')
  const db = emptySeed(start)
  const tab = await openTab(ctx, config, db, 'C01', start)
  const other = await openTab(ctx, config, db, 'C01', start)
  const panel = tab.getByRole('region', { name: 'Virtual Clock controls' })
  const picker = panel.getByLabel('Jump to date and time (MYT)')
  const button = name => panel.getByRole('button', { name, exact: true })
  const toggle = async () => {
    await action(other, 'Demo Mode data and UI state controls')
    await other.getByRole('switch').click()
    await action(other, 'Close demo panel')
  }
  async function checkPolicy(demo) {
    await (demo ? button('-7d') : panel.getByText(forwardHint)).waitFor()
    assert.equal(await panel.getByText(forwardHint).count(), Number(!demo))
    for (const label of ['-7d', '-1d', '-1h', '-15m', 'Apply & Re-seed at Date'])
      assert.equal(await button(label).count(), Number(demo))
    for (const label of ['+1m', '+15m', '+1h', '+1d', 'Shift Open', 'Sun Lock'])
      assert.ok(await button(label).isEnabled())
    const status = await tab.evaluate(async () => (await import('/src/services/index.ts')).api.clock.status())
    assert.equal(status.allowRewind, demo)
    assert.equal(status.canReseed, demo)
    await picker.fill('2020-01-01T00:00')
    assert.equal(await button('Apply Time').isEnabled(), demo)
  }
  await action(tab, 'Virtual Clock')
  await checkPolicy(false)
  await action(tab, '+1m')
  await panel.getByText(/Virtual time is ahead/).waitFor()
  assert.ok(await button('Return to Real Time').isDisabled())
  assert.deepEqual(await tab.evaluate(async () => {
    const { clock } = (await import('/src/services/index.ts')).api
    const result = []
    for (const command of [
      () => clock.shift({ deltaMs: -1 }),
      () => clock.set({ now: '2020-01-01T00:00:00Z' }),
      () => clock.reset(),
    ]) result.push(await command().then(() => 200, e => e.status))
    return result
  }), [422, 422, 422])
  assert.equal(await tab.evaluate(() => Date.now()), start + 60000)

  // Keep the clock open in this tab across both toggles, including ON without a clock write.
  await toggle()
  await checkPolicy(true)
  assert.ok(await button('Return to Real Time').isEnabled())
  await action(tab, '-15m')
  assert.equal(await tab.evaluate(() => Date.now()), start - 14 * 60000)
  await toggle()
  await checkPolicy(false)
  await panel.getByText('MYT Clock', { exact: true }).waitFor()
  assert.equal(await tab.evaluate(() => Date.now()), start)
  assert.ok(await button('Return to Real Time').isDisabled())
}

async function clockPanel(ctx, { start }, config) {
  const tab = await openTab(ctx, config, config.seed(start), 'C01', start)
  const demo = 'Demo Mode data and UI state controls'
  const panel = tab.getByRole('region', { name: 'Virtual Clock controls' })
  await action(tab, demo)
  await tab.getByRole('switch').click()
  const preset = tab.getByRole('button', { name: /Stake Locked/ })
  await preset.click()
  await action(tab, 'Virtual Clock')
  await panel.waitFor()
  const initial = await tab.evaluate(() => Date.now())
  let expected = initial
  for (const [label, minutes] of [['-1h', -60], ['-15m', -15], ['+1m', 1], ['+1h', 60]]) {
    await action(tab, label)
    expected += minutes * 60000
    assert.equal(await tab.evaluate(() => Date.now()), expected)
  }
  await action(tab, 'Shift Open')
  assert.ok(await tab.evaluate(() => Date.now()) > expected)
  await action(tab, 'Sun Lock')
  const sunday = new Date(await tab.evaluate(() => Date.now()) + 8 * 3600000)
  assert.equal(sunday.getUTCDay(), 0)
  assert.equal(sunday.getUTCHours(), 0)
  await tab.keyboard.press('Escape')
  await panel.waitFor({ state: 'detached' })
  await action(tab, demo)
  assert.match(await preset.getAttribute('class'), /bg-\[#EFF6FF\]/)
  await tab.setViewportSize({ width: 360, height: 640 })
  await action(tab, 'Virtual Clock')
  await painted(tab)
  const box = await panel.boundingBox()
  assert.ok(box.x >= 0 && box.x + box.width <= 360 && box.y + box.height <= 640)
  await action(tab, 'Apply & Re-seed at Date')
  await action(tab, demo)
  assert.doesNotMatch(await preset.getAttribute('class'), /bg-\[#EFF6FF\]/)
  assert.equal(await panel.count(), 0)
  await tab.getByRole('switch').click()
  assert.equal(await tab.evaluate(() => Date.now()), start)
}

async function apiClockPanel(ctx, { start }, config) {
  const source = await openTab(ctx, config, config.seed(start), 'A01', start)
  const dashboard = await source.evaluate(async () =>
    (await import('/src/services/index.ts')).api.shared.dashboard())
  await source.close()
  const previous = { ...process.env }
  for (const enabled of [false, true]) {
    let app
    try {
      process.env.VITE_DATA_MODE = 'api'
      process.env.VITE_ENABLE_VIRTUAL_CLOCK = String(enabled)
      app = await createServer({
        cacheDir: 'node_modules/.vite-browser-api',
        optimizeDeps: { include: server.config.optimizeDeps.include },
        server: { host: '127.0.0.1', port: 5193, hmr: false },
      })
      await app.listen()
      const tab = await ctx.newPage()
      await tab.addInitScript(({ dashboard, start }) => {
        const original = window.fetch.bind(window)
        window.clockCalls = []
        window.dashboardReads = 0
        window.EventSource = class {
          constructor() { queueMicrotask(() => this.onopen?.()) }
          addEventListener() {}
          removeEventListener() {}
          close() {}
        }
        let now = start
        window.fetch = async (path, options) => {
          if (path === '/api/v3/auth/session') return Response.json(dashboard.me)
          if (path === '/api/v3/shared/dashboard') {
            window.dashboardReads++
            return Response.json({ ...dashboard, serverTime: new Date(now).toISOString() })
          }
          if (typeof path === 'string' && path.startsWith('/api/v3/clock/')) {
            window.clockCalls.push(path)
            if (window.clockCalls.length <= 2)
              return Response.json({ message: 'Clock unavailable' },
                { status: window.clockCalls.length === 1 ? 403 : 404 })
            if (window.clockCalls.length === 3) throw new Error('Clock disconnected')
            if (path.endsWith('/shift')) now += JSON.parse(options.body).deltaMs
            return Response.json({ now: new Date(now).toISOString(), isVirtual: true,
              offsetMs: 60000, allowRewind: false, canReseed: false })
          }
          return original(path, options)
        }
      }, { dashboard, start })
      await tab.goto(app.resolvedUrls.local[0])
      await tab.locator('aside nav').waitFor()
      assert.equal(await tab.getByRole('button', { name: /Demo Mode/ }).count(), 0)
      assert.equal(await tab.getByRole('button', { name: 'Virtual Clock' }).count(), Number(enabled))
      assert.deepEqual(await tab.evaluate(() => window.clockCalls), [])
      if (enabled) {
        const panel = tab.getByRole('region', { name: 'Virtual Clock controls' })
        for (const message of ['Clock unavailable', 'Clock unavailable', 'Clock disconnected']) {
          await action(tab, 'Virtual Clock')
          await panel.getByText(message).waitFor()
          await tab.keyboard.press('Escape')
          await panel.waitFor({ state: 'detached' })
          assert.equal(await tab.getByText(message).count(), 0)
          await menu(tab, 'Schedule Oversight')
        }
        await action(tab, 'Virtual Clock')
        await panel.getByText('Shift Open').waitFor()
        await panel.getByText(forwardHint).waitFor()
        for (const label of ['-7d', '-1d', '-1h', '-15m', 'Apply & Re-seed at Date'])
          assert.equal(await panel.getByRole('button', { name: label, exact: true }).count(), 0)
        assert.ok(await panel.getByText('Return to Real Time').isDisabled())
        await panel.getByLabel('Jump to date and time (MYT)').fill('2020-01-01T00:00')
        assert.ok(await panel.getByText('Apply Time').isDisabled())
        const reads = await tab.evaluate(() => window.dashboardReads)
        await action(tab, '+1m')
        await tab.waitForFunction(n => window.dashboardReads > n, reads)
        assert.equal(await tab.evaluate(() => window.clockCalls.at(-1)), '/api/v3/clock/shift')
      }
      await tab.close()
    } finally {
      for (const key of ['VITE_DATA_MODE', 'VITE_ENABLE_VIRTUAL_CLOCK']) {
        if (previous[key] === undefined) delete process.env[key]
        else process.env[key] = previous[key]
      }
      await app?.close()
    }
  }
}

async function demoTime(ctx, { visitDb, start }, config) {
  const tab = await openTab(ctx, config, visitDb, 'A01', start)
  const panel = 'Demo Mode data and UI state controls'
  await action(tab, panel)
  await tab.getByRole('switch').click()
  await action(tab, 'Virtual Clock')
  const other = await openTab(ctx, config, visitDb, 'A01', start)
  for (const page of [tab, other]) {
    await page.evaluate(async () => {
      const { api } = await import('/src/services/index.ts')
      const dashboard = api.shared.dashboard
      window.clockEvents = []
      window.clockReads = []
      window.addEventListener('apcycle-clock', () => window.clockEvents.push(Date.now()))
      api.shared.dashboard = (...args) => {
        window.clockReads.push(Date.now())
        return dashboard(...args)
      }
    })
  }
  const day = 86400000
  await action(tab, '-7d')
  for (const page of [tab, other]) {
    await page.waitForFunction((time) => window.clockEvents.includes(time) &&
      window.clockReads.includes(time), start - 7 * day)
  }
  await action(tab, '-1d')
  assert.equal(await tab.evaluate(() => Date.now()), start - 8 * day)
  await action(tab, '+1d')
  assert.equal(await tab.evaluate(() => Date.now()), start - 7 * day)
  const picker = tab.getByLabel('Jump to date and time (MYT)')
  await picker.fill('2026-12-12T23:59')
  await tab.waitForTimeout(1100)
  assert.equal(await picker.inputValue(), '2026-12-12T23:59')
  await action(tab, 'Apply Time')
  assert.equal(await tab.evaluate(() => Date.now()), Date.parse('2026-12-12T15:59:00Z'))
  await picker.fill('2026-12-22T00:01')
  await action(tab, 'Apply Time')
  await tab.reload()
  await action(tab, 'Virtual Clock')
  assert.equal(await tab.evaluate(() => Date.now()), Date.parse('2026-12-21T16:01:00Z'))
  await action(tab, 'Return to Real Time')
  assert.equal(await tab.evaluate(() => Date.now()), start)
}

async function adminProfile(ctx, { visitDb, start }, config) {
  const admin = visitDb.accounts.find((a) => a.id === 'A01')
  const blocked = visitDb.accounts.find((a) => a.id === 'C02')
  blocked.status = 'DEACTIVATED'
  const tab = await openTab(ctx, config, visitDb, admin.id, start)
  await menu(tab, 'Accounts & Moderation')
  await action(tab, 'View ' + blocked.name)
  await tab.getByRole('heading', { name: blocked.name }).waitFor()
  assert.equal(await tab.getByRole('button', { name: 'Edit Profile' }).count(), 0)
  await action(tab, 'Back to Accounts & Moderation')
  await action(tab, 'View ' + admin.name)
  const dialog = tab.getByRole('dialog', { name: 'Edit Profile' })
  const field = dialog.getByRole('textbox', { name: 'Full Name' })
  const save = dialog.getByRole('button', { name: 'Save Changes' })
  await action(tab, 'Edit Profile')
  await dialog.getByText(admin.email).waitFor()
  await dialog.getByText(admin.accountCode).waitFor()
  assert.equal(await field.inputValue(), admin.name)
  assert.ok(await save.isDisabled())
  await field.fill('   ')
  assert.ok(await save.isDisabled())
  await field.fill('Draft')
  await tab.setViewportSize({ width: 390, height: 844 })
  assert.ok(await dialog.evaluate((el) => el.scrollWidth <= innerWidth))
  await action(tab, 'Cancel')
  await tab.setViewportSize({ width: 1366, height: 850 })
  await action(tab, 'Edit Profile')
  assert.equal(await field.inputValue(), admin.name)
  await field.fill('Draft')
  await tab.evaluate(async (expectedName) => {
    const { api } = await import('/src/services/index.ts')
    await api.admin.updateProfile({ id: 'A01', name: 'Concurrent Edit', expectedName })
  }, admin.name)
  await dialog.getByText(/The name changed/).waitFor()
  assert.ok(await save.isDisabled())
  await action(tab, 'Cancel')
  await action(tab, 'Edit Profile')
  const name = 'Sarah Tan Lee'
  await field.fill(name)
  const originalDocument = await tab.evaluateHandle(() => document)
  await save.click()
  await dialog.waitFor({ state: 'hidden' })
  const accountMenu = tab.getByRole('button', { name: 'Account menu' })
  assert.equal(await accountMenu.locator('strong').innerText(), name)
  assert.ok(await tab.evaluate((original) => document === original, originalDocument))
  await accountMenu.click()
  await tab.getByRole('menu').getByText(name, { exact: true }).first().waitFor()
  await accountMenu.click()
  await tab.getByRole('heading', { name, exact: true }).waitFor()
  const audit = await tab.evaluate((key) => JSON.parse(localStorage.getItem(key)).auditLogs
    .find((row) => row.action === 'ADMIN_PROFILE_UPDATED'), config.key)
  assert.equal(audit.detail, 'Name changed from "Concurrent Edit" to "Sarah Tan Lee"')
  await tab.reload()
  await accountMenu.getByText(name, { exact: true }).waitFor()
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

async function queueCooldowns(ctx, { visitDb, booking, start }, config) {
  const ny = await config.newTimezoneContext('America/New_York')
  try {
    for (const context of [ctx, ny]) {
      const seed = structuredClone(visitDb)
      seed.bookings = []
      const guest = seed.tickets[0]
      Object.assign(guest, {
        visitor: 'G-' + randomUUID(), donorUserId: null, visitorType: 'NORMAL_GUEST',
        bookingId: undefined, entrySource: 'QR_WALK_IN', status: 'EVICTED',
        skips: 1, deadline: null, remaining: 60000, ticketCode: 'Q001', number: 'Q001',
        cooldownUntil: new Date(start + 300000).toISOString(),
      })
      seed.tickets.push({ ...guest, id: randomUUID(), visitor: booking.visitor,
        donorUserId: booking.visitor, visitorType: 'NORMAL_REGISTERED', skips: 2, number: 'Q002', ticketCode: 'Q002' })
      const tab = await openTab(context, config, seed, null, start)
      await tab.evaluate(async ({ seed, start }) => {
        const { saveDemoDb } = await import('/src/data/mockDb.ts')
        const { setDemoTime } = await import('/src/lib/demoClock.ts')
        saveDemoDb(seed, () => setDemoTime(start))
      }, { seed, start })
      await action(tab, /Join as a Guest/i)
      await action(tab, 'Dismiss')
      const timer = page => page.locator('main').getByText('05:00', { exact: true })
      await timer(tab).waitFor()
      await tab.reload()
      await timer(tab).waitFor()
      const campus = await openTab(context, config, seed, booking.visitor, start)
      await menu(campus, 'Live Queue')
      await campus.getByText(/Evicted after 2\/2 skips/).waitFor()
      await timer(campus).waitFor()
      await tab.evaluate(async () => (await import('/src/lib/demoClock.ts')).advanceDemoClock(1000))
      for (const page of [tab, campus])
        await page.locator('main').getByText('04:59', { exact: true }).waitFor()

      // Hold the response across paints so the old ticket must render with the new clock.
      await tab.evaluate(async path => {
        const { api } = await import(path)
        const { advanceDemoClock } = await import('/src/lib/demoClock.ts')
        const read = api.guest.ticket
        const pending = new Promise(resolve => { window.releaseRead = resolve })
        api.guest.ticket = async () => {
          await pending
          return read()
        }
        window.oversized = []
        new MutationObserver(() => {
          for (const node of document.querySelectorAll('main .tabular-nums')) {
            const match = node.textContent.match(/^(\d+):\s*(\d+)$/)
            if (match && Number(match[1]) * 60 + Number(match[2]) > 300)
              window.oversized.push(node.textContent)
          }
        }).observe(document.body, { subtree: true, characterData: true, childList: true })
        advanceDemoClock(-8 * 86400000)
      }, serviceModule)
      await tab.getByText('Time unavailable', { exact: true }).waitFor()
      await painted(tab)
      await tab.evaluate(() => window.releaseRead())
      await tab.getByText('Your visit has ended.').waitFor()
      assert.deepEqual(await tab.evaluate(() => window.oversized), [])
      await campus.getByText(/Evicted after 2\/2 skips/).waitFor({ state: 'hidden' })
      await campus.close()
      for (const reset of ['reseed', 'reset']) {
        await tab.evaluate(async ({ seed, start }) => {
          const { saveDemoDb } = await import('/src/data/mockDb.ts')
          const { setDemoTime } = await import('/src/lib/demoClock.ts')
          saveDemoDb(seed, () => setDemoTime(start))
        }, { seed, start })
        await timer(tab).waitFor()
        await tab.evaluate(async ({ reset, start }) => {
          if (reset === 'reseed') (await import('/src/data/demoScenarios.ts')).reseedDemoAt(start)
          else (await import('/src/data/mockDb.ts')).resetDemoDb()
        }, { reset, start })
        await tab.getByText('Your visit has ended.').waitFor()
      }
      await tab.close()
    }
  } finally {
    await ny.close()
  }
}

async function terminalPopups(ctx, { visitDb, booking, serving, start }, config) {
  for (const guest of [false, true]) {
    const seed = structuredClone(visitDb)
    const t = seed.tickets[0]
    if (guest) {
      seed.bookings = []
      Object.assign(t, {
        visitor: 'G-' + randomUUID(),
        visitorType: 'NORMAL_GUEST',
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
      const candidates = drawer.getByRole('combobox')
      const choices = await candidates.count() ? await candidateLabels(candidates) : []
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
  assert.equal(header, 'Log ID,Time (MYT),ISO Timestamp,Actor,Action,Ref,Detail')
  assert.ok(entries.length > 0)
  assert.match(auditCsv, /Cardboard \/ paper box/)
  assert.doesNotMatch(auditCsv, /CARDBOARD_PAPER_BOX|INITIAL_STAKE|COLLECTOR_DEPOSIT_STAKE/)
  assert.equal(entries.length, finalDb.auditLogs.length)
  const expectedLogs = [...finalDb.auditLogs].sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || b.id.localeCompare(a.id))
  const csvLabels = {
    'COL-15': 'Item Rejected', 'COL-16': 'Walk-In Logged',
    ECO_POINTS_AWARDED: 'Eco Points Awarded', OPS_POINTS_AWARDED: 'Ops Points Awarded',
    COMPLIANCE_UPDATED: 'Compliance Updated', WEIGHT_RECORDED: 'Weight Recorded',
    SLA_EVALUATED: 'SLA Evaluated', NO_STORAGE: 'No Storage',
    CARDBOARD_PAPER_BOX: 'Cardboard / paper box', INITIAL_STAKE: 'Initial Stake',
  }
  for (const [i, log] of expectedLogs.entries()) {
    assert.ok(entries[i].startsWith('"' + String(log.id ?? '') + '",'), 'Audit CSV missing Log ID at row ' + (i + 2))
    const display = value => value.split(' · ').map(part => finalDb.accounts.find(a => a.id === part)?.accountCode ?? part).join(' · ')
    const actionLabel = csvLabels[log.action] ?? log.action.split('_').map(word => word[0] + word.slice(1).toLowerCase()).join(' ')
    const detail = display(log.detail).split(' · ').map(part => csvLabels[part] ?? part).join(' · ')
    const suffix = [actionLabel, display(log.ref), detail]
      .map((v) => '"' + String(v ?? '').replace(/"/g, '""') + '"')
      .join(',')
    assert.ok(entries[i].endsWith(',' + suffix), 'Audit CSV mismatch at row ' + (i + 2) + ': ' + entries[i] + ' expected ' + suffix)
  }
  console.log('Audit Logs CSV verified:', entries.length, 'rows')

  await menu(tab, 'Environmental Impact')
  await tab.getByText('Yearly (2026) · Live Totals').waitFor()
  const screen = await tab.locator('main').innerText()
  assert.equal(
    await tab.getByRole('button', { name: /Export CSV/i }).count(),
    0,
    'Environmental Impact must be PDF-only and must not expose Export CSV',
  )
  const range = '01 Jan – 31 Dec 2026 (MYT)'
  assert.ok(screen.includes(range))
  const compact = screen.replace(/\s+/g, ' ')
  assert.match(compact, /Total Diverted Mass 1\.00 kg/)
  assert.match(compact, /Estimated CO₂ Saved 1\.39 kg/)
  assert.match(compact, /Finalized \/ Hazardous 1 0 hazardous/)
  const materials = ['Metals', 'PCB', 'Plastics', 'Batteries', 'Other']
  for (const label of materials) {
    assert.match(compact, new RegExp(label + '\\s+0[.]20 kg'))
  }
  console.log(
    'NEW-05 screen (PDF-only):',
    range,
    '1 item, 1.00 kg, 1.39 kg CO2, five materials 0.20 kg each, no CSV export',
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
  async function inspectExports(targetTab = tab) {
    const controls = await targetTab
      .locator('button,a,[role=button],[role=menuitem],option,[download]')
      .evaluateAll((nodes) =>
        nodes.map((el) =>
          [
            el.textContent,
            ...['title', 'aria-label', 'download', 'href'].map((k) => el.getAttribute(k)),
          ]
            .join(' ')
            .trim(),
        ),
      )
    for (const control of controls) {
      if (/\b(csv|html?|png|xlsx?)\b/i.test(control)) formats.add(control)
    }
  }

  // Transfer selected Yearly (2026) period from Environmental Impact to Reports & Export
  await action(tab, 'Open Reports & PDF')
  await tab.getByText('Yearly (2026) · Live Summary').waitFor()
  await inspectExports()
  const period = await tab.getByText('Date Range (MYT)', { exact: true }).locator('../..').innerText()
  check(
    /2026-01-01\s*→\s*2026-12-31/.test(period) && !/18 Dec|2026-12-18/.test(period),
    'Yearly selector: ' + period,
  )
  const pageText = await tab.locator('main').innerText()
  check(!/State Catalog|RPT-0064|412\.5/.test(pageText), 'ReportsPage leaked prototype catalog or fake history')

  await action(tab, 'Preview A4 PDF')
  await tab.getByRole('heading', { name: 'Sustainability Export' }).waitFor()
  await inspectExports()
  console.log('NEW-05 non-PDF controls:', [...formats])
  check(![...formats].some((s) => /\bcsv\b/i.test(s)), 'ReportsPage exposes CSV')
  check(!formats.size, 'PDF-only violation: ' + [...formats].join(', '))

  // Helper to run print + extract per-page PDF text via pdfplumber
  const { execFileSync } = await import('node:child_process')
  async function printAndExtractPdf(targetTab) {
    await targetTab.evaluate(() => {
      delete document.documentElement.dataset.printed
      window.print = () => {
        window.matchMedia('print').addEventListener(
          'change',
          () => {
            const sheetEl = document.querySelector('.apc-print-report')
            document.documentElement.dataset.printed = sheetEl ? sheetEl.innerText : ''
          },
          { once: true },
        )
      }
    })
    await action(targetTab, 'Print PDF')
    await targetTab.emulateMedia({ media: 'print' })
    await targetTab.waitForFunction(() => document.documentElement.dataset.printed !== undefined)
    const printed = await targetTab.evaluate(() => document.documentElement.dataset.printed)
    assert.ok(printed, 'Print control did not invoke window.print')
    const pdf = await targetTab.pdf({ format: 'A4', printBackground: true })
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-')
    const rawJson = execFileSync(
      process.env.PYTHON || 'python',
      [
        '-c',
        [
          'import sys, io, json, pdfplumber',
          'with pdfplumber.open(io.BytesIO(sys.stdin.buffer.read())) as pdf:',
          '    pages = ["".join(c["text"] for c in p.chars) for p in pdf.pages]',
          '    sys.stdout.buffer.write(json.dumps(pages).encode("utf-8"))',
        ].join('\n'),
      ],
      { input: pdf, encoding: 'utf8' },
    )
    const pages = JSON.parse(rawJson)
    return { printed, pages, extracted: pages.join('\n') }
  }

  const singleRun = await printAndExtractPdf(tab)
  const text = singleRun.printed.replace(/\s+/g, ' ')
  console.log('NEW-05 print (1-item):', text.slice(0, 550))
  console.log('NEW-05 PDF pages (1-item):', singleRun.pages.length)
  check(singleRun.pages.length === 1, '1-item A4 PDF must fit cleanly on 1 page, got ' + singleRun.pages.length)
  check(!/\b1\s*\/\s*1\b/.test(singleRun.extracted), 'PDF must not contain hardcoded 1 / 1 counter')
  const sheet = singleRun.extracted.split(/Sustainability\s*Export/i)
  const pdfText = singleRun.extracted.normalize('NFKC').replace(/\s+/g, '')
  check(
    !/Reports&Export|StateCatalog|GenerateNewExport|ExportHistory|PrintableA4Preview|PrintPDF|HTML|PNG|CSV/i.test(
      pdfText,
    ),
    'PDF contains background page or toolbar text',
  )
  check(sheet.length === 2, 'PDF must contain exactly one Sustainability Export')
  check(!/18\s*Dec|2026-12-18/i.test(singleRun.extracted), 'PDF contains stale December cutoff')

  for (const [source, content] of [
    ['print', text],
    ['PDF', sheet[1] ?? ''],
  ]) {
    const s = content.normalize('NFKC').replace(/\s+/g, '')
    const expect = (condition, label) => check(condition, source + ': ' + label)
    expect(s.includes('01Jan2026–31Dec2026') && !s.includes('18Dec'), 'MYT range')
    expect(s.includes('(MYT)'), 'MYT label')
    expect(s.includes('TotalDiverted1.00kg'), '2-decimal total diverted 1.00 kg')
    expect(s.includes('CO2eSaved1.39kgCO2'), '2-decimal CO2e 1.39 kg CO2')
    expect(s.includes('FinalizedItems1'), 'finalized items 1')
    expect(s.includes('HazardousItems0'), 'hazardous items 0')
    expect(s.includes('REUSED0·0.00kg'), 'REUSED 0 · 0.00 kg')
    expect(s.includes('RECYCLED1·1.00kg'), 'RECYCLED 1 · 1.00 kg')
    expect(s.includes('%ofRecycledkg(1.00kg)'), 'Recycled kg denominator label')
    for (const name of materials) {
      expect(s.includes(name + '0.20kg20.0%'), name + ' 0.20 kg 20.0%')
    }
  }

  // Full-seed 2026 Section 4 PDF Acceptance Oracle in non-MYT timezone (America/New_York)
  const oracleClock = Date.parse('2026-12-26T12:00:00+08:00')
  const oracleDb = config.seed(oracleClock)
  const nyCtx = await config.newTimezoneContext('America/New_York')
  try {
    const nyTab = await openTab(nyCtx, config, oracleDb, 'A01', oracleClock)
    await menu(nyTab, 'Reports & Export')
    await nyTab.getByText('Yearly (2026) · Live Summary').waitFor()
    await action(nyTab, 'Preview A4 PDF')
    await nyTab.getByRole('heading', { name: 'Sustainability Export' }).waitFor()
    const oracleRun = await printAndExtractPdf(nyTab)
    console.log('NEW-05 Oracle PDF pages (America/New_York):', oracleRun.pages.length)
    console.log('NEW-05 Oracle PDF text:', oracleRun.extracted.replace(/\s+/g, ' ').slice(0, 1400))
    check(
      oracleRun.pages.length === 1,
      'Oracle full-seed 2026 A4 PDF must fit cleanly on 1 page without orphan footer, got ' +
        oracleRun.pages.length,
    )
    const os = oracleRun.extracted.normalize('NFKC').replace(/\s+/g, '')
    const expectOracle = (cond, label) => check(cond, 'Oracle PDF: ' + label)
    expectOracle(os.includes('26Dec2026,12:00MYT'), 'strict MYT timestamp (12:00 MYT in America/New_York)')
    expectOracle(!os.includes('23:00'), 'no local NY hour leak (23:00)')
    expectOracle(!/\b1\s*\/\s*1\b/.test(oracleRun.extracted), 'no hardcoded 1 / 1 page counter')
    expectOracle(os.includes('TotalDiverted30.66kg') && !os.includes('30.7kg'), '30.66 kg exact 2 decimals')
    expectOracle(os.includes('CO2eSaved42.62kgCO2'), '42.62 kg CO2')
    expectOracle(os.includes('FinalizedItems9'), '9 finalized items')
    expectOracle(os.includes('HazardousItems1'), '1 hazardous item')
    expectOracle(os.includes('REUSED5·5.66kg'), 'REUSED 5 · 5.66 kg')
    expectOracle(os.includes('DirectReuse2·1.31kg'), 'Direct Reuse 2 · 1.31 kg')
    expectOracle(os.includes('Repaired3·4.35kg'), 'Repaired 3 · 4.35 kg')
    expectOracle(os.includes('RECYCLED4·25.00kg'), 'RECYCLED 4 · 25.00 kg (RB-005 excluded)')
    expectOracle(os.includes('%ofRecycledkg(25.00kg)'), '% of Recycled kg denominator')
    for (const [m, w, pct] of [
      ['Metals', '13.10', '52.4%'],
      ['Plastics', '4.10', '16.4%'],
      ['PCB', '3.00', '12.0%'],
      ['Batteries', '3.10', '12.4%'],
      ['Other', '1.70', '6.8%'],
    ]) {
      expectOracle(os.includes(`${m}${w}kg${pct}`), `${m} ${w} kg ${pct}`)
    }
    for (const [cat, cnt, w] of [
      ['Laptop', '3', '4.35'],
      ['Phone/Tablet', '1', '0.46'],
      ['Battery/Powerbank', '1', '5.60'],
      ['Charger/Cable', '0', '0.00'],
      ['Audio/Accessory', '0', '0.00'],
      ['Peripheral', '1', '0.85'],
      ['Monitor', '1', '4.20'],
      ['Desktop', '2', '15.20'],
      ['E-Waste/Metal', '0', '0.00'],
    ]) {
      expectOracle(os.includes(`${cat}${cnt}${w}kg`), `Category ${cat} ${cnt} / ${w} kg`)
    }
    for (const [sz, cnt, w] of [
      ['Small≤10×10cm', '0', '0.00'],
      ['Medium≤30×30cm', '2', '1.31'],
      ['Large>30×30cm', '7', '29.35'],
    ]) {
      expectOracle(os.includes(`${sz}${cnt}${w}kg`), `Size ${sz} ${cnt} / ${w} kg`)
    }
    for (const mon of ['Jan2026', 'Jun2026', 'Jul2026', 'Nov2026', 'Dec2026']) {
      expectOracle(os.includes(mon), `Yearly trend includes ${mon} (no 6-item truncation)`)
    }
    await nyTab.emulateMedia({ media: 'screen' })
    await action(nyTab, 'Close printable report preview')
    const historyCount = () => nyTab.evaluate((key) =>
      JSON.parse(localStorage.getItem(key)).reportExports.length, config.key)
    assert.equal(await historyCount(), 1)
    await nyTab.evaluate(async (path) => {
      const { api } = await import(path)
      const create = api.admin.createReportExport
      window.print = () => {}
      // Exercise a real 422, then hold the retry open until the disabled state is checked.
      api.admin.createReportExport = (input) => {
        api.admin.createReportExport = async (next) => {
          await new Promise((resolve) => { window.releaseExport = resolve })
          api.admin.createReportExport = create
          return create(next)
        }
        return create({ ...input, dateEnd: 'bad' })
      }
    }, serviceModule)
    await action(nyTab, 'Print / Save PDF')
    await nyTab.getByText(/Failed to save PDF export/).waitFor()
    assert.equal(await historyCount(), 1)
    await action(nyTab, 'Retry')
    const trigger = nyTab.getByRole('button', { name: 'Print / Save PDF' })
    assert.ok(await trigger.isDisabled())
    await trigger.evaluate((button) => button.click())
    await nyTab.evaluate(() => window.releaseExport())
    await nyTab.waitForFunction((key) => JSON.parse(localStorage.getItem(key)).reportExports.length === 2, config.key)
    await nyTab.evaluate(async ({ path, key }) => {
      const { api } = await import(path)
      for (let i = 0; i < 3; i++)
        await api.admin.createReportExport({ period: 'YEARLY', dateStart: '2026-01-01', dateEnd: '2026-12-31' })
      await api.admin.createReportExport({ period: 'MONTHLY', dateStart: '2026-12-01', dateEnd: '2026-12-31' })
      const db = JSON.parse(localStorage.getItem(key))
      db.items = db.items.filter((item) => item.status !== 'REUSED')
      localStorage.setItem(key, JSON.stringify(db))
    }, { key: config.key, path: serviceModule })
    await nyTab.clock.setFixedTime(new Date(oracleClock + 3600000))
    await nyTab.reload()
    await menu(nyTab, 'Reports & Export')
    await nyTab.getByText('25.00 kg', { exact: true }).first().waitFor()
    await action(nyTab, 'View Report History')
    await nyTab.getByText('Export History (6 total)').waitFor()
    await action(nyTab, 'Refresh export history')
    const search = nyTab.getByRole('searchbox', { name: 'Search export history' })
    await search.fill(oracleDb.accounts.find((account) => account.id === 'A01').name)
    await nyTab.getByText('Showing 1–4 of 6 exports').waitFor()
    await search.fill('yearly')
    await action(nyTab, 'Next page')
    await nyTab.getByText('Showing 5–5 of 5 exports').waitFor()
    await nyTab.getByText('RPT-0001', { exact: true }).waitFor()
    await action(nyTab, 'View Charts')
    await nyTab.getByText('Read-only · RPT-0001').waitFor()
    await nyTab.getByText('30.66 kg', { exact: true }).first().waitFor()
    const historicalRun = await printAndExtractPdf(nyTab)
    assert.equal(historicalRun.extracted, oracleRun.extracted)
    await nyTab.emulateMedia({ media: 'screen' })
    await action(nyTab, 'Back to Export History')
    await nyTab.getByText('Showing 5–5 of 5 exports').waitFor()
    await nyTab.evaluate(() => {
      window.print = () => { window.savedSheet = document.querySelector('.apc-print-report').textContent }
    })
    await action(nyTab, 'Print PDF report')
    const savedSheet = await nyTab.evaluate(() => window.savedSheet)
    assert.match(savedSheet, /30\.66 kg/)
    assert.match(savedSheet, /26 Dec 2026, 12:00 MYT/)
    assert.equal(await historyCount(), 6)
    await nyTab.setViewportSize({ width: 390, height: 844 })
    await search.fill('RPT-0001')
    assert.equal(await nyTab.locator('tbody tr').first().evaluate((row) => getComputedStyle(row).display), 'grid')
    assert.ok(await nyTab.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await nyTab.close()
  } finally {
    await nyCtx.close()
  }

  console.log('NEW-05 discrepancies:', failures)
  assert.deepEqual(failures, [], 'ReportsPage PDF-only & Oracle parity')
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

async function uiCrossRoleParity(ctx, { visitDb, start }, config) {
  // Issues 1 & 3: Claimed parity across Collector & Admin + Drop Reason visibility & privacy
  const mondayMs = Date.parse('2026-12-21T09:00:00+08:00')
  const parityDb = config.seed(mondayMs)
  const nextWeekStart = Date.parse('2026-12-28T00:00:00+08:00')
  const nextWeekSlots = parityDb.slots.filter((s) => Date.parse(s.week) === nextWeekStart)
  const dropReasonText = 'Attending mandatory FYP viva defense in Block E at 09:30'
  Object.assign(nextWeekSlots[0], { status: 'CLAIMED', collectorId: 'C01' })
  delete nextWeekSlots[0].dropReason
  Object.assign(nextWeekSlots[1], { status: 'CLAIMED', collectorId: 'C02' })
  delete nextWeekSlots[1].dropReason
  Object.assign(nextWeekSlots[2], {
    status: 'PENDING_DROP',
    collectorId: 'C02',
    dropReason: dropReasonText,
  })

  const collectorSchedule = await openTab(ctx, config, parityDb, 'C01', mondayMs)
  await menu(collectorSchedule, 'Duty Schedule')
  await chooseOption(collectorSchedule.getByRole('combobox', { name: 'Select week' }), '1')
  const cOwnRow = collectorSchedule.getByRole('row').filter({ hasText: nextWeekSlots[0].id })
  const cOtherRow = collectorSchedule.getByRole('row').filter({ hasText: nextWeekSlots[1].id })
  await cOwnRow.getByText('Claimed', { exact: true }).waitFor()
  await cOtherRow.getByText('Claimed', { exact: true }).waitFor()
  assert.equal(await collectorSchedule.getByText('Claimed (You)', { exact: true }).count(), 0)
  assert.equal(await collectorSchedule.getByText('Staffed', { exact: true }).count(), 0)
  await collectorSchedule.close()

  const adminSchedule = await openTab(ctx, config, parityDb, 'A01', mondayMs)
  await menu(adminSchedule, 'Schedule Oversight')
  await selectAdminWeek(adminSchedule, 'Next Week')
  const aOwnRow = adminSchedule.getByRole('row').filter({ hasText: nextWeekSlots[0].id })
  const aOtherRow = adminSchedule.getByRole('row').filter({ hasText: nextWeekSlots[1].id })
  await aOwnRow.getByText('Claimed', { exact: true }).waitFor()
  await aOtherRow.getByText('Claimed', { exact: true }).waitFor()
  await adminSchedule
    .getByRole('row')
    .filter({ hasText: nextWeekSlots[2].id })
    .getByRole('button', { name: 'Review Drop' })
    .click()
  const reviewDrawer = adminSchedule.getByRole('dialog')
  await reviewDrawer.getByText('Drop Reason', { exact: true }).waitFor()
  await reviewDrawer.getByText(dropReasonText, { exact: true }).waitFor()
  await adminSchedule.close()

  const campusUserId = parityDb.accounts.find((a) => a.role === 'CAMPUS_USER').id
  const campusTab = await openTab(ctx, config, parityDb, campusUserId, mondayMs)
  const campusPayload = await campusTab.evaluate(async (path) => {
    const { api } = await import(path)
    return api.shared.dashboard()
  }, serviceModule)
  assert.ok(campusPayload.slots.every((s) => !('dropReason' in s)))
  assert.ok(!(await campusTab.locator('body').innerText()).includes(dropReasonText))
  await campusTab.evaluate((key) => localStorage.removeItem(key), config.key)
  await campusTab.close()

  // Issues 2 & 4: Print Tag preview/@media print + 3-part fixed Submit Handover modal
  const tagDb = structuredClone(visitDb)
  const baseSlot = tagDb.slots.find((s) => s.status === 'OPEN') ?? tagDb.slots[0]
  const activeTicket = tagDb.tickets.find((t) => t.slotId === baseSlot.id && t.status === 'SERVING')
    ?? tagDb.tickets.find((t) => t.slotId === baseSlot.id)
  if (activeTicket) activeTicket.status = 'SERVING'
  const ticketId = activeTicket?.id ?? 'TKT-PARITY-01'
  const baseItem = tagDb.items[0] ?? config.seed(start).items[0]
  const cleanItemBase = {
    ...structuredClone(baseItem),
    handoverId: null,
    ownerTechId: null,
    batchId: null,
    outcome: null,
    activeRepairTrack: null,
    tracks: [],
    initialWeightKg: null,
    actualWeightKg: null,
    slaDueAt: null,
    dataWipeStatus: 'PENDING',
    slaEvaluated: false,
    slaOutcome: null,
    disposedAt: null,
    settledEcoPoints: 0,
    settledRewardPoints: 0,
    settledOpsPoints: 0,
  }
  const receivedItems = [
    {
      ...structuredClone(cleanItemBase),
      id: 'APC-900101',
      ticketId,
      collectorId: 'C01',
      category: 'BATTERY_POWERBANK',
      sizeTier: 'SMALL',
      model: 'Anker PowerCore 20000',
      isHazardous: true,
      dataWipeStatus: 'EXEMPT',
      status: 'RECEIVED',
    },
    {
      ...structuredClone(cleanItemBase),
      id: 'APC-900102',
      ticketId,
      collectorId: 'C01',
      category: 'LAPTOP',
      sizeTier: 'LARGE',
      model: 'ThinkPad T14 Gen 2',
      isHazardous: false,
      status: 'RECEIVED',
    },
    ...Array.from({ length: 4 }, (_, idx) => ({
      ...structuredClone(cleanItemBase),
      id: `APC-90010${idx + 3}`,
      ticketId,
      collectorId: 'C01',
      category: 'PERIPHERAL',
      sizeTier: 'MEDIUM',
      model: `Logitech Mouse ${idx + 1}`,
      isHazardous: false,
      status: 'RECEIVED',
    })),
  ]
  tagDb.items = receivedItems

  const verifyPrintTag = async (tab, expected) => {
    const root = tab.locator('#apcycle-print-tag-root')
    await root.waitFor()
    const check = await tab.evaluate(() => {
      const rootEl = document.getElementById('apcycle-print-tag-root')
      const cardEl = rootEl?.querySelector('.apc-print-label')
      const hasQr = Boolean(
        cardEl?.querySelector('canvas, img, svg[width="120"], svg[data-qr]') ||
          Array.from(cardEl?.querySelectorAll('svg') ?? []).some(
            (svg) => svg.getBoundingClientRect().width > 24,
          ),
      )
      return {
        isBodyChild: rootEl?.parentElement === document.body,
        text: cardEl?.innerText ?? '',
        hasQr,
        rect: cardEl?.getBoundingClientRect() ?? null,
      }
    })
    assert.equal(check.isBodyChild, true, '#apcycle-print-tag-root must be direct child of body')
    assert.equal(check.hasQr, false, 'Plain-text tag must contain zero QR elements')
    assert.doesNotMatch(check.text, /\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2} (?:Jan|Dec) \d{4}\b/)
    assert.ok(check.rect && check.rect.width > 150 && check.rect.height > 150)
    for (const token of expected) {
      assert.ok(
        check.text.toLowerCase().includes(token.toLowerCase()),
        `Missing tag token: ${token} in ${JSON.stringify(check.text)}`,
      )
    }

    await tab.emulateMedia({ media: 'print' })
    const printCheck = await tab.evaluate(() => {
      const rootEl = document.getElementById('apcycle-print-tag-root')
      const cardEl = rootEl?.querySelector('.apc-print-label')
      const appEl = document.getElementById('root')
      const noPrintEl = rootEl?.querySelector('.apcycle-no-print')
      const idEl = Array.from(cardEl?.querySelectorAll('div, dd') ?? []).find((el) =>
        el.textContent?.includes('APC-'),
      )
      return {
        appDisplay: appEl ? getComputedStyle(appEl).display : '',
        noPrintDisplay: noPrintEl ? getComputedStyle(noPrintEl).display : '',
        cardVis: cardEl ? getComputedStyle(cardEl).visibility : '',
        idVis: idEl ? getComputedStyle(idEl).visibility : '',
        cardRect: cardEl?.getBoundingClientRect() ?? null,
      }
    })
    assert.equal(printCheck.appDisplay, 'none')
    assert.equal(printCheck.noPrintDisplay, 'none')
    assert.equal(printCheck.cardVis, 'visible')
    assert.equal(printCheck.idVis, 'visible')
    assert.ok(printCheck.cardRect && printCheck.cardRect.width > 150 && printCheck.cardRect.height > 150)
    await tab.emulateMedia({ media: 'screen' })
    await action(tab, 'Close tag preview')
    await root.waitFor({ state: 'hidden' })
  }

  const colTab = await openTab(ctx, config, tagDb, 'C01', start + 60000)
  await colTab.setViewportSize({ width: 1280, height: 800 })
  await menu(colTab, 'Live Booth & Queue')
  await action(colTab, 'Continue Collection')
  await colTab.getByRole('button', { name: 'Print Tag', exact: true }).first().click()
  await verifyPrintTag(colTab, ['APC-900101', 'Battery / Powerbank', 'Small', 'Fireproof Box'])

  await menu(colTab, 'Collected Items')
  const secondRow = colTab
    .getByText('APC-900102', { exact: true })
    .locator('xpath=ancestor::div[.//button[@aria-label="Print Tag"]][1]')
  await secondRow.getByRole('button', { name: 'Print Tag', exact: true }).click()
  await verifyPrintTag(colTab, ['APC-900102', 'Laptop', 'Large', 'Normal Box'])

  // Open Submit Handover modal on Desktop (1280x800) and verify fixed dimensions
  await colTab.getByRole('button', { name: /^Submit Handover/ }).click()
  const handoverModal = colTab.getByRole('alertdialog')
  await handoverModal.waitFor()
  await handoverModal.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)))

  const assertHandoverStable = async (vpHeight) => {
    const initial = await handoverModal.boundingBox()
    assert.ok(initial && initial.height > 400 && initial.height <= vpHeight)
    const boxOrder = await handoverModal.locator('details summary').allInnerTexts()
    assert.ok(boxOrder[0].includes('Fireproof Box') && boxOrder[1].includes('Normal Box'))
    await handoverModal.locator('details summary').first().click()
    await handoverModal.locator('details summary').nth(1).click()
    const afterCollapse = await handoverModal.boundingBox()
    assert.ok(Math.abs(afterCollapse.height - initial.height) <= 1)
    assert.ok(Math.abs(afterCollapse.width - initial.width) <= 1)
    await handoverModal.getByPlaceholder('Search items inside boxes...').fill('ThinkPad')
    const afterFilter = await handoverModal.boundingBox()
    assert.ok(Math.abs(afterFilter.height - initial.height) <= 1)
    await handoverModal.getByPlaceholder('Search items inside boxes...').fill('')
    await handoverModal.locator('details summary').first().click()
    await handoverModal.locator('details summary').nth(1).click()
    const cbBox = await handoverModal.getByRole('checkbox').boundingBox()
    const submitBox = await handoverModal.getByRole('button', { name: /^Submit Handover/ }).boundingBox()
    assert.ok(cbBox && cbBox.y >= 0 && cbBox.y + cbBox.height <= vpHeight)
    assert.ok(submitBox && submitBox.y >= 0 && submitBox.y + submitBox.height <= vpHeight)
  }

  await assertHandoverStable(800)

  // Verify on Mobile (390x844) without clipping or squishing
  await colTab.setViewportSize({ width: 390, height: 844 })
  await painted(colTab)
  await assertHandoverStable(844)
  const mobileHeader = await handoverModal.evaluate((el) => {
    const box = el.getBoundingClientRect()
    const header = el.firstElementChild
    const pills = Array.from(header?.querySelectorAll('span') ?? []).filter((s) =>
      /Fireproof Box|Normal Box/.test(s.textContent ?? ''),
    )
    return {
      fitsWidth: box.width <= 390 && header.scrollWidth <= header.clientWidth + 1,
      pillsInBounds:
        pills.length === 2 &&
        pills.every((p) => {
          const r = p.getBoundingClientRect()
          return r.left >= box.left && r.right <= box.right && r.height >= 20
        }),
    }
  })
  assert.equal(mobileHeader.fitsWidth, true)
  assert.equal(mobileHeader.pillsInBounds, true)
  await handoverModal.getByRole('checkbox').check()
  await handoverModal.getByRole('button', { name: /^Submit Handover/ }).click()
  await handoverModal.waitFor({ state: 'hidden' })
  await colTab.close()
}
