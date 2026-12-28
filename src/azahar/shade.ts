import * as THREE from 'three'
import type { Frame, Site } from '../heritage/site.ts'
import { clamp } from '../math.ts'
import type { V } from '../world/batch.ts'

// One transparent pass. U selects the profile: 0 wall beam, 2 contact,
// 4 spill, 6 bulb, 8 linear reveal. Signed V carries both the vertical corner and gain.
export function emitContact(site: Site, p: Frame, width: number, depth: number, strength = 0.24) {
  const u = width / 2,
    d = depth / 2,
    gain = clamp(strength, 0, 0.65)
  // Clear the stone joint strips while staying below the furniture rails.
  const h = 0.004
  site.veil.quad(p(-u, h, d), p(u, h, d), p(u, h, -d), p(-u, h, -d), 0xffffff, 1, 2 * gain, 2, -gain)
}

export function emitSpill(site: Site, a: V, b: V, c: V, d: V, hex: number, strength: number) {
  site.veil.quad(a, b, c, d, hex, 1, 2 * strength, 4, -strength)
}

// The concealed linear fitting has a bright diffuser and short, soft
// ends. A radial spill alone produces a bright dot halfway down the rail.
export function emitStrip(site: Site, a: V, b: V, c: V, d: V, strength: number) {
  site.veil.quad(a, b, c, d, 0xffae5b, 1, 2 * strength, 8, -strength)
}

export function emitBulb(site: Site, x: number, y: number, z: number, gain = 1) {
  const p = (u: number, v: number): V => [x + u, y + v, z]
  site.veil.quad(p(-0.25, -0.25), p(0.25, -0.25), p(0.25, 0.25), p(-0.25, 0.25), 0xffc376, 1, 2 * gain, 6, -gain)
}

// Premultiplied blending gives dst*(1-alpha)+rgb. Contact only attenuates
// the receiver. Lights contribute RGB with zero alpha, preserving the scene.
export function wash() {
  const material = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    premultipliedAlpha: true,
    polygonOffset: true,
    polygonOffsetUnits: -1,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  })
  material.name = 'Azahar · luz rasante'
  material.onBeforeCompile = (s) => {
    const varying = 'varying vec4 washUV;\n'
    s.vertexShader =
      varying +
      s.vertexShader.replace(
        '#include <project_vertex>',
        `
      #include <project_vertex>
      float kind = floor(uv.x*.5);
      vec2 corner = vec2((uv.x-kind*2.)*2.-1.,sign(uv.y));
      washUV = kind<.5 ? vec4(uv*2.-1.,0.,1.) : vec4(corner,kind,abs(uv.y));
      if(kind>2.5 && kind<3.5) {
        // Face the camera just in front of the glass bulb. The cane still
        // occludes the glow from outside the shade.
        mvPosition = modelViewMatrix * vec4(position-vec3(corner*.25,0.),1.);
        mvPosition.xyz *= 1.-.09/max(length(mvPosition.xyz),.1);
        mvPosition.xy += corner*.25;
        gl_Position = projectionMatrix*mvPosition;
      }
    `,
      )
    s.fragmentShader =
      varying +
      s.fragmentShader
        .replace(
          '#include <logdepthbuf_fragment>',
          `
        #include <logdepthbuf_fragment>
        vec2 d = abs(washUV.xy);
        float kind = washUV.z;
        if(kind>.5 && kind<1.5) {
          vec2 fade = 1.-smoothstep(vec2(.06),vec2(1.),d);
          gl_FragColor = vec4(0.,0.,0.,fade.x*fade.y*washUV.w);
          return;
        }
        if(opacity<=0.) discard;
      `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
        if(kind<.5) {
          // A finite opening gives two soft cones on the plaster. Keep
          // the hottest strip just outside the opaque bronze housing.
          float beam=1.-smoothstep(.10+.68*d.y,.43+1.19*d.y,d.x);
          float hot=exp(-16.*length(vec2(.48*d.x,d.y-.052)));
          float light=1.98*beam*exp(-3.4*d.y)+hot*2.85+.45*exp(-4.4*length(d));
          diffuseColor.a*= light*(1.-smoothstep(.69,1.,max(d.x,d.y)));
        } else if(kind>3.5) {
          // Give a distant subpixel strip the same integrated intensity.
          float px=min(2.,fwidth(washUV.y));
          float w=.27+.52*px;
          float lens=(1.-smoothstep(.0,w,d.y))*.27/w;
          float fade=1.-smoothstep(.91,1.,d.x);
          diffuseColor.a *= washUV.w*fade*(lens+.16*(1.-smoothstep(0.,1.,d.y)));
        } else {
          float falloff = 1.-smoothstep(0.,1.,length(d));
          if(kind>2.5) falloff *= 1.45*exp(-8.*dot(d,d))+.16;
          diffuseColor.a *= washUV.w*falloff;
        }
        #include <opaque_fragment>
      `,
        )
        .replace(
          '#include <premultiplied_alpha_fragment>',
          `
        #include <premultiplied_alpha_fragment>
        gl_FragColor.a = 0.;
      `,
        )
  }
  return material
}
