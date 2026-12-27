import { Batch, canvasTexture, colorMaterial, type V } from '../world/batch.ts'

// One cutout material for the sign, ironwork, welded wire and breeze blocks.
// Leave transparent gutters between designs for the mip levels.
const panels = {
  sign: [4, 4, 376, 504],
  number: [388, 356, 140, 140],
  grille: [388, 4, 632, 344],
  mesh: [4, 516, 376, 504],
  blocks: [388, 516, 632, 316],
}

export class Screens extends Batch {
  panel(kind: keyof typeof panels, a: V, b: V, c: V, d: V, tint: number) {
    const [x, y, w, h] = panels[kind]
    this.quad(a, b, c, d, tint, w / 1024, h / 1024, x / 1024, 1 - (y + h) / 1024)
  }
}

export function screenMaterial() {
  const { ctx, texture } = canvasTexture(1024)
  texture.name = 'Las Bóvedas · celosías y señal'
  texture.anisotropy = 4
  function draw(kind: keyof typeof panels, paint: (w: number, h: number) => void) {
    const [x, y, w, h] = panels[kind]
    ctx.save()
    ctx.translate(x, y)
    ctx.beginPath()
    ctx.rect(0, 0, w, h)
    ctx.clip()
    ctx.fillStyle = ctx.strokeStyle = '#fff'
    paint(w, h)
    ctx.restore()
  }
  draw('sign', (w, h) => {
    ctx.fillStyle = '#edf1ef'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#bd3340'
    for (let y = 46; y < 450; y += 90) {
      ctx.beginPath()
      ctx.moveTo(26, y - 21)
      ctx.lineTo(13, y + 2)
      ctx.lineTo(39, y + 2)
      ctx.fill()
      ctx.fillRect(21, y, 10, 24)
    }
    ctx.textAlign = 'center'
    function line(s: string, y: number, font: string) {
      ctx.font = font + 'px sans-serif'
      ctx.fillText(s, 205, y, 296)
    }
    for (const y of [62, 274]) {
      ctx.fillStyle = '#243a55'
      line(y === 62 ? 'TERMAS ROMANAS' : 'TORRE VIGÍA', y, 'bold 27')
      line('DE LAS BÓVEDAS', y + 31, 'bold 27')
      line(y === 62 ? '(s. II d. C.)' : '(s. XVI)', y + 57, '22')
      ctx.fillStyle = '#285765'
      line(y === 62 ? 'Las Bóvedas Roman Baths' : 'Las Bóvedas Watchtower', y + 107, '23')
      line(y === 62 ? '(2nd century A.D.)' : '(16th century)', y + 134, '21')
    }
    ctx.fillRect(60, 221, 289, 2)
    line('M A R B E L L A', 476, 'bold 16')
    for (const x of [13, w - 13])
      for (const y of [13, h - 13]) {
        ctx.beginPath()
        ctx.arc(x, y, 5, 0, 2 * Math.PI)
        ctx.fill()
      }
  })
  draw('number', (w, h) => {
    ctx.fillStyle = '#e2d7af'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#24231e'
    ctx.textAlign = 'center'
    ctx.font = 'bold 76px sans-serif'
    ctx.fillText('20', w / 2, 95)
  })
  draw('grille', (w, h) => {
    for (let i = 1; i < 16; i++) {
      const x = (w * i) / 16
      ctx.fillRect(x - 2.8, 0, 5.6, h)
      for (const y of [8, h - 18]) ctx.fillRect(x - 6, y, 12, 10)
      ctx.strokeStyle = '#b6b2a5'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      for (let y = 18; y < h - 18; y += 9) {
        ctx.moveTo(x - 2.8, y)
        ctx.lineTo(x + 2.8, y + 6)
      }
      ctx.stroke()
    }
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = 6
    for (const x of [w / 4, w / 2, (3 * w) / 4]) {
      for (const sx of [-1, 1])
        for (const sy of [-1, 1]) {
          ctx.save()
          ctx.translate(x, h / 2)
          ctx.scale(sx, sy)
          ctx.beginPath()
          ctx.moveTo(0, 0)
          ctx.bezierCurveTo(38, 14, 45, 63, 20, 64)
          ctx.bezierCurveTo(1, 65, 4, 34, 22, 47)
          ctx.stroke()
          ctx.restore()
        }
    }
  })
  draw('mesh', (w, h) => {
    for (let i = 0; i < 33; i++) ctx.fillRect((i * w) / 33, 0, 1.7, h)
    for (let i = 0; i < 11; i++) ctx.fillRect(0, i * 49 + 6, w, 2)
  })
  draw('blocks', (w, h) => {
    // Four curved leaves cast around a shared central web in each block.
    const size = h / 4
    ctx.lineWidth = 5
    for (let x = 0; x < w; x += size)
      for (let y = 0; y < h; y += size) {
        ctx.strokeRect(x, y, size, size)
        for (const offset of [0, size]) {
          ctx.beginPath()
          ctx.arc(x + offset, y + size / 2, size / 2, 0, Math.PI * 2)
          ctx.stroke()
          ctx.beginPath()
          ctx.arc(x + size / 2, y + offset, size / 2, 0, Math.PI * 2)
          ctx.stroke()
        }
      }
  })
  const material = colorMaterial(texture)
  material.alphaTest = 0.27
  return material
}
