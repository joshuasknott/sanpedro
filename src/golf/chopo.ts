import type { Textures } from '../world/assets.ts'
import { colorMaterial } from '../world/batch.ts'
import { chopoBridge } from '../game/paths/chopo.ts'
import { ease, mix, random, TAU } from '../math.ts'
import { streams } from '../trees/survey.ts'
import type { Batch, V } from '../world/batch.ts'
import type { Sites } from './course.ts'

// UV.x gives the depth of the winter pools. UV.y is negative on gravel
// bars and positive on grassy banks. Both share the local terrain maps.
export function chopoMaterial(textures: Textures, clock: { value: number }) {
  const material = colorMaterial()
  material.onBeforeCompile = (shader) => {
    shader.uniforms.bedEarth = { value: textures.soil }
    shader.uniforms.bedSand = { value: textures.sand }
    shader.uniforms.bedGrass = { value: textures.lawn }
    shader.uniforms.bedTime = clock
    const pass = 'varying vec4 bed;\n'
    shader.vertexShader =
      pass +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      bed = vec4(position.xz,uv);
    `,
      )
    shader.fragmentShader =
      pass +
      `
      uniform sampler2D bedEarth, bedSand, bedGrass;
      uniform float bedTime;
    ` +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      vec2 p = bed.xy;
      float soil = texture2D(bedEarth,p*.34).r;
      vec3 shingle = texture2D(bedSand,p*.83).rgb;
      float grit = texture2D(bedEarth,p.yx*.93).r;
      vec3 meadow = texture2D(bedGrass,p*.22).rgb;
      float mottle = 2.1*(soil-.156) + .71*(grit-.156);
      float edge = smoothstep(.12,.84,bed.w + mottle + .64*(meadow.r-.32));
      vec3 grains = vec3(1.08,1.14,1.19)*(.12+2.1*grit+1.25*soil)+1.42*shingle;

      // Interstices and highlights in the fine shingle on exposed bars.
      // Fade before the grains become subpixel at low viewing angles.
      vec2 flow = mat2(.94,-.34,.34,.94)*(p-vec2(-288.,1142.));
      vec2 grid = flow*vec2(11.,14.);
      float footprint = length(fwidth(grid));
      float bar = smoothstep(.0,.78,-bed.w+mottle);
      if (footprint < .95 && bar > .0) {
        vec3 h = fract(floor(grid).xyx*vec3(.1031,.1030,.0973));
        h += dot(h,h.yzx+33.33);
        h = fract((h.xxy+h.yxx)*h.zyx);
        float r = .09 + .25*h.z;
        vec2 q = fract(grid)-.5 + (h.xy-.5)*(.82-2.*r);
        float d = length(q)-r;
        float aa = .028+.38*footprint;
        float body = 1.-smoothstep(-aa,aa,d);
        float shade = 1.-smoothstep(-aa,.10+aa,d);
        float relief = (.17+.72*h.x-.95*q.y)*body-.55*shade;
        grains *= 1.+bar*relief*(1.-smoothstep(.18,.95,footprint));
      }
      vec3 bank = mix(grains,meadow*vec3(2.04,2.96,4.1),edge);

      // A wet gravel fringe shows through the shallows. Stretch the ripple
      // across the flow, picking up more skylight at grazing angles.
      float depth = smoothstep(.12,.94,bed.z + clamp(.72*mottle,-.15,.12));
      float ripple = texture2D(bedSand,flow*vec2(.93,.19)-vec2(.10,.017)*bedTime).r;
      vec3 eye = transformDirectionByInverseViewMatrix(vViewPosition,viewMatrix);
      float sky = pow(1.-clamp(eye.y+1.4*(ripple-.23),0.,1.),3.);
      vec3 water = vec3(.43,.61,.65) + vec3(1.08,1.22,1.38)*sky + 1.24*ripple;
      diffuseColor.rgb *= mix(bank,water,depth);
    `,
      )
  }
  return material
}

type Pebble = (b: Batch, x: number, y: number, z: number, radius: number, rng: () => number) => void

type Sample = { point: V; index: number }

