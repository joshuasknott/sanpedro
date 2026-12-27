import * as THREE from 'three'
import { columns, edges } from './waves.ts'

type Span = { first: number; end: number }
const span = (): Span => ({ first: 0, end: 0 })

// A strip can touch the horizon while its dense shore is outside the picture.
// Clip nested prefixes of each strip, keeping the original visible triangles
// and their drawing order in one contiguous range between the two margins.
export function offshoreRange(g: THREE.BufferGeometry, outside: (strip: number, row: number) => boolean) {
  const source = g.index!.array.slice()
  const last = edges.length - 1,
    stride = last * 6
  const mid = edges.indexOf(820),
    near = edges.indexOf(80)
  const full = span(),
    shelf = span(),
    shore = span()
  const next = [full, shelf, shore]

  // Three binds the index after onBeforeRender. Give the rear view its
  // own margins instead of rewriting the main view's buffer twice per
  // mirror refresh. Only a second non-empty camera needs another index.
  function slot(index: THREE.BufferAttribute) {
    index.setUsage(THREE.DynamicDrawUsage)
    // The initial bufferData already uploads every pending range.
    index.onUpload(() => index.clearUpdateRanges())
    return { index, packed: [span(), span(), span()], camera: -1 }
  }
  let active = slot(g.index!)
  let spare: typeof active | undefined
  g.addEventListener('dispose', () => {
    // Three releases the attached index. Drop the other one as well so
    // it cannot survive a graphics reset through this closure.
    spare = undefined
    active.camera = -1
  })

  function scan(range: Span, row: number, first: number, end: number) {
    while (first < end && outside(first, row)) first++
    while (end > first && outside(end - 1, row)) end--
    range.first = first
    range.end = end
  }

  function restore(first: number, end: number) {
    if (first === end) return
    const { index } = active
    index.array.set(source.subarray(first * stride, end * stride), first * stride)
    index.addUpdateRange(first * stride, (end - first) * stride)
  }

  // Move rejected indices to the outside of the draw range and pack the
  // remaining offshore tails up against the untouched centre.
  function pack(first: number, end: number, split: number, hidden: number, west: boolean) {
    if (!hidden) return
    const { index } = active
    const target = index.array
    let skip = west ? first * stride : end * stride - hidden
    let keep = west ? first * stride + hidden : first * stride
    for (let i = first; i < end; i++) {
      const beyondShelf = west ? i < split : i >= split
      const cut = (beyondShelf ? mid : near) * 6
      const base = i * stride
      for (let j = 0; j < cut; j++) target[skip++] = source[base + j]
      for (let j = cut; j < stride; j++) target[keep++] = source[base + j]
    }
    index.addUpdateRange(first * stride, (end - first) * stride)
  }

  function restoreMargins() {
    const { packed, index } = active
    restore(packed[0].first, packed[2].first)
    restore(packed[2].end, packed[0].end)
    index.needsUpdate = true
  }

  return (camera: number) => {
    scan(full, last, 0, columns.length - 1)
    const { first, end } = full
    if (first === end) return g.setDrawRange(0, 0)

    if (active.camera !== camera) {
      if (active.camera !== -1) {
        const previous = active
        active = spare ?? slot(new THREE.BufferAttribute(source.slice(), 1))
        spare = previous
        g.setIndex(active.index)
      }
      active.camera = camera
    }
    const { packed } = active

    // A prefix excluded to 820 m is also excluded to 80 m, so each scan
    // resumes where the preceding one stopped. Round outwards to avoid
    // repacking on tiny camera movements.
    scan(shelf, mid, first, end)
    scan(shore, near, shelf.first, shelf.end)
    for (const range of next) {
      range.first = Math.floor(range.first / 16) * 16
      range.end = Math.min(columns.length - 1, Math.ceil(range.end / 16) * 16)
    }
    const west = ((shelf.first - full.first) * mid + (shore.first - shelf.first) * near) * 6
    const east = ((full.end - shelf.end) * mid + (shelf.end - shore.end) * near) * 6
    const count = (full.end - full.first) * stride - west - east
    // Avoid uploads for modest savings.
    if ((end - first) * stride - count < source.length / 4) {
      if (packed[0].end) {
        restoreMargins()
        for (const range of packed) range.first = range.end = 0
      }
      return g.setDrawRange(first * stride, (end - first) * stride)
    }
    for (let i = 0; i < next.length; i++) {
      if (packed[i].first === next[i].first && packed[i].end === next[i].end) continue
      restoreMargins()
      pack(full.first, shore.first, shelf.first, west, true)
      pack(shore.end, full.end, shelf.end, east, false)
      for (let j = 0; j < next.length; j++) Object.assign(packed[j], next[j])
      break
    }
    g.setDrawRange(full.first * stride + west, count)
  }
}
