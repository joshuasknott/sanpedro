import * as THREE from 'three'

export type Vertex = [x: number, y: number, z: number]
type UV = [u: number, v: number]
const plain: UV = [0, 0.97]
const lit: UV = [0, 0.995]
export const lampGlass = 0xffe6b9

// Reserve the last scanline for the rail lights and the two portico lanterns.
// This gives them a visible lens at dusk without a point light per fixture.
export function finish(map: THREE.DataTexture, roughness: number, metalness = 0, deckLighting = false) {
  const mask = new Uint8Array(64 * 4)
  mask.fill(255, mask.length - 4)
  if (deckLighting) {
    // A little warm spill on the outer boards below the recessed handrail.
    // The plain steel parts use a separate, unlit band at V = 0.97.
    for (let i = 0; i < 57; i++) {
      const edge = Math.min(i, 56 - i) / 28
      mask.fill(Math.round(5 + 16 * (1 - edge) ** 2), i * 4, i * 4 + 4)
    }
  }
  const emissiveMap = new THREE.DataTexture(mask, 1, 64)
  emissiveMap.needsUpdate = true
  return new THREE.MeshStandardMaterial({
    vertexColors: true,
    map,
    side: THREE.DoubleSide,
    roughness,
    metalness,
    emissiveMap,
    emissive: 0xffdfa0,
    emissiveIntensity: 0.84,
  })
}

// Append straight to one indexed mesh per culling region. Faces have independent
// normals, so sharp edges stay sharp without a BufferGeometry per plank or bar.
export class Batch {
  private positions: number[] = []
  private colors: number[] = []
  private uvs: number[] = []
  private indices: number[] = []
  private palette = new Map<number, THREE.Color>()
  private frame = { x: 0, z: 0, cos: 1, sin: 0 }
  private projection?: (x: number, y: number, z: number) => UV

  constructor(projection?: (x: number, y: number, z: number) => UV) {
    this.projection = projection
  }

  // Work in coordinates local to one elevation, looking down its -Z axis.
  elevation(x: number, z: number, yaw: number, draw: () => void) {
    const previous = this.frame
    this.frame = { x, z, cos: Math.cos(yaw), sin: Math.sin(yaw) }
    draw()
    this.frame = previous
  }

  private vertex(tint: number, [x, y, z]: Vertex, uv: UV) {
    let color = this.palette.get(tint)
    if (!color) {
      color = new THREE.Color(tint)
      this.palette.set(tint, color)
    }
    const f = this.frame
    const px = f.x + x * f.cos + z * f.sin,
      pz = f.z + z * f.cos - x * f.sin
    this.positions.push(px, y, pz)
    this.colors.push(Math.round(255 * color.r), Math.round(255 * color.g), Math.round(255 * color.b))
    if (tint === lampGlass) uv = lit
    else if (this.projection && uv === plain) uv = this.projection(px, y, pz)
    this.uvs.push(uv[0], uv[1])
  }

  tri(tint: number, a: Vertex, b: Vertex, c: Vertex) {
    const n = this.positions.length / 3
    this.vertex(tint, a, plain)
    this.vertex(tint, b, plain)
    this.vertex(tint, c, plain)
    this.indices.push(n, n + 1, n + 2)
  }

  quad(tint: number, a: Vertex, b: Vertex, c: Vertex, d: Vertex, uv?: [UV, UV, UV, UV]) {
    const n = this.positions.length / 3
    this.vertex(tint, a, uv?.[0] ?? plain)
    this.vertex(tint, b, uv?.[1] ?? plain)
    this.vertex(tint, c, uv?.[2] ?? plain)
    this.vertex(tint, d, uv?.[3] ?? plain)
    this.indices.push(n, n + 1, n + 2, n, n + 2, n + 3)
  }

  // A masonry block or tapered moulding, specified as front and back faces.
  block(tint: number, a: Vertex, b: Vertex, c: Vertex, d: Vertex, e: Vertex, f: Vertex, g: Vertex, h: Vertex) {
    this.quad(tint, a, b, c, d)
    this.quad(tint, h, g, f, e)
    this.quad(tint, a, e, f, b)
    this.quad(tint, b, f, g, c)
    this.quad(tint, c, g, h, d)
    this.quad(tint, d, h, e, a)
  }

  box(tint: number, x: number, y: number, z: number, w: number, h: number, d: number) {
    const l = x - w / 2,
      r = x + w / 2,
      b = y - h / 2,
      t = y + h / 2
    const near = z + d / 2,
      far = z - d / 2
    this.block(
      tint,
      [l, b, near],
      [r, b, near],
      [r, t, near],
      [l, t, near],
      [l, b, far],
      [r, b, far],
      [r, t, far],
      [l, t, far],
    )
  }

  // Capped or open sections. A varying end radius makes the bells and lanterns.
  tube(tint: number, a: Vertex, b: Vertex, radius: number, sides = 8, end = radius, caps = false) {
    const dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize()
    const u = new THREE.Vector3(0, 1, 0)
    if (Math.abs(dir.y) > 0.99) u.set(1, 0, 0)
    u.cross(dir).normalize()
    const v = dir.clone().cross(u)
    const point = (o: Vertex, r: number, i: number): Vertex => {
      const t = (i * Math.PI * 2) / sides,
        c = Math.cos(t) * r,
        s = Math.sin(t) * r
      return [o[0] + u.x * c + v.x * s, o[1] + u.y * c + v.y * s, o[2] + u.z * c + v.z * s]
    }
    let p = point(a, radius, 0),
      q = point(b, end, 0)
    for (let i = 1; i <= sides; i++) {
      const next = point(a, radius, i),
        tip = point(b, end, i)
      this.quad(tint, p, next, tip, q)
      if (caps) {
        this.tri(tint, a, next, p)
        this.tri(tint, b, q, tip)
      }
      p = next
      q = tip
    }
  }

  mesh(name: string, material: THREE.MeshStandardMaterial): THREE.Mesh {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    g.setAttribute('color', new THREE.Uint8BufferAttribute(this.colors, 3, true))
    if (material.map) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2))
    g.setIndex(this.indices)
    g.computeVertexNormals()
    g.computeBoundingSphere()
    const mesh = new THREE.Mesh(g, material)
    mesh.name = name
    mesh.castShadow = true
    mesh.receiveShadow = true
    mesh.matrixAutoUpdate = false
    return mesh
  }
}
