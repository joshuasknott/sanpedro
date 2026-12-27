import * as THREE from 'three'
import { random } from '../math.ts'
import { canvasTexture } from './batch.ts'
import { opening, interiorMask } from './windows.ts'
import { finishFragment, finishVertex } from '../villas/finish.ts'

const shops = [
  ['PANADERÍA', '#842c21'],
  ['CAFÉ LUNA', '#154842'],
  ['LIBRERÍA', '#285574'],
  ['FARMACIA', '#16705c'],
  ['HELADOS', '#c45542'],
  ['LA PLAZA', '#ae6331'],
  ['MERCADO', '#35482c'],
  ['LA BRISA', '#443a45'],
  ['MARINA', '#235788'],
  ['FINCA SUR', '#645343'],
  ['ÓPTICA', '#38666a'],
  ['ARENA', '#563a29'],
]
const shutters = ['#3f594b', '#426579', '#e9e4d8', '#846551', '#798d92', '#e7dfce', '#394a48', '#f7f4e7']

// Each panel is a single bay. Keeping the reveals and furniture in a procedural
// atlas leaves the geometry budget for projecting balconies and street detail.
function panels() {
  const { ctx: c, texture } = canvasTexture(2048)
  texture.anisotropy = 2
  const rand = random(838)
  const wear = random(9491)
  const rect = (x: number, y: number, w: number, h: number, fill: string) => {
    c.fillStyle = fill
    c.fillRect(x, y, w, h)
  }

  for (let id = 0; id < 36; id++) {
    c.save()
    c.translate(((id % 6) * 2048) / 6, (Math.floor(id / 6) * 2048) / 6)
    c.scale(2048 / (6 * 320), 2048 / (6 * 320))
    c.beginPath()
    c.rect(0, 0, 320, 320)
    c.clip()
    const { shop, door, french, side, w, h, left, y, stop } = opening(id)
    const frame = id % 5 === 4 ? '#634739' : id % 3 === 1 ? '#3c4949' : '#ece9df'
    rect(0, 0, 320, 320, '#fbfaf8')
    // On a continuous limewashed wall only an actual ledge casts a band.
    // Leave a shaded lintel and kick plate on street entrances and shops.
    if (door || shop) {
      const shade = c.createLinearGradient(0, 0, 0, 36)
      shade.addColorStop(0, 'rgba(66,45,28,.25)')
      shade.addColorStop(1, 'rgba(109,87,62,0)')
      c.fillStyle = shade
      c.fillRect(0, 0, 320, 36)
      rect(0, 1, 320, 2, 'rgba(74,68,56,.11)')
      if (id % 3 === 0) {
        rect(0, 304, 320, 10, '#efedea')
        rect(0, 314, 320, 6, '#d6d2ca')
      }
    }
    if (shop) {
      const [sign, ink] = shops[id - 24]
      rect(8, 29, 304, 59, ink)
      rect(8, 88, 304, 8, '#797367')
      c.fillStyle = '#fff8df'
      c.textAlign = 'center'
      c.font = 'bold 30px sans-serif'
      c.fillText(sign, 160, 69, 270)
    }
    if (door) rect(0, 244, 320, 76, '#bcb8aa')
    // Fine dirt at the render/frame joint and the shaded inner returns.
    rect(left - 11, y - 9, w + 22, h + 19, '#d5cec2')
    rect(left - 9, y - 8, w + 18, h + 16, '#bdb6a9')
    rect(left - 7, y - 6, w + 14, h + 11, '#edeae3')
    rect(left - 2, y - 2, w + 4, h + 4, '#4a443e')
    const glass = c.createLinearGradient(0, y, 0, y + h)
    glass.addColorStop(0, '#182026')
    glass.addColorStop(0.15, id % 4 < 2 ? '#485659' : '#394749')
    glass.addColorStop(0.6, '#333839')
    glass.addColorStop(1, '#191d20')
    c.fillStyle = glass
    c.fillRect(left, y, w, h)
    c.save()
    c.beginPath()
    c.rect(left, y, w, h)
    c.clip()
    for (let i = 0; i < 9; i++) {
      const x = left + w * rand(),
        top = y + h * (0.35 + rand() * 0.44)
      rect(x, top, w * (0.07 + rand() * 0.18), h, i % 2 ? 'rgba(12,16,17,.4)' : 'rgba(219,211,187,.10)')
    }
    if (id % 3 && !door && !shop) {
      for (let i = 0; i < w; i++) {
        if (i > w / 3 && i < (2 * w) / 3) continue
        const x = left + i
        const fold = 0.43 + 0.117 * Math.sin(x * 0.69) + 0.061 * Math.sin(x * 0.28 + id)
        rect(x, y, 1.1, h - 5, 'rgba(232,222,201,' + (fold + 0.05 * rand()) + ')')
      }
    }
    if (shop) {
      for (let i = 0; i < 8; i++) {
        rect(left + 1, y + 60 + i * 21, w * 0.38, 3, '#6a6458')
        for (let j = 0; j < 6; j++)
          rect(left + j * 16, y + 51 + i * 21, 14, 9, 'rgba(233,181,119,' + rand() * 0.32 + ')')
      }
      for (let i = 0; i < 4; i++) rect(left + 26 + i * 72, y + 17, 26, 5, '#efd098')
    }
    if (door && id % 2 === 0) {
      rect(left, y, w, h, '#5d4430')
      for (let i = 0; i < 10; i++) rect(left + i * 13, y, 2, h, '#453224')
      rect(left + 12, y + 12, w - 24, 57, '#272c2d')
    }
    c.restore()
    // Reserve atlas alpha for the reflection mask. Keep some alpha so
    // the canvas retains the interior colour. Paint all opaque joinery,
    // blinds, handles and railings over this, restoring their full alpha.
    c.save()
    c.globalCompositeOperation = 'destination-out'
    if (door && id % 2 === 0) rect(left + 12, y + 12, w - 24, 57, 'rgba(0,0,0,.7)')
    else rect(left, y, w, h, 'rgba(0,0,0,.7)')
    c.restore()
    for (let j = 0; j <= (shop ? 3 : 2); j++) rect(left - 2 + (j * w) / (shop ? 3 : 2), y, 5, h, frame)
    rect(left, y, w, 6, frame)
    rect(left, y + h - 5, w, 5, frame)
    if (door || shop) rect(left, y + 44, w, 4, frame)
    if (stop) {
      for (let t = 5; t < stop; t += 6) {
        rect(left + 3, y + t - 4, w - 6, 5, '#c9c4b9')
        rect(left + 3, y + t + 1, w - 6, 1, '#959492')
      }
    }
    if (side) {
      for (const x of [left - w / 2 - 5, left + w + 5]) {
        rect(x + 4, y + 4, w / 2, h, '#b8ad9c')
        rect(x, y, w / 2, h, shutters[id % shutters.length])
        for (let i = 0; i < h - 10; i += 6) rect(x + 5, y + 5 + i, w / 2 - 10, 2, 'rgba(0,0,0,.24)')
      }
    }
    const lintel = c.createLinearGradient(0, y, 0, y + 26)
    lintel.addColorStop(0, 'rgba(14,13,13,.59)')
    lintel.addColorStop(0.4, 'rgba(19,17,14,.24)')
    lintel.addColorStop(1, 'rgba(19,17,14,0)')
    c.fillStyle = lintel
    c.fillRect(left, y, w, 26)
    for (const edge of [left, left + w]) {
      const direction = edge === left ? 1 : -1
      const jamb = c.createLinearGradient(edge, 0, edge + direction * 11, 0)
      jamb.addColorStop(0, 'rgba(15,14,13,.48)')
      jamb.addColorStop(1, 'rgba(15,14,13,0)')
      c.fillStyle = jamb
      c.fillRect(edge, y, direction * 11, h)
    }
    if (!shop && !door) {
      const sill = y + h + 13
      const under = c.createLinearGradient(0, sill, 0, sill + 19)
      under.addColorStop(0, 'rgba(44,33,22,.39)')
      under.addColorStop(1, 'rgba(69,55,36,0)')
      c.fillStyle = under
      c.fillRect(left - 10, sill, w + 20, 19)
      for (const corner of [left - 7, left + w + 7]) {
        for (let j = 0; j < 6; j++) {
          const run = 7 + wear() * 34
          const drip = c.createLinearGradient(0, sill, 0, sill + run)
          drip.addColorStop(0, 'rgba(89,74,46,.084)')
          drip.addColorStop(1, 'rgba(89,74,46,0)')
          c.fillStyle = drip
          c.fillRect(corner - 4 + wear() * 8, sill, 1 + 3 * wear(), run)
        }
      }
      rect(left - 10, y + h + 5, w + 20, 8, '#e2dfd8')
      rect(left - 10, sill - 2, w + 20, 2, '#b4ab9b')
      rect(left - 10, sill - 8, w + 20, 1, '#fffdf5')
    }
    if (french) {
      rect(left - 6, y + h - 59, w + 12, 5, '#353d3c')
      for (let i = 0; i < w + 12; i += 9) rect(left - 5 + i, y + h - 59, 2, 64, '#383e3d')
    }
    if (door) {
      rect(left + w * 0.72, y + 125, 6, 26, '#ceb977')
      rect(left - 32, y + 78, 18, 28, '#6c7473')
      rect(left - 31, y + 92, 16, 13, '#9c9e96')
    }
    c.restore()
  }
  return texture
}

