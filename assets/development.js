// Orthografische camera. De afmetingen komen overeen met de 640 × 540 viewBox van de meetlijnen.
const vertex = `#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
uniform mat3 rotation;
uniform float height;
out vec3 local, surface, eyePos;
void main() {
  local = position;
  surface = normal;
  eyePos = rotation * (position + vec3(0., 0., height));
  gl_Position = vec4(eyePos / vec3(320., 270., -500.), 1.);
}`;

const fragment = `#version 300 es
precision highp float;
in vec3 local, surface, eyePos;
uniform mat3 rotation;
uniform int layer;
uniform sampler2D circuit;
out vec4 color;

float band(float x, float width) {
  return 1. - smoothstep(0., width, abs(x));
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
  vec3 n = normalize(surface);
  vec3 N = rotation * n;
  vec3 V = normalize(vec3(0.,0.,1600.) - eyePos);
  vec3 reflection = reflect(-V, N);
  vec3 light = studio(normalize(reflection + eyePos / 400.));
  float fresnel = pow(1. - clamp(dot(N,V),0.,1.), 3.);
  vec2 q = abs(local.xy) - 124.;
  float edge = 32. - (length(max(q,0.)) + min(max(q.x,q.y),0.));
  float rim = 1. - smoothstep(.72, 1., n.z);
  float h = local.z / 16.;
  float u = eyePos.x/204.;
  float v = (rotation * local).y/110.;
  float beam = u - .46*v;
  float sheen = band(beam+.57,.77);
  float glow = exp(-.065 * max(edge - 5.,0.));

  // De gravures liggen net onder het oppervlak. Bij het draaien verschuiven ze door lichtbreking.
  vec3 ray = transpose(rotation) * refract(-V, N, 1./1.48);
  vec2 p = local.xy + ray.xy * (layer == 0 ? 1. : 5.) / max(.3, -ray.z);
  vec3 face, glass;
  if (layer == 0) {
    face = mix(vec3(.06,.13,.68), vec3(.32,.54,1.), .32 + .16*v + .37*sheen);
    face += vec3(.1,.22,.28)*glow + vec3(.04,.11,.21)*band(v+.7,.42);
    glass = vec3(.005,.03,.43);

    // Het witte </>-teken is in het lokale vlak van de bovenste plaat gegraveerd.
    vec2 g = vec2(p.x-p.y, p.x+p.y)*.707107;
    float slash = max(abs(g.x-.29*g.y)-11.,abs(g.y)-92.);
    vec2 k = abs(g);
    float bracket = max(abs((k.x-96.)*.74+k.y*.673)-10.,max(44.-k.x,k.x-110.));
    float logo = min(slash,bracket);
    float aa = max(fwidth(logo)*.6, .35);
    face += vec3(.04,.06,.12)*exp(-abs(logo)*.18);
    face = mix(face,vec3(1.),1.-smoothstep(-aa,aa,logo));
  } else if (layer == 1) {
    face = mix(vec3(.01,.08,.54),vec3(.39,.73,1.), .22 + .18*u - .26*v + .2*sheen);
    face += vec3(.26,.32,.44)*glow + vec3(.0,.27,.39)*band(beam-.3,.48);
    glass = vec3(.1,.28,.59);
    float d = length(mod(p+7.5,15.)-7.5);
    float aa = .65*fwidth(d);
    face += vec3(.82,.92,1.)*(1.-smoothstep(1.3-aa,1.3+aa,d));
  } else {
    face = vec3(.005,.032,.21) + vec3(.01,.15,.57)*(glow+.41*sheen);
    glass = vec3(.0,.016,.25);
    float ink = texture(circuit, p/312.+.5).a;
    face += vec3(.04,.65,1.)*ink*(.68+.32*band(beam-.4,.85));
  }
  if (layer != 0) {
    face *= .75+.25*smoothstep(60.,147.,length(p));
    face += vec3(.0,.21,.53)*band(v+.43,.4)*band(u,.86);
  }

  // De zijwanden tonen zowel de reflectie van de studio als de interne lichtbanen.
  vec3 bounce = studio(normalize(reflect(reflection, vec3(0.,1.,0.)) - eyePos/260.));
  float strip = u+.08*v+.30*N.x;
  glass += vec3(.07,.25,.59)*(.2+.42*sheen+.23*h);
  glass += .29*bounce + vec3(.04,.21,.48)*band(h+.54,.52);
  glass += vec3(.06,.38,.8)*(band(strip+.65,.21)+band(strip-.9,.2));
  glass += vec3(.85,.94,1.)*(band(strip+.6,.052)+band(strip-.83,.055));
  glass += vec3(1.,.58,.35)*band(strip+.02,.14);
  glass += vec3(.65,.78,1.)*(band(h-.83,.11)+.78*band(h+.81,.12));
  glass *= .73 + .24*band(h,.77);
  vec3 rgb = mix(face,glass,rim);
  rgb += light*(.038 + rim*.38) + vec3(.34,.48,.72)*fresnel;
  rgb += vec3(.71,.86,1.) * band(edge-5.,1.5);
  rgb += vec3(.2,.48,1.) * band(edge-10.,2.) * (.18+.36*sheen);
  float opacity = layer == 1 ? .86 : .99;
  color = vec4(rgb, mix(opacity,1.,rim));
}`;

