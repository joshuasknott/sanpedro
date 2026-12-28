import * as THREE from 'three'
import type { Assets } from '../world/assets.ts'
import { Batch, canvasTexture, colorMaterial } from '../world/batch.ts'
import type { V } from '../world/batch.ts'
import { trimBatch } from '../world/chunks.ts'
import { kerb } from '../world/surface.ts'
import { makeAtlas, patches } from './atlas.ts'
import type { Patch } from './atlas.ts'

export class Model extends Batch {
  skin: Patch = 'paint'
  override vertex(p: V, color: number, u = 0, v = 0, light = 1) {
    if (this.skin === 'paint') return super.vertex(p, color, 0.985, 0.065, light)
    const [x, y, w, h] = patches[this.skin]
    return super.vertex(p, color, (x + w * u) / 1024, 1 - (y + h * (1 - v)) / 1024, light)
  }
  panel(patch: Patch, a: V, b: V, c: V, d: V, tint = 0xffffff, foot = 1, top = 1) {
    this.skin = patch
    this.quad(a, b, c, d, tint, 1, 1, 0, 0, foot, top)
    this.skin = 'paint'
  }
  // Oriented rectangular section. Width is horizontal, depth normal
  // to the slope. Used for stringers, angled tubular steel and gunwales.
  rail(a: V, b: V, width: number, color: number, depth = width, ends = false) {
    const x = b[0] - a[0],
      y = b[1] - a[1],
      z = b[2] - a[2]
    const d = Math.hypot(x, z),
      len = Math.hypot(d, y)
    if (len < 0.001) return
    const u = d ? x / d : 1,
      v = d ? z / d : 0
    const corner = (p: V, i: number, j: number): V => [
      p[0] - i * v * width - j * u * (y / len) * depth,
      p[1] + j * (d / len) * depth,
      p[2] + i * u * width - j * v * (y / len) * depth,
    ]
    const a0 = corner(a, -0.5, -0.5),
      a1 = corner(a, 0.5, -0.5)
    const a2 = corner(a, 0.5, 0.5),
      a3 = corner(a, -0.5, 0.5)
    const b0 = corner(b, -0.5, -0.5),
      b1 = corner(b, 0.5, -0.5)
    const b2 = corner(b, 0.5, 0.5),
      b3 = corner(b, -0.5, 0.5)
    this.quad(a0, b0, b1, a1, color)
    this.quad(a1, b1, b2, a2, color)
    this.quad(a2, b2, b3, a3, color)
    this.quad(a3, b3, b0, a0, color)
    if (ends) {
      this.quad(a0, a1, a2, a3, color)
      this.quad(b3, b2, b1, b0, color)
    }
  }
}

type Draw = (model: Model) => void
type Spot = { x: number; z: number; r: number }

// The narrow coast fits in a few dozen static batches. Partition along
// the NE/SW beach axis and bake once during loading. Rebuilding the large
// lidos when crossing a streaming boundary stalls a moving camera.
class Bands<T extends Batch> {
  private readonly width: number
  private readonly rows = new Map<number, ((b: T) => void)[]>()
  private readonly meshes: THREE.Mesh[] = []
  constructor(width: number) {
    this.width = width
  }

  add(x: number, z: number, draw: (b: T) => void) {
    const key = Math.floor((0.79 * x - 0.61 * z) / this.width)
    let list = this.rows.get(key)
    if (!list) this.rows.set(key, (list = []))
    list.push(draw)
  }

  build(root: THREE.Group, material: THREE.Material, make: () => T, shadows: boolean) {
    for (const rows of this.rows.values()) {
      const batch = make()
      for (const draw of rows) draw(batch)
      const mesh = batch.addTo(root, material, shadows, shadows)
      if (shadows) trimBatch(mesh, 48, { compact: true })
      if (mesh) this.meshes.push(mesh)
    }
    this.rows.clear()
  }

