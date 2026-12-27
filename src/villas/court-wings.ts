// The map baker splits each polygon with a courtyard into a main mass
// and a companion wing. Both belong to one house, with one garden.
const patios = [
  // Main and return corners in centimetres, stucco, trim, doors, shutters, roof.
  ['126030,82080', '125460,83190', 0xeeb078, 0xffdda8, 0x553c2f, 0x47483e, 0xb78864], // 4A
  ['86020,147435', '82590,147645', 0xfbf6e9, 0xe0ccae, 0x664737, 0x526054, 0xb4826b], // 5
  ['90075,119300', '86195,119110', 0xffedd9, 0xe6b897, 0x62412b, 0x52483c, 0xc19478], // 7
  ['115410,143160', '113430,141395', 0xf5dcc2, 0xe2ab83, 0x583d2f, 0x575643, 0xb16c4c], // 8
] as const

export function courtFinish(key: string) {
  const row = patios.find(([main, wing]) => main === key || wing === key)
  if (!row) return
  const [, , lime, stone, timber, shutter, clay] = row
  return { lime, stone, timber, shutter, clay }
}

export function companionWing(x: number, z: number) {
  if (x > -800 || x < -1300 || z < 800 || z > 1500) return false
  const key = Math.round(-x * 100) + ',' + Math.round(z * 100)
  return patios.some(([, wing]) => wing === key)
}
