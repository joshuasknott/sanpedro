import { DataTexture, DoubleSide, Group, MeshPhysicalMaterial, MeshStandardMaterial } from 'three'
import { fitLivery } from './livery.ts'
import { shell } from './body.ts'
import { greenhouse } from './cabin.ts'
import { furniture } from './details.ts'
import { Coachwork, mount } from './geometry.ts'
import { frontSection } from './front.ts'
import { registration, tailSection } from './rear.ts'
import { wheelGeometry, wheels } from './wheels.ts'

function buildGeometry() {
  const body = new Coachwork()
  shell(body)
  greenhouse(body)
  tailSection(body)
  frontSection(body)
  furniture(body)

  // Keep each registration in the existing Interior draw call.
  const rivalCabin = body.cabin.clone()
  registration(body.cabin, false)
  registration(rivalCabin, true)
  return {
    paint: body.paint.build(true),
    trim: body.trim.build(),
    alloy: body.alloy.build(),
    cabin: body.cabin.build(),
    rivalCabin: rivalCabin.build(),
    glass: body.glass.build(),
    covers: body.covers.build(),
    optics: body.optics.build(),
    head: body.head.build(),
    tail: body.tail.build(),
    brake: body.brake.build(),
    reverse: body.reverse.build(),
    wheels: wheelGeometry(),
  }
}

// Shared for the lifetime of the game. Each rig owns its meshes and materials.
let shared: ReturnType<typeof buildGeometry> | undefined

/** A 4.4 m coupe. Local forward is -Z, the road plane is Y=0. */
export function createCar(paint = 0xb30919, rival = false) {
  const geometry = (shared ??= buildGeometry())
  const root = new Group()
  root.name = 'Riviera'
  const enamel = new MeshPhysicalMaterial({
    color: paint,
    vertexColors: true,
    metalness: 0.51,
    roughness: 0.25,
    clearcoat: 0.95,
    clearcoatRoughness: 0.105,
  })
  const stripes = fitLivery(enamel, false, rival)
  const standard = (roughness: number, metalness = 0) =>
    new MeshStandardMaterial({
      vertexColors: true,
      roughness,
      metalness,
    })
  const windows = new MeshStandardMaterial({
    color: 0x38505e,
    transparent: true,
    opacity: 0.57,
    vertexColors: true,
    roughness: 0.088,
    metalness: 0.21,
    envMapIntensity: 1.45,
    side: DoubleSide,
    depthWrite: false,
    forceSinglePass: true,
  })
  const head = standard(0.18, 0.36),
    tail = standard(0.21, 0.22)
  const brake = standard(0.17, 0.25),
    reverse = standard(0.21, 0.26)
  head.emissive.setHex(0xfff3d3)
  tail.emissive.setHex(0xff1005)
  brake.emissive.setHex(0xff0000)
  brake.toneMapped = tail.toneMapped = false
  reverse.emissive.setHex(0xfff2d9)
  mount(root, geometry.paint, enamel, 'Coachwork')
  mount(root, geometry.trim, standard(0.53, 0.12), 'Seals and trim')
  mount(root, geometry.alloy, standard(0.225, 0.76), 'Brightwork')
  mount(root, rival ? geometry.rivalCabin : geometry.cabin, standard(0.76), 'Interior')
  mount(root, geometry.glass, windows, 'Glazing').renderOrder = 1
  mount(
    root,
    geometry.covers,
    new MeshStandardMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.23,
      roughness: 0.095,
      metalness: 0.25,
      depthWrite: false,
    }),
    'Lamp covers',
  ).renderOrder = 2
  // With clamped sampling, only a lens whose signed U matches the pulse
  // samples white. Each rig has its own transform on this two-pixel mask.
  const optics = standard(0.14, 0.28)
  const mask = new DataTexture(new Uint8Array([0, 0, 0, 255, 255, 255, 255, 255]), 2, 1)
  mask.needsUpdate = true
  optics.emissiveMap = mask
  optics.emissive.setHex(0xff8709)
  optics.emissiveIntensity = 3.4
  mount(root, geometry.optics, optics, 'Reflectors')
  mount(root, geometry.head, head, 'Headlamps')
  mount(root, geometry.tail, tail, 'Position lamps')
  mount(root, geometry.brake, brake, 'Stop lamps')
  mount(root, geometry.reverse, reverse, 'Reversing lights')
  const roll = wheels(root, geometry.wheels)

  function update(
    dt: number,
    speedMps: number,
    steerRadians: number,
    braking: boolean,
    headlights: boolean,
    reversing = false,
    signal = 0,
    travel?: readonly number[],
  ) {
    roll(dt * speedMps, steerRadians, travel)
    mask.repeat.x = signal
    head.emissiveIntensity = headlights ? 3.6 : 0
    tail.emissiveIntensity = headlights ? 0.81 : 0.25
    brake.emissiveIntensity = braking ? 0.95 : 0
    reverse.emissiveIntensity = reversing ? 2.2 : 0
  }
  update(0, 0, 0, false, false)
  return {
    root,
    enamel,
    windows,
    update,
    setPaint: (hex: number, style = false) => {
      enamel.color.setHex(hex)
      stripes(style)
    },
  }
}
