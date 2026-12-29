// Exercise the actual menus and input handlers without a graphics context.
// Use test:play for the full renderer and capture.mjs to inspect the scene.
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
import { launch } from './browser.mjs'

const sizes = [
  [320, 568],
  [375, 667],
  [390, 844],
  [430, 932],
  [768, 1024],
  [568, 320],
  [667, 375],
  [844, 390],
  [1024, 640],
  [1156, 484],
  [1280, 720],
  [1920, 1080],
]
const modes = [
  'start',
  'settings',
  'controls',
  'map',
  'pin',
  'garage',
  'events',
  'challenge',
  'duel',
  'courier',
  'clubhouse',
  'golf',
  'golfPause',
  'scorecard',
  'drive',
  'pause',
  'photo',
  'aperture',
  'race',
  'racing',
  'result',
  'replay',
  'job',
  'walk',
  'walk-map',
  'album',
  'beach',
  'skim',
  'skipped',
  'skimPause',
]
const collect = process.env.CAPTURE_UI?.split(',') || []
const folder = '.cache/interfaces'
const problems = []
if (collect.length) mkdirSync(folder, { recursive: true })

async function prepare() {
  const [{ Session }, { Streets }, { Interface }, { Controls }, { searchPlaces }, i18n] = await Promise.all([
    import('/src/game/session.ts'),
    import('/src/world/town.ts'),
    import('/src/ui/panel.ts'),
    import('/src/game/controls.ts'),
    import('/src/game/places.ts'),
    import('/src/i18n.ts'),
    import('/src/ui/theme.ts'),
  ])
  const [town, altitude, surface] = await Promise.all([
    fetch('./data/town.json').then((r) => r.json()),
    fetch('./data/altitude.bin').then((r) => r.arrayBuffer()),
    fetch('./data/surface.bin')
      .then((r) => r.body.pipeThrough(new DecompressionStream('gzip')))
      .then((stream) => new Response(stream).arrayBuffer()),
  ])
  const { decodePace } = await import('/src/game/pace.ts')
  const pace = decodePace(await (await fetch('./data/pace.bin')).arrayBuffer())
  const g = new Session(new Streets(town, new Int16Array(altitude), new Int16Array(surface)), pace)
  const canvas = document.querySelector('#scene')
  const empty = () => {}
  let captures = 0
  const view = {
    game: g,
    renderer: { domElement: canvas },
    photos: { town: canvas, region: canvas },
    rig: { enterPhoto: empty },
    lens: { supported: true },
    teeOff: () => g.teeOff(() => ({ y: 0, kind: 2, dx: 0, dz: 0 })),
  }
  const ui = new Interface(
    view,
    document.querySelector('#ui'),
    empty,
    () => {
      captures++
    },
    empty,
  )
  const orbit = [0, 0]
  const controls = new Controls(
    canvas,
    ui.pad,
    () => g.playing && !g.replay,
    (key) => ui.command(key),
    (x, y) => {
      orbit[0] += x
      orbit[1] += y
    },
    empty,
    () => ui.focusTolerance,
    () => g.active && g.walking,
  )
  window.qa = {
    orbit,
    g,
    controls,
    ui,
    view,
    i18n,
    searchPlaces,
    get captures() {
      return captures
    },
  }
  document.querySelector('#credit').addEventListener('click', (e) => {
    e.preventDefault()
    window.qa.opened = e.target.closest('a')?.getAttribute('href')
  })
  await Promise.all([
    document.fonts.load('italic 900 80px "Barlow Condensed"'),
    document.fonts.load('700 14px Manrope'),
    document.fonts.ready,
  ])
}