// A repeating strip of umbrella pines across the street. The window shader
// projects into this strip in metres, independently of the room atlas.
let reflection: THREE.CanvasTexture | undefined
export function treeline() {
  if (reflection) return reflection
  const { ctx: c, texture } = canvasTexture(2048, 512)
  texture.wrapS = THREE.RepeatWrapping
  const rand = random(3925)
  const sky = c.createLinearGradient(0, 0, 0, 512)
  for (const [y, color] of [
    [0, '#638fc0'],
    [0.48, '#afcfe5'],
    [0.63, '#e1e5da'],
    [0.64, '#718183'],
    [0.77, '#455455'],
    [0.78, '#818987'],
    [0.81, '#525f65'],
    [1, '#334450'],
  ] as const)
    sky.addColorStop(y, color)
  c.fillStyle = sky
  c.fillRect(0, 0, 2048, 512)

  function crown(x: number, y: number, w: number, h: number, far: boolean) {
    for (let i = 0; i < 86; i++) {
      const a = rand() * Math.PI * 2,
        r = Math.sqrt(rand())
      const u = x + w * Math.cos(a) * r,
        v = y + h * Math.sin(a) * r
      const size = (0.05 + rand() * 0.22) * h
      c.fillStyle = far ? '#546865' : v + rand() * h < y ? '#64754f' : rand() < 0.5 ? '#243e39' : '#354b38'
      c.beginPath()
      c.ellipse(u, v, size * 1.6, size, 0, 0, Math.PI * 2)
      c.fill()
    }
  }
  for (let x = 0; x < 2048; x += 48) {
    const y = 273 + 30 * Math.sin((x * Math.PI) / 256) + rand() * 24
    crown(x, y + 38, 55, 62, true)
  }
  for (const x of [122, 317, 635, 756, 1096, 1395, 1552, 1859]) {
    const y = 100 + rand() * 120
    c.strokeStyle = '#364041'
    c.lineWidth = 9
    c.beginPath()
    c.moveTo(x, 379)
    c.lineTo(x + 6, y + 42)
    c.stroke()
    c.lineWidth = 4
    for (let i = -1; i <= 1; i++) {
      const u = x + i * (40 + rand() * 37),
        v = y + Math.abs(i) * 23
      c.beginPath()
      c.moveTo(x + 4, y + 88)
      c.lineTo(u, v)
      c.stroke()
      crown(u, v, 43 + rand() * 28, 28 + rand() * 18, false)
    }
  }
  for (let x = 0; x < 2048; x += 35) crown(x, 359 + rand() * 10, 36, 19, false)
  reflection = texture
  return texture
}

