/**
 * Les dessins des thèmes de fêtes (petits SVG) et leur place sur l'accueil.
 * Les positions sont données sur un téléphone de 390 points de large (x de 0 à 390) :
 * - zone « top » : en haut de l'accueil (y depuis le haut) ;
 * - zone « button » : autour du gros bouton Publier (son centre est en x 195, y 225) ;
 * - zone « card » : posé sur la carte « Je ne sais pas quoi poster » (son bord haut est en y 403).
 * Chaque dessin est tracé autour de son point (0, 0) et a sa petite animation, très légère.
 */
import type { SeasonId } from './seasons';

export type Zone = 'top' | 'button' | 'card';
export type Anim =
  | 'fall' | 'float' | 'conf' | 'twinkle' | 'sparkle' | 'burst' | 'swing' | 'sway' | 'wig'
  | 'note' | 'leaf' | 'bat' | 'bob' | 'spin' | 'wave' | 'flower' | 'breathe' | 'none';

export interface DecorItem {
  zone: Zone;
  /** Point du dessin, sur l'accueil de 390 de large. */
  x: number;
  y: number;
  /** Cadre du dessin autour de son point : [gauche, haut, largeur, hauteur]. */
  vb: [number, number, number, number];
  svg: string;
  anim: Anim;
  /** Décalage de l'animation (0 à 1) : les éléments ne bougent pas tous en même temps. */
  phase: number;
  /** Effet de profondeur au défilement : 0 = suit la page, 0.3 = traîne un peu derrière. */
  k: number;
  /** « p » : x proportionnel à la largeur (guirlande) ; « stretch » : toute la largeur de la carte. */
  anchor?: 'p' | 'stretch';
}

// ---------- Petits dessins (tracés autour de 0, 0) ----------

const n = (v: number) => Number(v.toFixed(1));

function flake(s: number, c = '#9FC3B2', o = 0.8): string {
  let d = '';
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3, ex = Math.cos(a) * s, ey = Math.sin(a) * s;
    d += `M0 0L${n(ex)} ${n(ey)}`;
    const bx = ex * 0.6, by = ey * 0.6;
    for (const k of [-1, 1]) { const b = a + k * 0.7; d += `M${n(bx)} ${n(by)}L${n(bx + Math.cos(b) * s * 0.3)} ${n(by + Math.sin(b) * s * 0.3)}`; }
  }
  return `<path d="${d}" stroke="${c}" stroke-width="${n(Math.max(1, s / 7))}" stroke-linecap="round" opacity="${o}" fill="none"/>`;
}
const heart = (s: number, c: string, o = 1, rot = 0) =>
  `<path transform="rotate(${rot}) scale(${n(s / 20)}) translate(0 -11)" d="M0 6C-3-4-18-3-18 7C-18 15-8 21 0 28C8 21 18 15 18 7C18-3 3-4 0 6Z" fill="${c}" opacity="${o}"/>`;
function star(r: number, c: string, o = 1): string {
  const p: string[] = [];
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r; p.push(`${n(Math.cos(a) * rr)},${n(Math.sin(a) * rr)}`); }
  return `<polygon points="${p.join(' ')}" fill="${c}" opacity="${o}"/>`;
}
const sparkle = (r: number, c: string, o = 1) => `<path d="M0 ${-r}Q0 0 ${r} 0Q0 0 0 ${r}Q0 0 ${-r} 0Q0 0 0 ${-r}Z" fill="${c}" opacity="${o}"/>`;
const dot = (r: number, c: string, o = 1) => `<circle r="${r}" fill="${c}" opacity="${o}"/>`;
const leaf = (s: number, c: string, rot: number) =>
  `<g transform="rotate(${rot}) scale(${n(s / 20)})" opacity=".9"><path d="M0-20C12-12 14 6 0 20C-14 6-12-12 0-20Z" fill="${c}"/><path d="M0-17L0 22M0-4L6-9M0 4L-6-1M0 10L5 6" stroke="#fff" stroke-opacity=".45" stroke-width="1.2" fill="none"/></g>`;
