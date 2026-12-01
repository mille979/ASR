// Menu iniziale a forma di CDJ: metallo spazzolato, jog wheel con anello LED e tasto PLAY illuminato.
import { clamp } from '../core/util';
import { FONT_BIG, FONT_SMALL, drawText } from '../gfx/font';
import { Ctx, bayer, circle, hash2, line, makeCanvas, mix, px, rect, ring, shade, strokeRect } from '../gfx/pixel';
import { art } from '../gfx/sprites';
import { Gui } from './gui';

const BODY_CACHE = new Map<string, HTMLCanvasElement>();

/** tasto rotondo in gomma con anello LED (CUE, PLAY) */
export function roundButton(ctx: Ctx, cx: number, cy: number, r: number, color: string, ledLevel: number, held: boolean, inner: number) {
  const oy = held ? 1 : 0;
  ring(ctx, cx, cy, r + 2, ledLevel > 0.3 ? mix(color, '#ffffff', clamp(ledLevel - 0.7, 0, 0.6)) : shade(color, -0.6), 2);
  circle(ctx, cx, cy + 1, r, '#050407');
  circle(ctx, cx, cy + oy, r, '#1f1e25');
  circle(ctx, cx - 1, cy - 1 + oy, r - 2, '#2a2932');
  for (let a = 0; a < 10; a++) {
    const ang = Math.PI * (1.1 + a * 0.05);
    px(ctx, cx + Math.cos(ang) * (r - 2), cy + oy + Math.sin(ang) * (r - 2), '#4a4856');
  }
  if (inner > 0.5) ring(ctx, cx, cy + oy, r - 1, shade(color, -0.4 + clamp(inner - 0.5, 0, 0.5)), 1);
}

/** il tasto PLAY/PAUSE del CDJ: alone verde retinato che pulsa, icona ▶|| */
export class PlayButton {
  hoverT = 0;
  pressFlash = 0;
  draw(ctx: Ctx, gui: Gui, id: string, cx: number, cy: number, r: number, dt: number, pulse: number, blink = 0): boolean {
    this.pressFlash = Math.max(0, this.pressFlash - dt * 3);
    const a = gui.area(id, cx - r - 4, cy - r - 4, r * 2 + 8, r * 2 + 8, '');
    this.hoverT = clamp(this.hoverT + (a.hover ? dt * 6 : -dt * 4), 0, 1);
    if (a.clicked) this.pressFlash = 1;
    let glow = clamp(0.45 + 0.4 * pulse + this.hoverT * 0.5 + this.pressFlash, 0, 1.4);
    // lampeggio lento come un deck in pausa
    if (blink > 0 && this.hoverT < 0.3) glow *= 0.35 + 0.65 * blink;
    const haloR = r + 9 + Math.round(this.hoverT * 3);
    for (let y = -haloR; y <= haloR; y++)
      for (let x = -haloR; x <= haloR; x++) {
        const d = Math.hypot(x + 0.5, y + 0.5);
        if (d < r + 2 || d > haloR) continue;
        const al = (1 - (d - r - 2) / (haloR - r - 2)) * glow * 0.9;
        if (al > bayer(cx + x, cy + y)) px(ctx, cx + x, cy + y, al > 0.7 ? '#b8ffcc' : '#3df07a');
      }
    roundButton(ctx, cx, cy, r, '#3df07a', glow, a.held, glow);
    const ic = a.hover || this.pressFlash > 0 ? '#ffffff' : mix('#3df07a', '#ffffff', 0.4);
    const ix = cx - 7;
    const iy = cy - 4 + (a.held ? 1 : 0);
    for (let k = 0; k < 4; k++) rect(ctx, ix + k, iy + k, 1, 8 - k * 2, ic);
    rect(ctx, ix + 6, iy, 2, 8, ic);
    rect(ctx, ix + 10, iy, 2, 8, ic);
    if (a.hover) gui.canvas.style.cursor = 'pointer';
    return a.clicked;
  }
}

export interface CharPick {
  index: number;
  names: string[];
  frames: HTMLCanvasElement[];
  onPick: (i: number) => void;
}

