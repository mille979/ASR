// Casse (10 modelli) e console DJ (4 modelli) in pixel art.
import { Ctx, circle, ditherRect, ellipse, hash2, line, makeCanvas, outlined, px, rect, ring, shade, strokeRect } from './pixel';
import { OUTLINE } from './sprites';

function cone(ctx: Ctx, cx: number, cy: number, r: number, pumped: boolean, col = '#2a2833', cap = '#4b4858') {
  circle(ctx, cx, cy, r, '#0e0d12');
  circle(ctx, cx, cy, r - 1, shade(col, pumped ? 0.12 : 0));
  if (r >= 4) ring(ctx, cx, cy, r - 1, shade(col, 0.25), 1);
  const capR = Math.max(1, r * 0.38 + (pumped ? 0.6 : 0));
  circle(ctx, cx, cy, capR, pumped ? shade(cap, 0.35) : cap);
  if (r >= 3) px(ctx, Math.floor(cx - capR * 0.4), Math.floor(cy - capR * 0.4), shade(cap, 0.6));
}

function grille(ctx: Ctx, x: number, y: number, w: number, h: number, base: string, dot: string) {
  rect(ctx, x, y, w, h, base);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if ((i + j) % 2 === 0) px(ctx, x + i, y + j, dot);
}

// ------------------------------------------------------------------ casse
type Draw = (ctx: Ctx, pumped: boolean, f: number) => void;
interface Model {
  w: number;
  h: number;
  draw: Draw;
}

