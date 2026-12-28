import { canvasTexture } from '../world/batch.ts'

// Original vector artwork. Spanish catalogue RD 465/2025, Annex I, and 8.2-IC.
// https://www.boe.es/eli/es/rd/2025/06/10/465
// The texture is generated once. All of the panels share the same type sizes,
// generous gutters and mip chain so a narrow backwards view never bleeds text.
const grid = 10
const size = 2048
export const ink = {
  plain: 0,
  yield: 1,
  stop: 2,
  crossing: 3,
  one: 4,
  closed: 5,
  round: 6,
  keep: 7,
  speed: 8,
  pace: 16,
  stopLine: 24,
  triangle: 25,
  bicycle: 26,
  straight: 27,
  left: 28,
  right: 29,
  straightLeft: 30,
  straightRight: 31,
  guide: 32,
  street: 74,
  hotel: 87,
  dining: 89,
  bend: 91,
  works: 94,
  deadEnd: 95,
  walk: 96,
  walkBack: 98,
} as const
export const speeds = [20, 30, 40, 50, 60, 80, 90]
const blue = '#005399',
  red = '#ce142b',
  white = '#fffefa',
  black = '#151921'
const circle = Math.PI * 2

// Each strip is two cells wide. Blue motorway panels, yellow/orange points of
// interest, white local directions. These are local wayfinding interpretations.
export const boards: [string, string, string, number, string?][] = [
  ['Centro urbano', 'Bulevar', 'town', 0],
  ['Playas', 'Paseo Marítimo', 'beach', 0],
  ['San Pedro', 'Centro', 'town', 0],
  ['Guadalmina', 'San Pedro Alcántara', 'town', 0],
  ['Marbella', 'Málaga', 'blue', 0, 'A-7'],
  ['Estepona', 'Algeciras', 'blue', 0, 'A-7'],
  ['San Pedro', 'Ronda', 'town', 0],
  ['Benahavís', 'cambio de sentido', 'town', 0],
  ['Guadalmina Baja', 'Playas', 'beach', 0],
  ['Guadalmina', 'Estepona', 'town', 0],
  ['Marbella', 'Puerto Banús', 'town', 0],
  ['Benahavís', '', 'town', 0],
  ['Guadalmina', 'San Pedro', 'town', 1],
  ['San Pedro', 'Ronda', 'town', 1],
  ['Benahavís', 'cambio de sentido', 'town', 1],
  ['Guadalmina Baja', '', 'town', 0],
  ['Calle 9', 'Playa', 'beach', 1],
  ['Calle 9', 'Playa', 'beach', -1],
  ['Playa', 'Guadalmina', 'beach', 0],
  ['Salida', 'Calle 8', 'town', 0],
  ['San Pedro', 'Calle 4', 'town', 0],
]

// Stack two shallow street plates per strip. Existing even slots keep their
// names, odd slots address the lower half, and 94 stays free for roadworks.
export const numbers = [
  '4',
  '8',
  '9',
  '9A',
  '9B',
  '10',
  '11',
  '12',
  '14',
  '15',
  '16',
  '14B',
  '5',
  '7',
  '6',
  '6A',
] as const
export type StreetNumber = (typeof numbers)[number]
export function streetSlot(number: StreetNumber) {
  const i = numbers.indexOf(number)
  const strips = (ink.works - ink.street) / 2
  return ink.street + 2 * (i % strips) + Math.floor(i / strips)
}
export const streetPlate = (slot: number) => slot >= ink.street && slot < ink.works

const doubleCell = (slot: number) =>
  (slot >= ink.guide && slot < ink.works) || slot === ink.walk || slot === ink.walkBack

export function uv(slot: number, u: number, v: number): [number, number] {
  const units = doubleCell(slot) ? 2 : 1
  const plate = streetPlate(slot)
  const lower = plate ? slot % 2 : 0
  return [
    ((slot % grid) - lower + 0.045 + (units - 0.09) * u) / grid,
    1 - (Math.floor(slot / grid) + lower * 0.5 + 0.045 + (plate ? 0.41 : 0.91) * (1 - v)) / grid,
  ]
}