/** Metallo spazzolato orizzontale */
export function brushed(ctx: Ctx, x: number, y: number, w: number, h: number, base: string, seed = 1) {
  rect(ctx, x, y, w, h, base);
  for (let j = 0; j < h; j++) {
    const rowTone = hash2(j, 0, seed);
    for (let i = 0; i < w; i++) {
      // striature lunghe: il rumore cambia lentamente lungo x
      const streak = hash2(Math.floor((i + j * 37) / (6 + Math.floor(rowTone * 18))), j, seed + 7);
      const v = rowTone * 0.6 + streak * 0.4;
      if (v > 0.8) px(ctx, x + i, y + j, shade(base, 0.16));
      else if (v > 0.66 && bayer(x + i, y + j) < 0.5) px(ctx, x + i, y + j, shade(base, 0.08));
      else if (v < 0.16) px(ctx, x + i, y + j, shade(base, -0.14));
      else if (v < 0.3 && bayer(x + i, y + j) < 0.4) px(ctx, x + i, y + j, shade(base, -0.07));
    }
  }
}

/** Metallo tornito (striature concentriche) */
function spun(ctx: Ctx, cx: number, cy: number, r: number, base: string) {
  for (let y = -Math.ceil(r); y <= Math.ceil(r); y++)
    for (let x = -Math.ceil(r); x <= Math.ceil(r); x++) {
      const d = Math.hypot(x + 0.5, y + 0.5);
      if (d > r) continue;
      const band = hash2(Math.floor(d * 1.7), 3, 11);
      // riflesso "a farfalla" tipico del metallo tornito
      const ang = Math.atan2(y, x);
      const glint = Math.pow(Math.abs(Math.cos(ang - Math.PI / 4)), 6);
      let col = base;
      const v = band * 0.55 + glint * 0.6;
      if (v > 0.85) col = shade(base, 0.35);
      else if (v > 0.65) col = shade(base, 0.18);
      else if (v < 0.18) col = shade(base, -0.22);
      else if (v < 0.32) col = shade(base, -0.1);
      if (v > 0.55 && v <= 0.65 && bayer(x + 64, y + 64) < 0.5) col = shade(base, 0.18);
      ctx.fillStyle = col;
      ctx.fillRect(Math.floor(cx + x), Math.floor(cy + y), 1, 1);
    }
}

export function screwHead(ctx: Ctx, x: number, y: number) {
  circle(ctx, x + 1.5, y + 1.5, 2, '#2a2930');
  px(ctx, x + 1, y + 1, '#d8dce8');
  line(ctx, x, y + 2, x + 3, y + 1, '#55535f');
}

interface DeckGeo {
  x: number;
  y: number;
  w: number;
  h: number;
  jx: number;
  jy: number;
  jr: number;
  playX: number;
  playY: number;
  playR: number;
  cueX: number;
  cueY: number;
  cueR: number;
  faderX: number;
  faderY0: number;
  faderY1: number;
}

function geometry(cw: number, ch: number): DeckGeo {
  const h = Math.min(ch - 16, 250);
  const w = Math.round(h * 0.86);
  const x = Math.round(cw / 2 - w / 2);
  const y = Math.round(ch / 2 - h / 2);
  const jr = Math.round(w * 0.225);
  return {
    x,
    y,
    w,
    h,
    jx: Math.round(x + w / 2 + 4),
    jy: Math.round(y + h * 0.575),
    jr,
    playX: x + Math.round(w * 0.14),
    playY: y + Math.round(h * 0.88),
    playR: Math.max(10, Math.round(w * 0.065)),
    cueX: x + Math.round(w * 0.14),
    cueY: y + Math.round(h * 0.74),
    cueR: Math.max(8, Math.round(w * 0.05)),
    faderX: x + w - Math.round(w * 0.1),
    faderY0: y + Math.round(h * 0.45),
    faderY1: y + Math.round(h * 0.86),
  };
}

