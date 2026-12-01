// Sprite in pixel art generati via codice: personaggio emo, nemici del rumore, loot, oggetti di scena.
import { EnemyKind, WAVE_COLOR, WAVE_DARK, Wave } from '../core/config';
import { Ctx, circle, ellipse, flipH, hash2, line, makeCanvas, outlined, px, rect, shade, silhouette } from './pixel';
import { CHAR_IDS, CharId, Dir as CharDir, charFrames, keytarFrames } from './characters';

export const OUTLINE = '#0b0810';

type Dir = CharDir;

// ------------------------------------------------------------------ nemici
function speckle(ctx: Ctx, w: number, h: number, seed: number, color: string, density: number) {
  const data = ctx.getImageData(0, 0, w, h).data;
  ctx.fillStyle = color;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] < 128) continue;
      if (hash2(x, y, seed) < density) ctx.fillRect(x, y, 1, 1);
    }
}

function eyes(ctx: Ctx, x: number, y: number, gap: number, angry = false) {
  rect(ctx, x, y, 2, 2, '#ffffff');
  rect(ctx, x + gap, y, 2, 2, '#ffffff');
  px(ctx, x + 1, y + 1, '#000000');
  px(ctx, x + gap + 1, y + 1, '#000000');
  if (angry) {
    px(ctx, x, y, '#000000');
    px(ctx, x + gap + 1, y, '#000000');
  }
}

function humFrame(f: number): HTMLCanvasElement {
  const col = WAVE_COLOR.sine;
  const [cv, ctx] = makeCanvas(16, 14);
  const rx = [7, 7.5, 7, 6.5][f];
  const ry = [6, 5.5, 6, 6.5][f];
  const cy = 13 - ry;
  ellipse(ctx, 8, cy, rx, ry, WAVE_DARK.sine);
  ellipse(ctx, 8, cy - 0.7, rx - 0.6, ry - 0.9, col);
  ellipse(ctx, 6, cy - ry * 0.45, 2, 1.4, shade(col, 0.55));
  speckle(ctx, 16, 14, 11 + f, shade(col, -0.25), 0.12);
  eyes(ctx, 5, Math.round(cy - 2), 4);
  // bocca a sinusoide
  const my = Math.round(cy + 2);
  for (let x = 4; x <= 11; x++) px(ctx, x, my + Math.round(Math.sin((x + f * 2) * 1.2) * 0.8), '#0b2a33');
  return outlined(cv, OUTLINE);
}

function glitchFrame(f: number): HTMLCanvasElement {
  const col = WAVE_COLOR.square;
  const [base, bctx] = makeCanvas(14, 14);
  rect(bctx, 1, 1, 12, 12, WAVE_DARK.square);
  rect(bctx, 1, 1, 11, 11, col);
  rect(bctx, 2, 2, 4, 2, shade(col, 0.5));
  rect(bctx, 3, 9, 8, 2, shade(col, -0.35));
  for (let i = 0; i < 4; i++) px(bctx, 4 + i * 2, 9, '#ffffff');
  rect(bctx, 3, 5, 3, 3, '#ffffff');
  rect(bctx, 8, 5, 3, 3, '#ffffff');
  rect(bctx, 4 + (f % 2), 6, 1, 1, '#000');
  rect(bctx, 9 + (f % 2), 6, 1, 1, '#000');
  speckle(bctx, 14, 14, 30 + f, shade(col, -0.2), 0.1);
  // fette spostate (glitch)
  const [cv, ctx] = makeCanvas(18, 14);
  for (let y = 0; y < 14; y++) {
    const off = hash2(y, f, 7) < 0.25 ? (hash2(y, f, 9) < 0.5 ? -2 : 2) : 0;
    ctx.drawImage(base, 0, y, 14, 1, 2 + off, y, 14, 1);
  }
  // separazione RGB
  for (let y = 1; y < 13; y += 3) {
    if (hash2(y, f, 3) < 0.5) px(ctx, 1, y, '#3df0ff');
    if (hash2(y, f, 4) < 0.5) px(ctx, 16, y, '#ffe23d');
  }
  return outlined(cv, OUTLINE);
}