// Same diagonal as the two bed triangles below. Roots and stones sit on
// the rolled surface, including where it rises well above the terrain.
function anchor(a: Sample[], b: Sample[], along: number, across: number): V {
  const i = Math.floor(across)
  const t = across - i
  const corner = along > t ? b[i] : a[i + 1]
  const coord = (k: number) =>
    a[i].point[k] * (1 - Math.max(along, t)) +
    corner.point[k] * Math.abs(along - t) +
    b[i + 1].point[k] * Math.min(along, t)
  return [coord(0), coord(1), coord(2)]
}

const cobbles = [0x958470, 0xab9c83, 0x827a69, 0x656159, 0x77614b, 0xb5a88c, 0x938a79]

// Sink the dark rim into the gravel. The smallest stones are shallow
// caps, with a second ring for rounded shoulders on larger cobbles.
function cobble(b: Batch, [x, y, z]: V, r: number, rng: () => number) {
  const color = cobbles[Math.floor(rng() * cobbles.length)]
  const angle = rng() * TAU
  const dx = Math.cos(angle),
    dz = Math.sin(angle)
  const width = 0.51 + 0.41 * rng(),
    h = r * (0.28 + 0.32 * rng())
  const n = r > 0.1 ? 8 : 6
  const small = r < 0.066
  const cap = b.vertex([x + dx * r * 0.18, y + h * (small ? 0.7 : 1), z + dz * r * 0.18], color, 0, 0, 1.08)
  for (let i = 0; i < n; i++) {
    const a = (i * TAU) / n
    const size = r * (0.9 + 0.18 * rng())
    const u = size * Math.cos(a),
      v = width * size * Math.sin(a)
    const px = dx * u - dz * v,
      pz = dz * u + dx * v
    if (small) {
      b.vertex([x + px * 1.3, y - r * 0.22, z + pz * 1.3], color, 0, 0, 0.09 + 0.18 * rng())
      b.triangle(cap, cap + 1 + ((i + 1) % n), cap + 1 + i)
      continue
    }
    b.vertex([x + px * 1.12, y - r * 0.2, z + pz * 1.12], 0x48382b, 0, 0, 0.43)
    b.vertex([x + px * 0.81, y + h * (0.43 + 0.23 * rng()), z + pz * 0.81], color, 0, 0, 0.79)
    const j = cap + 1 + i * 2,
      k = cap + 1 + ((i + 1) % n) * 2
    b.triangle(j, j + 1, k)
    b.triangle(j + 1, k + 1, k)
    b.triangle(j + 1, cap, k + 1)
  }
}

function rushes(b: Batch, [x, y, z]: V, h: number, rng: () => number) {
  const tall = h > 0.48
  const straw = rng() < (tall ? 0.48 : 0.26)
  const blade = straw ? 0x9d844e : tall ? 0x7c883c : 0x6e783d
  const tip = straw ? 0xd0b476 : tall ? 0xb2b461 : 0x96a758
  const count = tall ? 13 : 8
  for (let i = 0; i < count; i++) {
    const angle = ((i + rng()) * TAU) / count
    const dx = Math.cos(angle),
      dz = Math.sin(angle)
    const spread = 0.13 + 0.79 * rng()
    const reach = h * spread * (tall ? 0.54 : 1.16)
    const u = x + dx * reach * 0.09,
      v = z + dz * reach * 0.09
    const height = h * (1.11 - 0.54 * spread) * (0.68 + 0.49 * rng())
    const w = tall ? 0.018 : 0.016 + 0.028 * h
    const base = b.vertex([u - dz * w, y - 0.078, v + dx * w], 0x373519)
    b.vertex([u + dz * w, y - 0.078, v - dx * w], 0x4f4f29)
    const mx = u + dx * reach * 0.35,
      mz = v + dz * reach * 0.35
    b.vertex([mx - dz * w * 0.62, y + height * 0.68, mz + dx * w * 0.62], blade)
    b.vertex([mx + dz * w * 0.62, y + height * 0.68, mz - dx * w * 0.62], blade)
    b.vertex([u + dx * reach + 0.09 * h, y + height * (1.1 - 0.59 * spread), v + dz * reach], tip)
    b.triangle(base, base + 1, base + 2)
    b.triangle(base + 1, base + 3, base + 2)
    b.triangle(base + 2, base + 3, base + 4)
  }
  if (!tall) return
  // Remnant cane stems with dry seed heads above the leaves.
  for (let i = 0; i < 4; i++) {
    const u = x + 0.084 * (rng() - 0.5),
      v = z + 0.084 * (rng() - 0.5)
    const a = u + h * (0.03 + 0.25 * rng()),
      c = v + h * (rng() - 0.5) * 0.39
    const top = y + h * (0.82 + 0.37 * rng())
    const w = 0.009
    b.quad(
      [u - w, y - 0.08, v - w],
      [u + w, y - 0.08, v + w],
      [a + w, top, c + w],
      [a - w, top, c - w],
      0xb69a56,
      1,
      1,
      0,
      0,
      0.26,
      1,
    )
    const k = b.vertex([a, top - 0.02, c], 0x997944)
    b.vertex([a - 0.012, top + 0.065, c + 0.017], 0xc39e61)
    b.vertex([a + 0.054, top + 0.065, c - 0.017], 0xd0b578)
    b.vertex([a + 0.084, top + 0.18, c], 0xe1c998)
    b.triangle(k, k + 1, k + 2)
    b.triangle(k + 1, k + 3, k + 2)
  }
}