function deckBody(G: DeckGeo): HTMLCanvasElement {
  const key = `${G.w}x${G.h}`;
  const cached = BODY_CACHE.get(key);
  if (cached) return cached;
  const [cv, ctx] = makeCanvas(G.w + 4, G.h + 4);
  const W = G.w;
  const H = G.h;
  // ombra e scocca
  rect(ctx, 3, 4, W, H, 'rgba(0,0,0,0.55)');
  rect(ctx, 0, 0, W, H, '#101015');
  // piastra superiore in alluminio spazzolato
  brushed(ctx, 3, 3, W - 6, H - 6, '#8d929f', 5);
  // smussi
  rect(ctx, 3, 3, W - 6, 1, '#e4e7f0');
  rect(ctx, 3, 3, 1, H - 6, '#c9ccd8');
  rect(ctx, 3, H - 4, W - 6, 1, '#4a4d58');
  rect(ctx, W - 4, 3, 1, H - 6, '#5a5d68');
  // angoli tagliati
  for (const [cx, cy] of [
    [0, 0],
    [W - 3, 0],
    [0, H - 3],
    [W - 3, H - 3],
  ])
    ctx.clearRect(cx, cy, 3, 3);
  screwHead(ctx, 6, 6);
  screwHead(ctx, W - 10, 6);
  screwHead(ctx, 6, H - 10);
  screwHead(ctx, W - 10, H - 10);

  const lx = (v: number) => v - G.x;
  const ly = (v: number) => v - G.y;
  // vano del display
  const dx = 14;
  const dy = 12;
  const dw = W - 28;
  const dh = Math.round(H * 0.2);
  rect(ctx, dx - 2, dy - 2, dw + 4, dh + 4, '#16151a');
  rect(ctx, dx - 1, dy - 1, dw + 2, 1, '#55535f');
  // fascia nera sotto al display con i pulsanti
  // jog wheel: incavo, gomma zigrinata, piatto tornito
  const jx = lx(G.jx);
  const jy = ly(G.jy);
  const R = G.jr;
  circle(ctx, jx + 1, jy + 2, R + 7, 'rgba(0,0,0,0.5)');
  circle(ctx, jx, jy, R + 7, '#1a191f');
  circle(ctx, jx, jy, R + 5, '#0b0a0e');
  circle(ctx, jx, jy, R + 1, '#18171c');
  const ticks = Math.round(R * 2.2);
  for (let i = 0; i < ticks; i++) {
    const a = (i / ticks) * Math.PI * 2;
    line(ctx, jx + Math.cos(a) * (R - 3), jy + Math.sin(a) * (R - 3), jx + Math.cos(a) * R, jy + Math.sin(a) * R, '#2c2b33');
  }
  spun(ctx, jx, jy, R - 4, '#a3a8b6');
  ring(ctx, jx, jy, R - 4, '#3a3944', 1);
  // incavo del display centrale
  const cr = Math.round(R * 0.38);
  circle(ctx, jx, jy, cr + 2, '#3a3944');
  circle(ctx, jx, jy, cr + 1, '#0b0a0e');
  // slot del pitch fader
  const fx = lx(G.faderX);
  const f0 = ly(G.faderY0);
  const f1 = ly(G.faderY1);
  rect(ctx, fx - 2, f0, 5, f1 - f0, '#0b0a0e');
  rect(ctx, fx - 1, f0 + 1, 3, f1 - f0 - 2, '#1d1c22');
  for (let i = 0; i <= 8; i++) {
    const yy = Math.round(f0 + ((f1 - f0) * i) / 8);
    rect(ctx, fx - 8, yy, i === 4 ? 5 : 3, 1, i === 4 ? '#ffffff' : '#2a2930');
  }
  // incavi dei pulsanti CUE e PLAY
  circle(ctx, lx(G.cueX), ly(G.cueY), G.cueR + 3, '#2a2930');
  circle(ctx, lx(G.playX), ly(G.playY), G.playR + 3, '#2a2930');
  BODY_CACHE.set(key, cv);
  return cv;
}