const MODELS: Model[] = [
  // 1. casse da PC
  {
    w: 10,
    h: 14,
    draw: (ctx, p) => {
      rect(ctx, 0, 0, 10, 14, '#d9d0b6');
      rect(ctx, 0, 0, 10, 1, '#f0e9d4');
      rect(ctx, 9, 0, 1, 14, '#aea58b');
      cone(ctx, 5, 5, 3.5, p, '#5a564c', '#77736a');
      circle(ctx, 3, 11, 1.2, '#8c8471');
      px(ctx, 7, 11, p ? '#7dff6a' : '#2f8a26');
    },
  },
  // 2. boombox
  {
    w: 24,
    h: 15,
    draw: (ctx, p) => {
      rect(ctx, 5, 0, 14, 1, '#77798a');
      rect(ctx, 5, 0, 1, 3, '#77798a');
      rect(ctx, 18, 0, 1, 3, '#77798a');
      rect(ctx, 0, 3, 24, 12, '#b9becd');
      rect(ctx, 0, 3, 24, 1, '#e3e6ef');
      rect(ctx, 0, 14, 24, 1, '#7a7f8e');
      cone(ctx, 5, 9, 4.5, p, '#24232b');
      cone(ctx, 19, 9, 4.5, p, '#24232b');
      rect(ctx, 10, 6, 4, 5, '#2b2e38');
      rect(ctx, 10, 6, 4, 1, '#4cd3ff');
      rect(ctx, 10, 12, 1, 1, '#ff2e4d');
      rect(ctx, 12, 12, 1, 1, '#ffe23d');
      rect(ctx, 13, 12, 1, 1, '#3df07a');
    },
  },
  // 3. monitor da scaffale
  {
    w: 12,
    h: 18,
    draw: (ctx, p) => {
      rect(ctx, 0, 0, 12, 18, '#7a4a2a');
      rect(ctx, 0, 0, 1, 18, '#9b6338');
      rect(ctx, 1, 1, 10, 16, '#1b1a20');
      cone(ctx, 6, 4, 2, p, '#3a3844', '#8c8a99');
      cone(ctx, 6, 11.5, 4.5, p, '#2a2833');
    },
  },
  // 4. monitor da studio
  {
    w: 14,
    h: 22,
    draw: (ctx, p) => {
      rect(ctx, 0, 0, 14, 22, '#17161c');
      rect(ctx, 0, 0, 14, 1, '#3a3842');
      rect(ctx, 0, 0, 1, 22, '#2a2832');
      cone(ctx, 7, 5, 2.5, p, '#2a2833', '#c0c4d4');
      cone(ctx, 7, 13, 5.5, p, '#ff8a1f', '#ffb066');
      rect(ctx, 4, 19, 6, 1, '#000');
      px(ctx, 12, 20, p ? '#5ac8ff' : '#1d4f80');
    },
  },
  // 5. PA su asta
  {
    w: 18,
    h: 36,
    draw: (ctx, p) => {
      line(ctx, 9, 18, 9, 31, '#6f7385');
      line(ctx, 10, 18, 10, 31, '#4a4d5c');
      line(ctx, 9, 31, 2, 35, '#6f7385');
      line(ctx, 10, 31, 16, 35, '#6f7385');
      line(ctx, 9, 31, 9, 35, '#4a4d5c');
      for (let y = 0; y < 18; y++) {
        const inset = Math.floor(y / 6);
        rect(ctx, inset, y, 18 - inset * 2, 1, '#1d1c22');
      }
      grille(ctx, 3, 6, 12, 10, '#26252c', '#3e3d47');
      cone(ctx, 9, 11, 4.5, p, '#24232b');
      rect(ctx, 4, 1, 10, 4, '#0d0c10');
      rect(ctx, 6, 2, 6, 2, '#33323c');
      px(ctx, 15, 1, p ? '#ff2e88' : '#6a1238');
    },
  },
  // 6. sub + top
  {
    w: 20,
    h: 38,
    draw: (ctx, p) => {
      rect(ctx, 0, 20, 20, 18, '#1b1a20');
      rect(ctx, 0, 20, 20, 1, '#3a3842');
      cone(ctx, 10, 29, 7.5, p, '#24232b');
      rect(ctx, 9, 15, 2, 5, '#6f7385');
      rect(ctx, 2, 0, 16, 16, '#1d1c22');
      rect(ctx, 2, 0, 16, 1, '#3e3c46');
      rect(ctx, 5, 2, 10, 4, '#0b0a0e');
      ellipse(ctx, 10, 4, 3, 1, '#3a3844');
      cone(ctx, 10, 10.5, 4.5, p, '#2a2833');
      px(ctx, 16, 14, p ? '#3df0ff' : '#14606a');
    },
  },
  // 7. line array
  {
    w: 22,
    h: 44,
    draw: (ctx, p) => {
      // traliccio
      for (let y = 0; y < 30; y++) {
        px(ctx, 2, y, '#8a8fa2');
        px(ctx, 19, y, '#8a8fa2');
        if (y % 4 === 0) line(ctx, 2, y, 19, y + 4, '#5d6173');
      }
      rect(ctx, 0, 0, 22, 2, '#a7acbf');
      for (let i = 0; i < 4; i++) {
        const y = 3 + i * 6;
        const off = Math.round(i * i * 0.35);
        rect(ctx, 2 + off, y, 18, 5, '#1d1c22');
        grille(ctx, 3 + off, y + 1, 16, 3, '#2a2932', '#42414c');
        px(ctx, 18 + off, y + 1, p ? '#ff2e88' : '#6a1238');
      }
      rect(ctx, 0, 30, 22, 14, '#17161c');
      rect(ctx, 0, 30, 22, 1, '#3a3842');
      cone(ctx, 6, 37, 4.5, p, '#24232b');
      cone(ctx, 16, 37, 4.5, p, '#24232b');
    },
  },
  // 8. muro di casse
  {
    w: 28,
    h: 42,
    draw: (ctx, p) => {
      rect(ctx, 1, 0, 26, 7, '#141318');
      rect(ctx, 1, 0, 26, 1, '#3a3842');
      rect(ctx, 3, 2, 22, 3, '#c9a24a');
      for (let i = 0; i < 6; i++) circle(ctx, 5 + i * 3.6, 3.5, 1, '#1a1a1a');
      px(ctx, 25, 5, p ? '#ff3b3b' : '#6a1414');
      for (let r = 0; r < 3; r++)
        for (let c = 0; c < 2; c++) {
          const x = c * 14;
          const y = 7 + r * 12;
          rect(ctx, x, y, 14, 12, '#18171c');
          grille(ctx, x + 1, y + 1, 12, 10, '#5b5a63', '#77767f');
          cone(ctx, x + 4, y + 4, 2.5, p, '#35343d');
          cone(ctx, x + 10, y + 4, 2.5, p, '#35343d');
          cone(ctx, x + 4, y + 9, 2.5, p, '#35343d');
          cone(ctx, x + 10, y + 9, 2.5, p, '#35343d');
          px(ctx, x, y, '#d8dce8');
          px(ctx, x + 13, y, '#d8dce8');
          px(ctx, x, y + 11, '#d8dce8');
          px(ctx, x + 13, y + 11, '#d8dce8');
        }
    },
  },
  // 9. bass bin a tromba
  {
    w: 28,
    h: 46,
    draw: (ctx, p) => {
      const wood = '#3b1d4a';
      const trim = '#e0b23a';
      // tweeter a tromba
      rect(ctx, 2, 0, 24, 9, wood);
      for (let i = 0; i < 3; i++) {
        const x = 4 + i * 7;
        rect(ctx, x, 2, 6, 5, '#0b0a0e');
        rect(ctx, x + 2, 3, 2, 3, '#3a3844');
      }
      rect(ctx, 2, 0, 24, 1, trim);
      // medi
      rect(ctx, 1, 9, 26, 13, wood);
      rect(ctx, 1, 9, 26, 1, trim);
      cone(ctx, 8, 15.5, 5, p, '#24232b');
      cone(ctx, 20, 15.5, 5, p, '#24232b');
      // scoop bins
      rect(ctx, 0, 22, 28, 24, wood);
      rect(ctx, 0, 22, 28, 1, trim);
      for (let i = 0; i < 2; i++) {
        const x = 1 + i * 14;
        rect(ctx, x, 24, 12, 20, '#09080c');
        for (let k = 0; k < 6; k++) line(ctx, x + k, 24 + k * 3, x + 11 - k, 24 + k * 3, shade(wood, -0.3));
        cone(ctx, x + 6, 32, 3.5, p, '#1a1920');
      }
      rect(ctx, 0, 45, 28, 1, trim);
    },
  },
  // 10. totem neon
  {
    w: 32,
    h: 54,
    draw: (ctx, p, f) => {
      const neonA = f % 2 === 0 ? '#ff2e88' : '#3df0ff';
      const neonB = f % 2 === 0 ? '#3df0ff' : '#ff2e88';
      // alette cromate
      for (let y = 6; y < 50; y++) {
        const w = Math.round(2 + Math.sin(y * 0.15) * 1.5);
        rect(ctx, 0, y, w, 1, y % 3 === 0 ? '#f0f2ff' : '#a7acbf');
        rect(ctx, 32 - w, y, w, 1, y % 3 === 0 ? '#f0f2ff' : '#a7acbf');
      }
      rect(ctx, 3, 0, 26, 54, '#0f0e14');
      // bordi neon
      rect(ctx, 3, 0, 1, 54, neonA);
      rect(ctx, 28, 0, 1, 54, neonB);
      rect(ctx, 3, 0, 26, 1, neonB);
      rect(ctx, 3, 53, 26, 1, neonA);
      // array tweeter
      for (let i = 0; i < 4; i++) {
        rect(ctx, 6 + i * 5, 3, 4, 4, '#20202a');
        px(ctx, 7 + i * 5, 4, p ? '#ffffff' : '#7a7a8a');
      }
      // medi con anelli LED
      for (let i = 0; i < 3; i++) {
        const cx = 16;
        const cy = 13 + i * 9;
        ring(ctx, cx, cy, 5, i % 2 === 0 ? neonA : neonB, 1);
        cone(ctx, cx, cy, 4, p, '#2a2833');
      }
      // sub doppi
      ring(ctx, 16, 46, 7, p ? '#ffffff' : neonA, 1);
      cone(ctx, 16, 46, 6, p, '#24232b');
      // fiamme
      for (let x = 4; x < 28; x++) {
        const hgt = 2 + Math.floor(hash2(x, f, 3) * 4);
        for (let k = 0; k < hgt; k++) px(ctx, x, 52 - k, k < 1 ? '#ffe23d' : k < 3 ? '#ff8a1f' : '#ff2e4d');
      }
    },
  },
];

