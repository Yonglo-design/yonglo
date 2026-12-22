// Glazen 3D-platen (WebGL2) in dezelfde stijl als de hero van /development.
// Een scène tekent met slab() één of meer afgeronde platen; dit bestand regelt het glas, het draaien met
// muis, vinger of pijltjestoetsen, het pauzeren buiten beeld en de terugval op de vaste afbeelding.
// De afmetingen komen overeen met een viewBox van 640 × 540.
const vertex = `#version 300 es
layout(location=0) in vec4 corner;
layout(location=1) in vec3 profile;
uniform mat3 view, model;
uniform vec3 at, size;   // size: halve breedte, halve hoogte, halve dikte
uniform vec2 round;      // hoekstraal, afschuining
out vec3 local, surface, eyePos;
void main() {
  vec2 dir = corner.zw;
  local = vec3(corner.xy * (size.xy - round.x) + (round.x - round.y + round.y*profile.x) * dir,
               profile.z * (size.z - round.y) + round.y*profile.y);
  surface = vec3(profile.x * dir, profile.y);
  eyePos = view * (model * local + at);
  gl_Position = vec4(eyePos / vec3(320., 270., -900.), 1.);
}`;

const fragment = `#version 300 es
precision highp float;
in vec3 local, surface, eyePos;
uniform mat3 view, model;
uniform vec3 at, size;
uniform vec2 round;
uniform int kind;        // 0 = blauw glas met gravure, 1 = logo onder glas, 2 = printplaat, 3 = helder glas, 4 = donker blokje dat kan oplichten
uniform vec4 cell;       // uitsnede van het logo in de textuur
uniform float glow;      // 0 – 1: oplichten bij een signaal
uniform sampler2D map;
uniform vec3 pulses[8];  // printplaat: x, y, sterkte
uniform vec4 tiles[9];   // printplaat: x, y, halve breedte, zweefhoogte (voor de schaduw)
out vec4 color;

float band(float x, float width) { return 1. - smoothstep(0., width, abs(x)); }

float box(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q,0.)) + min(max(q.x,q.y),0.) - r;
}

// Reflecties van lange softboxen in de gepolijste randen.
vec3 studio(vec3 r) {
  float a = r.x + .26*r.y;
  float b = r.z - .33*r.y;
  vec3 light = vec3(.24,.50,1.) * (band(a+.4,.55) + band(b-.54,.32));
  light += vec3(.77,.90,1.) * (band(a+.58,.11) + band(a-.78,.075) + band(b+.80,.13));
  light += vec3(1.,.55,.37) * band(a-.12,.06);
  return light;
}

void main() {
  mat3 rotation = view * model;
  vec3 n = normalize(surface);
  vec3 N = rotation * n;
  vec3 V = normalize(vec3(0.,0.,1600.) - eyePos);
  vec3 reflection = reflect(-V, N);
  vec3 light = studio(normalize(reflection + eyePos/400.));
  float fresnel = pow(1. - clamp(dot(N,V),0.,1.), 3.);
  float small = min(size.x,size.y);
  float scale = clamp(small/156., .34, 1.);
  float edge = -box(local.xy, size.xy, round.x);
  float rim = 1. - smoothstep(.72, 1., abs(n.z));
  float h = local.z / size.z;
  vec3 turned = rotation * local;
  float u = turned.x / (small*1.31);
  float v = turned.y / (small*.71);
  float beam = u - .46*v;
  float sheen = band(beam+.57,.77);
  float halo = exp(-.065 * max(edge-5.,0.) / scale);

  // De gravure ligt net onder het oppervlak en verschuift bij het draaien door lichtbreking.
  vec3 ray = transpose(rotation) * refract(-V, N, 1./1.48);
  vec2 p = local.xy + ray.xy * (kind == 2 ? 5. : 2.) / max(.3, abs(ray.z));
  if (n.z < 0.) p.y = -p.y;   // achterkant van een plaat die omdraait
  vec3 face, glass;
  float solid = 1.;
  if (kind == 0) {
    face = mix(vec3(.06,.13,.68), vec3(.32,.54,1.), .32 + .16*v + .37*sheen);
    face += vec3(.1,.22,.28)*halo + vec3(.04,.11,.21)*band(v+.7,.42);
    glass = vec3(.005,.03,.43);
    float ink = texture(map, vec2(.5+p.x/(2.*size.x), .5-p.y/(2.*size.y))).a;
    face = mix(face + vec3(.05,.08,.16)*glow, vec3(1.), ink);
  } else if (kind == 1) {
    // Het logo als gekleurde kaart onder een laag glas.
    vec2 inner = size.xy - 6.*max(.8,scale*1.6);
    vec2 q = clamp(p/inner, -1., 1.);
    face = texture(map, cell.xy + cell.zw*(.5 + vec2(q.x,-q.y)*.485)).rgb;
    float card = box(p, inner, round.x*.78);
    vec3 around = mix(vec3(.05,.14,.62), vec3(.35,.6,1.), .35+.4*sheen);
    face = mix(face*(.93+.07*sheen), around, smoothstep(-.7,.7,card));
    face += vec3(.5,.6,.75)*band(card,1.1)*.35;
    face += vec3(.35,.45,.6)*glow*.22;
    glass = vec3(.03,.10,.46);
  } else if (kind == 2) {
    face = vec3(.005,.032,.21) + vec3(.01,.15,.57)*(halo+.35*sheen);
    glass = vec3(.0,.016,.25);
    float ink = texture(map, p/(2.*size.xy)+.5).a;
    float lit = 0., wash = 0.;
    for (int i = 0; i < 8; i++) {
      vec2 d = p - pulses[i].xy;
      float d2 = dot(d,d);
      lit += pulses[i].z * exp(-d2/420.);
      wash += pulses[i].z * exp(-d2/1500.);
    }
    face += vec3(.04,.5,1.)*ink*(.55+.3*band(beam-.4,.85));
    float shade = 1.;
    for (int i = 0; i < 9; i++) {
      float d = box(local.xy - tiles[i].xy, tiles[i].zz, 14.);
      shade *= 1. - .62*(1.-smoothstep(-16.,6.+tiles[i].w*.6,d));
    }
    face *= shade;
    face += vec3(.06,.28,.85)*wash*.8 + vec3(.75,.9,1.)*ink*min(lit*1.7,1.6);
  } else if (kind == 4) {
    face = mix(vec3(.02,.06,.27) + vec3(.03,.10,.30)*(halo*.5+sheen*.6), vec3(.80,.90,1.), glow*glow);
    face += vec3(.10,.32,1.)*glow*(1.-glow)*1.8;
    glass = mix(vec3(.01,.04,.24), vec3(.22,.45,1.), glow);
  } else {
    face = mix(vec3(.10,.25,.86),vec3(.45,.76,1.), .3+.18*u-.26*v+.25*sheen);
    face += vec3(.26,.32,.44)*halo;
    face = mix(face, vec3(.86,.95,1.), .75*glow);
    glass = mix(vec3(.1,.28,.59), vec3(.45,.65,.95), glow);
    solid = .93;
  }

  // De zijwanden tonen de reflectie van de studio en de interne lichtbanen.
  vec3 bounce = studio(normalize(reflect(reflection, vec3(0.,1.,0.)) - eyePos/260.));
  float strip = u+.08*v+.30*N.x;
  glass += vec3(.07,.25,.59)*(.2+.42*sheen+.23*h);
  glass += .29*bounce + vec3(.04,.21,.48)*band(h+.54,.52);
  glass += vec3(.06,.38,.8)*(band(strip+.65,.21)+band(strip-.9,.2));
  glass += vec3(.85,.94,1.)*(band(strip+.6,.052)+band(strip-.83,.055));
  glass += vec3(1.,.58,.35)*band(strip+.02,.14)*(.35+.65*scale);
  glass += vec3(.65,.78,1.)*(band(h-.83,.11)+.78*band(h+.81,.12));
  glass *= .73 + .24*band(h,.77) + .55*glow;
  vec3 rgb = mix(face,glass,rim);
  rgb += light*(.038 + rim*.38) + vec3(.34,.48,.72)*fresnel;
  rgb += vec3(.71,.86,1.) * band(edge-5.*sqrt(scale),1.5*sqrt(scale)) * (.75+.5*glow);
  if (kind != 1) rgb += vec3(.2,.48,1.) * band(edge-10.*scale,2.*scale) * (.18+.36*sheen);
  color = vec4(rgb, mix(solid,1.,rim));
}`;