const maple = (s: number, c: string, rot: number) =>
  `<g transform="rotate(${rot}) scale(${n(s / 20)})" opacity=".9"><path d="M0-20L4-10L11-14L9-4L18-5L12 3L16 7L4 6L2 14L0 22L-2 14L-4 6L-16 7L-12 3L-18-5L-9-4L-11-14L-4-10Z" fill="${c}"/></g>`;
const note = (s: number, c: string, o: number, rot: number) =>
  `<g transform="rotate(${rot}) scale(${n(s / 20)})" opacity="${o}" fill="${c}"><ellipse cx="-4" cy="14" rx="6" ry="4.5" transform="rotate(-20 -4 14)"/><rect x="1" y="-14" width="2.4" height="28"/><path d="M3.4-14C10-11 13-6 10 2C11-5 7-8 3.4-8Z"/></g>`;
const note2 = (s: number, c: string, o: number, rot: number) =>
  `<g transform="rotate(${rot}) scale(${n(s / 20)})" opacity="${o}" fill="${c}"><ellipse cx="-8" cy="14" rx="6" ry="4.5" transform="rotate(-20 -8 14)"/><ellipse cx="14" cy="10" rx="6" ry="4.5" transform="rotate(-20 14 10)"/><rect x="-3" y="-14" width="2.4" height="28"/><rect x="19" y="-18" width="2.4" height="28"/><path d="M-3-14L21.4-18L21.4-12L-3-8Z"/></g>`;
function egg(s: number, c: string, deco: 'z' | 'd' | 's', rot: number): string {
  const art = deco === 'z'
    ? '<path d="M-14 2L-9-3L-4 2L1-3L6 2L11-3L15 1" stroke="#fff" stroke-width="2.2" fill="none" opacity=".85"/>'
    : deco === 'd'
      ? '<circle cx="-6" cy="-4" r="2" fill="#fff" opacity=".85"/><circle cx="5" cy="-9" r="1.8" fill="#fff" opacity=".85"/><circle cx="7" cy="5" r="2.2" fill="#fff" opacity=".85"/><circle cx="-4" cy="12" r="1.8" fill="#fff" opacity=".85"/>'
      : '<path d="M-15 4C-5 0 5 0 15 4" stroke="#fff" stroke-width="2.5" fill="none" opacity=".85"/><path d="M-14 10C-5 6 5 6 14 10" stroke="#fff" stroke-width="1.4" fill="none" opacity=".7"/>';
  // Le point (0, 0) est sous l'œuf : il se dandine posé sur la carte.
  return `<g transform="rotate(${rot}) scale(${n(s / 20)}) translate(0 -21)"><path d="M0-20C10-20 15-2 15 6C15 15 8 21 0 21C-8 21-15 15-15 6C-15-2-10-20 0-20Z" fill="${c}"/>${art}</g>`;
}
function flower(r: number, c: string, ctr = '#F2B66D'): string {
  let s = '';
  for (let i = 0; i < 5; i++) {
    const a = (i * 2 * Math.PI) / 5 - Math.PI / 2, x = Math.cos(a) * r * 0.55, y = Math.sin(a) * r * 0.55;
    s += `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(r * 0.5)}" ry="${n(r * 0.36)}" transform="rotate(${n((a * 180) / Math.PI)} ${n(x)} ${n(y)})" fill="${c}"/>`;
  }
  return `${s}<circle r="${n(r * 0.22)}" fill="${ctr}"/>`;
}
const holly = (s: number, rot: number) =>
  `<g transform="rotate(${rot}) scale(${n(s / 20)})"><path d="M0 0C-6-4-12-3-20-8C-18-4-21-1-19 2C-23 3-24 6-22 9C-15 6-8 6 0 0Z" fill="#2F7658"/><path d="M0 0C6-4 12-3 20-8C18-4 21-1 19 2C23 3 24 6 22 9C15 6 8 6 0 0Z" fill="#3E8A68"/><circle cx="-3" cy="2" r="4" fill="#C9564C"/><circle cx="4" cy="3" r="4" fill="#D96B61"/><circle cx="0" cy="-3" r="4" fill="#B84A41"/><circle cx="-1.5" cy="-4.2" r="1.2" fill="#fff" opacity=".6"/></g>`;
