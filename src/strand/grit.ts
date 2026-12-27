import * as THREE from 'three'
import { random, TAU } from '../math.ts'
import type { Assets } from '../world/assets.ts'

// Small chips embedded in sand. Wrap each footprint across the texture seam,
// including its shaded rim. Mips merge subpixel chips into damp mottled sand.
function gravel() {
  const rng = random(618),
    n = 512,
    data = new Uint8Array(n * n * 4)
  for (let i = 0; i < 6200; i++) {
    const x = Math.floor(rng() * n),
      y = Math.floor(rng() * n)
    const r = 1 + 5.1 * rng() ** 3,
      w = r * (0.46 + 0.5 * rng())
    const angle = rng() * TAU,
      c = Math.cos(angle),
      s = Math.sin(angle)
    const base = 82 + 106 * rng(),
      warm = rng() * 0.19
    const extent = Math.ceil(r + 1)
    for (let a = -extent; a <= extent; a++)
      for (let b = -extent; b <= extent; b++) {
        const d = ((a * c + b * s) / r) ** 2 + ((b * c - a * s) / w) ** 2
        if (d >= 1.5) continue
        const k = 4 * (((x + a) & 511) + n * ((y + b) & 511))
        if (d > 1 && data[k + 3]) continue
        const v = d > 1 ? 50 : Math.min(208, base * (1.12 - 0.49 * d) + (29 * (a - b)) / r)
        data[k] = v * (1 + warm)
        data[k + 1] = v
        data[k + 2] = v * (0.97 - warm)
        data[k + 3] = d > 1 ? 160 * (1.5 - d) : 234
      }
  }
  // Keep transparent texels sand-coloured for bilinear filtering.
  for (let i = 0; i < data.length; i += 4)
    if (!data[i + 3]) {
      data[i] = 160
      data[i + 1] = 143
      data[i + 2] = 123
    }
  const t = new THREE.DataTexture(data, n, n)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  t.generateMipmaps = true
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.magFilter = THREE.LinearFilter
  t.anisotropy = 4
  t.needsUpdate = true
  return t
}

// Use the actual sand faces, including the cuts for paved paths. The small
// depth bias preserves the beach profile even at grazing camera angles.
export function createGrit({ ground: p, streets }: Assets) {
  const rows: number[][] = []
  const width = 16,
    west = -2704
  for (let i = 0; i < p.length;) {
    const x = p[i],
      z = p[i + 1],
      start = i + 4,
      faces = start + p[i + 2] * 3
    i = faces + p[i + 3] * 3
    if (x < west - 160 || x > 1280 || Math.abs(streets.shore(x) - z) > 460) continue
    for (let j = faces; j < i; j += 3) {
      const a = start + p[j] * 3
      if (p[a + 2] !== 9) continue
      const east = x + p[a] * 0.05
      const inland = streets.shore(east) - z - p[a + 1] * 0.05
      if (east < west || east > 1280 || inland < -12 || inland > 36) continue
      const cell = Math.floor((east - west) / width)
      const row = (rows[cell] ??= [])
      for (let k = j; k < j + 3; k++) {
        const v = start + p[k] * 3,
          u = x + p[v] * 0.05,
          w = z + p[v + 1] * 0.05
        row.push(u, streets.height(u, w) + 0.135, w)
      }
    }
  }
  const positions: number[] = [],
    offsets: number[] = []
  for (const row of rows) {
    offsets.push(positions.length / 3)
    if (row) positions.push(...row)
  }
  const count = positions.length / 3
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  // A custom UV field in metres, with a second, much slower frequency
  // controlling where the swash has sorted the gravel into little tongues.
  const material = new THREE.MeshLambertMaterial({
    map: gravel(),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    side: THREE.DoubleSide,
  })
  material.forceSinglePass = true
  geometry.computeVertexNormals()
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 beach;\n' +
      shader.vertexShader.replace(
        '#include <uv_vertex>',
        `
      beach = position;
      vMapUv = mat2(.22,.17,-.17,.22) * position.xz;
    `,
      )
    shader.fragmentShader =
      'varying vec3 beach;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      float dist = distance(cameraPosition, beach);
      if (dist > 85. || beach.y > 1.14 || beach.y < 0.) discard;
      float along = dot(beach.xz, vec2(.83,-.56));
      float h = beach.y - .053*sin(along*.46) - .024*sin(along*1.07);
      float pockets = .5+.27*sin(along*.31)+.22*sin(along*.87+beach.y*5.);
      float wet = 1.-smoothstep(.24,.75,beach.y);
      float ridge = 1.-smoothstep(.025,.16,abs(h-.386));
      float trace = 1.-smoothstep(.008,.082,abs(h-.635-.046*sin(along*.21)));
      float patches = .19*wet + (.79*ridge + .54*trace) * smoothstep(.04,.82,pockets);
      vec4 stone = texture2D(map, vMapUv);
      diffuseColor.rgb *= stone.rgb * mix(1.12,.66,wet);
      diffuseColor.a *= stone.a * (.095 + patches) * (1.-smoothstep(.72,1.14,beach.y))
                          * (1.-smoothstep(36.,85.,dist));
    `,
      )
  }
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'Grava de la orilla'
  mesh.receiveShadow = true
  mesh.frustumCulled = false
  mesh.renderOrder = -2
  function update(x: number) {
    const cell = Math.floor((x - west) / width)
    const start = offsets[Math.max(0, cell - 8)] ?? count
    const end = offsets[Math.max(0, cell + 9)] ?? count
    geometry.setDrawRange(start, end - start)
  }
  return { mesh, update }
}