export class TitleDeck {
  private hoverT = 0;
  private play = new PlayButton();
  private cueFlash = 0;
  private spin = 0;
  private pick: CharPick = { index: 0, names: ['DJ MIKO'], frames: [], onPick: () => {} };

  /** centro del jog nelle coordinate del canvas (per la transizione verso il gioco) */
  jogCenter(cw: number, ch: number) {
    const G = geometry(cw, ch);
    return { x: G.jx, y: G.jy, r: G.jr };
  }

  draw(ctx: Ctx, gui: Gui, cw: number, ch: number, t: number, dt: number, best: number, onPlay: () => void, onCue: () => void, pick: CharPick) {
    const G = geometry(cw, ch);
    this.pick = pick;
    ctx.drawImage(deckBody(G), G.x, G.y);
    this.spin += dt * (1.6 + this.hoverT * 3);
    this.cueFlash = Math.max(0, this.cueFlash - dt * 4);
    const beat = (t * 140) / 60;
    const beatPulse = Math.pow(1 - (beat % 1), 2);

    this.display(ctx, G, t, beat, best);
    this.jog(ctx, G, t, beatPulse);
    this.fader(ctx, G);
    this.smallButtons(ctx, gui, G, t, beatPulse);

    // ---- CUE (arancione, lampeggia come su un deck in pausa)
    const cue = gui.area('cue', G.cueX - G.cueR - 2, G.cueY - G.cueR - 2, G.cueR * 2 + 4, G.cueR * 2 + 4, '');
    if (cue.clicked) {
      this.cueFlash = 1;
      onCue();
    }
    const cueOn = Math.floor(t * 2) % 2 === 0 || this.cueFlash > 0 || cue.hover;
    this.roundButton(ctx, G.cueX, G.cueY, G.cueR, '#ff8a1f', cueOn ? 1 : 0.15, cue.held, 0.3 + this.cueFlash);
    drawText(ctx, 'CUE', G.cueX, G.cueY - 2, cueOn ? '#ffb066' : '#9a6a3a', FONT_SMALL, { align: 'center' });

    // ---- PLAY / PAUSE con luce intorno
    if (this.play.draw(ctx, gui, 'play', G.playX, G.playY, G.playR, dt, beatPulse)) onPlay();
    this.hoverT = this.play.hoverT;
    drawText(ctx, 'PLAY/PAUSE', G.playX, G.playY + G.playR + 6, this.play.hoverT > 0.5 ? '#ffffff' : '#2a2930', FONT_SMALL, { align: 'center' });
    // freccia che invita a premere
    if (this.play.hoverT < 0.5) {
      const ax = G.playX + G.playR + 12 + Math.round(Math.sin(t * 6) * 2);
      drawText(ctx, '◀', ax, G.playY - 3, '#3df07a', FONT_BIG, { shadow: '#0b0a0e' });
      drawText(ctx, 'PREMI PLAY', ax + 9, G.playY - 2, '#0b0a0e', FONT_SMALL);
    }
  }

