import * as THREE from 'three'
import { Batch, colorMaterial, type V } from '../world/batch.ts'
import type { Assets } from '../world/assets.ts'

export type P = [number, number]
export const lime = 0xfffbed,
  iron = 0x373537,
  render = 0xd6d5d5
const brick = [0xb67356, 0xc5876b, 0xb87862, 0xa96650, 0xcb8d70]

// One repeating texture, with the nave's checks and tower rosettes in separate strips.
function azulejos() {
  const pixels = new Uint8Array(128 * 256 * 4)
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 128; x++) {
      const t = y % 128,
        u = x - 64,
        v = t - 64,
        r = Math.hypot(u, v)
      const rim = Math.min(t, 127 - t)
      const blue =
        rim < 5 ||
        (y < 128 || rim < 20
          ? ((x >> 4) + (t >> 4)) % 2 === 0
          : r < 35 && (r > 30 || r < 7 || Math.cos(8 * Math.atan2(v, u)) > (r - 23) / 9))
      pixels.set(blue ? [40, 52, 119, 255] : [255, 251, 241, 255], 4 * (128 * y + x))
    }
  const map = new THREE.DataTexture(pixels, 128, 256)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = THREE.RepeatWrapping
  map.generateMipmaps = true
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.anisotropy = 1
  map.needsUpdate = true
  return map
}

export class Works {
  shell = new Batch()
  trim = new Batch()
  clay = new Batch()
  blue = new Batch()
  fine = new Batch()
  solids: { x: number; z: number; r: number }[] = []

  finish({ textures }: Assets) {
    const root = new THREE.Group()
    root.name = 'El Ingenio · La Alcoholera y naves'
    const plain = colorMaterial()
    // Compensate the shared albedo maps in linear colour space.
    const plaster = colorMaterial(textures.plaster),
      tile = colorMaterial(textures.tile)
    plaster.color.setRGB(3.6, 3.98, 4.78)
    tile.color.setRGB(6.2, 5.9, 5.7)
    this.shell.addTo(root, plaster, true)
    this.trim.addTo(root, plain, true)
    this.clay.addTo(root, tile, true)
    this.blue.addTo(root, colorMaterial(azulejos()))
    const close = this.fine.addTo(root, plain)
    if (close) close.name = 'Rejería, ladrillos y carpintería'
    root.visible = false
    function update(x: number, z: number, _time: number, range: number, _evening = false, detail = 100) {
      const d2 = (x + 587) ** 2 + (z - 203) ** 2
      root.visible = d2 < (range + 54) ** 2
      if (close) close.visible = d2 < (detail + 42) ** 2
    }
    return { root, solids: this.solids, update }
  }

  // The edge order follows the mapped exterior. Positive depth faces the street.
  face(a: P, b: P, base: number) {
    const w = Math.hypot(b[0] - a[0], b[1] - a[1])
    const ux = (b[0] - a[0]) / w,
      uz = (b[1] - a[1]) / w
    const at = (u: number, y: number, d = 0): V => [a[0] + ux * u - uz * d, base + y, a[1] + uz * u + ux * d]
    const box = (
      u: number,
      y: number,
      d: number,
      width: number,
      h: number,
      depth: number,
      color: number,
      batch = this.trim,
    ) => {
      const [x, py, z] = at(u, y, d)
      batch.box(x, py, z, width, h, depth, color, ux, uz, true)
    }
    const wall = (high: number, color: number, low = -1.75) => {
      this.shell.quad(
        at(0, low),
        at(w, low),
        at(w, high),
        at(0, high),
        color,
        w / 4,
        (high - low) / 4,
        0,
        0,
        0.66,
        1,
      )
    }
    const band = (left: number, right: number, y: number, h: number, floral = false) => {
      const d = 0.154
      this.blue.quad(
        at(left, y, d),
        at(right, y, d),
        at(right, y + h, d),
        at(left, y + h, d),
        0xffffff,
        Math.round((right - left) / h),
        0.49,
        0,
        floral ? 0.505 : 0.005,
      )
    }
    const pier = (u: number, top: number) => {
      box(u, (top - 0.6) / 2, 0.022, 0.55, top + 0.6, 0.108, lime)
      for (let y = 0.5; y < top - 0.2; y += 0.92) box(u, y, 0.04, 0.74, 0.46, 0.08, lime, this.fine)
    }
    const arch = (u: number, sill: number, width: number, h: number, door = false) => {
      const top = sill + h,
        radius = width / 2,
        rise = width * 0.115
      const left = u - radius,
        right = u + radius
      const frame = width > 2.5 ? 0.35 : 0.215
      const glass = door ? 0x49352c : 0x24303b
      box(u, sill + h / 2, 0.028, width, h, 0.085, glass)
      // Segmental brick lintel and dark soffit, faceted independently of the wall.
      const arc = (t: number, v: number, d: number) => at(u + t * (radius + v), top + rise * (1 - t * t) + v, d)
      const count = width > 2 ? 19 : 11
      for (let i = 0; i < count; i++) {
        const l = (2 * i) / count - 1,
          r = (2 * (i + 1)) / count - 1
        this.trim.quad(
          at(u + l * radius, top - 0.01, 0.069),
          at(u + r * radius, top - 0.01, 0.069),
          arc(r, 0, 0.069),
          arc(l, 0, 0.069),
          glass,
        )
        this.trim.quad(
          arc(l, 0, 0.14),
          arc(r, 0, 0.14),
          arc(r, frame, 0.14),
          arc(l, frame, 0.14),
          brick[(i * 3) % brick.length],
        )
        this.trim.quad(arc(l, 0, 0.064), arc(r, 0, 0.064), arc(r, 0, 0.14), arc(l, 0, 0.14), 0x694338)
        this.trim.quad(arc(l, frame, 0), arc(r, frame, 0), arc(r, frame, 0.14), arc(l, frame, 0.14), 0xa46d55)
      }
      for (const x of [left - frame / 2, right + frame / 2]) {
        const leg = door ? h : 0.4
        box(x, top - leg / 2, 0.059, frame, leg, 0.16, 0xb7785d)
        for (let j = 0.09; j < leg; j += 0.09) {
          const lo = x - frame / 2,
            hi = x + frame / 2,
            y = top - j
          this.fine.quad(
            at(lo, y, 0.144),
            at(hi, y, 0.144),
            at(hi, y + 0.009, 0.144),
            at(lo, y + 0.009, 0.144),
            0xe6c4ab,
          )
        }
      }
      if (door) {
        for (let j = 1; j < 14; j++)
          box(left + (width * j) / 14, sill + h / 2, 0.074, j === 7 ? 0.049 : 0.012, h, 0.01, 0x2c2321, this.fine)
        for (const sign of [-1, 1]) box(u + sign * 0.1, 1.12, 0.115, 0.033, 0.38, 0.085, 0xc59a54, this.fine)
      } else {
        box(u, sill - 0.053, 0.075, width + 0.23, 0.12, 0.245, 0xb17c65)
        for (let j = 1; j < 5; j++)
          box(left + (width * j) / 5, sill + h / 2, 0.091, 0.028, h, 0.035, iron, this.fine)
        for (let y = sill + 0.31; y < top; y += 0.31) box(u, y, 0.094, width, 0.029, 0.036, 0x17191c, this.fine)
      }
    }
    return { at, w, wall, box, band, pier, arch }
  }
}

export type Face = ReturnType<Works['face']>
