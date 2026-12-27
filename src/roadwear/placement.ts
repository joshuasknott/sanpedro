import { Grid, random } from '../math.ts'
import { Track, shift } from '../roads/path.ts'
import type { Frame } from '../roads/path.ts'
import { bike, giveWay, limits, quiet, signals, stop, zebra } from '../roads/survey.ts'
import { project } from '../world/town.ts'
import type { Streets } from '../world/town.ts'

export interface Detail extends Frame {
  slot: number
  width: number
  length: number
}

// Named municipal streets only. The town importer excludes private ways,
// but some of the centre's named streets have setts or block paving.
// Surface tags from the town OSM extract, © OpenStreetMap contributors, ODbL.
const stone = new Set([31538667, 39488129, 205627068, 308548079, 482887662, 610032639, 1202679353])

function reserve(t: Track) {
  // Allow for crossings shifted clear of the junction, including the stop bar.
  for (const p of t.path) {
    if (zebra.has(p.key) || signals.has(p.key) || bike.has(p.key) || stop.has(p.key) || giveWay.has(p.key)) {
      t.reserve(p.s - 13, p.s + 13)
    }
  }
  const speed = limits.get(t.road.id)
  if (speed && speed <= 40) {
    for (let s = 15; s < t.length - 12; s += 248) {
      t.reserve(s, s + 27)
      if (!t.road.one) t.reserve(t.length - s - 27, t.length - s)
    }
  }
  if (t.road.one) {
    const loop = t.road.id === 63223349
    for (let s = loop ? 33 : 30; s < t.length; s += loop ? 85 : t.road.rank === 1 ? 137 : 150) {
      t.reserve(s - 5, s + 5)
    }
  }
}

export function details(streets: Streets) {
  const result: Detail[] = [],
    used = new Grid<Detail>(16)
  for (const road of streets.data.roads) {
    if (!road.name || road.curve || road.rank < 1 || road.rank > 2 || quiet.has(road.id) || stone.has(road.id))
      continue
    const track = new Track(road)
    if (track.fast || track.length < 25 || (road.one && track.lanes > 2)) continue
    reserve(track)
    const rand = random(Math.imul(road.id, 0x9e3779b1))
    const baja = streets.district(track.at(track.length / 2)) === 'Guadalmina Baja'
    const step = baja ? 16 : 22
    // Work in metres along each way so short shape segments at bends
    // don't bunch up the hardware. Stagger the drains between kerbs.
    let bank = rand() < 0.5 ? -1 : 1
    for (let s = 10 + step * rand(); s < track.length - 10; s += step * (0.66 + rand() * 0.78)) {
      if (!track.free(s, 3)) continue
      const p = track.at(s),
        r = rand()
      const inlet = r < 0.42
      const slot = inlet
        ? 2
        : r < 0.78
          ? Math.floor(rand() * 2)
          : r < 0.95
            ? 3 + Math.floor(rand() * 3)
            : 6 + Math.floor(rand() * 2)
      const width = inlet ? 0.51 : slot < 2 ? 0.88 + rand() * 0.15 : 0.86 + rand() * 0.74
      const length = inlet ? 0.82 : slot < 2 ? width : slot < 6 ? 1.35 + rand() * 2.05 : 2.2 + rand() * 1.3
      const side = inlet ? bank : rand() < 0.5 ? -1 : 1
      const offset = inlet ? track.side - 0.34 : 0.47 + width / 2 + rand() * (track.side - width - 0.91)
      const center = shift(p, offset * side)
      const { x, z } = center
      if (used.at(x, z).some((q) => (q.x - x) ** 2 + (q.z - z) ** 2 < 8 ** 2)) continue
      // Leave the painted approaches, traffic islands and fillets clear.
      // A drain also needs an actual kerb; reject merged carriageways.
      const margin = inlet ? 5 : road.one || road.rank > 1 ? 18 : 12
      if (streets.roads.at(x, z).some((other) => other.road !== road && project(other, x, z).edge < margin))
        continue
      if (inlet) {
        if (road.id === 63223349 || road.id === 576772587 || road.id === 1379142742) continue
        const edge = shift(center, side * 0.47)
        if ((streets.nearest(edge.x, edge.z)?.edge ?? -1) < 0.05) continue
        bank *= -1
      }
      const item = { ...center, width, length, slot }
      used.add(x, z, item, 8)
      result.push(item)
    }
  }
  return result
}
