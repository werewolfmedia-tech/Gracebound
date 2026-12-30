const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict')
const { chromium } = require('playwright')
async function run() {
  const browser = await chromium.launch({ headless: true })
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
    const errors = [],
      messages = []
    page.on('pageerror', (e) => {
      console.error(e)
      errors.push(e)
    })
    page.on('console', (e) => {
      if (e.type() === 'error') {
        console.error(e.text())
        errors.push(e.text())
      }
    })
    const root = path.resolve('app/ui')
    await page.route('**/*', async (route) => {
      const file = path.basename(new URL(route.request().url()).pathname) || 'index.html'
      const mime = {
        '.html': 'text/html',
        '.mjs': 'application/javascript',
        '.ttf': 'font/ttf',
        '.css': 'text/css',
        '.png': 'image/png',
        '.json': 'application/json',
        '.txt': 'text/plain',
      }[path.extname(file)]
      if (!mime) return route.fulfill({ status: 404, body: '' })
      return route.fulfill({
        path: path.join(file.endsWith('.txt') ? path.resolve('docs') : root, file),
        contentType:
          mime + (mime.startsWith('text') || mime.startsWith('application') ? '; charset=utf-8' : ''),
      })
    })
    fs.mkdirSync('.work', { recursive: true })
    const input = process.argv.includes('--fixture')
      ? JSON.parse(fs.readFileSync('.work/fixture.json'))
      : require('./sample.cjs')
    await page.addInitScript((save) => {
      let deliver
      window.shim = {
        events: [],
        emit(msg) {
          deliver({ data: msg })
        },
      }
      window.chrome ??= {}
      window.chrome.webview = {
        addEventListener(_, handler) {
          deliver = handler
        },
        postMessage(d) {
          window.shim.events.push(d.type)
          if (d.type === 'ready') {
            window.shim.emit({ type: 'init', journal: JSON.parse(localStorage.getItem('journal') || 'null') })
            window.shim.emit({ type: 'info', filename: 'ER0000.sl2' })
            if (window.startWithNoSave) window.shim.emit({ type: 'waiting', message: 'No save found. Choose an Elden Ring .sl2 file or start a character in game.' })
            else window.shim.emit({ type: 'snapshot', save })
          }
          if (d.type === 'persist') localStorage.setItem('journal', JSON.stringify(d.value))
        },
      }
    }, input)
    await page.goto('https://gracebound.local/')
    await page.waitForSelector('.hero', { timeout: 7000 })
    await page.evaluate(() => document.fonts.ready)
    const doIt = async (name, id) =>
      page
        .locator('[data-do="' + name + '"]' + (id != null ? '[data-id="' + id + '"]' : ''))
        .first()
        .click({ timeout: 4000 })
    const shot = async (name) => {
      const overflow = await page.evaluate(() =>
        [
          ...document.querySelectorAll(
            'main,#shell,.panel,.statInputs,.attr,.filters,.modes,.miniMetrics,.statHead,.library,.itemRow,.nav,.tools,.invRow,.columns,.actions,.simSlot',
          ),
        ]
          .filter((el) => el.scrollWidth > el.clientWidth + 2)
          .map((x) => x.className + ' ' + (x.scrollWidth - x.clientWidth))
          .slice(0, 5),
      )
      assert.deepEqual(overflow, [], 'Overflow in ' + name + ': ' + overflow.join(', '))
      if (!process.argv.includes('--fast')) await page.screenshot({ path: '.work/' + name + '.png' })
    }
    await shot('overview')
    if (process.argv.includes('--overview')) return
    await page.keyboard.press('F1')
    await page.waitForSelector('dialog .guide')
    await shot('help')
    await doIt('notices')
    await page.waitForSelector('dialog .license pre', { state: 'attached' })
    assert.equal(await page.locator('dialog .license pre').count(), 8)
    assert.match(await page.locator('dialog .license pre').first().textContent(), /Tom Clark/)
    await page.locator('dialog .license summary').first().click()
    await shot('notices')
    await page.locator('dialog [data-do="help"]').click()
    await doIt('close')
    for (const dim of [
      [1440, 900],
      [1100, 760],
      [900, 650],
    ]) {
      await page.setViewportSize({ width: dim[0], height: dim[1] })
      for (const id of [
        'inventory',
        'optimizer',
        'builds',
        'progress',
        'simulator',
        'history',
        'settings',
        'overview',
      ]) {
        await doIt('nav', id)
        await shot(id + dim[0])
      }
    }
    await page.setViewportSize({ width: 1366, height: 768 })
    await doIt('characters')
    await shot('switcher')
    await doIt('character', 'sample-1')
    assert.match(await page.locator('.hero h2').innerText(), /Traveler 1/i)
    await doIt('nav', 'inventory')
    await page.fill('#filterQuery', 'Brass Shield')
    assert.equal(await page.locator('button.invRow').count(), 1)
    await page.locator('button.invRow').first().click()
    await shot('details')
    await doIt('close')
    await doIt('nav', 'optimizer')
    for (let i = 0; i < 4; i++) await doIt('mode', i)
    const pin = page.locator('#pin')
    const visibleWeapon = await page
      .locator('#pin option')
      .filter({ hasText: 'Lordsworn' })
      .first()
      .getAttribute('value')
    await pin.selectOption(visibleWeapon)
    const named = await page.locator('#pin option:checked').innerText()
    const reorder = structuredClone(input)
    reorder.characters[0].items.reverse()
    reorder.saved = '2026-12-30T04:32:00Z'
    await page.evaluate((save) => window.shim.emit({ type: 'snapshot', save }), reorder)
    assert.equal(await page.locator('#pin option:checked').innerText(), named)
    await page.evaluate((save) => window.shim.emit({ type: 'snapshot', save }), input)
    await doIt('resetOptimizer')
    await doIt('simulateKit')
    await page.locator('input[data-stat="0"]').fill('35')
    await doIt('simDraft')
    await page.fill('#draftName', 'Round trip <test>')
    await page.fill('#draftSearch', 'Moonveil')
    await doIt('include', 'w9060000')
    await doIt('meet')
    assert.ok(+(await page.locator('#editor input[data-stat="5"]').inputValue()) >= 23)
    await shot('editor')
    await doIt('saveDraft')
    await page.locator('#spoilers').check()
    assert.doesNotMatch(await page.locator('.roadmap').innerText(), /Gael Tunnel/i)
    await page.reload()
    await page.waitForSelector('.goalBox')
    assert.match(await page.locator('.goalBox').innerText(), /Round trip <test>/)
    await doIt('nav', 'builds')
    await page.fill('#buildQuery', 'Paladin')
    await doIt('track', 'paladin')
    await page.locator('#spoilers').uncheck()
    assert.match(await page.locator('.roadmap').innerText(), /Rykard/)
    await page.locator('.steps summary').first().click()
    assert.match(await page.locator('.steps[open]').innerText(), /Stone/)
    await page.locator('.roadmap button').filter({ hasText: 'Blasphemous Blade' }).click()
    assert.match(await page.locator('#dialog h3').innerText(), /Blasphemous Blade \+10/)
    await doIt('close')
    await doIt('nav', 'simulator')
    await doIt('simGoal')
    assert.equal(await page.locator('[data-gear="0"]').inputValue(), 'w3140000')
    assert.equal(await page.locator('[data-gear="1"]').inputValue(), 'w31130000')
    await doIt('nav', 'history')
    await page.evaluate((save) => {
      save.saved = new Date().toISOString()
      save.characters[0].level++
      save.characters[0].stats[0]++
      window.shim.emit({ type: 'snapshot', save })
    }, input)
    assert.match(await page.locator('main').innerText(), /VIG \+1/)
    await page.evaluate(() => window.shim.emit({ type: 'waiting', message: 'Save is updating' }))
    assert.match(await page.locator('.warn').first().innerText(), /last valid/)
    await page.evaluate((save) => window.shim.emit({ type: 'snapshot', save }), input)
    assert.equal(await page.locator('main>.note.warn').count(), 0)
    await page.addInitScript(() => { window.startWithNoSave = true })
    await page.reload()
    await page.waitForSelector('.welcome [data-do="help"]')
    assert.equal(await page.locator('#top .synced').innerText(), 'Waiting for save')
    await shot('first-launch')
    await page.locator('.welcome [data-do="help"]').click()
    await page.waitForSelector('dialog .guide')
    await page.locator('dialog [data-do="nav"][data-id="settings"]').click()
    assert.equal(await page.locator('main [data-do="choose"]').count(), 1)
    await page.evaluate((save) => window.shim.emit({ type: 'snapshot', save }), input)
    await page.waitForSelector('.hero')
    assert.equal(errors.length, 0)
    console.log(
      'PASS · first launch, offline help, licenses, all tabs, character switch, filters, item, 4 modes, simulator, custom goal persistence, spoilers, history',
    )
  } finally {
    await browser.close()
  }
}
run().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
