// Run after Vite so the bake stays out of public/ and development uses live data.
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gunzipSync, gzipSync } from 'node:zlib'
import { replacesBuilding } from '../../src/heritage/index.ts'
import { centroid } from '../../src/math.ts'
import { paths } from '../../src/people/routes.ts'
import { layout } from '../../src/roads/layout.ts'
import { Projection } from '../../src/roads/paint.ts'
import type { Frame } from '../../src/roads/path.ts'
import { species } from '../../src/trees/crowns.ts'
import { plantings } from '../../src/trees/planting.ts'
import { kinds, urbanLayout } from '../../src/urban/layout.ts'
import type { Assets } from '../../src/world/assets.ts'
import { extras, magic, placementBytes, scale, type Placements } from '../../src/world/placements.ts'
import { loadRawRelief, reliefFile } from '../../src/world/relief.ts'
import { surfaceFile } from '../../src/world/surface-codec.ts'
import { Streets, type Town } from '../../src/world/town.ts'
import { encodeSurface } from './surface-codec.ts'

const read = (name: string) => readFileSync(new URL('../../public/data/' + name, import.meta.url))

export async function encodeRelief() {
  const { altitude, region, sierra } = await loadRawRelief((name) => Uint8Array.from(read(name)).buffer)
  const words = new Uint16Array(altitude.length + region.length + sierra.length)
  words.set(altitude)
  words.set(region, altitude.length)
  words.set(sierra, altitude.length + region.length)
  // Second differences compress well on smooth slopes. Work backwards to keep the previous sample intact.
  for (let pass = 0; pass < 2; pass++) {
    for (let i = words.length - 1; i > 0; i--) words[i] -= words[i - 1]
  }
  return gzipSync(words, { level: 9 })
}

export function loadMap() {
  const shorts = (b: Buffer) => new Int16Array(b.buffer, b.byteOffset, b.byteLength / 2)
  const data = JSON.parse(read('town.json').toString('utf8')) as Town
  // Mirror loadAssets before Streets builds its lot index.
  data.buildings = data.buildings.filter((b) => {
    const center = centroid(b.slice(2))
    return !replacesBuilding(center.x, center.z)
  })
  const ground = shorts(gunzipSync(read('surface.bin')))
  const streets = new Streets(data, shorts(read('altitude.bin')), ground)
  return { streets, ground, projection: new Projection({ streets, ground } as Assets) }
}

export function generate({ streets, projection }: ReturnType<typeof loadMap>): Placements {
  return {
    trees: plantings(streets),
    roads: layout(streets, projection.pavedLane),
    urban: urbanLayout(streets),
    paths: paths(streets),
  }
}

export function encodePlacements({ trees, roads, urban, paths }: Placements) {
  const counts = [
    trees.plants.length,
    roads.marks.length,
    roads.posts.length,
    roads.solids.length,
    urban.sites.length,
    paths.length,
    paths.reduce((n, path) => n + path.nodes.length, 0),
  ] as const
  const data = Buffer.alloc(placementBytes(...counts))
  let i = data.writeUInt32BE(magic)
  for (const n of counts) i = data.writeUInt32BE(n, i)
  function point({ x, z }: { x: number; z: number }) {
    i = data.writeInt32BE(Math.round(x * scale.position), i)
    i = data.writeInt32BE(Math.round(z * scale.position), i)
  }
  function frame(f: Frame) {
    point(f)
    i = data.writeFloatBE(f.dx, i)
    i = data.writeFloatBE(f.dz, i)
  }

  // Trunks are emitted in plant order. Keep their measured collision radii
  // independently of visual width and never derive them from a species table.
  let trunk = 0
  for (const p of trees.plants) {
    point(p)
    i = data.writeUInt8(species.indexOf(p.kind), i)
    i = data.writeUInt16BE(Math.round(p.width * scale.width), i)
    i = data.writeUInt16BE(Math.round(p.height * scale.height), i)
    i = data.writeUInt16BE(Math.round(p.yaw * scale.yaw), i)
    i = data.writeUInt16BE(Math.round(p.tone * scale.tone), i)
    const s = trees.solids[trunk]
    const solid = s && s.x === p.x && s.z === p.z
    i = data.writeUInt16BE(solid ? Math.round(s.r * scale.radius) : 0, i)
    if (solid) trunk++
  }
  if (trunk !== trees.solids.length) throw Error('Unmatched tree collider')

  for (const m of roads.marks) {
    frame(m.a)
    frame(m.b)
    i = data.writeDoubleBE(m.width, i)
    i = data.writeUInt8(m.slot, i)
    i = data.writeUInt32BE(m.colour, i)
    i = data.writeUInt8(Number(m.cycle), i)
  }
  for (const p of roads.posts) {
    frame(p)
    i = data.writeUInt8(p.slot, i)
    i = data.writeDoubleBE(p.span, i)
    i = data.writeUInt8(extras.indexOf(p.extra), i)
    i = data.writeDoubleBE(p.size, i)
  }
  for (const s of roads.solids) {
    point(s)
    i = data.writeDoubleBE(s.r, i)
  }

  for (const s of urban.sites) {
    i = data.writeUInt8(kinds.indexOf(s.kind), i)
    i = data.writeUInt16BE(s.stop === undefined ? 0 : s.stop + 1, i)
    i = data.writeDoubleBE(s.x, i)
    i = data.writeDoubleBE(s.z, i)
    i = data.writeDoubleBE(s.y, i)
    i = data.writeDoubleBE(s.ux, i)
    i = data.writeDoubleBE(s.uz, i)
  }

  // Keep path order for the seeded population. Lane groups, turn radii and
  // the two plaza crossings are assigned later by travellers().
  for (const p of paths) {
    const flags = +p.bike | (+p.promenade << 1) | (+p.avenue << 2) | (+p.verge << 3)
    i = data.writeUInt32BE(p.nodes.length, i)
    i = data.writeUInt8(flags, i)
    i = data.writeDoubleBE(p.length, i)
    i = data.writeDoubleBE(p.step, i)
    for (const node of p.nodes) {
      i = data.writeDoubleBE(node.x, i)
      i = data.writeDoubleBE(node.z, i)
    }
  }
  if (i !== data.length) throw Error('Incorrect placements length')
  return gzipSync(data, { level: 9 })
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const map = loadMap()
  const placements = generate(map)
  const bytes = encodePlacements(placements)
  const path = process.argv[2] ?? 'dist/data/placements.bin'
  writeFileSync(path, bytes)
  console.log(
    path,
    bytes.length,
    'bytes,',
    placements.trees.plants.length,
    'plants,',
    placements.roads.marks.length,
    'marks,',
    placements.roads.posts.length,
    'posts,',
    placements.urban.sites.length,
    'urban sites,',
    placements.paths.length,
    'paths',
  )
  if (process.argv[2] === undefined) {
    const relief = await encodeRelief()
    writeFileSync('dist/data/' + reliefFile, relief)
    console.log(reliefFile, relief.length, 'bytes')
    const surface = encodeSurface(map.ground)
    writeFileSync('dist/data/' + surfaceFile, surface)
    console.log(surfaceFile, surface.length, 'bytes')
    // Discard only Vite's copies once both packed layers have been written.
    for (const name of ['surface.bin', 'altitude.bin', 'region.bin', 'sierra.bin']) {
      rmSync('dist/data/' + name, { force: true })
    }
  }
}
