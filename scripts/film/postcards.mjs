import { launch } from '../qa/browser.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
// Match spots in game/events.ts. Camera (east, height, south), subject (east, height, south),
// vertical field of view, sky. Heights are metres above the sampled surface.
const choices = [
  [-1464, 1.35, 2125, -1360, 4, 2130, 36, 'evening'],
  [-1597, 2.4, 1169, -1581, 2, 1260, 49, 'day'],
  [-1450, 11, 852, -1431, 7.35, 876, 48, 'evening'],
  [-1116, 1.7, 1801, -1190, 3, 1848, 55, 'day'],
  [-527, 10.6, 1364, -494, 6, 1318, 41, 'day'],
  [-229, 17.2, 902, -198, 2.1, 893, 49, 'evening'],
  [109, 2.4, 727, 129, 3.8, 743, 54, 'night'],
  [822, 2, 285, 852, 3, 259, 40, 'day'],
  [-64, 8.5, -262, -85, 6, -219, 45, 'evening'],
  [-137, 1.8, -757, -169, 6.1, -752, 53, 'evening'],
  [-2219, 12, 2069, -2203, 7.8, 2090, 46, 'day'],
  [-1707, 35, 2359, -1623, 6, 2259, 47, 'day'],
]
const width = Number(process.env.W || 1920),
  height = Math.round((width * 9) / 16)
const folder = process.env.FOLDER || 'postcards'
mkdirSync('.cache/' + folder, { recursive: true })
const { harness, page, close } = await launch({ width, height, video: true })
mkdirSync('public/postcards', { recursive: true })
try {
  await harness()
  await page.evaluate(async (q) => {
    const [{ WorldView }, { loadAssets }] = await Promise.all([
      import('/src/view/scene.ts'),
      import('/src/world/assets.ts'),
    ])
    const world = (window.world = new WorldView(document.querySelector('canvas'), await loadAssets(() => {})))
    const g = world.game
    g.options.quality = q
    world.showGuide = false
    g.roam()
    window.take = ([x, h, z, u, dh, v, fov, mode = 'day']) => {
      g.walking = true
      Object.assign(g.walker, { x, z, yaw: 0, pitch: 0 })
      g.options.lighting = mode
      g.time = 34.23
      g.relocation++
      const ground = (x, z) => Math.max(0, g.streets.height(x, z))
      world.prepare(0.016, 0)
      world.rig.root.visible = false
      const c = world.camera
      c.position.set(x, h + ground(x, z), z)
      c.fov = fov
      c.updateProjectionMatrix()
      c.lookAt(u, dh + ground(u, v), v)
      world.draw(0)
      return world.renderer.domElement.toDataURL('image/jpeg', 0.97).split(',')[1]
    }
  }, process.env.Q || 'Ultra')
  const ids = process.argv.slice(2).length ? process.argv.slice(2).map(Number) : Object.keys(choices).map(Number)
  for (const i of ids) {
    const start = Date.now()
    const img = await page.evaluate((shot) => window.take(shot), choices[i])
    writeFileSync('.cache/' + folder + '/' + String(i).padStart(2, '0') + '.jpg', Buffer.from(img, 'base64'))
    execFileSync('ffmpeg', [
      '-v',
      'error',
      '-y',
      '-i',
      '.cache/' + folder + '/' + String(i).padStart(2, '0') + '.jpg',
      '-quality',
      '91',
      '-compression_level',
      '6',
      'public/postcards/' + (i + 1) + '.webp',
    ])
    console.log(i, 'done', Date.now() - start)
  }
} finally {
  await close()
}
