import * as THREE from 'three'
import type { Streets } from '../world/town.ts'
import { Batch, canvasTexture, colorMaterial } from '../world/batch.ts'
import type { V } from '../world/batch.ts'
import { pins, practicePins, tees } from './survey.ts'

export type Builder = (b: Batch) => void
export interface Sites {
  streets: Streets
  solid(x: number, z: number, radius: number): void
  main(x: number, z: number, build: Builder): void
  close(x: number, z: number, build: Builder): void
  text(x: number, z: number, build: Builder): void
}

export function flagMaterial(time: THREE.Uniform<number>) {
  const material = colorMaterial()
  // UVs outside the standard unit square mark cloth only. A small coherent
  // breeze rolls out from the sewn sleeve along the free edge.
  material.onBeforeCompile = (shader) => {
    shader.uniforms.golfWind = time
    shader.vertexShader =
      'uniform float golfWind;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        if (uv.x >= 3.0) {
          float freeEdge = uv.x - 3.0;
          float phase = golfWind*3.4 - freeEdge*6.4 + position.x*.14 + position.z*.064;
          transformed.z += freeEdge*(.041*sin(phase) + .024*sin(phase*1.62));
          transformed.y += freeEdge*.023*sin(phase*.87);
        }
      `,
      )
  }
  return material
}

function flag(b: Batch, x: number, y: number, z: number, color: number, practice: boolean) {
  const height = practice ? 1.52 : 2.16
  // Cup liner, dark well and the alternating bands on the pin.
  b.cylinder(x, y + 0.002, z, 0.069, 0.064, 0.009, 10, 0xede7d4)
  b.cylinder(x, y + 0.011, z, 0.051, 0.051, 0.003, 10, 0x283429)
  for (let m = 0; m < 5; m++) {
    b.cylinder(x, y + m * height * 0.2, z, 0.018, 0.018, height * 0.2, 6, m % 2 ? 0x2e342f : 0xfff9eb, false)
  }
  b.cylinder(x, y + height, z, 0.027, 0.02, 0.034, 6, 0xe4cf96)
  const size = practice ? 0.72 : 1
  const cloth = (u: number, v: number): V => [
    x + (0.018 + u * 0.548) * size,
    y + height - 0.02 - (0.366 * (1 - v) + 0.068 * u + 0.027 * Math.sin(5.9 * u)) * size,
    z + (0.061 * Math.sin(u * 7.85 + v * 0.54) * Math.min(1, 3 * u) - 0.134 * u) * size,
  ]
  for (let col = 0; col < 8; col++) {
    const l = col / 8,
      r = (col + 1) / 8
    const dye = col === 0 ? 0xf7edcd : color
    const base = b.vertex(cloth(l, 0), dye, 3 + l, 0, 0.86)
    b.vertex(cloth(r, 0), dye, 3 + r, 0, 0.86)
    b.vertex(cloth(r, 1), dye, 3 + r, 1)
    b.vertex(cloth(l, 1), dye, 3 + l, 1)
    b.triangle(base, base + 1, base + 2)
    b.triangle(base, base + 2, base + 3)
  }
}

// All south-course hole plaques and the entrance share one original atlas.
// Draw no club crest or commercial artwork.
export function signMaterial() {
  const { ctx, texture } = canvasTexture(1024)
  const bg = '#143d35',
    gold = '#e6c078',
    ivory = '#f9f4df'
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, 1024, 1024)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (const [, , course, number, par] of pins) {
    if (course !== 0) continue
    const col = (number - 1) % 4,
      row = Math.floor((number - 1) / 4)
    const x = col * 256,
      y = row * 160
    ctx.fillStyle = gold
    ctx.fillRect(x + 10, y + 10, 236, 140)
    ctx.fillStyle = bg
    ctx.fillRect(x + 13, y + 13, 230, 134)
    ctx.fillStyle = gold
    ctx.font = 'bold 16px sans-serif'
    ctx.fillText('GUADALMINA   ·   SUR', x + 128, y + 36)
    ctx.fillRect(x + 30, y + 54, 196, 2)
    ctx.fillStyle = ivory
    ctx.font = 'bold 67px Georgia, serif'
    ctx.fillText(String(number), x + 74, y + 101)
    ctx.font = 'bold 27px sans-serif'
    ctx.fillText('PAR ' + par, x + 175, y + 100)
  }
  ctx.fillStyle = gold
  ctx.fillRect(17, 814, 990, 194)
  ctx.fillStyle = bg
  ctx.fillRect(22, 819, 980, 184)
  ctx.fillStyle = gold
  ctx.font = 'bold 41px Georgia, serif'
  ctx.fillText('R E A L    C L U B    D E    G O L F', 512, 867)
  ctx.fillStyle = ivory
  ctx.font = 'bold 92px Georgia, serif'
  ctx.fillText('G U A D A L M I N A', 512, 951)
  texture.name = 'Guadalmina · señalética'
  return colorMaterial(texture)
}

function board(site: Sites, x: number, z: number, ux: number, uz: number, number: number) {
  const club = number === 0
  const w = club ? 3.7 : 0.94,
    h = club ? 0.807 : 0.59
  const y = site.streets.surface(x, z) + (club ? 1.18 : 0.76)
  const at = (u: number, v: number, out: number): V => [x + u * ux - out * uz, y + v, z + u * uz + out * ux]
  const foot = club ? 1.47 : 0.339
  for (const s of [-foot, foot]) {
    const [px, , pz] = at(s, 0, -0.058)
    site.solid(px, pz, club ? 0.21 : 0.135)
  }
  site.main(x, z, (b) => {
    for (const s of [-foot, foot]) {
      const [px, , pz] = at(s, 0, -0.058)
      const w = club ? 0.146 : 0.079
      const ground = site.streets.surface(px, pz) - 0.038
      b.box(px, (y + 0.16 + ground) / 2, pz, w, y + 0.16 - ground, w, 0x534431, ux, uz)
    }
    b.box(x, y, z, w + 0.046, h + 0.046, 0.083, 0x644931, ux, uz, true)
    b.box(x, y + h * 0.5 + 0.025, z, w + 0.071, 0.031, 0.128, 0xa9824b, ux, uz)
  })
  site.text(x, z, (b) => {
    const u = club ? 0 : ((number - 1) % 4) * 0.25
    const v = club ? 800 : Math.floor((number - 1) / 4) * 160
    const height = club ? 224 : 160
    b.quad(
      at(-w * 0.5, -h * 0.5, 0.047),
      at(w * 0.5, -h * 0.5, 0.047),
      at(w * 0.5, h * 0.5, 0.047),
      at(-w * 0.5, h * 0.5, 0.047),
      0xffffff,
      (club ? 1 : 0.25) - 0.006,
      height / 1024 - 0.006,
      u + 0.003,
      1 - (v + height) / 1024 + 0.003,
    )
  })
}

export function placeCourse(site: Sites) {
  const { streets } = site
  const flags = [0xce3831, 0xf5f0da, 0xffce36]
  for (const [x, z, course, number] of pins) {
    site.main(x, z, (b) => flag(b, x, streets.surface(x, z) + 0.013, z, flags[course], false))
  }
  for (const [x, z] of practicePins) {
    site.close(x, z, (b) => flag(b, x, streets.surface(x, z) + 0.013, z, 0xffd944, true))
  }
  for (const [x, z, a, half, tee] of tees) {
    site.close(x, z, (b) => {
      const finish = [0xfff9e9, 0xf4ca31, 0xb73528][tee]
      for (const s of [-half, half]) {
        const xx = x + Math.sin(a) * s,
          zz = z - Math.cos(a) * s,
          y = streets.surface(xx, zz) + 0.01
        if ((streets.nearest(xx, zz)?.edge ?? 50) < 1.85) continue
        b.cylinder(xx, y, zz, 0.101, 0.106, 0.073, 8, finish, false)
        b.cylinder(xx, y + 0.073, zz, 0.106, 0.063, 0.049, 8, finish)
      }
    })
  }
  // Calle 19E by the clubhouse and principal tees south of the N-340.
  board(site, -1559, -1.9, 0.996, -0.089, 0)
  for (const [hole, x, z] of [
    [5, -1769, 837],
    [6, -1779, 1197],
    [7, -1710, 1747],
    [8, -1740, 1384],
    [9, -1639, 1799],
    [10, -1582.1, 1661.3],
    [11, -1442.2, 1985.1],
    [12, -1543.3, 1931.6],
    [13, -1582.2, 1620.4],
    [14, -1660.5, 1373.4],
    [15, -1764.5, 1173],
  ]) {
    const a = pins.find((pin) => pin[2] === 0 && pin[3] === hole)![7]
    board(site, x, z, -Math.sin(a), Math.cos(a), hole)
  }
}