function shredFrame(f: number): HTMLCanvasElement {
  const col = WAVE_COLOR.saw;
  const [cv, ctx] = makeCanvas(18, 12);
  // corpo
  rect(ctx, 3, 5, 12, 4, WAVE_DARK.saw);
  rect(ctx, 3, 4, 12, 4, col);
  rect(ctx, 12, 3, 4, 4, col);
  // dente di sega sulla schiena
  for (let i = 0; i < 4; i++) {
    const x0 = 2 + i * 3;
    for (let k = 0; k < 3; k++) rect(ctx, x0 + k, 4 - k, 1, k + 1, shade(col, 0.25));
  }
  // occhio cattivo
  rect(ctx, 13, 4, 2, 1, '#ffffff');
  px(ctx, 14, 4, '#000');
  rect(ctx, 15, 6, 2, 1, '#ffe7c2');
  // armatura
  rect(ctx, 5, 6, 6, 1, '#6b6f80');
  px(ctx, 6, 6, '#b5bacb');
  px(ctx, 9, 6, '#b5bacb');
  // zampe
  const lg = [
    [4, 7, 10, 13],
    [3, 8, 11, 12],
    [4, 7, 10, 13],
    [5, 6, 12, 11],
  ][f];
  for (const x of lg) rect(ctx, x, 9, 1, 2, WAVE_DARK.saw);
  speckle(ctx, 18, 12, 50 + f, shade(col, -0.3), 0.1);
  return outlined(cv, OUTLINE);
}

function wobblerFrame(f: number, size = 1): HTMLCanvasElement {
  const col = WAVE_COLOR.tri;
  const W = Math.round(22 * size);
  const H = Math.round(20 * size);
  const [cv, ctx] = makeCanvas(W, H);
  const lean = [0, 1, 0, -1][f] * size;
  const top = Math.round(2 * size);
  for (let y = top; y < H; y++) {
    const t = (y - top) / (H - top);
    const half = (W / 2 - 1) * Math.min(1, t * 1.15 + 0.08);
    const cx = W / 2 + lean * (1 - t) * 2;
    rect(ctx, Math.round(cx - half), y, Math.round(half * 2), 1, y > H * 0.75 ? WAVE_DARK.tri : col);
  }
  ellipse(ctx, W * 0.38 + lean, H * 0.38, 2 * size, 1.5 * size, shade(col, 0.55));
  speckle(ctx, W, H, 70 + f, shade(col, -0.25), 0.1);
  const ey = Math.round(H * 0.45);
  eyes(ctx, Math.round(W / 2 - 4 * size + lean), ey, Math.max(3, Math.round(5 * size)), true);
  // bocca triangolare
  const my = Math.round(H * 0.68);
  const mw = Math.round(8 * size);
  const mx = Math.round(W / 2 - mw / 2 + lean * 0.5);
  rect(ctx, mx, my, mw, Math.max(2, Math.round(3 * size)), '#16300a');
  for (let i = 0; i < mw; i += 2) px(ctx, mx + i, my, '#ffffff');
  return outlined(cv, OUTLINE);
}

function bossFeedbackFrame(f: number, tint: string, dark: string): HTMLCanvasElement {
  const [cv, ctx] = makeCanvas(40, 40);
  // cavi come tentacoli
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + f * 0.3;
    const x1 = 20 + Math.cos(a) * 19;
    const y1 = 22 + Math.sin(a) * 15;
    line(ctx, 20, 22, x1, y1, '#1b1b22');
    line(ctx, 20, 23, x1, y1 + 1, '#2c2c36');
    circle(ctx, x1, y1, 1.5, dark);
  }
  circle(ctx, 20, 21, 16, '#15141a');
  circle(ctx, 20, 21, 15, dark);
  const pump = f % 2 === 0 ? 0 : 1;
  circle(ctx, 20, 21, 13 - pump, tint);
  circle(ctx, 20, 21, 10 - pump, shade(tint, -0.25));
  circle(ctx, 20, 21, 7, shade(tint, -0.45));
  circle(ctx, 20, 21, 5 + pump, '#f5f5ff');
  circle(ctx, 20, 21, 3, '#000000');
  px(ctx, 19, 19, '#ffffff');
  // bocca urlante
  ellipse(ctx, 20, 33, 6, 2.5, '#000000');
  for (let i = 0; i < 5; i++) px(ctx, 16 + i * 2, 31, '#ffffff');
  speckle(ctx, 40, 40, 90 + f, shade(tint, 0.3), 0.04);
  return outlined(cv, OUTLINE);
}

