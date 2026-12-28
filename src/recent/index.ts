import { Group, type Material } from 'three'
import type { Assets } from '../world/assets.ts'
import { Batch } from '../world/batch.ts'
import { addressRooms } from '../world/windows.ts'
import { trimLocalBatch } from '../world/localBatch.ts'
import type { Model } from '../arcada/model.ts'
import { aparcamiento } from './aparcamiento.ts'
import { esquina } from './esquina.ts'
import { triangulo } from './triangulo.ts'
import { caseta } from './caseta.ts'
import { seto } from './seto.ts'
import { isRecent } from './sites.ts'
import { norte } from './norte.ts'
import { sur } from './sur.ts'
import { grua } from './grua.ts'

interface Materials {
  facades: Material
  stone: Material
  flat: Material
}

// The 2025 infill spans several streets. Keep the footprints in Streets,
// but submit just the three local surface batches on sites in range.
export function createRecent({ streets }: Pick<Assets, 'streets'>, materials: Materials) {
  const root = new Group()
  root.name = 'Guadalmina · parcelas actualizadas'
  root.visible = false
  const solids: { x: number; z: number; r: number }[] = []
  if (!streets.data.buildings.some(isRecent)) return { root, solids, update() {} }
  const sites: { x: number; z: number; radius: number; group: Group; trim?: { visible: boolean } }[] = []
  function lot(x: number, z: number, radius: number, build: (m: Model) => void) {
    const group = new Group()
    root.add(group)
    const m = { shell: new Batch(), glass: new Batch(), fine: new Batch() }
    build(m)
    const shell = m.shell.addTo(group, materials.stone, true)
    const glass = m.glass.addTo(group, materials.facades, true)
    const trim = m.fine.addTo(group, materials.flat)
    if (shell) trimLocalBatch(shell, { compact: true })
    if (glass) {
      addressRooms(glass.geometry)
      trimLocalBatch(glass)
    }
    if (trim) trimLocalBatch(trim, { compact: true })
    sites.push({ x, z, radius, group, trim })
  }

  lot(-1620, 1070, 29, (m) => {
    triangulo(m, streets)
    esquina(m, streets, solids)
    caseta(m, streets)
  })
  lot(-1244, 865, 30, (m) => seto(m, streets, solids))
  lot(-1446, 1706, 42, (m) => aparcamiento(m, streets, solids))
  lot(-914, 1024, 45, (m) => norte(m, streets, solids))
  lot(-914, 1147, 49, (m) => {
    sur(m, streets, solids)
    grua(m, streets)
  })

  function update(x: number, z: number, _time: number, range: number, _evening = false, detail = 110) {
    root.visible = false
    for (const site of sites) {
      const d2 = (x - site.x) ** 2 + (z - site.z) ** 2
      site.group.visible = d2 < (range + site.radius) ** 2
      if (!site.group.visible) continue
      root.visible = true
      if (site.trim) site.trim.visible = d2 < (detail + site.radius) ** 2
    }
  }
  return { root, solids, update }
}
