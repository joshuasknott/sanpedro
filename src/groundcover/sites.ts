import { unzlibSync } from 'three/addons/libs/fflate.module.js'
import { onRecentSite } from '../recent/planting.ts'
import { inArcadaPath } from '../arcada/paths.ts'
import { inAzoteaPaving } from '../azotea/paving.ts'
import { nearEnclosure } from '../azotea/enclosures.ts'
import { tendedGround } from '../estates/paths.ts'
import { poolTerraces } from '../estates/pools.ts'
import { islandBed } from '../heritage/island.ts'
import { gardenPlot } from '../azahar/site.ts'
import { gardenClearance } from '../playa/gardenSite.ts'
import { laneClearance } from '../playa/lane.ts'
import { isCentro } from '../centro/index.ts'
import { inIngenioCourt } from '../ingenio/index.ts'
import { clamp, edges, random, TAU } from '../math.ts'
import * as basins from '../places/plans.ts'
import { cover } from '../trees/canopy.ts'
import { bounds, plantingSites } from '../trees/siting.ts'
import { inAdelfasLawn } from '../trees/adelfas.ts'
import type { Assets } from '../world/assets.ts'
import { exposureAt, FIELD_STEP, mown } from './fields.ts'
import { drivewayMask } from './driveways.ts'
import { checksums, packed } from './survey.ts'

// Use the same tile order as golf/turf.ts. The 147 KiB bitset is unpacked
// once at load, so crossing a course boundary costs no decompression.
function golfExclusion(buffer: ArrayBuffer) {
  const mask = unzlibSync(Uint8Array.from(atob(packed), (c) => c.charCodeAt(0)))
  const view = new DataView(buffer)
  const tiles = new Map<number, number>()
  for (let i = 0; i < buffer.byteLength; i += 10 + view.getUint32(i + 6, true)) {
    // Fail closed on changed frames until the mask is regenerated.
    const end = i + 10 + view.getUint32(i + 6, true)
    const current = checksums[tiles.size] === view.getUint32(end - 4)
    tiles.set(view.getInt16(i, true) * 65536 + view.getInt16(i + 2, true), current ? tiles.size * 25600 : -1)
  }
  function occupied(x: number, z: number) {
    const u = Math.floor(x / 320) * 320,
      v = Math.floor(z / 320) * 320
    const tile = tiles.get(u * 65536 + v)
    if (tile === undefined) return false
    if (tile < 0) return true
    const bit = tile + Math.floor((z - v) / 2) * 160 + Math.floor((x - u) / 2)
    return (mask[bit >> 3] & (128 >> (bit & 7))) !== 0
  }
  // A clump is narrower than a cell. Its corners visit all touched cells.
  return (x: number, z: number, r: number) =>
    occupied(x - r, z - r) || occupied(x + r, z - r) || occupied(x - r, z + r) || occupied(x + r, z + r)
}

// Fallen olive leaves collect under surveyed crowns, with especially heavy
// litter in the dense stands between the walls and houses of Guadalmina Baja.
function shade(x: number, z: number) {
  const u = (x - cover.west) / cover.step,
    v = (z - cover.north) / cover.step
  const code = cover.rows[Math.floor(v)]?.charCodeAt(Math.floor(u))
  if (!code || code === 46) return 0
  const cell = (code - 1) & 15
  const dx = (u % 1) - ((cell & 3) + 0.5) / 4,
    dz = (v % 1) - ((cell >> 2) + 0.5) / 4
  return clamp(1.3 - (dx * dx + dz * dz) * (code < 97 ? 3.7 : 6))
}

export const STEP = 4
export const STRIDE = 11
export const TRIALS = 32

