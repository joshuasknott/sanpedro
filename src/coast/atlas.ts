import { random } from '../math.ts'
import { canvasTexture } from '../world/batch.ts'

// All fibres, timber, textiles and lettering are drawn locally. Insets keep
// neighbouring parts of the atlas out of the lower mip levels.
export const patches = {
  paint: [1004, 951, 12, 18],
  stone: [893, 927, 99, 82],
  straw: [10, 7, 1004, 293],
  grain: [9, 322, 240, 99],
  guide: [267, 322, 229, 99],
  plankEnds: [520, 320, 14, 384],
  planks: [552, 320, 460, 384],
  marble: [523, 728, 180, 181],
  canvas: [526, 928, 169, 76],
  guadalmina: [719, 729, 292, 86],
  sol: [719, 826, 292, 84],
  sos: [720, 924, 161, 85],
  guayaba: [9, 440, 489, 87],
  pesquera: [9, 537, 489, 87],
  abrevadero: [9, 634, 489, 87],
  hawaii: [9, 731, 489, 87],
  rescue: [9, 828, 489, 76],
  playa: [9, 916, 489, 97],
}
export type Patch = keyof typeof patches

export function makeAtlas() {
  const { ctx: c, texture } = canvasTexture(1024)
  // Many painted parts share a single white texel. A zero-area UV
  // footprint can produce undefined anisotropic samples on some drivers.
  texture.anisotropy = 1
  texture.name = 'Costa · cañizo, tarima y rótulos'
  const rng = random(5423)
  const fill = (color: string, x: number, y: number, w: number, h: number) => {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  }
  const strand = (color: string, x: number, y: number, dx: number, dy: number, w: number) => {
    c.strokeStyle = color
    c.lineWidth = w
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(x + dx, y + dy)
    c.stroke()
  }
  fill('#fff', 0, 310, 1024, 714)
  // Three overlapping skirts of esparto. The transparent lower edge is
  // clipped by the same material in the colour and shadow passes.
  fill('#815b35', 0, 0, 1024, 222)
  const reeds = ['#987149', '#765035', '#c79e62', '#dec48c', '#ab8051', '#e3cb94', '#bd9461']
  for (let layer = 2; layer >= 0; layer--) {
    for (let i = 0; i < 2300; i++) {
      const x = rng() * 1048 - 12,
        y = layer * 76 - 9 - rng() * 43
      const len = (layer === 2 ? 131 : 112) + rng() * 42
      const dx = rng() * 18 - 9 + Math.sin(x * 0.17) * 5
      strand('#40240a7a', x + 1.5, y, dx, len + 2, 3 + rng() * 3)
      strand(reeds[Math.floor(rng() * reeds.length)], x, y, dx, len, 1.1 + rng() * 3)
      if (i % 4 === 0) strand('#fff2c372', x, y + 6, dx, len * 0.8, 0.8)
    }
  }

  // Timber has long silver streaks, short grain and recessed fasteners.
  function timber(x: number, y: number, w: number, h: number, color: string) {
    fill(color, x, y, w, h)
    for (let j = 0; j < h * 4; j++) {
      const u = rng() * (w - 20)
      strand(
        j % 2 ? '#44281824' : '#fffce432',
        x + u,
        y + 1 + rng() * (h - 2),
        Math.min(w - u, rng() * 178 + 4),
        rng() * 1.5 - 0.75,
        0.5 + rng(),
      )
    }
  }
  timber(0, 315, 256, 112, '#fff9ed')
  // Small orientation map at the western beach entrances. A schematic of
  // the local shore from the Guadalmina mouth to Torre de las Bóvedas.
  fill('#f6f0df', 261, 317, 240, 109)
  c.save()
  c.translate(273, 345)
  c.scale(0.62, 0.62)
  c.translate(-274, -330)
  fill('#bed0b0', 274, 330, 143, 84)
  const outline = [
    [274, 408],
    [286, 401],
    [298, 390],
    [312, 379],
    [330, 366],
    [344, 354],
    [364, 347],
    [384, 343],
    [403, 339],
    [417, 331],
  ]
  for (let i = 1; i < outline.length; i++) {
    const [x, y] = outline[i - 1],
      [u, v] = outline[i]
    for (let j = x; j < u; j++) {
      const y0 = y + ((v - y) * (j - x)) / (u - x)
      fill('#e6c287', j, y0 - 6, 1, 8)
      fill('#4691aa', j, y0, 1, 414 - y0)
    }
    strand('#f9f5dd', x, y - 13, u - x, v - y, 2.5)
  }
  strand('#4691aa', 279, 330, 4, 73, 4)
  c.textBaseline = 'middle'
  c.textAlign = 'center'
  c.fillStyle = '#164856'
  c.font = 'bold 12px Arial, sans-serif'
  c.fillText('GOLF', 306, 345)
  c.restore()
  c.textBaseline = 'middle'
  c.textAlign = 'center'
  fill('#1e5262', 368, 329, 122, 41)
  c.fillStyle = '#f9f4de'
  c.font = 'bold 10px Arial, sans-serif'
  c.fillText('FUERA DE TEMPORADA', 429, 341, 114)
  c.font = 'bold 13px Arial, sans-serif'
  c.fillText('SIN SOCORRISMO', 429, 358, 114)
  c.fillStyle = '#b82e23'
  c.font = 'bold 29px Arial, sans-serif'
  c.fillText('112', 429, 388)
  c.font = 'bold 10px Arial, sans-serif'
  c.fillText('EMERGENCIAS', 429, 408)
  // Twelve slats per ~2 m section. The narrow strip to the left wraps the
  // same joints round the exposed ends without individual board geometry.
  const [left, first, width] = patches.planks
  const [edge, , depth] = patches.plankEnds
  const wood = random(19091)
  const boards = ['#ad9378', '#c1ae94', '#99846f', '#b7a287', '#c7b294', '#aa9987', '#b39a7e']
  const oval = (color: string, x: number, y: number, rx: number, ry: number) => {
    c.fillStyle = color
    c.beginPath()
    c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
    c.fill()
  }
  fill('#ac9781', 512, 310, 512, 404)
  for (let i = 0; i < 12; i++) {
    const y = first + i * 32
    const tone = boards[Math.floor(rng() * boards.length)]
    timber(left - 6, y + 1, width + 12, 30, tone)
    fill(tone, edge - 6, y + 1, depth + 12, 30)
    // Long fibres turn around small, dark knots. Keep the growth rings
    // broad enough to survive minification along the walking direction.
    const knot = left + 54 + wood() * (width - 108)
    const centre = y + 10 + wood() * 12
    const knotted = i === 1 || i === 5 || i === 8 || i === 10
    const bend = knotted ? 4.5 : 1.6
    for (let j = 0; j < 18; j++) {
      const v = y + 4 + wood() * 24
      const arc = (v < centre ? -bend : bend) / (1 + Math.abs(v - centre) * 0.17)
      c.strokeStyle = j % 3 ? '#50301d28' : '#fff2d642'
      c.lineWidth = 0.6 + wood() * 1.4
      c.beginPath()
      c.moveTo(left, v + wood() * 4 - 2)
      c.bezierCurveTo(knot - 34, v, knot - 26, v + arc, knot, v + arc)
      c.bezierCurveTo(knot + 28, v + arc, knot + 36, v, left + width, v + wood() * 4 - 2)
      c.stroke()
    }
    if (knotted) {
      oval('#62422c66', knot, centre, 11, 3.8)
      oval('#442d22a0', knot + 1, centre, 6, 2.2)
    }
    // A few shorter replacement boards meet over a support. Sink the
    // galvanized heads into a dark ring with a dull lower lip.
    const joint = i === 3 || i === 9 ? left + Math.round(width * (i === 3 ? 1 / 3 : 2 / 3)) : 0
    if (joint) {
      fill('#52372832', joint, y + 1, left + width - joint, 30)
      fill('#473323', joint - 1, y + 1, 2, 30)
      fill('#fff3cc94', joint + 1, y + 1, 1, 30)
    }
    for (const sign of [-1, 1]) {
      const end = sign === 1 ? left : left + width
      // Sand abrades the exposed tips and collects in the open grain.
      for (let j = 0; j < 22; j++) {
        fill('#ffe4ac65', end + sign * wood() ** 2 * 23, y + 2 + wood() * 27, 0.6 + wood(), 1)
      }
      for (let j = 0; j < 10; j++) {
        strand(j % 3 ? '#60412950' : '#fff3cd80', end, y + 3 + wood() * 26, sign * (4 + wood() ** 2 * 37), 0.4, 1)
      }
      const screws = [end + sign * 15]
      if (joint) screws.push(joint + sign * 9)
      for (const u of screws) {
        for (const v of [8, 24]) {
          const x = u + wood() - 0.5
          oval('#fceaccaf', x, y + v + 0.9, 2.5, 2.5)
          oval('#483628', x, y + v, 2.4, 2.4)
          oval('#98958a', x, y + v, 1.52, 1.52)
          oval('#3a3530', x, y + v, 0.75, 0.75)
        }
      }
    }
    // Rolled arrises, darker end grain and a recessed bearer at sand level.
    fill('#5035246b', edge - 6, y + 1, depth + 12, 30)
    fill('#453122', edge - 6, y + 1, 12, 30)
    fill('#fff2d180', edge + depth - 1, y + 1, 1, 30)
    const gap = i === 0 ? 4 : 2
    fill('#372a22', 514, y - gap / 2, 510, gap)
    fill('#fff2c597', 514, y + gap / 2, 510, 1.35)
    fill('#5235256b', 514, y + 29, 510, 2)
  }
  fill('#372a22', 514, first + 382, 510, 4)
  fill('#bfbab1', 516, 719, 377, 292)
  for (let i = 0; i < 2; i++)
    for (let j = 0; j < 2; j++) {
      const x = 523 + i * 91,
        y = 728 + j * 91
      fill(rng() < 0.5 ? '#e9e4dc' : '#eeeae3', x, y, 89, 89)
      for (let k = 0; k < 300; k++) fill('#827f7618', x + rng() * 88, y + rng() * 88, 1, 1)
    }
  fill('#fff', 712, 716, 312, 308)
  fill('#fff', 515, 920, 200, 104)
  for (let x = 518; x < 700; x += 3) fill('#efe9e0', x, 923, 1, 90)
  for (let y = 923; y < 1014; y += 4) fill('#ece6da88', 518, y, 182, 1)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  const bars = [
    ['Guayaba', '#306960', '#fff2cb'],
    ['La Pesquera', '#174361', '#fcf3d8'],
    ['El Abrevadero', '#efeadb', '#1f5255'],
    ['Hawaii Kai', '#984b33', '#fff2cd'],
  ]
  bars.forEach(([label, color, ink], i) => {
    const y = 440 + i * 97
    fill(color, 5, y - 3, 496, 93)
    for (const x of [25, 417]) {
      fill(ink, x, y + 44, 63, 2)
      fill(ink, x + 13, y + 50, 37, 2)
    }
    c.fillStyle = ink
    c.font = i % 2 ? 'bold 53px Georgia, serif' : 'italic bold 54px Georgia, serif'
    c.fillText(label, 253, y + 45, 316)
  })
  fill('#b82e23', 4, 824, 498, 84)
  c.fillStyle = '#ffffff'
  c.font = 'bold 41px Arial, sans-serif'
  c.fillText('SOCORRISMO   ·   112', 253, 869, 450)
  fill('#154d65', 4, 912, 498, 106)
  fill('#44aaad', 4, 1004, 498, 12)
  c.fillStyle = '#fff6dc'
  c.font = 'bold 19px Arial, sans-serif'
  c.fillText('P L A Y A   D E', 253, 938)
  c.font = 'bold 40px Georgia, serif'
  c.fillText('San Pedro Alcántara', 253, 976, 448)
  fill('#1e5262', 716, 725, 299, 94)
  fill('#57aaa7', 716, 809, 299, 10)
  c.fillStyle = '#f9f4de'
  c.font = 'bold 17px Arial, sans-serif'
  c.fillText('P L A Y A   D E', 865, 747)
  c.font = 'bold 41px Georgia, serif'
  c.fillText('Guadalmina', 865, 784, 264)
  fill('#fcf4de', 716, 823, 299, 90)
  c.fillStyle = '#cc7a42'
  c.font = 'bold 42px Georgia, serif'
  c.fillText('Sol Beach', 865, 856, 268)
  c.font = 'bold 14px Arial, sans-serif'
  c.fillText('G U A D A L M I N A', 865, 891)
  fill('#fdf9ed', 717, 920, 170, 96)
  c.fillStyle = '#ce3f27'
  c.font = 'bold 69px Arial, sans-serif'
  c.fillText('SOS', 800, 969, 146)
  // Mottling for the cut rocks of the western groynes.
  fill('#efece1', 890, 924, 106, 89)
  for (let i = 0; i < 1320; i++) {
    const x = 891 + 97 * rng(),
      y = 925 + 80 * rng(),
      size = rng() ** 3 * 6 + 0.4
    fill(i % 3 === 0 ? '#7969573d' : i % 2 ? '#534e482d' : '#ffffff50', x, y, size * 1.5, size)
  }
  return texture
}
