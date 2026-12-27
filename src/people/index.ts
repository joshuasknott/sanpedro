import * as THREE from 'three'
import type { Session } from '../game/session.ts'
import { clamp, Grid } from '../math.ts'
import { benches, east, south } from '../parque/sites.ts'
import type { Assets } from '../world/assets.ts'
import { blouse, figure, golf, linen, outfit, straw, wardrobe, type Rainwear } from './figures.ts'
import { gulls } from './gulls.ts'
import { Cast } from './mesh.ts'
import { pass } from './passing.ts'
import { animate, sit } from './pose.ts'
import { paths, travel, travellers } from './routes.ts'

export function createPeople(assets: Assets, game?: Session) {
  const { streets } = assets,
    cast = new Cast()
  const flocks = gulls(cast, streets)
  const levels = Array.from({ length: golf + 1 }, (_, style) =>
    [0, 1, 2].map((l) => cast.add(figure(style, l), 'Paseantes ' + style + ' / ' + l, l !== 2)),
  )
  const rain: Record<Rainwear, ReturnType<Cast['add']>[][]> = { coat: [], umbrella: [] }
  const routes = import.meta.env?.PROD ? assets.placements!.paths : paths(streets)
  const population = travellers(routes).map((a) => ({ ...a, ...wardrobe(a) }))
  const cells = new Grid<(typeof population)[number]>(128)
  for (const person of population) {
    // A path has a single owner per cell, regardless of its sample count.
    const occupied = new Set<number>()
    for (const { x, z } of person.path.nodes) {
      const i = Math.floor(x / 128),
        j = Math.floor(z / 128)
      const key = i * 65536 + j
      if (occupied.has(key)) continue
      occupied.add(key)
      cells.add(x, z, person, 0)
    }
  }
  // Match the southern bench in parque/garden, facing east. Cache the
  // two foot contacts and slope once, including the paved pocket's overlay.
  const benchX = east - 8.64,
    benchZ = south + benches[1]
  const seatY = streets.surface(benchX, benchZ) + 0.019 + 0.438 + 0.0225
  const seat = new THREE.Matrix4().makeRotationY(-Math.PI / 2).setPosition(benchX + 0.16, seatY, benchZ)
  const paving = (x: number, z: number) => streets.surface(benchX + x, benchZ + z) + 0.018 - seatY
  const left = paving(0.61, -0.094),
    right = paving(0.515, 0.094)
  const fall = (paving(0.74, 0) - paving(0.36, 0)) / 0.38
  const observer = outfit('walk', 0.56, false)
  const actors = new Set<(typeof population)[number]>()
  const matrix = new THREE.Matrix4(),
    euler = new THREE.Euler(),
    dimensions = new THREE.Vector3()
  cast.root.name = 'Paseo, deporte y aves'
  function update(x: number, z: number, time: number, range: number, _evening = false, detail = 95, wet = false) {
    cast.begin()
    actors.clear()
    const radius = Math.min(range * 0.6, clamp(detail + 70, 112, 196))
    for (let i = Math.floor((x - radius - 4) / 128); i <= Math.floor((x + radius + 4) / 128); i++) {
      for (let j = Math.floor((z - radius - 4) / 128); j <= Math.floor((z + radius + 4) / 128); j++) {
        for (const actor of cells.at(i * 128, j * 128)) actors.add(actor)
      }
    }
    const near = clamp(detail * 0.24, 15, 29),
      mid = clamp(detail * 0.63, 42, 81)
    const walker = game?.walking && !game.skim && !game.golf && game.deck === undefined ? game.walker : undefined
    for (const actor of actors) {
      const point = travel(actor, time)
      const dx = point.x - x,
        dz = point.z - z,
        d2 = dx * dx + dz * dz
      if (d2 > radius * radius) continue
      const lod = d2 < near * near ? 0 : d2 < mid * mid ? 1 : 2
      const { scale, girth, mode, seed, palette } = actor
      if (game && walker) pass(actor, point, walker, game.physics, wet && actor.umbrella)
      const { x: px, z: pz, yaw, distance, turning } = point
      const bike = mode === 'ride'
      let y = streets.surface(px, pz),
        grade = 0
      if (lod !== 2 || bike) {
        const half = (bike ? 0.528 : 0.352) * scale
        const a = -Math.sin(yaw) * half,
          b = -Math.cos(yaw) * half
        const front = streets.surface(px + a, pz + b),
          rear = streets.surface(px - a, pz - b)
        grade = clamp((front - rear) / (2 * half), -0.28, 0.28)
        if (bike) y = (front + rear) / 2
      }
      matrix.makeRotationFromEuler(
        euler.set(bike ? Math.atan(grade) : 0, yaw, turning * (bike ? 0.095 : 0.033), 'YXZ'),
      )
      matrix.scale(dimensions.set(scale * girth, scale, scale)).setPosition(px, y, pz)
      let style = actor.style
      let batch = levels[style][lod]
      const carrying = wet && actor.umbrella
      if (wet && mode === 'walk') {
        // Keep each walker's proportions but swap shorts and sun hats for
        // trousers and long sleeves. Build only the visible wet variants.
        style = style === blouse || style === straw ? blouse : linen
        const wear = carrying ? 'umbrella' : 'coat'
        const variants = (rain[wear][style] ??= [])
        batch = variants[lod] ??= cast.add(
          figure(style, lod, wear),
          'Lluvia ' + wear + ' / ' + style + ' / ' + lod,
          lod !== 2,
        )
      }
      if (cast.start(batch, matrix, palette, carrying ? 1.04 : undefined)) {
        animate(cast, mode, style, seed, distance / scale, time, grade, turning, carrying, actor, point, streets)
      }
    }
    if (!wet) {
      const d2 = (x - benchX) ** 2 + (z - benchZ) ** 2
      if (d2 < radius * radius) {
        const lod = d2 < near * near ? 0 : d2 < mid * mid ? 1 : 2
        if (cast.start(levels[observer.style][lod], seat, observer.palette, 0.21))
          sit(cast, time, left, right, fall)
      }
    }
    flocks(x, z, time, Math.min(290, range * 0.77))
    cast.end()
  }
  return { root: cast.root, update, solids: [] as { x: number; z: number; r: number }[] }
}
