import { launch } from './browser.mjs'
import { views } from './views.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'
const filter = process.argv.slice(2)
const root = '.cache/views'
for (const id of filter) if (!views.some((v) => v.id === id)) throw new Error('Unknown view ' + id)
mkdirSync(root, { recursive: true })
const poses = views
const { page, close, errors, harness } = await launch({ width: 1440, height: 810, video: true })
try {
  await harness()
  await page.evaluate(async () => {
    const [{ GameApp }, { loadAssets }] = await Promise.all([
      import('/src/app.ts'),
      import('/src/world/assets.ts'),
      import('/src/ui/theme.ts'),
    ])
    const app = new GameApp(
      document.querySelector('#scene'),
      document.querySelector('#ui'),
      await loadAssets(() => {}),
    )
    const w = app.view,
      g = app.game
    g.roam()
    g.navigate()
    window.sample = (p, q) => {
      const { x, z, yaw, mode, light, hud } = p
      g.walking = mode === 'walk'
      if (g.walking) {
        g.car.place({ x: -1431, z: 745, yaw: 0 })
        Object.assign(g.walker, { x, z, yaw, pitch: -0.055, speed: 0, steps: 0 })
      } else g.car.place({ x, z, yaw })
      g.relocation++
      g.time = 7.75
      Object.assign(g.options, {
        quality: q,
        lighting: light,
        camera: mode === 'cockpit' ? 2 : 0,
        rain: p.rain,
        followOnFoot: false,
      })
      g.message = undefined
      if (app.ui.hidden === hud) app.ui.command('hide')
      app.ui.show()
      app.ui.hud.draw(1 / 60, false)
      // After teleporting from a walking or exterior camera the shadow
      // map can still be partial. Wait one draw for the mirrors and ponds,
      // otherwise the screenshot sometimes contains only their fallback.
      if (mode === 'cockpit' || p.id.startsWith('az-')) app.render(1 / 60, 0)
      const t = performance.now()
      app.render(1 / 60, 0)
      const ms = performance.now() - t
      const a = w.renderer.info,
        c = w.camera
      const jpg = hud ? null : w.renderer.domElement.toDataURL('image/jpeg', 0.97).split(',')[1]
      return {
        info: {
          id: p.id,
          mode,
          x,
          z,
          yaw,
          head: c.position.toArray().map((n) => +n.toFixed(3)),
          rot: c.rotation
            .toArray()
            .slice(0, 3)
            .map((n) => +n.toFixed(5)),
          fov: +c.fov.toFixed(2),
          hits: !!g.physics.test(x, z, mode === 'walk' ? 0.39 : 1.02, false),
          level: w.level,
          width: w.renderer.domElement.width,
          tri: a.render.triangles,
          calls: a.render.calls,
          geos: a.memory.geometries,
          tex: a.memory.textures,
          ms: +ms.toFixed(2),
          read: +(performance.now() - t).toFixed(2),
        },
        jpg,
      }
    }
    await document.fonts.ready
  })
  const results = []
  for (const pose of poses) {
    if (filter.length && !filter.includes(pose.id)) continue
    const { info, jpg } = await page.evaluate(([p, q]) => window.sample(p, q), [pose, process.env.LEVEL || 'High'])
    console.log(info.id, info.hits ? 'BLOCK' : 'clear', info.level, info.tri, info.calls, info.ms, info.read)
    const path = root + '/' + pose.id + '.jpg'
    if (jpg) writeFileSync(path, Buffer.from(jpg, 'base64'))
    else await page.screenshot({ path, quality: 96, type: 'jpeg' })
    results.push(info)
    writeFileSync(root + '/results.json', JSON.stringify(results, null, 1))
    if (errors.length) throw Error(errors.join('\n').slice(0, 980))
  }
} finally {
  await close()
}