export function speakerFrames(level: number): HTMLCanvasElement[] {
  const m = MODELS[Math.max(0, Math.min(MODELS.length - 1, level - 1))];
  return [0, 1].map((f) => {
    const [cv, ctx] = makeCanvas(m.w, m.h);
    m.draw(ctx, f === 1, f);
    return outlined(cv, OUTLINE);
  });
}
export const SPEAKER_COUNT = MODELS.length;

// ------------------------------------------------------------------ console
function table(ctx: Ctx, x: number, y: number, w: number, h: number, top: string, legs: string) {
  rect(ctx, x, y, w, 3, top);
  rect(ctx, x, y, w, 1, shade(top, 0.25));
  rect(ctx, x + 2, y + 3, 1, h - 3, legs);
  rect(ctx, x + w - 3, y + 3, 1, h - 3, legs);
  line(ctx, x + 2, y + 3, x + w - 3, y + h - 1, shade(legs, -0.3));
}

/** pixel del centro del jog sinistro della console 1, prima del contorno */
export const CONSOLE_JOG_PX = { x: 8, y: 11 };

/** jog wheel visto quasi dall'alto: piatto argentato, anello ciano, display centrale */
function jogWheel(ctx: Ctx, cx: number, cy: number, f: number) {
  ellipse(ctx, cx + 0.5, cy + 0.5, 5, 4, '#0b0a0e');
  ellipse(ctx, cx + 0.5, cy + 0.5, 4.5, 3.6, '#3df0ff');
  ellipse(ctx, cx + 0.5, cy + 0.5, 3.6, 2.8, '#b9becd');
  px(ctx, cx - 2, cy - 1, '#ffffff');
  px(ctx, cx - 1, cy - 2, '#e3e6ef');
  ellipse(ctx, cx + 0.5, cy + 0.5, 1.6, 1.3, '#07060b');
  const a = (f / 4) * Math.PI * 2;
  px(ctx, cx + Math.round(Math.cos(a) * 3), cy + Math.round(Math.sin(a) * 2), '#ff2e88');
  px(ctx, cx, cy, '#ff2e88');
}

