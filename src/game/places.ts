import { world } from '../azahar/site.ts'
import { tr } from '../i18n.ts'
import type { Point } from '../math.ts'
import type { Streets } from '../world/town.ts'
import { bounds } from './collision.ts'
import { spots } from './events.ts'

export interface MapPlace extends Point {
  name: string
  area: string
  spot?: number
  walkRadius?: number
}

const baja = 'Guadalmina Baja'
const hotel = 'Hotel Guadalmina'
// Public approaches, including the Calle 8 gate and the barrier on Calle 9.
const landmarks: MapPlace[] = [
  { name: 'Villa Azahar', area: baja, ...world(4.5, -5.9), walkRadius: 1.1 },
  { name: 'Pueblo de Guadalmina', area: baja, x: -1353.97, z: 1581.49 },
  { name: hotel, area: baja, x: -1419.66, z: 1777.89 },
  // The southern frontage lane passes the restored factory sign.
  { name: 'La Fábrica de Hielo', area: baja, x: -1550.3, z: 776.8 },
  { name: 'Centro Comercial Guadalmina', area: baja, x: -1352.99, z: 661.8 },
  { name: 'Real Club de Golf Guadalmina', area: 'Guadalmina Alta', x: -1561.33, z: 7.06 },
  { name: 'Avenida Marqués del Duero', area: 'Casco Antiguo', x: -85.64, z: -361.93 },
]

// Keep both languages searchable, including the full local names of postcard sites.
const aliases: Record<string, string> = {
  'La capilla': 'Capilla de la Inmaculada chapel',
  'La Fábrica de Hielo': 'ice factory',
  'Las Bóvedas': 'termas romanas de Las Bóvedas Roman baths',
  'Vega del Mar': 'basílica paleocristiana de Vega del Mar early Christian basilica',
  'Paseo Marítimo': 'de San Pedro de Alcántara promenade',
  Pasarela: 'puente peatonal del bulevar de San Pedro Alcántara footbridge boulevard',
  'Plaza de la Iglesia': 'San Pedro Alcántara church square',
  'Torre de Baños': 'torre almenara de Casasola watchtower',
  'Playa de Guadalmina': 'beach',
  'Real Club de Golf Guadalmina': 'casa club campo de golf clubhouse',
  'Centro Comercial Guadalmina': 'shopping centre',
  [hotel]: 'en obras reforma refurbishment',
}

function fold(text: string) {
  return text
    .normalize('NFD')
    .toLowerCase()
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\b(?:c|calle) *(?=\d)/g, 'calle ')
    .replace(/(\d) ([a-z])\b/g, '$1$2')
}

type Entry = { place: MapPlace; key: string; words: string[]; priority: number }
const cache = new WeakMap<Streets, Entry[]>()

// At the edges, the longest segment can require a detour outside the playable map.
// Río Nilo and Benahavís have no inbound connection at all in this extract.
const approaches: Record<string, Point> = {
  'Calle del Escudo': { x: -2895.315, z: 1542.585 },
  'Calle Santa Beatriz': { x: -320.405, z: -1383.905 },
  'Avenida de la Alquería': { x: -2748, z: -1393.635 },
}

function index(streets: Streets) {
  const places = new Map<string, Entry>()
  function add(place: MapPlace, featured = true) {
    const key = fold(place.name)
    const words = fold([place.name, aliases[place.name], place.area].join(' ')).split(' ')
    const priority = (place.area === baja ? 2 : 0) + Number(featured)
    places.set(key, { place, key, words, priority })
  }
  const areas: Record<string, string> = {
    'Playa de Guadalmina': baja,
    'Calle 12': baja,
    'Las Bóvedas': baja,
    'Paseo Marítimo': 'San Pedro',
  }
  spots.forEach(({ name, x, z }, spot) => {
    add({ name, x, z, spot, area: areas[name] ?? streets.district({ x, z }) })
  })
  for (const place of landmarks) add(place)

  // Use the midpoint of a long straight segment, never a centroid off the road.
  const roads = new Map<string, { name: string; point: Point; length: number }>()
  for (const { name, p } of streets.data.roads) {
    if (!name || name === 'Calle Río Nilo' || name === 'Calle Benahavís') continue
    const key = fold(name)
    if (places.has(key)) continue
    for (let i = 2; i < p.length; i += 2) {
      const x = (p[i] + p[i - 2]) / 2,
        z = (p[i + 1] + p[i - 1]) / 2
      if (x < bounds.minX || x > bounds.maxX || z < bounds.minZ || z > bounds.maxZ) continue
      const length = Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1])
      if (length > (roads.get(key)?.length ?? 0)) roads.set(key, { name, point: { x, z }, length })
    }
  }
  for (const { name, point } of roads.values()) {
    const pin = approaches[name] ?? point
    add({ name, ...pin, area: streets.district(pin) }, false)
  }
  const entries = [...places.values()]
  cache.set(streets, entries)
  return entries
}

export function searchPlaces(streets: Streets, query: string, limit = 8): MapPlace[] {
  const q = fold(query)
  if (!q || limit <= 0) return []
  const tokens = q.split(' ')
  const matches: { place: MapPlace; score: number }[] = []
  for (const { place, key, words, priority } of cache.get(streets) ?? index(streets)) {
    if (!tokens.every((t) => words.some((w) => w.startsWith(t)))) continue
    const rank = key === q ? 4 : key.startsWith(q) ? 3 : key.includes(' ' + q) ? 2 : 1
    const exact = tokens.every((t) => words.includes(t))
    matches.push({ place, score: rank * 8 + Number(exact) * 4 + priority })
  }
  return (
    matches
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      // Cache only geographic names. The works notice follows the current UI language.
      .map(({ place }) => ({
        ...place,
        get name() {
          return place.name === hotel ? hotel + tr(' · refurbishment', ' · en obras') : place.name
        },
      }))
  )
}
