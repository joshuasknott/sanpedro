import type { Assets } from '../world/assets.ts'
import { access, marker, rescue, shower } from './access.ts'
import { boats } from './boats.ts'
import { paseo } from './paseo.ts'
import { guadalmina } from './guadalmina.ts'
import { beds, terrace } from './lidos.ts'
import { Strand } from './model.ts'

export function createCoast(assets: Assets) {
  const w = new Strand(assets)
  guadalmina(w, assets.streets)
  paseo(w)
  const updateCraft = boats(w)

  // Linda Vista and the individual OSM beach concession plots. Break
  // the rows on either side of the surveyed footways to the water.
  beds(w.site(-282, 1192.2, -0.48), 3, 2, 0xe8decb, 88)
  terrace(w.site(-43.6, 961, -0.855), 'guayaba', 0x548e86)
  beds(w.site(-21.2, 967.3, -0.884), 6, 1, 0xc8e4dd, 216)
  beds(w.site(37.1, 901.3, -0.58), 6, 2, 0xf1e6d4, 442)
  const pesquera = w.site(98.5, 837.7, -0.674)
  terrace(w.site(125.1, 826.9, -0.674), 'pesquera', 0x35687b)
  beds(pesquera.offset(-13.8, 17.8), 3, 2, 0xf5efe0, 451)
  beds(pesquera.offset(14.4, 17.8), 5, 2, 0xf5efe0, 452)
  beds(w.site(189, 809.3, -0.656), 5, 2, 0x5f9ca8, 528)
  beds(w.site(218, 781, -0.665), 3, 2, 0x5f9ca8, 529)
  beds(w.site(232.8, 769.6, -0.665), 2, 2, 0x5f9ca8, 530)
  terrace(w.site(418, 592, -0.681), 'abrevadero', 0x588f94)
  beds(w.site(430.8, 606.1, -0.741), 5, 2, 0xf6e4cb, 598)
  terrace(w.site(846.2, 261.4, -0.611), 'hawaii', 0xc47753)
  beds(w.site(865, 260, -0.557), 4, 2, 0xeccfad, 684)
  beds(w.site(1067, 173.4, -0.303), 3, 1, 0x82abaf, 773)
  beds(w.site(1104, 168, -0.086), 4, 1, 0xe8dfcd, 795)

  // Eleven miradores. Follow the actual diagonal promenade and change
  // bearing at Cortijo Blanco, where the strip of dry beach narrows.
  for (const [x, z, angle, length] of [
    [99.3, 847.3, -0.683, 35],
    [154, 802.6, -0.67, 15],
    [212.7, 755.4, -0.715, 28],
    [478.7, 543.35, -0.682, 46],
    [548.8, 487.4, -0.67, 17],
    [605.7, 442.3, -0.673, 33],
    [661.21, 397.7, -0.668, 16],
    [718, 353.4, -0.63, 22],
    [775.9, 311, -0.607, 30],
    [833.83, 267, -0.612, 17],
    [890.5, 226.2, -0.471, 33],
  ])
    access(w.site(x, z, angle), length, true)
  for (const [x, z, angle, length] of [
    [265.1, 708.9, -0.671, 18],
    [303.5, 678, -0.673, 55],
    [377.66, 618.83, -0.663, 28],
    [434, 573.8, -0.661, 19],
    [506.7, 517, -0.675, 20],
    [970.9, 200.6, -0.318, 16],
  ])
    access(w.site(x, z, angle), length, false)
  rescue(w.site(-1.8, 928.5, -0.59))
  rescue(w.site(322, 691, -0.673))
  for (const [x, z, a] of [
    [109.45, 845.33, -0.68],
    [273, 711, -0.67],
    [443, 578, -0.67],
    [498.6, 547, -0.67],
    [612, 444, -0.67],
    [773.63, 316.3, -0.615],
    [896.3, 228, -0.47],
  ])
    shower(w.site(x, z, a))
  for (const [x, z, a] of [
    [96.6, 850, -0.68],
    [309, 677, -0.67],
    [494, 535, -0.67],
    [714.5, 359, -0.62],
  ]) {
    marker(w.site(x, z, a), 'playa')
  }

  w.build()
  return {
    root: w.root,
    solids: w.solids,
    update(x: number, z: number, timeSeconds: number, range: number, _evening?: boolean, detail = 105) {
      w.update(x, z, range, detail)
      updateCraft(x, z, timeSeconds, range)
    },
  }
}
