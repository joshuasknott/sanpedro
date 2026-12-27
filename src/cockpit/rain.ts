import * as THREE from 'three'
import { Batch, clamp, mix, tau } from '../car/geometry.ts'
import type { V } from '../car/geometry.ts'
import { screenBase, wiperPivots } from './surround.ts'

// Metres across and up the raked screen, measured from the existing bonnet seal.
// A single motor gives both spindles the same eased stroke and short park dwell.
const spindle = 0.024,
  heel = 0.019,
  tip = 0.6,
  park = 0.056
const travel = 1.32,
  cycle = 1.49
const columns = 72,
  rows = 44,
  height = 0.9

// Each glass vertex records the outbound crossing time and signed distance
// inside each sector. The return crosses it at travel - outbound. This keeps
// the wipe history exact across skipped frames, with no history render target.
function crossing(x: number, h: number, pivot: number, stop: number) {
  const dx = pivot - x,
    dy = h - spindle,
    radius = Math.hypot(dx, dy)
  const angle = Math.atan2(Math.max(0, dy), dx)
  const stroke = clamp((angle - park) / (stop - park))
  const edge = Math.min(
    radius - heel,
    tip - radius,
    dy * Math.cos(park) - dx * Math.sin(park),
    dx * Math.sin(stop) - dy * Math.cos(stop),
  )
  return [(travel * Math.acos(1 - 2 * stroke)) / tau, edge]
}

function glassSurface() {
  const foot = Array.from({ length: columns + 1 }, (_, i) => screenBase(i / columns))
  const left = foot[0][0],
    width = foot[columns][0] - left
  // The bow leaves the interior mirror between the driver's eye and the glass.
  // Positive stand-off is outside, towards the bonnet.
  return (
    out: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
    i: number,
    u: number,
    h: number,
    stand: number,
  ) => {
    const col = Math.min(columns - 1, Math.floor(u * columns))
    const a = foot[col],
      b = foot[col + 1],
      t = u * columns - col
    const bow = (2 * u - 1) ** 2
    out.setXYZ(
      i,
      left + u * width,
      mix(a[1], b[1], t) + h * (0.84 - 0.14 * h) + stand * 0.68,
      mix(a[2], b[2], t) + h * (0.555 + 0.156 * h - 0.083 * bow) - stand * 0.73,
    )
  }
}

// A conventional framed blade. Two articulated claws support the rubber,
// with a spring arm, saddle, pins and a capped drive shaft above them.
function blade() {
  const b = new Batch(),
    mid = (tip + heel) / 2
  const rubber = 0x090b0d,
    steel = 0x1b1e22,
    pin = 0x565960
  b.tube((t) => [mix(heel, tip, t), 0, 0.004], 20, 0.0045, rubber, 6)
  b.tube((t) => [mix(heel, tip, t), 0, 0.01], 20, 0.0047, steel, 6)
  b.tube((t) => [mix(heel, tip, t), 0.004, 0.009], 20, 0.001, pin)
  for (const side of [-1, 1]) {
    const joint = mid + side * 0.147
    b.tube((t) => [joint + (t - 0.5) * 0.26, 0, 0.011 + 0.01 * Math.sin(Math.PI * t)], 8, 0.0035, steel)
    b.tube((t) => [mix(mid, joint, t), 0, 0.031 - 0.01 * t * t], 6, 0.004, steel)
    b.oval([joint, 0, 0.021], [0.006, 0.007, 0.005], rubber, 0.6, 6, 4)
    b.tube((t) => [joint, 0.015 * (t - 0.5), 0.021], 1, 0.0025, pin, 6)
  }
  b.oval([0, 0, 0.009], [0.019, 0.019, 0.015], rubber, 0.5, 10, 4)
  b.oval([0, 0, 0.024], [0.012, 0.012, 0.008], steel, 0.55, 8, 4)
  const arm = (t: number): V => [
    mid * t,
    -0.022 * Math.sin(Math.PI * t),
    0.021 + 0.018 * t + 0.011 * Math.sin(Math.PI * t),
  ]
  b.tube((t) => arm(t * 0.37), 5, 0.01, steel, 6)
  b.tube((t) => arm(0.34 + t * 0.66), 8, 0.0056, 0x111317, 5)
  b.oval(arm(0.36), [0.012, 0.012, 0.01], 0x292c30, 0.6, 8, 4)
  b.oval([mid, 0, 0.035], [0.021, 0.011, 0.011], rubber, 0.5, 8, 4)
  b.tube((t) => [mid, 0.024 * (t - 0.5), 0.035], 1, 0.004, pin, 8)
  return b.build()
}