// Eén afgeronde plaat, opgebouwd uit contouren langs de afschuining (boven- en onderzijde inbegrepen).
function plate(gl) {
  const vertices = [], indices = [];
  const corners = 20, segments = (corners + 1) * 4;
  for (const sign of [-1, 1]) {
    for (let step = 0; step <= 8; step++) {
      const angle = sign * Math.PI / 2 * (sign < 0 ? 1 - step / 8 : step / 8);
      const radius = 26 + 6 * Math.cos(angle);
      const z = sign * 10 + 6 * Math.sin(angle);
      for (let corner = 0; corner < 4; corner++) {
        const x = corner === 0 || corner === 3 ? 124 : -124;
        const y = corner < 2 ? 124 : -124;
        for (let i = 0; i <= corners; i++) {
          const a = (corner + i / corners) * Math.PI / 2;
          const dx = Math.cos(a), dy = Math.sin(a);
          vertices.push(x + radius * dx, y + radius * dy, z, Math.cos(angle) * dx, Math.cos(angle) * dy, Math.sin(angle));
        }
      }
    }
  }
  const last = vertices.length / 6 - segments;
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
  for (const index of [0,1]) {
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index, 3, gl.FLOAT, false, 24, index * 12);
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
  return indices.length;
}

// Printbanen voor de onderste plaat, één keer getekend als textuur.
function circuit(gl) {
  const map = document.createElement('canvas');
  map.width = map.height = 1024;
  const ctx = map.getContext('2d');
  ctx.translate(512,512);
  ctx.scale(1024/312,1024/312);
  ctx.strokeStyle = ctx.shadowColor = '#fff';
  ctx.shadowBlur = 6;
  ctx.lineWidth = 1.05;
  for (let side = 0; side < 4; side++) {
    for (let i = -12; i <= 12; i++) {
      const x = i * 11;
      const offset = Math.sign(i) * 11;
      const end = Math.abs(x) * .74 + 22 + Math.abs((i*17 + side*7) % 29);
      ctx.beginPath();
      ctx.moveTo(x, 156);
      ctx.lineTo(x, end+22);
      ctx.lineTo(x-offset, end+11);
      ctx.lineTo(x-offset, end+3);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x-offset, end, 2.8, 0, Math.PI*2);
      ctx.stroke();
    }
    ctx.rotate(Math.PI/2);
  }
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, map);
  gl.generateMipmap(gl.TEXTURE_2D);
}

function renderer(gl) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program));
  }
  gl.useProgram(program);
  const count = plate(gl);
  circuit(gl);
  const rotation = gl.getUniformLocation(program, 'rotation');
  const height = gl.getUniformLocation(program, 'height');
  const layer = gl.getUniformLocation(program, 'layer');
  gl.enable(gl.CULL_FACE);
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  return (index, yaw, elevation, z) => {
    const c = Math.cos(yaw), s = Math.sin(yaw), a = Math.sin(elevation), b = Math.cos(elevation);
    gl.uniformMatrix3fv(rotation, false, [c,a*s,-b*s, -s,a*c,-b*c, 0,b,a]);
    gl.uniform1f(height, z);
    gl.uniform1i(layer, index);
    gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
  };
}

// Verplaats het meetpunt langs de draaiende rand, terwijl de tekst op zijn plek blijft.
function marker(group, dx, dy) {
  const dot = group.querySelector('circle'), line = group.querySelector('path');
  const original = line.getAttribute('d');
  const end = original.slice(original.indexOf('L'));
  const x0 = dot.cx.baseVal.value, y0 = dot.cy.baseVal.value;
  return (yaw, elevation, z) => {
    if (yaw == null) {
      dot.removeAttribute('transform');
      line.setAttribute('d',original);
      return;
    }
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const distance = 134 / Math.max(Math.abs(c*dx+s*dy), Math.abs(c*dy-s*dx));
    const x = 320 + dx*distance;
    const y = 270 - (z+16)*Math.cos(elevation) - dy*distance*Math.sin(elevation);
    dot.setAttribute('transform', `translate(${x-x0} ${y-y0})`);
    line.setAttribute('d', `M${x} ${y}${end}`);
  };
}

