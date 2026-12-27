import * as THREE from 'three'
import { TAU } from '../math.ts'

// A figure is one indexed surface, including clothing, hair and accessories.
// Bone origins are the pivots themselves. Neighbouring joints blend at cuffs.
export const hip = 0,
  chest = 1,
  head = 2,
  leg = 3,
  arm = 9
export const frame = 13,
  front = 14,
  rear = 15,
  crank = 16
// Walkers can use the bicycle's frame slot without enlarging the pose texture.
export const umbrella = frame
export const skin = 0,
  hair = 1,
  shirt = 2,
  pants = 3,
  trim = 4,
  shoe = 5
export const cream = 6,
  dark = 7,
  metal = 8,
  gold = 9,
  paint = 10
export type V = [number, number, number]
// height, half width, half depth, centre fore/aft, occlusion, weight, centre left/right
type Ring = [number, number, number, number?, number?, number?, number?]

export class Model {
  private xyz: number[] = []
  private rgb: number[] = []
  private data: number[] = []
  private indices: number[] = []
  readonly level: number
  readonly near: boolean
  readonly far: boolean
  constructor(level: number) {
    this.level = level
    this.near = level === 0
    this.far = level === 2
  }

  vertex(p: V, joint: number, tint: number, shade = 1, blend = 0, offset = 0) {
    const id = this.xyz.length / 3
    this.xyz.push(...p)
    this.rgb.push(shade, shade, shade)
    this.data.push(joint, tint, blend, offset)
    return id
  }
  quad(a: number, b: number, c: number, d: number) {
    this.indices.push(a, b, c, a, c, d)
  }

  // Join successive elliptical sections, with a plumb seam down the back.
  form(joint: number, tint: number, rings: Ring[], sides = this.near ? 10 : this.far ? 5 : 7, offset = 0) {
    const first = this.xyz.length / 3
    for (const [y, w, d, z = 0, ao = 1, mix = 0, x = 0] of rings) {
      const start = this.xyz.length / 3
      for (let i = 0; i < sides; i++) {
        const a = (i * TAU) / sides
        this.vertex([x + w * Math.sin(a), y, z + d * Math.cos(a)], joint, tint, ao, mix, offset)
        if (start > first) {
          const n = start + i,
            k = start + ((i + 1) % sides)
          this.quad(n - sides, k - sides, k, n)
        }
      }
    }
    const last = this.xyz.length / 3 - sides
    for (let i = 1; i < sides - 1; i++) {
      if (rings[0][5] !== 0.5) this.indices.push(first, first + i + 1, first + i)
      if (rings[rings.length - 1][5] !== -0.5) this.indices.push(last, last + i, last + i + 1)
    }
  }

  oval(joint: number, tint: number, [x, y, z]: V, w: number, h: number, d: number, sides = 8, shade = 1) {
    this.form(
      joint,
      tint,
      [
        [y - h, 0.36 * w, 0.36 * d, z, shade * 0.82, 0, x],
        [y - h * 0.49, 0.87 * w, 0.87 * d, z, shade * 0.95, 0, x],
        [y + h * 0.23, w, d, z, shade, 0, x],
        [y + h * 0.8, w * 0.64, d * 0.64, z, shade, 0, x],
        [y + h, w * 0.24, d * 0.24, z, shade, 0, x],
      ],
      sides,
    )
  }

  tube(joint: number, tint: number, a: V, b: V, r: number, end = r, sides = 5, shade = 1) {
    const axis = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize()
    const u = new THREE.Vector3(0, 1, 0)
    if (Math.abs(axis.y) > 0.9) u.set(1, 0, 0)
    u.cross(axis).normalize()
    const v = axis.clone().cross(u)
    const start = this.xyz.length / 3
    for (let i = 0; i < sides; i++) {
      const f = (i * TAU) / sides,
        t = u.clone().multiplyScalar(Math.cos(f)).addScaledVector(v, Math.sin(f))
      this.vertex([a[0] + t.x * r, a[1] + t.y * r, a[2] + t.z * r], joint, tint, shade)
      this.vertex([b[0] + t.x * end, b[1] + t.y * end, b[2] + t.z * end], joint, tint, shade)
      const j = start + i * 2,
        k = start + ((i + 1) % sides) * 2
      this.quad(j, k, k + 1, j + 1)
    }
    for (let j = 2; j < 2 * sides - 2; j += 2)
      this.indices.push(start, start + j + 2, start + j, start + 1, start + j + 1, start + j + 3)
  }

  finish() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.xyz, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.rgb, 3))
    g.setAttribute('part', new THREE.Float32BufferAttribute(this.data, 4))
    g.setIndex(this.indices)
    g.computeVertexNormals()
    return g
  }
}

