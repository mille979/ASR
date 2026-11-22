// Texture dell'ambiente: pavimento del capannone, muri di mattoni con neon, pozze di luce.
import { ARENA, SPEAKER_POS } from '../core/config';
import { drawText, FONT_BIG } from './font';
import { Ctx, bayer, circle, ditherRect, ellipse, hash2, line, makeCanvas, px, rect } from './pixel';

export const TILE = 16;
export const GROUND = { halfW: ARENA.halfW + 8, halfH: ARENA.halfH + 8 };

/** coordinate mondo -> pixel della texture del pavimento */
function g2p(x: number, z: number): [number, number] {
  return [(x + GROUND.halfW) * TILE, (z + GROUND.halfH) * TILE];
}

export function groundTexture(): HTMLCanvasElement {
  const W = GROUND.halfW * 2 * TILE;
  const H = GROUND.halfH * 2 * TILE;
  const [cv, ctx] = makeCanvas(W, H);
  rect(ctx, 0, 0, W, H, '#0c0b10');
  const [ax0, az0] = g2p(-ARENA.halfW, -ARENA.halfH);
  const [ax1, az1] = g2p(ARENA.halfW, ARENA.halfH);
  // cemento
  rect(ctx, ax0, az0, ax1 - ax0, az1 - az0, '#2a2830');
  const img = ctx.getImageData(ax0, az0, ax1 - ax0, az1 - az0);
  const d = img.data;
  const iw = ax1 - ax0;
  for (let y = 0; y < az1 - az0; y++)
    for (let x = 0; x < iw; x++) {
      const n = hash2(x, y, 1);
      const big = hash2(Math.floor(x / 23), Math.floor(y / 19), 2);
      let v = 0;
      if (n < 0.08) v = -7;
      else if (n > 0.93) v = 6;
      v += Math.floor((big - 0.5) * 8);
      const i = (y * iw + x) * 4;
      d[i] += v;
      d[i + 1] += v;
      d[i + 2] += v + 1;
    }
  ctx.putImageData(img, ax0, az0);
  // giunti delle lastre
  for (let x = ax0; x <= ax1; x += TILE * 4) rect(ctx, x, az0, 1, az1 - az0, '#1d1b22');
  for (let y = az0; y <= az1; y += TILE * 4) rect(ctx, ax0, y, ax1 - ax0, 1, '#1d1b22');
  for (let x = ax0 + 1; x <= ax1; x += TILE * 4) rect(ctx, x, az0, 1, az1 - az0, '#34323b');
  // crepe
  for (let k = 0; k < 26; k++) {
    let x = ax0 + hash2(k, 1, 3) * (ax1 - ax0);
    let y = az0 + hash2(k, 2, 3) * (az1 - az0);
    let a = hash2(k, 3, 3) * Math.PI * 2;
    const len = 20 + hash2(k, 4, 3) * 60;
    for (let s = 0; s < len; s++) {
      a += (hash2(k, s, 5) - 0.5) * 0.9;
      x += Math.cos(a);
      y += Math.sin(a);
      px(ctx, x, y, '#16151a');
      if (s % 3 === 0) px(ctx, x + 1, y, '#34323b');
    }
  }
  // macchie d'olio
  for (let k = 0; k < 14; k++) {
    const x = ax0 + hash2(k, 7, 1) * (ax1 - ax0);
    const y = az0 + hash2(k, 8, 1) * (az1 - az0);
    const r = 6 + hash2(k, 9, 1) * 14;
    for (let j = -r; j < r; j++)
      for (let i = -r * 1.4; i < r * 1.4; i++) {
        const dd = (i / (r * 1.4)) ** 2 + (j / r) ** 2;
        if (dd < 1 && 1 - dd > bayer(Math.floor(x + i), Math.floor(y + j)) * 1.4) px(ctx, x + i, y + j, '#1f1d24');
      }
  }
  // pozzanghere con riflessi neon
  for (let k = 0; k < 9; k++) {
    const x = ax0 + 40 + hash2(k, 11, 1) * (ax1 - ax0 - 80);
    const y = az0 + 30 + hash2(k, 12, 1) * (az1 - az0 - 60);
    const rx = 10 + hash2(k, 13, 1) * 14;
    const ry = rx * 0.5;
    ellipse(ctx, x, y, rx, ry, '#141a26');
    ellipse(ctx, x - 1, y - 1, rx - 2, ry - 1.5, '#18202e');
    const c = k % 2 === 0 ? '#ff2e88' : '#3df0ff';
    for (let i = 0; i < 7; i++) px(ctx, x - rx * 0.5 + hash2(k, i, 4) * rx, y - ry * 0.3 + hash2(k, i, 6) * ry * 0.6, c);
    rect(ctx, x - rx * 0.4, y - 1, rx * 0.5, 1, '#2a3550');
  }
  // volantini e spazzatura
  const flyer = ['#ff2e88', '#3df0ff', '#ffe23d', '#ffffff', '#a6ff3d'];
  for (let k = 0; k < 60; k++) {
    const x = ax0 + hash2(k, 21, 1) * (ax1 - ax0);
    const y = az0 + hash2(k, 22, 1) * (az1 - az0);
    const c = flyer[k % flyer.length];
    rect(ctx, x, y, 3, 2, c);
    px(ctx, x + 1, y, '#16151a');
  }
  // cerchio del palco attorno alla console
  const [cx, cz] = g2p(0, 0);
  for (let a = 0; a < 720; a++) {
    const t = (a / 720) * Math.PI * 2;
    if (Math.floor(a / 12) % 2 === 0) continue;
    px(ctx, cx + Math.cos(t) * 5.2 * TILE, cz + Math.sin(t) * 5.2 * TILE, '#5a1d43');
  }
  // cavi dalla console alle casse
  for (const sp of SPEAKER_POS) {
    const [sx, sz] = g2p(sp.x, sp.z + 0.3);
    const [ox, oz] = g2p(sp.x * 0.3, 0.5);
    let px0 = ox;
    let pz0 = oz;
    for (let t = 1; t <= 20; t++) {
      const u = t / 20;
      const x = ox + (sx - ox) * u;
      const z = oz + (sz - oz) * u + Math.sin(u * Math.PI) * 10;
      line(ctx, px0, pz0, x, z, '#08070a');
      line(ctx, px0, pz0 + 1, x, z + 1, '#08070a');
      line(ctx, px0, pz0 - 1, x, z - 1, '#3a3842');
      px0 = x;
      pz0 = z;
    }
  }
  // bordo con strisce di pericolo
  const hz = (x: number, y: number, w: number, h: number) => {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) px(ctx, x + i, y + j, ((x + i + y + j) >> 2) % 2 === 0 ? '#e6b81f' : '#17161b');
  };
  hz(ax0, az0, ax1 - ax0, 6);
  hz(ax0, az1 - 6, ax1 - ax0, 6);
  hz(ax0, az0, 6, az1 - az0);
  hz(ax1 - 6, az0, 6, az1 - az0);
  return cv;
}