  private roundButton(ctx: Ctx, cx: number, cy: number, r: number, color: string, ledLevel: number, held: boolean, inner: number) {
    roundButton(ctx, cx, cy, r, color, ledLevel, held, inner);
  }
  private display(ctx: Ctx, G: DeckGeo, t: number, beat: number, best: number) {
    const x = G.x + 14;
    const y = G.y + 12;
    const w = G.w - 28;
    const h = Math.round(G.h * 0.2);
    rect(ctx, x, y, w, h, '#05101c');
    for (let j = 0; j < h; j += 2) for (let i = 0; i < w; i += 2) px(ctx, x + i, y + j, '#081a2b');
    // titolo traccia
    drawText(ctx, '♪', x + 4, y + 4, '#3df0ff', FONT_BIG);
    drawText(ctx, 'ASR', x + 14, y + 4, '#ffffff', FONT_BIG);
    drawText(ctx, this.pick.names[this.pick.index] ?? '', x + 36, y + 5, '#ff8ac0', FONT_SMALL);
    // BPM e tempo
    drawText(ctx, 'BPM', x + w - 46, y + 4, '#ffb020', FONT_SMALL);
    drawText(ctx, '140.0', x + w - 4, y + 11, '#ffb020', FONT_BIG, { align: 'right' });
    const secs = Math.floor(t) % 600;
    const mm = String(Math.floor(secs / 60)).padStart(2, '0');
    const ss = String(secs % 60).padStart(2, '0');
    drawText(ctx, 'ATTACK · SUSTAIN · RELEASE', x + 4, y + 14, '#7fd8ff', FONT_SMALL);
    drawText(ctx, `ELAPSED ${mm}:${ss}`, x + 4, y + 21, '#3a6a8a', FONT_SMALL);
    drawText(ctx, best ? `REC: ONDATA ${best}` : 'PLAYTEST 0.1.0', x + 64, y + 21, best ? '#3df07a' : '#3a6a8a', FONT_SMALL);
    // forma d'onda della traccia con testina
    const wy = y + h - 9;
    const head = Math.floor(((t * 0.02) % 1) * w);
    for (let i = 2; i < w - 2; i++) {
      const v = Math.abs(Math.sin(i * 0.31) * 0.5 + Math.sin(i * 0.07 + 1) * 0.35 + (hash2(i, 9, 2) - 0.5) * 0.4);
      const hh = Math.max(1, Math.round(v * 6));
      const played = i < head;
      rect(ctx, x + i, wy + 3 - Math.floor(hh / 2), 1, hh, played ? '#2a5a7a' : (Math.floor(i / 8) % 4 === 0 ? '#ff2e88' : '#3df0ff'));
    }
    rect(ctx, x + head, wy - 2, 1, 10, '#ffffff');
    // marcatori di battuta
    const bi = Math.floor(beat) % 4;
    for (let i = 0; i < 4; i++) rect(ctx, x + w - 46 + i * 8, y + 21, 6, 3, i === bi ? '#ff2e4d' : '#1a2a3a');
  }

  private jog(ctx: Ctx, G: DeckGeo, t: number, beatPulse: number) {
    const { jx, jy, jr } = G;
    // anello LED attorno al jog: cometa rotante + pulsazione a tempo
    const segs = Math.round(jr * 3);
    const head = (this.spin * 0.9) % 1;
    for (let i = 0; i < segs; i++) {
      const u = i / segs;
      const a = u * Math.PI * 2 - Math.PI / 2;
      let d = head - u;
      if (d < 0) d += 1;
      const tail = d < 0.35 ? 1 - d / 0.35 : 0;
      const tail2 = (() => {
        let d2 = (head + 0.5) % 1 - u;
        if (d2 < 0) d2 += 1;
        return d2 < 0.2 ? 1 - d2 / 0.2 : 0;
      })();
      const base = 0.12 + beatPulse * 0.25;
      let col = '#2a1a2a';
      if (tail > 0.05) col = tail > 0.7 ? '#ffffff' : tail > 0.35 ? '#ff2e88' : '#8a1a4a';
      else if (tail2 > 0.05) col = tail2 > 0.6 ? '#e0fcff' : '#3df0ff';
      else if (base > 0.25) col = '#4a1a34';
      const rr = jr + 3.5;
      px(ctx, jx + Math.cos(a) * rr - 0.5, jy + Math.sin(a) * rr - 0.5, col);
      px(ctx, jx + Math.cos(a) * (rr + 1) - 0.5, jy + Math.sin(a) * (rr + 1) - 0.5, col === '#2a1a2a' ? '#16101a' : col);
    }
    // segni sul piatto che girano
    for (let k = 0; k < 3; k++) {
      const a = this.spin * 2 + (k * Math.PI * 2) / 3;
      const r0 = jr * 0.55;
      const r1 = jr - 7;
      line(ctx, jx + Math.cos(a) * r0, jy + Math.sin(a) * r0, jx + Math.cos(a) * r1, jy + Math.sin(a) * r1, '#6a6e7c');
    }
    // display centrale del jog
    const cr = Math.round(jr * 0.38);
    circle(ctx, jx, jy, cr, '#07060b');
    const a = this.spin * 2.4;
    line(ctx, jx, jy, jx + Math.cos(a) * (cr - 1), jy + Math.sin(a) * (cr - 1), '#ffffff');
    ring(ctx, jx, jy, cr, '#3df0ff', 1);
    // il personaggio scelto al centro del jog
    const emo = this.pick.frames[this.pick.index] ?? art().emo.down[0];
    if (cr * 2 >= emo.height + 6) ctx.drawImage(emo, Math.round(jx - emo.width / 2), Math.round(jy - emo.height / 2 + 1));
    else drawText(ctx, 'ASR', jx, jy - 3, '#ff2e88', FONT_BIG, { align: 'center' });
    void t;
  }

