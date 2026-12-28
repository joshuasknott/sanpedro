import { Group, type Material } from 'three'
import type { Assets } from '../world/assets.ts'
import { adelfasSolids } from '../trees/adelfas.ts'
import { Batch } from '../world/batch.ts'
import { addressRooms } from '../world/windows.ts'
import { trimLocalBatch } from '../world/localBatch.ts'
import { walls } from '../villas/plan.ts'
import { storey } from './model.ts'
import { podium } from './balcony.ts'
import { penthouses } from './roof.ts'
import { northWing } from './north.ts'
import { adelfasEntry } from './entry.ts'
import { landings } from './steps.ts'

// The two stepped wings share a courtyard, materials and one draw per
// batch. Keep both rings in Streets for collision and camera clearance.
function south(b: number[]) {
  return b.length === 182 && b[2] === -1525.13 && b[3] === 882.49
}

export function isArcada(b: number[]) {
  return south(b) || (b.length === 218 && b[2] === -1558.8 && b[3] === 890.79)
}

interface Materials {
  facades: Material
  stone: Material
  flat: Material
}

export function createArcada({ streets }: Pick<Assets, 'streets'>, materials: Materials) {
  const root = new Group()
  root.name = 'Guadalmina · terrazas de la capilla'
  root.visible = false
  const solids: { x: number; z: number; r: number }[] = []
  const wings = streets.data.buildings.filter(isArcada)
  if (!wings.length) return { root, solids, update() {} }

  solids.push(...adelfasSolids())
  const model = { shell: new Batch(), glass: new Batch(), fine: new Batch() }
  adelfasEntry(model, streets, solids)
  const landing = landings(streets, model)
  for (const b of wings) {
    const sides = walls(b.slice(2), 7)
    const base = Math.max(...sides.map((s) => streets.height(s.x, s.z))) + 0.02
    if (south(b)) {
      podium(model, sides, base, landing)
      penthouses(model, sides, base + 2 * storey)
    } else northWing(model, sides, base, landing)
  }

  const shell = model.shell.addTo(root, materials.stone, true)!
  const glass = model.glass.addTo(root, materials.facades, true)!
  const trim = model.fine.addTo(root, materials.flat)!
  addressRooms(glass.geometry)
  trimLocalBatch(shell, { compact: true })
  trimLocalBatch(glass)
  trimLocalBatch(trim, { compact: true })

  function update(x: number, z: number, _time: number, range: number, _evening = false, detail = 110) {
    const d2 = (x + 1498) ** 2 + (z - 832) ** 2
    root.visible = d2 < (range + 96) ** 2
    trim.visible = d2 < (detail + 96) ** 2
  }
  return { root, solids, update }
}
