#version 300 es
precision highp float;
out vec4 color;
uniform vec2 resolution, view, anchor;
uniform float clock, pull, opening, flight, aim, relief, cellSize;
uniform highp sampler2D strokes;
uniform float contactGain;
uniform vec3 highlight; // the one lit cell in material coordinates, and its intensity

const float PI = 3.14159265;
const float LENGTH = 1.48;
const float EYE = 1.08;
const float FAR_Z = -LENGTH - EYE - .07;

// A bent passage through a sheet. A round fillet joins the flat surface
// tangentially to its vertical wall; no separate disk or tunnel is painted.
vec2 axis(float z) {
  float depth = clamp(-z / LENGTH, 0., 1.);
  float bend = sin(PI * depth);
  return anchor + vec2(.062 * sin(depth * 4.3), -.047) * bend * bend;
}
float distanceToSheet(vec3 p) {
  float radius = length(p.xy - axis(p.z));
  float fillet = .21 * opening;
  vec2 d = vec2(.104 * opening + fillet - radius,
                abs(p.z + LENGTH * .5) - LENGTH * .5 + fillet);
  return min(max(d.x, d.y), 0.) + length(max(d, 0.)) - fillet;
}
vec3 sheetNormal(vec3 p) {
  const vec2 e = vec2(.00045, 0.);
  return normalize(vec3(
    distanceToSheet(p+e.xyy) - distanceToSheet(p-e.xyy),
    distanceToSheet(p+e.yxy) - distanceToSheet(p-e.yxy),
    distanceToSheet(p+e.yyx) - distanceToSheet(p-e.yyx)));
}
mat2 rotate2(float a) { return mat2(cos(a), sin(a), -sin(a), cos(a)); }

// Use the projected pixel footprint, so grid lines recede into the dark
// instead of aliasing into solid white when the camera looks down the wall.
float grid(vec2 uv) {
  vec2 footprint = max(fwidth(uv), vec2(.0002));
  vec2 dist = abs(fract(uv + .5) - .5) / footprint;
  vec2 lines = (1. - smoothstep(vec2(.13), vec2(1.12), dist))
             * (1. - smoothstep(vec2(.28), vec2(.9), footprint));
  return max(lines.x, lines.y);
}
// Positive pressure pushes a cell up; the following trough retracts it.
// Both the relief and its incident light are driven by this same signal.
vec3 piston(vec2 cell, float reading) {
  vec2 c = cell + .5;
  float a = length(c - vec2(-6.+2.*sin(clock*.17), 3.));
  float b = length(c - vec2(7., -5.+2.*cos(clock*.21)));
  float wave = .65*sin(.86*a-clock*1.65)*exp(-.006*a*a)
             + .47*sin(.99*b-clock*1.42+.7)*exp(-.008*b*b);
  float pressure = clamp(wave, -1., 1.);
  ivec2 size = textureSize(strokes, 0), texel = ivec2(cell) + size/2;
  float stroke = 0.;
  if (all(greaterThanEqual(texel,ivec2(0))) && all(lessThan(texel,size))) {
    stroke = texelFetch(strokes,texel,0).r * contactGain;
  }
  float rest = (.24+.215*pressure)*mix(1.,.68,reading);
  // Keep the projected cap over its own cell centre, including at a wave crest.
  float height = rest*(1.+min(stroke,0.)) + .36*max(stroke,0.);
  return vec3(max(.006,height), stroke, pressure);
}

// Project only the vertical axis slightly towards the upper left, so an
// overhead square retains its outline but can expose a front and a side.
const vec2 LIFT = vec2(-.085, .55);
const float GAP = .041;

float pillars(vec2 st, float paper, float silver, float floorInk, float reading) {
  vec2 cell = floor(st);
  float aa = clamp(max(fwidth(st.x), fwidth(st.y)), .004, .10);
  float closest = -1., shade = floorInk, cover = 0.;
  // A prism projects less than one cell on each axis. These four cells are
  // the entire set that can occlude this pixel, independent of viewport size.
  for (int j=0; j<2; ++j) for (int i=0; i<2; ++i) {
    vec2 id = cell + vec2(i,-j);
    vec2 q = st-id;
    vec2 z0 = (q-GAP)/LIFT, z1 = (q-1.+GAP)/LIFT;
    vec2 nearSide = min(z0,z1), farSide = max(z0,z1);
    float near = max(0.,max(nearSide.x,nearSide.y));
    float far = min(farSide.x,farSide.y);
    if (far < near-aa || near > 1.52) continue;
    vec3 block = piston(id, reading);
    float hit = min(block.x, far);
    if (hit < near-aa || hit <= closest) continue;
    closest = hit;
    cover = smoothstep(-aa,aa,hit-near);
    vec2 local = q-LIFT*hit;
    vec2 border = min(local-GAP,1.-GAP-local);
    float topFace = smoothstep(-aa,aa,far-block.x);
    float elevation = clamp(hit/block.x,0.,1.);
    float side = farSide.x < farSide.y ? .47 : .66;
    float face = mix(side*mix(.60,1.,elevation), 1., topFace);
    float crest = .5+.5*block.z;
    float graphite = paper + (.012+.102*crest*crest)*mix(1.,.63,reading);
    float lift = max(block.y,0.), press = max(-block.y,0.);
    float accent = all(equal(id,highlight.xy)) ? highlight.z : 0.;
    float cap = mix(graphite*(1.-.48*press), .95, accent*pow(lift,.77));
    float bevel = 1.-smoothstep(0.,.025+aa,min(border.x,border.y));
    float edgeLight = mix(.11*silver+.025*crest,.095,accent*lift) + .08*press*accent;
    shade = cap*face + bevel*topFace*edgeLight;

    // A taller neighbour casts a short shadow towards the lower right.
    vec2 sun = vec2(-.72,.54);
    float reach = min(local.x/(-sun.x), (1.-local.y)/sun.y);
    if (reach < .94) {
      vec2 occluder = floor(id + local + sun*(reach+.055));
      float above = piston(occluder,reading).x - hit - reach*1.35;
      shade *= 1.-.50*smoothstep(-.03,.22,above);
    }
  }
  return mix(floorInk, shade, cover);
}