export function atlas() {
  const { ctx: c, texture } = canvasTexture(size)
  texture.name = 'Señalización • San Pedro'
  // Uniform-colour markings use constant UVs. Mip filtering avoids
  // undefined anisotropic gradients on integrated and software drivers.
  texture.anisotropy = 1
  const cell = (i: number, f: () => void) => {
    c.save()
    const [left, top] = uv(i, 0, 1)
    const [right, bottom] = uv(i, 1, 0)
    c.translate(left * size, (1 - top) * size)
    c.scale(((right - left) * size) / (doubleCell(i) ? 200 : 100), ((top - bottom) * size) / 100)
    c.lineJoin = 'round'
    f()
    c.restore()
  }
  function poly(color: string, ...p: number[]) {
    c.beginPath()
    for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1])
    c.closePath()
    c.fillStyle = color
    c.fill()
  }
  function dot(x: number, y: number, radius: number, color: string) {
    c.beginPath()
    c.arc(x, y, radius, 0, circle)
    c.fillStyle = color
    c.fill()
  }
  function stroke(color: string, weight: number, ...p: number[]) {
    c.beginPath()
    for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1])
    c.lineWidth = weight
    c.strokeStyle = color
    c.stroke()
  }
  function ring(x: number, y: number, r: number, width: number) {
    c.beginPath()
    c.arc(x, y, r, 0, circle)
    c.strokeStyle = white
    c.lineWidth = width
    c.stroke()
  }
  function box(x: number, y: number, w: number, h: number, round: number, color: string) {
    c.beginPath()
    c.roundRect(x, y, w, h, round)
    c.fillStyle = color
    c.fill()
  }
  function label(text: string, x: number, y: number, width: number, capHeight: number, color: string) {
    c.save()
    c.font = 'bold 80px Arial, Helvetica, sans-serif'
    c.textAlign = 'center'
    c.fillStyle = color
    const m = c.measureText(text)
    const h = m.actualBoundingBoxAscent || 57
    c.translate(x, y)
    c.scale(width / m.width, capHeight / h)
    c.fillText(text, 0, h / 2)
    c.restore()
  }
  function background(color: string) {
    c.fillStyle = color
    c.fillRect(-4, -4, 108, 108)
  }
  function panel() {
    background(blue)
    box(1.8, 1.8, 96.4, 96.4, 5.1, white)
    box(4.1, 4.1, 91.8, 91.8, 3.5, blue)
  }
  function octagon(d: number, color: string) {
    const o = (50 - d) * (Math.SQRT2 - 1),
      a = 50 - o,
      b = 50 + o
    poly(color, a, d, b, d, 100 - d, a, 100 - d, b, b, 100 - d, a, 100 - d, d, b, d, a)
  }
  cell(ink.plain, () => background('#ffffff'))
  cell(ink.stop, () => {
    background(red)
    octagon(1.7, white)
    octagon(5.9, red)
    label('STOP', 50, 50, 80, 32, white)
  })
  cell(ink.yield, () => {
    background(red)
    poly(white, 17.6, 11.5, 82.4, 11.5, 50, 76)
  })
  cell(ink.closed, () => {
    background(red)
    box(10.6, 41.2, 78.8, 17.6, 0.8, white)
  })
  cell(ink.one, () => {
    panel()
    poly(white, 50, 10, 82, 46, 61, 46, 61, 88, 39, 88, 39, 46, 18, 46)
  })
  cell(ink.keep, () => {
    background(blue)
    poly(white, 18, 27, 28, 17, 66, 55, 66, 34, 80, 34, 80, 79, 35, 79, 35, 65, 56, 65)
  })
  cell(ink.round, () => {
    background(blue)
    for (let i = 0; i < 3; i++) {
      c.save()
      c.translate(50, 50)
      c.rotate((i * circle) / 3)
      c.strokeStyle = white
      c.lineWidth = 11
      c.beginPath()
      c.arc(0, 0, 30, -1.48, -2.78, true)
      c.stroke()
      poly(white, -15, -15, -42, -13, -32, 5)
      c.restore()
    }
  })
  cell(ink.crossing, () => {
    panel()
    poly(white, 50, 9, 96, 88, 4, 88)
    for (let i = -2; i <= 2; i++) {
      const x = 50 + i * 13
      poly(black, x - 4 + i, 84, x + 4 + i, 84, x + 2.7 - i, 78, x - 2.7 - i, 78)
    }
    c.lineCap = 'round'
    dot(45, 35.6, 5, black)
    stroke(black, 8.2, 48, 44, 52.5, 57)
    stroke(black, 5.2, 48, 44, 42, 54, 33, 57)
    stroke(black, 5.2, 49, 44, 60, 49, 61, 58)
    stroke(black, 6, 51, 57, 43, 67, 40, 75)
    stroke(black, 6, 52, 57, 56, 66, 65, 74)
  })
  speeds.forEach((v, i) => {
    cell(ink.speed + i, () => {
      background(red)
      dot(50, 50, 38, white)
      label(String(v), 50, 50, 59, 37, black)
    })
    cell(ink.pace + i, () => {
      ring(50, 50, 45.4, 7.8)
      label(String(v), 50, 50, 59, 51, white)
    })
  })
  cell(ink.stopLine, () => label('STOP', 50, 50, 96, 95, white))
  cell(ink.triangle, () => {
    // Sharp, open M-6.5 outline. The narrow end points back at the driver.
    c.lineJoin = 'miter'
    stroke(white, 9.2, 48, 6, 91, 6, 50, 90, 9, 6, 51, 6)
  })
  cell(ink.bicycle, () => {
    ring(23, 68, 19, 4.75)
    ring(77, 68, 19, 4.75)
    c.lineCap = 'round'
    stroke(white, 4.5, 22, 68, 38, 40, 64, 40, 48, 68, 21, 68)
    stroke(white, 4.5, 48, 68, 35, 31)
    stroke(white, 4.8, 28, 30, 42, 30)
    stroke(white, 4.5, 77, 68, 60, 23, 73, 23, 75, 27, 73, 31)
    dot(48, 68, 4, white)
    stroke(white, 2.5, 44, 62, 51, 74, 56, 74)
  })
  function arrow(turn: number, forward: boolean) {
    if (turn < 0) {
      c.translate(100, 0)
      c.scale(-1, 1)
    }
    const x = turn ? 23 : 50
    if (forward) {
      const w = turn ? 21 : 46,
        shaft = turn ? 5 : 10
      poly(white, x, 1, x + w, 34, x + shaft, 29, x + shaft, 99, x - shaft, 99, x - shaft, 29, x - w, 34)
    }
    if (turn) {
      const y = forward ? 43 : 24
      poly(
        white,
        x - 5,
        99,
        x - 5,
        y + 25,
        46,
        y - 4,
        65,
        y - 4,
        60,
        y - 20,
        98,
        y,
        60,
        y + 20,
        65,
        y + 4,
        52,
        y + 4,
        x + 5,
        y + 27,
        x + 5,
        99,
      )
    }
  }
  cell(ink.straight, () => arrow(0, true))
  cell(ink.left, () => arrow(-1, false))
  cell(ink.right, () => arrow(1, false))
  cell(ink.straightLeft, () => arrow(-1, true))
  cell(ink.straightRight, () => arrow(1, true))
  boards.forEach(([a, b, kind, turn, route], i) =>
    cell(ink.guide + 2 * i, () => {
      const dark = kind === 'blue',
        fg = dark ? white : black
      const bg = dark ? '#07428d' : kind === 'beach' ? '#f8c64b' : white
      box(-3, -3, 206, 106, 0, bg)
      box(1.7, 3, 196.6, 94, 6, fg)
      box(3.4, 7, 193.2, 86, 3.3, bg)
      c.save()
      c.translate(turn > 0 ? 176 : 23, 50)
      c.scale(1, 2.05)
      c.rotate(turn * Math.PI * 0.25)
      poly(fg, 0, -14, 12, -2, 8, 2, 3, -3, 3, 14, -3, 14, -3, -3, -8, 2, -12, -2)
      c.restore()
      const left = turn > 0 ? 10 : 42
      const text = (s: string, y: number) => {
        const w = Math.min(route ? 83 : 143, 8.05 * s.length + 15)
        label(s, left + w / 2, y, w, 23, fg)
      }
      if (route) {
        box(136, 29, 48, 42, 3, white)
        box(137.5, 32, 45, 36, 2, bg)
        label(route, 160, 50, 34, 20, white)
      }
      text(a, b ? 31 : 49)
      if (b) text(b, 67)
    }),
  )
  numbers.forEach((number) =>
    cell(streetSlot(number), () => {
      // Cobalt enamel and a white inset line like the Calle 7 approach.
      const enamel = '#16468b'
      box(-4, -5, 208, 110, 0, enamel)
      box(2.5, 5, 195, 90, 5, white)
      box(4.5, 9, 191, 82, 3, enamel)
      label('CALLE ' + number, 100, 50, 116 + number.length * 14, 50, white)
      for (const x of [12, 188]) box(x - 1.5, 47, 3, 6, 1.5, '#c2ced2')
    }),
  )
  // The DGC photograph at the Calle 8 fork shows a blue hanging
  // plate above two shorter cream fingers. The secondary restaurant
  // lettering is interpreted. All three use spare half-height strips.
  cell(ink.bend, () => {
    const deep = '#284678'
    box(-4, -5, 208, 110, 0, deep)
    box(2, 4, 196, 92, 5, '#e6e7df')
    box(4.3, 8, 191.4, 84, 3, deep)
    label('CALLE 8', 103, 27, 119, 23, white)
    stroke('#ced9ec', 1.7, 10, 42, 190, 42)
    label('URB. GUADALMINA', 100, 58, 149, 14, '#eef2fb')
    label('MARBELLA', 100, 79, 83, 10, '#ced9ec')
    for (const x of [12, 188]) dot(x, 27, 2.2, '#b4bbc2')
  })
  for (const target of [ink.hotel, ink.dining])
    cell(target, () => {
      const blue = '#2e405b',
        sand = target === ink.hotel ? '#fff4d6' : '#f8f5e7'
      box(-4, -5, 208, 110, 0, blue)
      poly(sand, 10, 50, 48, 5, 197, 5, 197, 95, 48, 95)
      if (target === ink.hotel) {
        label('HOTEL', 119, 29, 72, 16, blue)
        label('Guadalmina', 118, 54, 135, 20, blue)
        for (let i = 0; i < 4; i++) dot(95 + 16 * i, 78, 3, blue)
      } else {
        label('Restaurante', 103, 26, 102, 13, blue)
        label('El Cortijo de', 99, 48, 124, 16, blue)
        label('Ramiro', 100, 73, 85, 17, blue)
        poly(blue, 165, 34, 188, 34, 177, 55)
        stroke(blue, 2.6, 176.5, 50, 176.5, 69)
        stroke(blue, 2.5, 168, 70, 185, 70)
      }
    })
  cell(ink.walk, () => {
    // The tarmac ends before the beach. Pair the route arrow with a walker.
    box(-4, -4, 208, 108, 0, white)
    box(1, 2, 198, 96, 6, black)
    box(3, 8, 194, 84, 4, white)
    c.save()
    c.translate(8, 16)
    c.scale(0.5, 1.45)
    c.lineCap = 'round'
    dot(38, 5.7, 5.5, black)
    stroke(black, 8, 34, 15, 30, 26)
    stroke(black, 5, 34, 14, 23, 16, 18, 23)
    stroke(black, 5, 35, 15, 43, 23, 51, 24)
    stroke(black, 6, 31, 25, 43, 34, 46, 43)
    stroke(black, 6, 31, 25, 25, 34, 14, 41)
    c.restore()
    label('Playa', 91, 47, 82, 37, black)
    poly(black, 144, 43, 172, 43, 163, 26, 168, 16, 185, 50, 168, 84, 163, 74, 172, 57, 144, 57)
  })
  cell(ink.walkBack, () => {
    // Interpretive pedestrian face. From the cross street the spur is left of the mast.
    const enamel = '#074561'
    box(-4, -4, 208, 108, 0, enamel)
    box(2, 4, 196, 92, 5, white)
    box(4, 8, 192, 84, 4, enamel)
    poly(white, 11, 50, 31, 19, 37, 29, 28, 43, 53, 43, 53, 57, 28, 57, 37, 71, 31, 81)
    label('Playa', 124, 44, 121, 43, white)
  })
  cell(ink.deadEnd, () => {
    panel()
    box(41, 24, 18, 63, 0, white)
    box(21, 16, 58, 26, 0.5, white)
    box(24, 19, 52, 20, 0.5, red)
  })
  cell(ink.works, () => {
    background(red)
    poly('#ffd124', 50, 22, 85, 89, 15, 89)
    c.lineCap = 'round'
    dot(54, 42, 4.1, black)
    stroke(black, 7, 50, 48, 41, 59)
    stroke(black, 4.8, 42, 59, 35, 73, 28, 79)
    stroke(black, 4.8, 43, 59, 51, 69, 51, 80)
    stroke(black, 4.2, 51, 50, 54, 59, 61, 64)
    stroke(black, 2.5, 34, 49, 69, 76)
    poly(black, 57, 82, 67, 71, 77, 82)
  })
  return texture
}
