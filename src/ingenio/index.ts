import { centroid } from '../math.ts'
import type { Assets } from '../world/assets.ts'
import { Works, type P } from './model.ts'
import { alcoholera } from './alcoholera.ts'
import { courtyard, workshops } from './workshops.ts'

// Map geometry © OpenStreetMap contributors, ODbL 1.0.
// https://www.openstreetmap.org/copyright
// Obra derivada de PNOA Máxima Actualidad, CC BY 4.0 scne.es, 26 Dec 2026.
// https://www.ign.es/wms-inspire/pnoa-ma  EPSG:25830 321235,4038750,321435,4038950
// Marbella’s guide (sections 7–8) identifies surviving industrial uses, the
// 15 m distilling tower, tilework, grey cement render and Alicante roof.
// https://turismo.marbella.es/images/media/attachments/area-profesional/material-turistico/la_colonia_san_pedro.pdf
// https://www.marbella.es/web/cultura/instalaciones-culturales/centro-de-artes-escenicas-la-alcoholera-el-ingenio.html
// https://commons.wikimedia.org/wiki/File:Edificio_de_la_antigua_alcoholera_de_San_Pedro_Alc%C3%A1ntara.jpg
// No reference pixels shipped. The court, workshop roof and building outlines
// follow the aerial view. Openings on unseen sides, shop shutters, service
// fixtures and most heights are inferred. The historical stack is absent.

// The performance court is unmapped soil in the coarse surface layer.
// Keep the planting margin outside the ends of the pergola and service room.
export function inIngenioCourt(x: number, z: number) {
  if (x < -586 || x > -540 || z < 201 || z > 241) return false
  const dx = x + 588.2,
    dz = z - 212.71
  const u = 0.805 * dx - 0.593 * dz,
    v = 0.593 * dx + 0.805 * dz
  return u > -1.5 && u < 29.2 && v > 10.25 && v < 30.85
}

// Match vertex means of the compiled lots (ways 910552328 and 1051327092).
// Skip only the stock building meshes. Keep polygon collision and tree setbacks.
export function replacesIngenio(x: number, z: number) {
  return (x + 562.09) ** 2 + (z - 207.72) ** 2 < 0.25 || (x + 608.14) ** 2 + (z - 203.08) ** 2 < 0.25
}

export function createIngenio(assets: Assets) {
  const s = new Works()
  const { streets } = assets
  for (const b of streets.data.buildings) {
    if (b.length !== 16 && b.length !== 34) continue
    const { x, z } = centroid(b.slice(2))
    if (!replacesIngenio(x, z)) continue
    const p: P[] = []
    for (let i = 2; i < b.length; i += 2) p.push([b[i], b[i + 1]])
    const base = streets.surface(x, z)
    if (p.length === 7) {
      alcoholera(s, p, base)
      courtyard(s, streets, p)
    } else workshops(s, p, base)
  }
  return s.finish(assets)
}
