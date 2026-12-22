// Hero van /api: Wix in het midden van een glazen printplaat, met de systemen eromheen.
// Signalen lopen over de banen heen en weer; de meetlijnen vertellen wat er gebeurt.
import { stage, drawing, picture, wixLogo, viewMatrix, project } from '/assets/glas.js';

const EN = document.documentElement.lang === 'en';
const BOARD = 206, PITCH = 141, TILE = 45, CORE = 58;
const YAW = .62, TILT = .84;

// x, y: plek in het raster. side: bij welke meetlijn het systeem hoort. back: het signaal komt van het systeem naar Wix.
// De volgorde is die van de logo's in assets/api/logos.webp.
const SYSTEMS = [
  { name: 'Moneybird',    x: 1,  y: 0,  side: 0, nl: 'factuur aangemaakt',     en: 'invoice created' },
  { name: 'Exact',        x: -1, y: 0,  side: 2, nl: 'boeking verwerkt',       en: 'entry posted' },
  { name: 'Mollie',       x: 0,  y: 1,  side: 1, nl: 'betaling ontvangen',     en: 'payment received', back: true },
  { name: 'HubSpot',      x: 0,  y: -1, side: 3, nl: 'contact bijgewerkt',     en: 'contact updated' },
  { name: 'Mailchimp',    x: 1,  y: 1,  side: 0, nl: 'nieuwe inschrijving',    en: 'new subscriber' },
  { name: 'Realworks',    x: -1, y: 1,  side: 1, nl: 'woning bijgewerkt',      en: 'listing updated', back: true },
  { name: 'e-Boekhouden', x: -1, y: -1, side: 2, nl: 'omzet geboekt',          en: 'revenue booked' },
  { name: 'Slack',        x: 1,  y: -1, side: 3, nl: 'melding verstuurd',      en: 'message sent' },
];
const ORDER = [0, 6, 2, 7, 4, 1, 5, 3];
const TRAVEL = .95, EVERY = 1.15;

// De baan van het midden naar een tegel: recht naar de zijkanten, met een knik van 45° naar de hoeken.
function route({ x, y }, shift = 0) {
  if (!x) return [[shift, 0], [shift, y*PITCH]];
  if (!y) return [[0, shift], [x*PITCH, shift]];
  const s = shift * .7;
  return [[x*30 + s*x, y*30 - s*y], [x*PITCH + s*x, y*PITCH - s*y]];
}
const along = ([a, b], t) => [a[0] + (b[0]-a[0])*t, a[1] + (b[1]-a[1])*t];

const board = () => drawing(1024, ctx => {
  ctx.translate(512, 512);
  ctx.scale(512/BOARD, 512/BOARD);
  ctx.strokeStyle = ctx.shadowColor = '#fff';
  ctx.shadowBlur = 5;
  ctx.lineWidth = 1.5;
  const line = points => { ctx.beginPath(); points.forEach(p => ctx.lineTo(...p)); ctx.stroke(); };
  const ring = (x, y, r = 2.6) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI*2); ctx.stroke(); };
  for (const system of SYSTEMS) for (const shift of [-14, -7, 0, 7, 14]) line(route(system, shift));
  // Losse banen langs de rand, alleen voor het printplaatgevoel.
  ctx.lineWidth = 1.1;
  for (let side = 0; side < 4; side++) {
    for (const flip of [-1, 1]) for (let i = 0; i < 4; i++) {
      const x = flip * (57 + i*8);
      const end = [104, 122, 92, 134][i];
      line([[x, BOARD], [x, end + 12], [x + flip*(i < 2 ? -5 : 5), end + 7], [x + flip*(i < 2 ? -5 : 5), end + 3]]);
      ring(x + flip*(i < 2 ? -5 : 5), end);
    }
    ctx.rotate(Math.PI/2);
  }
});

