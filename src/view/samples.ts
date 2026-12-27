/**
 * WebGL may round an unlisted sample count up separately for each attachment.
 * Request the same listed count for both buffers, or disable multisampling.
 */
export function commonSamples(color: ArrayLike<number> | null, depth: ArrayLike<number> | null, limit: number) {
  const supported = new Set(Array.from(depth ?? []))
  const counts = Array.from(color ?? []).filter((n) => n >= 2 && n <= limit && supported.has(n))
  counts.sort((a, b) => a - b)
  return { standard: counts[0] ?? 0, ultra: counts.find((n) => n >= 4) ?? counts[0] ?? 0 }
}
