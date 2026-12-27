// node scripts/film/render.mjs [--portrait] [--board] [shot names...]
import { mkdirSync, writeFileSync, existsSync, renameSync, statSync } from 'node:fs'
import { launch } from '../qa/browser.mjs'
import { format } from './edit.mjs'

const args = process.argv.slice(2)
const board = args.includes('--board')
const selected = args.filter((t) => !t.startsWith('--'))
const take = format(args.includes('--portrait'))
const { edit, portrait } = take
const width = Number(process.env.W || (board ? (portrait ? 504 : 832) : take.width))
const height = Math.round((width * take.height) / take.width)
const quality = process.env.Q || (board ? 'Auto' : 'Ultra')
const dir = process.env.OUT || (board ? (portrait ? '.cache/portrait-board' : '.cache/board') : take.folder)
const sub = process.env.SAMPLES?.split(',').map(Number) ?? [0, 0.5, 1]
const shots = edit.filter((s) => selected.length === 0 || selected.includes(s.id))
if (!shots.length || selected.some((id) => !shots.some((s) => s.id === id))) throw Error('Unknown selection')
mkdirSync(dir, { recursive: true })
// Keep the portrait HUD legible at phone size without sacrificing a
// single output pixel. The game renderer honours the browser density.
const density = portrait && !board && width >= 900 ? 2 : 1
const { page, harness, close, errors } = await launch({
  width: width / density,
  height: height / density,
  density,
  video: true,
})
const start = Date.now()
try {
  await harness()
  await page.evaluate(async (q) => {
    window.take = await (await import('/scripts/film/stage.mjs')).studio(q)
  }, quality)
  console.log('Camera ready', width, height, quality)
  for (const s of shots) {
    const time = Date.now()
    const folder = dir + '/' + s.id
    mkdirSync(folder, { recursive: true })
    const jobs = board
      ? sub.map((f) => Math.round(f * (s.count - 1)))
      : Array.from({ length: s.count }, (_, i) => i)
    const file = (i) => folder + '/' + String(i).padStart(4, '0')
    const missing = jobs.filter((i) => {
      const p = file(i)
      return !existsSync(p + '.json') || !existsSync(p + '.jpg') || statSync(p + '.jpg').size < 2000
    })
    if (!missing.length) {
      console.log(s.id, 'already rendered')
      continue
    }
    await page.evaluate((s) => window.take.begin(s), s)
    let previous = -1
    for (const i of missing) {
      const t = Date.now()
      const result = await page.evaluate(
        ([prev, i]) => {
          for (let j = prev + 1; j < i; j++) window.take.direct(j, false)
          return window.take.direct(i)
        },
        [previous, i],
      )
      const { jpeg, ...data } = result
      if (!board && (data.dimensions[0] !== width || data.dimensions[1] !== height))
        throw Error('Render resolution mismatch')
      const frame = jpeg
        ? Buffer.from(jpeg, 'base64')
        : await page.screenshot({ type: 'jpeg', quality: 97, animations: 'disabled' })
      if (errors.length) throw Error(errors.join(', ').slice(-2000))
      const f = file(i)
      writeFileSync(f + '.part', frame)
      renameSync(f + '.part', f + '.jpg')
      writeFileSync(f + '.json', JSON.stringify(data))
      previous = i
      if (board || i % 10 === 0)
        console.log(s.id, i, '/', s.count, Date.now() - t, 'ms', data.position.map(Math.round), data.audio.cues)
    }
    console.log(
      'Cut',
      s.id,
      Math.round((Date.now() - time) / 1000) + 's',
      'elapsed',
      Math.round((Date.now() - start) / 1000) + 's',
    )
  }
} finally {
  await close()
}
