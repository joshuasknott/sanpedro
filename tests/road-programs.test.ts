import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { WebGLLights } from 'three/src/renderers/webgl/WebGLLights.js'
import { WebGLPrograms } from 'three/src/renderers/webgl/WebGLPrograms.js'
import { prepareRoad } from '../src/view/prepare.ts'
import { WorldView } from '../src/view/scene.ts'

function preload(shadows: boolean, direct = false, fail = false) {
  const world = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera()
  const previous = new THREE.WebGLRenderTarget()
  const colour = direct ? null : new THREE.WebGLRenderTarget()
  const shadow = shadows ? new THREE.WebGLRenderTarget() : null
  const air = (world.fog = new THREE.Fog(0xd0ecff, 30, 500))
  const road = new THREE.Group()
  const surface = new THREE.MeshStandardMaterial({ map: new THREE.DataTexture(new Uint8Array(4), 1, 1) })
  const vehicle = new THREE.Mesh(new THREE.BoxGeometry(), surface)
  const people = new THREE.InstancedMesh(new THREE.BoxGeometry(), surface, 8)
  people.customDepthMaterial = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide })
  people.visible = false
  people.count = 0
  vehicle.castShadow = people.castShadow = true
  road.add(vehicle, people)
  world.add(road)

  let target: THREE.WebGLRenderTarget | null = previous
  const actions: string[] = []
  const resources = new Set<THREE.Texture | THREE.MeshDepthMaterial>()
  const renderer = {
    getRenderTarget: () => target,
    setRenderTarget: (t: THREE.WebGLRenderTarget | null) => {
      target = t
    },
    shadowMap: { enabled: shadows },
    compile(group: THREE.Group, c: THREE.Camera, main: THREE.Scene) {
      assert.equal(c, camera)
      assert.equal(main, world)
      if (!actions.length) {
        assert.equal(target, colour)
        assert.equal(main.fog, air)
        assert.equal(group.children[0], road)
        actions.push('colour')
      } else {
        assert.ok(target)
        assert.equal(target, colour ?? shadow)
        assert.equal(main.fog, null)
        const [walker, car, wall, roof] = group.children as THREE.Mesh[]
        assert.ok(walker instanceof THREE.InstancedMesh)
        assert.equal(walker.material, people.customDepthMaterial)
        assert.equal(car.geometry, vehicle.geometry)
        assert.ok(car.material instanceof THREE.MeshDepthMaterial)
        assert.equal(car.material.side, THREE.BackSide)
        for (const mesh of [wall, roof]) {
          assert.ok(mesh.material instanceof THREE.MeshDepthMaterial)
          assert.equal(mesh.material.side, THREE.DoubleSide)
          assert.equal(mesh.material.map, mesh === roof ? surface.map : null)
          assert.ok(resources.has(mesh.material))
        }
        assert.ok(resources.has(car.material))
        assert.ok(!resources.has(people.customDepthMaterial as THREE.MeshDepthMaterial))
        actions.push('shadows')
        if (fail) throw Error('GL lost')
      }
    },
    initTexture(t: THREE.Texture) {
      assert.equal(target, previous)
      assert.equal(t, surface.map)
      actions.push('texture')
    },
    info: {
      programs: [{ getUniforms: () => actions.push('uniforms') }],
    },
  } as unknown as THREE.WebGLRenderer
  const run = () => prepareRoad(renderer, camera, world, colour, [road], shadow, resources)
  if (fail) assert.throws(run, /GL lost/)
  else run()
  assert.equal(target, previous)
  assert.equal(world.fog, air)
  assert.equal(road.parent, world)
  assert.equal(people.parent, road)
  assert.equal(resources.size, shadows ? 4 : 1)
  assert.equal(people.count, 0)
  assert.equal(people.visible, false)
  return actions
}

test('a cold road prepares walker, car, wall and roof depth variants and each shared texture once', () => {
  assert.deepEqual(preload(true), ['colour', 'shadows', 'texture', 'uniforms'])
  assert.deepEqual(preload(false), ['colour', 'texture', 'uniforms'])
})

test('mobile Auto warms screen colour and offscreen shadow variants separately', () => {
  assert.deepEqual(preload(true, true), ['colour', 'shadows', 'texture', 'uniforms'])
  assert.deepEqual(preload(false, true), ['colour', 'texture', 'uniforms'])
})

test('interrupted shader setup restores the target, fog and scene hierarchy', () => {
  assert.deepEqual(preload(true, true, true), ['colour', 'shadows'])
})

