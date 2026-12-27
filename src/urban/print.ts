import { canvasTexture } from '../world/batch.ts'
import { random } from '../math.ts'
import { stops } from './sites.ts'

export type Rect = readonly [number, number, number, number]
export const stopName = (i: number): Rect => [(i % 4) * 256, Math.floor(i / 4) * 44, 256, 44]
export const engraving: Rect = [0, 500, 768, 52]
export const baja: Rect = [0, 950, 390, 42]
export const coast: Rect = [0, 568, 290, 372]
export const town: Rect = [298, 568, 290, 372]
export const card: Rect = [864, 581, 146, 188]
export const mail: Rect = [598, 578, 256, 85]
export const service: Rect = [598, 673, 172, 96]
export const waste = (i: number): Rect => [598, 780 + i * 54, 236, 52]
export const bus: Rect = [842, 780, 172, 150]

// One in-world print sheet. No downloaded art, schedules, URLs or external fonts.
// Route from https://malaga.avanzagrupo.com/es/itinerarios-y-horarios/lineas/079-l79-marbella-estepona
export function printSheet() {
  const { ctx: c, texture } = canvasTexture(1024)
  const dark = '#153d4d',
    paper = '#fffcf4',
    red = '#b72d36',
    ochre = '#db9456'
  function rect(x: number, y: number, w: number, h: number, color: string) {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  }
  function text(value: string, x: number, y: number, size: number, color: string, width: number, weight = 700) {
    c.fillStyle = color
    c.font = weight + ' ' + size + 'px Arial, sans-serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(value, x, y, width)
  }
  rect(0, 0, 1024, 1024, '#ffffff')
  stops.forEach(([, , name, ref], i) => {
    const [x, y] = stopName(i)
    rect(x, y, 256, 44, dark)
    rect(x, y + 39, 256, 5, ochre)
    text(
      name.replace('Terminal de San Pedro de Alcántara', 'Terminal San Pedro'),
      x + (ref ? 102 : 128),
      y + 21,
      20,
      paper,
      ref ? 188 : 240,
    )
    if (ref) {
      rect(x + 201, y + 6, 50, 28, paper)
      text(ref, x + 226, y + 21, 15, dark, 45)
    }
  })
  const rand = random(732)
  rect(0, 500, 768, 52, '#ad7144')
  for (let i = 0; i < 190; i++) {
    rect(rand() * 768, 500 + rand() * 51, 5 + rand() * 140, 0.75, rand() > 0.5 ? '#51220933' : '#ffe0a52d')
  }
  text('S A N   P E D R O   A L C Á N T A R A', 385, 530, 25, '#d99e66', 560)
  text('S A N   P E D R O   A L C Á N T A R A', 384, 528, 25, '#542f20', 560)
  rect(0, 950, 390, 42, '#9f6541')
  for (let i = 0; i < 95; i++) {
    rect(rand() * 390, 950 + rand() * 41, 5 + rand() * 65, 0.75, rand() > 0.5 ? '#51220933' : '#ffe0a52d')
  }
  text('G U A D A L M I N A   B A J A', 196, 974, 21, '#e9b380', 330)
  text('G U A D A L M I N A   B A J A', 195, 972, 21, '#4d2a1c', 330)
  // An original route diagram and an illustrated local destination poster.
  for (const [x, y] of [coast, town]) {
    c.save()
    c.translate(x, y)
    c.scale(1, 372 / 440)
    rect(0, 0, 290, 440, paper)
    if (x === 0) {
      rect(0, 0, 290, 66, red)
      text('L–79', 54, 36, 33, paper, 99)
      text('COSTA DEL SOL', 192, 36, 19, paper, 162)
      rect(34, 99, 6, 264, red)
      const route = ['Marbella', 'Puerto Banús', 'Cortijo Blanco', 'San Pedro', 'Guadalmina', 'Isdabe', 'Estepona']
      route.forEach((name, i) => {
        const h = 99 + i * 44
        c.beginPath()
        c.arc(37, h, 10, 0, Math.PI * 2)
        c.fillStyle = dark
        c.fill()
        c.beginPath()
        c.arc(37, h, 5, 0, Math.PI * 2)
        c.fillStyle = paper
        c.fill()
        text(name, 164, h, 24, dark, 210)
      })
      text('Principales paradas', 145, 410, 18, dark, 260, 400)
    } else {
      rect(0, 0, 290, 308, '#86c6cd')
      c.fillStyle = '#ffda91'
      c.beginPath()
      c.arc(191, 114, 48, 0, Math.PI * 2)
      c.fill()
      for (let i = 0; i < 3; i++) {
        c.fillStyle = ['#609299', '#34727c', dark][i]
        c.beginPath()
        c.moveTo(0, 306)
        for (let j = 0; j <= 10; j++) c.lineTo(j * 29, 158 + i * 42 - rand() * 49)
        c.lineTo(290, 306)
        c.fill()
      }
      rect(0, 252, 290, 56, '#217b91')
      for (let i = 0; i < 65; i++) rect(rand() * 264, 252 + rand() * 50, 2 + rand() * 24, 2, '#f2ead391')
      c.lineWidth = 9
      c.strokeStyle = '#f0b976'
      c.beginPath()
      c.moveTo(0, 256)
      c.bezierCurveTo(72, 148, 184, 318, 290, 194)
      c.stroke()
      text('SAN PEDRO', 145, 348, 39, dark, 266)
      text('A L C Á N T A R A', 145, 396, 23, red, 255)
    }
    c.restore()
  }
  rect(598, 578, 256, 85, '#f6c526')
  rect(864, 581, 146, 188, dark)
  text('MARBELLA', 937, 603, 20, paper, 120)
  rect(882, 625, 110, 67, '#72bdbf')
  rect(882, 636, 110, 11, paper)
  text('BUS', 937, 670, 21, dark, 80)
  text('Tarjeta Municipal', 937, 718, 15, paper, 134)
  text('de Movilidad', 937, 740, 15, paper, 131)
  text('CORREOS', 726, 621, 42, '#193962', 234)
  rect(598, 673, 172, 96, '#e8e6d8')
  text('ALUMBRADO', 684, 703, 20, dark, 155)
  text('PÚBLICO', 684, 740, 22, dark, 155)
  const labels = ['PAPEL Y CARTÓN', 'ENVASES', 'VIDRIO', 'ORGÁNICA']
  labels.forEach((label, i) => {
    const [x, y] = waste(i)
    rect(x, y, 236, 52, ['#1a5995', '#f5c130', '#18745b', '#78402e'][i])
    text(label, x + 118, y + 27, 24, i === 1 ? dark : paper, 214)
  })
  rect(842, 780, 172, 150, red)
  text('BUS', 928, 842, 72, paper, 152)
  text('PARADA', 928, 898, 24, paper, 155)
  texture.name = 'Rotulación del mobiliario'
  return texture
}
