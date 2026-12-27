// Plan data © OpenStreetMap contributors, ODbL. https://www.openstreetmap.org/copyright
// Simplified in local metres: x = (lon + 4.988) * 89610, z = (36.480 - lat) * 111100.
// The photos informed the modelling only. No photographs ship with either mesh.
export const landmarkSources = {
  aerial: 'https://pnoa.ign.es/pnoa-imagen/ortofotos-pnoa-maxima-actualidad',
  bridge: [
    'https://bsolis.com/proyectos/bulevar-san-pedro/',
    'https://www.marbella.es/images/prensa/2025/10/31/bulevar_san_pedro_alcantara_0229baja.jpg',
    'https://commons.wikimedia.org/wiki/File:Bulevar_de_San_Pedro_Alc%C3%A1ntara_(23589828645).jpg',
    'https://mylittleworldoftravelling.com/wp-content/uploads/2023/11/San-Pedro-Boulevar.jpg',
  ],
  church: [
    'https://alcantara.diocesismalaga.es/historia/',
    'https://www.marbella.es/images/media/articles/localizaciones-municipales/con-eventos/iglesia-san-pedro-de-alcantara.jpg',
    'https://mylittleworldoftravelling.com/wp-content/uploads/2023/11/Iglesia-San-Pedro.jpg',
  ],
} as const

export const landmarkWayIds = {
  church: 322431394,
  bridge: [
    322396763, 322396764, 482778368, 482778369, 322396765, 322396766, 482934504, 482934503, 482934502, 482934505,
  ],
} as const

export type Point = readonly [x: number, z: number]
export type Height = (x: number, z: number) => number

// Centre of the front of way 322431394. Its recessed middle bay is the portico.
export const churchFront: Point = [-167.22, -752.4]
export const churchYaw = Math.PI / 2 + Math.atan2(7.1, 33.76)

// Project the OSM junctions onto the common section of each fork. The paths run
// west to east, with the rolling northern branch and the accessible southern one.
export const westFork: Point = [-130.07, -182.65]
export const split: Point = [-110.84, -200.91]
export const join: Point = [-60.11, -230]
export const eastFork: Point = [-35.69, -252.3]
export const routes = {
  westRamp: [
    [-194.11, -140.04],
    [-172.84, -156.6],
    [-164.61, -161.93],
    [-153.37, -168.72],
    [-140.9, -177.26],
    [-135.6, -180.42],
    westFork,
  ],
  westSteps: [[-144.8, -161.77], [-137.8, -169.14], [-133.35, -175.67], westFork],
  westSpan: [westFork, [-121.05, -191.31], [-116.57, -195.85], split],
  waves: [
    split,
    [-104.55, -208.03],
    [-97.37, -214.05],
    [-89.5, -219.99],
    [-80.76, -223.37],
    [-71.09, -225.73],
    [-65.2, -229.01],
    join,
  ],
  bypass: [
    split,
    [-104.86, -203.11],
    [-97.31, -206.13],
    [-86.03, -209.72],
    [-79.08, -213.09],
    [-71.3, -218.6],
    [-65.21, -222.82],
    join,
  ],
  eastSpan: [join, [-50.17, -239.04], [-39, -249.76], eastFork],
  eastRamp: [eastFork, [-33.26, -258.95], [-24.65, -266.57], [-14.08, -275.26], [0.94, -286.04], [22.29, -301.38]],
  eastSteps: [
    eastFork,
    [-28.6, -256.05],
    [-18.44, -260.65],
    [-8.97, -263.95],
    [1.79, -267.26],
    [1.58, -269.61],
    [3.99, -270.47],
    [5.32, -271.57],
    [6.45, -272.32],
    [7.62, -273.19],
  ],
} as const satisfies Record<string, readonly Point[]>

const paths = Object.values(routes)
const cos = Math.cos(churchYaw)
const sin = Math.sin(churchYaw)

/** Keep generated buildings, trees, lamps and parked cars clear of the models.
 *  Pass a footprint radius for large props. Roads and paving can pass through. */
export function isLandmarkArea(x: number, z: number, padding = 0): boolean {
  const dx = x - churchFront[0],
    dz = z - churchFront[1]
  if (Math.abs(dx * cos - dz * sin) <= 10.2 + padding && Math.abs(dx * sin + dz * cos + 15.25) <= 19.95 + padding)
    return true
  const r = 3.7 + padding
  if (x < -195 - r || x > 23 + r || z < -302 - r || z > -140 + r) return false
  for (const path of paths) {
    for (let i = 1; i < path.length; i++) {
      const [ax, az] = path[i - 1],
        [bx, bz] = path[i]
      const u = bx - ax,
        v = bz - az
      const t = Math.max(0, Math.min(1, ((x - ax) * u + (z - az) * v) / (u * u + v * v)))
      if ((x - ax - t * u) ** 2 + (z - az - t * v) ** 2 <= r * r) return true
    }
  }
  return false
}