  update(x: number, z: number, range: number) {
    for (const mesh of this.meshes) {
      const { center, radius } = mesh.geometry.boundingSphere!
      mesh.visible = (center.x - x) ** 2 + (center.z - z) ** 2 < (range + radius) ** 2
    }
  }
}

export class Strand {
  readonly root = new THREE.Group()
  readonly solids: Spot[] = []
  readonly level: (x: number, z: number) => number
  readonly main = new Bands<Model>(112)
  readonly trim = new Bands<Model>(56)
  readonly shade = new Bands<Batch>(110)
  readonly material = colorMaterial(makeAtlas())
  constructor(assets: Assets) {
    this.root.name = 'Paseo Marítimo · San Pedro'
    const { surface, height } = assets.streets
    this.level = (x, z) => {
      const y = surface(x, z)
      // In tiny gaps between clipped polygons the sampler returns bare
      // survey height. All of our footings are off-road on the raised layer.
      return y === height(x, z) ? y + kerb(9) : y
    }
    this.material.alphaTest = 0.46
  }

  build() {
    this.main.build(this.root, this.material, () => new Model(), true)
    this.trim.build(this.root, this.material, () => new Model(), true)
    // Soft occlusion survives when the sun's short shadow frustum moves on.
    const { ctx, texture } = canvasTexture(64)
    const fade = ctx.createRadialGradient(32, 32, 1, 32, 32, 31)
    fade.addColorStop(0, '#2b190bd0')
    fade.addColorStop(0.5, '#301b1070')
    fade.addColorStop(1, '#301b1000')
    ctx.fillStyle = fade
    ctx.fillRect(0, 0, 64, 64)
    const shade = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      opacity: 0.47,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    })
    this.shade.build(this.root, shade, () => new Batch(), false)
  }

  site(x: number, z: number, angle: number) {
    return new Site(this, x, z, angle)
  }

  update(x: number, z: number, range: number, detail: number) {
    this.main.update(x, z, range)
    this.trim.update(x, z, detail)
    this.shade.update(x, z, Math.max(detail, 140))
  }
}

// Right-handed frame along each surveyed patch. Local +Z points to the sea.
export class Site {
  readonly world: Strand
  readonly x: number
  readonly z: number
  readonly y: number
  readonly angle: number
  readonly u: number
  readonly v: number
  constructor(world: Strand, x: number, z: number, angle: number) {
    this.world = world
    this.x = x
    this.z = z
    this.y = world.level(x, z)
    this.angle = angle
    this.u = Math.cos(angle)
    this.v = Math.sin(angle)
  }
  at(a: number, h: number, b: number): V {
    return [this.x + this.u * a - this.v * b, this.y + h, this.z + this.v * a + this.u * b]
  }
  floor(a: number, h: number, b: number): V {
    const p = this.at(a, 0, b)
    p[1] = this.world.level(p[0], p[2]) + h
    return p
  }
  offset(a: number, b: number, rotation = 0) {
    const p = this.at(a, 0, b)
    return this.world.site(p[0], p[2], this.angle + rotation)
  }
  box(
    m: Model,
    a: number,
    h: number,
    b: number,
    w: number,
    height: number,
    depth: number,
    color: number,
    bottom = false,
  ) {
    m.box(...this.at(a, h, b), w, height, depth, color, this.u, this.v, bottom)
  }
  hit(a: number, b: number, r: number) {
    const [x, , z] = this.at(a, 0, b)
    this.world.solids.push({ x, z, r })
  }
  draw(main: Draw, trim?: Draw) {
    this.world.main.add(this.x, this.z, main)
    if (trim) this.world.trim.add(this.x, this.z, trim)
  }
  shadow(a: number, b: number, w: number, d: number) {
    this.world.shade.add(this.x, this.z, (m) => {
      const p = (i: number, j: number) => this.floor(a + i * w, 0.014, b + j * d)
      m.quad(p(-0.5, 0.5), p(0.5, 0.5), p(0.5, -0.5), p(-0.5, -0.5), 0xffffff)
    })
  }
}