const pumpkin = (s: number) =>
  `<g transform="scale(${n(s / 20)}) translate(0 -15)"><ellipse cx="-7" cy="2" rx="9" ry="12" fill="#E39A4F"/><ellipse cx="7" cy="2" rx="9" ry="12" fill="#E39A4F"/><ellipse cx="0" cy="2" rx="9" ry="13" fill="#F0AE62"/><path d="M0-10C0-15 2-18 5-19" stroke="#4E6B57" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M2-13C6-17 11-15 12-12C8-12 5-12 2-13Z" fill="#5E8A6C"/></g>`;
const bat = (s: number, o: number) =>
  `<path transform="scale(${n(s / 20)})" d="M0-3C2-6 3-6 4-4C9-9 16-8 20-4C16-3 15 0 16 3C12 0 9 1 7 4C5 2 3 2 0 4C-3 2-5 2-7 4C-9 1-12 0-16 3C-15 0-16-3-20-4C-16-8-9-9-4-4C-3-6-2-6 0-3Z" fill="#3D3A44" opacity="${o}"/>`;
function burst(r: number, c: string, o: number): string {
  let s = '';
  for (let i = 0; i < 14; i++) {
    const a = (i * Math.PI * 2) / 14;
    s += `<line x1="${n(Math.cos(a) * r * 0.35)}" y1="${n(Math.sin(a) * r * 0.35)}" x2="${n(Math.cos(a) * r)}" y2="${n(Math.sin(a) * r)}" stroke="${c}" stroke-width="1.8" stroke-linecap="round"/><circle cx="${n(Math.cos(a) * r * 1.12)}" cy="${n(Math.sin(a) * r * 1.12)}" r="1.6" fill="${c}"/>`;
  }
  return `<g opacity="${o}">${s}</g>`;
}
/** Boule de Noël suspendue : (0, 0) est le haut du fil, pour qu'elle se balance depuis là. */
const bauble = (r: number, c: string, len: number) =>
  `<line x1="0" y1="0" x2="0" y2="${len - r}" stroke="#B9A06A" stroke-width="1"/><rect x="${n(-r * 0.3)}" y="${n(len - r - 3)}" width="${n(r * 0.6)}" height="4" rx="1" fill="#C8AE70"/><circle cy="${len}" r="${r}" fill="${c}"/><path d="M${-r} ${len}Q0 ${n(len + r * 0.35)} ${r} ${len}" stroke="#fff" stroke-opacity=".45" stroke-width="1.5" fill="none"/><ellipse cx="${n(-r * 0.35)}" cy="${n(len - r * 0.4)}" rx="${n(r * 0.22)}" ry="${n(r * 0.3)}" fill="#fff" opacity=".55"/>`;
