import { createServer } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const server = await createServer({ server: { host: '127.0.0.1', port: 5189 } })
await server.listen()
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || 'chrome',
  headless: true,
})
try {
  const errors = []
  const page = await browser.newPage({ viewport: { width: 1366, height: 850 } })
  page.setDefaultTimeout(6500)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 160))
  })
  await page.clock.setFixedTime(new Date('2026-12-20T10:00:00+08:00'))
  page.on('dialog', async (d) => {
    errors.push(d.message())
    await d.dismiss()
  })
  await page.goto(server.resolvedUrls.local[0])
  const click = async (s) => page.getByText(s, { exact: true }).first().click()
  await page.waitForTimeout(1000)
  await page
    .getByText(/^(log in|sign in|login)$/i)
    .first()
    .click()
  await click('Campus User')
  const navTo = (n) => page.locator('aside nav').getByText(n, { exact: true }).click()
  const switchTo = async (n) => {
    await page.locator('header [aria-expanded]').click()
    await click(n)
    await page.waitForTimeout(300)
  }
  const fill = (n, v) => page.locator('input[name="' + n + '"]').fill(v)
  const button = (n) => page.getByRole('button', { name: n, exact: true }).first().click()
  const submit = () => page.locator('dialog button[type=submit]').click()
  const upload = () =>
    page.locator('input[type=file]').setInputFiles('public/images/apcycle-logo.png')
  const confirm = () => page.locator('dialog[role=alertdialog] button').last().click()
  await navTo('Book Slot')
  await page
    .getByRole('button', { name: /Mon.*09:00.*Book/ })
    .first()
    .click()
  await fill('model0', 'Test Laptop')
  await button('Add item')
  await fill('model1', 'Second item')
  for (const i of [0, 1]) {
    await page.locator('select[name=category' + i + ']').selectOption('Laptop')
    await page.locator('select[name=size' + i + ']').selectOption('LARGE')
  }
  await button('Confirm booking')
  await page
    .getByText(/DEC-10/)
    .first()
    .waitFor()
  await page.clock.setFixedTime(new Date('2026-12-21T08:00:00+08:00'))
  await switchTo('Ahmad Faiz')
  await button('Confirm Opening')
  await page.clock.setFixedTime(new Date('2026-12-21T09:00:00+08:00'))
  await page.reload()
  await button('Open Booth')
  await button('Enter Queue Console')
 await button('Show Booth Code')
  const code = await page.locator('dialog strong.tracking-widest').innerText()
 await page.keyboard.press('Escape')
  await switchTo('Demo Student')
  await navTo('Live Queue')
  await button('Enter Booth Code')
 await fill('code', code)
  await button('Join queue')
  await page.getByText('B001', { exact: true }).waitFor()
  await switchTo('Ahmad Faiz')
  await navTo('Live Booth & Queue')
  await button('Call next · B001')
  await button('Start Counter Collection')
  await button('Accept')
  await upload()
  await submit()
  await page.getByText('Print label').waitFor()
  await page.keyboard.press('Escape')
  await button('Reject')
  await fill('reason', 'Plastic')
  await fill('notes', 'Case')
  await upload()
  await submit()
  await navTo('Collected Items')
  await button('Submit Handover (1)')
  await confirm()
  await page.getByText('HND-107', { exact: true }).waitFor()
  await switchTo('Nurul Aina')
  await navTo('Receive Handover')
  await button('Confirm Receive')
  await navTo('Unified Workbench')
  await button('View item')
  await page.getByLabel('Weight in kg').fill('1.00')
  await button('Save weight')
  await button('Transfer to recycle')
  await page.locator('dialog select').selectOption('DATA_WIPED')
  for (let i = 0; i < 5; i++) await page.locator('dialog input[type=number]').nth(i).fill('0.20')
  await page.getByLabel('Describe other materials').fill('Glass')
  await submit()
  await navTo('Recycling Batches')
  await page.locator('main input[type=checkbox]').check()
  await page.locator('main select').selectOption('REC-001')
  await upload()
  await button('Review batch (1)')
  await confirm()
  await page.getByText('RCP-RB-108', { exact: true }).waitFor()
  await page.keyboard.press('Escape')
  await switchTo('Demo Student')
  await page.getByText('40 pts', { exact: true }).first().waitFor()
  await switchTo('Sarah Tan')
  await navTo('Operations & Audits')
  await button('Review batch')
  await button('Confirm Recycle')
  await confirm()
  await page.getByText('confirmed', { exact: true }).first().waitFor()
  await switchTo('Demo Student')
  await navTo('My Items')
  await page.getByText('recycled', { exact: true }).first().waitFor()
  await navTo('Dashboard')
  console.log('Browser end-to-end passed')
  for (const [role, name] of [
    ['campus', 'Demo Student'],
    ['collector', 'Ahmad Faiz'],
    ['tech', 'Lim Wei Jie'],
    ['admin', 'Sarah Tan'],
  ]) {
    if (role !== 'campus') {
      await page.locator('header [aria-expanded]').click()
      await click(name)
    }
    await page.locator('main h1').first().waitFor()
    await page.waitForTimeout(350)
    const nav = page.locator('aside nav button')
    const names=await nav.evaluateAll(els=>els.map(e=>e.getAttribute('aria-label')))
    console.log(role, names)
    for (const n of names) {
      await page.locator('aside nav').getByRole('button',{name:n,exact:true}).click()
      await page.waitForTimeout(60)
      await page.setViewportSize({ width: 375, height: 812 })
      await page.waitForTimeout(70)
      const overflow = await page.locator('main').evaluate((el) => el.scrollWidth - el.clientWidth)
      if (overflow > 1) errors.push('Overflow on ' + role + ' ' + n + ' ' + overflow)
      await page.setViewportSize({ width: 1366, height: 850 })
    }
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
