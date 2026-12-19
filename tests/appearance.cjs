// Usage: node tests/appearance.cjs <port> against an isolated T05 demo, with Playwright.
const assert = require('node:assert/strict')
const { chromium } = require('playwright')
const port = Number(process.argv[2])
assert(Number.isInteger(port) && port > 0 && port <= 65535, 'Supply the local demo port')

async function check() {
  const browser = await chromium.launch()
  try {
    const context = await browser.newContext({colorScheme: 'light'})
    const page = await context.newPage()
    page.setDefaultTimeout(6000)
    const url = 'http://127.0.0.1:' + port + '/?tab=report'
    const picker = page.getByRole('combobox', { name: '外观', exact: true })
    const skin = value => page.waitForFunction(
      expected => (document.documentElement.dataset.skin || 'native') === expected, value)
    const printStyle = () => page.evaluate(() => {
      const card = getComputedStyle(document.querySelector('.evidenceRow'))
      return [card.backgroundColor, card.color, getComputedStyle(document.querySelector('t05-appearance')).display]
    })
    await page.goto(url)
    await page.waitForSelector('.evidenceRow')
    assert.equal(await picker.inputValue(), 'native')
    assert.deepEqual(await picker.locator('option').allTextContents(),
      ['跟随系统', '浅色（白）', '深色（黑）', '原生风格'])
    await page.emulateMedia({media: 'print'})
    const printed = await printStyle()
    assert.equal(printed[2], 'none')
    await page.emulateMedia({media: 'screen'})
    await picker.selectOption('system')
    await skin('light')
    await page.emulateMedia({colorScheme: 'dark'})
    await skin('dark')
    await picker.selectOption('light')
    await skin('light')
    await page.emulateMedia({colorScheme: 'light'})
    await picker.selectOption('dark')
    await skin('dark')
    await page.reload()
    assert.equal(await picker.inputValue(), 'dark')
    await skin('dark')
    await page.emulateMedia({media: 'print'})
    assert.deepEqual(await printStyle(), printed)
    await page.emulateMedia({media: 'screen'})
    const other = await context.newPage()
    await other.goto(url)
    await other.waitForSelector('.evidenceRow')
    await page.locator('[data-key="C02"] [data-act="point"]').first().click()
    await page.fill('#note', '模拟复核草稿')
    await page.locator('.dialog t05-appearance select').selectOption('native')
    assert.equal(await page.locator('#note').inputValue(), '模拟复核草稿')
    await skin('native')
    await other.waitForFunction(() => !document.documentElement.dataset.skin)
    console.log('T05 appearance, storage, print and draft checks passed')
  } finally {
    await browser.close()
  }
}

check().catch(error => { console.error(error); process.exitCode = 1 })
