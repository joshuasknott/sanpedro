import * as THREE from 'three'

// Sixteen boards across U. V follows the grain and the final strip is plain
// white for the painted metal in the same draw call. All values are linear.
export function decking(): THREE.DataTexture {
  const size = 512,
    pixels = new Uint8Array(size * size * 4)
  let seed = 27
  const noise = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0
    return (seed >>> 0) / 4294967296 - 0.5
  }
  for (let i = 0; i < 16; i++) {
    const bleach = noise() * 56,
      warmth = noise() * 30
    const knot = 50 + 355 * (noise() + 0.5)
    for (let x = 0; x < 32; x++) {
      const shade = 187 + bleach + 24 * noise()
      for (let y = 0; y < size; y++) {
        const k = 4 * (size * y + i * 32 + x)
        const dx = x - 14,
          dy = y - knot
        const r = Math.sqrt(dx * dx + 0.05 * dy * dy)
        const grain = Math.sin(x * 2 + Math.sin(i + y * 0.08) * 0.43 + y * 0.02 + 5 * Math.exp(-r * r * 0.018))
        let intensity = shade + 12 * grain + 36 * noise()
        if (r < 8) intensity -= (8 - r) * (4 + 6 * Math.cos(r * 3))
        if (x === 0) intensity = 32
        if (x === 1 || x === 31) intensity *= 0.77
        if (x === 2) intensity += 29
        if ((Math.abs(x - 16) - 8) ** 2 + (Math.abs(y - 230) - 174) ** 2 <= 1.5) intensity = 58
        pixels[k] = y > 462 ? 255 : Math.min(255, intensity)
        pixels[k + 1] = y > 462 ? 255 : Math.min(255, intensity - warmth * 0.5)
        pixels[k + 2] = y > 462 ? 255 : Math.min(255, intensity - warmth)
        pixels[k + 3] = 255
      }
    }
  }
  const map = new THREE.DataTexture(pixels, size, size)
  map.name = 'Bulevar • weathered timber'
  map.wrapS = THREE.RepeatWrapping
  map.generateMipmaps = true
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.anisotropy = 1
  map.needsUpdate = true
  return map
}