function bricks(ctx: Ctx, x0: number, y0: number, w: number, h: number, base: string, mortar: string, seed: number) {
  rect(ctx, x0, y0, w, h, mortar);
  const bw = 12;
  const bh = 5;
  for (let r = 0; r * bh < h; r++) {
    const off = r % 2 === 0 ? 0 : bw / 2;
    for (let c = -1; c * bw < w; c++) {
      const bx = x0 + c * bw + off;
      const by = y0 + r * bh;
      const v = hash2(c, r, seed);
      const col = v < 0.15 ? '#2c1a22' : v > 0.85 ? '#4a2d38' : base;
      rect(ctx, Math.max(x0, bx + 1), by + 1, Math.min(bw - 1, x0 + w - bx - 1), bh - 1, col);
      if (v > 0.5) rect(ctx, Math.max(x0, bx + 1), by + 1, Math.min(bw - 1, x0 + w - bx - 1), 1, '#523240');
    }
  }
}

function neonText(ctx: Ctx, text: string, x: number, y: number, col: string, glow: string, scale = 2) {
  const w = drawText(ctx, text, x, y, glow, FONT_BIG, { scale, spacing: 1 });
  drawText(ctx, text, x - 1, y, glow, FONT_BIG, { scale, spacing: 1 });
  drawText(ctx, text, x + 1, y, glow, FONT_BIG, { scale, spacing: 1 });
  drawText(ctx, text, x, y - 1, glow, FONT_BIG, { scale, spacing: 1 });
  drawText(ctx, text, x, y + 1, glow, FONT_BIG, { scale, spacing: 1 });
  drawText(ctx, text, x, y, col, FONT_BIG, { scale, spacing: 1 });
  return w;
}

function graffiti(ctx: Ctx, x: number, y: number, seed: number) {
  const cols = ['#ff2e88', '#3df0ff', '#a6ff3d', '#ffe23d', '#a24dff'];
  const c = cols[seed % cols.length];
  let px0 = x;
  let py0 = y + 8;
  for (let i = 0; i < 26; i++) {
    const nx = x + i * 2 + Math.floor(hash2(i, seed, 1) * 3);
    const ny = y + 4 + Math.floor(hash2(i, seed, 2) * 12);
    line(ctx, px0, py0, nx, ny, c);
    line(ctx, px0, py0 + 1, nx, ny + 1, c);
    px0 = nx;
    py0 = ny;
  }
  for (let i = 0; i < 6; i++) px(ctx, x + hash2(i, seed, 8) * 50, y + 18 + hash2(i, seed, 9) * 6, c);
}