/** LARSEN: uomo-uccello in giacca che urla nel microfono (omaggio al video di "Larsen" di Caparezza) */
function bossLarsenFrame(f: number, tint: string, dark: string): HTMLCanvasElement {
  const [cv, ctx] = makeCanvas(48, 48);
  const scream = f % 2 === 1;
  const light = shade(tint, 0.35);
  const leg = '#e8a21f';
  const beak = '#ffe14a';
  const beakD = '#b89a10';
  const jacket = '#26242e';
  const jacketL = '#3a3846';
  // ali: abbassate lungo i fianchi, o spalancate mentre urla
  const wing = (side: number) => {
    const sx = 24 + side * 9;
    if (!scream) {
      for (let y = 21; y <= 37; y++) {
        const w = 3 + Math.min(4, Math.floor((y - 21) / 3));
        const x0 = side < 0 ? sx - w : sx;
        rect(ctx, x0, y, w, 1, y > 33 ? dark : tint);
        if (y % 3 === 0) px(ctx, side < 0 ? x0 : x0 + w - 1, y, dark);
      }
    } else {
      for (let i = 0; i < 16; i++) {
        const t = i / 15;
        const cx = sx + side * (2 + t * 14);
        const cy = 23 - t * 13;
        const r = 3.4 - t * 1.4;
        circle(ctx, cx, cy, r, i > 11 ? dark : tint);
        if (i % 3 === 0) px(ctx, Math.round(cx + side * r * 0.4), Math.round(cy + r), dark);
      }
      // penne remiganti
      for (let k = 0; k < 4; k++) line(ctx, sx + side * (6 + k * 3), 21 - k * 3, sx + side * (8 + k * 3), 25 - k * 3, light);
    }
  };
  wing(-1);
  wing(1);
  // zampe da uccello
  rect(ctx, 19, 38, 2, 7, leg);
  rect(ctx, 27, 38, 2, 7, leg);
  rect(ctx, 16, 45, 7, 1, leg);
  rect(ctx, 25, 45, 7, 1, leg);
  px(ctx, 16, 46, leg);
  px(ctx, 22, 46, leg);
  px(ctx, 25, 46, leg);
  px(ctx, 31, 46, leg);
  // giacca, camicia, cravatta del colore della debolezza
  ellipse(ctx, 24, 30, 10, 10, jacket);
  ellipse(ctx, 22, 27, 4, 5, jacketL);
  rect(ctx, 22, 21, 5, 6, '#f0f0f6');
  line(ctx, 22, 21, 19, 31, jacketL);
  line(ctx, 26, 21, 29, 31, jacketL);
  rect(ctx, 23, 22, 3, 2, tint);
  rect(ctx, 23, 24, 3, 7, tint);
  px(ctx, 24, 31, tint);
  px(ctx, 24, 25, light);
  rect(ctx, 18, 36, 13, 1, '#16151b');
  // microfono nell'ala destra (o portato alla bocca mentre urla)
  if (!scream) {
    circle(ctx, 36, 34, 2, '#c9ccd8');
    px(ctx, 35, 33, '#ffffff');
    rect(ctx, 36, 36, 1, 4, '#55535f');
    line(ctx, 36, 40, 38, 46, '#1b1b22');
  } else {
    circle(ctx, 31, 18, 2, '#c9ccd8');
    px(ctx, 30, 17, '#ffffff');
    line(ctx, 32, 20, 35, 24, '#55535f');
  }
  // testa
  circle(ctx, 24, 13, 8, tint);
  circle(ctx, 21, 10, 3, light);
  ellipse(ctx, 24, 19, 6, 2, dark);
  // cresta
  line(ctx, 20, 6, 17, 1, dark);
  line(ctx, 24, 5, 24, 0, dark);
  line(ctx, 28, 6, 31, 1, dark);
  line(ctx, 22, 5, 21, 2, tint);
  line(ctx, 26, 5, 27, 2, tint);
  // occhi rabbiosi
  rect(ctx, 18, 10, 4, 3, '#ffffff');
  rect(ctx, 26, 10, 4, 3, '#ffffff');
  rect(ctx, 20, 11, 2, 2, '#000000');
  rect(ctx, 26, 11, 2, 2, '#000000');
  line(ctx, 17, 8, 22, 10, '#000000');
  line(ctx, 31, 8, 26, 10, '#000000');
  // becco: chiuso o spalancato nell'urlo
  if (!scream) {
    for (let y = 14; y <= 19; y++) {
      const half = Math.max(0, 4 - (y - 14) * 0.8);
      rect(ctx, Math.round(24 - half), y, Math.round(half * 2) + 1, 1, y === 16 ? beakD : beak);
    }
  } else {
    rect(ctx, 20, 13, 9, 3, beak);
    rect(ctx, 21, 16, 7, 1, beakD);
    rect(ctx, 21, 17, 7, 4, '#2a0a12');
    rect(ctx, 22, 19, 5, 2, '#ff6a8a');
    rect(ctx, 21, 21, 7, 2, beak);
    px(ctx, 24, 23, beak);
    // onde di feedback che escono dal becco
    for (const side of [-1, 1]) {
      for (let k = 0; k < 3; k++) {
        const r = 5 + k * 3;
        for (let a = -0.6; a <= 0.6; a += 0.2) px(ctx, Math.round(24 + side * (6 + Math.cos(a) * r)), Math.round(19 + Math.sin(a) * r), k === 0 ? '#ffffff' : light);
      }
    }
  }
  speckle(ctx, 48, 48, 120 + f, shade(tint, 0.3), 0.02);
  return outlined(cv, OUTLINE);
}