// One small shared texture stores four columns per pose matrix followed by
// the wardrobe palette. A single draw per outfit and LOD, including shadows.
const width = 80,
  capacity = 64
const common = `
  uniform highp sampler2D poses;
  attribute vec4 part;
  attribute float row;
  vec4 fetchPose(int col) { return texelFetch(poses,ivec2(col,int(row)),0); }
  mat4 boneAt(int joint) {
    int i = joint*4;
    return mat4(fetchPose(i),fetchPose(i+1),fetchPose(i+2),fetchPose(i+3));
  }
  mat4 deformation() {
    int joint = int(part.x);
    mat4 m = boneAt(joint);
    if (part.z != 0.) {
      mat4 n = boneAt(joint + int(sign(part.z)));
      n[3] += n[1]*part.w;
      m += (n-m)*abs(part.z);
    }
    return m;
  }
`

export class Cast {
  root = new THREE.Group()
  private values = new Float32Array(width * capacity * 4)
  // Each view shares the same pose array. Pick the smallest fit for a single
  // upload, without resizing an allocated texture or issuing one upload per row.
  private textures = [4, 12, 24, capacity].map(
    (rows) =>
      new THREE.DataTexture(
        this.values.subarray(0, width * rows * 4),
        width,
        rows,
        THREE.RGBAFormat,
        THREE.FloatType,
      ),
  )
  private poses = new THREE.Uniform(this.textures[0])
  private batches: THREE.InstancedMesh[] = []
  private material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })
  private shadow = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide })
  private row = -1
  private bounds = new THREE.Sphere(new THREE.Vector3(), 1.34)
  constructor() {
    for (const m of [this.material, this.shadow]) {
      m.onBeforeCompile = (shader) => {
        shader.uniforms.poses = this.poses
        shader.vertexShader =
          common +
          shader.vertexShader
            .replace('void main() {', 'void main() { mat4 deform = deformation();')
            .replace('#include <begin_vertex>', 'vec3 transformed = (deform*vec4(position,1.)).xyz;')
            .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = mat3(deform)*normal;')
            .replace(
              '#include <color_vertex>',
              '#include <color_vertex>\n vColor.rgb *= fetchPose(68+int(part.y)).rgb;',
            )
      }
      m.customProgramCacheKey = () => 'sanpedro-joints'
    }
  }
  add(geometry: THREE.BufferGeometry, name: string, shadow: boolean) {
    geometry.setAttribute(
      'row',
      new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1).setUsage(THREE.DynamicDrawUsage),
    )
    const mesh = new THREE.InstancedMesh(geometry, this.material, capacity)
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    mesh.customDepthMaterial = this.shadow
    mesh.boundingSphere = new THREE.Sphere()
    mesh.name = name
    mesh.castShadow = shadow
    mesh.receiveShadow = true
    mesh.count = 0
    this.batches.push(mesh)
    this.root.add(mesh)
    return mesh
  }
  begin() {
    this.row = -1
    for (const mesh of this.batches) {
      mesh.count = 0
      mesh.boundingSphere!.makeEmpty()
    }
  }
  start(mesh: THREE.InstancedMesh, matrix: THREE.Matrix4, palette: Float32Array, centerY = 0.69) {
    if (this.row + 1 === capacity) return false
    this.row++
    this.values.set(palette, (this.row * width + 68) * 4)
    // The assignment usually stays stable as the actors move.
    const rows = mesh.geometry.attributes.row
    if (rows.getX(mesh.count) !== this.row) {
      rows.setX(mesh.count, this.row)
      rows.needsUpdate = true
    }
    mesh.setMatrixAt(mesh.count++, matrix)
    this.bounds.center.setFromMatrixPosition(matrix)
    this.bounds.center.y += centerY
    mesh.boundingSphere!.union(this.bounds)
    return true
  }
  joint(id: number, matrix: THREE.Matrix4) {
    matrix.toArray(this.values, (this.row * width + id * 4) * 4)
  }
  end() {
    if (this.row >= 0) {
      for (const texture of this.textures) {
        if (this.row >= texture.image.height) continue
        this.poses.value = texture
        texture.needsUpdate = true
        break
      }
    }
    for (const mesh of this.batches) {
      mesh.visible = mesh.count > 0
      if (mesh.visible) {
        const matrices = mesh.instanceMatrix
        matrices.clearUpdateRanges()
        matrices.addUpdateRange(0, mesh.count * matrices.itemSize)
        matrices.needsUpdate = true
      }
    }
  }
}

export function colours(...hex: number[]) {
  const palette = new Float32Array(4 * hex.length)
  for (let i = 0; i < hex.length; i++) new THREE.Color(hex[i]).toArray(palette, 4 * i)
  return palette
}
