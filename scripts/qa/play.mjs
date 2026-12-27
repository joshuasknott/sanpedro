// Exercise only public controls on the built game. No app injection or clock tricks.
// node scripts/qa/play.mjs [touch] [offline | https://host.example/sanpedro/]
import assert from 'node:assert/strict'
import { mkdirSync, statSync } from 'node:fs'
import { launch } from './browser.mjs'
import { pathToFileURL } from 'node:url'

const touch = process.argv.includes('touch')
const offline = process.argv.includes('offline')
// A restricted host may disallow file navigation. This optional mode
// delivers just the HTML response without a disk URL or a local server.
const isolated = offline && process.argv.includes('--isolated')
const url = isolated
  ? 'https://san-pedro.invalid/san-pedro.html'
  : offline
    ? pathToFileURL('release/san-pedro.html').href
    : process.argv.find((s) => /^https?:\/\//.test(s))
const path = '.cache/play/' + (offline ? 'offline' : url ? 'site' : 'dist') + (touch ? '-touch' : '')
mkdirSync(path, { recursive: true })
const { page, base, close } = await launch({
  built: true,
  url,
  video: true,
  width: touch ? 844 : 1280,
  height: touch ? 390 : 720,
  mobile: touch,
})
const start = Date.now()
function log(...values) {
  console.log(Math.round((Date.now() - start) / 1000) + 's', ...values)
}
const key = (k) => page.keyboard.press(k)
const button = (act) => page.locator('[data-act="' + act + '"]:visible').first()
const action = async (act) => (touch ? button(act).tap() : button(act).click())
const screen = async (id) => {
  await page.locator('#ui[data-screen="' + id + '"]').waitFor({ state: 'attached' })
  log(id)
}
const shot = (name) =>
  page.screenshot({ path: path + '/' + name + '.jpg', quality: 93, type: 'jpeg', animations: 'disabled' })
const options = () => page.evaluate(() => JSON.parse(localStorage.getItem('alcantara.riviera.1.options')))
const wait = (fn) => page.waitForFunction(fn)
const pace = () => page.locator('#speed').textContent()

async function controller() {
  // This part checks the standard Gamepad API path without requiring USB hardware.
  await page.evaluate(() => {
    const buttons = Array.from({ length: 17 }, () => ({ value: 0, pressed: false, touched: false }))
    window.pad = buttons
    Object.defineProperty(navigator, 'getGamepads', {
      configurable: true,
      value: () => [{ connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons }],
    })
  })
  const move = (i, on) =>
    page.evaluate(
      ([index, held]) => {
        Object.assign(window.pad[index], { pressed: held, touched: held, value: +held })
      },
      [i, on],
    )
  // Keep each release sampled through a full animation frame so the next
  // press is distinct on slow software renderers as well as on a GPU.
  const tap = async (index) => {
    await move(index, true)
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)))),
    )
    await move(index, false)
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)))),
    )
  }
  await move(0, true)
  await screen('drive')
  await move(0, false)
  await wait(() => document.querySelector('#hint').textContent.includes('RT Accelerate'))
  await tap(2)
  await page.locator('#hud.onFoot').waitFor()
  assert.match(await page.locator('#hint').innerText(), /RT Walk · Left stick Turn · Hold RB to run/)
  assert.doesNotMatch(await page.locator('#notice').innerText(), /Drag/)
  await tap(2)
  await page.locator('#hud.onFoot').waitFor({ state: 'hidden' })
  await move(7, true)
  await wait(() => Number(document.querySelector('#speed').textContent) >= 6)
  log('emulated RT accelerated to', await pace())
  await move(7, false)
  await move(9, true)
  await screen('pause')
  await move(9, false)
  for (const id of ['resume', 'map', 'events']) {
    await tap(13)
    assert.equal(await page.evaluate(() => document.activeElement.dataset.act), id)
  }
  await tap(0)
  await screen('events')
  await tap(13)
  assert.equal(await page.evaluate(() => document.activeElement.dataset.act), 'raceType-0')
  await tap(15)
  assert.equal(await page.evaluate(() => document.activeElement.dataset.act), 'raceType-1')
  await tap(0)
  assert.equal(await button('raceType-1').getAttribute('aria-pressed'), 'true')
  await tap(1)
  await screen('pause')
  log('Controller opened race events, selected head-to-head and returned')
  await page.evaluate(() => {
    delete navigator.getGamepads
    delete window.pad
  })
}

