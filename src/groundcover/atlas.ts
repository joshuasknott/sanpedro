import { random, TAU } from '../math.ts'
import { canvasTexture } from '../world/batch.ts'

// Three distinct silhouettes per tuft, seen together at different angles.
// Draw in 192 px squares, with a gutter for linear filtering and mipmaps.
const blades = [
  ['#414621', '#58622d', '#7c813c', '#99a051', '#a7a965'],
  ['#555024', '#6f712d', '#858043', '#b3a451', '#c2b677'],
  ['#735f32', '#87703b', '#a48a4a', '#beaa6b', '#deca8d'],
]
const sage = ['#333c25', '#495632', '#616e41', '#778153', '#94a374']
const litter = ['#6f4d29', '#976236', '#9e7238', '#b59158', '#c5a86a']

export function atlas() {
  const { ctx, texture } = canvasTexture(768, 1536)
  texture.name = 'Esparto, jara y hojarasca'
  texture.anisotropy = 2
  const roll = random(712349)
  function leaf(x: number, y: number, a: number, long: number, wide: number, color: string) {
    ctx.beginPath()
    ctx.ellipse(x, y, long, wide, a, 0, TAU)
    ctx.fillStyle = color
    ctx.fill()
  }
  function stalk(x: number, y: number, mid: number, tip: number, top: number, w: number, color: string) {
    ctx.beginPath()
    ctx.moveTo(x - w, y)
    ctx.quadraticCurveTo(mid - w * 0.7, top + (y - top) * 0.22, tip, top)
    ctx.quadraticCurveTo(mid + w * 0.6, top + (y - top) * 0.21, x + w, y)
    ctx.fillStyle = color
    ctx.fill()
  }
  function grasses(row: number, side: number) {
    const palette = blades[row > 2 ? 0 : row]
    const count = row === 0 ? 53 : 39
    for (let k = 0; k < count; k++) {
      const a = 2 * roll() - 1
      const x = 96 + 38 * a + 19 * (roll() - 0.5)
      const h = (row === 0 ? 165 : row === 1 ? 143 : 112) * (0.33 + roll() * 0.64) * (1 - 0.54 * a * a)
      const tip = 96 + a * 79 + (roll() - 0.5) * 15
      const stem = palette[Math.floor(roll() * 5)]
      stalk(x, 185, 0.76 * x + 0.24 * tip, tip, 185 - h, 1.1 + roll() * 3.4, stem)
    }
    if (row === 0 || side === 1) return
    const flowers = row >= 4
    const n = flowers ? (side ? 1 : 3) : row === 2 ? 5 : 2
    for (let i = 0; i < n; i++) {
      const x = 50 + roll() * 92,
        y = 32 + roll() * 56,
        a = (x - 96) * 0.011
      stalk(94 + roll() * 8, 185, x - 46 * a, x, y - 4, 1.55, flowers ? '#707331' : '#af9855')
      if (flowers) {
        for (let j = 0; j < 6; j++) {
          const t = (j * TAU) / 6 + a
          leaf(
            x + Math.cos(t) * 4,
            y + Math.sin(t) * 6,
            t,
            4.8,
            2.95,
            row === 4 ? '#e5ae38' : i === 1 ? '#bea2c3' : '#f2e7c9',
          )
        }
        leaf(x, y, 0, 3.3, 4, row === 4 ? '#8f5123' : '#d69c36')
      } else {
        for (let j = 0; j < 7; j++) {
          const dir = j % 2 ? 1 : -1
          leaf(
            x + dir * 1.2 + a * j * 2,
            y - j * 2.7,
            a + dir * 0.35 - Math.PI / 2,
            5.3,
            1.5,
            j % 2 ? '#c6a15a' : '#ddc483',
          )
        }
      }
    }
  }
  function shrub() {
    for (let k = 0; k < 16; k++) {
      const a = roll() * 2 - 1,
        x = 96 + 73 * a,
        y = 19 + 53 * a * a + roll() * 86
      stalk(96, 185, x, x, y, 3, '#64512b')
      for (let j = 0; j < 13; j++) {
        const t = j / 13
        leaf(
          x + (96 - x) * t * t + (roll() - 0.5) * 16,
          y + (185 - y) * t * 0.87,
          a + (j % 2 ? 0.6 : -0.6) - Math.PI / 2,
          7 + roll() * 9,
          2 + roll() * 2.7,
          sage[Math.floor((1 - t) * 2 + roll() * 3)],
        )
      }
    }
  }
  function floor(leaves: boolean) {
    const shadow = ctx.createRadialGradient(96, 96, 8, 96, 96, 91)
    shadow.addColorStop(0, 'rgba(26,19,8,.55)')
    shadow.addColorStop(0.45, 'rgba(33,26,9,.27)')
    shadow.addColorStop(1, 'rgba(38,31,14,0)')
    ctx.fillStyle = shadow
    ctx.fillRect(0, 0, 192, 192)
    if (!leaves) return
    for (let i = 0; i < 6; i++) {
      const a = roll() * TAU,
        r = roll() * 65,
        t = roll() * Math.PI
      const x = 96 + r * Math.sin(a),
        y = 96 + r * Math.cos(a),
        length = 9 + roll() * 13
      leaf(x + 1, y + 2, t, length + 2, 5, 'rgba(47,28,6,.56)')
      leaf(x, y, t, length, 4.2, litter[Math.floor(roll() * 5)])
      leaf(x, y, t, length * 0.94, 0.85, '#d8b87b')
    }
  }
  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 4; col++) {
      ctx.setTransform(1, 0, 0, 1, col * 192, row * 192)
      if (col === 3) floor(row > 0)
      else if (row === 3) shrub()
      else grasses(row, col)
    }
  }
  // Loose sprays of wild oats. Each barley-coloured head hangs from a
  // secondary branch. Spare row seven keeps the neighbouring cells intact.
  for (let col = 0; col < 3; col++) {
    ctx.setTransform(1, 0, 0, 1, col * 192, 7 * 192)
    for (let i = 0; i < 66; i++) {
      const a = 2 * roll() - 1,
        x = 96 + 25 * a + (roll() - 0.5) * 18
      const tip = 96 + 78 * a + 7 * (roll() - 0.5)
      const h = (1.1 - 0.62 * Math.abs(a)) * (25 + roll() * 91)
      const hue = blades[2][Math.floor(5 * roll())]
      stalk(x, 186, 0.54 * x + 0.46 * tip, tip, 186 - h, 0.65 + roll() * 2.05, hue)
    }
    for (let i = 0; i < 13; i++) {
      const a = 2 * roll() - 1,
        x = 96 + a * 34,
        tip = 96 + 59 * a
      const y = 26 + roll() * 60 + 23 * a * a
      stalk(x, 186, tip - a * 10, tip, y, 0.92 + roll() * 0.98, '#bd9e5b')
      for (let j = 0; j < 5; j++) {
        const out = (j % 2 ? -1 : 1) * (2 + roll() * 9)
        const dx = tip + out,
          dy = y + 6 * j
        stalk(tip - j * a, dy + 5, tip + out * 0.5, dx, dy, 0.75, '#ac8f52')
        leaf(dx, dy + 2, -Math.sign(out) * 0.57, 1.64, 4.45, j % 2 ? '#e0c490' : '#d7b877')
      }
    }
  }
  // Opaque texels for the free-standing foreground blades.
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 1152, 192, 192)
  return texture
}