// Eén afgeronde plaat; de maten komen pas in de shader, zodat elke plaat dezelfde vorm kan delen.
function shape(gl) {
  const vertices = [], indices = [];
  const corners = 14, segments = (corners + 1) * 4;
  for (const sign of [-1, 1]) {
    for (let step = 0; step <= 7; step++) {
      const angle = sign * Math.PI / 2 * (sign < 0 ? 1 - step / 7 : step / 7);
      for (let corner = 0; corner < 4; corner++) {
        const x = corner === 0 || corner === 3 ? 1 : -1, y = corner < 2 ? 1 : -1;
        for (let i = 0; i <= corners; i++) {
          const a = (corner + i / corners) * Math.PI / 2;
          vertices.push(x, y, Math.cos(a), Math.sin(a), Math.cos(angle), Math.sin(angle), sign);
        }
      }
    }
  }
  const last = vertices.length / 7 - segments;
  for (let i = 0; i < segments; i++) {
    const next = (i + 1) % segments;
    for (let row = 0; row < last; row += segments) {
      const a = row + i, b = row + next;
      indices.push(a,b,b+segments, a,b+segments,a+segments);
    }
    if (i > 0 && next !== 0) indices.push(0,next,i, last,last+i,last+next);
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 28, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 28, 16);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
  return indices.length;
}

