// Interrupt the public production game through browser APIs. This test needs
// a fresh tab and a Chromium build that exposes WEBGL_lose_context.
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
import { launch } from './browser.mjs'
import { challengeLink } from '../../src/game/challenge.ts'
import { formatTime } from '../../src/game/events.ts'
import { decodePace } from '../../src/game/pace.ts'

const dir = '.cache/play/recovery'
mkdirSync(dir, { recursive: true })
const { page, base, close, browser } = await launch({ built: true, video: true, width: 960, height: 540 })
const screen = async (id) => page.locator('#ui[data-screen="' + id + '"]').waitFor({ state: 'attached' })
const act = async (id) =>
  page
    .locator('[data-act="' + id + '"]:visible')
    .first()
    .click()
const delayFrames = () =>
  page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
const shot = (name) => page.screenshot({ path: dir + '/' + name + '.jpg', type: 'jpeg', quality: 93 })
const scene = () => page.evaluate(() => document.querySelector('#ui').dataset.screen)

// Check the right side of the actual composite, away from the pause menu.
// A restored HUD over a blank or solid canvas must not satisfy this check.
async function checkView(name) {
  const jpg = await shot(name)
  const contrast = await page.evaluate(async (data) => {
    const img = await createImageBitmap(await (await fetch('data:image/jpeg;base64,' + data)).blob())
    const ctx = document.createElement('canvas').getContext('2d')
    ctx.drawImage(img, 0, 0, 120, 80)
    const rgba = ctx.getImageData(76, 15, 34, 50).data
    let n = 0,
      sum = 0,
      sq = 0
    for (let i = 0; i < rgba.length; i += 4) {
      const v = (rgba[i] + rgba[i + 1] * 2 + rgba[i + 2]) / 4
      n++
      sum += v
      sq += v * v
    }
    return Math.sqrt(sq / n - (sum / n) ** 2)
  }, jpg.toString('base64'))
  console.log(name, 'luma deviation', contrast.toFixed(1))
  assert.ok(contrast > 6, 'WebGL scene is blank')
}

async function restore(id) {
  await page.evaluate(() => {
    const gl = document.querySelector('#scene').getContext('webgl2')
    const extension = gl.getExtension('WEBGL_lose_context')
    if (!extension) throw Error('WEBGL_lose_context required')
    window.recover = () => extension.restoreContext()
    extension.loseContext()
  })
  await page.locator('#loader button').waitFor()
  assert.match(await page.locator('#phase').innerText(), /Restoring graphics/i)
  assert.equal(await scene(), id)
  assert.equal(await page.locator('#ui').evaluate((el) => el.inert), true)
  await page.evaluate(() => window.recover())
  await page.waitForFunction(
    () =>
      document.querySelector('#loader').hidden || document.querySelector('#phase').innerText.includes('Could not'),
  )
  assert.equal(await page.locator('#loader').isHidden(), true)
  assert.equal(await scene(), id)
  assert.equal(await page.locator('#ui').evaluate((el) => el.inert), false)
  await checkView('restored-' + id)
}

// A missing entry (or one of its static dependencies) fails before main.ts
// can run. Keep the intentional network errors out of the gameplay tab.
async function missingModule(url) {
  const tab = await browser.newPage({ locale: 'es-ES' })
  const requested = []
  try {
    let dependency = false
    await tab.route('**/assets/*.js', (route) => {
      const name = new URL(route.request().url()).pathname.split('/').at(-1)
      if (name.startsWith(dependency ? 'architecture-' : 'index-')) {
        requested.push(name)
        return route.fulfill({ status: 404, contentType: 'text/plain', body: 'not found' })
      }
      return route.continue()
    })
    await tab.goto(url, { waitUntil: 'domcontentloaded' })
    const check = async () => {
      await tab.locator('#reload').waitFor({ timeout: 12000 })
      assert.match(await tab.locator('#phase').innerText(), /No se ha podido iniciar/)
      assert.equal(await tab.locator('#reload').innerText(), 'Volver a cargar')
    }
    await check()
    dependency = true
    await Promise.all([tab.waitForEvent('domcontentloaded'), tab.locator('#reload').click()])
    await check()
    assert.ok(requested.some((k) => k.startsWith('index-')) && requested.some((k) => k.startsWith('architecture-')))
    console.log('Offered reload for a missing entry bundle and a missing static dependency')
  } finally {
    await tab.close()
  }
}

