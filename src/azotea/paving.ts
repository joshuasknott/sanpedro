import { Group } from 'three'
import { mix } from '../math.ts'
import { bounds, nearPolygon } from '../trees/siting.ts'
import type { District } from '../view/scene.ts'
import type { Assets } from '../world/assets.ts'
import { Batch, colorMaterial, type V } from '../world/batch.ts'
import { clip } from '../world/clip.ts'
import { trimLocalBatch } from '../world/localBatch.ts'
import { CELLS, FaceIndex, kerb, TILE } from '../world/surface.ts'
import { enclosureAccess } from './enclosures.ts'

// DGC lot 471, from the chapel around to Calle 7C. Obra derivada de
// PNOA MA, July 2025, CC BY 4.0 scne.es. The two pairs across each
// forecourt trace its outer and inner shoulders. The final four numbers
// give the door tangent's z component, length of the approach under
// roof shadow, and distances to the back of the rendered pavement.
// Individual stone courses and finishes are inferred.
// prettier-ignore
const courts = [
  [-1395.1, 889.9, -1392.9, 882.1,  -1392.5, 892.1, -1386.2, 888.6,  0.512, 2,  1.9, 3],
  [-1391.4, 877.3, -1387.1, 873.9,  -1385.2, 886.8, -1380.8, 884.2,  0.496, 2.5,  1.32, 1.5],
  [-1385.1, 871.1, -1380.9, 867.8,  -1380.1, 878.1, -1374.5, 875.4,  0.493, 2.6,  1.64, 1.76],
  [-1378.1, 864.3, -1373.4, 860.8,  -1373.5, 872.0, -1368.1, 869.0,  0.489, 2.9,  1.89, 2],
  [-1373, 859.2, -1369.3, 856.1,  -1367.6, 865.8, -1362.5, 862.0,  0.491, 3.35,  2.05, 2.16],
  [-1367.4, 852.8, -1363.7, 847.1,  -1360.8, 858.4, -1356.0, 855.7,  0.479, 2.5,  2.15, 2.66],
  [-1361.6, 841.1, -1358.7, 835.4,  -1355.2, 848.9, -1351.1, 846.6,  0.508, 2.5,  2.7, 2.73],
  [-1357.8, 831.6, -1355.3, 825.1,  -1350.5, 840.6, -1345.5, 837.6,  0.504, 2.7,  2.33, 1.79],
  [-1355.2, 821.8, -1353.3, 814.5,  -1346.3, 833.4, -1341.0, 830.5,  0.48, 3.5,  1.07, 1.03],
  [-1335, 812.0, -1328, 815.7,  -1338.6, 827.6, -1332.0, 824.8,  0.505, 4.6,  1.35, 1.29],
  [-1324.7, 817.7, -1317.6, 821.1,  -1327, 827.9, -1321.2, 831.6,  0.496, 3.3,  1.25, 1.21],
  [-1311.7, 824.6, -1303.6, 828.5,  -1314.4, 834.8, -1308, 837.2,  0.492, 3.2,  1.11, 1.06],
  [-1298.3, 831.4, -1291.3, 835.1,  -1301.9, 838.5, -1295.4, 841.5,  0.49, 3,  0.96, 0.93],
]

type Section = [number, number, number, number]
function along([x, z, a, b]: Section, t: number) {
  return [mix(x, a, t), mix(z, b, t)] as const
}

const trim = 0xb29a84,
  limestone = 0xffebcd