function firBranch(): string {
  let needles = '';
  for (let i = 0; i < 26; i++) {
    const t = i / 25, bx = t * 120, by = -Math.sin(t * 2.5) * 10;
    for (const k of [-1, -0.4, 0.4, 1]) needles += `<path d="M${n(bx)} ${n(by)}l${n(-10 + 5 * t)} ${n(k * (17 - 7 * t))}" stroke="${k > 0 ? '#2F7658' : k < -0.5 ? '#4E9A76' : '#3E8A68'}" stroke-width="2.6" stroke-linecap="round"/>`;
  }
  // (0, 0) est le bout attaché au bord de l'écran ; la branche part vers la gauche.
  return `<g transform="rotate(172) scale(1.3)"><path d="M0 0Q60-14 120-6" stroke="#6B5843" stroke-width="2.4" fill="none"/>${needles}</g>`;
}
/** Étiquette suspendue (fête des mères, des pères, Black Friday) : (0, 0) est le haut du fil. */
function hangTag(lines: [string, string], bg: string, border: string, ink: string, icon: string, string: string): string {
  return `<defs><linearGradient id="f${ink.slice(1)}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${string}" stop-opacity="0"/><stop offset="1" stop-color="${string}"/></linearGradient></defs>`
    + `<rect x="-0.6" y="0" width="1.2" height="58" fill="url(#f${ink.slice(1)})"/>`
    + `<g transform="translate(-6 104) rotate(-9)"><rect x="-40" y="-46" width="80" height="92" rx="10" fill="${bg}" stroke="${border}" stroke-width="1.2"/><circle cx="8" cy="-36" r="4" fill="#F8FAF7" stroke="${string}"/>${icon}`
    + `<text x="0" y="14" fill="${ink}" font-family="Georgia, serif" font-weight="600" font-size="12.5" text-anchor="middle">${lines[0]}</text>`
    + `<text x="0" y="33" fill="${ink}" font-family="Georgia, serif" font-style="italic" font-weight="700" font-size="18" text-anchor="middle">${lines[1]}</text></g>`;
}
function snowCap(width: number): string {
  // Tracé sur la largeur de la carte, de 0 à width ; y = 0 est le bord haut de la carte.
  let d = 'M2 10Q-2 -8 22 -10';
  let x = 22, i = 0;
  const steps = [42, 36, 50, 38, 46, 40, 44, 34];
  while (x < width - 30) { const w = steps[i++ % steps.length]; d += `Q${x + w / 2} -19 ${x + w} -10`; x += w; }
  d += `Q${width + 2} -8 ${width - 2} 10L${width - 2} 2L2 2Z`;
  const drips = [70, 150, 255, 320].filter((dx) => dx < width - 10)
    .map((dx) => `<path d="M${dx - 8} 1Q${dx} 17 ${dx + 8} 1Z" fill="#fff"/>`).join('');
  return `<path d="${d}" fill="#fff"/>${drips}`;
}
function muguet(): string {
  const bells = [[24, -40], [27, -54], [31, -66], [36, -76], [40, -84]].map(([x, y], i) => {
    const r = 9 - i * 0.9, s = n((2 * r - 4) / 3);
    return `<path d="M${x} ${y}q10 0 11 10" stroke="#4E8A64" stroke-width="1.4" fill="none"/><path d="M${n(x + 11 - r)} ${n(y + 10 + r)}a${n(r)} ${n(r)} 0 0 1 ${n(2 * r)} 0l-2 3l-${s} -2l-${s} 2l-${s} -2l-2 -3Z" fill="#fff" stroke="#C9DDD0" stroke-width="1"/>`;
  }).join('');
  // (0, 0) est le pied de la tige : le brin se balance depuis là.
  return `<g transform="translate(-16 -40) rotate(-8)"><path d="M10 40C-10 10-8-40 20-90C-2-40 0 0 22 40Z" fill="#5E9C76" opacity=".9"/><path d="M14 40C34 0 40-40 30-80C46-40 40 0 24 42Z" fill="#7DB592" opacity=".85"/><path d="M16 40C14 0 20-50 42-86" stroke="#4E8A64" stroke-width="2" fill="none"/>${bells}</g>`;
}
const bowTie =
  '<path d="M-3-6L-30-17C-34-18-36-15-36-11L-36 11C-36 15-34 18-30 17L-3 6Z" fill="#3E5A78"/><path d="M3-6L30-17C34-18 36-15 36-11L36 11C36 15 34 18 30 17L3 6Z" fill="#3E5A78"/><path d="M-30-12L-8-3M-30 0L-8 0M-30 12L-8 3M30-12L8-3M30 0L8 0M30 12L8 3" stroke="#6E8AA8" stroke-width="1.2" opacity=".7"/><rect x="-8" y="-8" width="16" height="16" rx="4" fill="#2F4862"/>';
