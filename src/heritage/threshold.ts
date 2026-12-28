import { random } from '../math.ts'
import { Batch, canvasTexture, colorMaterial } from '../world/batch.ts'
import type { Frame, Site } from './site.ts'
import { paintTrack, workTrack } from './workTrack.ts'

// A single close-range sheet for the gate apron and the temporary works board.
// The scope follows Urbanplan's project description. The board and elevation
// are illustrative, with no copied artwork, permit number or contact details.
function finishes() {
  const { ctx, texture } = canvasTexture(512, 1024)
  texture.name = 'Guadalmina · acceso de obra'
  texture.anisotropy = 4
  const rand = random(553105)
  ctx.fillStyle = '#aea597'
  ctx.fillRect(0, 0, 512, 512)
  // Concrete pours, damp joints, pale dust and two slightly turning wheel paths.
  for (const x of [0, 171, 341])
    for (const y of [0, 176, 352]) {
      ctx.fillStyle = rand() < 0.5 ? '#b8b1a4' : '#b2ab9f'
      ctx.fillRect(x, y, 169, 174)
      ctx.fillStyle = '#81796f'
      ctx.fillRect(x, y, 1, 174)
      ctx.fillRect(x, y, 169, 1)
    }
  for (const side of [-1, 1]) {
    const x = 256 + side * 66
    for (let k = 0; k < 24; k++) {
      const u = x + rand() * 40 - 20
      ctx.strokeStyle = 'rgba(58,49,40,.043)'
      ctx.lineWidth = 5 + rand() * 16
      ctx.beginPath()
      ctx.moveTo(u, 0)
      ctx.quadraticCurveTo(u + 11, 195, u - 68 - rand() * 75, 512)
      ctx.stroke()
    }
    ctx.fillStyle = '#d5b263'
    ctx.fillRect(252 + side * 223, 0, 8, 512)
  }
  for (let i = 0; i < 3600; i++) {
    ctx.fillStyle = i % 3 ? 'rgba(255,243,213,.16)' : 'rgba(67,55,39,.15)'
    ctx.fillRect(rand() * 512, rand() * 512, 1 + rand() * 5, 1 + rand() * 3)
  }
  // Slotted channel at the gate, short of both stone piers.
  ctx.fillStyle = '#615f56'
  ctx.fillRect(19, 98, 474, 14)
  ctx.fillStyle = '#a09f94'
  for (let i = 21; i < 491; i += 4) ctx.fillRect(i, 99, 2, 12)
  for (let i = 20; i < 490; i += 59) ctx.fillRect(i, 98, 3, 14)

  ctx.fillStyle = '#f3eee0'
  ctx.fillRect(0, 512, 512, 256)
  ctx.fillStyle = '#23504c'
  ctx.fillRect(0, 512, 512, 55)
  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 31px sans-serif'
  ctx.fillText('LICENCIA DE OBRAS', 21, 551)
  ctx.fillStyle = '#303f3d'
  ctx.font = 'bold 32px sans-serif'
  ctx.fillText('Hotel Guadalmina', 20, 609)
  ctx.font = '20px sans-serif'
  ctx.fillText('Rehabilitación de habitaciones', 21, 641)
  ctx.fillText('y zonas comunes', 21, 666)
  ctx.fillStyle = '#a5663e'
  ctx.font = 'bold 17px sans-serif'
  ctx.fillText('GUADALMINA BAJA   ·   MARBELLA', 21, 735)
  // Line drawing of the five arches and adjoining stepped service tower.
  ctx.strokeStyle = '#52736d'
  ctx.lineWidth = 2
  ctx.strokeRect(360, 631, 133, 92)
  ctx.strokeRect(414, 599, 63, 32)
  ctx.strokeRect(368, 662, 117, 61)
  for (let i = 0; i < 5; i++) {
    const x = 371 + i * 23
    ctx.strokeRect(420 + i * 12, 608, 4, 14)
    ctx.beginPath()
    ctx.moveTo(x, 723)
    ctx.arc(x + 9, 690, 9, Math.PI, 2 * Math.PI)
    ctx.lineTo(x + 18, 723)
    ctx.stroke()
  }
  paintTrack(ctx)
  return colorMaterial(texture)
}

export function threshold(site: Site, gate: Frame, board: Frame, length: number, u: number, y: number) {
  // Faded keep-clear hatching on the strip of parking against the hoarding.
  const mark = (x: number, d: number) => {
    const p = board(x, 0, d)
    p[1] = site.ground(p[0], p[2]) + 0.014
    return p
  }
  const rand = random(1962)
  for (let x = 4.4; x < length - 1.7; x += 1.15) {
    const paint = rand() < 0.4 ? 0xc19246 : 0xd4ab57
    site.fine.quad(mark(x, 0.41), mark(x + 1.03, 1.46), mark(x + 1.17, 1.46), mark(x + 0.14, 0.41), paint)
    site.fine.quad(mark(x + 0.5, 1.46), mark(x + 0.5, 1.55), mark(x + 1.65, 1.55), mark(x + 1.65, 1.46), paint)
  }
  const batch = new Batch()
  batch.quad(
    board(u - 1.09, y + 0.75, 0.17),
    board(u + 1.09, y + 0.75, 0.17),
    board(u + 1.09, y + 1.84, 0.17),
    board(u - 1.09, y + 1.84, 0.17),
    0xffffff,
    0.99,
    250 / 1024,
    0.005,
    259 / 1024,
  )

  // Calle 9 bends across the approach. Follow both pavement tangents on
  // the private side, keeping UVs in metres so the wheel paths stay round.
  const edge = (x: number) => Math.min(4.23 - 0.86 * x, 3.55 - 0.4 * x)
  const vertex = (x: number, d: number) => {
    const p = gate(x, 0, d)
    p[1] = site.ground(p[0], p[2]) + 0.014
    return batch.vertex(p, 0xffffff, 0.5 + x / 7.8, 1 - (d + 0.84) / 17.2, d < 0 ? 0.56 : 1)
  }
  const rows = 10,
    stride = rows + 1
  for (let i = 0; i <= 14; i++) {
    const x = (i - 7) * 0.54
    let prev = vertex(x, -0.8)
    for (let j = 1; j <= rows; j++) {
      const next = vertex(x, -0.8 + ((edge(x) + 0.8) * j) / rows)
      if (i) {
        batch.triangle(prev - stride, next - stride, prev)
        batch.triangle(prev, next - stride, next)
      }
      prev = next
    }
  }
  const paint = finishes()
  batch.addTo(site.near, paint)
  site.near.add(workTrack(site, paint.map!))
}
