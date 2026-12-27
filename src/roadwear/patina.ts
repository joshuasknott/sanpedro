import { random } from '../math.ts'
import { facing, shift } from '../roads/path.ts'
import { canvasTexture } from '../world/batch.ts'
import type { Snap } from '../world/town.ts'
import type { Detail } from './placement.ts'

// The first eight cells are the baked castings. Append a shallow row of two
// 128 px lids and six 256 × 64 gutter strips, all in the same draw and sampler.
const lid = 8,
  strip = 10
export function wearUV(slot: number, s: number, t: number): [number, number] {
  if (slot < lid) return [((slot % 4) + s) / 4, (Math.floor(slot / 4) + t) / 2.5]
  if (slot < strip) return [(slot - lid + s) / 8, (4 + t) / 5]
  const i = slot - strip
  return [(1 + (i % 3) + t) / 4, (8 + Math.floor(i / 3) + s) / 10]
}

// Keep each companion with its original, already spaced and reserved, anchor.
// A separate seed preserves the locations of every other casting in town.
export function patina(item: Detail, snap: Snap) {
  const rand = random(Math.imul(Math.round(item.x * 100), 73856093) ^ Math.round(item.z * 100))
  let main = item
  if (item.slot < 2 && rand() < 0.46) {
    const width = 0.54 + 0.21 * rand()
    main = { ...item, slot: lid + item.slot, width, length: width }
  } else if (item.slot >= 3 && item.slot < 6 && rand() < 0.44) {
    // A narrow sealed joint in place of some of the larger tar rectangles.
    main = { ...item, slot: 6 + Math.floor(rand() * 2), width: Math.min(item.width, 0.73 + rand() * 0.31) }
  }
  const drain = item.slot === 2
  if (!drain && rand() < 0.35) return { main }
  // Face the strip so positive transverse UV always points towards the kerb.
  // Let runoff collect at grates, with loose material caught on either side.
  const side = Math.sign(snap.offset)
  const drift = drain ? 0 : (rand() - 0.5) * 2.4
  const centre = facing(shift(item, side * (-snap.edge - 0.25), drift), side)
  const gutter = {
    ...centre,
    width: 0.5,
    length: drain ? 2.35 + rand() * 0.7 : 1.65 + rand() * 1.08,
    slot: strip + Math.floor(rand() * 6),
  }
  return { main, gutter }
}

type Brush = CanvasRenderingContext2D

function service(c: Brush, image: CanvasImageSource, water: boolean) {
  // Old cement bedding, recessed square frame, then a round water valve
  // or a ribbed access panel with a pair of recessed lifting keys.
  c.fillStyle = '#241e1788'
  c.fillRect(8, 8, 112, 112)
  c.fillStyle = '#82786bd0'
  c.fillRect(11, 11, 106, 106)
  c.fillStyle = '#292827'
  c.fillRect(15, 15, 98, 98)
  c.fillStyle = '#514d47'
  c.fillRect(18, 18, 92, 92)
  // Pick up a little aggregate from the baked excavation, including its
  // ragged joint, to break up the straight outside edge of the bedding.
  c.globalAlpha = 0.48
  c.drawImage(image, 768, 0, 256, 256, -4, -1, 136, 130)
  c.globalAlpha = 1
  if (water) {
    c.drawImage(image, 0, 0, 256, 256, 11, 11, 106, 106)
    return
  }
  c.strokeStyle = '#1c1919'
  c.lineWidth = 3
  c.strokeRect(23, 23, 82, 82)
  for (let y = 30; y < 103; y += 7) {
    c.fillStyle = '#302c28'
    c.fillRect(29, y, 70, 2)
    c.fillStyle = '#69635a'
    c.fillRect(29, y + 2, 70, 1)
  }
  for (const x of [33, 82]) {
    c.fillStyle = '#514b44'
    c.fillRect(x - 3, 56, 19, 16)
    c.fillStyle = '#191819'
    c.fillRect(x, 61, 13, 6)
  }
}

function runoff(c: Brush, variant: number) {
  const rand = random(12073 + variant * 4187)
  // Feathered dark water tracks with an intermittent rim of dry silt.
  for (let i = 0; i < 10; i++) {
    c.save()
    c.translate(75 + rand() * 106, 32 + rand() * 15)
    c.scale(33 + rand() * 35, 5 + rand() * 9)
    const wash = c.createRadialGradient(0, 0, 0, 0, 0, 1)
    wash.addColorStop(0, i < 7 ? '#261e1760' : '#ad8d5c39')
    wash.addColorStop(1, '#271e1600')
    c.fillStyle = wash
    c.fillRect(-1, -1, 2, 2)
    c.restore()
  }
  for (let i = 0; i < 92; i++) {
    c.fillStyle = rand() < 0.55 ? '#211c1794' : '#a083525e'
    c.fillRect(30 + rand() * 196, 50 - rand() ** 2 * 23, 0.6 + rand() * 2.2, 0.6 + rand())
  }
  if (variant < 2) return
  // Curled, two-tone leaf blades. Leave the centre clear for the grate.
  const x = variant % 2 ? 51 : 205
  for (let i = 0; i < variant; i++) {
    c.save()
    const loose = i === 1 && variant >= 4
    c.translate((loose ? 256 - x : x) + rand() * 40 - 20, 25 + rand() * 18)
    c.rotate((rand() - 0.5) * 2.1)
    const w = i === 0 ? 16 : 4 + rand() * 6
    const curl = i === 0 ? -6 : -8
    c.beginPath()
    c.moveTo(-w, 0)
    c.quadraticCurveTo(-2, curl, w, 2)
    c.quadraticCurveTo(1, 3, -w, 0)
    c.strokeStyle = '#21190e7a'
    c.lineWidth = 1.6
    c.stroke()
    c.fillStyle = ['#ab7a3d', '#86633b', '#b29052', '#7b703d'][i % 4]
    c.fill()
    c.beginPath()
    c.moveTo(-w, 0)
    c.quadraticCurveTo(0, -2, w, 2)
    c.quadraticCurveTo(1, 3, -w, 0)
    c.fillStyle = '#492e19a8'
    c.fill()
    c.restore()
  }
}

export function wearMap(image: CanvasImageSource) {
  const { ctx, texture } = canvasTexture(1024, 640)
  ctx.drawImage(image, 0, 0)
  for (let slot = lid; slot < strip + 6; slot++) {
    const [u, v] = wearUV(slot, 0, 0)
    ctx.save()
    ctx.translate(1024 * u, 640 * v)
    if (slot < strip) service(ctx, image, slot === lid)
    else runoff(ctx, slot - strip)
    ctx.restore()
  }
  return texture
}