async function findStreet() {
  const field = page.getByRole('combobox', { name: 'Search streets or places' })
  await field.fill('calle')
  const first = await field.getAttribute('aria-activedescendant')
  await field.press('ArrowDown')
  assert.notEqual(await field.getAttribute('aria-activedescendant'), first)
  await field.press('Escape')
  assert.equal(await field.getAttribute('aria-expanded'), 'false')
  await screen('map')
  await field.fill('Pueblo de Guadalmina')
  const match = page.getByRole('option', { selected: true })
  assert.match(await match.textContent(), /Pueblo de Guadalmina/)
  if (touch) await match.tap()
  else await field.press('Enter')
  assert.equal(await page.locator('.streetName').textContent(), 'Pueblo de Guadalmina')
  await shot('pueblo-pin')
  await action('navigate')
  await screen('drive')
  await page.locator('#nav:visible').waitFor()
  log('Route set to the Pueblo gate')
}

async function mobile() {
  await action('drive')
  await screen('drive')
  const pedal = page.locator('[data-key="KeyW"]')
  await pedal.waitFor({ state: 'visible' })
  await wait(() => document.querySelector('#hint').textContent.includes('Orange pedal to go'))
  const box = await pedal.boundingBox()
  const client = await page.context().newCDPSession(page)
  const point = { id: 1, x: box.x + box.width * 0.5, y: box.y + box.height * 0.5 }
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
  await wait(() => Number(document.querySelector('#speed').textContent) >= 8)
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  log('touch accelerated to', await pace())
  assert.equal(await pedal.evaluate((e) => e.classList.contains('held')), false)
  await shot('pedals')
  await action('reset')
  await action('walk')
  await page.locator('#hud.onFoot').waitFor()
  const bolt = page.locator('#touch [data-key="ShiftLeft"]')
  await page.locator('#touch [data-key="ShiftLeft"][aria-pressed="false"]').waitFor({ state: 'visible' })
  assert.equal(await bolt.getAttribute('aria-label'), 'Run')
  assert.equal(await bolt.getAttribute('aria-pressed'), 'false')
  await page.locator('#nav:visible').waitFor()
  assert.match(await page.locator('#turnDist').innerText(), /km/i)
  assert.doesNotMatch(await page.locator('#turnName').innerText(), /return to car/i)
  await bolt.tap()
  assert.equal(await bolt.getAttribute('aria-pressed'), 'true')
  await shot('on-foot')
  await action('camera')
  assert.equal((await options()).followOnFoot, true)
  await action('map')
  await screen('map')
  await action('locate')
  await shot('location')
  await action('parked')
  assert.equal(await page.locator('.mapInfo .streetName').textContent(), 'Parked car')
  assert.ok(await page.locator('[data-act=parked].selected').isVisible())
  await shot('find-car')
  await action('back')
  await screen('drive')
  assert.match(await page.locator('#turnDist').innerText(), /km/i)
  assert.equal(await bolt.getAttribute('aria-pressed'), 'false')
  await bolt.tap()
  assert.equal(await bolt.getAttribute('aria-pressed'), 'true')
  await action('pause')
  await screen('pause')
  await action('resume')
  await screen('drive')
  assert.equal(await bolt.getAttribute('aria-pressed'), 'false')
  log('Walking route, map centring and sprint toggle verified')
  await action('pause')
  await screen('pause')
  await action('home')
  await screen('start')
  await page.setViewportSize({ width: 390, height: 844 })
  await shot('portrait')
  await action('map')
  await screen('map')
  await findStreet()
  await action('pause')
  await screen('pause')
  await action('home')
  await screen('start')
  await action('golf')
  await screen('clubhouse')
  await action('golfResume')
  await screen('golf')
  await shot('tee')
  const swing = await page.locator('[data-swing]').boundingBox()
  const finger = { id: 2, x: swing.x + swing.width / 2, y: swing.y + swing.height / 2 }
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [finger] })
  const phase = () => document.querySelector('#links').dataset.phase
  await wait(() => document.querySelector('#links').dataset.phase === 'charge')
  await client.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
  await wait(() => document.querySelector('#links').dataset.phase !== 'charge')
  assert.equal(await page.evaluate(phase), 'address')
  log('Cancelled golf swing without a stroke')
  await action('pause')
  await screen('golfPause')
  await action('home')
  await screen('start')
}