const drives = enclosureAccess.map(({ x, z, ux, uz, width, door }, i) => {
  const [a, b, c, d, e, f, g, h, s, run, left, right] = courts[i]
  const co = Math.sqrt(1 - s * s)
  const w = width / 2
  const gate: Section = [x - ux * w, z - uz * w, x + ux * w, z + uz * w]
  // Run slightly into the walk for a clean cut on the original facets.
  const span = w + 0.48
  const lip: Section = [
    x - ux * span + uz * (left + 0.05),
    z - uz * span - ux * (left + 0.05),
    x + ux * span + uz * (right + 0.05),
    z + uz * span - ux * (right + 0.05),
  ]
  const outer: Section = [a, b, c, d],
    inner: Section = [e, f, g, h]
  function landing(t: number): Section {
    const ax = door.x - s * t,
      az = door.z - co * t
    // Flare into the parking pad so a 1.4 m strip can turn the
    // corner before straightening up for the final square landing.
    const r = 0.84 + 0.24 * Math.max(0, (t - 1.25) / (run - 1.25))
    return [ax - co * r, az + s * r, ax + co * r, az - s * r]
  }
  const start = landing(run),
    sill = landing(0.015)
  const neck: Section = [gate[0] + uz * 0.17, gate[1] - ux * 0.17, gate[2] + uz * 0.17, gate[3] - ux * 0.17]
  const stations = [lip, neck, gate, outer, inner, start, landing(1.25), sill]
  const ring = [...stations.flatMap(([x, z]) => [x, z]), ...stations.reverse().flatMap(([, , x, z]) => [x, z])]
  const panels: { ring: number[]; tint: number; dx: number; dz: number }[] = []
  function lay(from: Section, to: Section, tint: number, pitch: number) {
    const k = pitch * Math.hypot(from[2] - from[0], from[3] - from[1])
    panels.push({
      ring: [...from, to[2], to[3], to[0], to[1]],
      tint,
      dx: (from[2] - from[0]) / k,
      dz: (from[3] - from[1]) / k,
    })
  }
  // Taper both dark fan borders to the corners of the threshold.
  // The centre and the threshold then share one unbroken edge.
  const fan: Section = [...along(lip, 0.06), ...along(lip, 0.94)]
  lay([lip[0], lip[1], fan[0], fan[1]], [neck[0], neck[1], neck[0], neck[1]], trim, 1.2)
  lay(fan, neck, i === 0 || i >= 11 ? 0xf5d3b6 : 0xeae4da, 1.62)
  lay([fan[2], fan[3], lip[2], lip[3]], [neck[2], neck[3], neck[2], neck[3]], trim, 1.2)
  lay(neck, gate, trim, 1.2)
  const tint = i === 0 || i === 12 ? 0xf0ccb2 : i === 11 ? 0xf4ddbd : i === 8 ? 0xcac1b2 : 0xd1d5d7
  lay(gate, outer, tint, 2.46)
  lay(outer, inner, tint, 2.46)
  lay(inner, start, tint, 2.46)
  // Broad flat stepping stones flush with the drive. Narrow inset joints
  // leave a continuous route clear of ground cover up to the recessed sill.
  const n = Math.round((run - 1.25) / 0.57)
  let prev = start
  for (let j = 1; j <= n; j++) {
    const depth = mix(run, 1.25, j / n)
    const edge = landing(depth + 0.034),
      next = landing(depth)
    lay(prev, edge, j % 2 ? 0xeadfc9 : limestone, 3.36)
    lay(edge, next, trim, 3.36)
    prev = next
  }
  lay(prev, sill, limestone, 2.52)
  // The downhill ends of the two sills at the bend sit 83 mm above
  // the field. Bed the last slab on a 6 mm wedge to keep both below 80.
  function lift(px: number, pz: number) {
    if (i !== 8 && i !== 9) return 0
    const depth = (door.x - px) * s + (door.z - pz) * co
    return 0.006 * Math.max(0, 1 - depth / 1.25)
  }
  return { x, z, ring, panels, lift, ...bounds(ring) }
})

export function inAzoteaPaving(x: number, z: number, margin = 0) {
  if (x < -1401 - margin || x > -1290 + margin || z < 808 - margin || z > 896 + margin) return false
  return drives.some(
    (p) =>
      x >= p.west - margin &&
      x <= p.east + margin &&
      z >= p.north - margin &&
      z <= p.south + margin &&
      nearPolygon(x, z, p.ring, margin),
  )
}

export function createAzoteaPaving({ ground, streets, textures }: Assets): District {
  const root = new Group()
  root.name = 'Guadalmina · patios de acceso'
  root.visible = false
  const faces = new FaceIndex(ground),
    batch = new Batch()
  for (const drive of drives) {
    for (let j = Math.floor(drive.north / 10); j <= Math.floor(drive.south / 10); j++)
      for (let i = Math.floor(drive.west / 10); i <= Math.floor(drive.east / 10); i++) {
        const tx = Math.floor(i / CELLS),
          tz = Math.floor(j / CELLS)
        const ids = faces.at(tx, tz)
        if (!ids) continue
        const cell = (j - tz * CELLS) * CELLS + i - tx * CELLS
        function vertex(k: number): V {
          const x = tx * TILE + ground[k] / 20,
            z = tz * TILE + ground[k + 1] / 20
          return [x, streets.height(x, z) + kerb(0) + 0.006, z]
        }
        for (let f = ids[cell]; f < ids[cell + 1]; f += 3) {
          if (ground[ids[f] + 2] !== 0) continue
          const face = [vertex(ids[f]), vertex(ids[f + 1]), vertex(ids[f + 2])]
          for (const { ring, dx, dz, tint } of drive.panels) {
            const poly = clip(face, ring)
            if (poly.length < 3) continue
            // Round before the area test so a sub-millimetre cut cannot
            // collapse to a line later when Batch packs the geometry.
            for (let k = 0; k < poly.length; k++) {
              const [x, y, z] = poly[k]
              poly[k] = [Math.fround(x), y + drive.lift(x, z), Math.fround(z)]
            }
            function add(v: V) {
              const x = v[0] - drive.x,
                z = v[2] - drive.z
              return batch.vertex(v, tint, x * dx + z * dz, z * dx - x * dz)
            }
            let first: number | undefined, prev: number | undefined
            const a = poly[0]
            for (let k = 2; k < poly.length; k++) {
              const b = poly[k - 1],
                c = poly[k]
              if ((b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) < 0.00001) {
                prev = undefined
                continue
              }
              first ??= add(a)
              const side = prev ?? add(b)
              prev = add(c)
              batch.triangle(first, side, prev)
            }
          }
        }
      }
  }
  const mat = colorMaterial(textures.stone)
  mat.color.setRGB(2.2, 2.94, 3.76)
  mat.polygonOffset = true
  mat.polygonOffsetFactor = -1
  mat.polygonOffsetUnits = -1
  const mesh = batch.addTo(root, mat)
  if (mesh) trimLocalBatch(mesh)
  function update(x: number, z: number, _time: number, range: number) {
    root.visible = (x + 1345) ** 2 + (z - 852) ** 2 < (range + 73) ** 2
  }
  return { root, solids: [], update }
}