export const FLAT = [1,0,0, 0,1,0, 0,0,1];
export const viewMatrix = (yaw, elevation) => {
  const c = Math.cos(yaw), s = Math.sin(yaw), a = Math.sin(elevation), b = Math.cos(elevation);
  return [c,a*s,-b*s, -s,a*c,-b*c, 0,b,a];
};
// Van een punt in de scène naar een punt in de viewBox van 640 × 540.
export const project = (m, [x,y,z]) => [320 + m[0]*x + m[3]*y + m[6]*z, 270 - m[1]*x - m[4]*y - m[7]*z];

function renderer(gl, images) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const count = shape(gl);
  const at = {};
  for (const name of ['view','model','at','size','round','kind','cell','glow','pulses','tiles']) at[name] = gl.getUniformLocation(program, name);
  const textures = {};
  for (const [name, image] of Object.entries(images)) {
    gl.bindTexture(gl.TEXTURE_2D, textures[name] = gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
    if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  }
  gl.enable(gl.CULL_FACE);
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  return {
    begin(matrix) {
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniformMatrix3fv(at.view, false, matrix);
    },
    board(pulses, tiles) {
      gl.uniform3fv(at.pulses, pulses);
      gl.uniform4fv(at.tiles, tiles);
    },
    slab({ kind, size, round = [18,5], pos = [0,0,0], model = FLAT, map, cell = [0,0,1,1], glow = 0 }) {
      if (map) gl.bindTexture(gl.TEXTURE_2D, textures[map]);
      gl.uniformMatrix3fv(at.model, false, model);
      gl.uniform3fv(at.at, pos);
      gl.uniform3fv(at.size, size);
      gl.uniform2fv(at.round, round);
      gl.uniform1i(at.kind, kind);
      gl.uniform4fv(at.cell, cell);
      gl.uniform1f(at.glow, glow);
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
    },
  };
}

export function drawing(size, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  paint(canvas.getContext('2d'));
  return canvas;
}

export async function picture(src) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

