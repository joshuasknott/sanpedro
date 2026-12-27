import * as THREE from 'three'
import { random, TAU } from '../math.ts'
import { canvasTexture, colorMaterial } from '../world/batch.ts'
import type { Assets } from '../world/assets.ts'

// The same rounded aggregate occurs in the bath walls, the watchtowers and
// the later belfry. Allow the proportion of exposed rock to vary across courses.
function rubble() {
  const { ctx, texture } = canvasTexture(512)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.name = 'Guadalmina · cal y cantos rodados'
  const rand = random(1575)
  ctx.fillStyle = '#e4dcd0'
  ctx.fillRect(0, 0, 512, 512)
  const palette = [
    '#948b81',
    '#86786c',
    '#ac9885',
    '#706968',
    '#c9b6a0',
    '#a7a09a',
    '#bdac99',
    '#c2b2a1',
    '#635e58',
  ]
  for (let row = 0; row < 19; row++) {
    const step = 512 / 19
    const n = 10 + Math.floor(rand() * 7),
      span = 512 / n
    const offset = rand() * span
    for (let i = 0; i < n; i++) {
      const x = i * span + offset,
        y = (row + 0.5) * step
      const color = palette[Math.floor(rand() * palette.length)]
      const rx = span * (0.36 + rand() * 0.18),
        ry = step * (0.31 + rand() * 0.2)
      const points = Array.from({ length: 11 }, (_, k) => {
        const a = (TAU * k) / 11,
          f = 0.82 + rand() * 0.32
        return [Math.cos(a) * rx * f, Math.sin(a) * ry * f]
      })
      for (const u of [x, x > 256 ? x - 512 : x + 512]) {
        if (u < -36 || u > 548) continue
        ctx.beginPath()
        for (const [dx, dy] of points) ctx.lineTo(u + dx, y + dy)
        ctx.closePath()
        ctx.lineWidth = 2.4
        ctx.strokeStyle = '#85796c'
        ctx.stroke()
        ctx.fillStyle = color
        ctx.fill()
        ctx.beginPath()
        for (const [dx, dy] of points.slice(6, 11)) ctx.lineTo(u + dx, y + dy + 1)
        ctx.strokeStyle = 'rgba(255,248,225,.52)'
        ctx.lineWidth = 1.7
        ctx.stroke()
      }
    }
  }
  // Lime spatter, small stones in the joints and pitting.
  for (let i = 0; i < 5600; i++) {
    ctx.fillStyle = i % 4 === 0 ? 'rgba(55,41,33,.28)' : 'rgba(255,245,222,.39)'
    const s = 0.6 + rand() * rand() * 5.2
    ctx.fillRect(rand() * 512, rand() * 512, s * 1.3, s)
  }
  return colorMaterial(texture)
}

function notices() {
  const { ctx, texture } = canvasTexture(512)
  texture.name = 'Guadalmina · señalética'
  const rows = [
    ['PATRIMONIO HISTÓRICO', 'Termas de Las Bóvedas', 'SAN PEDRO ALCÁNTARA     ·     MARBELLA'],
    ['PATRIMONIO HISTÓRICO', 'Basílica de Vega del Mar', 'SAN PEDRO ALCÁNTARA     ·     MARBELLA'],
    ['GUADALMINA   /   MARBELLA', 'HOTEL GUADALMINA', 'CERRADO POR REFORMA'],
    ['ATENCIÓN', 'PROHIBIDO EL PASO', 'OBRAS   ·   SOLO PERSONAL AUTORIZADO'],
  ]
  for (const [i, [label, name, note]] of rows.entries()) {
    const y = i * 128
    ctx.fillStyle = ['#f3ead8', '#f3ead8', '#24463e', '#f7f3e9'][i]
    ctx.fillRect(0, y, 512, 128)
    ctx.fillStyle = i === 3 ? '#a52c1c' : i === 2 ? '#d9c39b' : '#255564'
    ctx.fillRect(12, y + 10, 6, 108)
    if (i === 3) {
      ctx.fillStyle = '#ffb825'
      ctx.fillRect(0, y, 512, 34)
      ctx.fillStyle = '#352417'
    }
    ctx.font = 'bold 16px sans-serif'
    ctx.fillText(label, 34, y + 29)
    if (i === 3) ctx.fillStyle = '#aa271b'
    ctx.font = i === 3 ? 'bold 39px sans-serif' : 'bold 39px Georgia, serif'
    ctx.fillText(name, 32, y + 76, 452)
    if (i === 2) ctx.fillStyle = '#fff7ca'
    ctx.font = i === 2 ? 'bold 23px sans-serif' : 'bold 17px sans-serif'
    ctx.fillText(note, 34, y + 108, 458)
  }
  const material = colorMaterial(texture)
  material.side = THREE.FrontSide
  return material
}

export function materials(assets: Assets) {
  const lime = colorMaterial(assets.textures.plaster)
  lime.color.setRGB(3.6, 3.9, 4.4)
  const veil = colorMaterial()
  veil.transparent = true
  veil.opacity = 0.46
  veil.depthWrite = false
  veil.forceSinglePass = true
  return { lime, stone: rubble(), plain: colorMaterial(), panels: notices(), veil }
}