void main() {
  vec2 uv = gl_FragCoord.xy / resolution;
  vec2 plane = (uv - .5) * view / min(view.x, view.y);
  float z = mix(EYE, -LENGTH-.07, flight);
  // Pan to an off-centre click before dropping into it; keep the lens level.
  vec2 eyeXY = mix(vec2(0), anchor, aim) + axis(z)-anchor;
  float speed = sin(PI * flight);
  vec3 eye = vec3(eyeXY,z), ray = normalize(vec3(plane*(1.+.32*speed*speed),-EYE));
  float farT = (FAR_Z-z)/ray.z;
  float t = max(0., -z/ray.z);
  vec3 p = eye + ray*t, normal = vec3(0,0,1);
  bool back = false;
  if (flight >= .99999) {
    back = true;
  } else if (opening > .0005 && (z <= 0. || length(p.xy-anchor) < .316*opening)) {
    bool hit = false;
    for (int step=0; step<88; ++step) {
      p = eye + ray*t;
      if (p.z < -LENGTH-.001 || t >= farT) break;
      float ds = distanceToSheet(p);
      if (ds < .00036) { hit=true; break; }
      t += max(.00025,ds*.88);
    }
    if (hit) normal = sheetNormal(p); else back = true;
  }
  if (back) { t=farT; p=eye+ray*t; }

  vec2 rel = p.xy - axis(p.z);
  float radius = length(rel);
  float depth = clamp(-p.z/LENGTH,0.,1.);
  float tilt = 1. - abs(normal.z);
  float strain = back ? 0. : pull * exp(-radius*radius / .068);
  vec2 material = axis(p.z) + rotate2(strain*(.52+depth)) * rel * (1.+1.42*strain);
  // Match the exit plane's coordinates to the settled page exactly.
  if (back) material = p.xy - anchor;
  vec2 cart = material/cellSize;
  float planar = grid(cart), major = grid(cart/5.);
  float angle = atan(rel.y,rel.x);
  float shear = depth*.70 + .32*sin(angle+depth*4.)*sin(PI*depth);
  vec2 sewn = vec2((angle+shear)*32./(2.*PI),
                   -p.z/.058 + .55*sin(angle*2.+depth*4.)*sin(PI*depth));
  float wall = smoothstep(.07,.66,tilt);
  float thread = mix(planar,grid(sewn),wall);
  major = mix(major,grid(sewn/4.),wall);

  // A shallow height field changes only the normal of the intact sheet.
  // Its UVs remain exactly horizontal and vertical in the overhead view.
  float reading = back ? smoothstep(.64,1.,flight) : 0.;
  vec2 slope = vec2(.37*cos(material.x*5.+material.y*2.+clock*.28),
                    .32*sin(material.y*4.-material.x*3.-clock*.23));
  vec2 withinCell = fract(cart+.5)-.5;
  vec2 bevel = sign(withinCell) * exp(-abs(withinCell)*38.) * .28;
  normal = normalize(normal + vec3((slope+bevel)*(1.-wall),0.));
  vec3 key = normalize(vec3(-.65,.55,.62));
  float diffuse = max(0.,dot(normal,key));
  float sheen = pow(max(0.,dot(normal,normalize(key-ray))),12.);
  float fresnel = pow(1.-clamp(dot(normal,-ray),0.,1.),2.5);
  float cavity = back ? 1. : 1.-.83*smoothstep(.02,.38,depth);
  float distanceFade = back ? exp(-1.65*max(0.,t-length(vec3(plane,EYE)))) : exp(-.3*max(0.,t-1.));
  float ridge = material.y+.12+.17*sin(material.x*3.2+clock*.16);
  float rakingLight = exp(-ridge*ridge*23.) * (.30+.70*diffuse);
  float paper = (.013+.021*diffuse+.034*sheen+.060*rakingLight)*cavity*mix(1.,.58,reading);
  float silver = (.055+.15*diffuse+.24*sheen+.13*rakingLight)*mix(1.,.47,reading);
  float rim = fresnel*wall*(1.-smoothstep(.04,.38,depth));
  float lip = smoothstep(.03,.51,tilt)*(1.-smoothstep(.015,.18,depth));
  float intensity = paper + cavity*(thread*silver + major*.058)
                  + rim*(.16+.27*thread) + lip*(.012+.20*diffuse+.16*sheen)
                  + wall*thread*(.058+.064*speed);
  float raised = back ? smoothstep(.62,.98,flight) : relief*(1.-wall);
  if (raised > .0001) {
    intensity = mix(intensity, pillars(cart,paper,silver,intensity,reading),raised);
  }
  float vignette = 1.-.20*smoothstep(.23,.78,length(uv-.5));
  vec3 rgb = vec3(.96,.99,1.02)*intensity*distanceFade*vignette;
  color = vec4(rgb,1.);
}