// Het Wix-logo, wit, als gravure.
export const wixLogo = () => drawing(512, ctx => {
  const scale = 330 / 134;
  ctx.translate(256 - 67*scale, 256 - 29*scale);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#fff';
  for (const d of WIX) ctx.fill(new Path2D(d));
});
const WIX = [
  'M61.1,6.3c-2.1,1.8-2.7,4.8-2.7,4.8l-6.9,26.7l-5.7-21.9c-0.6-2.3-1.6-5.2-3.2-7.1c-2-2.5-6.2-2.6-6.6-2.6c-0.4,0-4.6,0.2-6.6,2.6c-1.6,1.9-2.6,4.8-3.2,7.1l-5.7,21.9l-6.9-26.7c0,0-0.6-2.9-2.7-4.8C7.5,3.4,2.5,4,2.5,4l13.2,50c0,0,4.4,0.3,6.5-0.8c2.9-1.5,4.2-2.6,6-9.4c1.5-6.1,5.9-23.9,6.3-25.1c0.2-0.6,0.5-2.1,1.6-2.1c1.1,0,1.4,1.5,1.6,2.1c0.4,1.3,4.7,19.1,6.3,25.1c1.7,6.8,3.1,7.9,6,9.4c2.2,1.1,6.5,0.8,6.5,0.8L69.5,4C69.5,4,64.5,3.4,61.1,6.3z',
  'M81.7,4.6c0-0.2,0-0.4,0-0.7c0,0-3.5-0.1-5.5,0.9c-2,1-3,2.7-3.4,6.3c-0.1,0.4-0.1,0.8-0.1,1.2v41.5c0,0,3.3,0.4,5.5-0.7c2.8-1.4,3.5-2.8,3.5-9V14V4.6z',
  'M114.7,29.1l16.8-24.9c0,0-7.1-1.2-10.6,2c-2.2,2-4.7,5.7-4.7,5.7l-6.2,8.9c-0.3,0.5-0.7,1-1.3,1s-1-0.5-1.3-1l-6.2-8.9c0,0-2.5-3.7-4.7-5.7c-3.5-3.2-10.6-2-10.6-2l16.8,24.9L85.8,53.9c0,0,7.4,0.9,10.9-2.3c2.2-2,4.4-5.4,4.4-5.4l6.2-8.9c0.3-0.5,0.7-1,1.3-1s1,0.5,1.3,1l6.2,8.9c0,0,2.3,3.3,4.5,5.4c3.5,3.2,10.7,2.3,10.7,2.3L114.7,29.1z',
];

/**
 * De meetlijnen (.api-label) in het kader. Volgorde: rechtsboven, linksboven, linksonder, rechtsonder.
 * point(corners) legt de lijn aan het hoekpunt dat het dichtst bij de tekst ligt.
 */
export const labels = art => [...art.querySelectorAll('.api-label')].map((group, side) => {
  const dot = group.querySelector('circle'), line = group.querySelector('path');
  const [name, what] = group.querySelectorAll('text');
  const end = line.getAttribute('d').replace(/^M[^L]*/, '');   // het vaste deel, van de knik tot onder de tekst
  const reach = ([x, y]) => (side % 3 ? -x : x) + (side < 2 ? -y : y)*.6;
  let corner;
  return {
    write(a, b) { name.textContent = a; what.textContent = b; },
    ping() {
      group.classList.remove('is-new');
      group.getBoundingClientRect();
      group.classList.add('is-new');
    },
    point(corners) {
      const best = corners.reduce((a, c, k) => reach(c) > reach(corners[a]) ? k : a, 0);
      // Pas naar een andere hoek als die duidelijk beter uitkomt, zodat de lijn niet heen en weer springt.
      if (corner == null || reach(corners[best]) > reach(corners[corner]) + 25) corner = best;
      const [x, y] = corners[corner].map(v => v.toFixed(1));
      dot.setAttribute('cx', x);
      dot.setAttribute('cy', y);
      line.setAttribute('d', `M${x} ${y}${end}`);
    },
  };
});

/**
 * Zet een scène in het kader `art` (met daarin een <canvas> en eventueel een <img> als vaste afbeelding).
 * images() levert de texturen; frame({ time, delta, yaw, pitch, begin, board, slab }) tekent één beeld.
 * point(x, y, click) krijgt de muis in viewBox-maten. still: het moment dat stilstaat bij "minder beweging".
 */
