import * as THREE from 'three'

export type V = [number, number, number]
const linear = new Map<number, THREE.Color>()

export function paint(hex: number) {
  let c = linear.get(hex)
  if (!c) {
    c = new THREE.Color(hex)
    linear.set(hex, c)
  }
  return c
}

// Some mapless shaders use UVs for flags, windows or fountain jets.
function canOmitUV(material: THREE.Material) {
  const type = material.constructor
  return (
    (type === THREE.MeshLambertMaterial || type === THREE.MeshBasicMaterial) &&
    material.onBeforeCompile === THREE.Material.prototype.onBeforeCompile &&
    material.onBeforeRender === THREE.Material.prototype.onBeforeRender &&
    !material.defines &&
    !Object.values(material).some((value) => value?.isTexture)
  )
}

function canPackSurface(material?: THREE.Material) {
  return (
    material instanceof THREE.MeshLambertMaterial ||
    material instanceof THREE.MeshBasicMaterial ||
    material instanceof THREE.MeshPhongMaterial ||
    material instanceof THREE.MeshStandardMaterial
  )
}

function unitColors(rgb: number[]) {
  for (let i = 0; i < rgb.length; i++) {
    if (!(rgb[i] >= 0 && rgb[i] <= 1)) return false
  }
  return true
}

// An out-of-range JS value can round to 0 or 1 in a raw Float32 run.
// Remember that case so a later join takes the same fallback as addTo.
const unbounded = new WeakSet<THREE.BufferGeometry>()

function joinColors(runs: THREE.BufferGeometry[], size: number) {
  if (runs.some((run) => unbounded.has(run))) return
  const colors = new Uint16Array(size)
  let offset = 0
  for (const run of runs) {
    const source = run.attributes.color.array
    for (let i = 0; i < source.length; i++) {
      // Raw attributes are editable. Check for late changes while copying.
      const value = source[i]
      if (!(value >= 0 && value <= 1)) return
      colors[offset++] = Math.floor(value * 65535 + 0.5)
    }
  }
  return colors
}

// Write directly into the final arrays. Runs from Batch.build already have
// Float32 colours and independent, area-weighted normals.
export function joinAttributes(material: THREE.Material, runs: THREE.BufferGeometry[], vertices: number) {
  const geometry = new THREE.BufferGeometry()
  const pack = canPackSurface(material)
  const omitUV = canOmitUV(material)
  for (const [key, attribute] of Object.entries(runs[0].attributes)) {
    if (key === 'uv' && omitUV) continue
    const size = vertices * attribute.itemSize
    let offset = 0
    if (pack && key === 'normal') {
      const normals = new Int16Array(size)
      for (const run of runs) {
        const source = run.attributes.normal.array
        for (let i = 0; i < source.length; i++) normals[offset++] = Math.floor(source[i] * 32767 + 0.5)
      }
      geometry.setAttribute(key, new THREE.BufferAttribute(normals, 3, true))
      continue
    }
    if (pack && key === 'color') {
      const colors = joinColors(runs, size)
      if (colors) {
        geometry.setAttribute(key, new THREE.BufferAttribute(colors, 3, true))
        continue
      }
    }
    if (runs.length === 1) {
      geometry.setAttribute(key, attribute)
    } else {
      const data = new Float32Array(size)
      for (const run of runs) {
        const source = run.attributes[key].array
        data.set(source, offset)
        offset += source.length
      }
      geometry.setAttribute(key, new THREE.BufferAttribute(data, attribute.itemSize))
    }
  }
  return geometry
}

function packSurface(g: THREE.BufferGeometry, rgb: number[]) {
  // computeVertexNormals has finished accumulating area-weighted faces in Float32.
  // Reuse its buffer for two half-size views. Write forwards so each normal
  // ends before the next unread float, then fill the second half with colour.
  const source = g.getAttribute('normal').array
  const n = source.length
  const bounded = unitColors(rgb)
  const normals = bounded ? new Int16Array(source.buffer, source.byteOffset, n) : new Int16Array(n)
  for (let i = 0; i < n; i++) normals[i] = Math.round(source[i] * 32767)
  g.setAttribute('normal', new THREE.BufferAttribute(normals, 3, true))

  if (bounded) {
    // Linear colours need 16 bits to retain the darkest sRGB shades.
    const colors = new Uint16Array(source.buffer, source.byteOffset + normals.byteLength, n)
    for (let i = 0; i < n; i++) colors[i] = Math.round(Math.fround(rgb[i]) * 65535)
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3, true))
  } else {
    // Keep the entire colour stream in Float32 when lighting goes out of range.
    source.set(rgb)
    g.setAttribute('color', new THREE.BufferAttribute(source, 3))
  }
}

