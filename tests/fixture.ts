import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { Streets } from '../src/world/town.ts'
import type { Road, Town } from '../src/world/town.ts'
import { Collision } from '../src/game/collision.ts'
import { fixedDt, neutral, Vehicle } from '../src/game/physics.ts'
import type { Input } from '../src/game/physics.ts'

export const road = (p: number[], one = false, name = 'Calle 8', width = 7.1): Road => ({
  id: 1,
  name,
  p,
  one,
  width,
  curve: false,
  rank: 1,
})

export function town(roads: Road[], buildings: number[][] = []) {
  const data: Town = {
    roads,
    buildings,
    coast: [-3500, 2300, 1800, 2300],
    pitches: [],
    pools: [],
    paths: [],
    green: [],
    fountains: [],
    parking: [],
  }
  return new Streets(data, new Int16Array(641 * 621))
}

export function straight(width = 8) {
  const street = town([road([0, 1400, 0, -1400], false, 'Test street', width)])
  const collision = new Collision(street)
  const car = new Vehicle(collision)
  const run = (seconds: number, input: Partial<Input>) => {
    const held = { ...neutral(), ...input }
    for (let i = 0; i < Math.round(seconds / fixedDt); i++) car.step(fixedDt, held)
  }
  return { street, collision, car, run }
}

export const data = (name: string) => readFileSync(new URL('../public/data/' + name, import.meta.url))
const shorts = (b: Uint8Array) => new Int16Array(b.buffer, b.byteOffset, b.byteLength / 2)
export function loadStreets() {
  return new Streets(
    JSON.parse(data('town.json').toString('utf8')),
    shorts(data('altitude.bin')),
    shorts(gunzipSync(data('surface.bin'))),
  )
}