async function desktop() {
  await action('settings')
  await screen('settings')
  await action('quality')
  assert.equal((await options()).quality, 'Eco')
  await action('units')
  assert.equal((await options()).units, 'mph')
  await action('weather')
  assert.equal((await options()).rain, true)
  await key('j')
  assert.equal((await options()).rain, false)
  await key('Escape')
  await action('garage')
  await screen('garage')
  await action('paint-1')
  assert.equal((await options()).paint, 1)
  await action('paint-4')
  assert.equal((await options()).paint, 1)
  assert.match(await page.locator('#paintNote').innerText(), /stars/)
  await key('Enter')
  assert.equal(await page.evaluate(() => document.activeElement.dataset.act), 'paint-4')
  assert.equal((await options()).paint, 1)
  await key('Escape')
  await screen('start')
  await page.setViewportSize({ width: 844, height: 390 })
  await action('controls')
  await screen('controls')
  await key('ArrowDown')
  await wait(() => document.querySelector('.controls').scrollTop > 0)
  await key('ArrowUp')
  await wait(() => document.querySelector('.controls').scrollTop === 0)
  await key('Enter')
  await screen('start')
  await page.setViewportSize({ width: 1280, height: 720 })
  await controller()
  await action('home')
  await screen('start')
  await action('drive')
  await screen('drive')
  await page.keyboard.down('w')
  await wait(() => Number(document.querySelector('#speed').textContent) >= 10)
  await page.keyboard.up('w')
  log('W accelerated to', await pace(), await page.locator('#units').innerText())
  await key('r')
  await wait(() => document.querySelector('#speed').textContent === '0')
  await key('c')
  await key('c')
  assert.equal((await options()).camera, 2)
  await key('t')
  assert.equal((await options()).lighting, 'evening')
  if (offline) assert.equal(await page.locator('[id="asset:audio/paseo.mp3"]').count(), 1)
  await key('b')
  await wait(() => {
    const radio = document.querySelector('#stereo')
    return radio?.currentTime > 0 && !radio.paused
  })
  const src = await page.locator('#stereo').evaluate((el) => el.currentSrc)
  if (offline) {
    assert.match(src, /^blob:/)
    assert.equal(await page.locator('[id="asset:audio/paseo.mp3"]').count(), 0)
  } else assert.match(src, /\/audio\/paseo\.mp3/)
  await shot('cockpit')
  await key('e')
  await page.locator('#hud.onFoot').waitFor()
  await key('v')
  await screen('photo')
  await key('u')
  assert.equal(await button('capture').count(), 0)
  await key('u')
  if (await button('aperture').count()) {
    await key('c')
    await page.mouse.click(512, 421)
    await shot('aperture')
    assert.equal((await options()).camera, 2, 'Changing focus also changed the driving camera')
  }
  const photo = page.waitForEvent('download')
  await action('capture')
  const download = await photo
  await download.saveAs(path + '/photo.png')
  assert.match(download.suggestedFilename(), /\.png$/i)
  assert.ok(statSync(path + '/photo.png').size > 12000)
  log('photo saved', download.suggestedFilename())
  await key('Escape')
  await key('r')
  await page.locator('#hud:not(.onFoot)').waitFor()
  await key('m')
  await screen('map')
  await findStreet()
  await key('m')
  await screen('map')
  await action('aerial')
  await action('enlarge')
  await action('all')
  await action('spot-0')
  await action('travel')
  await screen('drive')
  await key('e')
  await page.locator('#hud.onFoot').waitFor()
  await shot('beach-access')
  await key('c')
  assert.equal((await options()).followOnFoot, true)
  await shot('walking-camera')
  await key('m')
  await screen('map')
  await action('locate')
  await shot('location')
  await action('parked')
  assert.equal(await page.locator('.mapInfo .streetName').textContent(), 'Parked car')
  assert.ok(await page.locator('[data-act=parked].selected').isVisible())
  await shot('find-car')
  await key('m')
  await screen('drive')
  await key('c')
  assert.equal((await options()).followOnFoot, false)
  await key('r')
  await key('g')
  await screen('events')
  await action('raceType-0')
  await action('event-1')
  await action('race')
  await screen('drive')
  await page.locator('#trialPanel:visible').waitFor()
  assert.doesNotMatch(await page.locator('#laps').innerText(), /1st|2nd/)
  await key('Escape')
  await screen('pause')
  await action('restart')
  await screen('drive')
  await key('Escape')
  await action('events')
  await action('raceType-1')
  await action('race')
  await screen('drive')
  await wait(() => /1st|2nd/.test(document.querySelector('#laps')?.textContent))
  await shot('duel')
  await key('Escape')
  await action('restart')
  await screen('drive')
  await wait(() => /1st|2nd/.test(document.querySelector('#laps')?.textContent))
  await key('Escape')
  await action('courier')
  await screen('courier')
  await action('round-1')
  await action('deliver')
  await screen('drive')
  await wait(() => document.querySelector('#hint').innerText.includes('Drop 1'))
  await key('Escape')
  await action('home')
  await action('golf')
  await screen('clubhouse')
  await action('golfResume')
  await screen('golf')
  await page.locator('#links').waitFor()
  await key('c')
  await key('Escape')
  await screen('golfPause')
  await key('Escape')
  await screen('golf')
  await key('Escape')
  await action('home')
  await screen('start')
}

