// Run on demand against the real WebGL scene. Advance simulation independently
// of wall-clock time so the same shots can be inspected on a software renderer.
import { mkdirSync } from 'node:fs'
import { launch } from './browser.mjs'
const arg = process.argv.slice(2),
  mobile = arg.includes('touch'),
  portrait = arg.includes('portrait')
const w = portrait ? 390 : mobile ? 844 : 1280,
  h = portrait ? 844 : mobile ? 390 : 720
const options = arg.filter((a) => a !== 'portrait' && a !== 'touch')
const names = options.length
  ? options
  : [
      'title',
      'events',
      'map',
      'controls',
      'settings',
      'garage',
      'drive',
      'moving',
      'cockpit',
      'pause',
      'photo',
      'walk',
      'race',
      'progress',
      'result',
    ]
const spanish = process.env.LANG_UI === 'es'
const dir = (spanish ? '.cache/qa-es/' : '.cache/qa/') + w
mkdirSync(dir, { recursive: true })
const { page, harness, close, errors } = await launch({ width: w, height: h, mobile })
try {
  await harness()
  if (spanish) await page.evaluate(async () => (await import('/src/i18n.ts')).setLanguage('es'))
  await page.evaluate(async () => {
    const [{ GameApp }, { loadAssets }] = await Promise.all([
      import('/src/app.ts'),
      import('/src/world/assets.ts'),
      import('/src/ui/theme.ts'),
    ])
    await Promise.all([document.fonts.load('italic 900 80px "Barlow Condensed"'), document.fonts.ready])
    const assets = await loadAssets(() => {})
    const a = (window.app = new GameApp(document.querySelector('#scene'), document.querySelector('#ui'), assets))
    a.game.options.muted = true
    console.log('ready', innerWidth, innerHeight, matchMedia('(pointer:coarse)').matches, a.view.preset)
  })
  for (const mode of names) {
    const t = Date.now()
    const summary = await page.evaluate(async (mode) => {
      const { game: g, ui, view: v } = app
      const o = g.options
      // Prefix a shot with a graphics tier and/or rain for matched pairs,
      // for example: high-rain-baja ultra-rain-night-cockpit eco-mar.
      o.quality = { eco: 'Eco', high: 'High', ultra: 'Ultra' }[mode.split('-')[0]] || 'Auto'
      mode = mode.replace(/^(eco|high|ultra)-/, '')
      o.rain = mode.startsWith('rain-')
      mode = mode.replace(/^rain-/, '')
      const sunset = mode.startsWith('dusk-')
      if (sunset) mode = mode.slice(5)
      if (g.skim || g.golf) g.title()
      ui.hidden = false
      v.showGuide = true
      o.camera = 0
      o.followOnFoot = mode.startsWith('follow')
      o.lighting = sunset ? 'evening' : mode.startsWith('night') ? 'night' : 'day'
      const race = [
        'race',
        'progress',
        'checkpoint',
        'rival',
        'result',
        'link-result',
        'link-send',
        'link-manual',
      ].includes(mode)
      g.challenge = undefined
      if (mode === 'champion') {
        g.save.bestSlide = 8421
        for (const e of g.races) g.save.wins[e.id] = e.targets[1]
        g.options.paint = 1
        g.options.racingStripes = true
        g.title()
        g.open('garage')
      } else if (mode === 'aerial') {
        g.open('map')
        ui.show()
        ui.handle('aerial')
        ui.handle('enlarge')
        ui.handle('enlarge')
        ui.handle('enlarge')
      } else if (['album', 'discovered'].includes(mode)) {
        g.open('map')
        g.save.found = new Set([0, 1, 3, 6, 9])
        g.selectedSpot = 0
        ui.show()
        if (mode === 'album') ui.handle('album')
      } else if (mode === 'title') g.title()
      else if (['reward', 'reward-flight', 'reward-seat'].includes(mode)) {
        g.save.found = new Set(Array.from({ length: 12 }, (_, i) => i))
        for (const evt of g.races) g.save.records[evt.id] = { time: evt.targets[0], splits: [] }
        const { rounds } = await import('/src/game/courier.ts')
        for (const item of rounds) g.save.deliveries[item.id] = { rating: 3, score: 3000 }
        g.save.golf = 12
        g.options.paint = 9
        if (mode === 'reward') {
          g.title()
          g.open('garage')
        } else {
          g.started = false
          g.roam()
          o.camera = mode === 'reward-seat' ? 2 : 0
        }
      } else if (mode === 'challenge') {
        g.title()
        const event = g.races[0]
        const time = 97.25
        g.headToHead = false
        g.selection = 0
        g.challenge = { id: event.id, time, splits: event.gates.map((gate) => (gate / event.route.length) * time) }
        g.open('events')
      } else if (mode === 'search' || mode === 'route') {
        g.open('map')
      } else if (['map', 'events', 'settings', 'controls', 'garage', 'courier'].includes(mode)) {
        g.open(mode)
      } else if (mode === 'job' || mode === 'drop' || mode === 'receipt') g.deliver(0)
      else if (mode === 'duel-list') {
        g.headToHead = true
        g.open('events')
      } else if (mode.startsWith('duel')) g.race(0, true)
      else if (race) g.race(0)
      else {
        g.started = false
        g.roam()
      }
      ui.show()
      if (mode === 'search' || mode === 'route') {
        const input = document.querySelector('.streetSearch input')
        input.focus()
        input.value = mode === 'search' ? 'guadalmina' : 'Pueblo de Guadalmina'
        input.dispatchEvent(new Event('input', { bubbles: true }))
        const selected = document.querySelector('#placeMatches [aria-selected=true]')
        if (!selected) throw Error('Missing map search result')
        if (mode === 'route') {
          selected.click()
          if (document.querySelector('.streetName')?.textContent !== 'Pueblo de Guadalmina')
            throw Error('Unexpected destination')
        }
      }
      const go = (seconds, gas = 0) => {
        const input = { ...app.controls.read(1 / 60), gas }
        for (let n = 0; n < Math.round(60 * seconds); n++) app.advance(1 / 60, input)
      }
      if (mode === 'moving' || mode === 'cockpit' || mode === 'progress') go(mode === 'progress' ? 5.45 : 2.45, 1)
      if (mode === 'cockpit' || mode === 'night-cockpit') o.camera = 2
      if (mode.startsWith('wiper-') || mode.startsWith('night-wiper-')) {
        const phase = Number(mode.split('-').pop()) / 1000
        if (!o.rain || !Number.isFinite(phase)) throw Error('Use rain-wiper-335 or rain-night-wiper-660')
        o.camera = 2
        v.rig.cockpit.weather(false, g.time, 0, false, 0)
        v.prepare(0, 0)
        go(phase, 1)
      }
      if (mode === 'night-town') g.roam(8)
      if (mode.startsWith('skim-') || mode === 'skim') {
        g.title()
        g.roam(0)
        g.navigate()
        g.exitOrEnter()
        const x = mode.includes('east') ? -1099 : -1457
        Object.assign(g.walker, { x, z: g.streets.shore(x) - 5, yaw: Math.PI, pitch: 0 })
        g.message = undefined
        g.time = 0
        g.startSkimming()
        const s = g.skim
        if (!s) throw Error('Skimming spot unavailable')
        ui.show()
        const step = (n = 1) => {
          const input = app.controls.read(1 / 120)
          for (let i = 0; i < n; i++) g.step(1 / 120, input)
        }
        if (!['skim', 'skim-east'].includes(mode)) {
          s.press()
          step(104)
          if (!mode.endsWith('charge')) {
            s.release()
            if (mode.endsWith('cast')) step(15)
            else if (mode.endsWith('release')) step(24)
            else {
              const goal = mode.endsWith('result') ? 20 : mode.endsWith('flight') ? 5 : 1
              for (let n = 0; n < 1300 && (s.flight?.count ?? 0) < goal && s.phase !== 'result'; n++) step()
              step(7)
              if (mode.endsWith('result') && s.phase !== 'result') throw Error('Throw never finished')
            }
          }
        }
      }
      const streetShots = {
        'pueblo-south': [-1410, 1688, -1392, 1684],
        chapel: [-1408.02, 865.95, -1425.18, 871.79],
        'chapel-door': [-1445.51, 859.3, -1431.59, 869.15],
        fabrica: [-1567.73, 770.9, -1540.36, 780.61],
        'fabrica-sign': [-1557.24, 777.18, -1552.69, 786.1],
        boardwalk: [-1480.25, 2115.9, -1462, 2125.2],
        'sand-pair': [-1459, 2112, -1449.9, 2113.94],
        'sand-east': [-1106, 1818, -1116.1, 1825.14],
        'sand-groyne': [-1257, 1949.5, -1252, 1952.3],
        pueblo: [-1356, 1578, -1348.25, 1590.13],
        access: [-1511.85, 2017, -1523.8, 2045.15],
        hotel: [-1412.6, 1760.2, -1413.8, 1783.4],
        baja: [-1440.4, 1598.6, -1432.3, 1609.1],
        villa: [-1414.5, 1675.5, -1372.8, 1671.4],
        puente: [-76, -227, -119.4, -235.4],
        luis: [-164.1, -771.96, -152.1, -803.4],
        mar: [-1460, 2126, -1392, 2139],
      }
      if (streetShots[mode]) {
        const [x, z, tx, tz] = streetShots[mode]
        if (mode.startsWith('sand-')) g.time = mode === 'sand-pair' ? 6 : 11
        g.walking = true
        g.target = g.destination = g.trip = g.message = undefined
        Object.assign(g.walker, {
          x,
          z,
          yaw: Math.atan2(x - tx, z - tz),
          pitch:
            mode === 'access' || mode.startsWith('sand-')
              ? -0.165
              : mode === 'boardwalk'
                ? -0.29
                : mode.startsWith('chapel') || mode.startsWith('fabrica')
                  ? 0.176
                  : 0.015,
        })
        g.relocation++
        ui.hidden = true
        ui.show()
        v.showGuide = false
      }
      if (mode === 'reverse-route') {
        const { searchPlaces } = await import('/src/game/places.ts')
        g.navigate(undefined, searchPlaces(g.streets, 'clubhouse')[0])
        if (!g.turnBackTarget) throw Error('Missing direction to turn the car around')
      }
      if (['signal', 'cockpit-signal', 'night-signal'].includes(mode)) {
        o.camera = mode === 'cockpit-signal' ? 2 : 0
        const firstExit = g.trip.turns[0].exit
        g.gps = firstExit - 8
        g.car.place(g.trip.at(g.gps, 0.85))
        g.relocation++
        g.message = undefined
        go(0.1)
        if (g.signal !== 1) throw Error('Expected the right indicator at the Calle 9 exit')
      }
      if (mode === 'night-sea') {
        g.roam(0)
        g.walking = true
        Object.assign(g.walker, { x: -1460, z: 2126, yaw: -1.97 })
      }
      if (mode === 'duel-car') go(5.73, 0.85)
      if (mode === 'duel-result' || mode === 'duel-win') {
        if (mode === 'duel-win') for (const e of g.races) g.save.wins[e.id] = e.targets[1]
        g.save.wins[g.trial.event.id] = 82.43
        Object.assign(g.trial, {
          finished: true,
          time: 82.43,
          best: true,
          victory: true,
          index: g.trial.event.gates.length,
        })
        g.trial.duel.progress = g.trial.route.length - 19
        g.screen = 'result'
      }
      if (mode === 'rival') {
        go(5.83)
      }
      if (mode === 'checkpoint') {
        g.resetCar(g.trial.route.at(96, 1))
        Object.assign(g.trial, { time: 6.9, progress: 96 })
      }
      if (mode === 'drop' || mode === 'receipt') {
        for (let i = 0; i < (mode === 'drop' ? 1 : 3); i++) {
          const p = g.job.target
          g.resetCar({ ...p, yaw: -3 })
          go(mode === 'drop' ? 0.34 : 0.77)
        }
      }
      if (mode === 'pause' || mode === 'photo') ui.handle(mode)
      if (mode === 'aperture' || mode === 'aperture-far') {
        ui.handle('photo')
        ui.handle('aperture')
        if (!v.lens.focus) throw Error('No focus on a supported renderer')
        if (mode === 'aperture-far') v.lens.focus = { x: 0.44, y: 0.18 }
      }
      if (mode === 'walk' || mode.startsWith('follow')) {
        g.roam(0)
        g.exitOrEnter()
        if (mode !== 'walk' && mode !== 'follow') {
          Object.assign(g.walker, { x: -1474, z: 2125, yaw: -1.7, pitch: 0.04 })
          g.target = g.destination = undefined
          g.message = undefined
          if (mode === 'follow-trail') Object.assign(g.walker, { x: -1440, z: 2110, yaw: 0, pitch: 0.04 })
          for (let i = 0; i < (mode === 'follow-trail' ? 218 : 40); i++) {
            app.advance(1 / 60, { ...app.controls.read(1 / 60), gas: 1, boost: mode === 'follow-run' })
            v.prepare(1 / 60, 1 / 60)
          }
          if (mode === 'follow-trail') {
            ui.handle('photo')
            v.rig.orbit.angle += 2.89
            v.rig.orbit.elevation = 0.42
          }
          if (mode === 'follow-photo' || mode === 'follow-portrait') {
            ui.handle('photo')
            if (mode === 'follow-portrait') ui.handle('aperture')
            v.rig.orbit.angle += 2.63
          }
        }
      }
      if (mode === 'result' || mode.startsWith('link-')) {
        const event = g.trial.event
        if (mode === 'link-result') {
          const time = 94.57
          g.trial.challenge = {
            id: event.id,
            time,
            splits: event.gates.map((gate) => (gate / event.route.length) * time),
          }
        }
        for (const gate of event.gates) g.trial.splits.push((gate / event.route.length) * 82.43)
        Object.assign(g.trial, {
          finished: true,
          time: 82.43,
          best: true,
          medal: 3,
          index: g.trial.event.gates.length,
        })
        g.screen = 'result'
        ui.show()
        if (mode === 'link-send' || mode === 'link-manual') {
          const { readChallenge } = await import('/src/game/challenge.ts')
          let copied = ''
          Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: {
              writeText: async (value) => {
                if (mode === 'link-manual') throw new Error('Clipboard denied')
                copied = value
              },
            },
          })
          const button = document.querySelector('[data-act=share]')
          button.click()
          await new Promise((r) => requestAnimationFrame(r))
          if (mode === 'link-manual') {
            const field = document.querySelector('[data-challenge-url]')
            const box = field.getBoundingClientRect()
            if (
              field.hidden ||
              document.elementFromPoint(box.left + 6, box.top + 12) !== field ||
              field.selectionStart !== 0 ||
              field.selectionEnd !== field.value.length
            )
              throw Error('Manual link is inaccessible')
            const enter = new KeyboardEvent('keydown', { code: 'Enter', bubbles: true, cancelable: true })
            if (!field.dispatchEvent(enter) || g.screen !== 'result') throw Error('Enter activated a shortcut')
            copied = field.value
          } else if (document.activeElement !== button || !button.textContent.includes('copied'))
            throw Error('Missing copy confirmation')
          delete navigator.clipboard
          const challenge = readChallenge(new URL(copied).hash, g.races)
          if (challenge?.id !== event.id || Math.abs(challenge.time - 82.43) > 0.005)
            throw Error('Challenge link mismatch')
        }
      }
      app.advance(1 / 60, app.controls.read(1 / 60))
      if (!ui.covered) app.render(1 / 60, 1 / 60)
      await new Promise((r) => requestAnimationFrame(r))
      await document.fonts.ready
      const overflow = [...document.querySelectorAll('button,.hudPanel')]
        .filter((e) => e.offsetWidth && (e.scrollWidth > e.clientWidth + 2 || e.scrollHeight > e.clientHeight + 2))
        .map((e) => e.ariaLabel || e.innerText)
        .join(',')
      return {
        screen: g.screen,
        speed: g.car.speed.toFixed(1),
        triangles: v.renderer.info.render.triangles,
        calls: v.renderer.info.render.calls,
        quality: o.quality,
        rain: o.rain,
        ...(g.skim ? { phase: g.skim.phase, skips: g.skim.flight?.count } : {}),
        overflow,
      }
    }, mode)
    if (errors.length) throw Error(errors.join(' ').slice(0, 1500))
    await page.screenshot({ animations: 'disabled', path: dir + '/' + mode + '.jpg', type: 'jpeg', quality: 95 })
    console.log(mode, Date.now() - t, summary)
  }
} finally {
  await close()
}