export function stage(art, { images, frame, point, still = 0 }) {
  const canvas = art.querySelector('canvas');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let gl, tools, textures, request, lastTime, visible = false, busy = false;
  let time = still, yaw = 0, pitch = 0, pointer = null, moved = 0, returnAt = 0;

  const draw = delta => frame({ ...tools, time, delta, yaw, pitch });

  function tick(now) {
    request = requestAnimationFrame(tick);
    const elapsed = now - (lastTime ?? now);
    if (lastTime != null && elapsed < 15) return;
    lastTime = now;
    const delta = Math.min(elapsed, 50) / 1000;
    time += delta;
    // Na het draaien rustig terug naar de leesbare kant.
    if (!pointer && time > returnAt && (yaw || pitch)) {
      const damping = Math.exp(-2.2 * delta);
      yaw *= damping;
      pitch *= damping;
      if (Math.abs(yaw) + Math.abs(pitch) < .0001) yaw = pitch = 0;
    }
    draw(delta);
  }

  function resize() {
    if (!tools || !visible) return;
    const scale = Math.min(Math.max(1.6, devicePixelRatio), 2, 1280 / art.clientWidth);
    const width = Math.round(art.clientWidth * scale), height = Math.round(art.clientHeight * scale);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
    }
    draw(0);
  }

  async function sync() {
    cancelAnimationFrame(request);
    lastTime = null;
    if (gl?.isContextLost()) {
      canvas.hidden = true;
      art.classList.remove('is-live');
      return;
    }
    if (!visible || document.hidden || busy) return;
    if (!tools) {
      busy = true;
      try {
        textures ??= await images();
        gl ??= canvas.getContext('webgl2', { alpha: true, antialias: true, depth: false });
        if (gl) tools = renderer(gl, textures);
      } catch (error) {
        console.warn('WebGL', error);
      }
      busy = false;
      if (!tools) return;
    }
    canvas.hidden = false;
    resize();
    art.classList.add('is-live');
    // Bij "minder beweging" blijft het beeld staan; draaien met de muis of pijltjes kan wel.
    if (!pointer && !reduce.matches) request = requestAnimationFrame(tick);
  }

  function orbit(x, y) {
    returnAt = time + 1.6;
    yaw = Math.max(-1.2, Math.min(1.2, yaw + x));
    pitch = Math.max(-.22, Math.min(.2, pitch + y));
    if (tools) draw(0);
  }
  const place = (e, click) => {
    const r = canvas.getBoundingClientRect();
    point?.((e.clientX - r.left) / r.width * 640, (e.clientY - r.top) / r.height * 540, click);
  };
  canvas.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    pointer = e;
    moved = 0;
  });
  canvas.addEventListener('pointermove', e => {
    if (!pointer) return e.pointerType === 'mouse' && place(e, false);
    if (pointer.pointerId !== e.pointerId) return;
    const x = e.clientX - pointer.clientX, y = e.clientY - pointer.clientY;
    moved += Math.abs(x) + Math.abs(y);
    if (moved > 4) orbit(x * 3 / canvas.clientWidth, y / canvas.clientHeight);
    pointer = e;
  });
  canvas.addEventListener('pointerup', e => { if (pointer && moved <= 4) place(e, true); });
  canvas.addEventListener('lostpointercapture', () => { pointer = null; });
  canvas.addEventListener('keydown', e => {
    const delta = {ArrowLeft:[-.2,0],ArrowRight:[.2,0],ArrowUp:[0,-.04],ArrowDown:[0,.04]}[e.key];
    if (!delta) return;
    e.preventDefault();
    orbit(...delta);
  });
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); tools = null; sync(); });
  canvas.addEventListener('webglcontextrestored', sync);
  document.addEventListener('visibilitychange', sync);
  reduce.addEventListener('change', sync);
  new ResizeObserver(resize).observe(art);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }).observe(art);
}
