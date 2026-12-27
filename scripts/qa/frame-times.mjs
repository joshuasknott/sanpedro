// Run from the checkout to measure, even when this script lives in another checkout.
// CHROMIUM_GPU=native LEVEL=High CASES=walk,drive REPORT=baseline node scripts/qa/frame-times.mjs
import { mkdirSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { launch } from './browser.mjs'

// Fixed poses in metres and radians. See docs/frame-times.md for directions.
export const routes = {
  walk: { x: -1403.75, z: 978.07, yaw: -2.50535 },
  drive: { drive: true, x: -1305.223, z: 1097.989, yaw: -2.273454 },
  beach: { x: -1469, z: 2127, yaw: -1.17 },
  // CASES=calle16-walk,calle16-drive uses fixed world poses across checkouts.
  'calle16-walk': { x: -1425.11, z: 960.657, yaw: -2.506494 },
  'calle16-drive': { drive: true, x: -1427.042, z: 954.035, yaw: -2.506494 },
  // Shorter straights. Press and release W at these speeds (m/s) to stay
  // on the approach for 20 seconds without changing the car or steering.
  'calle9-drive': { drive: true, x: -1435.571, z: 1789.414, yaw: 2.784471, throttleBand: [3.5, 5.5] },
  'calle3-walk': { x: -489.135, z: 1201.771, yaw: -2.429184 },
  'calle8-drive': { drive: true, x: -1583.167, z: 1242.076, yaw: -3.076666, throttleBand: [5, 7] },
}

function distribution(ms) {
  const a = ms.toSorted((x, y) => x - y)
  const n = a.length
  const rank = (p) => a[Math.ceil(p * n) - 1]
  return { median: (a[(n - 1) >> 1] + a[n >> 1]) / 2, p95: rank(0.95), p99: rank(0.99), max: a[n - 1] }
}

export function summarize(rafMs, callbackMs) {
  const frames = rafMs.length
  if (
    !frames ||
    frames !== callbackMs.length ||
    !rafMs.every((ms) => Number.isFinite(ms) && ms > 0) ||
    !callbackMs.every((ms) => Number.isFinite(ms) && ms >= 0)
  )
    throw Error('Missing or invalid frame intervals')
  const elapsedMs = Math.round(rafMs.reduce((sum, ms) => sum + ms, 0) * 1000) / 1000
  return {
    frames,
    elapsedMs,
    fps: (1000 * frames) / elapsedMs,
    frameMs: distribution(rafMs),
    over33_3ms: rafMs.filter((ms) => ms > 33.3).length,
    over50ms: rafMs.filter((ms) => ms > 50).length,
    callbackMs: distribution(callbackMs),
  }
}

// One browser-side call per run. No readbacks, GPU fences or Playwright traffic during sampling.
async function measure({ drive, pose, throttleBand = [8, 11], level, warmupMs, durationMs }) {
  const [{ GameApp }, { loadAssets }, { gameFonts }, { prepareDriveAudio }] = await Promise.all([
    import('/src/app.ts'),
    import('/src/world/assets.ts'),
    import('/src/ui/fonts.ts'),
    import('/src/sound/index.ts'),
    import('/src/ui/theme.ts'),
  ])
  prepareDriveAudio()
  const [assets] = await Promise.all([loadAssets(() => {}), gameFonts()])
  const canvas = document.querySelector('#scene')
  const app = new GameApp(canvas, document.querySelector('#ui'), assets)
  const g = app.game
  g.roam()
  g.navigate()
  g.walking = !drive
  if (g.walking) {
    g.car.place({ x: -1431, z: 745, yaw: 0 })
    Object.assign(g.walker, pose, { pitch: -0.055, speed: 0, steps: 0 })
  } else g.car.place(pose)
  g.relocation++
  g.time = 7.75
  g.message = undefined
  Object.assign(g.options, { quality: level, lighting: 'day', camera: 0, rain: false, followOnFoot: false })
  app.ui.show()
  await document.fonts.ready
  const gl = app.view.renderer.getContext()
  const debug = gl.getExtension('WEBGL_debug_renderer_info')
  const renderer = gl.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER)
  const software = /swiftshader|llvmpipe|softpipe|software|lavapipe|basic render|\bwarp\b/i.test(renderer)
  const graphics = {
    renderer,
    software: software || (debug ? false : null),
    unmasked: !!debug,
  }
  app.render(0, 0)
  const drawingWidth = gl.drawingBufferWidth
  const drawingHeight = gl.drawingBufferHeight
  const selectedLevel = app.view.level
  const position = () => {
    const { x, z, yaw, speed } = g.focus
    return { x, z, yaw, speed, time: g.time }
  }
  let held = false
  function throttle(down) {
    if (down === held) return
    held = down
    window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code: 'KeyW', key: 'w' }))
  }

  const rafMs = []
  const callbackMs = []
  const steps = []
  const frame = app.frame
  const step = g.step.bind(g)
  let impacts = 0
  let ticks = 0
  g.step = (dt, input) => {
    ticks++
    step(dt, input)
    if (drive && g.car.impact > 0) impacts++
  }
  let warm, moving, first, previous, start, last, wallStart, wallEnd
  let preroll = 0
  let distanceM = 0
  let stalledSeconds = 0
  let longestStallSeconds = 0
  try {
    await new Promise((resolve, reject) => {
      canvas.addEventListener('webglcontextlost', () => reject(Error('WebGL context lost')))
      // GameApp schedules its own next callback. Keep the shipping input, dt clamp,
      // fixed steps, audio, HUD, camera, quality and draw paths intact.
      app.frame = (t) => {
        try {
          ticks = 0
          const begin = performance.now()
          frame(t)
          const cost = performance.now() - begin
          if (app.rendered !== t || !g.active || app.ui.hud.root.hidden || document.hidden)
            throw Error('Gameplay interrupted or frame skipped')
          if (app.view.level !== selectedLevel || canvas.width !== drawingWidth || canvas.height !== drawingHeight)
            throw Error('Graphics changed during run')
          // Exclude first-use shader setup, then warm at rest and take a rolling start.
          if (++preroll <= 3) return
          warm ??= t
          if (t - warm < warmupMs) return
          moving ??= g.time
          if (g.walking || g.car.speed < throttleBand[0]) throttle(true)
          else if (g.car.speed >= throttleBand[1]) throttle(false)
          if (g.time - moving < 0.4) return
          const now = position()
          if (!start) {
            first = previous = t
            wallStart = begin
            start = last = now
            return
          }
          // N intervals require N+1 rendered callbacks. Round only timestamp
          // subtraction noise so an exact 33.3 ms interval stays on the boundary.
          rafMs.push(Math.round((t - previous) * 1000) / 1000)
          callbackMs.push(Math.round(cost * 1000) / 1000)
          steps.push(ticks)
          const moved = Math.hypot(now.x - last.x, now.z - last.z)
          const dt = now.time - last.time
          distanceM += moved
          if (dt > 0) stalledSeconds = moved < 0.25 * dt ? stalledSeconds + dt : 0
          longestStallSeconds = Math.max(longestStallSeconds, stalledSeconds)
          previous = t
          last = now
          if (t - first >= durationMs) {
            wallEnd = begin
            resolve()
          }
        } catch (error) {
          reject(error)
        }
      }
      app.start()
    })
  } finally {
    app.stop()
    throttle(false)
  }
  if (gl.isContextLost()) throw Error('WebGL context lost')
  return {
    ...graphics,
    quality: g.options.quality,
    selectedLevel,
    drawingWidth,
    drawingHeight,
    warmupMs: first - warm,
    wallElapsedMs: wallEnd - wallStart,
    start,
    end: last,
    distanceM,
    impacts,
    displacementM: Math.hypot(last.x - start.x, last.z - start.z),
    longestStallSeconds,
    simulationSeconds: last.time - start.time,
    simulationSteps: steps.reduce((total, n) => total + n, 0),
    samples: { rafMs, callbackMs, steps },
  }
}

