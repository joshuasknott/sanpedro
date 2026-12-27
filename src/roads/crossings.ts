import { distance, Grid } from '../math.ts'
import { ink } from './atlas.ts'
import { bike, nodeKey, signals, zebra } from './survey.ts'
import { facing, shift } from './path.ts'
import { foot, halfLength, tables, taper, type Table } from './tables.ts'
import type { Frame, Track } from './path.ts'
import type { Paint } from './paint.ts'
import type { Sites } from './sites.ts'

// Eleven Bulevar and nine Virgen del Rocío crossings were upgraded with
// illuminated warning signs. The specific installations below use the
// surveyed crossing positions on those corridors, not regular spacing.
// https://feder.marbella.es/edusi/operaciones-edusi/29-mejora-de-la-movilidad-y-seguridad-vial-en-el-bulevar-de-san-pedro.html
function lit(t: Track, s: number) {
  const { id, name } = t.road
  if (name === 'Avenida Virgen del Rocío') return t.at(s).z < -205
  return (
    id === 169313458 ||
    id === 1573144990 ||
    id === 169313452 ||
    id === 1573144993 ||
    id === 1566784874 ||
    id === 1573144994
  )
}

function clearStation(t: Track, s: number, half: number, drift: number) {
  for (let delta = 0; delta <= drift; delta += 0.4) {
    for (const sign of [1, -1]) {
      const a = s + delta * sign
      if (t.free(a, half)) return a
    }
  }
}

const lagasca = nodeKey(-115.47, -272.86)
const raised = new Map(tables.map((t) => [nodeKey(t.x, t.z), t]))

function rampHeader(paint: Paint, table: Table, one: boolean, dir: number) {
  // Three solid teeth facing uphill in the approaching lane. Each decal's
  // end normal sets its half-width, so leave a narrow, non-degenerate tip.
  const side = table.halfWidth - taper
  const lane = shift(facing(table, dir), one ? 0 : side / 2)
  const width = (one ? 2 * side : side) - 0.16
  paint.print(shift(lane, 0, -foot + 0.12), width, 0.16)
  for (const i of [-1, 0, 1]) {
    const offset = (i * width) / 3
    const tip = shift(lane, offset, -halfLength - 0.08)
    paint.marks.push({
      a: shift(lane, offset, -foot + 0.25),
      b: { ...tip, dx: tip.dx * 0.06, dz: tip.dz * 0.06 },
      width: width * 0.26,
      slot: ink.plain,
      colour: 0xf1eee5,
      cycle: false,
    })
  }
}

export function crossings(tracks: Track[], paint: Paint, sites: Sites) {
  const used = new Grid<Frame>(10)
  // Road crossings may share a node with a crossing cycleway. Give the
  // signal head and the full pedestrian bands first claim on the space.
  for (const kind of [signals, zebra, bike]) {
    const light = kind === signals,
      cycle = kind === bike,
      claimed = new Set<number>()
    for (const t of tracks) {
      const { road } = t
      if (road.curve || t.fast) continue
      const width = road.width
      for (const p of t.path) {
        if (!kind.has(p.key) || claimed.has(p.key)) continue
        const table = kind === zebra ? raised.get(p.key) : undefined
        const length = table ? 2 * halfLength - 0.32 : cycle ? 3.05 : width >= 7.5 ? 4 : road.rank ? 3.35 : 2.75
        // Footway 610032638 crosses at the shared end of three ways. Use
        // the narrow southbound arm once, without drifting past the junction.
        const atLagasca = kind === zebra && p.key === lagasca
        if (atLagasca && road.id !== 230991221) continue
        if (table && table.road !== road.id) continue
        const s = atLagasca || table ? p.s : clearStation(t, p.s, length / 2 + 0.18, cycle ? 3.6 : 8.4)
        if (s === undefined) continue
        const f = table ?? t.tangent(s, 1, length / 2)
        if (used.at(f.x, f.z).some((q) => distance(q, f) < 3.8)) continue
        claimed.add(p.key)
        used.add(f.x, f.z, f, 4)
        const stripes = table ? (road.one ? 4 : 6) : Math.floor(width + 0.18)
        const pitch = table ? Math.min(1, (2 * (table.halfWidth - taper) - 0.6) / (stripes - 1)) : 1
        const led = !cycle && lit(t, s)
        for (let i = 0; i < stripes; i++) {
          const band = shift(f, (i - (stripes - 1) / 2) * pitch)
          if (cycle) {
            for (const dir of [-1, 1]) paint.print(shift(band, 0, dir * (length / 2 - 0.25)), 0.5, 0.5)
          } else {
            paint.print(band, 0.5, length)
            if (led && (i & 1) === 0) {
              paint.print(shift(band, 0, -length / 2 - 0.14), 0.26, 0.08, ink.plain, 0xcde5f0)
            }
          }
        }
        const clearance = (table ? foot : length / 2) + 0.14
        t.reserve(s - clearance, s + clearance)
        if (cycle) {
          const across = { x: f.x, z: f.z, dx: -f.dz, dz: f.dx }
          paint.print(across, 1.16, 1.65, ink.bicycle)
          continue
        }
        for (const dir of road.one ? [1] : [1, -1]) {
          if (table) rampHeader(paint, table, road.one, dir)
          const stop = s - dir * (length / 2 + 1.15)
          if (light && t.free(stop, 0.26)) {
            const offset = road.one ? 0 : width / 4
            paint.print(
              shift(facing(f, dir), offset, -length / 2 - 1.15),
              (road.one ? width : width / 2) - 0.35,
              0.39,
            )
            t.reserve(stop - 0.27, stop + 0.27)
          }
          if (light || led || road.rank > 1 || road.name === 'Calle 9A' || width >= 7) {
            const before = s - dir * (length / 2 + (light ? 0.55 : 0.33))
            const head = light ? 'signal' : led ? 'led' : undefined
            if (!sites.beside(t, before, dir, ink.crossing, head) && (light || led)) {
              sites.beside(t, before, dir, ink.crossing, head, 1, -1)
            }
          }
        }
      }
    }
  }
}
