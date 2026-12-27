export const reliefFile = 'relief-1.bin'
const townSize = 641 * 621
const regionSize = 297 * 277
const rounds = 46,
  spokes = 450

export async function loadRawRelief(read: (name: string) => ArrayBuffer | Promise<ArrayBuffer>) {
  const [town, area, mountains] = await Promise.all([read('altitude.bin'), read('region.bin'), read('sierra.bin')])
  const altitude = new Int16Array(town)
  const region = new Uint16Array(area)
  const full = new Uint16Array(mountains)
  if (altitude.length !== townSize || region.length !== regionSize || full.length !== 92 * 900)
    throw Error('Invalid relief dimensions')

  // Keep exactly the polar samples used by mountainGeometry, in vertex order.
  const sierra = new Uint16Array(rounds * spokes)
  for (let j = 0; j < rounds; j++) {
    const ring = Math.round((j * 91) / (rounds - 1))
    for (let i = 0; i < spokes; i++) sierra[j * spokes + i] = full[ring * 900 + i * 2]
  }
  return { altitude, region, sierra }
}

export function decodeRelief(buffer: ArrayBuffer) {
  if (buffer.byteLength !== 2 * (townSize + regionSize + rounds * spokes)) throw Error('Invalid relief length')
  // Undo both differences in place. The 16-bit stores wrap even across sea level.
  const words = new Uint16Array(buffer)
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 1; i < words.length; i++) words[i] += words[i - 1]
  }
  return {
    altitude: new Int16Array(buffer, 0, townSize),
    region: words.subarray(townSize, townSize + regionSize),
    sierra: words.subarray(townSize + regionSize),
  }
}