async function main() {
  const env = process.env
  const width = Number(env.WIDTH ?? 1280)
  const height = Number(env.HEIGHT ?? 720)
  const level = env.LEVEL ?? 'High'
  const durationMs = Number(env.DURATION_MS ?? 10000)
  const warmupMs = Number(env.WARMUP_MS ?? 2000)
  const cases = (env.CASES ?? 'walk,drive').split(',').map((s) => s.trim())
  const name = env.REPORT ?? 'frame-times'
  if (
    ![width, height, durationMs, warmupMs].every(Number.isSafeInteger) ||
    Math.min(width, height, durationMs) < 1 ||
    warmupMs < 0
  )
    throw Error('Use positive integer WIDTH, HEIGHT, DURATION_MS and nonnegative WARMUP_MS')
  if (!['Eco', 'High', 'Ultra'].includes(level)) throw Error('LEVEL must be Eco, High or Ultra')
  if (cases.some((id) => !Object.hasOwn(routes, id))) throw Error('CASES must use ' + Object.keys(routes).join(','))
  if (!/^[\w.-]+$/.test(name)) throw Error('REPORT must be a filename stem')
  mkdirSync('.cache', { recursive: true })
  const path = '.cache/' + name + '.json'
  const config = { width, height, level, durationMs, warmupMs, cases, gpu: env.CHROMIUM_GPU || 'swiftshader' }
  // browser.mjs uses video only to allow slow shader compilation. No recording.
  const { page, browser, harness, close, errors } = await launch({ width, height, video: true })
  const report = {
    created: new Date().toISOString(),
    browser: browser.version(),
    config,
    metric:
      'Rendered GameApp rAF intervals. Display presentation is unobserved. Callback time includes driver waits.',
    results: [],
  }
  try {
    for (const id of cases) {
      const { drive = false, throttleBand, ...pose } = routes[id]
      console.log('Starting', id, level, path)
      await harness()
      let timeout
      try {
        const data = await Promise.race([
          page.evaluate(measure, { drive, pose, throttleBand, level, durationMs, warmupMs }),
          new Promise((_, reject) => {
            timeout = setTimeout(() => reject(Error('Gameplay timed out')), durationMs + warmupMs + 240000)
          }),
        ])
        const summary = summarize(data.samples.rafMs, data.samples.callbackMs)
        const valid =
          summary.frames >= 2 &&
          data.simulationSteps > 0 &&
          data.impacts === 0 &&
          data.longestStallSeconds < 0.5 &&
          data.displacementM >= Math.max(0.1, data.simulationSeconds * (drive ? 2 : 1)) &&
          !errors.length
        report.results.push({ id, valid, ...summary, ...data })
        console.log(id, data.renderer, data.drawingWidth, data.drawingHeight, summary, data.distanceM, 'm', {
          impacts: data.impacts,
          valid,
        })
        if (!valid) process.exitCode = 1
      } finally {
        clearTimeout(timeout)
      }
    }
  } catch (error) {
    report.error = error.message
    throw error
  } finally {
    await close().finally(() => writeFileSync(path, JSON.stringify({ ...report, errors }, null, 2)))
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main()