function init(art) {
  const canvas = art.querySelector('canvas');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const traces = art.querySelectorAll('.dev-trace');
  const markers = [
    marker(traces[0], 1, .34),
    marker(traces[1], -1, -.17),
    marker(traces[2], 1, -.29),
  ];
  let gl, drawPlate, frame, lastTime, visible = false;
  let time = 0, yaw = 0, pitch = 0, pointer = null, returnAt = 0;

  function draw() {
    gl.clear(gl.COLOR_BUFFER_BIT);
    const elevation = .515 + .047 * Math.sin(time*.7) + pitch;
    const gap = 122 + 10*Math.sin(time*1.22);
    // De platen zijn convex en vrij van elkaar. Teken het glas van achter naar voren.
    for (let i = 2; i >= 0; i--) {
      const turn = Math.PI/4 + yaw + .215*Math.sin(time*.8) + .118*Math.sin(time*1.35-i*1.85);
      const z = (1-i)*gap + 5*Math.sin(time*1.45+i*.85);
      drawPlate(i, turn, elevation, z);
      markers[i](turn, elevation, z);
    }
  }

  function tick(now) {
    frame = requestAnimationFrame(tick);
    const elapsed = now - (lastTime ?? now);
    if (lastTime != null && elapsed < 15) return;
    lastTime = now;
    const delta = Math.min(elapsed, 50) / 1000;
    time += delta;
    // Na het draaien rustig terug naar de leesbare kant.
    if (time > returnAt && (yaw || pitch)) {
      const damping = Math.exp(-2.2 * delta);
      yaw *= damping;
      pitch *= damping;
      if (Math.abs(yaw) + Math.abs(pitch) < .0001) yaw = pitch = 0;
    }
    draw();
  }

  function resize() {
    if (!drawPlate || !visible || reduce.matches) return;
    const scale = Math.min(Math.max(1.6, devicePixelRatio), 2, 1200 / art.clientWidth);
    canvas.width = Math.round(art.clientWidth * scale);
    canvas.height = Math.round(art.clientHeight * scale);
    gl.viewport(0,0,canvas.width,canvas.height);
    draw();
  }

  function sync() {
    cancelAnimationFrame(frame);
    lastTime = null;
    if (reduce.matches || gl?.isContextLost()) {
      canvas.hidden = true;
      art.classList.remove('is-live');
      markers.forEach(reset => reset());
      return;
    }
    if (!visible || document.hidden) return;
    if (!drawPlate) {
      gl = canvas.getContext('webgl2', {alpha:true, antialias:true, depth:false});
      if (!gl) return;
      try {
        drawPlate = renderer(gl);
      } catch (error) {
        console.warn('WebGL', error);
        return;
      }
    }
    if (canvas.hidden) {
      resize();
      canvas.hidden = false;
      art.classList.add('is-live');
    }
    if (pointer == null) frame = requestAnimationFrame(tick);
  }

  function orbit(x, y) {
    returnAt = time + 1.6;
    yaw = Math.atan2(Math.sin(yaw+x), Math.cos(yaw+x));
    pitch = Math.max(-.17, Math.min(.13, pitch+y));
    draw();
  }
  canvas.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    pointer = e;
    sync();
  });
  canvas.addEventListener('pointermove', e => {
    if (pointer?.pointerId !== e.pointerId) return;
    orbit((e.clientX-pointer.clientX)*5/canvas.clientWidth, (e.clientY-pointer.clientY)/canvas.clientHeight);
    pointer = e;
  });
  canvas.addEventListener('lostpointercapture', () => { pointer = null; sync(); });
  canvas.addEventListener('keydown', e => {
    const delta = {ArrowLeft:[-.2,0],ArrowRight:[.2,0],ArrowUp:[0,-.04],ArrowDown:[0,.04]}[e.key];
    if (!delta) return;
    e.preventDefault();
    orbit(...delta);
  });

  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); drawPlate = null; sync(); });
  canvas.addEventListener('webglcontextrestored', sync);
  document.addEventListener('visibilitychange', sync);
  reduce.addEventListener('change', sync);
  new ResizeObserver(resize).observe(art);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }).observe(art);
}

init(document.querySelector('.dev-art'));

// Werkwijze: de lijn vult zich tijdens het scrollen en de stap in beeld licht op.
function steps(list) {
  if (!list) return;
  const items = [...list.children];
  const live = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let frame = 0, offset = 46;
  function update() {
    frame = 0;
    const line = innerHeight * .55;
    const dot = li => li.getBoundingClientRect().top + offset;
    const first = dot(items[0]), last = dot(items.at(-1));
    list.style.setProperty('--p', Math.min(1, Math.max(0, (line - first) / (last - first))).toFixed(4));
    items.forEach((li, i) => li.classList.toggle('on', dot(li) <= line || (i === 0 && first > line)));
  }
  // De lijn stopt bij de laatste stip.
  function measure() {
    offset = parseFloat(getComputedStyle(list).getPropertyValue('--dot')) || 46;
    list.style.setProperty('--rail-end', items.at(-1).offsetHeight - offset + 'px');
    if (live) update();
  }
  new ResizeObserver(measure).observe(list);
  if (!live) return;
  const onScroll = () => { frame ||= requestAnimationFrame(update); };
  new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting) { addEventListener('scroll', onScroll, {passive: true}); update(); }
    else removeEventListener('scroll', onScroll);
  }).observe(list);
  list.classList.add('is-live');
}

steps(document.querySelector('.dev-steps-list'));
