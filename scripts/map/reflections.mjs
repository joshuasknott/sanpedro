// Offline only. Bake panoramas from the game's own geometry. No network imagery.
// Run without arguments for the villa. Pass "river" for the Guadalmina
// "street" for the four daylight window reflections, or "pools" for
// individual ground-level panoramas of the mapped swimming pools.
import { writeFileSync } from 'node:fs'
import { launch } from '../qa/browser.mjs'

const river = process.argv[2] === 'river'
const street = process.argv[2] === 'street'
const pools = process.argv[2] === 'pools'
if (process.argv.length > 2 && !river && !street && !pools)
  throw Error("Expected 'river', 'street', 'pools' or no arguments")
const size = pools ? 72 : river ? 288 : 384
const { page, close, errors, harness } = await launch({ width: size, height: size, video: true })
try {
  await harness()
  const count = await page.evaluate(
    async ({ size, river, street, pools }) => {
      const { poolAtlas, stripAt, poolProbes } = await import('/src/estates/glints.ts')
      const { pools: courts, waterHeight } = await import('/src/estates/pools.ts')
      const { windowProbes, probeHeight } = await import('/src/world/windows.ts')
      const { villaProbes } = await import('/src/azahar/reflections.ts')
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
      const basins = pools ? poolProbes(courts(g.streets, [])) : []
      const { renderer, camera } = view
      const atlas = document.createElement('canvas')
      const frameWidth = street ? 512 : river ? 768 : 1024,
        // Equal-area latitude for the villa keeps the most pixels on
        // the distant horizon. Six views occupy less than the old four.
        frameHeight = street ? 512 : river ? frameWidth / 6 : 336
      const rows = river ? riverProbes.length : villaProbes.length
      atlas.width = pools ? poolAtlas.width : street ? 2 * frameWidth : frameWidth
      atlas.height = pools ? poolAtlas.height : street ? 2 * frameHeight : frameHeight * rows * 2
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
        river || street || pools
          ? camera.position.clone().set(x, y, z)
          : camera.position.clone().set(x * cos - z * sin, y, x * sin + z * cos)
      window.probe = (i) => {
        const villa = villaProbes[i % villaProbes.length]
        const { width, height, left, top } = pools ? stripAt(i) : { width: frameWidth, height: frameHeight }
        const { x, z } = pools
          ? basins[i]
          : street
            ? windowProbes[i]
            : river
              ? riverProbes[i % rows]
              : world(villa[0], villa[2])
        Object.assign(g.walker, { x, z, yaw: 0, pitch: 0, speed: 0 })
        g.relocation++
        g.time = 7.75
        Object.assign(g.options, {
          quality: 'High',
          lighting: pools || street || i < rows ? 'day' : 'night',
          rain: false,
          followOnFoot: false,
        })
        camera.up.set(0, 1, 0)
        view.prepare(1 / 60, 0)
        view.draw(0)
        // Exclude moving actors. The river strip starts just above water level.
        view.traffic.root.visible = false
        view.scene.getObjectByName('Paseo, deporte y aves').visible = false
        if (pools) view.rig.root.visible = false
        camera.position.set(
          x,
          pools
            ? waterHeight(g.streets, basins[i].pool) + 0.28
            : street
              ? g.streets.surface(x, z) + probeHeight
              : river
                ? g.streets.surface(x, z) + 0.37
                : level + villa[1],
          z,
        )
        camera.aspect = 1
        camera.fov = 90
        camera.updateProjectionMatrix()
        renderer.setSize(size, size, false)
        renderer.setRenderTarget(null)
        for (const face of faces) {
          if ((river || pools) && face.forward.y < 0) continue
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
          // Quadratic spacing keeps buildings and hedges near the horizon sharp.
          const lat = pools
            ? Math.asin((1 - y / (height - 1)) ** 2)
            : river
              ? (Math.PI / 3) * (1 - v)
              : Math.asin(1 - 2 * v)
          for (let x = 0; x < width; x++) {
            if (street) {
              // Decode a Y-up octahedron. Bake a two-texel gutter to
              // keep the edges clear of the neighbouring panorama.
              const a = 2 * ((x - 1.5) / (width - 4)) - 1
              const b = 1 - 2 * ((y - 1.5) / (height - 4))
              const h = 1 - Math.abs(a) - Math.abs(b)
              const t = Math.max(-h, 0)
              ray.set(a - Math.sign(a) * t, h, b - Math.sign(b) * t)
            } else {
              // Wrap a column on either side of each pool to stop atlas bleed at the seam.
              const u = pools ? (x - 0.5) / (width - 2) : (x + 0.5) / width
              const lng = Math.PI * 2 * (u - 0.5)
              ray.set(Math.cos(lat) * Math.sin(lng), Math.sin(lat), Math.cos(lat) * Math.cos(lng))
            }
            const axis = Math.max(Math.abs(ray.x), Math.abs(ray.y), Math.abs(ray.z))
            const face = faces.find((f) => f.forward.dot(ray) === axis)
            const pixel = (q) => Math.min(size - 1, Math.max(0, Math.floor((0.5 + (0.5 * q) / axis) * size)))
            const ix = pixel(face.right.dot(ray)),
              iy = pixel(-face.up.dot(ray))
            const k = 4 * (iy * size + ix)
            strip.data.set(face.data.subarray(k, k + 4), 4 * (y * width + x))
          }
        }
        if (pools) output.putImageData(strip, left, top)
        else if (street) output.putImageData(strip, (i % 2) * width, Math.floor(i / 2) * height)
        else output.putImageData(strip, 0, i * height)
      }
      window.finishAtlas = () => atlas.toDataURL('image/webp', 0.88).split(',')[1]
      return pools ? basins.length : street ? windowProbes.length : rows * 2
    },
    { size, river, street, pools },
  )
  for (let row = 0; row < count; row++) {
    await page.evaluate((row) => window.probe(row), row)
    console.log('Rendered panorama', row + 1)
  }
  if (errors.length) throw Error(errors.join('\n'))
  const bytes = Buffer.from(await page.evaluate(() => window.finishAtlas()), 'base64')
  if (bytes.toString('ascii', 8, 12) !== 'WEBP') throw Error('Expected WebP output')
  writeFileSync(
    pools
      ? 'public/art/pools.webp'
      : street
        ? 'public/art/street.webp'
        : river
          ? 'public/art/river.webp'
          : 'public/art/azahar.webp',
    bytes,
  )
  console.log('Baked game reflections', bytes.length)
} finally {
  await close()
}