// ------------------------------------------------------------------ loot e oggetti
function vinylFrame(f: number) {
  const [cv, ctx] = makeCanvas(9, 9);
  circle(ctx, 4.5, 4.5, 4.5, '#141218');
  circle(ctx, 4.5, 4.5, 3.6, '#24212b');
  circle(ctx, 4.5, 4.5, 3, '#141218');
  circle(ctx, 4.5, 4.5, 1.8, '#ff2e88');
  px(ctx, 4, 4, '#000');
  const gl = [
    [2, 2],
    [6, 2],
    [6, 6],
    [2, 6],
  ][f];
  px(ctx, gl[0], gl[1], '#8a8696');
  return outlined(cv, OUTLINE);
}
function battery() {
  const [cv, ctx] = makeCanvas(6, 10);
  rect(ctx, 2, 0, 2, 1, '#c9c9d6');
  rect(ctx, 0, 1, 6, 9, '#1e7a32');
  rect(ctx, 0, 1, 2, 9, '#3fd65a');
  rect(ctx, 1, 4, 4, 1, '#ffffff');
  rect(ctx, 2, 3, 2, 3, '#ffffff');
  return outlined(cv, OUTLINE);
}
function heart() {
  const [cv, ctx] = makeCanvas(7, 6);
  const rows = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];
  rows.forEach((r, y) => [...r].forEach((c, x) => c === '#' && px(ctx, x, y, '#ff2e4d')));
  px(ctx, 1, 1, '#ffb3c0');
  return outlined(cv, OUTLINE);
}
function goldTape() {
  const [cv, ctx] = makeCanvas(11, 7);
  rect(ctx, 0, 0, 11, 7, '#c99a1a');
  rect(ctx, 0, 0, 11, 2, '#ffe066');
  rect(ctx, 2, 2, 7, 3, '#3a2a08');
  circle(ctx, 3.5, 3.5, 1.2, '#ffe066');
  circle(ctx, 7.5, 3.5, 1.2, '#ffe066');
  return outlined(cv, OUTLINE);
}
function hypeBolt() {
  const [cv, ctx] = makeCanvas(7, 10);
  const rows = ['...###', '..###.', '.###..', '######', '..###.', '.###..', '###...', '##....', '#.....', '......'];
  rows.forEach((r, y) => [...r].forEach((c, x) => c === '#' && px(ctx, x, y, '#ffe23d')));
  px(ctx, 3, 1, '#fff7c2');
  return outlined(cv, OUTLINE);
}

