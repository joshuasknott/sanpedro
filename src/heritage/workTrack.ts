import { FrontSide, Mesh, Uint8BufferAttribute, type Texture } from 'three'
import { random } from '../math.ts'
import { Batch, colorMaterial } from '../world/batch.ts'
import type { Site } from './site.ts'
import { serviceAxis } from './northern.ts'

// A 512 × 256 strip below the works notice shares the existing apron material.
// A lorry's paired rear tyres leave several nearly parallel dusty tracks.
export function paintTrack(ctx: CanvasRenderingContext2D) {
  const r = random(1070057716)
  ctx.fillStyle = '#b7a993'
  ctx.fillRect(0, 768, 512, 256)
  for (let i = 0; i < 900; i++) {
    const u = r() * 512,
      v = 768 + r() * 256
    ctx.fillStyle = i % 2 ? 'rgba(255,229,185,.041)' : 'rgba(62,55,45,.038)'
    ctx.fillRect(u, v, r() * 32, 4 + r() * 58)
  }
  for (const side of [-1, 1]) {
    for (let j = 0; j < 21; j++) {
      const x = 256 + side * (43 + r() * 32) + (r() - 0.5) * 16
      const curve = (r() - 0.5) * 18
      ctx.strokeStyle = 'rgba(60,48,35,.055)'
      ctx.lineWidth = 3 + r() * 19
      ctx.beginPath()
      ctx.moveTo(x, 768)
      ctx.quadraticCurveTo(x + curve, 899, x + curve * 0.32, 1024)
      ctx.stroke()
    }
    for (let i = 0; i < 39; i++) {
      const x = 255 + side * (48 + 4 * Math.cos(i * 0.108))
      ctx.fillStyle = 'rgba(66,51,41,.13)'
      ctx.fillRect(x - 7, 768 + i * 6.6, 5, 1.7)
      ctx.fillRect(x - 1, 769 + i * 6.6, 5, 1.7)
    }
  }
  for (let i = 0; i < 12500; i++) {
    const u = r() * 512,
      v = 768 + r() * 256
    const rim = Math.abs(u - 256) / 256
    const size = 0.34 + r() ** 4 * (1.7 + 1.63 * rim)
    ctx.fillStyle = r() < 0.43 ? 'rgba(71,62,51,.22)' : 'rgba(255,244,214,.3)'
    ctx.fillRect(u, v, size, size * (0.52 + r()))
  }
}

// Keep the dirt above the old asphalt and tuck it just under the concrete
// strips. Vary the track centres, feather the two ends and wind the ruts
// west when the truck turns into the apron in front of the cabins.
export function workTrack(site: Site, texture: Texture) {
  const batch = new Batch()
  const colors: number[] = []
  const rand = random(17980)
  const n = 16
  let last: number[] = []
  for (let row = 0; row <= 66; row++) {
    const v = 4 + row
    const first = Math.max(0, 1 - row / 8)
    const lastTurn = Math.max(0, 1 - (66 - row) / 7)
    const turn = Math.max(0, (v - 51) / 19) ** 2
    const wave = (1 - Math.cos(v * 0.25)) * 0.19 + Math.sin(v * 0.11) * 0.28
    const right = Math.min(5.12 - first, 3.18 + Math.max(0, 57 - v) * 0.9 + Math.max(0, v - 64) * 0.316)
    const left = -5.12 - turn * 8
    const next: number[] = []
    for (let i = 0; i <= n; i++) {
      const t = i / n
      // The truck carries dust out onto older asphalt. The streaks
      // reach further than the undisturbed strip between the wheels.
      const tyre = Math.exp(-((Math.abs(t - 0.5) - 0.11) ** 2) * 235)
      const splay = 0.6 * Math.sin(t * 14) + 0.24 * Math.cos(t * 25)
      const u = left + (right - left) * t
      const along = v - first * (0.86 + 1.37 * tyre + splay) + lastTurn * (0.42 + 0.66 * tyre + splay)
      const p = serviceAxis(u, 0, along + (rand() - 0.5) * 0.46)
      const lip = Math.min(i, n - i)
      p[1] = site.ground(p[0], p[2]) + 0.018
      const uv = 0.02 + 0.96 * t + 0.1 * (wave + turn) * Math.sin(t * Math.PI)
      const fade = Math.max(first, lastTurn, Math.max(0, 1 - lip / 2.8))
      const dust = (1 - fade) ** (1.6 - 0.74 * tyre)
      const lum = Math.round(203 + 31 * rand() + 17 * Math.sin(u + v * 0.77))
      colors.push(lum, lum, lum, Math.round(255 * dust))
      next.push(batch.vertex(p, 0xffffff, uv, (4 + (248 * Math.abs((row % 12) - 6)) / 6) / 1024))
      if (i && row) {
        batch.triangle(last[i - 1], next[i - 1], next[i])
        batch.triangle(last[i - 1], next[i], last[i])
      }
    }
    last = next
  }

  // Only the dust blends. Keep the board and poured concrete opaque and
  // independently cullable, sharing their texture with this single sheet.
  const geometry = batch.build()
  geometry.setAttribute('color', new Uint8BufferAttribute(colors, 4, true))
  const material = colorMaterial(texture)
  material.side = FrontSide
  material.transparent = true
  material.depthWrite = false
  const mesh = new Mesh(geometry, material)
  mesh.receiveShadow = true
  return mesh
}
