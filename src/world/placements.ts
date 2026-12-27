import type { Path } from '../people/routes.ts'
import type { layout } from '../roads/layout.ts'
import type { Post } from '../roads/sites.ts'
import { species } from '../trees/crowns.ts'
import type { plantings } from '../trees/planting.ts'
import { kinds, urbanFromSites, type Site } from '../urban/layout.ts'

export interface Placements {
  trees: ReturnType<typeof plantings>
  roads: ReturnType<typeof layout>
  urban: ReturnType<typeof urbanFromSites>
  paths: Path[]
}

// SP02, big endian. One radius per plant (zero for shrubs), two frames per
// stripe. Fixed-point world positions keep precision even at the map edge.
export const magic = 0x53503032
export const placementFile = 'placements.bin?v=' + magic.toString(16)
export const scale = {
  position: 500_000,
  width: 32768,
  height: 12000,
  yaw: 10000,
  tone: 65535,
  radius: 65535,
} as const
export const extras: readonly Post['extra'][] = [undefined, 'signal', 'led', 'circle']
export function placementBytes(
  plants: number,
  marks: number,
  posts: number,
  feet: number,
  sites: number,
  paths: number,
  nodes: number,
) {
  return 32 + plants * 19 + marks * 46 + posts * 34 + feet * 16 + sites * 43 + paths * 21 + nodes * 16
}

export function decodePlacements(buffer: ArrayBuffer): Placements {
  const data = new DataView(buffer)
  let i = 0
  function take(n: number) {
    const offset = i
    i += n
    return offset
  }
  const byte = () => data.getUint8(take(1))
  const short = () => data.getUint16(take(2))
  const uint = () => data.getUint32(take(4))
  const position = () => data.getInt32(take(4)) / scale.position
  const float = () => data.getFloat32(take(4))
  const double = () => data.getFloat64(take(8))
  const frame = () => ({ x: position(), z: position(), dx: float(), dz: float() })

  if (uint() !== magic) throw Error('Unknown placements format')
  const np = uint(),
    nm = uint(),
    ns = uint(),
    nf = uint(),
    siteCount = uint(),
    pathCount = uint(),
    nodeCount = uint()
  if (buffer.byteLength !== placementBytes(np, nm, ns, nf, siteCount, pathCount, nodeCount))
    throw Error('Invalid placements length')

  const trees: Placements['trees'] = { plants: [], solids: [] }
  for (let j = 0; j < np; j++) {
    const x = position(),
      z = position(),
      kind = species[byte()]
    if (!kind) throw Error('Unknown plant species')
    const width = short() / scale.width,
      height = short() / scale.height
    const yaw = short() / scale.yaw,
      tone = short() / scale.tone
    trees.plants.push({ x, z, kind, width, height, yaw, tone })
    const r = short() / scale.radius
    if (r) trees.solids.push({ x, z, r })
  }

  const roads: Placements['roads'] = { marks: [], posts: [], solids: [] }
  for (let j = 0; j < nm; j++) {
    const a = frame(),
      b = frame(),
      width = double(),
      slot = byte(),
      colour = uint(),
      cycle = !!byte()
    roads.marks.push({ a, b, width, slot, colour, cycle })
  }
  for (let j = 0; j < ns; j++) {
    const p = frame(),
      slot = byte(),
      span = double(),
      code = byte(),
      size = double()
    if (code >= extras.length) throw Error('Unknown post type')
    roads.posts.push({ ...p, slot, span, extra: extras[code], size })
  }
  for (let j = 0; j < nf; j++) roads.solids.push({ x: position(), z: position(), r: double() })

  // Keep every coordinate and axis as a double. Recreate the collision
  // discs from these transforms rather than storing them a second time.
  const sites: Site[] = []
  for (let j = 0; j < siteCount; j++) {
    const kind = kinds[byte()],
      stop = short()
    if (!kind) throw Error('Unknown urban site')
    sites.push({
      kind,
      x: double(),
      z: double(),
      y: double(),
      ux: double(),
      uz: double(),
      stop: stop ? stop - 1 : undefined,
    })
  }

  const paths: Path[] = []
  let remaining = nodeCount
  for (let j = 0; j < pathCount; j++) {
    const count = uint(),
      flags = byte(),
      length = double(),
      step = double()
    if (count < 2 || count > remaining || flags > 15) throw Error('Invalid pedestrian path')
    remaining -= count
    const nodes = []
    for (let n = 0; n < count; n++) nodes.push({ x: double(), z: double() })
    paths.push({
      nodes,
      length,
      step,
      bike: !!(flags & 1),
      promenade: !!(flags & 2),
      avenue: !!(flags & 4),
      verge: !!(flags & 8),
    })
  }
  if (remaining) throw Error('Invalid pedestrian node count')
  return { trees, roads, urban: urbanFromSites(sites), paths }
}
