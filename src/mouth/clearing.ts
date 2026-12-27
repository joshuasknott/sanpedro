import * as THREE from 'three'
import { ease, mix } from '../math.ts'
import type { District } from '../view/scene.ts'
import type { Assets } from '../world/assets.ts'
import { CELLS, FaceIndex, kerb, spurEnd, spurRise, spurStart, TILE } from '../world/surface.ts'

// South, river edge, golf edge. Interpreted from the east bank in IGN
// PNOA MA, tile -1660_1890_500_2500. The fan gives way to open beach.
// Obra derivada de PNOA Máxima Actualidad, CC BY 4.0 scne.es.
// https://pnoa.ign.es/pnoa-imagen/ortofotos-pnoa-maxima-actualidad
const sections = [
  [2044, -1525.7, -1523.5],
  // Keep the whole ramp under the opaque centre of the gravel.
  [2048, -1529.9, -1521.65],
  [2051, -1530.75, -1521.4],
  [2055, -1533.6, -1521.5],
  [2060, -1533, -1519.6],
  [2071, -1528, -1515],
  [2082.7, -1523.1, -1507.6],
  [2084.9, -1522, -1494.3],
  [2091.6, -1516.8, -1464.2],
  [2095.8, -1512.7, -1463.7],
  [2100, -1508.1, -1467.4],
  [2105, -1501.4, -1475],
  [2109, -1495.9, -1483],
  [2112, -1490, -1490],
]
const west = -1536,
  north = 2042,
  scale = 6
const width = 80 * scale,
  height = 72 * scale