try {
  // Hold a reference to the native AudioContext to trigger a real suspension.
  await page.addInitScript(() => {
    window.AudioContext = class extends AudioContext {
      constructor(opts) {
        super(opts)
        window.ctx = this
      }
    }
  })
  const url = process.argv.find((s) => /^https?:\/\//.test(s)) || base
  const pace = decodePace(Uint8Array.from(readFileSync('public/data/pace.bin')).buffer).baja
  const link = challengeLink(url, { id: 'baja', gates: pace.splits }, pace.splits)
  await missingModule(url)
  await page.bringToFront()
  // Simulate a stalled font response, not a fast 404. The game must
  // become playable before the response is released.
  const hold = Promise.withResolvers()
  let pending = 0
  const fonts = '**/*.woff2'
  await page.route(fonts, async (route) => {
    pending++
    await hold.promise
    await route.continue()
    pending--
  })
  try {
    await page.goto(link, { waitUntil: 'domcontentloaded' })
    await screen('events')
    await page.locator('#loader').waitFor({ state: 'hidden' })
    assert.ok(pending > 0, 'Expected a pending font response')
  } finally {
    hold.resolve()
  }
  await page.evaluate(() => document.fonts.ready.then(() => true))
  await page.unroute(fonts)
  console.log('Reached the event screen while web fonts were unavailable')
  assert.equal(await page.locator('.raceMeta strong').textContent(), formatTime(pace.time))
  assert.equal(await page.locator('[data-act=race]').textContent(), 'Start challenge')
  await shot('challenge')
  // A second invitation often reuses an already open tab. Changing just
  // the fragment must switch course without reloading the game.
  const other = decodePace(Uint8Array.from(readFileSync('public/data/pace.bin')).buffer).paseo
  const another = challengeLink(url, { id: 'paseo', gates: other.splits }, other.splits)
  await page.evaluate((hash) => {
    location.hash = hash
  }, new URL(another).hash)
  await page.locator('.raceMeta h2', { hasText: 'Costa del Sol' }).waitFor()
  await page.evaluate((hash) => {
    location.hash = hash
  }, new URL(link).hash)
  await page.locator('.raceMeta h2', { hasText: 'Down to the sea' }).waitFor()
  await act('race')
  await screen('drive')
  await page.locator('#trialPanel:visible').waitFor()
  // Include the rain layer, cockpit glass and the active wiper sweep in
  // the loss test. Restoring only the surrounding HTML is insufficient.
  await page.keyboard.press('j')
  await page.keyboard.press('c')
  await page.keyboard.press('c')
  const wetCockpit = () =>
    page.evaluate(() => {
      const o = JSON.parse(localStorage.getItem('alcantara.riviera.1.options'))
      return o.rain && o.camera === 2
    })
  assert.equal(await wetCockpit(), true)
  await delayFrames()
  await restore('pause')
  assert.match(await page.locator('#screen .eyebrow').textContent(), /Down to the sea/i)
  await act('resume')
  await screen('drive')
  await page.locator('#trialPanel:visible').waitFor()
  await page.waitForFunction(() => window.ctx?.state === 'running')
  assert.equal(await wetCockpit(), true)
  await delayFrames()
  await checkView('wet-cockpit')
  await page.keyboard.press('j')
  await page.keyboard.press('c')
  await page.evaluate(async () => {
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0, touched: false }))
    window.aButton = buttons[0]
    Object.defineProperty(navigator, 'getGamepads', {
      configurable: true,
      value: () => [{ mapping: 'standard', connected: true, buttons, axes: [0, 0, 0, 0] }],
    })
    window.dispatchEvent(new Event('blur'))
    Object.assign(window.aButton, { pressed: true, value: 1 })
    await window.ctx.suspend()
  })
  await screen('pause')
  await delayFrames()
  assert.equal(await scene(), 'pause')
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await delayFrames()
  assert.equal(await scene(), 'pause')
  await page.evaluate(() => Object.assign(window.aButton, { pressed: false, value: 0 }))
  await delayFrames()
  await page.evaluate(() => Object.assign(window.aButton, { pressed: true, value: 1 }))
  await screen('drive')
  await page.evaluate(() => {
    delete navigator.getGamepads
  })
  await page.keyboard.press('Escape')
  await screen('pause')
  await act('events')
  await act('dismiss')
  assert.equal(new URL(page.url()).hash, '')
  assert.equal(await page.locator('[data-act=race]').textContent(), 'Start trial')
  await page.waitForFunction(() => window.ctx.state === 'running')
  await act('back')
  await act('home')
  await screen('start')
  console.log('Kept run, required fresh controller input, recovered audio and cleared challenge')
  await act('golf')
  await act('golfResume')
  await screen('golf')
  await page.keyboard.down('Space')
  await page.waitForFunction(() => document.querySelector('#links').dataset.phase === 'charge')
  await restore('golfPause')
  await page.keyboard.up('Space')
  await act('golfResume')
  await screen('golf')
  await delayFrames()
  assert.equal(await page.locator('#links').getAttribute('data-phase'), 'address')
  await shot('tee')
  console.log('Recovered a charging golf shot without committing a stroke')
} finally {
  await close()
}
