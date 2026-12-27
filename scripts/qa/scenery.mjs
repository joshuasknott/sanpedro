import { launch } from './browser.mjs'

const { page, harness, close } = await launch({ width: 800, height: 450 })
try {
  await harness()
  await page.evaluate(async () => {
    const [{ loadAssets }, { WorldView }, { createDriver }, { fixedDt }, { spots }] = await Promise.all([
      import('/src/world/assets.ts'),
      import('/src/view/scene.ts'),
      import('/scripts/qa/driver.ts'),
      import('/src/game/physics.ts'),
      import('/src/game/events.ts'),
    ])
    const data = await loadAssets(() => {})
    const world = new WorldView(document.querySelector('canvas'), data)
    const g = world.game
    const { beachTrip } = await import('/scripts/qa/first-trip.ts')
    console.log('Calle 8 to the sea and back to the car', JSON.stringify(beachTrip(g)))
    const { bajaWalk } = await import('/scripts/qa/baja-walk.ts')
    console.log('Coastal walks and A-7 overpass', JSON.stringify(bajaWalk(g)))
    const report = []
    const bad = []
    for (const [i, r] of g.races.entries()) {
      g.race(i)
      const t = g.trial,
        drive = createDriver(t)
      let num = 0,
        max = 0,
        last = -1
      const touch = g.physics.touch.bind(g.physics)
      g.physics.touch = (...args) => {
        const hit = touch(...args)
        if (hit && num !== last) {
          last = num
          if (max++ < 3) bad.push([r.id, Math.round(t.progress), g.car.x.toFixed(2), g.car.z.toFixed(2)])
        }
        return hit
      }
      while (!t.finished && t.time < r.targets[2] + 15 && max < 45) {
        g.step(fixedDt, drive(g.car))
        num++
      }
      g.physics.touch = touch
      report.push([r.id, t.time.toFixed(2), t.index, r.gates.length, max])
      if (!t.finished || max) bad.push([r.id, 'finish', t.finished, 'hits', max])
    }
    // The head-to-head field includes every scenery solid, plus the riverbank
    // profile, screened building footprints and stationary player at the start.
    const idle = { gas: 0, brake: 0, steer: 0, slide: false, boost: false, lookBack: false }
    for (const [i, r] of g.races.entries()) {
      g.race(i, true)
      const t = g.trial,
        d = t.duel
      if (!g.physics.clear(d.rival) || !g.physics.clear(g.car)) bad.push([r.id, 'obstructed grid'])
      let hits = 0
      while (!d.finish && t.time <= r.targets[1] + 10) {
        g.step(fixedDt, idle)
        if (d.rival.impact) hits++
      }
      if (!d.finish || Math.abs(d.finish - r.targets[1]) > 5 || hits) bad.push([r.id, 'opponent', d.finish, hits])
      report.push([r.id, 'rival', d.finish.toFixed(2), hits])
    }
    for (const [i, spot] of spots.entries()) {
      g.save.found.clear()
      g.roam(i)
      if (!g.physics.clear(g.car)) bad.push(['blocked spawn', i, spot.name])
      g.exitOrEnter()
      if (!g.walking) bad.push(['trapped', i, spot.name])
      const trail = g.trail
      if (!trail?.length) {
        bad.push(['no footpath', i, spot.name])
        continue
      }
      const coords = trail.map((p) => ({ x: p.x, z: p.z }))
      const start = coords[0]
      if (Math.hypot(start.x - g.walker.x, start.z - g.walker.z) > 0.2) bad.push(['disconnected path', i])
      const input = { gas: 1, steer: 0, brake: 0, boost: true, slide: false, lookBack: false }
      let steps = 0,
        contact = false
      for (let n = 1; n < coords.length; n++) {
        const a = coords[n - 1],
          b = coords[n],
          length = Math.hypot(b.x - a.x, b.z - a.z)
        const samples = Math.ceil(length * 10)
        for (let k = 0; k < samples; k++) {
          const x = a.x + ((b.x - a.x) * k) / samples,
            z = a.z + ((b.z - a.z) * k) / samples
          if (!contact && (g.physics.test(x, z, 0.31, false) || g.streets.inBuilding(x, z))) {
            bad.push(['footpath obstacle', i, n, x, z])
            contact = true
          }
        }
      }
      for (const waypoint of coords) {
        const w = g.walker
        while (!g.save.found.has(i) && steps++ < 12000) {
          const dx = w.x - waypoint.x,
            dz = w.z - waypoint.z
          if (Math.hypot(dx, dz) < 0.043) break
          w.yaw = Math.atan2(dx, dz)
          g.step(fixedDt, input)
        }
      }
      // Free drive samples nearby collectibles at 10 Hz, including parked arrivals.
      for (let n = 0; n < 12 && !g.save.found.has(i); n++) g.step(fixedDt, { ...input, gas: 0 })
      if (!g.save.found.has(i)) bad.push(['unreachable postcard', i, g.walker.x, g.walker.z])
      report.push([spot.name, 'walk', steps, coords.length])
    }
    g.roam(0)
    g.exitOrEnter()
    const path = g.beachPath
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i]
      const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) * 4)
      for (let j = 0; j <= n; j++) {
        const x = a.x + ((b.x - a.x) * j) / n,
          z = a.z + ((b.z - a.z) * j) / n
        if (g.physics.test(x, z, 0.31, false) || g.streets.inBuilding(x, z)) {
          bad.push(['beach', i, x, z])
          break
        }
      }
    }
    console.log('Courses · seconds · gates · expected · hits', JSON.stringify(report))
    if (bad.length) throw Error('Scene contacts ' + JSON.stringify(bad))
    console.log('Verified ' + spots.length + ' fast travel spawns, walking routes, pickups and beach footpath')
  })
} finally {
  await close()
}