// OSM 1383287580, downstream of the culvert and outside the baked golf mesh.
// End in sand at the last bend before path 614282766 crosses at (-256.31, 1156.02).
export function placeChopo(site: Sites, pebble: Pebble, bed: Sites['main']) {
  const line = streams.find((p) => p[0] === -419 && p[1] === 1095)
  if (!line) return
  const [ax, az, bx, bz] = chopoBridge
  const length = Math.hypot(bx - ax, bz - az)
  const points = [{ x: line[0], z: line[1], d: 0 }]
  for (let i = 2; i <= 8; i += 2) {
    const start = points[points.length - 1]
    const dx = line[i] - start.x,
      dz = line[i + 1] - start.z
    const span = Math.hypot(dx, dz)
    const n = Math.ceil(span / (i >= 6 ? 0.72 : 1.1))
    for (let j = 1; j <= n; j++) {
      points.push({ x: start.x + (dx * j) / n, z: start.z + (dz * j) / n, d: start.d + (span * j) / n })
    }
  }

  const rng = random(1383287580)
  const scatter = random(614282759)
  const last = points.length - 1
  bed(ax, az, (b) => {
    const previous = new Map<number, Sample[]>()
    for (const [i, { x, z, d }] of points.entries()) {
      const before = points[Math.max(0, i - 2)],
        after = points[Math.min(last, i + 2)]
      const angle = Math.atan2(after.z - before.z, after.x - before.x)
      const nx = -Math.sin(angle),
        nz = Math.cos(angle)
      const deck = Math.abs((x - ax) * (bz - az) - (z - az) * (bx - ax)) / length
      const open = ease((deck - 2.2) / 1.85)
      const fade = ease(Math.min(d / 4, (points[last].d - d) / 10))
      const scale = 0.12 + 0.88 * fade
      const shade = (0.37 + open * 0.63) * (0.86 + 0.09 * Math.sin(d * 0.57) + 0.12 * rng())
      // The winter run pinches down to damp gravel between pools.
      const pool = ease(
        (0.53 + 0.53 * Math.cos(deck * 0.31) + 0.27 * Math.sin(deck * 0.73) + 0.31 * Math.sin(d * 0.17)) * fade,
      )
      const drift = (0.56 * Math.sin(d * 0.46) + 0.27 * Math.sin(d * 0.19) + 0.13 * Math.sin(d * 1.31)) * scale
      const vertex = (offset: number, lift: number, color: number, water = 0, grass = 0, light = 1): Sample => {
        const u = x + nx * offset,
          v = z + nz * offset
        const y = site.streets.surface(u, v) + mix(-0.02, lift, fade)
        const point: V = [u, y, v]
        const index = b.vertex(point, color, water, grass, light * shade * (0.86 + 0.28 * rng()))
        return { point, index }
      }
      const center = vertex(drift, 0.023, pool > 0.28 ? 0x526e69 : 0x82735e, pool, -0.44 * (1 - pool))
      for (const side of [-1, 1]) {
        // The outside bend cuts into the lip. Leave a low, long gravel
        // bar opposite it, with isolated clumps of rushes on the damp toe.
        const wet = 0.13 + pool * (0.43 + 0.29 * rng() + 0.16 * Math.sin(d * 0.87 + side * 2))
        const damp = wet + 0.12 + 0.21 * rng()
        const toe = Math.max(
          damp + 0.38,
          1.52 +
            0.34 * Math.sin(d * 0.35 + side * 1.42) +
            0.26 * Math.sin(d * 1.14 + side) +
            0.34 * rng() -
            side * drift,
        )
        const bar = ease((toe - damp - 0.31) / 1.23)
        const lip = toe + 0.15 + 0.25 * bar + 0.12 * rng()
        const height = open * (0.09 + 0.15 * (1 - bar) + 0.083 * rng())
        const growth = ease(0.48 + 0.46 * Math.sin(d * 0.61 + side * 1.73) + 0.27 * Math.sin(d * 1.33 + side))
        const at = (off: number) => drift + side * scale * off
        const bank = [
          center,
          vertex(at(wet), 0.023, pool > 0.28 ? 0x5a6554 : 0x85735b, pool * 0.56, -0.56),
          vertex(at(damp), 0.027 + open * 0.009, pool > 0.28 ? 0x6d5b42 : 0x968062, 0, -0.84),
          vertex(
            at(mix(damp, toe, 0.44)),
            0.027 + open * (0.018 + 0.058 * bar),
            0xae9574,
            0,
            -bar,
            0.95 - 0.21 * bar,
          ),
          vertex(at(toe), 0.026 + open * 0.042, 0x887048, 0, 0.18 * growth, 0.74 - 0.31 * growth),
          vertex(at(lip), 0.026 + height, 0x847443, 0, 0.27 + 0.42 * growth, 0.92 - 0.17 * growth),
          vertex(at(lip + 0.33 + 0.38 * rng()), 0.024 + height * 0.61, 0x87824b, 0, 0.84),
          vertex(at(lip + 0.91 + 0.51 * rng()), -0.035, 0x8c894a, 0, 1),
        ]
        const prior = previous.get(side)
        previous.set(side, bank)
        if (!prior) continue
        for (let j = 0; j < bank.length - 1; j++) {
          const a = prior[j].index,
            c = bank[j + 1].index
          const left = prior[j + 1].index,
            right = bank[j].index
          b.triangle(a, side > 0 ? left : right, c)
          b.triangle(a, c, side > 0 ? right : left)
        }
        if (deck < 2.9 || fade < 0.84) continue
        const near = deck < 28
        const stones = scatter() < (0.19 + 0.62 * bar) * (near ? 1 : 0.52)
        const reeds = scatter() < (0.08 + 0.72 * growth) * (near ? 1 : 0.52)
        if (!stones && !reeds) continue
        site.close(x, z, (detail) => {
          if (stones) {
            // Stones sort by size, with a tail of smaller ones towards
            // the water. Keep room for exposed sediment between clusters.
            const mid = 2.05 + 1.28 * scatter()
            const count = near ? 6 + Math.floor(6 * scatter()) : 3
            for (let j = 0; j < count; j++) {
              const t = j / count
              const off = mid - t * 0.53 + (scatter() - 0.5) * (0.45 + 1.13 * t)
              const p = anchor(prior, bank, scatter(), off)
              const r = (0.042 + 0.15 * (1 - t) ** 3) * (0.59 + 0.73 * scatter())
              if (r > 0.2) pebble(detail, p[0], p[1] - r * 0.11, p[2], r, scatter)
              else cobble(detail, p, r, scatter)
            }
          }
          if (reeds) {
            const clump = 4.1 + 1.47 * scatter()
            const tall = growth > 0.65 && scatter() < 0.64
            const count = near ? 2 + Math.floor(4 * scatter()) : 2
            for (let j = 0; j < count; j++) {
              const p = anchor(prior, bank, scatter(), clump + 0.96 * (scatter() - 0.5))
              const h = tall && j < 2 ? 0.56 + 0.47 * scatter() : 0.13 + 0.3 * scatter()
              rushes(detail, p, h, scatter)
            }
          }
        })
      }
    }
  })
}
