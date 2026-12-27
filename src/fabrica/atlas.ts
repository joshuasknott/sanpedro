import { canvasTexture } from '../world/batch.ts'

// Both signs and three displays share one canvas, with gutters for mip levels.
export function shopfront() {
  const { ctx: c, texture } = canvasTexture(1024, 512)
  texture.name = 'La Fábrica · azulejos y escaparates'
  texture.anisotropy = 4
  c.fillStyle = '#efe5cd'
  c.fillRect(0, 0, 1024, 100)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = 'bold 51px Georgia, serif'
  // Preserve the original spelling and individual ochre ceramic letters.
  const inscription = 'ALMACEN Y FABRICA DE HIELO'
  for (let i = 0; i < inscription.length; i++) {
    const x = 18 + 38 * i
    if (inscription[i] === ' ') continue
    c.fillStyle = ['#e6b564', '#e8ba71', '#eabc6c', '#dca85a'][i % 4]
    c.fillRect(x, 16, 37, 64)
    c.strokeStyle = '#996534'
    c.strokeRect(x + 0.5, 16.5, 36, 63)
    c.fillStyle = '#312124'
    c.fillText(inscription[i], x + 18.5, 51, 33)
  }
  c.fillStyle = '#292929'
  c.fillRect(0, 96, 1024, 416)
  c.font = '56px Georgia, serif'
  c.fillStyle = '#f3e7c9'
  c.fillText('LA FÁBRICA DE HIELO', 512, 152, 954)
  for (const y of [108, 186]) c.fillRect(20, y, 984, 2)

  // Shelves of glazed ceramics seen through the steel casements.
  for (let i = 0; i < 3; i++) {
    c.save()
    c.translate(i * 336 + 8, 208)
    const room = c.createRadialGradient(180, 140, 20, 164, 130, 190)
    room.addColorStop(0, i === 0 ? '#a98761' : '#79604d')
    room.addColorStop(1, '#151c20')
    c.fillStyle = room
    c.fillRect(0, 0, 328, 304)
    c.fillStyle = '#312721'
    c.fillRect(36, 34, 12, 270)
    c.fillRect(285, 34, 12, 270)
    for (const y of [99, 185, 272]) {
      for (let j = 0; j < 4; j++) {
        c.save()
        c.translate(79 + j * 58, y)
        const k = (i + j + y) % 4
        c.scale(0.7 + k * 0.07, 0.68 + ((i + j * 3 + y) % 5) * 0.12)
        const ceramic = c.createLinearGradient(-25, 0, 25, 0)
        ceramic.addColorStop(0, '#4a392e')
        ceramic.addColorStop(0.32, ['#e8c99a', '#c68d58', '#d8d6c5', '#93b5b0'][k])
        ceramic.addColorStop(1, '#493827')
        c.fillStyle = ceramic
        c.beginPath()
        c.moveTo(-11, 0)
        c.bezierCurveTo(-38, -44, -10, -38, -12, -57)
        c.lineTo(12, -57)
        c.bezierCurveTo(10, -38, 38, -44, 11, 0)
        c.fill()
        c.fillRect(-15, -61, 30, 5)
        c.restore()
      }
      c.fillStyle = '#33271f'
      c.fillRect(35, y, 264, 9)
      c.fillStyle = '#ae8159'
      c.fillRect(35, y, 264, 2)
    }
    const sky = c.createLinearGradient(0, 0, 0, 304)
    sky.addColorStop(0, 'rgba(147,183,203,.64)')
    sky.addColorStop(0.45, 'rgba(142,170,173,.26)')
    sky.addColorStop(0.6, 'rgba(24,43,49,.55)')
    sky.addColorStop(1, 'rgba(76,89,91,.18)')
    c.fillStyle = sky
    c.fillRect(0, 0, 328, 304)
    c.fillStyle = 'rgba(215,232,229,.09)'
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(245, 0)
    c.lineTo(0, 254)
    c.fill()
    c.restore()
  }
  return texture
}