function exerciseAtlas() {
  const { ui } = qa
  const map = ui.map
  const radar = document.getElementById('minimap')
  map.mini(radar)
  const before = radar.toDataURL()
  const crop = map.base.sheet
  ui.command('map')
  const atlas = map.base.atlas
  const bytes = atlas.width * atlas.height * 4
  ui.command('map')
  map.mini(radar)
  const flushed = !map.base.atlas && atlas.width === 0
  const retained = crop === map.base.sheet && crop.width < 1024 && before === radar.toDataURL()
  ui.command('map')
  const rebuilt = map.base.atlas?.width * map.base.atlas?.height * 4 === bytes
  const mapSheet = map.base.atlas
  qa.g.save.found.add(1)
  qa.g.selectedSpot = 1
  ui.handle('album')
  const released = !map.base.atlas && mapSheet.width === 0
  ui.handle('back')
  qa.g.save.found.delete(1)
  ui.command('map')
  qa.g.exitOrEnter()
  ui.command('map')
  ui.handle('locate')
  const canvas = document.querySelector('[data-atlas]')
  const box = canvas.getBoundingClientRect()
  const [x, y] = map.parkedAt
  const point = map.pick(canvas, { clientX: box.left + x, clientY: box.top + y })?.point
  if (!point?.parking || point.x !== qa.g.car.x || point.z !== qa.g.car.z)
    throw Error('The offset P must select the real position of the car')
  ui.command('map')
  qa.g.exitOrEnter()
  // Leave the canvases in place for the remaining layout checks.
  map.draw = map.mini = () => {}
  return { bytes, flushed, retained, rebuilt, released }
}

async function exercise(page) {
  for (const target of ['#credit a:first-child', '#credit a:last-child']) {
    await page.locator(target).focus()
    await page.keyboard.press('Enter')
    assert.equal(await page.evaluate(() => qa.g.screen), 'start')
    assert.equal(await page.evaluate(() => qa.opened), await page.locator(target).getAttribute('href'))
  }
  const click = (id) => page.locator('#screen [data-act="' + id + '"]').click()
  const language = async (value) => {
    await click('language')
    assert.equal(await page.locator('html').getAttribute('lang'), value)
    assert.equal(await page.evaluate(() => document.activeElement.dataset.act), 'language')
    assert.ok(
      await page.evaluate(() => {
        const r = document.activeElement.getBoundingClientRect()
        return r.top >= -1 && r.bottom <= innerHeight + 1
      }),
      'The active language control was scrolled off-screen',
    )
  }
  await language('es')
  assert.equal(await page.locator('#screen [data-act=drive]').innerText(), 'Paseo libre')
  await click('drive')
  const { bytes, flushed, retained, rebuilt, released } = await page.evaluate(exerciseAtlas)
  assert.ok(
    bytes > 0 && flushed && retained && rebuilt && released,
    'Release the atlas but keep the same radar pixels',
  )
  await page.evaluate(() => {
    const { g, searchPlaces } = qa
    g.navigate(undefined, searchPlaces(g.streets, 'hotel')[0])
    qa.route = g.trip
    qa.pad = qa.ui.pad
  })
  await page.keyboard.press('Escape')
  await click('settings')
  await language('en')
  const wasEnabled = await page.evaluate(() => qa.g.options.haptics)
  await click('haptics')
  assert.equal(await page.evaluate(() => qa.g.options.haptics), !wasEnabled)
  await click('back')
  await click('resume')
  assert.ok(
    await page.evaluate(
      () =>
        qa.g.trip &&
        qa.g.trip === qa.route &&
        qa.pad === qa.ui.pad &&
        qa.g.destination.name.endsWith('refurbishment'),
    ),
  )
  await page.evaluate(() => qa.ui.handle('photo'))
  const focus = () => page.evaluate(() => qa.view.lens.focus)
  await click('aperture')
  assert.deepEqual(await focus(), { x: 0.5, y: 0.5 })
  const { width, height } = page.viewportSize()
  const x = Math.round(width * 0.29)
  const y = Math.round(height * 0.67)
  if (await page.evaluate(() => matchMedia('(pointer:coarse)').matches)) await page.touchscreen.tap(x, y)
  else await page.mouse.click(x, y)
  const tapped = await focus()
  assert.ok(Math.abs(tapped.x - x / width) < 0.01 && Math.abs(tapped.y - y / height) < 0.01)
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 4, y, { steps: 2 })
  await page.mouse.up()
  const selected = await focus()
  assert.ok(Math.abs(selected.x - (x + 4) / width) < 0.001)
  assert.deepEqual(await page.evaluate(() => qa.orbit), [0, 0], 'Small movement during a tap rotated the camera')
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 80, y - 40, { steps: 4 })
  await page.mouse.up()
  assert.deepEqual(
    await page.evaluate(() => qa.orbit),
    [80, -40],
    'A deliberate drag should retain the full motion',
  )
  assert.deepEqual(await focus(), selected, 'Camera movement should not change the focus point')
  await page.keyboard.press('c')
  assert.equal(await focus(), undefined)
  await page.keyboard.press('c')
  assert.ok(await focus())
  await click('weather')
  assert.deepEqual(
    await page.evaluate(() => [qa.g.options.rain, document.activeElement.dataset.act, qa.captures]),
    [true, 'weather', 0],
  )
  await page.keyboard.press('j')
  assert.ok(await focus())
  assert.equal(await page.evaluate(() => qa.g.options.rain), false)
  await page.locator('#screen [data-act="lights"]').focus()
  await page.evaluate(() => {
    qa.ui.command('confirm')
    qa.ui.command('confirm')
  })
  assert.deepEqual(await page.evaluate(() => [document.activeElement.dataset.act, qa.captures]), ['lights', 0])
  await page.evaluate(() => {
    qa.g.race(0)
    qa.g.trial.splits.push(6.4)
    qa.run = qa.g.trial
    qa.ui.show()
  })
  assert.equal(await focus(), undefined, 'Photo focus should be cleared on returning to play')
  await page.keyboard.press('Escape')
  await click('settings')
  await language('es')
  await click('back')
  await click('resume')
  await page.keyboard.press('m')
  for (const act of ['enlarge', 'reduce', 'all']) {
    await page.locator('#screen [data-act="' + act + '"]').focus()
    await page.keyboard.press('Enter')
    await page.evaluate(() => qa.ui.command('confirm'))
    assert.deepEqual(
      await page.evaluate(() => [qa.g.screen, document.activeElement.dataset.act, qa.g.trial === qa.run]),
      ['map', act, true],
    )
  }
  await page.keyboard.press('m')
  assert.ok(await page.evaluate(() => qa.g.trial === qa.run && qa.g.trial.splits[0] === 6.4))
  await page.evaluate(() => {
    qa.ui.handle('home')
    qa.ui.handle('golf')
    qa.ui.handle('golfResume')
    qa.g.golf.scores.push(3)
    qa.round = qa.g.golf
  })
  await page.keyboard.press('Escape')
  await language('en')
  await click('golfResume')
  assert.ok(await page.evaluate(() => qa.g.golf === qa.round && qa.g.golf.scores[0] === 3))
}

