// Both passes sample the same world-space aggregate (2.1 mm / texel) and
// worn layer (7.4 mm / texel). A crack continues through the thermoplastic.
export const asphaltGrain = `
        vec3 fresh = texture2D(tAsphalt,p*.46).rgb;
        vec3 cracks = texture2D(tWear,mat2(.94,-.342,.342,.94)*p*.176).rgb;
        float fissure = 1.-smoothstep(.027,.065,cracks.r);
`

export const asphaltShader = `
        ${asphaltGrain}
        // Cap the brightest stones in the old mix. The darker binder and
        // larger patches stay readable after the aggregate has mipmapped out.
        float repair = texture2D(tSoil,p*.057).r;
        float batch = smoothstep(.12,.195,repair);
        float bleach = smoothstep(.12,.195,noiseA);
        vec3 stone = mix(fresh*vec3(1.14,1.12,1.15),min(cracks,vec3(.19))*vec3(.68,.69,.74),.18+.22*bleach);
        surf = mix(vec3(.066,.067,.069),stone,.8)*(.90+.13*batch+.10*bleach);
        surf *= 1.-.24*fissure*(.2+.8*bleach);
        if(rain>.5) {
          // The linear soil channel centres on .157. Keep both exposed
          // aggregate and reflective basins around that level.
          float fleck = smoothstep(.059,.086,fresh.r);
          float basin = .68*repair+.32*noiseA;
          slick = (.30+.64*smoothstep(.128,.181,basin))*(1.-.24*fleck-.14*fissure);
        }
        if(k==6.) {
          surf *= 1.33;
        } else {
          // Width was made positive before interpolation. The signed copy
          // contributes a lane offset only on two-way approaches.
          float width = gStreet.z;
          float across = abs(gStreet.x);
          float lane = .25*(width+gStreet.y);
          float footprint = fwidth(gStreet.x);
          float detail = smoothstep(.45,1.2,width)*(1.-smoothstep(.035,.24,footprint));
          // Stretch existing grain along the carriageway. Both world axes
          // advance it through bends, with no time scroll or dash repeat.
          float stria = texture2D(tSoil,p*.005+vec2(.106,-.084)*gStreet.x).r;
          float grain = smoothstep(.116,.20,stria);
          float wander = clamp(2.*(noiseA-.157)+.78*(repair-.157),-.145,.145);
          float path = abs(abs(across-lane+wander)-.765);
          float rolled = detail*(1.-smoothstep(.045,.51+.16*bleach,path));
          polish = rolled*(.18+.65*grain+.17*batch);
          surf *= 1.+.065*(.5-grain)*detail-.21*polish;
          slick *= 1.-.36*polish;

          // Narrow tar contact and a broken fan of warm fines on its road
          // side. Fade the centimetre joint before it becomes subpixel.
          float margin = width-across;
          float edge = detail*(1.-smoothstep(.012,.46,margin));
          float seam = (1.-smoothstep(.015,.082,footprint))*(1.-smoothstep(.002,.047+.5*footprint,margin));
          surf *= 1.-.18*edge-.32*seam*detail;
          if(gFinish>0.) {
            float silt = detail*(1.-smoothstep(.018,.08+.19*batch,margin+.04*(grain-.5)));
            vec3 dust = vec3(.127,.097,.069)*(.70+2.7*min(cracks.r,.22));
            surf = mix(surf,dust,silt*(.08+.39*bleach)*(1.-.76*seam));
          }
        }
`
