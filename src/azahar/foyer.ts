// A small virtual light box behind the glass. The shape and decoration
// are fictional. Intersecting the display in metres keeps the floor,
// jambs and back wall lined up as a walker passes the angled doorway.
export const foyer = /* glsl */ `
  vec4 vestibule(vec2 pane, vec2 slope) {
    vec2 glassPoint = (pane-vec2(.5,0.))*vec2(2.56,3.036);
    vec2 cap = mix(vec2(-2.08,0.), vec2(2.08,3.36), step(vec2(0.),slope));
    vec2 hit = abs(cap-glassPoint)/max(abs(slope),vec2(.0001));
    float depth = min(3.42,min(hit.x,hit.y));
    vec2 p = glassPoint + depth*slope;
    vec3 ivory = vec3(.72,.645,.522);
    vec3 walnut = vec3(.186,.094,.047);
    bool floorHit = hit.y<min(hit.x,3.42) && slope.y<0.;
    bool ceilingHit = hit.y<min(hit.x,3.42) && slope.y>=0.;
    bool side = hit.x<min(hit.y,3.42);
    vec2 wall = vec2(side ? sign(p.x)*(5.5-depth) : p.x, p.y);
    // Broad bands of colour from a polished stone floor. Reflect only
    // the far wall and the warm lamps, losing detail towards the glass.
    if (floorHit) {
      wall = glassPoint+3.42*slope;
      wall.y = -wall.y;
    }
    float x = wall.x;
    float y = wall.y;
    vec2 down = vec2(abs(x)-1.16,y-2.97);
    float wash=.82/(1.+dot(down,down)*2.4);
    vec3 surface = ivory*(.47+.46*smoothstep(0.,1.9,y)+wash);
    float light = 0.;
    // Recessed timber uprights flanking hand-finished limewash.
    float slats=smoothstep(1.38,1.42,abs(x))*(1.-smoothstep(2.3,2.34,abs(x)));
    float groove = abs(fract(x*12.8)-.5);
    float flutes = mix(.61+.68*smoothstep(.0,.24,groove),.98,smoothstep(.012,.064,fwidth(x)));
    surface=mix(surface,walnut*flutes*(.73+wash*2.2+.28*y),slats);
    float trim=abs(abs(x)-1.372);
    light+=.57*(1.-smoothstep(.004,.021+fwidth(x),trim));
    if (floorHit) {
      surface=mix(ivory*.64,surface,.27+.21*depth);
      vec2 grid=vec2(p.x,depth)/1.24;
      vec2 joint=abs(fract(grid)-.5);
      surface*=.90+.10*smoothstep(.001,.008+fwidth(grid.y),min(joint.x,joint.y));
      surface*=.72+.28*smoothstep(.02,.25,min(3.42-depth,2.08-abs(p.x)));
      light=light*.24+.21/(1.+down.x*down.x*32.);
    } else if (ceilingHit) {
      float spots=length(vec2(abs(p.x)-.78,depth-1.81));
      surface=ivory*(.64+.25/(1.+spots*spots));
      light=3.6*(1.-smoothstep(.042,.071,spots))+.124/(.018+spots*spots);
    } else {
      // A framed landscape with a linen mat and three overlapping hills.
      vec2 art=wall-vec2(-.24,1.73);
      float frame=panel(art,vec2(.711,.512),.009);
      surface*=1.-.24*panel(art+vec2(-.027,.04),vec2(.724,.537),.02);
      surface=mix(surface,walnut*.66,frame);
      surface=mix(surface,ivory*1.09,panel(art,vec2(.68,.48),.003));
      vec3 sky=vec3(.56,.629,.666)*(.87-.74*art.y);
      float hill=art.y+.04+.16*sin(4.2*art.x+1.2)+.04*sin(8.6*art.x);
      vec3 paint=mix(vec3(.352,.381,.346),sky,smoothstep(-.013,.011,hill));
      paint=mix(vec3(.483,.245,.114),paint,smoothstep(-.019,.015,art.y+.12-.092*sin(4.2*art.x+.38)));
      paint=mix(vec3(.091,.119,.121),paint,smoothstep(-.01,.01,art.y+.261+.104*cos(3.3*art.x)));
      surface=mix(surface,paint,panel(art,vec2(.6,.391),.001));
      surface*=.74+.26*smoothstep(0.,.25,min(y,3.36-y));
      if(side)surface*=.69+.31*wash;
    }
    // A slim folding console in front of the display. The stem, top and
    // thrown vessel use a shallower projection than the framed artwork.
    vec2 rack=glassPoint+slope*2.44-vec2(.39,.819);
    if(depth>=2.44){
      float rail=panel(vec2(abs(rack.x)-.655,rack.y+.42),vec2(.021,.402),.003);
      float top=panel(rack,vec2(.779,.046),.012);
      float lip=panel(rack-vec2(0.,.033),vec2(.778,.008),.004);
      surface=mix(surface,walnut*(.44+lip*2.75),max(rail,top));
      vec2 pot=rack-vec2(.36,.23);
      float belly=length(pot*vec2(1.,.83));
      float glaze=max(1.-smoothstep(.159,.174,belly),panel(pot-vec2(0.,.177),vec2(.053,.112),.009));
      surface=mix(surface,vec3(.093,.207,.202)*(.91-3.4*pot.x+.57*pot.y),glaze);
      light*=1.-max(max(rail,top),glaze);
    }
    return vec4(surface,light);
  }
`