function crate() {
  const [cv, ctx] = makeCanvas(16, 14);
  rect(ctx, 0, 2, 16, 12, '#6b4424');
  rect(ctx, 0, 0, 16, 3, '#8f5f33');
  rect(ctx, 0, 2, 16, 1, '#4a2e16');
  for (let x = 0; x < 16; x += 5) rect(ctx, x, 3, 1, 11, '#4a2e16');
  line(ctx, 1, 4, 14, 12, '#a06c3c');
  rect(ctx, 3, 6, 6, 3, '#2b2b33');
  px(ctx, 4, 7, '#ff2e88');
  px(ctx, 6, 7, '#ff2e88');
  return outlined(cv, OUTLINE);
}
function barrel() {
  const [cv, ctx] = makeCanvas(11, 15);
  rect(ctx, 0, 2, 11, 13, '#2d4f6b');
  ellipse(ctx, 5.5, 2, 5.5, 2, '#3f6b8f');
  ellipse(ctx, 5.5, 2, 4, 1.2, '#1a2d3d');
  rect(ctx, 0, 5, 11, 1, '#1a2d3d');
  rect(ctx, 0, 11, 11, 1, '#1a2d3d');
  rect(ctx, 1, 3, 2, 12, '#4f86b0');
  rect(ctx, 4, 7, 3, 3, '#ffe23d');
  px(ctx, 5, 8, '#000');
  return outlined(cv, OUTLINE);
}
function cone() {
  const [cv, ctx] = makeCanvas(9, 10);
  for (let y = 0; y < 8; y++) {
    const half = 1 + y * 0.45;
    rect(ctx, Math.round(4.5 - half), y, Math.round(half * 2), 1, y === 3 || y === 4 ? '#f2f2f2' : '#ff6a1f');
  }
  rect(ctx, 0, 8, 9, 2, '#c4470f');
  return outlined(cv, OUTLINE);
}
function trashBags() {
  const [cv, ctx] = makeCanvas(16, 10);
  ellipse(ctx, 5, 6, 5, 4, '#18181e');
  ellipse(ctx, 11, 6.5, 5, 3.5, '#22222a');
  ellipse(ctx, 4, 4, 2, 1, '#3a3a46');
  ellipse(ctx, 10, 5, 2, 1, '#3a3a46');
  px(ctx, 5, 1, '#ffe23d');
  px(ctx, 5, 2, '#ffe23d');
  return outlined(cv, OUTLINE);
}
function pillar() {
  const [cv, ctx] = makeCanvas(14, 40);
  rect(ctx, 1, 0, 12, 40, '#5d5a66');
  rect(ctx, 1, 0, 3, 40, '#7b7886');
  rect(ctx, 10, 0, 3, 40, '#46434f');
  for (let y = 30; y < 40; y++) for (let x = 1; x < 13; x++) if (((x + y) >> 1) % 2 === 0) px(ctx, x, y, '#ffcc1f');
  for (let y = 30; y < 40; y++) for (let x = 1; x < 13; x++) if (((x + y) >> 1) % 2 === 1) px(ctx, x, y, '#1a1a1f');
  for (let i = 0; i < 18; i++) px(ctx, 2 + Math.floor(hash2(i, 1) * 10), Math.floor(hash2(i, 2) * 28), '#4a4752');
  // poster
  rect(ctx, 3, 8, 8, 10, '#ff2e88');
  rect(ctx, 4, 9, 6, 4, '#16121c');
  rect(ctx, 4, 14, 6, 1, '#3df0ff');
  rect(ctx, 4, 16, 4, 1, '#ffffff');
  return outlined(cv, OUTLINE);
}
function discoBall() {
  const [cv, ctx] = makeCanvas(12, 12);
  circle(ctx, 6, 6, 6, '#8a8fa2');
  for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) if ((x + y) % 2 === 0 && hash2(x, y, 5) < 0.6) px(ctx, x, y, '#d8dcef');
  circle(ctx, 4, 4, 1.5, '#ffffff');
  const [c2] = [outlined(cv, OUTLINE)];
  return c2;
}

function shadowTex() {
  const [cv, ctx] = makeCanvas(16, 8);
  ellipse(ctx, 8, 4, 8, 4, 'rgba(0,0,0,0.45)');
  ellipse(ctx, 8, 4, 6, 2.6, 'rgba(0,0,0,0.25)');
  return cv;
}

