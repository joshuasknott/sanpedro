import * as THREE from 'three'
import { random, TAU } from '../math.ts'
import type { Textures } from '../world/assets.ts'

// A single 64 KiB tile for slopes, caustics and spray breakup. Integrate two
// moving wave trains in the material, with no reflection pass or CPU particles.
function ripples() {
  const size = 128,
    data = new Uint8Array(size * size * 4)
  const rng = random(1419)
  for (let j = 0; j < size; j++) {
    const v = (j * TAU) / size
    for (let i = 0; i < size; i++) {
      const u = (i * TAU) / size
      const a = Math.sin(6 * u + Math.sin(9 * v - 2 * u)) + 0.4 * Math.sin(17 * v + 7 * u)
      const b = Math.cos(7 * v + Math.sin(5 * u + v)) + 0.4 * Math.cos(19 * u - 7 * v)
      const k = (j * size + i) * 4
      data[k] = 128 + 87 * a
      data[k + 1] = 128 + 87 * b
      data[k + 2] = 250 / (1 + 26 * (a + b) ** 2)
      data[k + 3] = 255 * rng()
    }
  }
  const texture = new THREE.DataTexture(data, size, size)
  texture.name = 'Agua • ondas y espuma'
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

export function finishes(textures: Textures) {
  const clock = { value: 0 },
    twilight = { value: 0 },
    waves = { value: ripples() }
  const stone = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.76,
    metalness: 0.07,
    side: THREE.DoubleSide,
  })
  stone.onBeforeCompile = (shader) => {
    shader.uniforms.patina = { value: textures.soil }
    shader.vertexShader =
      'varying vec2 grainUV;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ngrainUV = position.xz + vec2(0.53, 0.83) * position.y;',
      )
    shader.fragmentShader =
      'varying vec2 grainUV; uniform sampler2D patina;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float grain = texture2D(patina, grainUV * 0.52).r;
        diffuseColor.rgb *= clamp(0.87 + grain * 0.91, 0.86, 1.21);`,
      )
  }

  const water = new THREE.MeshPhongMaterial({
    vertexColors: true,
    shininess: 104,
    specular: 0x9daeb7,
  })
  water.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { clock, twilight, waves })
    shader.vertexShader =
      'varying vec2 poolUV;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\npoolUV = position.xz;')
    shader.fragmentShader =
      `varying vec2 poolUV;
      uniform sampler2D waves;
      uniform float clock, twilight;
    ` +
      shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `
      vec4 w = texture2D(waves, poolUV * 0.31 + vec2(0.047, -0.031) * clock);
      vec4 q = texture2D(waves, poolUV.yx * 0.194 + vec2(0.029, 0.017) * clock);
      vec2 delta = w.rg + q.gr - vec2(1.0);
      vec2 tile = poolUV * 7.0 + 0.33 * delta;
      vec2 seam = abs(fract(tile) - vec2(0.5));
      float tileFade = 1.0 - smoothstep(0.03, 0.59, length(fwidth(tile)));
      float grout = smoothstep(0.44, 0.494, max(seam.x, seam.y)) * tileFade;
      normal = normalize(normal + mat3(viewMatrix) * vec3(delta.x, 0.0, delta.y) * 0.16);
      float reflectance = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
      diffuseColor.rgb *= 0.82 + 0.53 * w.b + 0.4 * q.b + 0.28 * grout;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.37,0.60,0.75), reflectance * 0.78);
      totalEmissiveRadiance += diffuseColor.rgb * (0.04 + twilight * 0.36);
    `,
      )
  }

  const spray = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  spray.forceSinglePass = true
  spray.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { clock, twilight, waves })
    shader.vertexShader =
      'varying vec2 jet; uniform float clock;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        jet = uv;
        if (uv.y <= 1.0) {
          float phase = floor(uv.x * 0.25 + 0.5);
          jet.x -= phase * 4.0;
          float pulse = sin(clock * 2.48 + phase) + 0.3 * sin(clock * 6.14 + phase);
          transformed.y += 0.16 * pulse * jet.y * (1.0 - jet.y);
        }`,
      )
    shader.fragmentShader =
      `varying vec2 jet;
      uniform sampler2D waves;
      uniform float clock, twilight;
    ` +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      if (jet.y > 1.5) {
        vec2 uv = jet - vec2(0.0, 3.0);
        float r = length(uv);
        vec4 foam = texture2D(waves, uv * 0.215 + clock * vec2(0.058, -0.062));
        float crest = sin(32.0*r - clock*9.0 + foam.r*2.0);
        diffuseColor.a *= (1.0 - smoothstep(0.1, 1.0, r)) *
          (0.12 + 0.5 * foam.b + 0.18 * crest + 0.28 * foam.a);
      } else {
        vec4 froth = texture2D(waves, vec2(jet.x * 0.043, jet.y * 0.91 - clock * 0.69));
        float core = 1.0 - smoothstep(0.13, 1.0, abs(jet.x));
        diffuseColor.a *= core * (0.99 + 0.26 * froth.r - jet.y * 0.63) *
          smoothstep(0.03, 0.45, froth.a + 0.29 - jet.y * 0.23);
        diffuseColor.rgb *= 0.76 + froth.b * 0.62 + froth.a * 0.46;
      }
      diffuseColor.rgb *= mix(vec3(1.0), vec3(0.6, 0.83, 1.06), twilight);
      if (diffuseColor.a < 0.018) discard;`,
      )
  }
  return { stone, water, spray, clock, twilight }
}
