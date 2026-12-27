import { decimal } from '../i18n.ts'
import { clamp, heading, turn } from '../math.ts'
import type { Pose, Point } from '../math.ts'
import type { Navigator, Route } from './route.ts'

interface EventSpec {
  id: string
  title: string
  region: string
  summary: string
  difficulty: 'Easy' | 'Sport' | 'Expert'
  via: [number, number][]
}

export interface Race extends EventSpec {
  route: Route
  gates: number[]
  targets: [number, number, number]
}

// Leave at least ten metres of run-out between the flag and a beach entrance.
const courses: EventSpec[] = [
  {
    id: 'baja',
    title: 'Down to the sea',
    region: 'Guadalmina Baja',
    summary: 'Take Calle 8 past the fairways. Follow the bends to the shore.',
    difficulty: 'Easy',
    via: [
      [-1380, 855],
      [-1600, 1150],
      [-1450, 1840],
      [-1522.164, 2016.685],
    ],
  },
  {
    id: 'paseo',
    title: 'Costa del Sol',
    region: 'San Pedro · Paseo Marítimo',
    summary: 'A long straight to the fountain, then flat out along the promenade.',
    difficulty: 'Easy',
    via: [
      [-75, -120],
      [105, 709],
      [840, 237],
    ],
  },
  {
    id: 'villas',
    title: 'Through the villas',
    region: 'Guadalmina Baja',
    summary: 'Thread the narrow lanes from the hotel to the eastern beach path.',
    difficulty: 'Sport',
    via: [
      [-1458, 1922],
      [-1278, 1502],
      [-1117, 1461],
      [-1037.698, 1677.696],
    ],
  },
  {
    id: 'river',
    title: 'Across the river',
    region: 'Guadalmina · Isdabe',
    summary: 'Pass the chapel and cross the Río Guadalmina. Finish on the far shore.',
    difficulty: 'Sport',
    via: [
      [-1006, 661],
      [-1641, 1065],
      [-1790, 1645],
      [-1747.295, 2204.746],
    ],
  },
  {
    id: 'oldtown',
    title: 'The old quarter',
    region: 'San Pedro · Casco Antiguo',
    summary: 'Climb into town, sight the church and pick your line through the old streets.',
    difficulty: 'Expert',
    via: [
      [852, 177],
      [-36, 2],
      [-158, -745],
      [-524, -278],
      [-602, 120],
    ],
  },
  {
    id: 'links',
    title: 'The grand tour',
    region: 'Isdabe · Guadalmina Baja · San Pedro',
    summary: 'From the far end of Calle León to San Pedro, via the villas and the boulevard.',
    difficulty: 'Expert',
    via: [
      [-1748, 2200],
      [-1869, 1140],
      [-1600, 1150],
      [-1423, 1599],
      [-1073.34, 1186],
      [-935, 521],
      [-554, 123],
      [-76, -124],
      [105, 709],
      [840, 237],
    ],
  },
]

export function createRaces(nav: Navigator): Race[] {
  // Calibrated against complete, contact-free 120 Hz drives on these routes.
  const targets: [number, number, number][] = [
    [90, 110, 140],
    [80, 100, 135],
    [80, 100, 125],
    [135, 165, 210],
    [280, 340, 440],
    [340, 415, 535],
  ]
  return courses.map((spec, index) => {
    const route = nav.via(spec.via.map(([x, z]) => ({ x, z })))
    if (!route) throw Error('Disconnected course ' + spec.id)
    const gates: number[] = []
    let s = 0
    for (let d = 0; d < route.length; d += 2) {
      const a = route.at(d),
        b = route.at(d + 11)
      const bend = Math.abs(turn(b.yaw - a.yaw))
      if (
        d - s > 124 &&
        route.length - d > 72 &&
        !a.road.curve &&
        bend < 0.21 &&
        Math.abs(turn(a.yaw - route.at(d - 12).yaw)) < 0.35
      ) {
        gates.push(d)
        s = d
      }
    }
    gates.push(route.length)
    return { ...spec, route, gates, targets: targets[index] }
  })
}