async function exerciseBeach(page, mobile) {
  const state = () => page.evaluate(() => qa.g.skim?.phase)
  const advance = (steps) =>
    page.evaluate((steps) => {
      const { ui, g, controls } = qa
      const input = controls.read(1 / 60)
      for (let i = 0; i < steps; i++) g.step(1 / 120, input)
      ui.drawActivity?.(controls.connected)
    }, steps)
  await page.evaluate(display, ['beach', 'es'])
  if (mobile) {
    await page.locator('#skimPrompt').tap()
  } else await page.keyboard.press('k')
  assert.equal(await state(), 'ready')
  await advance(3)
  await page.locator('.skimming [data-act=pause]').focus()
  await page.keyboard.down('Space')
  await advance(2)
  assert.equal(await state(), 'ready')
  await page.keyboard.up('Space')
  assert.equal(await page.evaluate(() => qa.g.screen), 'skimPause')
  await page.locator('[data-act=skimResume]').click()
  await advance(2)
  if (mobile) {
    const point = async (selector, id) => {
      const b = await page.locator(selector).boundingBox()
      return { x: b.x + b.width * 0.5, y: b.y + b.height * 0.5, id }
    }
    const cdp = await page.context().newCDPSession(page)
    const touch = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
    const hold = await point('[data-swing]', 11),
      left = await point('[data-turn="1"]', 12)
    // CDP can acknowledge touch input before Blink dispatches its pointer event.
    // Wait for the actual event on the expected control, then assert the game state.
    const dispatch = async (selector, event, type, ...points) => {
      await page.locator(selector).evaluate((button, name) => {
        window.qa.inputReceived = false
        button.addEventListener(name, () => (window.qa.inputReceived = true), { once: true })
      }, event)
      await touch(type, ...points)
      await page.waitForFunction(() => window.qa.inputReceived, null, { timeout: 3000 })
    }
    await dispatch('[data-swing]', 'pointerdown', 'touchStart', hold)
    await dispatch('[data-turn="1"]', 'pointerdown', 'touchStart', hold, left)
    assert.equal(await state(), 'charge')
    await advance(10)
    await dispatch('[data-turn="1"]', 'pointerup', 'touchEnd', left)
    assert.equal(await state(), 'charge', 'Raising the aim finger should keep the other finger in control')
    assert.ok(
      await page.evaluate(() => qa.g.skim.yaw > qa.g.skim.site.yaw),
      'The second finger should turn the player',
    )
    await dispatch('[data-swing]', 'pointercancel', 'touchCancel')
    assert.equal(await state(), 'ready')
    await cdp.detach()
    await page.locator('[data-swing]').tap()
    await advance(100)
    if ((await state()) === 'charge') await page.locator('[data-swing]').tap()
  } else {
    await page.keyboard.down('Space')
    await advance(23)
    assert.equal(await state(), 'charge')
    await page.keyboard.press('Escape')
    await page.keyboard.up('Space')
    assert.equal(await state(), 'ready')
    await page.locator('[data-act=skimResume]').click()
    await advance(2)
    await page.keyboard.down('Space')
    await advance(103)
    await page.keyboard.up('Space')
    await advance(1)
    // A short physical tap selects two-tap input even if simulation has advanced.
    if ((await state()) === 'charge') {
      await page.keyboard.down('Space')
      await advance(1)
      await page.keyboard.up('Space')
      await advance(1)
    }
  }
  assert.equal(await state(), 'cast')
  await advance(790)
  assert.equal(await state(), 'result')
  assert.ok(await page.evaluate(() => qa.g.save.skim.count >= 7))
  await page.locator('[data-act=skimLeave]').click()
  assert.ok(await page.evaluate(() => qa.g.screen === 'drive' && qa.g.walking && qa.g.walker.x === -1460))
  await page.evaluate(() => qa.ui.hud.draw(1 / 60, false))
  assert.ok(await page.locator('#beachReturn').isVisible())

  await page.evaluate(() => {
    const { g, controls } = qa
    let pad = { mapping: 'standard', connected: true, index: 0, axes: [0, 0, 0, 0], buttons: [] }
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => (pad ? [pad] : []) })
    const step = (button, steps = 1) => {
      if (pad)
        pad.buttons = Array.from({ length: 17 }, (_, i) => ({ pressed: i === button, value: Number(i === button) }))
      const input = controls.read(1 / 60)
      for (let i = 0; i < steps; i++) g.step(1 / 120, input)
    }
    step(-1)
    step(4)
    step(-1)
    step(0, 85)
    if (g.skim?.phase !== 'charge') throw Error('Controller did not start a throw')
    pad = undefined
    step(-1)
    if (g.skim.phase !== 'ready') throw Error('Disconnect fired a throw')
    delete navigator.getGamepads
    qa.ui.handle('skimLeave')
    qa.ui.hud.draw(1 / 60, false)
  })
  const back = page.locator('#beachReturn')
  if (mobile) await back.tap()
  else await back.click()
  assert.ok(await page.evaluate(() => qa.g.screen === 'drive' && !qa.g.walking))
}

