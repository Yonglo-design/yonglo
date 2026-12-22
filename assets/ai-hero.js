// Hero van /ai: een veld van glazen blokjes dat steeds een andere vorm "denkt".
// Elke vorm hoort bij een meetlijn: chat, tekst, vinkje en grafiek. Klikken gaat naar de volgende vorm.
import { stage, labels, viewMatrix, project } from '/assets/glas.js';

const EN = document.documentElement.lang === 'en';
const N = 11, STEP = 29, HALF = 12.2;     // blokjes per rij, afstand en halve breedte
const HOLD = 3.6;                         // seconden per vorm

// In de volgorde van de meetlijnen in ai.html (daar staan de Nederlandse teksten).
const SHAPES = [
  { en: ['Assistant', 'answers questions'], map: [
    '...........',
    '.#########.',
    '###########',
    '###########',
    '##..#..#.##',
    '###########',
    '###########',
    '.#########.',
    '...###.....',
    '...##......',
    '...#.......'] },
  { en: ['Content', 'writes texts'], map: [
    '...........',
    '.#########.',
    '...........',
    '.#######...',
    '...........',
    '.#########.',
    '...........',
    '.#####.....',
    '...........',
    '.########..',
    '...........'] },
  { en: ['Automation', 'completes tasks'], map: [
    '...........',
    '.........##',
    '........###',
    '.......###.',
    '......###..',
    '##...###...',
    '###.###....',
    '.#####.....',
    '..###......',
    '...#.......',
    '...........'] },
  { en: ['Data', 'finds opportunities'], map: [
    '...........',
    '.........##',
    '.........##',
    '......##.##',
    '......##.##',
    '......##.##',
    '...##.##.##',
    '...##.##.##',
    '##.##.##.##',
    '##.##.##.##',
    '...........'] },
];

function init(art) {
  const tags = labels(art), groups = art.querySelectorAll('.api-label');
  const filled = (shape, c) => SHAPES[shape].map[c.row][c.col] === '#';
  const cubes = Array.from({ length: N*N }, (_, i) => ({ col: i % N, row: Math.floor(i / N) }));
  let current = 0, clock = 1.4;
  for (const c of cubes) c.lit = filled(current, c) ? 1 : 0;
  if (EN) SHAPES.forEach((shape, i) => tags[i].write(...shape.en));

  function next() {
    current = (current + 1) % SHAPES.length;
    clock = 0;
    groups.forEach((group, i) => group.classList.toggle('is-dim', i !== current));
    tags[current].ping();
  }

  function frame({ time, delta, yaw, pitch, begin, slab }) {
    clock += delta;
    if (clock > HOLD) next();
    const matrix = viewMatrix(.24 + yaw + .07*Math.sin(time*.5), .98 + pitch + .02*Math.sin(time*.7));
    begin(matrix);
    for (const c of cubes) {
      // De nieuwe vorm loopt schuin over het veld: eerst een golf, daarna lichten de blokjes op.
      const wait = (c.col + c.row)*.035;
      const target = clock < wait ? c.lit : clock > wait + .25 && filled(current, c) ? 1 : 0;
      c.lit += (target - c.lit)*(1 - Math.exp(-7*delta));
      const wave = Math.exp(-(((clock - wait - .12)*6)**2));
      c.pos = [(c.col - 5)*STEP, (5 - c.row)*STEP, 5*Math.sin(time*1.1 + c.col*.5 + c.row*.35) + c.lit*30 + wave*12];
      c.glow = Math.min(1, c.lit*.95 + wave*.35);
      c.depth = matrix[2]*c.pos[0] + matrix[5]*c.pos[1];
    }
    // Van achter naar voren.
    for (const c of [...cubes].sort((a, b) => a.depth - b.depth)) {
      slab({ kind: 4, size: [HALF, HALF, 11], round: [5, 2.6], pos: c.pos, glow: c.glow });
    }
    const corners = [0, N - 1, N*N - 1, N*N - N].map(i => cubes[i].pos).map(([x, y, z]) => project(matrix, [x, y, z + 11]));
    tags.forEach(tag => tag.point(corners));
  }

  stage(art, { images: async () => ({}), frame, point: (x, y, click) => { if (click) next(); } });
}

init(document.querySelector('.ai-art'));
