import * as THREE from 'three'
import { clamp, random, TAU } from '../math.ts'
import type { Assets } from '../world/assets.ts'
import { atlas } from './atlas.ts'
import { nursery, STEP, STRIDE, TRIALS } from './sites.ts'

// A triangular arrangement of separated, outward-leaning fans leaves real
// depth between stalks. The three foreground blades are independent geometry.
function shape(floor: boolean, instances: THREE.InstancedInterleavedBuffer) {
  const geometry = new THREE.InstancedBufferGeometry()
  const position: number[] = [],
    normal: number[] = [],
    colors: number[] = [],
    uv: number[] = [],
    faces: number[] = []
  const roll = random(1192)
  function vertex(x: number, y: number, z: number, u: number, v: number, color: number, light: number) {
    position.push(x, y, z)
    normal.push(x * 0.8, 1, z * 0.8)
    colors.push(...new THREE.Color(color).multiplyScalar(light).toArray())
    uv.push(u, v)
  }
  if (floor) {
    vertex(-0.5, 0, -0.5, 3, 0, 0xffffff, 1)
    vertex(0.5, 0, -0.5, 4, 0, 0xffffff, 1)
    vertex(0.5, 0, 0.5, 4, 1, 0xffffff, 1)
    vertex(-0.5, 0, 0.5, 3, 1, 0xffffff, 1)
    faces.push(0, 2, 1, 0, 3, 2)
  } else {
    for (let k = 0; k < 3; k++) {
      const angle = (TAU * k) / 3,
        c = Math.cos(angle),
        s = Math.sin(angle)
      const h = [1, 0.73, 0.91][k]
      for (let t = 0; t < 4; t++) {
        const side = t === 1 || t === 2 ? 1 : 0,
          top = t >= 2
        const x = (side - 0.5) * (top ? 0.96 : 0.78)
        const z = top ? 0.24 : 0.066
        vertex(x * c - z * s, top ? h : -0.09, x * s + z * c, k + side, top ? 0 : 1, 0xffffff, top ? 1.24 : 0.35)
      }
      const b = 4 * k
      faces.push(b, b + 1, b + 2, b, b + 2, b + 3)
    }
    for (let k = 0; k < 3; k++) {
      const a = (k * TAU) / 3 + 0.4,
        c = Math.cos(a),
        s = Math.sin(a)
      const color = [0x80833e, 0xa39d54, 0x6c7434][k]
      for (const w of [-0.015, 0.015]) vertex(c * 0.12 - s * w, -0.04, s * 0.12 + c * w, 0.5, 6.5, color, 0.34)
      vertex(c * 0.41, 0.37 + roll() * 0.36, s * 0.41, 0.5, 6.5, color, 1)
      faces.push(12 + 3 * k, 13 + 3 * k, 14 + 3 * k)
    }
  }
  geometry.setIndex(faces)
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setAttribute('origin', new THREE.InterleavedBufferAttribute(instances, 3, 0))
  geometry.setAttribute('axisSlope', new THREE.InterleavedBufferAttribute(instances, 4, 3))
  geometry.setAttribute('plant', new THREE.InterleavedBufferAttribute(instances, 4, 7))
  geometry.instanceCount = 0
  return geometry
}