async function exerciseReplay(page, mobile) {
  await page.evaluate(display, ['result', 'es'])
  const act = async (id) => {
    const button = page.locator('#screen [data-act=' + id + ']')
    if (mobile) await button.tap()
    else await button.click()
    await page.evaluate(() => qa.ui.drawActivity?.(false))
  }
  const captures = await page.evaluate(() => qa.captures)
  await act('replay')
  await act('replayPlay')
  assert.equal(await page.evaluate(() => qa.g.playing), false)
  const meter = page.locator('.filmMeter')
  if (mobile) {
    await meter.tap()
    assert.ok(await page.evaluate(() => qa.g.replay.progress > 0.45 && qa.g.replay.progress < 0.55))
  }
  await meter.press('End')
  assert.equal(await meter.inputValue(), '1680')
  await meter.press('ArrowLeft')
  assert.equal(await page.evaluate(() => qa.g.replay.frame), 1679)
  await meter.press('c')
  assert.equal(await page.evaluate(() => qa.g.replay.view), 'chase')
  await act('replayCamera')
  await page.keyboard.press('ArrowLeft')
  assert.equal(await page.evaluate(() => qa.g.replay.frame), 1619)
  await page.keyboard.press('ArrowRight')
  assert.equal(await page.evaluate(() => qa.g.replay.frame), 1679)
  assert.equal(await page.evaluate(() => qa.g.replay.view), 'cockpit')
  await act('replayCamera')
  assert.equal(await page.evaluate(() => qa.g.replay.view), 'orbit')
  assert.equal(await page.locator('[data-act="replayCamera"] span').textContent(), 'Órbita')
  await act('replayCamera')
  assert.equal(await page.evaluate(() => qa.g.replay.view), 'front')
  await meter.press('v')
  assert.equal(await page.evaluate(() => qa.captures), captures + 1)
  await meter.press('End')
  await act('replaySlow')
  await act('replayPlay')
  assert.deepEqual(await page.evaluate(() => [qa.g.replay.frame, qa.g.replay.slow, qa.g.playing]), [0, true, true])
  await act('capture')
  assert.equal(await page.evaluate(() => qa.captures), captures + 2)
  await page.keyboard.press('Escape')
  assert.equal(await page.evaluate(() => qa.g.screen), 'result')
}

