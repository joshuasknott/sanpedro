import type { Mesh } from 'three'

// Keep the waterfront wings in build order, then run south to north from
// the entrance in 4 m bands. Each pass can trim the far end behind the eye.
// A face crossing a boundary stays with its southernmost corner.
export function orderHotelWorks(mesh: Mesh | undefined, east = Infinity) {
  if (!mesh) return
  const { geometry } = mesh
  const index = geometry.index!.array
  const positions = geometry.attributes.position.array
  const bands = new Uint16Array(index.length / 3)
  const offsets: number[] = []
  let first = index.length
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i] * 3,
      b = index[i + 1] * 3,
      c = index[i + 2] * 3
    const z = Math.max(positions[a + 2], positions[b + 2], positions[c + 2])
    if (z >= -40 || Math.max(positions[a], positions[b], positions[c]) > east) continue
    const band = Math.ceil((-40 - z) / 4)
    if (first === index.length) first = i
    bands[i / 3] = band
    offsets[band] = (offsets[band] ?? 0) + 3
  }
  if (first === index.length) return

  // The prefix before the first northern face is already in place. Scatter
  // the rest stably after normal generation, before creating visibility boxes.
  offsets[0] = first
  let end = index.length
  for (let band = offsets.length - 1; band > 0; band--) {
    end -= offsets[band] ?? 0
    offsets[band] = end
  }
  const source = index.slice(first)
  for (let i = 0; i < source.length; i += 3) {
    const band = bands[(first + i) / 3]
    const j = offsets[band]
    index[j] = source[i]
    index[j + 1] = source[i + 1]
    index[j + 2] = source[i + 2]
    offsets[band] += 3
  }
}