/** Muro di fondo (nord): mattoni, saracinesca, finestre rotte, insegne neon */
export function backWallTexture(): HTMLCanvasElement {
  const W = ARENA.halfW * 2 * TILE;
  const H = 4 * TILE;
  const [cv, ctx] = makeCanvas(W, H);
  bricks(ctx, 0, 0, W, H, '#3d2430', '#1a1116', 3);
  // fascia di cemento alla base
  rect(ctx, 0, H - 6, W, 6, '#2f2d36');
  rect(ctx, 0, H - 6, W, 1, '#45434d');
  // saracinesca
  const gx = Math.floor(W * 0.18);
  rect(ctx, gx, 10, 90, H - 16, '#4a4a55');
  for (let y = 10; y < H - 6; y += 3) rect(ctx, gx, y, 90, 1, '#33333c');
  rect(ctx, gx, 8, 90, 3, '#22222a');
  graffiti(ctx, gx + 18, 26, 2);
  // finestre
  for (let i = 0; i < 3; i++) {
    const wx = Math.floor(W * 0.62) + i * 46;
    rect(ctx, wx, 6, 30, 16, '#101421');
    rect(ctx, wx, 6, 30, 1, '#55536a');
    rect(ctx, wx + 14, 6, 2, 16, '#3a3842');
    rect(ctx, wx, 13, 30, 1, '#3a3842');
    line(ctx, wx + 2, 8, wx + 10, 12, '#6a7a99');
    px(ctx, wx + 22, 9, '#6a7a99');
  }
  // insegne neon
  neonText(ctx, 'ASR', Math.floor(W * 0.46), 8, '#ffe0f0', '#ff2e88', 3);
  neonText(ctx, 'RAVE', Math.floor(W * 0.05), 12, '#e0fcff', '#3df0ff', 2);
  neonText(ctx, 'NO SILENCE', Math.floor(W * 0.79), 30, '#f4ffe0', '#a6ff3d', 1);
  // fulmine neon
  const bx = Math.floor(W * 0.4);
  const bolt = [
    [6, 0],
    [2, 7],
    [5, 7],
    [1, 15],
    [9, 5],
    [6, 5],
    [9, 0],
  ];
  for (let i = 0; i < bolt.length; i++) {
    const a = bolt[i];
    const b = bolt[(i + 1) % bolt.length];
    line(ctx, bx + a[0], 10 + a[1], bx + b[0], 10 + b[1], '#ffe23d');
  }
  graffiti(ctx, Math.floor(W * 0.3), 30, 4);
  graffiti(ctx, Math.floor(W * 0.88), 6, 1);
  // tubi
  rect(ctx, 0, 3, W, 2, '#55535f');
  rect(ctx, 0, 3, W, 1, '#7a7886');
  return cv;
}

export function sideWallTexture(seed: number): HTMLCanvasElement {
  const W = ARENA.halfH * 2 * TILE;
  const H = 4 * TILE;
  const [cv, ctx] = makeCanvas(W, H);
  bricks(ctx, 0, 0, W, H, '#38222d', '#181014', 7 + seed);
  rect(ctx, 0, H - 6, W, 6, '#2f2d36');
  rect(ctx, 0, H - 6, W, 1, '#45434d');
  graffiti(ctx, 40 + seed * 60, 20, 3 + seed);
  graffiti(ctx, 260 - seed * 40, 10, 5 + seed);
  rect(ctx, 0, 8, W, 2, '#55535f');
  neonText(ctx, seed === 0 ? 'BASS' : 'DARK', 180, 26, seed === 0 ? '#ffe0f0' : '#f0e0ff', seed === 0 ? '#ff2e88' : '#a24dff', 2);
  return cv;
}

export function frontWallTexture(): HTMLCanvasElement {
  const W = ARENA.halfW * 2 * TILE;
  const H = TILE;
  const [cv, ctx] = makeCanvas(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) px(ctx, x, y, ((x + y) >> 2) % 2 === 0 ? '#e6b81f' : '#17161b');
  rect(ctx, 0, 0, W, 2, '#f7e08a');
  rect(ctx, 0, H - 2, W, 2, '#0d0c10');
  return cv;
}

/** Pozza di luce con retino ordinato (per lampade e neon sul pavimento) */
export function lightPool(color: string, size = 64): HTMLCanvasElement {
  const [cv, ctx] = makeCanvas(size, size);
  const r = size / 2;
  ctx.fillStyle = color;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x + 0.5 - r, y + 0.5 - r) / r;
      if (d >= 1) continue;
      const a = Math.pow(1 - d, 1.6);
      if (a > bayer(x, y)) ctx.fillRect(x, y, 1, 1);
    }
  return cv;
}

export function spotCone(color: string): HTMLCanvasElement {
  const [cv, ctx] = makeCanvas(48, 48);
  ditherRect(ctx, 0, 0, 48, 48, color, (u, v) => {
    const d = Math.hypot(u - 0.5, v - 0.5) * 2;
    return d < 1 ? Math.pow(1 - d, 0.8) * 0.8 : 0;
  });
  circle(ctx, 24, 24, 3, color);
  return cv;
}