function turntable(ctx: Ctx, x: number, y: number, f: number) {
  rect(ctx, x, y, 14, 9, '#b9becd');
  rect(ctx, x, y, 14, 1, '#e3e6ef');
  ellipse(ctx, x + 6, y + 4.5, 5, 3.5, '#141218');
  ellipse(ctx, x + 6, y + 4.5, 1.5, 1, '#ff2e88');
  const gl = [
    [-3, -1],
    [2, -2],
    [3, 1],
    [-2, 2],
  ][f % 4];
  px(ctx, x + 6 + gl[0], y + 4 + gl[1], '#6a6676');
  line(ctx, x + 12, y + 1, x + 10, y + 6, '#4a4d5c');
  px(ctx, x + 12, y + 7, '#3df07a');
}

function cdj(ctx: Ctx, x: number, y: number, f: number) {
  rect(ctx, x, y, 13, 11, '#1b1a21');
  rect(ctx, x, y, 13, 1, '#3e3c48');
  rect(ctx, x + 2, y + 1, 9, 2, '#1d4f80');
  rect(ctx, x + 3, y + 1, (f % 4) + 3, 1, '#5ac8ff');
  ring(ctx, x + 6.5, y + 7, 3.5, f % 2 === 0 ? '#3df0ff' : '#ff2e88', 1);
  circle(ctx, x + 6.5, y + 7, 2.5, '#2a2933');
  px(ctx, x + 1, y + 9, '#3df07a');
  px(ctx, x + 11, y + 9, '#ff8a1f');
}

function mixer(ctx: Ctx, x: number, y: number, w: number, f: number) {
  rect(ctx, x, y, w, 11, '#26252e');
  rect(ctx, x, y, w, 1, '#4a4856');
  const ch = Math.floor((w - 2) / 3);
  for (let i = 0; i < ch; i++) {
    const cx = x + 2 + i * 3;
    px(ctx, cx, y + 2, '#c9c9d6');
    px(ctx, cx, y + 4, '#c9c9d6');
    rect(ctx, cx, y + 6, 1, 4, '#0b0a0e');
    const fy = y + 6 + ((i + f) % 3);
    rect(ctx, cx - 0, fy, 1, 1, '#f0f2ff');
    // VU
    const lvl = Math.floor(hash2(i, f, 1) * 3);
    for (let k = 0; k <= lvl; k++) px(ctx, cx + 1, y + 9 - k * 2, k === 2 ? '#ff2e4d' : '#3df07a');
  }
}