export function nursery({ streets, fairways }: Assets) {
  const golf = golfExclusion(fairways)
  // The tree scatter defers some pools to preserve its seed sequence.
  // Check the rendered outer edges with the other paving after all draws.
  const paved = drivewayMask(streets, [...poolTerraces(streets), ...tendedGround])
  const { free, reserve } = plantingSites(streets)
  for (const polygons of Object.values(basins)) {
    for (const p of polygons) {
      const b = bounds(p)
      reserve(
        (b.east + b.west) / 2,
        (b.north + b.south) / 2,
        Math.hypot(b.east - b.west, b.south - b.north) * 0.5 + 1,
      )
    }
  }
  reserve(556.42, -749.18, 24.4)
  reserve(642.9, -483.2, 12.4)
  // The shopfronts have 3.12 m deep terraces. Overlapping reservations
  // along the six rings also cover the paved gap in the west arcade.
  for (const b of streets.data.buildings) {
    if (!isCentro(b)) continue
    edges(b.slice(2), (x, z, xx, zz) => {
      const n = Math.ceil(Math.hypot(xx - x, zz - z) / 2)
      for (let i = 0; i < n; i++) reserve(x + ((xx - x) * i) / n, z + ((zz - z) * i) / n, 4.2)
    })
  }
  const hit = { kind: 0 }
  const index = streets.index
  function soil(x: number, z: number) {
    if (inIngenioCourt(x, z)) return NaN
    const y = index?.sample(x, z, hit)
    // Kind 0 is mixed soil. A missing triangle also returns 0 but has no kerb lift.
    if (y === undefined || (hit.kind !== 0 && hit.kind !== 8) || y === streets.height(x, z)) return NaN
    return y
  }
  return (i: number, j: number, tall = false) => {
    const step = tall ? FIELD_STEP : STEP
    const out: number[] = []
    const roll = random(Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ (tall ? 0x72217 : 0x157af3))
    const coast = streets.shore((i + 0.5) * step) - (j + 0.5) * step < 205
    for (let n = 0; n < TRIALS; n++) {
      const x = (i + roll()) * step,
        z = (j + roll()) * step
      const exposed = exposureAt(x, z)
      if (tall && (!exposed || exposed > 204)) continue
      // Overlapping swathes of short herbs and looser tussocks. Evaluate in
      // metres, not cell space, so drifts continue across streaming boundaries.
      const swell = Math.sin(x * 0.48 + z * 0.22) + Math.cos(z * 0.88 - x * 0.39)
      const tuft = Math.sin(z * 2.3 + x * 0.41) * Math.cos(x * 1.63 - z * 0.72)
      const richness = clamp(0.51 + swell * 0.23 + tuft * 0.55)
      if (roll() > 0.12 + richness * 1.03) continue
      // Leave corridors between the dense stands, and clear the sunniest,
      // most disturbed surface cells identified by the aerial survey.
      if (tall && roll() > clamp(1.15 - exposed / 218 + 0.23 * swell)) continue
      const y = soil(x, z)
      if (!Number.isFinite(y)) continue
      const green = hit.kind === 8
      const under = shade(x, z)
      const dry = Math.sin(x * 0.171 - z * 0.31) + Math.cos(x * 0.53 + z * 0.46) - under
      const herb = Math.sin(x * 0.73 + z * 0.91) + Math.cos(x * 0.92 - z * 0.57)
      const pick = roll()
      const scrub = !green && richness > 0.61 && pick < (coast ? 0.29 : 0.095)
      const flower = !scrub && herb > 1.28 && pick > 0.6
      const variant = tall
        ? pick < (exposed < 90 ? 0.28 : 0.068)
          ? 3
          : pick > 0.68
            ? 2
            : 7
        : scrub
          ? 3
          : flower
            ? dry > 0.3
              ? 4
              : 5
            : green || under > 0.6
              ? 0
              : dry > 0.8
                ? 2
                : dry > -0.3
                  ? 1
                  : 0
      const scale = (0.55 + 0.48 * richness) * (0.74 + roll() * 0.52)
      const width = tall
        ? (variant === 3 ? 1.22 : 1.07) * scale
        : Math.min(0.84, (scrub ? 0.72 : green ? 0.36 : 0.51) * scale)
      const height = tall
        ? (variant === 3 ? 0.73 : 0.51) * scale
        : (scrub ? 0.47 : flower ? 0.29 : green ? 0.13 : variant === 2 ? 0.32 : 0.22) * scale
      const r = width * 0.72 + 0.025
      if (golf(x, z, r) || !free(x, z, r, false, false)) continue
      // Check the square enclosing the entire rotated footprint, not just
      // the stem. Diagonal differences also give the terrain tangent.
      const ne = soil(x + r, z - r),
        nw = soil(x - r, z - r)
      const se = soil(x + r, z + r),
        sw = soil(x - r, z + r)
      if (!(Math.abs(ne + sw - 2 * y) + Math.abs(nw + se - 2 * y) < 0.017)) continue
      const dx = (ne + se - nw - sw) / (4 * r),
        dz = (se + sw - ne - nw) / (4 * r)
      const yaw = roll() * TAU
      const litter = roll() < 0.045 + 0.67 * under + (dry > 1 ? 0.09 : 0)
      const tint = 0.72 + roll() * 0.46
      // These sites have planting or paving laid over the soil.
      // Consume the same random sequence either side of the parcel wall.
      if (
        onRecentSite(x, z, r) ||
        gardenPlot(x, z) ||
        laneClearance(x, z, r) ||
        gardenClearance(x, z, r) ||
        paved(x, z, r) ||
        islandBed(x, z, r) ||
        inArcadaPath(x, z, r) ||
        nearEnclosure(x, z, r) ||
        inAzoteaPaving(x, z, r) ||
        inAdelfasLawn(x, z, r) ||
        // The lawn atlas samples at cell centres. Check the fringe of the
        // clump too, or isolated dry tufts sit on the green side of the
        // filtered edge by the canal coping and at curved drives.
        (!exposed &&
          (mown(x, z) || mown(x - 0.87, z) || mown(x + 0.87, z) || mown(x, z - 0.87) || mown(x, z + 0.87)))
      )
        continue
      // Keep the short cover's seed stream unchanged beyond each boundary.
      if (exposed > 204) continue
      if (
        exposed &&
        (exposureAt(x - r, z) > 204 ||
          exposureAt(x + r, z) > 204 ||
          exposureAt(x, z - r) > 204 ||
          exposureAt(x, z + r) > 204)
      )
        continue
      const row = !tall && exposed > 92 && variant < 2 ? (pick > 0.6 ? 7 : 2) : variant
      out.push(
        x,
        y,
        z,
        Math.cos(yaw),
        Math.sin(yaw),
        dx,
        dz,
        width,
        height,
        row + (litter ? 8 : 0),
        exposed ? tint * (row === 7 || row === 2 ? 0.66 : 0.78) : tint,
      )
    }
    return new Float32Array(out)
  }
}