async function exerciseLocation(page, mobile) {
  await page.evaluate(() => {
    const { g, ui, searchPlaces } = qa
    g.title()
    g.roam()
    g.exitOrEnter()
    g.navigate(undefined, searchPlaces(g.streets, 'Pueblo de Guadalmina')[0])
    ui.show()
    ui.command('map')
    ui.map.viewport.zoom = 9
    ui.map.viewport.scale = 1.4
    ui.map.viewport.center(g.destination)
  })
  const locate = page.locator('[data-act=locate]')
  if (mobile) await locate.tap()
  else await locate.click()
  assert.ok(
    await page.evaluate(() => {
      const { g, ui } = qa
      const v = ui.map.viewport
      return (
        v.x === g.walker.x &&
        v.z === g.walker.z &&
        v.zoom === 9 &&
        ui.pin?.name === 'Pueblo de Guadalmina' &&
        ui.pin === g.destination &&
        g.trail?.length > 3
      )
    }),
    'Recentering must preserve the selected pin, zoom and walking route',
  )
  const parked = page.locator('[data-act=parked]')
  if (mobile) await parked.tap()
  else await parked.click()
  assert.ok(
    await page.evaluate(() => {
      const { g, ui } = qa
      return (
        ui.pin?.parking &&
        ui.pin.x === g.car.x &&
        ui.pin.z === g.car.z &&
        g.destination?.name === 'Pueblo de Guadalmina' &&
        document.querySelector('[data-act=parked].selected') &&
        document.querySelector('.mapInfo .streetName')?.textContent === g.parkedPin.name
      )
    }),
    'Previewing the car must leave the active route intact',
  )
  const confirm = page.locator('[data-act=navigate]')
  if (mobile) await confirm.tap()
  else await confirm.click()
  assert.ok(await page.evaluate(() => qa.g.active && qa.g.destination?.parking))
  await page.evaluate(() => {
    qa.g.rescue()
    qa.ui.show()
  })
}

async function exercisePostcard(page, mobile) {
  const url = '**/postcards/5.webp*'
  let requests = 0
  await page.route(url, (route) => {
    if (++requests === 1) return route.fulfill({ contentType: 'image/webp', body: 'truncated' })
    return route.continue()
  })
  await page.evaluate(() => {
    const { g, ui } = qa
    g.save.found.add(4)
    ui.command('map')
    g.selectedSpot = 4
    ui.handle('album')
  })
  const button = page.locator('.retryCard')
  await button.waitFor({ state: 'visible', timeout: 15000 })
  assert.ok(await button.evaluate((el) => el.offsetWidth > 60 && el.getBoundingClientRect().right <= innerWidth))
  if (mobile) await button.tap()
  else await button.click()
  await page.waitForFunction(() => document.querySelector('[data-print]')?.naturalWidth === 1920)
  assert.equal(await button.isVisible(), false)
  assert.equal(requests, 2)
  const download = page.waitForEvent('download')
  await page.locator('[data-act=print]').click()
  const saved = await download
  assert.equal(await saved.failure(), null)
  const bytes = readFileSync(await saved.path())
  console.log('Postcard saved', saved.suggestedFilename(), bytes.length, bytes.subarray(0, 4).toString('hex'))
  assert.ok(bytes.length > 100000)
  assert.equal(bytes.subarray(0, 3).toString('hex'), 'ffd8ff')
  assert.match(saved.suggestedFilename(), /^San Pedro - .+\.jpe?g$/i)
  await saved.delete()
  await page.unroute(url)
}