const CONSOLE_MODELS: Model[] = [
  // 1. controller DJ a due jog + laptop (il "piatto" del menu CDJ e quello di sinistra)
  {
    w: 40,
    h: 24,
    draw: (ctx, p, f) => {
      table(ctx, 0, 15, 40, 9, '#8a8f9c', '#555a66');
      // laptop su supporto, dietro al controller
      rect(ctx, 13, 0, 14, 8, '#2c2c34');
      rect(ctx, 14, 1, 12, 5, '#0d2a33');
      for (let x = 0; x < 12; x++) px(ctx, 14 + x, 3 + Math.round(Math.sin((x + f * 2) * 0.9) * 1.2), '#3df0ff');
      rect(ctx, 18, 8, 4, 1, '#555a66');
      // corpo del controller
      rect(ctx, 1, 7, 38, 9, '#16151b');
      rect(ctx, 1, 7, 38, 1, '#3a3944');
      rect(ctx, 1, 15, 38, 1, '#0b0a0e');
      jogWheel(ctx, CONSOLE_JOG_PX.x, CONSOLE_JOG_PX.y, f);
      jogWheel(ctx, 32, CONSOLE_JOG_PX.y, f + 2);
      // mixer centrale con fader e pad
      for (let i = 0; i < 3; i++) {
        rect(ctx, 16 + i * 3, 9, 1, 4, '#0b0a0e');
        rect(ctx, 16 + i * 3, 9 + ((i + f) % 3), 1, 1, '#f0f2ff');
      }
      const cols = ['#ff2e88', '#3df0ff', '#ffe23d', '#a6ff3d'];
      for (let i = 0; i < 4; i++) {
        const lit = (i + f) % 4 === 0 || p;
        rect(ctx, 14 + i * 3, 13, 2, 1, lit ? cols[i] : shade(cols[i], -0.6));
      }
      rect(ctx, 25, 9, 1, 4, '#0b0a0e');
      px(ctx, 25, 10 + (f % 2), '#ff2e88');
    },
  },
  // 2. giradischi + mixer
  {
    w: 46,
    h: 24,
    draw: (ctx, p, f) => {
      rect(ctx, 0, 9, 46, 15, '#121117');
      ditherRect(ctx, 0, 12, 46, 12, '#1d1b24', 0.5);
      rect(ctx, 0, 9, 46, 1, '#2f2c38');
      rect(ctx, 2, 22, 42, 1, '#ff2e88');
      turntable(ctx, 1, 1, f);
      turntable(ctx, 31, 1, f + 2);
      mixer(ctx, 16, 0, 14, f);
    },
  },
  // 3. booth pro
  {
    w: 56,
    h: 30,
    draw: (ctx, p, f) => {
      // tastiera synth di lato
      rect(ctx, 0, 6, 10, 5, '#1b1a21');
      for (let i = 0; i < 9; i++) px(ctx, 1 + i, 9, i % 3 === 1 ? '#111' : '#f0f0f0');
      rect(ctx, 0, 9, 10, 2, '#f0f0f0');
      for (let i = 1; i < 10; i += 2) px(ctx, i, 9, '#111');
      cdj(ctx, 10, 0, f);
      mixer(ctx, 23, 0, 11, f);
      cdj(ctx, 34, 0, f + 1);
      rect(ctx, 47, 4, 9, 7, '#2a2933');
      rect(ctx, 48, 5, 7, 3, '#ff2e88');
      // pannello frontale
      rect(ctx, 0, 11, 56, 19, '#0d0c12');
      rect(ctx, 0, 11, 56, 1, '#3a3842');
      ditherRect(ctx, 1, 13, 54, 14, '#16141d', 0.5);
      const neon = p ? '#ffffff' : f % 2 === 0 ? '#ff2e88' : '#c21f6a';
      rect(ctx, 2, 27, 52, 1, neon);
      rect(ctx, 2, 13, 52, 1, '#3df0ff');
      // logo
      const L = '#3df0ff';
      const lx = 20;
      rect(ctx, lx, 17, 1, 6, L);
      rect(ctx, lx + 3, 17, 1, 6, L);
      rect(ctx, lx, 17, 4, 1, L);
      rect(ctx, lx, 20, 4, 1, L);
      rect(ctx, lx + 6, 17, 4, 1, L);
      rect(ctx, lx + 6, 17, 1, 3, L);
      rect(ctx, lx + 6, 20, 4, 1, L);
      rect(ctx, lx + 9, 20, 1, 3, L);
      rect(ctx, lx + 6, 22, 4, 1, L);
      rect(ctx, lx + 12, 17, 1, 6, L);
      rect(ctx, lx + 12, 17, 4, 1, L);
      rect(ctx, lx + 15, 17, 1, 3, L);
      rect(ctx, lx + 12, 20, 4, 1, L);
      line(ctx, lx + 13, 21, lx + 15, 22, L);
    },
  },
  // 4. torre modulare
  {
    w: 62,
    h: 42,
    draw: (ctx, p, f) => {
      // rack modulare dietro
      rect(ctx, 6, 0, 50, 16, '#17161c');
      rect(ctx, 6, 0, 50, 1, '#a7acbf');
      for (let r = 0; r < 2; r++)
        for (let m = 0; m < 8; m++) {
          const x = 8 + m * 6;
          const y = 2 + r * 7;
          rect(ctx, x, y, 5, 6, ['#2c2b35', '#3a2a40', '#203038', '#2c2b35'][(m + r) % 4]);
          px(ctx, x + 1, y + 1, '#c9c9d6');
          px(ctx, x + 3, y + 1, '#c9c9d6');
          const on = hash2(m, r * 10 + f, 4) < 0.5 || p;
          px(ctx, x + 2, y + 4, on ? ['#ff2e88', '#3df0ff', '#ffe23d', '#a6ff3d'][m % 4] : '#333');
        }
      // cavi patch
      const cab = ['#ff2e88', '#3df0ff', '#ffe23d', '#a6ff3d', '#ff8a1f'];
      for (let i = 0; i < 5; i++) {
        const x0 = 10 + i * 9;
        const x1 = x0 + 7 + (i % 2) * 6;
        for (let t = 0; t <= 10; t++) {
          const x = x0 + ((x1 - x0) * t) / 10;
          const y = 4 + i % 2 * 7 + Math.sin((t / 10) * Math.PI) * 4;
          px(ctx, x, y, cab[i]);
        }
      }
      cdj(ctx, 6, 14, f);
      mixer(ctx, 19, 14, 14, f);
      cdj(ctx, 33, 14, f + 1);
      rect(ctx, 46, 16, 12, 9, '#1b1a21');
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) rect(ctx, 47 + i * 3, 17 + j * 3, 2, 2, (i + j + f) % 3 === 0 ? '#ff2e88' : '#3a3842');
      // booth con fiamme neon
      rect(ctx, 0, 25, 62, 17, '#0b0a10');
      rect(ctx, 0, 25, 62, 1, '#d8dce8');
      for (let x = 1; x < 61; x++) {
        const hgt = 3 + Math.floor((Math.sin(x * 0.7 + f * 1.3) * 0.5 + 0.5) * 7 + hash2(x, f, 9) * 3);
        for (let k = 0; k < hgt; k++) px(ctx, x, 40 - k, k < 2 ? '#ffe23d' : k < 5 ? '#ff8a1f' : k < 8 ? '#ff2e4d' : '#a3165a');
      }
      rect(ctx, 0, 41, 62, 1, p ? '#ffffff' : '#3df0ff');
      strokeRect(ctx, 0, 25, 62, 17, '#3a3842');
    },
  },
];

export function consoleFrames(tier: number): HTMLCanvasElement[] {
  const m = CONSOLE_MODELS[Math.max(0, Math.min(CONSOLE_MODELS.length - 1, tier - 1))];
  return [0, 1, 2, 3].map((f) => {
    const [cv, ctx] = makeCanvas(m.w, m.h);
    m.draw(ctx, false, f);
    return outlined(cv, OUTLINE);
  });
}
export function consolePumpFrame(tier: number): HTMLCanvasElement {
  const m = CONSOLE_MODELS[Math.max(0, Math.min(CONSOLE_MODELS.length - 1, tier - 1))];
  const [cv, ctx] = makeCanvas(m.w, m.h);
  m.draw(ctx, true, 0);
  return outlined(cv, OUTLINE);
}
