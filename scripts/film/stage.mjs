// This entry is served only by the local capture harness. There is no replay bot
// or camera override in the shipped game. Every driving take uses Session.step.
import { opponentSound, footSound } from '../../src/sound/index.ts'
import { Footfalls } from '../../src/sound/foley.ts'
import { GameApp } from '../../src/app.ts'
import { loadAssets } from '../../src/world/assets.ts'
import { clamp, mix } from '../../src/math.ts'
import { fixedDt, neutral } from '../../src/game/physics.ts'
import { createDriver } from '../qa/driver.ts'
import { fps } from './edit.mjs'
import '../../src/ui/theme.ts'

export async function studio(quality) {
  await Promise.all([document.fonts.load('italic 900 80px "Barlow Condensed"'), document.fonts.ready])
  const app = new GameApp(
    document.querySelector('#scene'),
    document.querySelector('#ui'),
    await loadAssets(() => {}),
  )
  const { game: g, view: v, ui } = app
  const canvas = v.renderer.domElement,
    cam = v.camera,
    car = g.car
  const dt = 1 / fps,
    steps = Math.round(dt / fixedDt)
  const still = neutral(),
    sprint = { ...neutral(), gas: 1, boost: true }
  const stepsOnSand = new Footfalls()
  let shot, drive, local, rolling, parcel
  let elapsed = 0
  function simulate(n) {
    if (!rolling) return
    for (let t = 0; t < n; t++) {
      const input = drive ? drive(car) : shot.type === 'walk' ? sprint : still
      if (parcel) {
        if (g.job.delivered) {
          input.gas = 0
          input.brake = car.speed > 0.4 ? 0.55 : 0
        } else if (g.guide.length - g.progress <= 2 + car.speed ** 2 / 18) {
          input.gas = 0
          input.brake = car.speed > 0.4 ? 0.55 : 0
        }
      }
      // Hold the line at the start to film a clean, contact-free pass under boost.
      if (shot.delay && g.trial.time < shot.delay) input.gas = 0
      if (shot.turbo && elapsed >= 0.12 && elapsed < 1.98) input.boost = true
      g.step(fixedDt, input)
    }
  }
  function begin(s) {
    shot = s
    elapsed = -1
    g.title()
    drive = null
    g.time = s.clock ?? 34
    g.save.found.clear()
    g.save.records = {}
    g.save.deliveries = {}
    g.save.bestSlide = 0
    Object.assign(g.options, {
      muted: true,
      lighting: s.sky,
      paint: s.paint ?? 0,
      quality,
      followOnFoot: s.type === 'walk',
      camera: s.cam,
      rival: s.rival ?? 'Solo',
      guidance: true,
    })
    local = s.type !== 'world'
    parcel = s.type === 'parcel'
    rolling = s.type === 'race' || parcel || s.type === 'golf' || s.type === 'walk'
    if (s.type === 'race') {
      g.race(s.track, !!s.duel)
      drive = createDriver(g.trial)
    } else if (parcel) {
      g.deliver(0)
      drive = createDriver(g.guide)
    } else if (s.type === 'golf') {
      v.teeOff()
      g.screen = 'golf'
      const r = g.golf
      r.index = 3
      r.setup(r.hole.start)
      r.strike(r.mark)
    } else if (s.type === 'walk') {
      g.roam(0)
      g.exitOrEnter()
      g.target = g.destination = g.trip = undefined
      Object.assign(g.walker, { x: -1474, z: 2125, yaw: -1.7, pitch: 0.04 })
      g.relocation++
      for (let i = 0; i < 20; i++) {
        simulate(steps)
        v.prepare(dt, dt)
      }
    } else if (!local) {
      g.started = false
      g.roam()
      g.walking = true
      g.target = g.destination = g.trip = undefined
    }
    g.message = undefined
    ui.show()
    v.showGuide = !!s.hud
    if (s.type === 'race' || parcel) {
      // Settle the springs and start the engine sound before the cut.
      const total = Math.round((s.time + (parcel ? 0 : 3)) / fixedDt)
      const warm = Math.min(Math.floor(total / steps), Math.ceil(0.62 * fps))
      simulate(total - warm * steps)
      for (let t = 0; t < warm; t++) {
        simulate(steps)
        v.prepare(dt, dt)
      }
    }
    g.cues.length = 0
    elapsed = 0
    return s.id
  }
  function direct(frame, render = true) {
    const s = shot
    elapsed = frame * dt
    // Five frames at address put the strike at the 21-second downbeat.
    if (frame > 0 && (s.type !== 'golf' || frame > 5)) simulate(steps)
    if (!local) {
      g.time = (s.clock ?? 34) + elapsed
    }
    const f = clamp(frame / (s.count - 1))
    let pose
    if (s.a) {
      pose = s.a.map((x, i) => mix(x, s.b[i] ?? 0, f))
      if (!local) Object.assign(g.walker, { x: pose[0], z: pose[2] })
    }
    v.prepare(dt, dt)
    if (pose) {
      if (!local) v.rig.root.visible = false
      const [x, y, z, a, h, b, lens, roll = 0] = pose
      const sin = Math.sin(car.yaw),
        cos = Math.cos(car.yaw)
      function position(u, j, w) {
        if (local && !s.fixed)
          return [car.x + u * cos - w * sin, v.rig.root.position.y + j, car.z - u * sin - w * cos]
        return [u, j + (s.absolute ? 0 : Math.max(0, g.streets.height(u, w))), w]
      }
      cam.fov = lens
      cam.updateProjectionMatrix()
      cam.position.set(...position(x, y, z))
      cam.lookAt(...position(a, h, b))
      cam.rotateZ((roll * Math.PI) / 180)
    }
    if (s.hud) ui.hud.draw(dt, false)
    const p = g.focus
    const audio = {
      opponent: opponentSound(car, g.trial?.duel?.rival),
      footfall: stepsOnSand.update(s.type === 'walk' ? footSound(g) : undefined),
      cut: frame === 0,
      speed: car.speed,
      rpm: car.rpm,
      throttle: car.throttle,
      slip: car.slip,
      boost: car.boosting,
      brake: car.braking,
      gear: car.gear,
      offroad: car.offroad,
      walking: g.walking,
      gain: s.gain,
      sea: s.sea ?? clamp(1 - (g.streets.shore(p.x) - p.z) / 165),
      cues: g.cues.splice(0),
    }
    if (!render) return audio
    v.draw(dt)
    const jpeg = s.hud ? '' : canvas.toDataURL('image/jpeg', 0.977).split(',')[1]
    return {
      jpeg,
      audio,
      position: [car.x, car.z, Math.round(car.speed * 3.6)],
      dimensions: [canvas.width, canvas.height],
    }
  }
  return { begin, direct }
}
