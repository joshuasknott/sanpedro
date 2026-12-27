import { finish, type Work } from './finishes.ts'
import type { Gate, Palette } from './layout.ts'

// The 4A boundary ends at the projecting facade on both sides of the door.
// Turn the short stubs into the house instead of bridging over the windows.
const returns = [
  [-1231.77, 813.4, -1232.074, 813.127],
  [-1232.81, 811.83, -1233.088, 812.126],
  [-1241.13, 799.17, -1241.426, 798.883],
  [-1244.84, 793.52, -1244.546, 793.8],
]

export function courtyardReturn(m: Work, x: number, y: number, z: number, style: Palette) {
  for (const [u, v, a, b] of returns) {
    if (x !== u || z !== v) continue
    const length = Math.hypot(a - x, b - z),
      dx = (a - x) / length,
      dz = (b - z) / length
    const xx = (x + a) / 2,
      zz = (z + b) / 2
    // Seat the final course inside both the plaster face and the pier.
    m.box(xx, y + style.height / 2 - 0.06, zz, length + 0.045, style.height + 0.12, 0.216, style.wall, dx, dz)
    m.box(xx, y + style.height + 0.032, zz, length + 0.052, 0.065, 0.25, style.cap, dx, dz)
  }
}

// Match each run to the parcel seed, including the two returns of a
// corner plot. Catastro exterior references inform these colours and
// entrances. They do not specify the precise height or each lamp.
export type Court = 'ochre' | 'arch' | 'timber' | 'orchard'

export function dressCourt(key: number, style: Palette, gate?: Gate) {
  switch (key) {
    case 26175: // Calle 4A, pitched tile coping over ochre stucco.
      Object.assign(style, {
        court: 'ochre',
        height: 1.61,
        wall: 0xe59c62,
        plinth: 0xc07c4d,
        cap: 0xb77b50,
        leaf: 0x353332,
        profile: finish.iron,
        drive: 0xa88864,
        hedge: 0,
        tiled: true,
      })
      if (gate) gate.height = 2.03
      break
    case 31763: // Calle 5, the white garden arch.
      Object.assign(style, {
        court: 'arch',
        height: 1.37,
        wall: 0xfffbed,
        plinth: 0xded7c7,
        cap: 0xeee8db,
        leaf: 0x373838,
        profile: finish.iron,
        drive: 0xada492,
        hedge: 0x425325,
        tiled: false,
      })
      if (gate) gate.height = 1.82
      break
    case 11657: // Calle 7, pale apricot with a panelled wicket.
      Object.assign(style, {
        court: 'timber',
        height: 1.65,
        wall: 0xebae8a,
        plinth: 0xbd7457,
        cap: 0xffe2bd,
        leaf: 0x664733,
        profile: finish.timber,
        drive: 0xcba382,
        hedge: 0x475526,
        tiled: false,
      })
      if (gate) gate.height = 1.98
      break
    case 33420: // Calle 8, russet render behind a line of palms.
      Object.assign(style, {
        court: 'orchard',
        height: 1.65,
        wall: 0xd88862,
        plinth: 0xae6142,
        cap: 0xb5603d,
        leaf: 0x5a4033,
        profile: finish.timber,
        drive: 0xbda087,
        hedge: 0x405124,
        tiled: true,
      })
      if (gate) gate.height = 1.96
      break
    default:
      return
  }
  style.base = 'render'
  style.stone = false
  style.lamps = false
  if (gate) gate.crown = 0
}