test('loss during upload and repeated restores release each shared map once per context', () => {
  const scene = new THREE.Scene()
  const road = new THREE.Group()
  const map = new THREE.DataTexture(new Uint8Array(4), 1, 1)
  const alphaMap = new THREE.DataTexture(new Uint8Array(4), 1, 1)
  const material = new THREE.MeshBasicMaterial({ map, alphaMap })
  road.add(
    new THREE.Mesh(new THREE.BoxGeometry(), material),
    new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ map })),
  )
  scene.add(road)
  const images = [map.image, alphaMap.image]
  const uploads: THREE.Texture[] = []
  const releases: THREE.Texture[] = []
  const noop = () => {}
  const renderer = {
    shadowMap: { enabled: false },
    getRenderTarget: () => null,
    setRenderTarget: noop,
    compile: noop,
    info: { programs: [] },
    initTexture(texture: THREE.Texture) {
      uploads.push(texture)
      // Each new WebGLTextures manager installs its own listener.
      const release = () => {
        releases.push(texture)
        texture.removeEventListener('dispose', release)
      }
      texture.addEventListener('dispose', release)
      if (uploads.length === 1) throw Error('GL lost')
    },
  }
  let mirrorReleases = 0
  // Exercise the real warm-up guard and release path without a GL context.
  const view: WorldView = Object.assign(Object.create(WorldView.prototype), {
    scene,
    renderer,
    roadMaterials: [road],
    roadResources: new Set(),
    rig: { camera: new THREE.PerspectiveCamera(), cockpit: { mirrors: { dispose: noop } } },
    sky: { sun: new THREE.DirectionalLight(), releaseGraphics: noop },
    lens: { worldTarget: null, release: noop },
    lamps: { root: new THREE.Group() },
    paint: { release: noop },
    terrace: { release: () => mirrorReleases++ },
  })
  assert.throws(() => view.prepareRoad(), /GL lost/)
  view.releaseGraphics()
  assert.deepEqual(releases, [map])
  assert.equal(mirrorReleases, 1)
  for (let i = 0; i < 2; i++) {
    view.prepareRoad()
    view.prepareRoad()
    assert.equal(uploads.length, 3 + 2 * i)
    view.releaseGraphics()
    assert.deepEqual(releases, uploads)
    assert.equal(mirrorReleases, i + 2)
    assert.equal(map.image, images[0])
    assert.equal(alphaMap.image, images[1])
  }
})

test('desktop PCF warms the four instanced first-frame keys on the same three stock materials', () => {
  const world = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera()
  const sun = new THREE.DirectionalLight()
  const hemi = new THREE.HemisphereLight()
  sun.castShadow = true
  const lamp = new THREE.Group().add(new THREE.SpotLight())
  lamp.visible = false
  world.add(sun, hemi, lamp)
  const map = new THREE.DataTexture(new Uint8Array(4), 1, 1)
  const car = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ map }))
  car.castShadow = true
  const target = new THREE.WebGLRenderTarget()
  const shadow = new THREE.WebGLRenderTarget(2048, 2048)
  sun.shadow.map = shadow
  const keys: string[] = []
  const renderer = {
    shadowMap: { enabled: true, type: THREE.PCFShadowMap },
    state: { buffers: { depth: { getReversed: () => false } } },
    getRenderTarget: () => target,
    setRenderTarget() {},
    info: { programs: [] },
    initTexture() {},
    compile(group: THREE.Group) {
      for (const mesh of group.children) {
        if (mesh instanceof THREE.Mesh && mesh.material instanceof THREE.MeshDepthMaterial) keys.push(key(mesh))
      }
    },
  } as unknown as THREE.WebGLRenderer

  // Only evaluate Three's CPU-side key builder. No program acquisition or GL.
  const extensions = { has: () => false } as unknown as THREE.WebGLRenderer['extensions']
  const lights = new WebGLLights(extensions)
  lights.setup([sun, hemi])
  const args = [
    renderer,
    { get: () => null },
    extensions,
    { precision: 'highp' },
    null,
    { numPlanes: 0, numIntersection: 0 },
  ] as unknown as ConstructorParameters<typeof WebGLPrograms>
  const cache = new WebGLPrograms(...args)
  function key(mesh: THREE.Mesh) {
    return cache.getProgramCacheKey(
      cache.getParameters(mesh.material as THREE.Material, lights.state, [sun], world, mesh, []),
    )
  }
  const run = () => {
    keys.length = 0
    const resources = new Set<THREE.Texture | THREE.MeshDepthMaterial>()
    prepareRoad(renderer, camera, world, target, [car], shadow, resources)
    assert.equal(resources.size, 4)
    return keys.toSorted()
  }
  // Match the traced depth draws with separate geometry and texture identities.
  const geometry = new THREE.PlaneGeometry()
  const back = new THREE.MeshDepthMaterial({ side: THREE.BackSide })
  const plain = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide })
  const mapped = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, map: new THREE.Texture() })
  const stock = [back, plain, mapped].map((m) => key(new THREE.Mesh(geometry, m)))
  const paint = new THREE.InstancedMesh(geometry, plain, 8)
  paint.setColorAt(0, new THREE.Color(0x425869))
  const expected = [
    ...stock,
    key(paint),
    ...[back, plain, mapped].map((m) => key(new THREE.InstancedMesh(geometry, m, 4))),
  ]
  assert.equal(new Set(expected).size, 7)
  assert.deepEqual(run(), expected.toSorted())
  lamp.visible = true
  assert.deepEqual(run(), stock.toSorted())
  lamp.visible = false
  shadow.setSize(1536, 1536)
  assert.deepEqual(run(), stock.toSorted())
})
