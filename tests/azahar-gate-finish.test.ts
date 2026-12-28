import assert from 'node:assert/strict'
import test from 'node:test'
import { Raycaster, ShaderLib, Vector3, type WebGLRenderer } from 'three'
import { frontage, gateMaterial } from '../src/azahar/frontage.ts'
import { angle, east, south } from '../src/azahar/site.ts'
import { GardenVisit } from '../src/azahar/visit.ts'
import { Collision } from '../src/game/collision.ts'
import { Site } from '../src/heritage/site.ts'
import { loadStreets } from './fixture.ts'

const streets = loadStreets()
const visit = new GardenVisit(new Collision(streets).walls)
const site = new Site(streets, [], '135B', east, south, 54, angle)
const dusk = { value: 0 },
  rain = { value: 0 }
const material = gateMaterial(dusk, rain, visit, site)
const shader = { ...ShaderLib.phong, uniforms: {} } as Parameters<typeof material.onBeforeCompile>[0]
material.onBeforeCompile(shader, {} as WebGLRenderer)

test('gate highlights follow the five bronze and three satin courses on their different slopes', () => {
  const pitch = /float pitch\s*=\s*street\s*\?\s*([\d.]+)\s*:\s*([\d.]+)/.exec(shader.fragmentShader)
  assert.ok(pitch)
  const doors = frontage(site, visit)
  for (const [i, g] of visit.gates.entries()) {
    const leaf = doors[i].addTo(site.root, material, true)!
    const sign = i === 0 ? 1 : -1
    const end = g.point(g.length)
    const head = Math.max(site.ground(g.x, g.z), site.ground(end.x, end.z)) + (i === 0 ? 2.52 : 2.23)
    const origin = g.point(g.length * 0.42, sign * 0.4)
    const dir = new Vector3(-sign * g.dz, 0, sign * g.dx)
    const depth = (fall: number) => {
      const ray = new Raycaster(new Vector3(origin.x, head - fall, origin.z), dir)
      return ray.intersectObject(leaf)[0].distance
    }
    const step = Number(pitch[i + 1])
    for (let n = 1; n < (i === 0 ? 5 : 3); n++) {
      const joint = step * n
      // The middle of a seam exposes the backing sheet. The simulated
      // lip on the lower course should land back on the metal face.
      const gap = depth(joint)
      assert.ok(gap - depth(joint - 0.025) > 0.01)
      assert.ok(gap - depth(joint + (i === 0 ? 0.013 : 0.009)) > 0.01)
    }
  }
})

test('gate finish uses the existing Phong pass and reuses travel, dusk and rain inputs', () => {
  const { fragmentShader: source, uniforms } = shader
  assert.doesNotMatch(source, /uniform\s+sampler/)
  assert.deepEqual(Object.keys(uniforms).sort(), ['dusk', 'shower', 'travel'])
  assert.equal(uniforms.dusk, dusk)
  assert.equal(uniforms.shower, rain)
  const phong = source.indexOf('#include <lights_phong_fragment>')
  const light = source.indexOf('#include <lights_fragment_begin>')
  assert.ok(phong > 0 && light > phong)
  assert.match(source.slice(phong, light), /material\.specularShininess/)
  assert.match(source.slice(phong, light), /material\.specularStrength/)
  const travel = uniforms.travel.value
  assert.deepEqual(travel.toArray(), [0, 0])
  for (const g of visit.gates) {
    g.step(0.3, undefined, g.point(g.length / 2), 1, 1)
    assert.ok(g.offset > 0 && g.offset < g.length)
    assert.equal(uniforms.travel.value, travel)
    assert.deepEqual(travel.toArray(), [visit.east.offset, visit.west.offset])
  }
})