function sun(): string {
  let rays = '';
  for (let i = 0; i < 12; i++) {
    const a = (i * 30 * Math.PI) / 180, r2 = i % 2 ? 35 : 40;
    rays += `<line x1="${n(Math.cos(a) * 27)}" y1="${n(Math.sin(a) * 27)}" x2="${n(Math.cos(a) * r2)}" y2="${n(Math.sin(a) * r2)}" stroke="#F2B66D" stroke-width="3" stroke-linecap="round"/>`;
  }
  return rays;
}
const sunDisc = '<defs><radialGradient id="sunG"><stop offset="0" stop-color="#FBE3A8"/><stop offset="1" stop-color="#F2B66D" stop-opacity=".6"/></radialGradient></defs><circle r="21" fill="#F6C77E"/><circle r="21" fill="url(#sunG)"/>';
const wave = '<g stroke="#7CC0B4" stroke-width="2" fill="none" stroke-linecap="round" opacity=".7"><path d="M-24 -6q8-7 16 0t16 0t16 0"/><path d="M-12 6q8-7 16 0t16 0"/></g>';

// ---------- Placement ----------

/** Petit générateur déterministe : les confettis ont toujours la même place (pas de saut d'un écran à l'autre). */
function rand(a: number, b: number, seed: number): number {
  let x = Math.sin(seed * 9301 + 49297) * 233280;
  x -= Math.floor(x);
  return a + x * (b - a);
}
const box = (r: number): [number, number, number, number] => [-r, -r, 2 * r, 2 * r];
const K = (i: number) => n(0.12 + (i % 4) * 0.09);

type Spot = [x: number, y: number, ...rest: number[]];
function scatter(zone: Zone, anim: Anim, spots: Spot[], draw: (...a: number[]) => string, r: (s: Spot) => number): DecorItem[] {
  return spots.map((s, i) => ({ zone, x: s[0], y: s[1], vb: box(r(s)), svg: draw(...s.slice(2)), anim, phase: (i * 0.37) % 1, k: K(i) }));
}
const one = (zone: Zone, x: number, y: number, vb: [number, number, number, number], svg: string, anim: Anim, phase = 0, k = 0): DecorItem => ({ zone, x, y, vb, svg, anim, phase, k });

function confetti(count: number, area: [number, number, number, number], cols: string[], seed: number): DecorItem[] {
  return Array.from({ length: count }, (_, i) => {
    const x = rand(area[0], area[2], seed + i), y = rand(area[1], area[3], seed + i + 99), c = cols[i % cols.length], rot = Math.round(rand(0, 180, seed + i + 7));
    const svg = i % 3 === 0
      ? dot(n(rand(1.8, 3.2, i + seed)), c, 0.85)
      : `<rect x="-2" y="-4.5" width="${n(rand(3, 5, i))}" height="${n(rand(7, 11, i + 3))}" rx="1" fill="${c}" opacity=".85" transform="rotate(${rot})"/>`;
    return { zone: y < 30 ? 'top' : 'button', x, y, vb: box(9), svg, anim: 'conf' as Anim, phase: (i * 0.29) % 1, k: K(i) };
  });
}

function garland(): DecorItem[] {
  const y0 = -7, sag = 9, cols = ['#D96B61', '#F2B66D', '#2F7658', '#F2B66D'];
  let d = '';
  for (let i = 0; i <= 60; i++) { const t = i / 60; d += `${i ? 'L' : 'M'}${n(-10 + t * 410)} ${n(y0 + sag * 4 * t * (1 - t) + Math.sin(t * 18) * 1.2)}`; }
  const wire: DecorItem = { zone: 'top', x: 0, y: 0, vb: [0, -10, 390, 30], svg: `<path d="${d}" stroke="#4E6B57" stroke-width="1.4" fill="none" opacity=".7"/>`, anim: 'none', phase: 0, k: 0, anchor: 'stretch' };
  const bulbs: DecorItem[] = [];
  for (let i = 1; i < 15; i++) {
    const t = i / 15, x = -10 + t * 410, y = y0 + sag * 4 * t * (1 - t), c = cols[i % cols.length];
    bulbs.push({ zone: 'top', x: n(x), y: n(y), vb: [-12, -3, 24, 24], anim: 'twinkle', phase: (i * 0.41) % 1, k: 0, anchor: 'p',
      svg: `<circle cy="9" r="11" fill="${c}" opacity=".18"/><rect x="-2.2" y="0" width="4.4" height="4" rx="1" fill="#8A9A90"/><ellipse cy="9" rx="4.2" ry="5.6" fill="${c}"/><ellipse cx="-1.3" cy="7.2" rx="1.2" ry="1.8" fill="#fff" opacity=".6"/>` });
  }
  return [wire, ...bulbs];
}