function init(art) {
  const labels = [...art.querySelectorAll('.api-label')].map(group => ({
    group,
    dot: group.querySelector('circle'),
    line: group.querySelector('path'),
    name: group.querySelector('text'),
    text: group.querySelector('.api-what'),
    // Het vaste deel van de lijn, van de knik tot onder de tekst.
    end: group.querySelector('path').getAttribute('d').replace(/^M[^L]*/, ''),
  }));
  const state = SYSTEMS.map((s, i) => ({ ...s, hop: 0, speed: 0, glow: 0, phase: i*1.7 }));
  const shown = [0, 2, 6, 7];      // welk systeem elke meetlijn nu toont
  const signals = [];
  let core = 0, next = .5, turn = 0, matrix;

  const send = i => {
    if (signals.some(s => s.i === i)) return;
    signals.push({ i, t: 0 });
    if (state[i].back) state[i].speed = 60;
  };

  function write(i) {
    const label = labels[state[i].side];
    shown[state[i].side] = i;
    label.name.textContent = state[i].name;
    label.text.textContent = EN ? state[i].en : state[i].nl;
    return label;
  }
  shown.forEach(write);

  function show(i) {
    const label = write(i);
    label.group.classList.remove('is-new');
    label.group.getBoundingClientRect();
    label.group.classList.add('is-new');
  }

  function frame({ time, delta, yaw, pitch, begin, board, slab }) {
    if (delta && (next -= delta) <= 0) {
      send(ORDER[turn++ % ORDER.length]);
      next = EVERY;
    }
    const pulses = new Float32Array(24), tiles = new Float32Array(36);
    for (let k = signals.length - 1; k >= 0; k--) {
      const signal = signals[k], system = state[signal.i];
      signal.t += delta / TRAVEL;
      if (signal.t >= 1) {
        signals.splice(k, 1);
        if (system.back) core = 1;
        else { system.speed = 75; system.glow = 1; }
        show(signal.i);
        continue;
      }
      const eased = signal.t*signal.t*(3 - 2*signal.t);
      const [x, y] = along(route(system), system.back ? 1 - eased : eased);
      pulses.set([x, y, Math.min(1, 6*signal.t, 6*(1 - signal.t))], (k % 8)*3);
      if (system.back) system.glow = Math.max(system.glow, 1 - signal.t*2);
      else core = Math.max(core, .7 - signal.t*2);
    }
    core *= Math.exp(-2.4*delta);
    for (const s of state) {
      s.speed += (-170*s.hop - 9*s.speed) * delta;
      s.hop += s.speed * delta;
      s.glow *= Math.exp(-1.9*delta);
      s.z = 34 + 3.5*Math.sin(time*1.1 + s.phase) + s.hop;
      s.pos = [s.x*PITCH, s.y*PITCH, s.z];
    }
    const coreZ = 47 + 4*Math.sin(time*.9);
    state.forEach((s, i) => tiles.set([s.pos[0], s.pos[1], TILE, s.z], i*4));
    tiles.set([0, 0, CORE, coreZ], 32);

    matrix = viewMatrix(YAW + yaw + .10*Math.sin(time*.55), TILT + pitch + .03*Math.sin(time*.7));
    begin(matrix);
    board(pulses, tiles);
    slab({ kind: 2, size: [BOARD, BOARD, 13], round: [34, 6], pos: [0, 0, -14], map: 'board' });
    // Van achter naar voren.
    const depth = p => matrix[2]*p[0] + matrix[5]*p[1];
    const order = state.map((s, i) => ({ d: depth(s.pos), i }));
    order.push({ d: 0, i: -1 });
    for (const { i } of order.sort((a, b) => a.d - b.d)) {
      if (i < 0) {
        slab({ kind: 0, size: [CORE, CORE, 15], round: [21, 5.5], pos: [0, 0, coreZ], map: 'wix', glow: core });
      } else {
        const s = state[i];
        slab({ kind: 1, size: [TILE, TILE, 10], round: [16, 4], pos: s.pos, map: 'logos', cell: [i%4/4, (i>>2)/2, .25, .5], glow: Math.min(1, s.glow) });
      }
    }

    labels.forEach((label, side) => {
      const s = state[shown[side]];
      // Het meetpunt zit op de hoek van de tegel die naar de tekst wijst.
      const corner = [[1,1],[-1,1],[-1,-1],[1,-1]].map(([a, b]) => project(matrix, [s.pos[0] + a*(TILE-9), s.pos[1] + b*(TILE-9), s.z + 10]));
      const reach = ([x, y]) => (side % 3 ? -x : x) + (side < 2 ? -y : y)*(side === 3 ? 2.4 : .6);
      // Pas naar een andere hoek als die duidelijk beter uitkomt, zodat de lijn niet heen en weer springt.
      const best = corner.reduce((a, c, k) => reach(c) > reach(corner[a]) ? k : a, 0);
      if (label.corner == null || reach(corner[best]) > reach(corner[label.corner]) + 25) label.corner = best;
      const [x, y] = corner[label.corner].map(v => v.toFixed(1));
      label.dot.setAttribute('cx', x);
      label.dot.setAttribute('cy', y);
      label.line.setAttribute('d', `M${x} ${y}${label.end}`);
    });
  }

  let hovered = -1;
  function point(x, y, click) {
    if (!matrix) return;
    const i = state.findIndex(s => {
      const [a, b] = project(matrix, s.pos);
      return Math.abs(a - x) < 48 && Math.abs(b - y) < 38;
    });
    if (i >= 0 && (click || i !== hovered)) { send(i); next = EVERY; }
    hovered = i;
  }

  stage(art, {
    images: async () => ({ logos: await picture('/assets/api/logos.webp'), wix: wixLogo(), board: board() }),
    frame, point,
  });
}

init(document.querySelector('.api-art'));
