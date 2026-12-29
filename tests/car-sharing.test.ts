import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, InstancedMesh, Mesh, MeshStandardMaterial } from 'three'
import { createCar } from '../src/car/index.ts'

type Car = ReturnType<typeof createCar>

function part(car: Car, name: string) {
  const mesh = car.root.getObjectByName(name)
  assert(mesh instanceof Mesh)
  return mesh
}

test('Rivieras share geometry except for the number plates batched into the rival interior', () => {
  const player = createCar()
  const pilot = new Group()
  pilot.name = 'Pilot'
  player.root.add(pilot)
  const rival = createCar(0x298aca, true)
  const ghost = createCar(0x2378ff)
  assert.equal(rival.root.getObjectByName('Pilot'), undefined)
  assert.equal(ghost.root.getObjectByName('Pilot'), undefined)
  assert.equal(ghost.root.children.length, 14)
  assert.equal(rival.root.children.length, 14)
  for (const mesh of ghost.root.children) {
    assert(mesh instanceof Mesh)
    const a = part(player, mesh.name),
      b = part(rival, mesh.name)
    assert.equal(mesh.geometry, a.geometry)
    assert.equal(a.geometry === b.geometry, mesh.name !== 'Interior', mesh.name)
    assert.equal(new Set([a.material, b.material, mesh.material]).size, 3)
  }
  const interior = (car: Car) => part(car, 'Interior').geometry
  assert.equal(interior(rival), interior(createCar(undefined, true)))
  // The 2 in 1992RVR has six more quad strokes than the 1 in 1991RVR on each plate.
  assert.equal(interior(player).index!.count - interior(rival).index!.count, 2 * 36)
})

test('wheel movement, lamps, livery uniforms and ghost shader overrides stay local', () => {
  const player = createCar(),
    rival = createCar(0x298aca, true),
    ghost = createCar(0x2378ff)
  const wheels = (car: Car) =>
    ['Tyres', 'Alloys and discs', 'Calipers'].map((name) => {
      const mesh = part(car, name)
      assert(mesh instanceof InstancedMesh)
      return mesh.instanceMatrix.array.slice()
    })
  const before = wheels(player)
  rival.update(0.05, 10, 0.28, true, true, true)
  assert.deepEqual(wheels(player), before)
  assert.deepEqual(wheels(ghost), before)
  wheels(rival).forEach((matrix, i) => assert.notDeepEqual(matrix, before[i]))
  for (const name of ['Stop lamps', 'Headlamps', 'Reversing lights']) {
    assert.equal(part(player, name).material.emissiveIntensity, 0)
    assert(part(rival, name).material.emissiveIntensity > 0)
  }

  const paint = (car: Car): MeshStandardMaterial => part(car, 'Coachwork').material
  paint(ghost).onBeforeCompile = () => {}
  paint(ghost).customProgramCacheKey = () => 'rival'
  function stripe(car: Car) {
    const material = paint(car)
    assert.equal(material.customProgramCacheKey(), 'riviera-body-water')
    type Inputs = Parameters<typeof material.onBeforeCompile>
    const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' } as Inputs[0]
    material.onBeforeCompile(shader, {} as Inputs[1])
    return shader.uniforms.paintLimit
  }
  const eight = stripe(player),
    nine = stripe(rival)
  rival.setPaint(0x1875cb, true)
  assert.deepEqual([eight.value, nine.value], [0, 2])
  player.setPaint(0xff0000, true)
  assert.deepEqual([eight.value, nine.value], [1, 2])
  assert.equal(paint(rival).color.getHex(), 0x1875cb)
  assert.equal(paint(ghost).color.getHex(), 0x2378ff)
})
