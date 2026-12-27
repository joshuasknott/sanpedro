import { canvasTexture } from '../world/batch.ts'
import { random } from '../math.ts'

// Original lettering and hand-drawn shop interiors. No photographs or logos.
export const labels = [
  'BANCO',
  'GESTORÍA',
  'SUSHI',
  'TRATTORIA',
  'HELADOS',
  'PAN Y CAFÉ',
  'INMOBILIARIA',
  'TABERNA',
  'LA CANTINA',
  'PESCADOS',
  'ASADOR',
  'BODEGA',
  'FARMACIA',
  'MODA',
  'COCINA THAI',
  'DECORACIÓN',
  'CARNICERÍA',
  'DELICATESSEN',
  'VETERINARIA',
  'ESTANCO',
  'MERCADO',
  'SUPERMERCADO',
  'GUADALMINA',
  'GUADALMINA IV',
]
export const paints = [
  0x234e65, 0x517680, 0x28292b, 0x8d3529, 0xb26047, 0x844b38, 0x2b4854, 0x353e3b, 0xb96c3e, 0x316b88, 0xa3312f,
  0x623633, 0x128268, 0xa07653, 0x284f4e, 0x545e64, 0x8f302a, 0x455346, 0x4e8284, 0x79442c, 0x394d60, 0xa5322c,
  0x233e50, 0x204661,
]

export function shopSheet() {
  const { ctx: c, texture } = canvasTexture(2048, 1024)
  const rand = random(1901)
  function rect(x: number, y: number, w: number, h: number, color: string) {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  }
  labels.forEach((s, i) => {
    c.save()
    c.translate((i % 4) * 512, Math.floor(i / 4) * 128)
    const ink = '#' + paints[i].toString(16).padStart(6, '0')
    const light = [1, 4, 6, 9, 12, 13, 15, 18, 22, 23].includes(i)
    const text = light ? ink : '#fff5dc'
    rect(0, 0, 512, 128, light ? '#faf5e8' : ink)
    c.textAlign = 'center'
    if (i % 3 === 2 || i >= 22) {
      rect(12, 10, 488, 2, text)
      rect(12, 116, 488, 2, text)
    }
    c.font = i % 3 === 1 ? 'bold 63px Georgia, serif' : 'bold 62px Arial, sans-serif'
    c.fillStyle = text
    c.fillText(s, 256, i >= 22 ? 95 : 85, 462)
    if (i >= 22) {
      c.font = 'bold 21px Arial, sans-serif'
      c.fillText('C E N T R O   C O M E R C I A L', 256, 37)
    }
    c.restore()
  })
  for (let i = 0; i < 7; i++) {
    c.save()
    c.translate(i * 256, 768)
    const glass = c.createLinearGradient(0, 0, 0, 256)
    glass.addColorStop(0, '#1a2021')
    glass.addColorStop(0.57, i < 5 ? '#514338' : '#56727c')
    glass.addColorStop(1, '#172427')
    c.fillStyle = glass
    c.fillRect(0, 0, 256, 256)
    if (i < 5) {
      for (let lamp = 0; lamp < 4; lamp++) {
        const x = lamp * 60 + 35,
          h = 20 + rand() * 34
        rect(x, 0, 2, h, '#151719')
        rect(x - 6, h, 14, 5, '#ffe9b6')
        const glow = c.createRadialGradient(x, h, 2, x, h, 42)
        glow.addColorStop(0, '#ffc46c77')
        glow.addColorStop(1, '#ffc46c00')
        c.fillStyle = glow
        c.fillRect(x - 42, h - 42, 84, 84)
      }
      for (let row = 0; row < 4; row++) {
        const y = 105 + 32 * row
        rect(6, y, 244, 4, '#171f20')
        for (let x = 10; x < 234; x += 9 + 12 * rand()) {
          const h = 8 + rand() * 18
          rect(
            x,
            y - h,
            5 + rand() * 7,
            h,
            ['#b49c75', '#526760', '#97543b', '#efe3c9', '#2e3835'][Math.floor(rand() * 5)],
          )
        }
      }
      if (i % 2) {
        rect(2, 154, 252, 97, '#433932')
        rect(2, 154, 252, 5, '#d0b792')
        for (let x = 5; x < 255; x += 6) rect(x, 160, 2, 90, '#292421')
      }
    } else {
      for (let j = 5; j < (i === 5 ? 92 : 200); j += 6) rect(0, j, 256, 4, '#b3b4ab')
    }
    for (let j = 0; j < 2; j++) {
      c.beginPath()
      c.moveTo(75 + j * 82, 0)
      c.lineTo(136 + j * 82, 0)
      c.lineTo(44 + j * 82, 256)
      c.lineTo(-16 + j * 82, 256)
      c.fillStyle = '#b2d9ef23'
      c.fill()
    }
    for (let j = 0; j <= 4; j++) rect(j * 63, 0, 4, 256, '#192426')
    rect(0, 48, 256, 4, '#192426')
    rect(0, 245, 256, 11, '#192426')
    c.restore()
  }
  // Repeat a 2 m panel of terracotta and glazed insets across the porticoes.
  rect(1792, 768, 256, 256, '#b6a08a')
  for (let j = 0; j < 64; j++) {
    const x = 1792 + (j % 8) * 32,
      y = 768 + Math.floor(j / 8) * 32
    rect(x + 1, y + 1, 30, 30, ['#ce9071', '#d99f7e', '#d49a78'][j % 3])
    if (!(j % 4) && !(Math.floor(j / 8) % 4)) {
      rect(x + 5, y + 5, 22, 22, '#f6e5c2')
      rect(x + 9, y + 9, 14, 14, '#386378')
    }
  }
  return texture
}
