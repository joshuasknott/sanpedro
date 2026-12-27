import { existsSync, readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'

const candidates = [
  process.env.CHROMIUM_PATH,
  chromium.executablePath(),
  '/usr/bin/chromium',
  '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
]

export async function launch({
  built = false,
  url,
  width = 1280,
  height = 720,
  mobile = false,
  video = false,
  layoutOnly = false,
  density = 1,
} = {}) {
  const executablePath = candidates.find((p) => p && existsSync(p))
  if (!executablePath) throw Error('Set CHROMIUM_PATH to your Chromium executable')
  const cfg = { host: '127.0.0.1', port: 0, strictPort: false }
  const controlled = {
    name: 'inspect-game',
    configureServer(dev) {
      dev.middlewares.use('/qa.html', (_req, res) => {
        res.setHeader('Content-Type', 'text/html; charset=utf-8')
        res.end(
          readFileSync('index.html', 'utf8')
            .replace(/<script type="module".*?<\/script>/, '')
            .replace(/<link rel="preload"[^>]*>/, '')
            .replace('id="loader"', 'id="loader" hidden'),
        )
      })
    },
  }
  const { preview, createServer } = url ? {} : await import('vite')
  const server = url
    ? undefined
    : built
      ? await preview({ preview: cfg, logLevel: 'error' })
      : await createServer({
          cacheDir: '.cache/qa-vite',
          server: { ...cfg, watch: null },
          plugins: [controlled],
          logLevel: 'error',
        })
  if (!built) await server?.listen()
  const base = url || server.resolvedUrls.local[0]
  const args = [
    '--disable-dev-shm-usage',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--disable-component-update',
  ]
  const mesa = !layoutOnly && process.env.CHROMIUM_GPU === 'mesa'
  if (layoutOnly) args.push('--disable-gpu', '--disable-software-rasterizer')
  else if (mesa)
    args.push(
      '--use-gl=angle',
      '--use-angle=gl',
      '--ozone-platform=x11',
      '--disable-vulkan',
      '--ignore-gpu-blocklist',
    )
  else if (!process.env.CHROMIUM_GPU)
    args.push('--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader')
  if (video) args.push('--disable-gpu-watchdog')
  let browser
  try {
    browser = await chromium.launch({ executablePath, headless: !mesa, args })
  } catch (err) {
    await server?.close()
    throw err
  }
  const page = await browser.newPage({
    viewport: { width, height },
    isMobile: mobile,
    hasTouch: mobile,
    deviceScaleFactor: density,
  })
  page.setDefaultTimeout(240_000)
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e)
  })
  page.on('console', (m) => {
    if (m.type() === 'error' || /WebGL: (INVALID_|OUT_OF_MEMORY|too many errors)/.test(m.text())) {
      if (errors.length < 20) errors.push(m.text())
    }
    if (m.type() !== 'debug') console.log(m.type(), m.text().slice(0, 2000))
  })
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + r.url())
  })
  async function harness() {
    await page.goto(base + 'qa.html')
  }
  const close = async () => {
    await browser.close()
    await server?.close()
    if (errors.length) throw Error(errors.join('\n').slice(0, 3200))
  }
  return { page, base, harness, browser, errors, close }
}