// Droplets are shaded in glass coordinates. The dark meniscus, inverted
// sky reflection and pin light leave the driving image visible through them.
const vertexShader = `
  attribute vec4 wipe;
  varying vec4 passes;
  varying vec2 pane;
  void main() {
    pane = uv;
    passes = wipe;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`
const fragmentShader = `
  uniform float seconds, phase, previous, travel, wind, detail, night;
  varying vec4 passes;
  varying vec2 pane;

  float age(vec2 sector) {
    float back = travel - sector.x;
    float t = phase < sector.x ? phase + previous + sector.x :
              phase < back ? phase - sector.x : phase - back;
    return mix(2., t, smoothstep(-.002, .002, sector.y));
  }

  vec3 hash(vec3 key) {
    vec3 p = fract(key * vec3(.1031,.1030,.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.xxy + p.yzz) * p.zyx);
  }

  vec2 beads(vec2 p, float pitch, bool running, float wet, float pixel) {
    vec2 grid = p / (pitch * vec2(1., running ? 2.6 : 1.));
    vec2 cell = floor(grid);
    float seed = hash(vec3(cell, pitch)).x;
    float life = seconds * (.26 + .42 * seed) + seed * 83.;
    vec3 r = hash(vec3(cell, floor(life)));
    float t = fract(life);
    float fill = smoothstep(.01, .11, wet - .94 * seed);
    float fade = smoothstep(0., .055, t) * (1.-smoothstep(.8, 1., t)) * fill;
    vec2 d = fract(grid) - .5 - (r.xy - .5) * (running ? .46 : .65);
    float radius = .045 + .104 * r.z * r.z;
    float tail = 0.;
    if (running) {
      float fall = t * t * .71;
      d.y = (fract(grid.y) - .85 + fall) * 2.6;
      d.x += .036 * sin(11. * grid.y + r.y * 40.) + (.85 - fract(grid.y)) * .12 * wind;
      radius = .06 + .045 * r.z;
      tail = (1.-smoothstep(.006, .026, abs(d.x))) * smoothstep(.01, .09, d.y)
           * (1.-smoothstep(.02, .04 + min(.86, 2.6 * fall), d.y));
      d.y *= .72;
    }
    d /= radius;
    float edge = min(.95, pixel / (pitch * radius));
    float rr = dot(d,d);
    float cover = 1. - smoothstep(1.-edge, 1.+edge, rr);
    float glint = max(0., 1. - 6. * dot(d+vec2(.33,-.47),d+vec2(.33,-.47)));
    float sky = (1.-smoothstep(-.65,-.09,d.y)) * (1.-smoothstep(.56,1.,rr));
    float shine = sky * .82 + glint * 1.65;
    float opacity = cover * (.14 + .24 * min(1.,rr) + .21 * shine) + tail * .15;
    return vec2(shine + tail * .39, opacity * fade * min(1., 1.8 * pitch * radius / pixel));
  }

  void main() {
    float since = min(age(passes.xy), age(passes.zw));
    float wet = since * (.96 + .46 * wind);
    float pixel = max(fwidth(pane.x),fwidth(pane.y));
    vec2 p = mat2(.96,.28,-.28,.96) * pane;
    vec2 water = beads(p, .024, false, wet, pixel);
    vec2 drip = beads(pane, .057, true, wet * .73, pixel);
    if (drip.y > water.y) water = drip;
    if (detail > .5) {
      vec2 mist = beads(p.yx, .011, false, wet, pixel);
      mist.y *= .69;
      if (mist.y > water.y) water = mist;
    }
    vec3 light = mix(vec3(.94,1.08,1.23),vec3(.28,.48,.78),night);
    gl_FragColor = vec4(vec3(.007,.014,.022) + light * water.x, water.y);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export function createWindscreen(root: THREE.Group, parked: (visible: boolean) => void) {
  const group = new THREE.Group()
  group.name = 'Riviera · wet windscreen'
  group.visible = false
  root.add(group)

  const point = glassSurface()
  const pivots = wiperPivots.map((u) => screenBase(u)[0])
  const stops = [1.67, 1.592]
  const glass = new THREE.PlaneGeometry(1, 1, columns, rows)
  const pos = glass.getAttribute('position'),
    uv = glass.getAttribute('uv')
  const wipe = new THREE.BufferAttribute(new Float32Array(pos.count * 4), 4)
  for (let i = 0; i < pos.count; i++) {
    const h = height * uv.getY(i)
    point(pos, i, uv.getX(i), h, 0)
    const x = pos.getX(i)
    uv.setXY(i, x, h)
    const a = crossing(x, h, pivots[0], stops[0]),
      b = crossing(x, h, pivots[1], stops[1])
    wipe.setXYZW(i, a[0], a[1], b[0], b[1])
  }
  glass.setAttribute('wipe', wipe)
  const uniforms = {
    seconds: { value: 0 },
    phase: { value: 0 },
    previous: { value: 0 },
    travel: { value: travel },
    wind: { value: 0 },
    night: { value: 0 },
    detail: { value: 0 },
  }
  const glassMaterial = new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
  })
  const pane = new THREE.Mesh(glass, glassMaterial)
  pane.name = 'Windscreen · rain'
  pane.renderOrder = 7 // The exterior shower draws at 6.
  group.add(pane)

  const metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.39, metalness: 0.27 })
  const first = blade(),
    local = first.getAttribute('position').clone()
  const arms = [first, first.clone()].map((geometry, i) => {
    for (const name of ['position', 'normal']) {
      const attribute = geometry.getAttribute(name)
      if (attribute instanceof THREE.BufferAttribute) attribute.setUsage(THREE.DynamicDrawUsage)
    }
    const mesh = new THREE.Mesh(geometry, metal)
    mesh.name = i ? 'Passenger wiper' : 'Driver wiper'
    mesh.frustumCulled = false
    group.add(mesh)
    return geometry
  })
  const left = screenBase(0)[0],
    width = screenBase(1)[0] - left
  let last = 0,
    start = 0,
    priorStroke = -1

  function sweep(stroke: number) {
    if (stroke === priorStroke) return
    priorStroke = stroke
    for (let j = 0; j < arms.length; j++) {
      const angle = mix(park, stops[j], stroke),
        s = Math.sin(angle),
        c = Math.cos(angle)
      const geometry = arms[j],
        out = geometry.getAttribute('position')
      for (let i = 0; i < local.count; i++) {
        const x = pivots[j] - c * local.getX(i) + s * local.getY(i)
        const h = spindle + s * local.getX(i) + c * local.getY(i)
        point(out, i, (x - left) / width, h, local.getZ(i))
      }
      out.needsUpdate = true
      geometry.computeVertexNormals()
    }
  }

  return (enabled: boolean, clock: number, speed: number, night: boolean, quality: number) => {
    if (enabled !== group.visible) {
      group.visible = enabled
      parked(!enabled)
      start = clock
    }
    if (!enabled) return
    if (clock < last) start = clock
    last = clock
    const elapsed = clock - start,
      phase = elapsed % cycle
    sweep(0.5 - 0.5 * Math.cos(tau * Math.min(1, phase / travel)))
    uniforms.seconds.value = elapsed
    uniforms.phase.value = phase
    uniforms.previous.value = elapsed < cycle ? 2 : cycle - travel
    uniforms.wind.value = clamp(Math.abs(speed) / 36)
    uniforms.night.value = night ? 1 : 0
    uniforms.detail.value = quality >= 2 ? 1 : 0
  }
}