function display([mode, lang]) {
  const { g, ui, i18n, searchPlaces } = qa
  i18n.setLanguage(lang)
  ui.hud.refreshLanguage()
  g.title()
  g.headToHead = false
  g.challenge = undefined
  g.selectedSpot = 0
  g.selection = 0
  g.round = 0
  ui.hidden = false
  ui.card = undefined
  ui.pin = undefined
  if (['settings', 'controls', 'garage', 'map', 'courier', 'events'].includes(mode)) g.open(mode)
  if (mode === 'challenge' || mode === 'duel') {
    const e = g.races[0],
      time = 98.23
    if (mode === 'challenge')
      g.challenge = { id: e.id, time, splits: e.gates.map((s) => (s / e.route.length) * time) }
    g.headToHead = mode === 'duel'
    g.open('events')
  }
  if (mode === 'pin') {
    g.navigate(undefined, searchPlaces(g.streets, 'hotel')[0])
    g.open('map')
    ui.pin = g.destination
  }
  if (mode === 'walk-map') {
    g.roam()
    g.exitOrEnter()
    g.open('map')
    ui.show()
    ui.handle('parked')
  }
  if (mode === 'album') {
    g.save.found = new Set([0, 1, 2, 5, 6, 8])
    g.open('map')
    ui.show()
    ui.card = 0
  }
  if (mode === 'job') g.deliver(0)
  if (mode === 'aperture') {
    g.roam()
    g.open('photo')
    ui.show()
    ui.handle('aperture')
  }
  if (mode === 'drive' || mode === 'pause' || mode === 'photo' || mode === 'walk') {
    g.roam()
    if (mode === 'pause' || mode === 'photo') g.open(mode)
    if (mode === 'walk') {
      g.roam(0)
      g.exitOrEnter()
    }
  }
  if (mode === 'racing') {
    g.race(1, true)
    g.trial.time = 642.24
    g.trial.index = g.trial.event.gates.length - 1
  }
  if (mode === 'race' || mode === 'result' || mode === 'replay') {
    g.race(0)
    if (mode !== 'race') {
      const e = g.trial.event
      Object.assign(g.trial, {
        finished: true,
        time: 82.43,
        best: true,
        medal: 3,
        index: e.gates.length,
        splits: e.gates.map((s) => (s / e.route.length) * 82.43),
      })
      g.screen = 'result'
      g.car.speed = 42
      for (let i = 0; i <= 1680; i++) g.trial.replay.record(g.car)
      if (mode === 'replay') g.watchFinish()
    }
  }
  if (['clubhouse', 'golf', 'golfPause', 'scorecard'].includes(mode)) {
    g.teeOff(() => ({ y: 0, kind: 2, dx: 0, dz: 0 }))
    if (mode === 'scorecard') g.golf.scores.push(3, 2, 4, 3)
    g.screen = mode
  }
  if (['beach', 'skim', 'skipped', 'skimPause'].includes(mode)) {
    g.roam(0)
    g.exitOrEnter()
    Object.assign(g.walker, { x: -1460, z: 2126 })
    g.target = g.destination = g.trip = g.message = undefined
    if (mode !== 'beach') {
      g.startSkimming()
      if (mode === 'skimPause') g.screen = 'skimPause'
      if (mode === 'skipped') {
        g.skim.press()
        const idle = { gas: 0, brake: 0, steer: 0, slide: false, boost: false, lookBack: false }
        for (let i = 0; i < 121; i++) g.step(1 / 120, idle)
        g.skim.release()
        for (let i = 0; i < 800; i++) g.step(1 / 120, idle)
      }
    }
  }
  ui.show()
  if (g.active) ui.hud.draw(1 / 60, false)
}

