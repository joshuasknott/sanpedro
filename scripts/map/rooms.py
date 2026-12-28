"""Render fictional, unoccupied rooms for the sliding-window shader.

Run from the repository root with Blender 4.3, followed by ImageMagick.
    blender -b -t 4 --factory-startup --python-exit-code 1 -P scripts/map/rooms.py
    montage .cache/rooms/*.png -tile 4x4 -geometry +0+0 -quality 89 public/art/rooms.webp

The perspective projection is paired with the box intersection in facade.ts.
The two passes share the camera and props. No site photography is used here.
"""
import math
from pathlib import Path
from random import Random
import sys

import bpy
from mathutils import Vector


def colour(code):
    def linear(byte):
        v = int(byte, 16) / 255
        return v / 12.92 if v < .04045 else ((v+.055)/1.055) ** 2.4
    return tuple(linear(code[i:i+2]) for i in (0, 2, 4))


def material(code):
    if code in palette:
        return palette[code]
    m = bpy.data.materials.new(code)
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"].inputs
    p['Base Color'].default_value = (*colour(code), 1)
    p['Roughness'].default_value = .64
    if code in (brass, black):
        p['Metallic'].default_value = .72
        p['Roughness'].default_value = .26
    if code == bulb:
        p['Emission Color'].default_value = (1, .62, .28, 1)
        p['Emission Strength'].default_value = 5 if night else .16
    palette[code] = m
    return m


def finish(code, size, angle=0, bevel=0):
    obj = bpy.context.object
    obj.data.materials.append(material(code))
    obj.dimensions = size
    obj.rotation_euler.z = angle
    if bevel:
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        mod = obj.modifiers.new('edge', 'BEVEL')
        mod.width = bevel
        mod.segments = 3
        mod.harden_normals = True
    return obj


def box(c, x, y, z, w, d, h, edge=0, a=0):
    bpy.ops.mesh.primitive_cube_add(location=(x, y, z))
    return finish(c, (w, d, h), a, edge)


def roundel(c, x, y, z, w, d, h, a=0):
    bpy.ops.mesh.primitive_uv_sphere_add(location=(x, y, z), segments=24, ring_count=12)
    return finish(c, (w, d, h), a)


def disk(c, x, y, z, w, h, top=1):
    bpy.ops.mesh.primitive_cone_add(location=(x, y, z), vertices=36, radius1=w/2, radius2=w*top/2, depth=h)
    return finish(c, (w, w, h))


def rod(c, a, b, r):
    a, b = Vector(a), Vector(b)
    obj = disk(c, *((a+b)/2), r*2, (a-b).length)
    obj.rotation_euler = (b-a).to_track_quat('Z', 'Y').to_euler()


