import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { Batch } from '../src/world/batch.ts'
import { assembleTrim, buildingStream } from '../src/world/buildingStream.ts'

function fixture() {
  const events: string[] = []
  const chunks = buildingStream<string>(10, function* (group, [name], slice) {
    events.push((slice ? 'start ' : 'cold ') + name)
    const geometry = new THREE.BufferGeometry()
    geometry.addEventListener('dispose', () => events.push('dispose ' + name))
    group.add(new THREE.Mesh(geometry))
    group.name = name
    if (slice) yield
    events.push('end ' + name)
  })
  // Insert in reverse travel order. Cell centres are at 55, 35 and 5.
  chunks.add(55, 5, 'far')
  chunks.add(35, 5, 'near')
  chunks.add(5, 5, 'origin')
  const draw = (x: number, range = 5) => {
    chunks.update(x, 5, range)
    return chunks.root.children.filter((g) => g.visible).map((g) => g.name)
  }
  return { events, chunks, draw }
}

test('predict the first crossing and keep prepared buildings detached until visible', () => {
  const { events, chunks, draw } = fixture()
  assert.deepEqual(draw(5), ['origin'])
  draw(5)
  assert.deepEqual(events, ['cold origin', 'end origin'])
  draw(10)
  assert.equal(events.at(-1), 'start near')
  draw(11)
  assert.equal(events.at(-1), 'end near')
  assert.equal(chunks.root.children.length, 1)
  assert.deepEqual(draw(22.92), [])
  assert.deepEqual(draw(22.93), ['near'])
  assert.deepEqual(events.slice(4), ['start far'])
})

test('teleports and range changes drain a partial cell and build all missing cells immediately', () => {
  for (const [x, range] of [
    [45, 5],
    [11, 38],
  ]) {
    const { events, draw } = fixture()
    draw(5)
    draw(10)
    assert.equal(events.at(-1), 'start near')
    assert.deepEqual(draw(x, range), x === 45 ? ['far', 'near'] : ['origin', 'far', 'near'])
    assert.deepEqual(events.slice(3), ['cold far', 'end far', 'end near'])
  }
})

test('abandon a distant partial cell and recycle visible groups only after the reversal window', () => {
  const { draw, events, chunks } = fixture()
  draw(5)
  draw(10)
  draw(-100)
  assert.equal(events.at(-1), 'dispose near')
  assert.deepEqual(draw(5), ['origin'])
  assert.equal(events.filter((e) => e === 'cold origin').length, 1)
  for (let i = 0; i < 90; i++) draw(-100)
  assert.equal(chunks.root.children.length, 1)
  draw(-100)
  assert.equal(chunks.root.children.length, 0)
  assert.equal(events.at(-1), 'dispose origin')
})

test('unused predictions expire even when the view stops outside the cell', () => {
  const { draw, events } = fixture()
  draw(5)
  draw(10)
  draw(11)
  for (let i = 0; i < 91; i++) draw(11)
  assert.equal(events.at(-1), 'dispose near')
  assert.deepEqual(draw(35), ['near'])
  assert.deepEqual(events.slice(-2), ['cold near', 'end near'])
})

function retainedBytes(g: THREE.BufferGeometry) {
  const buffers = new Set([g.index!, ...Object.values(g.attributes)].map((a) => a.array.buffer))
  return [...buffers].reduce((sum, buffer) => sum + buffer.byteLength, 0)
}

function compareTrim(material: THREE.Material, pieces: number, bytesPerVertex: number, light = 1, tail = true) {
  const all = new Batch(),
    piece = new Batch(),
    runs: THREE.BufferGeometry[] = []
  for (let i = 0; i < pieces; i++) {
    for (const batch of [all, piece]) {
      batch.box(i, 7, -2, 1, 3, 2, 0xb67637)
      batch.cylinder(i, 1, 0, 0.2, 0.1, 0.5, 6, 0x812341)
      // Non-planar quad, dark colours and shader coordinates outside the atlas.
      batch.quad(
        [i, 0, 0],
        [i + 4, 0, 0],
        [i + 1, 2, -1],
        [i, 1, 3],
        0x0102ff,
        3.5,
        0.75,
        2048,
        -11,
        0.37,
        i === pieces - 1 ? light : 1,
      )
    }
    if (piece.count >= 1500) runs.push(piece.build())
  }
  if (!tail && piece.count) runs.push(piece.build())
  const group = new THREE.Group()
  assembleTrim(group, material, piece, runs)
  const mesh = group.children[0] as THREE.Mesh
  assert.equal(group.children.length, 1)
  assert.equal(mesh.material, material)
  assert.ok(mesh.castShadow && mesh.receiveShadow)
  assert.equal(piece.count, 0)

  const expected = all.addTo(new THREE.Group(), material, true)!.geometry
  const actual = mesh.geometry
  assert.deepEqual(actual.index!.array, expected.index!.array)
  assert.deepEqual(actual.boundingSphere, expected.boundingSphere)
  assert.deepEqual(Object.keys(actual.attributes), Object.keys(expected.attributes))
  for (const [key, attr] of Object.entries(expected.attributes)) {
    const merged = actual.attributes[key]
    assert.equal(merged.itemSize, attr.itemSize)
    assert.equal(merged.normalized, attr.normalized)
    assert.deepEqual(merged.array, attr.array)
  }
  assert.equal(retainedBytes(actual), retainedBytes(expected))
  assert.equal(
    retainedBytes(actual),
    actual.attributes.position.count * bytesPerVertex + actual.index!.array.byteLength,
  )
  return actual
}

test('predicted trim matches cold geometry across single runs, tails and 32-bit indices', () => {
  const material = new THREE.MeshLambertMaterial()
  compareTrim(material, 1, 24, 1, false)
  compareTrim(material, 85, 24)
  const large = compareTrim(material, 1000, 24, 1, false)
  assert.ok(large.index!.array instanceof Uint32Array)
})

test('joined trim preserves shader UVs and raw custom material attributes', () => {
  const street = new THREE.MeshLambertMaterial()
  street.onBeforeCompile = () => {}
  compareTrim(street, 85, 32)
  compareTrim(new THREE.MeshBasicMaterial({ map: new THREE.Texture() }), 85, 32)
  compareTrim(new THREE.ShaderMaterial(), 85, 44)
})

test('a late out-of-range channel preserves every trim colour, even when Float32 rounds it to one', () => {
  for (const light of [1.125, -0.25, NaN, Infinity, 1 + Number.EPSILON]) {
    compareTrim(new THREE.MeshBasicMaterial(), 85, 30, light)
  }
})

test('edits to a raw run survive assembly without clamping or repacking its source', () => {
  const batch = new Batch()
  batch.box(0, 0, 0, 1, 1, 1, 0x804020)
  const run = batch.build()
  run.attributes.color.setX(1, 1.25)
  run.attributes.uv.setY(1, -17)
  const group = new THREE.Group()
  assembleTrim(group, new THREE.MeshLambertMaterial(), batch, [run])
  assembleTrim(group, new THREE.ShaderMaterial(), batch, [run])
  const [lit, custom] = group.children as THREE.Mesh[]
  assert.equal(lit.geometry.attributes.color.getX(1), 1.25)
  assert.ok(lit.geometry.attributes.normal.normalized)
  assert.ok(!lit.geometry.hasAttribute('uv'))
  assert.ok(custom.geometry.attributes.normal.array instanceof Float32Array)
  assert.equal(custom.geometry.attributes.uv.getY(1), -17)
})