function inspect() {
  const issues = []
  for (const el of document.querySelectorAll(
    '.photoTip, .photoTools > span, .how, .now, .hudPanel, #hint, #notice, #drop, #dial, .crumb, .annotation, .keyrow, .skimStatus, .filmReadout, .finishFilm',
  )) {
    if (!el.offsetWidth || getComputedStyle(el).visibility === 'hidden') continue
    const b = el.getBoundingClientRect()
    const id = el.id || el.className
    if (b.left < -1 || b.right > innerWidth + 1)
      issues.push([id, 'text clipped', Math.round(b.left), Math.round(b.right)])
    if (el.clientWidth && el.scrollWidth > el.clientWidth + 3)
      issues.push([id, 'text overflow', el.scrollWidth - el.clientWidth])
  }
  const film = document.querySelector('.finishFilm')
  if (
    film?.offsetWidth &&
    film.querySelector('button').offsetTop !== film.querySelector('[data-act=back]').offsetTop
  )
    issues.push(['replay', 'controls wrapped'])
  const trial = document.querySelector('#trialPanel')
  if (trial?.offsetWidth) {
    const panel = trial.getBoundingClientRect()
    const laps = trial.querySelector('#laps').getBoundingClientRect()
    if (laps.right > panel.right - 4) issues.push(['race', 'label clipped', laps.right - panel.right])
    for (const other of document.querySelectorAll('#nav, .hudTools')) {
      const b = other.getBoundingClientRect()
      if (panel.left < b.right + 2 && panel.right > b.left - 2 && panel.top < b.bottom && panel.bottom > b.top)
        issues.push(['race', 'overlap', other.id || other.className])
    }
  }
  const prompt = document.querySelector('#beachTools')
  if (prompt?.offsetWidth) {
    const a = prompt.getBoundingClientRect()
    if (a.left < 1 || a.right > innerWidth - 1) issues.push(['beach', 'clipped', a.left, a.right])
    for (const b of document.querySelectorAll('#hud button')) {
      if (prompt.contains(b)) continue
      if (!b.offsetWidth) continue
      const r = b.getBoundingClientRect()
      if (a.left < r.right + 4 && a.right > r.left - 4 && a.top < r.bottom + 4 && a.bottom > r.top - 4)
        issues.push(['beach', 'overlap', b.id || b.dataset.act || b.dataset.key])
    }
  }
  const brand = document.querySelector('.brandline')
  if (brand) {
    const range = document.createRange()
    range.selectNodeContents(brand)
    const name = range.getBoundingClientRect()
    const tools = document.querySelector('#screen > .tools').getBoundingClientRect()
    if (name.right + 4 > tools.left && name.bottom > tools.top && name.top < tools.bottom)
      issues.push(['brand', 'overlap', name.right - tools.left])
  }
  for (const el of document.querySelectorAll('#ui button:not(:disabled), #ui input')) {
    if (!el.offsetHeight || getComputedStyle(el).visibility === 'hidden') continue
    const name = el.dataset.act || el.dataset.key || el.id || el.className
    if (el.clientWidth && el.scrollWidth > el.clientWidth + 3)
      issues.push([name, 'overflow', el.scrollWidth - el.clientWidth])
    el.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'instant' })
    const b = el.getBoundingClientRect()
    const x = (b.left + b.right) / 2,
      y = (b.top + b.bottom) / 2
    const hit = document.elementFromPoint(x, y)
    if (!el.contains(hit))
      issues.push([
        name,
        'blocked',
        hit?.id || hit?.className || hit?.tagName || 'offscreen',
        Math.round(x),
        Math.round(y),
      ])
  }
  return issues
}

let panels = 0
for (const mobile of [true, false]) {
  const { page, harness, close } = await launch({ mobile, layoutOnly: true })
  try {
    await harness()
    await page.evaluate(prepare)
    await page.setViewportSize(mobile ? { width: 375, height: 667 } : { width: 1280, height: 720 })
    await exercise(page)
    await exerciseBeach(page, mobile)
    await exercisePostcard(page, mobile)
    await exerciseLocation(page, mobile)
    await exerciseReplay(page, mobile)
    console.log(
      'Passed input, focus, language, race, replay, route, golf, stone skipping and postcard retry',
      mobile ? 'touch' : 'desktop',
    )
    for (const [width, height] of sizes.filter(([w, h]) => mobile === (Math.max(w, h) < 1024 || w <= 768))) {
      await page.setViewportSize({ width, height })
      for (const lang of ['en', 'es'])
        for (const mode of modes) {
          await page.evaluate(display, [mode, lang])
          if (collect.includes(width + '-' + lang) || collect.includes(width + '-' + lang + '-' + mode))
            await page.screenshot({
              path: folder + '/' + width + '-' + lang + '-' + mode + '.jpg',
              type: 'jpeg',
              quality: 90,
              animations: 'disabled',
            })
          const failures = await page.evaluate(inspect)
          if (failures.length) {
            const label = [width, lang, mode]
            console.log(JSON.stringify([...label, ...failures]))
            problems.push(label)
          }
          panels++
        }
    }
  } finally {
    await close()
  }
}
console.log(panels, 'layouts checked')
assert.equal(problems.length, 0, 'Controls should fit and be clickable in every menu')