try {
  const requests = []
  if (offline) {
    await page.context().setOffline(true)
    if (isolated)
      await page.route(
        url,
        (route) => route.fulfill({ path: 'release/san-pedro.html', contentType: 'text/html; charset=utf-8' }),
        { times: 1 },
      )
    page.on('request', (r) => {
      if (/^(https?|file):/.test(r.url()) && r.url() !== url) requests.push(r.url())
    })
  }
  const target = base
  log('Opening', target)
  const response = await page.goto(target, { waitUntil: 'domcontentloaded' })
  assert.equal(response?.status(), 200)
  await page.waitForFunction(
    () => document.querySelector('#loader')?.hidden || document.querySelector('#reload:not([hidden])'),
  )
  assert.equal(await page.locator('#loader').isHidden(), true, await page.locator('#phase').textContent())
  await screen('start')
  log(
    'WebGL',
    await page.evaluate(() => {
      const gl = document.querySelector('#scene').getContext('webgl2')
      const dbg = gl.getExtension('WEBGL_debug_renderer_info')
      return gl.getParameter(dbg?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER)
    }),
  )
  const creditUrl = await page
    .locator('#credit a')
    .last()
    .evaluate((a) => a.href)
  const credits = await page.evaluate(async (url) => {
    const data = await fetch(url)
    if (!data.ok) throw Error('Cannot open credits')
    return await data.text()
  }, creditUrl)
  assert.match(credits, /Open Database License/)
  if (offline) {
    assert.match(creditUrl, /^blob:/)
    assert.match(credits, /Permission is hereby granted/)
    assert.match(credits, /SIL OPEN FONT LICENSE/)
  } else {
    const manifest = await page.evaluate(async () =>
      (await fetch(document.querySelector('link[rel="manifest"]').href)).json(),
    )
    assert.deepEqual(
      manifest.icons.map((i) => i.sizes),
      ['192x192', '512x512'],
    )
    assert.equal(manifest.start_url, './')
  }
  await shot('title')
  if (touch) await mobile()
  else await desktop()
  if (offline) assert.deepEqual(requests, [])
  log('Passed', touch ? 'touch' : 'keyboard, pointer and emulated gamepad')
} finally {
  await close()
}