function glazing() {
  const { ctx: c, texture } = canvasTexture(2048, 512)
  const rand = random(7563)
  for (let i = 0; i < 4; i++) {
    c.save()
    c.translate(i * 512, 0)
    c.beginPath()
    c.rect(0, 0, 512, 512)
    c.clip()
    const interior = c.createLinearGradient(0, 0, 0, 512)
    interior.addColorStop(0, i < 2 ? '#453d35' : '#27353c')
    interior.addColorStop(0.73, i < 2 ? '#7f6a51' : '#34474b')
    interior.addColorStop(0.75, i < 2 ? '#504636' : '#253136')
    interior.addColorStop(1, i < 2 ? '#36332d' : '#23313b')
    c.fillStyle = interior
    c.fillRect(0, 0, 512, 512)
    c.fillStyle = '#22262a'
    c.fillRect(i === 3 ? 35 : 144, 116, i === 3 ? 126 : 198, 247)
    const art = i === 3 ? 302 : 167
    c.fillStyle = '#968e7a'
    c.fillRect(art, 135, 112, 141)
    c.fillStyle = i === 3 ? '#424748' : '#605547'
    c.fillRect(art + 6, 141, 100, 129)
    c.fillStyle = i === 2 ? '#566061' : i === 3 ? '#796f61' : '#a1927f'
    c.beginPath()
    c.roundRect(i === 3 ? 292 : 40, 302, 304, 82, 12)
    c.fill()
    const curtain = [115, 48, 16, 1][i]
    for (let x = 0; x < 512; x += 2)
      if (x < curtain || x > 512 - curtain * (i === 1 ? 4 : 1)) {
        const k = Math.round(140 + 24 * Math.sin(x * 0.28) + 13 * Math.sin(x * 0.53) + 9 * rand())
        c.fillStyle = 'rgb(' + (k + 10) + ',' + k + ',' + (k - 14) + ')'
        c.fillRect(x, 0, 2, 482 + 3 * Math.sin(x * 0.24))
      }
    c.fillStyle = '#283639'
    c.fillRect(252, 0, 8, 512)
    c.fillStyle = '#849297'
    c.fillRect(252, 0, 2, 512)
    const shade = c.createLinearGradient(0, 0, 0, 112)
    shade.addColorStop(0, 'rgba(7,14,20,.69)')
    shade.addColorStop(1, 'rgba(7,14,20,0)')
    c.fillStyle = shade
    c.fillRect(0, 0, 512, 112)
    c.restore()
  }
  return texture
}