// ------------------------------------------------------------------ icone forme d'onda
export function waveIcon(w: Wave, color: string, width = 11, height = 7): HTMLCanvasElement {
  const [cv, ctx] = makeCanvas(width, height);
  const mid = (height - 1) / 2;
  const amp = (height - 1) / 2;
  let prev: [number, number] | null = null;
  for (let x = 0; x < width; x++) {
    const ph = (x / (width - 1)) * 2; // due periodi
    const fr = ph % 1;
    let v = 0;
    if (w === 'sine') v = Math.sin(ph * Math.PI * 2);
    else if (w === 'square') v = fr < 0.5 ? 1 : -1;
    else if (w === 'saw') v = 1 - 2 * fr;
    else v = fr < 0.5 ? -1 + 4 * fr : 3 - 4 * fr;
    const y = Math.round(mid - v * amp);
    if (prev) line(ctx, prev[0], prev[1], x, y, color);
    else px(ctx, x, y, color);
    prev = [x, y];
  }
  return cv;
}

// ------------------------------------------------------------------ registro
export interface Anim {
  frames: HTMLCanvasElement[];
  flash: HTMLCanvasElement[];
}
function anim(frames: HTMLCanvasElement[]): Anim {
  return { frames, flash: frames.map((f) => silhouette(f, '#ffffff')) };
}

export interface Art {
  emo: Record<Dir, HTMLCanvasElement[]>;
  chars: Record<CharId, Record<Dir, HTMLCanvasElement[]>>;
  keytar: Record<Dir, HTMLCanvasElement>;
  enemies: Record<Exclude<EnemyKind, 'feedback' | 'larsen'>, { right: Anim; left: Anim }>;
  bosses: Record<'feedback' | 'larsen', Record<Wave, Anim>>;
  vinyl: HTMLCanvasElement[];
  battery: HTMLCanvasElement;
  heart: HTMLCanvasElement;
  tape: HTMLCanvasElement;
  hype: HTMLCanvasElement;
  props: Record<'crate' | 'barrel' | 'cone' | 'trash' | 'pillar' | 'disco', HTMLCanvasElement>;
  shadow: HTMLCanvasElement;
  waveIcons: Record<Wave, HTMLCanvasElement>;
}

let ART: Art | null = null;
export function art(): Art {
  if (ART) return ART;
  const chars = Object.fromEntries(CHAR_IDS.map((id) => [id, charFrames(id)])) as Record<CharId, Record<Dir, HTMLCanvasElement[]>>;
  const lr = (frames: HTMLCanvasElement[]) => ({ right: anim(frames), left: anim(frames.map(flipH)) });
  const sym = (frames: HTMLCanvasElement[]) => {
    const a = anim(frames);
    return { right: a, left: a };
  };
  const bossSet = (fn: (f: number, t: string, d: string) => HTMLCanvasElement) =>
    Object.fromEntries((['sine', 'square', 'saw', 'tri'] as Wave[]).map((w) => [w, anim([0, 1].map((f) => fn(f, WAVE_COLOR[w], WAVE_DARK[w])))])) as Record<Wave, Anim>;
  ART = {
    emo: chars.miko,
    chars,
    keytar: keytarFrames(),
    enemies: {
      hum: sym([0, 1, 2, 3].map(humFrame)),
      glitch: sym([0, 1, 2, 3].map(glitchFrame)),
      shred: lr([0, 1, 2, 3].map(shredFrame)),
      wobbler: sym([0, 1, 2, 3].map((f) => wobblerFrame(f, 1))),
      mini: sym([0, 1, 2, 3].map((f) => wobblerFrame(f, 0.58))),
    },
    bosses: { feedback: bossSet(bossFeedbackFrame), larsen: bossSet(bossLarsenFrame) },
    vinyl: [0, 1, 2, 3].map(vinylFrame),
    battery: battery(),
    heart: heart(),
    tape: goldTape(),
    hype: hypeBolt(),
    props: { crate: crate(), barrel: barrel(), cone: cone(), trash: trashBags(), pillar: pillar(), disco: discoBall() },
    shadow: shadowTex(),
    waveIcons: {
      sine: waveIcon('sine', WAVE_COLOR.sine),
      square: waveIcon('square', WAVE_COLOR.square),
      saw: waveIcon('saw', WAVE_COLOR.saw),
      tri: waveIcon('tri', WAVE_COLOR.tri),
    },
  };
  return ART;
}