// Accumulate static, world-space faces per district cell. Most of the town
// shares one shader and a small number of texture atlases, including signs.
export class Batch {
  private p: number[] = []
  private c: number[] = []
  private t: number[] = []
  private indices: number[] = []

  get count() {
    return this.indices.length / 3
  }

  vertex(v: V, hex: number, u = 0, w = 0, light = 1) {
    const color = paint(hex)
    this.p.push(v[0], v[1], v[2])
    this.c.push(light * color.r, light * color.g, light * color.b)
    this.t.push(u, w)
    return this.p.length / 3 - 1
  }

  triangle(a: number, b: number, c: number) {
    this.indices.push(a, b, c)
  }

  quad(a: V, b: V, c: V, d: V, hex: number, u = 1, v = 1, x = 0, y = 0, foot = 1, top = 1) {
    const i = this.vertex(a, hex, x, y, foot)
    this.vertex(b, hex, x + u, y, foot)
    this.vertex(c, hex, x + u, y + v, top)
    this.vertex(d, hex, x, y + v, top)
    this.indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }

  // ux / uz is the direction of the long (width) edge, in the horizontal plane.
  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    depth: number,
    hex: number,
    ux = 1,
    uz = 0,
    bottom = false,
    backFirst = false,
  ) {
    const dx = ux * w * 0.5,
      dz = uz * w * 0.5,
      nx = -uz * depth * 0.5,
      nz = ux * depth * 0.5
    const low = y - h * 0.5,
      high = y + h * 0.5
    const a: V = [x - dx + nx, low, z - dz + nz],
      b: V = [x + dx + nx, low, z + dz + nz]
    const c: V = [x + dx - nx, low, z + dz - nz],
      d: V = [x - dx - nx, low, z - dz - nz]
    const aa: V = [a[0], high, a[2]],
      bb: V = [b[0], high, b[2]]
    const cc: V = [c[0], high, c[2]],
      dd: V = [d[0], high, d[2]]
    // On long double-sided walls draw the public face first, so depth
    // rejects the hidden inside without flipping UVs on the cap.
    if (backFirst) {
      this.quad(c, d, dd, cc, hex)
      this.quad(d, a, aa, dd, hex)
      this.quad(b, c, cc, bb, hex)
      this.quad(a, b, bb, aa, hex)
    } else {
      this.quad(a, b, bb, aa, hex)
      this.quad(b, c, cc, bb, hex)
      this.quad(c, d, dd, cc, hex)
      this.quad(d, a, aa, dd, hex)
    }
    this.quad(aa, bb, cc, dd, hex)
    if (bottom) this.quad(d, c, b, a, hex)
  }

  cylinder(
    x: number,
    y: number,
    z: number,
    bottom: number,
    top: number,
    h: number,
    sides: number,
    hex: number,
    cap = true,
  ) {
    for (let i = 0; i < sides; i++) {
      const a = (i * Math.PI * 2) / sides,
        b = ((i + 1) * Math.PI * 2) / sides
      const ax = Math.sin(a),
        az = Math.cos(a),
        bx = Math.sin(b),
        bz = Math.cos(b)
      const t0: V = [x + ax * top, y + h, z + az * top],
        t1: V = [x + bx * top, y + h, z + bz * top]
      this.quad(
        [x + ax * bottom, y, z + az * bottom],
        [x + bx * bottom, y, z + bz * bottom],
        t1,
        t0,
        hex,
        1 / sides,
        1,
        i / sides,
      )
      if (cap && top > 0) this.triangle(this.vertex([x, y + h, z], hex), this.vertex(t0, hex), this.vertex(t1, hex))
    }
  }

  // Direct builds stay editable until callers finish adjustments or join runs.
  build() {
    return this.geometry()
  }

  private geometry(material?: THREE.Material) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3))
    g.setIndex(this.indices)
    g.computeVertexNormals()
    if (canPackSurface(material)) {
      packSurface(g, this.c)
    } else {
      if (!material && !unitColors(this.c)) unbounded.add(g)
      g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3))
    }
    if (!material || !canOmitUV(material)) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.t, 2))
    g.computeBoundingSphere()
    this.p = []
    this.c = []
    this.t = []
    this.indices = []
    return g
  }

  addTo(parent: THREE.Object3D, material: THREE.Material, cast = false, receive = true) {
    if (!this.count) return
    const m = new THREE.Mesh(this.geometry(material), material)
    m.castShadow = cast
    m.receiveShadow = receive
    parent.add(m)
    return m
  }
}

export function colorMaterial(map?: THREE.Texture, darken = 0xffffff) {
  return new THREE.MeshLambertMaterial({
    color: darken,
    vertexColors: true,
    map: map ?? null,
    side: THREE.DoubleSide,
  })
}

export function canvasTexture(size: number, height = size) {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 1
  return { ctx, texture }
}
