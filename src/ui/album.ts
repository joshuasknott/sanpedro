import { assetURL } from '../files.ts'
import { exportCredit, mapCredit } from './credits.ts'
import type { Session } from '../game/session.ts'
import { gameFonts } from './fonts.ts'
import { stories } from '../game/postcards.ts'
import { spots } from '../game/events.ts'
import { escapeText, icon } from './icons.ts'
import { language, tr } from '../i18n.ts'

const serial = (i: number) => String(i + 1).padStart(2, '0')

export function album(g: Session, index: number) {
  const spot = spots[index],
    story = stories[index],
    count = g.save.found.size
  const nav = (seq: string, label: string) =>
    `<button aria-label="${label}" data-act="${seq}" ${count < 2 ? 'disabled' : ''}>${icon(seq === 'older' ? 'back' : 'arrow', 20)}</button>`
  return `<section class="collection" lang="${language}" aria-label="${tr('Postcard album', 'Álbum de postales')}">
    <div class="panelHead">
      <button class="back" data-act="back">${icon('back', 18)}${tr('Map', 'Mapa')}</button>
      <div class="flip">${nav('older', tr('Previous postcard', 'Postal anterior'))}<span>${count} / ${spots.length} <span>${tr('collected', 'conseguidas')}</span></span>${nav('newer', tr('Next postcard', 'Postal siguiente'))}</div>
      <button class="print" data-act="print" aria-label="${tr('Download this postcard', 'Descargar esta postal')}">${icon('download', 19)}<span>${tr('Save', 'Guardar')}</span></button>
    </div>
    <article class="souvenir">
      <div class="postcardPicture">
        <img data-print alt="${escapeText(spot.name)} ${tr('in the game', 'en el juego')}" src="${assetURL('postcards/' + (index + 1) + '.webp')}" width="1920" height="1080">
        <button class="retryCard" data-act="retryCard" hidden>${icon('reset', 18)} ${tr('Retry postcard', 'Reintentar postal')}</button>
      </div>
      <footer>
        <div><p>№ ${serial(index)} <i></i> ${escapeText(story.area)}</p><h2>${escapeText(spot.name)}</h2></div>
        <p>${escapeText(story.line)}</p>
      </footer>
    </article>
  </section>`
}

export function bindPostcard(layer: HTMLElement) {
  const img = layer.querySelector<HTMLImageElement>('[data-print]')!
  const retry = layer.querySelector<HTMLButtonElement>('.retryCard')!
  const failed = () => {
    retry.hidden = false
  }
  img.addEventListener('error', failed)
  img.addEventListener('load', () => {
    retry.hidden = true
  })
  if (img.complete && !img.naturalWidth) failed()
}

export function retryPostcard(img: HTMLImageElement) {
  const url = new URL(img.src)
  // A cached failed response would immediately reject another decode().
  if (url.protocol === 'https:' || url.protocol === 'http:') url.searchParams.set('retry', String(Date.now()))
  img.src = url.href
}

function emit(canvas: HTMLCanvasElement, name: string, jpeg = false) {
  canvas.toBlob(
    (blob) => {
      if (!blob) return
      const link = document.createElement('a')
      link.href = URL.createObjectURL(blob)
      // A non-Unicode system locale can cause Chromium to replace the
      // whole suggested filename, including its extension, with "download".
      const filename = name
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .replace(/[^a-zA-Z0-9 .-]+/g, '-')
      link.download = 'San Pedro - ' + filename + (jpeg ? '.jpg' : '.png')
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 12000)
    },
    jpeg ? 'image/jpeg' : 'image/png',
    0.96,
  )
}

export function savePhoto(image: HTMLCanvasElement, name: string) {
  const c = document.createElement('canvas')
  c.width = image.width
  c.height = image.height
  const ctx = c.getContext('2d')
  if (!ctx) return
  ctx.drawImage(image, 0, 0)
  const size = Math.max(10, Math.min(21, Math.round(c.width / 110)))
  ctx.font = '600 ' + size + 'px Manrope, sans-serif'
  ctx.shadowColor = '#000'
  ctx.shadowBlur = size * 0.35
  ctx.fillStyle = '#ffffffec'
  const lines = c.width < 810 ? mapCredit : exportCredit
  let y = c.height - size * (0.9 + (lines.length - 1) * 1.32)
  for (const line of lines) {
    for (let n = 0; n < 2; n++) ctx.fillText(line, size, y, c.width - 2 * size)
    y += size * 1.32
  }
  emit(c, name)
}

export async function savePostcard(image: HTMLImageElement, index: number) {
  const { area, line } = stories[index],
    name = spots[index].name
  if (image.complete && !image.naturalWidth) retryPostcard(image)
  await Promise.all([image.decode(), gameFonts()])
  if (!image.isConnected) return
  const w = 1920,
    margin = 46,
    scene = 1080
  const c = document.createElement('canvas')
  c.width = w + margin * 2
  c.height = scene + 336
  const ctx = c.getContext('2d')
  if (!ctx) throw Error('Postcard canvas unavailable')
  ctx.fillStyle = '#fff9ec'
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.drawImage(image, margin, margin, w, scene)
  ctx.fillStyle = '#bc471e'
  ctx.font = '800 22px Manrope, sans-serif'
  ctx.letterSpacing = '3px'
  ctx.fillText('№ ' + serial(index) + '   /   ' + area.toUpperCase(), margin, 1207, 810)
  ctx.fillStyle = '#132431'
  ctx.letterSpacing = '-2px'
  ctx.font = 'italic 900 98px "Barlow Condensed", sans-serif'
  ctx.fillText(name.toUpperCase(), margin, 1306, 830)
  ctx.letterSpacing = '0px'
  // Keep the caption in the three rows above the map credits.
  const words = line.split(' ')
  const rows: string[] = []
  for (let size = 36; size > 0; size--) {
    ctx.font = '600 ' + size + 'px Manrope, sans-serif'
    rows.length = 0
    let row = ''
    for (const word of words) {
      if (ctx.measureText(row + word).width > 984) {
        rows.push(row.trim())
        row = ''
      }
      row += word + ' '
    }
    rows.push(row.trim())
    if (rows.length <= 3) break
  }
  rows.forEach((row, i) => ctx.fillText(row, 972, 1205 + i * 51))
  ctx.fillStyle = '#5a625f'
  ctx.font = '600 17px Manrope, sans-serif'
  ctx.fillText(exportCredit[0], margin, c.height - 54, 1280)
  ctx.fillText(exportCredit[1], margin, c.height - 30, 1280)
  ctx.textAlign = 'right'
  ctx.fillStyle = '#132431'
  ctx.letterSpacing = '2px'
  ctx.font = '800 19px Manrope, sans-serif'
  ctx.fillText('SAN PEDRO DE ALCÁNTARA    /    COSTA DEL SOL', w + margin, c.height - 36)
  emit(c, name, true)
}
