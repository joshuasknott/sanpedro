import { finish } from './finishes.ts'
import type { Gate, Palette } from './layout.ts'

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
