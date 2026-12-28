import * as THREE from 'three'
import { random } from '../math.ts'
import { canvasTexture } from './batch.ts'
import { opening, interiorMask, windowProbes, probeHeight } from './windows.ts'
import type { Assets } from './assets.ts'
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

export function facadeMaterial(
  { plaster, rooms: villa, street }: Assets['textures'],
  streets: Assets['streets'],
  night: THREE.IUniform<number> = { value: 0 },
) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })
  const atlas = panels(),
    rooms = interiorMask()
  const probes = windowProbes.map(({ x, z }) => new THREE.Vector3(x, streets.surface(x, z) + probeHeight, z))
  const probeMix = { value: 1 }
  m.userData.probeMix = probeMix
  m.onBeforeCompile = (shader) => {
    shader.uniforms.windowMix = probeMix
    shader.uniforms.streetOrigin = { value: probes }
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
      varying vec4 vRoomRay;
      uniform vec3 streetOrigin[4];
      varying vec2 vBay;
      varying vec3 vStreetRay;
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
      vec3 ray = position - cameraPosition;
      vec2 along = normal.zx * vec2(1., -1.);
      float distanceToWall = dot(ray.xz, normal.xz);
      // Depth is measured in camera distances (3 m) in the room bake.
      vec2 slope = vec2(dot(ray.xz, along) / 1.3, ray.y) * inversesqrt(.04 + distanceToWall * distanceToWall);
      vRoomRay = vec4(slope, vec2(mod(wallRise, 256.), floor(wallRise / 256.)) * vec2(.02 / 3.9, .02 / 3.));
      // Project onto the street in the local wall frame. A bounded
      // tangential offset keeps a distant building from sampling the
      // same texel across its entire face.
      vec3 delta = position - streetOrigin[int(roomAddress / 16384.)];
      delta -= normal * dot(delta, normal);
      vStreetRay = reflect(ray, normal) + delta * (abs(distanceToWall) * inversesqrt(144. + 4. * dot(delta, delta)));
    `,
      )
    shader.fragmentShader =
      finishFragment +
      `
      uniform sampler2D facades, villaGlass, villaStreet, roomMask;
      uniform float roomNight, windowMix;
      varying vec2 vBay;
      varying vec3 vStreetRay;
      varying vec4 vRoomRay;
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
        vec3 streetDx = dFdx(vStreetRay), streetDy = dFdy(vStreetRay);
        vec2 fineDx = dFdx(vFinish), fineDy = dFdy(vFinish);
        vec2 roomUV = uvTile;
        vec2 roomGrad = vec2(.968 / 6.);
        bool lobby = style == 36.;
        float angle = 1. - min(1., abs(dot(normalize(vViewPosition), normalize(vNormal))));
        float transmission = 1. - .7 * angle * angle;
        float fresnel = .095 + .068 * seed + .69 * pow(angle, 5.);
        float pane;
        if (style >= 32.) {
          // Intersect the viewing ray with a furnished 3.9 x 3 x 3.6 m
          // recess. Reproject the hit into the bake's pinhole at -3 m.
          // Keeping all five planes in one projection makes the corners
          // continuous and the centre stile stays on the actual glass.
          vec2 span = clamp(vRoomRay.zw, vec2(.33, .39), vec2(.96));
          vec2 front = (fract(vBay) - .5) * span;
          front.y -= smoothstep(.55, .73, span.y) * (.46 - .5 * span.y);
          vec2 dir = vRoomRay.xy;
          vec2 side = (.5 - sign(dir) * front) / max(abs(dir), vec2(.0001));
          float depth = min(1.2, min(side.x, side.y));
          vec2 through = (front + dir * depth) / (1. + depth);
          if (fract(seed * 15.73) > .5) through.x = -through.x;
          // Leads to a shared hall, not a bedroom. Neighbouring
          // windows use disjoint pairs of furnished scenes.
          float suite = lobby ? (seed < .68 ? 1. : 6.) : mod(2. * style, 8.) + floor(2. * seed);
          if (!lobby && (suite == 1. || suite == 6.)) suite = suite == 1. ? 5. : 0.;
          vec2 tile = vec2(mod(suite, 4.), 3. - floor(suite * .25));
          vec2 uvVilla = (tile + .5 + clamp(through, vec2(-.49), vec2(.49))) * .25;
          // For the back wall, advance the ray footprint to that plane,
          // then divide by the projection depth of the baked camera.
          roomGrad = .25 * span * (1. + depth * 3. / max(.9, length(vViewPosition))) / (1. + depth);
          vec3 room = textureGrad(villaGlass, uvVilla, bayDx * roomGrad, bayDy * roomGrad).rgb;
          roomUV = uvVilla - vec2(0., .5);
          float aa = max(.0001, .5 * (abs(bayDx.x) + abs(bayDy.x)));
          float rail = .0056 / span.x;
          float u = fract(vBay.x) - .5;
          pane = lobby ? 1. : smoothstep(rail - aa, rail + aa, abs(u));
          vec2 edge = min(fract(vBay), 1. - fract(vBay));
          float inset = .55 + .45 * smoothstep(.0, .048, min(edge.x, edge.y));
          vec3 frame = mix(vec3(.115, .124, .125), vec3(.024, .031, .033), smoothstep(-rail, aa, u));
          diffuseColor.rgb = mix(frame, room * ((.068 + .12 * seed) * (1. - fresnel)), pane) * inset;
          pane *= inset;
          totalEmissiveRadiance += room * pane * (1. - roomNight) * transmission * (lobby ? .045 : .013);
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
          // Octahedral mapping. Use ray derivatives for the mip level
          // so a fold in the lower hemisphere cannot smear the horizon.
          float station = floor(vAddress / 16384.);
          vec2 tile = vec2(mod(station, 2.), 1. - floor(station * .5));
          float inv = 1. / max(.001, dot(abs(vStreetRay), vec3(1.)));
          vec2 q = vStreetRay.xz * inv;
          if (vStreetRay.y < 0.) q = (1. - abs(q.yx)) * (step(vec2(0.), q) * 2. - 1.);
          vec2 uvStreet = (tile + .5) * .5 + q * (254. / 1024.);
          float footprint = max(dot(streetDx,streetDx), dot(streetDy,streetDy));
          float lod = clamp(.5 * log2(max(1., footprint * (254. * 254.) * inv * inv)), 0., 4.);
          vec3 outside = textureLod(villaStreet, uvStreet, lod).rgb;
          #if NUM_DIR_LIGHTS > 0
            // The existing sun turns amber at dusk and weakens in showers.
            vec3 sunlight = directionalLights[0].color;
            float dusk = smoothstep(.2, .7, (sunlight.r - sunlight.b) / max(.01, sunlight.r));
            float overcast = 1. - smoothstep(1.3, 3., sunlight.r);
            outside = mix(outside, vec3(dot(outside, vec3(.22, .55, .23))) * vec3(.72,.8,.87), overcast * .62);
            outside *= mix(vec3(1.), vec3(1.04, .65, .43), dusk);
          #endif
          vec3 tint = mix(vec3(.76, .9, 1.), vec3(.96, 1., .89), seed);
          totalEmissiveRadiance += outside * tint * (windowMix * pane * fresnel * mix(1., .044, roomNight));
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
          if (lobby || float(bits & 255u) < 256. * chance) {
            float warmth = float((bits >> 8u) & 255u) / 255.;
            float level = float((bits >> 16u) & 255u) / 255.;
            float power = (.48 + 1.22 * level * level) * (shop ? 1.24 : entry ? .57 : 1.);
            vec3 light;
            if (slider) {
              // Same furniture and UVs. Only the luminaires change at dusk.
              if (lobby) power = .53 + .27 * level;
              vec3 room = textureGrad(villaGlass, roomUV, bayDx * roomGrad, bayDy * roomGrad).rgb;
              light = room * mix(vec3(.94, 1., 1.09), vec3(1., .79, .59), warmth) * pane;
            } else {
              vec3 tint = mix(vec3(1., .71, .46), vec3(1., .40, .12), warmth);
              light = tint * textureGrad(roomMask, roomUV, bayDx * roomGrad, bayDy * roomGrad).r;
            }
            totalEmissiveRadiance += light * (roomNight * transmission * power);
          }
        }
      `,
      )
  }
  return m
}