// Travel locations have hand-picked car spawns and separate discovery points.
// A place can be reached on foot even where the closest street ends inland.
export interface Spot extends Point {
  name: string
  note: string
  radius: number
  car: Pose
}
const place = (
  name: string,
  note: string,
  x: number,
  z: number,
  radius: number,
  cx: number,
  cz: number,
  tx: number,
  tz: number,
): Spot => ({
  name,
  note,
  x,
  z,
  radius,
  car: { x: cx, z: cz, yaw: heading(tx - cx, tz - cz) },
})

export const spots: Spot[] = [
  place(
    'Playa de Guadalmina',
    'Walk the last stretch of the track to the open sea.',
    -1460,
    2126,
    20,
    -1512,
    1984,
    -1527,
    2001,
  ),
  place(
    'Calle 8',
    'The quiet western approach, between the course and the villas.',
    -1560,
    1417,
    38,
    -1596,
    1169,
    -1588,
    1206,
  ),
  place('La capilla', 'The chapel near the entrance to Guadalmina Baja.', -1423, 893, 47, -1382, 857, -1392, 868),
  place(
    'Calle 12',
    'Follow the narrow beach access past the end of the road.',
    -1100,
    1812,
    22,
    -1157,
    1717,
    -1131,
    1760,
  ),
  place(
    'Las Bóvedas',
    'Find the remains of the Roman baths by the watchtower.',
    -504,
    1297,
    58,
    -562,
    1137,
    -500,
    1182,
  ),
  place('Vega del Mar', 'On the trail of the early Christian basilica.', -187, 870, 59, -232, 807, -90, 812),
  place('Paseo Marítimo', 'Where the avenue meets the seafront gardens.', 130, 745, 47, 105, 709, 113, 743),
  place(
    'Cortijo Blanco',
    'Look down the coast from the eastern end of the paseo.',
    814,
    252,
    58,
    809,
    255,
    865,
    209,
  ),
  place('Pasarela', 'Trace the waves of the footbridge over the boulevard.', -76, -225, 68, -88, -166, -62, -52),
  place('Plaza de la Iglesia', 'Explore the square below the bell tower.', -166, -730, 56, -126, -753, -219, -745),
  place(
    'Torre de Baños',
    'A watchtower on the Estepona side of the river.',
    -2204,
    2092,
    53,
    -2258.14,
    1999.86,
    -2258.58,
    2006.69,
  ),
  place(
    'Punta de Baños',
    'Cross the river and follow Calle León to the coast.',
    -1745,
    2216,
    44,
    -1748,
    2189,
    -1745,
    2216,
  ),
]

export const paints = [
  { name: 'Carmín', color: 0xc01021, need: 0 },
  { name: 'Alabastro', color: 0xf5ecda, need: 0 },
  { name: 'Azul marino', color: 0x124275, need: 0 },
  { name: 'Verde pino', color: 0x0c694f, need: 3 },
  { name: 'Mandarina', color: 0xff5e0d, need: 6 },
  { name: 'Oro viejo', color: 0xffbe46, need: 10 },
  { name: 'Obsidiana', color: 0x17191d, need: 15 },
  { name: 'Turquesa', color: 0x05adb1, need: 21 },
  { name: 'Buganvilla', color: 0x9b1652, need: 30 },
  { name: 'Calle 8', color: 0x073c4c, need: 42, stripes: true },
]
export const medalName = ['Finish', 'Bronze', 'Silver', 'Gold']
export const medal = (event: Race, time: number) =>
  time > 0 ? event.targets.filter((t) => time <= t + 1e-8).length : 0
export function formatTime(time: number, fraction = true) {
  // Suppress accumulation noise at half-centiseconds so a time received
  // as an integer number of 120 Hz ticks displays exactly as it did live.
  const ticks = Math.round(Math.round(clamp(time, 0, 36000) * 1e6) / 1e4)
  return (
    Math.floor(ticks / 6000) +
    ':' +
    String(Math.floor(ticks / 100) % 60).padStart(2, '0') +
    (fraction ? '.' + String(ticks % 100).padStart(2, '0') : '')
  )
}
export const metres = (d: number) => (d < 1000 ? Math.max(0, Math.round(d)) + ' m' : decimal(d / 1000, 1) + ' km')
