import { Group, type Material } from 'three'
import type { Assets } from '../world/assets.ts'
import { Batch } from '../world/batch.ts'
import { trimLocalBatch } from '../world/localBatch.ts'
import { addressRooms } from '../world/windows.ts'
import { houseSurvey } from '../villas/plan.ts'
import { deck } from '../arcada/roof.ts'
import { houses, floor } from './plan.ts'
import { roof } from './roof.ts'
import { frontage } from './front.ts'

export function isAzotea(b: number[]) {
  if (b.length !== 188 || b[2] !== -1384.95 || b[3] !== 906.1) return false
  // A survey regeneration with different mark indices must fall back to the ordinary villa renderer.
  return houseSurvey(b.slice(2))?.[1][1]?.[2].length === 210
}

interface Materials {
  facades: Material
  stone: Material
  flat: Material
}

export function createAzotea({ streets }: Pick<Assets, 'streets'>, materials: Materials) {
  const root = new Group()
  root.name = 'Guadalmina · casas escalonadas'
  root.visible = false
  const solids: { x: number; z: number; r: number }[] = []
  const b = streets.data.buildings.find(isAzotea)
  if (!b) return { root, solids, update() {} }
  const m = { shell: new Batch(), glass: new Batch(), fine: new Batch() }
  const row = houses(b.slice(2), streets)
  for (const h of row) {
    deck(m.shell, h.lower, h.base + floor, 0xbb8565)
    frontage(m, h)
    roof(m, h, row[h.i + 1])
  }
  const shell = m.shell.addTo(root, materials.stone, true)!
  const glass = m.glass.addTo(root, materials.facades, true)!
  const trim = m.fine.addTo(root, materials.flat)!
  addressRooms(glass.geometry)
  trimLocalBatch(shell, { compact: true })
  trimLocalBatch(glass)
  trimLocalBatch(trim, { compact: true })

  function update(x: number, z: number, _time: number, range: number, _evening = false, detail = 110) {
    const d2 = (x + 1337) ** 2 + (z - 873) ** 2
    root.visible = d2 < (range + 64) ** 2
    trim.visible = d2 < (detail + 64) ** 2
  }
  return { root, solids, update }
}