def light(at, power, tint, radius, target=None):
    t = 'AREA' if target else 'POINT'
    lamp = bpy.data.lights.new('light', t)
    lamp.energy = power
    lamp.color = tint
    lamp.use_shadow = True
    o = bpy.data.objects.new('light', lamp)
    scene.collection.objects.link(o)
    o.location = at
    if target:
        lamp.size = radius
        o.rotation_euler = (Vector(target)-Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    else:
        lamp.shadow_soft_size = radius


def plant(x, y, base, scale, pot):
    s = scale
    disk(pot, x, y, base+.145*s, .27*s, .29*s, 1.35)
    disk(pot, x, y, base+.29*s, .38*s, .044*s)
    disk('342b22', x, y, base+.316*s, .34*s, .012*s)
    for j in range(16):
        a = j*2.4
        r = s*(.22+.15*math.sin(j))
        u, v = r*math.cos(a), r*math.sin(a)
        h = base+s*rand.uniform(.61,1.15)
        rod('485038', (x, y, base+s*.29), (x+u, y+v, h), .006*s)
        leaf = roundel(rand.choice(('314c37','476342','657744','567154')),
                       x+u*1.23, y+v*1.23, h+.044*s, .34*s, .098*s, .038*s, a)
        leaf.rotation_euler.y = rand.uniform(-.9, .23)


def pendant(x, y, z, size=.41):
    disk(black, x, y, 2.97, .14, .055)
    disk(black, x, y, (z+3)/2, .014, 3-z)
    disk(brass, x, y, z+size*.34, .07, .16)
    disk(bulb, x, y, z, size, .48*size, .65)
    disk(brass, x, y, z-.23*size, size*1.022, .017)
    if night:
        light((x, y, z-size*.41), 36, (1,.58,.29), .21)


def frame(x, z, w, h, hue, paper, variant=0):
    box(brass if variant%2 else wood, x, 3.55, z, w, .058, h, .01)
    box(paper, x, 3.515, z, w-.046, .014, h-.046)
    box(hue, x+.074*w, 3.505, z-.09*h, .53*w, .008, .54*h)
    roundel(hue, x+.074*w, 3.501, z+.18*h, .53*w, .01, .44*h)
    roundel('c17a48' if variant%2 else 'bc865e', x-.18*w, 3.495, z+.22*h, .26*w, .006, .26*w)
    box(paper, x+.14*w, 3.49, z-.24*h, .22*w, .005, .45*h)
    for j in range(5):
        box(hue, x+(.04+j*.05)*w, 3.485, z-.3*h, .017*w, .005, .25*h)


def books(x, y, z, n):
    for _ in range(n):
        dx, h = rand.uniform(.026, .065), rand.uniform(.14, .28)
        tint = rand.choice((linen, '8d6958', '334a48', '8c9e97', 'a28e68', 'd8bb8b'))
        box(tint, x+dx/2, y, z+h/2, dx-.001, .14, h)
        box(brass, x+dx/2, y-.071, z+h*.73, dx*.74, .002, .01)
        x += dx


def curtain(side, extent):
    # Airy, vertically folded linen hung on a concealed rail.
    n = 40
    points = []
    for i in range(n+1):
        u = i/n
        y = .23 + .042*math.sin(i*.94) + .017*math.cos(i*.35)
        for z in [0.,.4,1.4,2.36,3.]:
            x = side*(1.95 - u*(extent+.036*math.sin(z*2.1)))
            points.append((x, y+.03*math.sin(1.4*z+u*2.33), z+.025))
    m = bpy.data.meshes.new('linen')
    m.from_pydata(points, [], [(i,i+1,i+6,i+5) for i in range(n*5) if i%5!=4])
    obj = bpy.data.objects.new('drapery', m)
    scene.collection.objects.link(obj)
    m.materials.append(material('e7ddcb'))


def shell(i):
    # Width 3.9 m, height 3 m, depth 3.6 m. No front wall.
    plaster = ('e7dfd5','f6f0de','d4d2c6','fff5e5')[i%4]
    box(plaster, -2, 1.8, 1.5, .10, 3.6, 3)
    box(plaster,  2, 1.8, 1.5, .10, 3.6, 3)
    box('f7f3ec', 0, 1.8, 3.05, 3.9, 3.6, .10)
    box(('e1d9cd','ebdfd0','9ba493','c4bca9')[i%4], 0, 3.65, 1.5, 4, .10, 3)
    box(white, 0, 3.584, .071, 3.9, .03, .142)
    for j in range(18):
        box(rand.choice(('ad8462','b58e67','b9926d','b1845e')), 0, .1+j*.2, -.05, 3.9, .198, .10)
    for sign in (-1,1):
        box(white, 1.936*sign, 1.8, .064, .028, 3.6, .128)
    left, right = [(1.11,.39),(.49,.91),(.33,.4),(.88,.58),(.3,.83),(.47,1.04),(.34,.57),(.78,.35)][i]
    curtain(-1, left)
    curtain(1, right)
    if night:
        light((0, -.9, 2), 8, (.43,.63,1), 3, (0,2,1))
        light((.4, 1.86, 2.87), 56, (1,.73,.48), 1.7, (0,2.4,.21))
    else:
        # Broad skylight and a low shaft entering from the terrace.
        light((0,-1.,1.65), 480, (.83,.92,1), 4.2, (0,2,1))
        side = (-1 if i%2 else 1)
        light((side*2.2,-1.6,3.7), 750, (1,.82,.57), .52, (0,1.55,.16))
    for x in (-1.1, 1.1):
        disk(brass, x, 2.84, 2.98, .15, .036)
        disk(bulb, x, 2.84, 2.95, .092, .024)
        if night:
            light((x, 2.84, 2.86), 18, (1,.69,.42), .12, (x,3.52,1.15))

def lounge(i):
    x = .22 if i == 0 else -.28
    cover = linen if i == 0 else '6d8f86'
    box('b69f89', x, 1.74, .018, 2.63, 1.78, .036, .016)
    for sign in (-1,1):
        box('795749', x+sign*1.15, 1.74, .036, .022, 1.78, .002)
        box('795749', x+sign*1.2, 1.74, .036, .048, 1.78, .002)
        for y in (2.28,2.93):
            disk(wood, x+sign*.99,y,.105,.084,.21)
        box(cover, x+sign*1.1, 2.68, .49, .21,.91,.6,.055)
        box(cover, x+sign*.50, 2.52, .44, .99,.66,.23,.082)
        box(cover, x+sign*.50, 2.96, .74, .99,.28,.67,.083).rotation_euler.x = -.16
        p = box(('c47a51','e4c294')[int(sign>0)], x+sign*.74, 2.68,.758,.43,.19,.43,.08)
        p.rotation_euler.x = -.26
        p.rotation_euler.y = .22*sign
    box(cover, x,2.68,.25,2.32,.94,.26,.091)
    disk(wood, x-.08,1.43,.18,.43,.31,.71)
    disk('f6e3c4',x-.08,1.43,.356,.94,.053)
    box('455b52',x+.06,1.4,.401,.25,.197,.036,.003,.12)
    roundel('80523e',x-.28,1.42,.472,.183,.183,.213)
    disk('80523e',x-.28,1.42,.585,.07,.096)
    if i == 0:
        frame(.22,1.93,1.47,.99,'415e68',white,1)
        pendant(.91,1.96,2.18,.51)
        plant(-1.29, 2.11,0,1.36,clay)
    else:
        for j in range(3):
            frame(-.85+.61*j, 1.85, .55, .84, ('77765c','354842','b18e68')[j],linen,j)
        plant(1.39,2.47,0,1.71,'77523d')
        disk(brass,-1.56,2.29,.81,.036,1.62)
        disk(bulb,-1.56,2.29,1.61,.493,.32,.74)
        if night:
            light((-1.56,2.29,1.38),25,(1,.51,.23),.22)


def console():
    for x in (-1.5,1.5):
        box(wood, x, 3.24, 1.32, .69, .6, 2.64,.019)
        for j in range(8):
            box('86634a', x-.286+j*.082, 2.925, 1.32, .028, .03, 2.59)
        disk(brass, x, 2.86, 1.07, .032, .31)
    disk(brass, 0,3.49,1.85,1.22,.07).rotation_euler.x=math.pi/2
    disk('668287', 0,3.441,1.85,1.16,.06).rotation_euler.x=math.pi/2
    box(wood,0,3.22,.82,1.96,.5,.192,.018)
    for x in (-.88,.88):
        box('a17856',x,3.22,.363,.066,.45,.72)
    plant(-.58,3.23,.926,.49,'576659')
    roundel(clay,.65,3.16,1.08,.31,.31,.369)
    disk(clay,.65,3.16,1.29,.16,.15,.7)
    pendant(.24,1.72,2.18,.47)
    box('9a6d53',0,1.75,.014,1.35,2.15,.028,.01)


def chair(x,y,flip):
    for a in (-.198,.198):
        for b in (-.171,.171):
            rod(wood, (x+a*1.15,y+b*1.08,.014),(x+a,y+b,.47),.023)
    box(linen,x,y,.48,.493,.465,.087,.038)
    for sign in (-1,1):
        rod(wood,(x+sign*.205,y+flip*.187,.42),(x+sign*.205,y+flip*.228,.875),.026)
    box(wood, x,y+flip*.228,.837,.493,.077,.212,.038)


def library():
    box('544032',0,3.48,1.43,3.83,.14,2.86)
    for x in (-1.88,-1,0,1,1.88):
        box(wood,x,3.333,1.43,.058,.46,2.86)
    for j in range(6):
        h=.64+.418*j
        box('9a7354',0,3.27,h,3.8,.39,.05,.009)
        for k,x in enumerate((-1.81,-.95,.05,1.05)):
            if (j+k)%3 == 2:
                roundel((white,clay)[k%2],x+.45,3.25,h+.153,.22,.22,.263)
                continue
            books(x,3.21,h+.027,rand.randrange(6,13))
    box('896042',0,3.21,.33,3.79,.49,.66)
    box(wood, -.07,1.71,.778,1.84,.84,.086,.035)
    for x in (-.87,.71):
        box(black,x,1.71,.36,.056,.72,.72)
    chair(.24,2.43,1)
    box('293136',.25,1.76,1.11,.764,.048,.416,.018)
    box(black,.25,1.76,.89,.05,.059,.19)
    plant(-.69,1.57,.824,.33,'707d63')
    pendant(.81,1.56,2.16,.34)


def dining():
    box('f3ead5',0,3.225,.416,2.72,.558,.73,.028)
    for j in range(5):
        box('955f48',-1.065+j*.532,2.931,.42,.519,.043,.688,.023)
    plant(1.,3.156,.79,.89,white)
    frame(-.49,1.86,1.55,1.08,'b05d41','ead7af',1)
    for sign in (-1,1):
        for x in (-.51,.51):
            chair(x,1.719+sign*.657,sign)
        box(black,.721*sign,1.719,.367,.101,.688,.708)
    box(wood,0,1.719,.763,2.104,.952,.091,.035)
    plant(0,1.72,.81,.41,clay)
    for x in (-.54,.54):
        disk(white,x,1.55,.826,.29,.036)
        pendant(x,1.72,1.874,.397)


def bedroom():
    box('ac9d8d',0,2.28,.02,2.83,2.51,.032,.018)
    box('805e47',0,3.515,.747,2.38,.145,1.495,.025)
    box(linen,0,2.408,.294,2.0,2.14,.438,.083)
    box(white,0,2.408,.542,2.037,2.171,.214,.081)
    for x in (-.51,.51):
        box('f3ede4', x,3.063,.842,.916,.531,.366,.141).rotation_euler.x=.2
        box('9ca8a3', x,2.71,.83,.602,.21,.391,.066).rotation_euler.x=-.35
        box(wood,x*2.93,3.13,.481,.513,.553,.39,.032)
        pendant(x*2.93,3.,1.566,.248)
        frame(x*.67,2.11,.54,.791,'514939',linen,int(x>0))
    box('536e69',0,1.608,.629,2.062,.61,.184,.071)
    plant(-1.42,1.26,0,.92,white)


def kitchen():
    for j in range(6):
        x = (j-2.5)*.635
        box(wood,x,3.288,.46,.626,.612,.91,.015)
        box('e8e0cc',x,3.379,2.24,.619,.418,1.158,.012)
        box(brass,x,2.971,.819,.272,.029,.021)
    box(white,0,3.226,.924,3.89,.736,.063,.009)
    box('8f9d92',0,3.564,1.313,3.879,.024,.733)
    box(bulb,0,3.356,1.647,3.69,.011,.012)
    if night:
        light((0,3.073,1.577),26,(1,.77,.52),.82,(0,3.569,1.1))
    box(black,-.44,3.24,.968,.888,.49,.036)
    disk('6e7c82',-.41,3.23,1.06,.265,.171)
    for j in range(3):
        disk('e2cea2',.51+j*.163,3.31,1.066,.149,.224)
        disk(wood,.51+j*.163,3.31,1.181,.152,.027)
    plant(-1.324,3.154,.957,.474,'997f60')
    box('40575a',-.22,1.61,.478,2.14,.812,.942,.02)
    box(white,-.22,1.58,.978,2.35,.99,.088,.026)
    for x in (-.82,.32):
        chair(x,.92,-1)
        pendant(x,1.61,2.03,.29)


def reading():
    plant(-1.11,2.9,0,1.791,'a36e4e')
    for k in range(6):
        box('704935',.95,3.401,.46+.386*k,1.911,.36,.054,.008)
        books(.074,3.32,.49+.386*k,12)
        books(1.04,3.32,.49+.386*k,8)
    box(wood,.024,3.411,1.423,.068,.349,2.044)
    box('b46e48',.26,2.2,.41,.93,.83,.36,.11)
    box('ad6945',.26,2.55,.87,.91,.26,.819,.118).rotation_euler.x=-.213
    for sign in (-1,1):
        box('9b5636',.26+.439*sign,2.146,.606,.131,.756,.562,.055)
        for j in (1.916,2.466):
            disk(wood,.26+.336*sign,j,.15,.07,.3)
    disk(black,-.64,1.85,.29,.091,.562)
    disk(linen,-.64,1.85,.591,.668,.056)
    plant(-.68,1.84,.62,.34,clay)
    pendant(-.54,1.85,1.918,.32)

black, brass, bulb = '2b302e', 'bb8e50', 'fbeed6'
wood, linen, white, clay = '83583a', 'e0ceae', 'f5f1e7', 'b96643'
scenes = [lambda: lounge(0), console, library, dining, bedroom, kitchen, reading, lambda: lounge(1)]
folder = Path('.cache/rooms').resolve()
folder.mkdir(parents=True, exist_ok=True)
indices = [int(i) for i in sys.argv[sys.argv.index('--')+1:]] if '--' in sys.argv else range(16)
for index in indices:
    night = index >= 8
    tile = index%8
    rand = Random(39+tile)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    palette = {}
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.render.resolution_percentage = 100
    scene.render.resolution_x = scene.render.resolution_y = 256
    scene.render.pixel_aspect_x = 1.3
    scene.render.pixel_aspect_y = 1
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGB'
    scene.cycles.samples = 128
    scene.cycles.adaptive_threshold = .036
    scene.cycles.sample_clamp_indirect = 8
    scene.cycles.max_bounces = 5
    scene.cycles.use_denoising = False
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.render.filepath = str(folder / f'{index:02d}.png')
    bpy.ops.object.camera_add(location=(0,-3,1.5), rotation=(math.pi/2,0,0))
    scene.camera = bpy.context.object
    scene.camera.data.sensor_fit = 'HORIZONTAL'
    scene.camera.data.sensor_width = 39.
    scene.camera.data.lens = 30.
    shell(tile)
    scenes[tile]()
    bpy.ops.render.render(write_still=True)