const flakes = (spots: Spot[], c?: string, o?: number) => scatter('button', 'fall', spots, (s) => flake(s, c, o), (s) => s[2] + 3);

/** Les dessins d'un thème. Pour Noël, `variant` choisit la version (0 guirlande, 1 neige, 2 sapin). */
export function seasonItems(id: SeasonId, variant = 0): DecorItem[] {
  switch (id) {
    case 'noel':
      if (variant === 1) return [
        { zone: 'card', x: 20, y: 403, vb: [0, -22, 350, 42], svg: snowCap(350), anim: 'none', phase: 0, k: 0, anchor: 'stretch' },
        ...scatter('top', 'fall', [[300, 26, 6]], (sz) => flake(sz, '#7FAFC0', 0.9), (sp) => sp[2] + 3),
        ...flakes([[255, 150, 9], [358, 152, 6], [30, 150, 7], [60, 262, 10], [345, 290, 8], [20, 220, 5], [370, 215, 5]], '#7FAFC0', 0.9),
      ];
      if (variant === 2) return [
        one('button', 405, 165, [-170, -45, 180, 90], firBranch(), 'sway'),
        one('button', 322, 173, [-14, -2, 28, 86], bauble(12, '#D96B61', 70), 'swing', 0),
        one('button', 355, 171, [-11, -2, 22, 60], bauble(9, '#F2B66D', 46), 'swing', 0.4),
        one('button', 292, 175, [-9, -2, 18, 34], bauble(7, '#C8AE70', 22), 'swing', 0.8),
        ...scatter('button', 'sparkle', [[350, 250, 6, 0.9], [300, 260, 4, 0.7], [40, 200, 5, 0.6]], (r, o) => sparkle(r, '#E0B45C', o), (s) => s[2] + 2),
      ];
      return [
        ...garland(),
        one('button', 132, 168, [-28, -24, 56, 48], holly(26, -35), 'swing'),
        ...flakes([[362, 152, 7], [30, 150, 6], [352, 300, 9], [40, 330, 5], [330, 210, 5], [70, 255, 8], [372, 380, 5]]),
      ];
    case 'nouvel-an':
      return [
        ...confetti(10, [170, 0, 300, 20], ['#D9AE4E', '#E8C877', '#2F7658', '#C89B3C', '#F0D9A0'], 3),
        ...confetti(14, [295, 145, 390, 390], ['#D9AE4E', '#E8C877', '#C89B3C'], 70),
        ...confetti(8, [0, 135, 48, 320], ['#D9AE4E', '#E8C877', '#2F7658'], 140),
        ...scatter('button', 'sparkle', [[110, 170, 9], [290, 155, 7], [275, 300, 5], [95, 300, 6]], (r) => sparkle(r, '#D9AE4E'), (s) => s[2] + 2),
      ];
    case 'saint-valentin':
      return scatter('button', 'float', [[262, 160, 14, 0.9, 12], [290, 150, 9, 0.8, -10], [320, 146, 6, 0.6, 8], [80, 280, 11, 0.75, -14], [55, 250, 6, 0.55, 10], [350, 300, 10, 0.7, 18], [340, 150, 7, 0.5, -6], [30, 175, 8, 0.5, 0], [370, 390, 6, 0.45, 0]],
        (s, o, rot) => heart(s, s > 8 ? '#D96B61' : '#E8939A', o, rot), (s) => s[2] + 4);
    case 'paques': {
      const grass = [[268, 10], [276, 14], [286, 9], [330, 12], [342, 16], [352, 10], [360, 8], [300, 7]]
        .map(([x, h]) => `<path d="M${x - 300} 0Q${x - 298} ${-h} ${x - 295} ${-h - 4}Q${x - 296} ${-h + 4} ${x - 294} 0Z" fill="#7DB592"/>`).join('');
      return [
        one('card', 300, 404, [-36, -24, 104, 26], grass, 'none'),
        one('card', 296, 405, [-18, -48, 36, 50], egg(15, '#E9C46A', 'z', -8), 'wig', 0),
        one('card', 318, 405, [-22, -52, 44, 54], egg(18, '#B8A7DA', 'd', 6), 'wig', 0.4),
        one('card', 342, 405, [-16, -40, 32, 42], egg(13, '#E8A39A', 's', 14), 'wig', 0.8),
        ...scatter('button', 'flower', [[50, 170, 14, 0], [75, 300, 10, 1], [345, 150, 12, 2], [355, 290, 9, 0], [30, 230, 7, 2]],
          (r, c) => flower(r, ['#F3E6A6', '#E5DCF2', '#F6CBC3'][c]), (s) => s[2] + 2),
      ];
    }
    case 'muguet':
      return [
        one('button', 316, 340, [-34, -140, 84, 146], muguet(), 'sway'),
        ...scatter('button', 'sparkle', [[60, 180, 3], [80, 290, 2.5], [345, 140, 2.5]], (r) => dot(r, '#BFDCC9'), (s) => s[2] + 2),
      ];
    case 'fete-des-meres': {
      const crown = [0, 1, 2, 3, 4].map((i) => {
        const a = ((-128 + i * 17) * Math.PI) / 180, x = n(Math.cos(a) * 80), y = n(Math.sin(a) * 80);
        return `<g transform="translate(${x} ${y})">${flower([13, 10, 12, 9, 11][i], ['#EFA7B0', '#F6CBC3', '#E8939A', '#F3E6A6', '#F6CBC3'][i])}</g>`;
      }).join('') + `<g transform="translate(-77 -35)">${leaf(9, '#7DB592', -60)}</g><g transform="translate(-27 -89)">${leaf(8, '#7DB592', 70)}</g><g transform="translate(27 -85)">${leaf(8, '#5E9C76', 120)}</g>`;
      return [
        one('button', 195, 225, [-100, -105, 200, 80], crown, 'breathe'),
        one('button', 352, 136, [-50, -2, 100, 160], hangTag(['Bonne fête', 'Maman'], '#FBE9EB', '#EFB8BF', '#B5525F', `<g transform="translate(0 -24)">${heart(13, '#E07A86')}</g>`, '#D99AA2'), 'swing', 0, 0),
        ...scatter('button', 'float', [[60, 165, 8, 0.6, -10], [40, 290, 10, 0.6, 12], [350, 300, 7, 0.5, 0], [85, 340, 6, 0.45, 8]], (s, o, rot) => heart(s, '#E8939A', o, rot), (s) => s[2] + 4),
      ];
    }
    case 'fete-des-peres':
      return [
        one('button', 195, 148, [-38, -20, 76, 40], bowTie, 'wig'),
        one('button', 352, 136, [-50, -2, 100, 160], hangTag(['Bonne fête', 'Papa'], '#E8EEF5', '#AFC0D3', '#2F4862', `<g transform="translate(0 -24)">${heart(13, '#3E5A78')}</g>`, '#8FA5BE'), 'swing', 0, 0),
        ...scatter('button', 'sparkle', [[50, 175, 6, 0], [355, 290, 7, 1], [40, 300, 4, 1]], (r, c) => star(r, c ? '#6E8AA8' : '#C8AE70', 0.6), (s) => s[2] + 2),
      ];
    case 'musique':
      return [
        ...scatter('button', 'note', [[275, 160, 18, 0], [310, 150, 13, 1], [352, 168, 9, 0], [75, 285, 14, 1], [350, 300, 12, 0]],
          (s, c) => note(s, c ? '#D98C6A' : '#8C78B8', c ? 0.7 : 0.8, 0), (s) => s[2] + 6),
        one('button', 85, 175, [-22, -22, 44, 44], note2(14, '#8C78B8', 0.6, -6), 'note', 0.3, 0.2),
      ];
    case 'ete':
      return [
        one('button', 336, 178, [-42, -42, 84, 84], sun(), 'spin'),
        one('button', 336, 178, [-22, -22, 44, 44], sunDisc, 'breathe'),
        one('button', 48, 300, [-28, -14, 56, 24], wave, 'wave', 0, 0.15),
        one('button', 352, 382, [-28, -14, 56, 24], wave, 'wave', 0.5, 0.15),
      ];
    case '14-juillet':
      return scatter('button', 'burst', [[300, 150, 26, 0], [45, 162, 14, 1], [70, 230, 16, 1], [78, 300, 12, 0], [350, 290, 14, 2]],
        (r, c) => burst(r, ['#4D6FA8', '#D96B61', '#C8AE70'][c], 0.7), (s) => s[2] * 1.2 + 3);
    case 'automne':
      return [
        ...scatter('button', 'leaf', [[300, 150, 15, 20, 0], [345, 255, 12, -30, 1], [55, 290, 13, 40, 2], [80, 165, 9, -15, 3], [368, 150, 8, 60, 2]],
          (s, rot, c) => maple(s, ['#D9844F', '#C8963E', '#C96F4A', '#D9A04F'][c], rot), (s) => s[2] + 6),
        ...scatter('button', 'leaf', [[270, 300, 10, 70, 0], [35, 220, 9, -40, 1], [368, 330, 8, 20, 2]],
          (s, rot, c) => leaf(s, ['#D9A04F', '#C8963E', '#D9844F'][c], rot), (s) => s[2] + 6),
      ];
    case 'halloween':
      return [
        one('button', 372, 136, [-15, -2, 30, 82],
          '<rect x="-0.5" y="0" width="1" height="62" fill="#9C98A6"/><g transform="translate(0 70)"><ellipse rx="6" ry="7" fill="#3D3A44"/><path d="M-5-3L-12-8M-5 0L-13 0M-5 3L-12 8M5-3L12-8M5 0L13 0M5 3L12 8" stroke="#3D3A44" stroke-width="1.4" stroke-linecap="round"/></g>', 'bob'),
        ...scatter('button', 'bat', [[290, 152, 16, 0.75], [250, 144, 10, 0.55], [60, 175, 12, 0.55]], (s, o) => bat(s, o), (s) => s[2] + 2),
        one('card', 300, 405, [-20, -34, 40, 36], pumpkin(17), 'wig', 0),
        one('card', 334, 405, [-16, -28, 32, 30], pumpkin(13), 'wig', 0.5),
        ...scatter('button', 'sparkle', [[80, 290, 4], [345, 290, 5]], (r) => sparkle(r, '#E39A4F', 0.7), (s) => s[2] + 2),
      ];
    case 'black-friday':
      return [
        one('button', 352, 136, [-50, -2, 100, 160],
          hangTag(['Black', 'Friday'], '#24332B', '#24332B', '#E0C27A', '', '#B9A06A').replace('font-size="12.5"', 'font-size="15"').replace('y="14"', 'y="6"').replace('font-style="italic" font-weight="700" font-size="18"', 'font-weight="700" font-size="15"').replace('y="33"', 'y="24"'),
          'swing'),
        ...scatter('button', 'sparkle', [[268, 146, 6], [360, 290, 5], [60, 190, 5]], (r) => sparkle(r, '#C8AE70', 0.7), (s) => s[2] + 2),
      ];
  }
}
