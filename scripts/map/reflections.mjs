// Offline only. Bake panoramas from the game's own geometry. No network imagery.
// Run without arguments for the villa. Pass "river" for the Guadalmina.
import { writeFileSync } from 'node:fs'
import { launch } from '../qa/browser.mjs'

const river = process.argv[2] === 'river'
if (process.argv.length > 2 && !river) throw Error("Expected 'river' or no arguments")
const size = river ? 288 : 384
const { page, close, errors, harness } = await launch({ width: size, height: size, video: true })
try {
  await harness()
  const count = await page.evaluate(
    async ({ size, river }) => {
      const { riverProbes } = await import('/src/mouth/survey.ts')
      const [{ GameApp }, { loadAssets }, { world, level, cos, sin }] = await Promise.all([
        import('/src/app.ts'),
        import('/src/world/assets.ts'),
        import('/src/azahar/site.ts'),
        import('/src/ui/theme.ts'),
      ])
      const app = new GameApp(
        document.querySelector('#scene'),
        document.querySelector('#ui'),
        await loadAssets(() => {}),
      )
      const { game: g, view } = app
      const { renderer, camera } = view
      const atlas = document.createElement('canvas')
      const width = river ? 768 : 1024,
        height = river ? width / 6 : width / 2
      const rows = river ? riverProbes.length : 2
      atlas.width = width
      atlas.height = height * rows * 2
      const output = atlas.getContext('2d')
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = size
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      g.roam()
      g.navigate()
      g.walking = true
      g.car.place({ x: -1431, z: 745, yaw: 0 })
      // The capture must not include yesterday's baked reflections.
      view.scene.traverse((node) => {
        if (node.material?.userData.probeMix) node.material.userData.probeMix.value = 0
      })
      const faces = [
        [1, 0, 0],
        [-1, 0, 0],
        [0, 1, 0],
        [0, -1, 0],
        [0, 0, 1],
        [0, 0, -1],
      ].map(([x, y, z]) => {
        const forward = camera.position.clone().set(x, y, z)
        const up = camera.position.clone().set(0, y ? 0 : 1, -y)
        const right = forward.clone().cross(up)
        return { forward, up, right }
      })
      const rotate = ({ x, y, z }) =>
        river
          ? camera.position.clone().set(x, y, z)
          : camera.position.clone().set(x * cos - z * sin, y, x * sin + z * cos)
      window.probe = (i) => {
        const pool = i % 2 === 1
        const { x, z } = river ? riverProbes[i % rows] : pool ? world(-18.4, 20.7) : world(-3.1, -5.4)
        Object.assign(g.walker, { x, z, yaw: 0, pitch: 0, speed: 0 })
        g.relocation++
        g.time = 7.75
        Object.assign(g.options, {
          quality: 'High',
          lighting: i < rows ? 'day' : 'night',
          rain: false,
          followOnFoot: false,
        })
        camera.up.set(0, 1, 0)
        view.prepare(1 / 60, 0)
        view.draw(0)
        // Exclude moving actors. The river strip starts just above water level.
        view.traffic.root.visible = false
        view.scene.getObjectByName('Paseo, deporte y aves').visible = false
        camera.position.set(x, river ? g.streets.surface(x, z) + 0.37 : level + (pool ? 1.52 : 1.75), z)
        camera.aspect = 1
        camera.fov = 90
        camera.updateProjectionMatrix()
        renderer.setSize(size, size, false)
        renderer.setRenderTarget(null)
        for (const face of faces) {
          if (river && face.forward.y < 0) continue
          camera.up.copy(rotate(face.up))
          camera.lookAt(rotate(face.forward).add(camera.position))
          renderer.render(view.scene, camera)
          ctx.drawImage(renderer.domElement, 0, 0)
          face.data = ctx.getImageData(0, 0, size, size).data
        }
        const strip = output.createImageData(width, height)
        const ray = camera.position.clone()
        for (let y = 0; y < height; y++) {
          const v = (y + 0.5) / height
          const lat = river ? (Math.PI / 3) * (1 - v) : Math.PI * (0.5 - v)
          for (let x = 0; x < width; x++) {
            const lng = Math.PI * 2 * ((x + 0.5) / width - 0.5)
            ray.set(Math.cos(lat) * Math.sin(lng), Math.sin(lat), Math.cos(lat) * Math.cos(lng))
            const axis = Math.max(Math.abs(ray.x), Math.abs(ray.y), Math.abs(ray.z))
            const face = faces.find((f) => f.forward.dot(ray) === axis)
            const pixel = (q) => Math.min(size - 1, Math.max(0, Math.floor((0.5 + (0.5 * q) / axis) * size)))
            const ix = pixel(face.right.dot(ray)),
              iy = pixel(-face.up.dot(ray))
            const k = 4 * (iy * size + ix)
            strip.data.set(face.data.subarray(k, k + 4), 4 * (y * width + x))
          }
        }
        output.putImageData(strip, 0, i * height)
      }
      window.finishAtlas = () => atlas.toDataURL('image/webp', 0.88).split(',')[1]
      return rows * 2
    },
    { size, river },
  )
  for (let row = 0; row < count; row++) {
    await page.evaluate((row) => window.probe(row), row)
    console.log('Rendered panorama', row + 1)
  }
  if (errors.length) throw Error(errors.join('\n'))
  const bytes = Buffer.from(await page.evaluate(() => window.finishAtlas()), 'base64')
  if (bytes.toString('ascii', 8, 12) !== 'WEBP') throw Error('Expected WebP output')
  writeFileSync(river ? 'public/art/river.webp' : 'public/art/azahar.webp', bytes)
  console.log('Baked game reflections', bytes.length)
} finally {
  await close()
}