// One local two-channel map. Red gives the spread of loose gravel, green
// the two wheel tracks. A soft brush breaks at different scales in the
// fragment shader, without a second layer of coplanar tyre decals.
function wearMap() {
  const data = new Uint8Array(width * height * 2)
  for (let i = 1; i < sections.length; i++) {
    const [z0, a, b] = sections[i - 1],
      [z1, c, d] = sections[i]
    for (let j = Math.round((z0 - north) * scale); j < Math.round((z1 - north) * scale); j++) {
      const t = (north + (j + 0.5) / scale - z0) / (z1 - z0)
      const start = Math.round((mix(a, c, t) - west) * scale)
      const end = Math.round((mix(b, d, t) - west) * scale)
      for (let x = start; x < end; x++) data[2 * (j * width + x)] = 255
    }
  }
  // Feather across both axes, including the nearly horizontal fence line.
  const scratch = new Uint8Array(width * height)
  const r = Math.round(1.3 * scale),
    span = 2 * r + 1
  for (let j = 0; j < height; j++) {
    let sum = 0
    for (let x = -r; x < width; x++) {
      const i = j * width + x
      if (x + r < width) sum += data[2 * (i + r)]
      if (x > r) sum -= data[2 * (i - r - 1)]
      if (x >= 0) scratch[i] = sum / span
    }
  }
  for (let x = 0; x < width; x++) {
    let sum = 0
    for (let j = -r; j < height; j++) {
      const i = j * width + x
      if (j + r < height) sum += scratch[i + r * width]
      if (j > r) sum -= scratch[i - (r + 1) * width]
      if (j >= 0) data[2 * i] = sum / span
    }
  }

  function tracks(strength: number, points: number[][]) {
    const curve = new THREE.SplineCurve(points.map(([x, z]) => new THREE.Vector2(x - west, z - north)))
    const count = Math.ceil(curve.getLength() * scale)
    const run = curve.getSpacedPoints(count),
      tangent = new THREE.Vector2()
    const radius = 0.375 * scale
    for (let i = 0; i <= count; i++) {
      const t = i / count
      const p = run[i]
      tangent.subVectors(run[Math.min(i + 1, count)], run[Math.max(0, i - 1)]).normalize()
      const weight = 255 * strength * ease(6 * Math.min(t, 1 - t))
      for (const side of [-0.77, 0.77]) {
        const cx = (p.x + side * tangent.y) * scale - 0.5,
          cy = (p.y - side * tangent.x) * scale - 0.5
        for (let j = Math.ceil(cy - radius); j <= cy + radius; j++)
          for (let x = Math.ceil(cx - radius); x <= cx + radius; x++) {
            const k = 2 * (j * width + x) + 1
            const d2 = (x - cx) ** 2 + (j - cy) ** 2
            data[k] = Math.max(data[k], weight * ease(1 - d2 / (radius * radius)))
          }
      }
    }
  }
  // Compacted runs follow the actual bends of the spur and veer off
  // towards the parked cars. Leave the final walk to the ropes untouched.
  tracks(1, [
    [-1524.5, 2045],
    [-1527.2, 2052.7],
    [-1527, 2060],
    [-1522.1, 2072.6],
    [-1516, 2083],
    [-1507.2, 2091.2],
    [-1496, 2095.6],
    [-1481.4, 2099.6],
    [-1471.5, 2098],
  ])
  tracks(0.59, [
    [-1528, 2053],
    [-1528.7, 2060],
    [-1523.8, 2072.5],
    [-1516.8, 2085],
    [-1504, 2097.5],
    [-1492.3, 2103.6],
  ])
  tracks(0.65, [
    [-1507, 2092],
    [-1499.6, 2095.9],
    [-1493, 2095.7],
    [-1490.4, 2089.6],
  ])
  tracks(0.47, [
    [-1498.8, 2096.4],
    [-1485.3, 2100.7],
    [-1481.1, 2099.4],
    [-1478.6, 2092.4],
  ])
  const map = new THREE.DataTexture(data, width, height, THREE.RGFormat)
  map.name = 'Guadalmina · huellas en la grava'
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

// Use the original packed ground faces so the overlay follows the walking
// surface across the tile seam, even on the sloping river side.
function clearingGeometry({ ground, streets }: Assets) {
  const faces = new FaceIndex(ground)
  const positions: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  const vertices = new Map<number, number>()
  // Split the asphalt at the foot and crest of the ramp. Interpolate
  // the original facet rather than sampling the coarser terrain again.
  const cap: number[] = [],
    asphalt: number[] = []
  function split(face: number[], seam: number) {
    const near: number[] = [],
      far: number[] = []
    let a = face[face.length - 1]
    for (const b of face) {
      const za = positions[3 * a + 2],
        zb = positions[3 * b + 2]
      if ((za - seam) * (zb - seam) < 0) {
        const t = (seam - za) / (zb - za)
        const x = mix(positions[3 * a], positions[3 * b], t)
        const y = mix(positions[3 * a + 1], positions[3 * b + 1], t)
        const id = positions.length / 3
        positions.push(x, y, seam)
        uv.push(x - west, seam - north)
        asphalt.push(id)
        near.push(id)
        far.push(id)
      }
      if (zb <= seam) near.push(b)
      if (zb >= seam) far.push(b)
      a = b
    }
    return [near, far].filter((part) => part.length >= 3)
  }
  for (const tz of [12, 13]) {
    const ids = faces.at(-10, tz)!
    const x0 = -10 * TILE,
      z0 = tz * TILE
    for (let cell = 0; cell < CELLS * CELLS; cell++) {
      const left = x0 + (cell % CELLS) * 10,
        top = z0 + Math.floor(cell / CELLS) * 10
      // Only emit cells along the fan. A two metre margin includes
      // the filter kernel and the scattered fringe on both shoulders.
      if (
        !sections.some(([z, a, b], i) => {
          if (!i) return false
          const [start, c, d] = sections[i - 1]
          return top < z + 2 && top + 10 > start - 2 && left < Math.max(b, d) + 2 && left + 10 > Math.min(a, c) - 2
        })
      )
        continue
      for (let i = ids[cell]; i < ids[cell + 1]; i++) {
        const v = ids[i]
        let id = vertices.get(v)
        if (id === undefined) {
          const x = x0 + ground[v] * 0.05,
            z = z0 + ground[v + 1] * 0.05,
            kind = ground[v + 2]
          id = positions.length / 3
          if (kind === 1) asphalt.push(id)
          positions.push(x, streets.height(x, z) + kerb(kind) + 0.004, z)
          uv.push(x - west, z - north)
          vertices.set(v, id)
        }
        if (ground[v + 2] === 1) cap.push(id)
        else indices.push(id)
      }
    }
  }
  for (let i = 0; i < cap.length; i += 3) {
    const triangle = cap.slice(i, i + 3)
    for (const face of split(triangle, spurStart).flatMap((part) => split(part, spurEnd))) {
      for (let j = 2; j < face.length; j++) indices.push(face[0], face[j - 1], face[j])
    }
  }
  for (const i of asphalt) positions[3 * i + 1] += spurRise(positions[3 * i], positions[3 * i + 2])
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  return geometry
}

export function createClearing(assets: Assets): District {
  const root = new THREE.Group()
  root.name = 'Guadalmina · Acceso de grava'
  const { sand, soil, worn } = assets.textures
  const material = new THREE.MeshLambertMaterial({
    map: sand,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  })
  const wear = wearMap()
  material.onBeforeCompile = (shader) => {
    shader.uniforms.trackMap = { value: wear }
    shader.uniforms.shingleMap = { value: worn }
    shader.uniforms.dustMap = { value: soil }
    shader.fragmentShader =
      'uniform sampler2D trackMap, shingleMap, dustMap;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `{
    vec2 p=vMapUv;
    float dust=texture2D(dustMap,p*.13).r;
    vec3 sand=texture2D(map,mat2(.81,-.59,.59,.81)*p*.32).rgb;
    vec2 drift=clamp(vec2(dust-.16,sand.r-.23)*vec2(5.,2.),-.26,.26);
    vec2 mask=texture2D(trackMap,(p+drift*.28)/vec2(80.,72.)).rg;
    float edge=mask.r+mask.r*(1.-mask.r)*(2.72*drift.x+1.72*drift.y);
    float cover=smoothstep(.08,.84,edge)*smoothstep(2.,7.,p.y+2.*drift.x);
    cover*=1.-smoothstep(57.,70.,p.y+5.*drift.y);
    if(cover<.005)discard;
    // Retain the bright aggregate without the dark asphalt joints.
    float chips=clamp(texture2D(shingleMap,p*.47).r,.094,.43);
    float grit=texture2D(map,p.yx*1.32).r;
    float tread=mask.g*clamp(.88+drift.x+1.9*(grit-.23),.25,1.);
    vec3 base=mix(sand*vec3(1.22,1.42,1.95),vec3(.255,.22,.176),.35);
    base*=.62+1.75*chips+.72*grit;
    diffuseColor.rgb*=base*(.75+1.58*dust)*mix(vec3(1.),vec3(.63,.61,.56),tread);
    diffuseColor.a*=cover;
  }`,
      )
  }
  material.addEventListener('dispose', () => wear.dispose())
  const mesh = new THREE.Mesh(clearingGeometry(assets), material)
  mesh.receiveShadow = true
  mesh.renderOrder = -2
  root.add(mesh)
  const { center, radius } = mesh.geometry.boundingSphere!
  function update(
    x: number,
    z: number,
    _time: number,
    range: number,
    _evening: boolean,
    _detail: number,
    wet?: boolean,
  ) {
    const distance = Math.hypot(x - center.x, z - center.z) - radius
    material.opacity = ease((Math.min(range, 240) - distance) / 40)
    root.visible = material.opacity > 0
    material.color.setScalar(wet ? 0.8 : 1)
  }
  return { root, update, solids: [] }
}