export function facadeMaterial(plaster: THREE.Texture, night: THREE.IUniform<number> = { value: 0 }) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })
  const atlas = panels(),
    villa = glazing(),
    street = treeline(),
    rooms = interiorMask()
  m.onBeforeCompile = (shader) => {
    shader.uniforms.roomNight = night
    shader.uniforms.roomMask = { value: rooms }
    shader.uniforms.facades = { value: atlas }
    shader.uniforms.villaGlass = { value: villa }
    shader.uniforms.villaStreet = { value: street }
    shader.uniforms.stucco = { value: plaster }
    shader.vertexShader =
      finishVertex +
      `
      attribute float roomAddress, wallRise;
      flat varying float vAddress;
      varying float vRise;
      varying vec2 vBay, vStreetUV;
    ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vBay = uv;
      vAddress = roomAddress;
      vRise = wallRise * .01;
      vFinish = finishPlane(position, normal);
      vFinish.x += .61 * dot(position.xz, normal.xz);
      // World-space vertical quads. Reflecting the eye ray reverses only
      // its normal component. Project the other two onto a parallel plane
      // 12 m away, softening the denominator near grazing incidence.
      vec3 ray = position - cameraPosition;
      vec2 along = normal.zx * vec2(1., -1.);
      float distanceToWall = dot(ray.xz, normal.xz);
      float scaleToStreet = 12. * inversesqrt(2.25 + distanceToWall * distanceToWall);
      vec2 hit = vec2(dot(position.xz, along), ray.y) + vec2(dot(ray.xz, along), ray.y) * scaleToStreet;
      vStreetUV = hit / vec2(80., 20.) + vec2(0., .36);
    `,
      )
    shader.fragmentShader =
      finishFragment +
      `
      uniform sampler2D facades, villaGlass, villaStreet, roomMask;
      uniform float roomNight;
      varying vec2 vBay, vStreetUV;
      varying float vRise;
      flat varying float vAddress;
    ` +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
        float style = floor(vBay.y / 16.);
        float storey = floor(vBay.y - style * 16.);
        float column = floor(vBay.x);
        float seed = fract(vAddress * .3076171875 + column * .75488 + storey * .56984);
        float panel = mod(style * 5. + floor(column * .473) + floor(storey * .35), 16.);
        if (storey < .5) {
          panel = style >= 16. ? 24. + mod(floor((style - 16.) * 1.7 + column*.5), 12.) : 16. + mod(style + column,8.);
        } else if (seed < .42) {
          // Change curtains and blind stops, preserving opening size,
          // shutter colour and the registration of the 3D sill and bars.
          panel = mod(panel + 8., 16.);
        }
        vec2 cell = vec2(mod(panel,6.),5.-floor(panel/6.));
        vec2 localBay = .016 + fract(vBay) * .968;
        vec2 uvTile = (cell + localBay) / 6.;
        vec2 bayDx = dFdx(vBay), bayDy = dFdy(vBay);
        vec2 streetDx = dFdx(vStreetUV), streetDy = dFdy(vStreetUV);
        vec2 fineDx = dFdx(vFinish), fineDy = dFdy(vFinish);
        vec2 roomUV = uvTile * vec2(1., .8) + vec2(0., .2);
        float angle = 1. - min(1., abs(dot(normalize(vViewPosition), normalize(vNormal))));
        float transmission = 1. - .7 * angle * angle;
        float fresnel = .095 + .068 * seed + .69 * pow(angle, 5.);
        float pane;
        if (style >= 32.) {
          // Occasionally draw the full linen curtains in modern rooms too.
          float suite = style - 32.;
          if (suite >= 2. && seed < .26) suite -= 2.;
          vec2 tileScale = vec2(.25, 1.);
          vec2 uvVilla = (vec2(suite, 0.) + .012 + fract(vBay) * .976) * tileScale;
          vec3 room = textureGrad(villaGlass, uvVilla, bayDx * tileScale, bayDy * tileScale).rgb;
          roomUV = uvVilla * vec2(1., .2);
          float aa = max(.0001, .5 * (abs(bayDx.x) + abs(bayDy.x)));
          pane = smoothstep(.008 - aa, .008 + aa, abs(fract(vBay.x) - .5));
          vec2 edge = min(fract(vBay), 1. - fract(vBay));
          float inset = .61 + .39 * smoothstep(.0, .052, min(edge.x, edge.y));
          diffuseColor.rgb = room * mix(1., (.24 + .37 * seed) * (1. - fresnel), pane) * inset;
          pane *= inset;
        } else {
          vec4 detail = textureGrad(facades, uvTile, bayDx / 6., bayDy / 6.);
          // Keep the clear plaster between rooms continuous. Anisotropic
          // footprints can reach the neighbouring cell's glass mask.
          vec2 edge = abs(localBay - .5);
          float rim = smoothstep(.438, .479, max(edge.x,edge.y)) * step(panel, 15.5);
          detail = mix(detail, vec4(.965, .956, .939, 1.), rim);
          pane = clamp((1. - detail.a) / .7, 0., 1.);
          vec3 finish = limewash(fineDx, fineDy, vRise);
          if (panel < 16. && localBay.y < .33) {
            // Below the projecting sill, shade the return and carry a little
            // mineral staining from the two ends into the absorbent plaster.
            // Coordinates match the 320 px panel, including its cropped rim.
            float kind = mod(panel, 4.);
            float reach = kind < 2. ? 96. : kind < 3. ? 65. : 84.;
            float below = (kind < 2. ? 38. : 104.) - localBay.y * 320.;
            float side = abs(localBay.x - .5) * 320. - reach;
            float porous = 1. - smoothstep(.81, .935, finish.r);
            float resolved = 1. - smoothstep(.022, .085, abs(bayDx.x) + abs(bayDy.x));
            float drip = (1. - smoothstep(1., 12., abs(side + 4.))) * porous * resolved;
            float underSill = (1. - smoothstep(-5., 6., side)) * (1. - smoothstep(0., 24., below));
            float trail = drip * (1. - smoothstep(3., 27. + 46. * porous, below));
            finish *= 1. - smoothstep(-1., 2., below) * (.14 * underSill + vec3(.12, .14, .18) * trail);
          }
          diffuseColor.rgb *= detail.rgb * mix(finish, vec3((.63 + seed * .38) * (1. - fresnel)), pane);
        }
        if (pane > .001) {
          vec3 outside = textureGrad(villaStreet, vStreetUV, streetDx, streetDy).rgb;
          #if NUM_DIR_LIGHTS > 0
            // The existing sun turns amber at dusk and weakens in showers.
            vec3 sunlight = directionalLights[0].color;
            float dusk = smoothstep(.2, .7, (sunlight.r - sunlight.b) / max(.01, sunlight.r));
            float overcast = 1. - smoothstep(1.3, 3., sunlight.r);
            outside = mix(outside, vec3(dot(outside, vec3(.22, .55, .23))) * vec3(.72,.8,.87), overcast * .62);
            outside *= mix(vec3(1.), vec3(1.04, .65, .43), dusk);
          #endif
          vec3 tint = mix(vec3(.76, .9, 1.), vec3(.96, 1., .89), seed);
          totalEmissiveRadiance += outside * tint * (pane * fresnel * mix(1., .044, roomNight));
        }
        if (roomNight > 0.) {
          // A shop may occupy a pair of bays. Flats switch independently.
          bool slider = style >= 32.;
          bool shop = !slider && panel >= 24.;
          bool entry = !slider && panel >= 16. && !shop;
          float chance = shop ? .48 : entry ? .19 : slider ? .34 : .39;
          uint key = uint(vAddress) + 65536u * uint(shop ? floor(column * .5) : column) + 16777216u * uint(storey);
          // PCG output permutation. Separate bits for occupancy, warmth and level.
          uint state = key * 747796405u + 2891336453u;
          uint word = ((state >> ((state >> 28u) + 4u)) ^ state) * 277803737u;
          uint bits = (word >> 22u) ^ word;
          vec2 grad = slider ? vec2(.244, .1952) : vec2(.968 / 6., .968 / 7.5);
          vec2 dx = bayDx * grad, dy = bayDy * grad;
          if (float(bits & 255u) < 256. * chance) {
            float light = textureGrad(roomMask, roomUV, dx, dy).r;
            float warmth = float((bits >> 8u) & 255u) / 255.;
            float level = float((bits >> 16u) & 255u) / 255.;
            vec3 tint = mix(vec3(1., .71, .46), vec3(1., .40, .12), warmth);
            float power = (.48 + 1.22 * level * level) * (shop ? 1.24 : entry ? .57 : 1.);
            totalEmissiveRadiance += tint * (roomNight * transmission * light * power);
          }
        }
      `,
      )
  }
  return m
}
