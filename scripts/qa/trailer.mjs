// Inspect the packaged or hosted film viewer without instantiating the game.
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { launch } from './browser.mjs'

const remote = process.argv.find((s) => /^https?:\/\//.test(s))
const { page, base, close } = await launch({ built: true })
const target = new URL('trailer/', remote || base)
const cache = '.cache/player-' + (remote ? 'live' : 'dist')
mkdirSync(cache, { recursive: true })
const requests = []
page.on('request', (r) => requests.push(new URL(r.url()).pathname))
page.setDefaultTimeout(20000)
const film = page.locator('video')
const control = page.locator('#watch')

async function check(width, height, cut, vertical) {
  await page.setViewportSize({ width, height })
  const path = vertical ? 'vertical.html' : 'launch.html'
  const file = new URL(path, target)
  await page.goto(cut.endsWith('.html') ? file.href : cut ? new URL('?cut=' + cut, target).href : target.href)
  const selector = vertical ? '#vertical' : '#wide'
  await page.waitForSelector(selector + '[aria-pressed=true]')
  assert.equal(page.url(), file.href)
  assert.match(await page.title(), vertical ? /Vertical cut/ : /Launch trailer/)
  await page.evaluate(async () => {
    await document.fonts.ready
    const poster = new Image()
    poster.src = document.querySelector('video').poster
    await poster.decode()
  })
  assert.ok(await control.isVisible())
  const layout = await page.evaluate(() => {
    const { clientHeight, clientWidth, scrollHeight, scrollWidth } = document.documentElement
    const ids = ['header', '#theatre', 'footer']
    const rectangles = ids.map((id) => document.querySelector(id).getBoundingClientRect().toJSON())
    return { clientHeight, clientWidth, scrollHeight, scrollWidth, rectangles }
  })
  const [header, screen, footer] = layout.rectangles
  assert.ok(layout.scrollHeight <= height + 1 && layout.scrollWidth <= width + 1, JSON.stringify(layout))
  assert.ok(header.bottom <= screen.top && footer.top >= screen.bottom, JSON.stringify(layout))
  assert.ok(Math.abs(screen.width / screen.height - (vertical ? 9 / 16 : 16 / 9)) < 0.01)
  assert.ok(await page.locator('.brand img').evaluate((img) => img.naturalWidth > 0))
  const mp4 = vertical ? 'san-pedro-vertical.mp4' : 'san-pedro.mp4'
  assert.ok((await page.locator('#download').getAttribute('href')).endsWith('/media/' + mp4))
  // These are tags the server sends to a social crawler, before JS runs.
  const response = await page.request.get(cut.endsWith('.html') ? file.href : target.href)
  assert.ok(response.ok())
  const html = await response.text()
  const meta = (key) => html.match(new RegExp('<meta property="og:' + key + '" content="([^"]+)"'))?.[1]
  if (cut.endsWith('.html')) {
    assert.ok(meta('url')?.endsWith('/trailer/' + path))
    assert.ok(html.includes('<link rel="canonical" href="' + meta('url') + '"'))
    assert.ok(meta('video')?.endsWith('/media/' + mp4))
    assert.equal(meta('video:width'), vertical ? '1080' : '1920')
    assert.equal(meta('video:height'), vertical ? '1920' : '1080')
    assert.equal(meta('type'), 'video.other')
  } else {
    assert.equal(meta('type'), 'website')
    assert.ok(meta('image'))
    assert.equal(meta('video'), undefined)
  }
  assert.equal(await page.locator('.play').evaluate((a) => a.href), new URL('../', target).href)
  await page.screenshot({ path: cache + '/' + width + '-' + (cut || 'auto') + '.png' })
}
async function watch(seconds, vertical) {
  await control.click()
  await page.waitForFunction(() => document.querySelector('video').currentTime > 0.15)
  assert.ok(
    await film.evaluate((v, expect) => v.controls && !v.paused && Math.abs(v.duration - expect) < 0.12, seconds),
  )
  assert.equal(await film.evaluate((v) => v.videoWidth < v.videoHeight), vertical)
  await film.evaluate((v) => {
    v.currentTime = v.duration - 0.3
  })
  await control.waitFor({ state: 'visible' })
  assert.equal(await page.locator('#problem').isVisible(), false)
}
try {
  for (const [width, height] of [
    [320, 568],
    [375, 667],
    [390, 844],
    [412, 916],
    [768, 1024],
    [844, 390],
    [1024, 640],
    [1440, 900],
  ]) {
    await check(width, height, '', width <= 720)
  }
  await check(390, 844, 'wide', false)
  await check(1440, 900, 'vertical', true)
  await check(390, 844, 'launch.html', false)
  await check(1440, 900, 'vertical.html', true)
  assert.ok(!requests.some((url) => url.endsWith('.mp4')), 'loaded film data before play')
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true })
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true })
  })
  await page.locator('#share').click()
  assert.equal(await page.locator('#manual').inputValue(), new URL('vertical.html', target).href)
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('#manual').isVisible(), false)
  await watch(19, true)
  await page.locator('#wide').click()
  assert.equal(page.url(), new URL('launch.html', target).href)
  await page.reload()
  await page.waitForSelector('#wide[aria-pressed=true]')
  await watch(42, false)
  assert.equal(
    requests.some((path) => /\/(data|art|postcards|audio)\//.test(path)),
    false,
  )
  console.log('Both films decoded, replayed to the poster and stayed isolated from the game.', cache)
} finally {
  await close()
}