  private fader(ctx: Ctx, G: DeckGeo) {
    const fy = Math.round((G.faderY0 + G.faderY1) / 2);
    const fx = G.faderX;
    rect(ctx, fx - 5, fy - 3, 11, 7, '#0b0a0e');
    rect(ctx, fx - 5, fy - 4, 11, 6, '#c9ccd8');
    rect(ctx, fx - 5, fy - 4, 11, 1, '#ffffff');
    rect(ctx, fx - 5, fy - 1, 11, 1, '#0b0a0e');
    drawText(ctx, 'TEMPO', fx, G.faderY0 - 8, '#1d1c22', FONT_SMALL, { align: 'center' });
    drawText(ctx, '+-8', fx, G.faderY1 + 3, '#1d1c22', FONT_SMALL, { align: 'center' });
  }

  private smallButtons(ctx: Ctx, gui: Gui, G: DeckGeo, t: number, beatPulse: number) {
    const y = G.y + 14 + Math.round(G.h * 0.2) + 6;
    const labels = ['SYNC', 'MASTER', 'LOOP', 'SLIP'];
    const lit = [beatPulse > 0.5, true, false, false];
    const bw = Math.floor((G.w - 40) / 4);
    labels.forEach((l, i) => {
      const x = G.x + 20 + i * bw;
      rect(ctx, x, y + 1, bw - 6, 9, '#0b0a0e');
      rect(ctx, x, y, bw - 6, 9, '#2a2930');
      rect(ctx, x + 1, y + 1, bw - 8, 1, lit[i] ? (i === 0 ? '#ff8a1f' : '#3df0ff') : '#3a3944');
      drawText(ctx, l, x + (bw - 6) / 2, y + 3, lit[i] ? '#ffffff' : '#9aa0b4', FONT_SMALL, { align: 'center' });
    });
    // hot cue A-D: scelgono il personaggio
    const cy = y + 13;
    const cols = ['#ff2e88', '#ff5fd0', '#ff6a3d', '#ffe23d'];
    const pk = this.pick;
    for (let i = 0; i < 4; i++) {
      const x = G.x + 20 + i * bw;
      const avail = i < pk.names.length;
      const sel = i === pk.index;
      const a = gui.area('cue-' + i, x, cy, bw - 6, 7, '');
      if (a.clicked && avail && !sel) pk.onPick(i);
      const blink = !avail && Math.floor(t * 4 + i) % 4 === 0;
      rect(ctx, x, cy + 1, bw - 6, 7, '#0b0a0e');
      rect(ctx, x, cy + (a.held ? 1 : 0), bw - 6, 7, sel ? cols[i] : avail ? shade(cols[i], a.hover ? -0.35 : -0.62) : blink ? '#3a3944' : '#26252c');
      const label = avail ? pk.names[i].replace('DJ ', '') : '?';
      drawText(ctx, 'ABCD'[i], x + 2, cy + 1 + (a.held ? 1 : 0), sel ? '#0b0a0e' : '#ffffff', FONT_SMALL);
      drawText(ctx, label, x + bw - 9, cy + 1 + (a.held ? 1 : 0), sel ? '#0b0a0e' : avail ? '#ffffff' : '#5a5866', FONT_SMALL, { align: 'right' });
    }
    strokeRect(ctx, G.x + 16, y - 3, G.w - 32, 26, 'rgba(0,0,0,0.25)');
  }
}