function layer(
  floor: boolean,
  instances: THREE.InstancedInterleavedBuffer,
  map: THREE.Texture,
  focus: THREE.Vector4,
) {
  const mat = new THREE.MeshLambertMaterial({
    map,
    vertexColors: true,
    side: floor ? THREE.FrontSide : THREE.DoubleSide,
    transparent: floor,
    depthWrite: !floor,
    alphaTest: floor ? 0 : 0.16,
    alphaToCoverage: !floor,
    polygonOffset: floor,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  })
  mat.defines = floor ? { LITTER: 1 } : {}
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.meadow = { value: focus }
    shader.vertexShader =
      `
      uniform vec4 meadow;
      attribute vec3 origin;
      attribute vec4 axisSlope, plant;
    ` +
      shader.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          `
      mat2 turn = mat2(axisSlope.xy, -axisSlope.y, axisSlope.x);
      vec3 objectNormal = vec3(normal);
      objectNormal.xz = turn * normal.xz - axisSlope.zw;
    `,
        )
        .replace(
          '#include <begin_vertex>',
          `
      float d = distance(origin.xz, meadow.xy);
      float fade = 1.0 - smoothstep(meadow.z * .59, meadow.z * (.85 + .12 * plant.w), d);
      float row = mod(plant.z, 8.);
      vec2 st = uv;
      vec2 offset = turn * position.xz * plant.x * fade;
      #ifdef LITTER
        st.y += plant.z < 8.0 ? 0.0 : 1.0 + mod(row, 5.0);
        float rise = .003;
      #else
        if (st.y < 2.0) st.y += row;
        float breeze = sin(meadow.w * 1.7 + origin.x * .92 + origin.z * .71);
        offset.x += breeze * .052 * plant.y * max(position.y, 0.) * fade;
        float rise = position.y * plant.y * fade;
      #endif
      vMapUv = vec2(st.x * .25, 1.0 - st.y * .125);
      vColor.rgb *= plant.w;
      vec3 transformed = origin + vec3(offset.x, dot(offset, axisSlope.zw) + rise, offset.y);
    `,
        )
    // Treat both sides as the same upward-lit volume.
    if (!floor)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\nnormal *= faceDirection;',
      )
  }
  const mesh = new THREE.Mesh(shape(floor, instances), mat)
  mesh.name = floor ? 'Hojarasca y sombra' : 'Hierbas de la costa'
  mesh.frustumCulled = false
  mesh.receiveShadow = true
  return mesh
}

const key = (i: number, j: number) => i * 65536 + j

export function createGroundcover(assets: Assets) {
  const root = new THREE.Group()
  root.name = 'Guadalmina · hierbas y sotobosque'
  const grow = nursery(assets)
  const focus = new THREE.Vector4()
  const map = atlas()
  // Both passes share a single compact stream. Keep the nearest cells ready
  // even on a relocation and amortise the rest over successive updates.
  const cells = new Map<number, Float32Array>()
  const instances = new THREE.InstancedInterleavedBuffer(new Float32Array(15 * 15 * TRIALS * STRIDE), STRIDE)
  instances.setUsage(THREE.DynamicDrawUsage)
  const tufts = layer(false, instances, map, focus),
    litter = layer(true, instances, map, focus)
  root.add(tufts, litter)
  let lastX = Infinity,
    lastZ = Infinity,
    lastRadius = 0
  const queue: { i: number; j: number; d: number }[] = []

  function update(x: number, z: number, time: number, _range: number, _evening = false, detail = 103) {
    const radius = clamp(12 + 0.075 * detail, 16, 20.5)
    focus.set(x, z, radius, time)
    const moved = (x - lastX) ** 2 + (z - lastZ) ** 2 > 1.5 ** 2 || radius !== lastRadius
    if (moved) {
      lastX = x
      lastZ = z
      lastRadius = radius
      queue.length = 0
      for (const id of cells.keys()) {
        const i = Math.round(id / 65536),
          j = id - i * 65536
        if (((i + 0.5) * STEP - x) ** 2 + ((j + 0.5) * STEP - z) ** 2 > (radius + 8) ** 2) cells.delete(id)
      }
      const u = Math.floor(x / STEP),
        v = Math.floor(z / STEP)
      for (let i = u - 7; i <= u + 7; i++) {
        for (let j = v - 7; j <= v + 7; j++) {
          const d = ((i + 0.5) * STEP - x) ** 2 + ((j + 0.5) * STEP - z) ** 2
          if (d < (radius + 5) ** 2 && !cells.has(key(i, j))) queue.push({ i, j, d })
        }
      }
      queue.sort((a, b) => b.d - a.d)
    }
    if (!moved && !queue.length) return
    for (let n = 0; n < 4 && queue.length; n++) {
      const { i, j } = queue.pop()!
      cells.set(key(i, j), grow(i, j))
    }
    let end = 0
    for (const rows of cells.values()) {
      for (let i = 0; i < rows.length; i += STRIDE) {
        if ((rows[i] - lastX) ** 2 + (rows[i + 2] - lastZ) ** 2 > (radius + 1.5) ** 2) continue
        for (let k = 0; k < STRIDE; k++) instances.array[end++] = rows[i + k]
      }
    }
    tufts.geometry.instanceCount = litter.geometry.instanceCount = end / STRIDE
    root.visible = end > 0
    instances.clearUpdateRanges()
    instances.addUpdateRange(0, end)
    instances.needsUpdate = true
  }
  return { root, update, solids: [] }
}
