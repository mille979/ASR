// GUI immediate-mode su canvas a bassa risoluzione, con widget skeuomorfici in pixel art.
import { clamp } from '../core/util';
import { FONT_SMALL, drawText } from '../gfx/font';
import { Ctx, bayer, circle, line, makeCanvas, mix, px, rect, ring, shade, strokeRect } from '../gfx/pixel';

export class Gui {
  canvas: HTMLCanvasElement;
  ctx: Ctx;
  mx = -100;
  my = -100;
  down = false;
  pressed = false;
  released = false;
  wheel = 0;
  shift = false;
  dbl = false;
  rightPressed = false;
  active: string | null = null;
  hot: string | null = null;
  tooltip = '';
  dragY = 0;
  dragVal = 0;
  t = 0;
  enabled = true;
  captureWheel = true;
  /** feedback sonoro dei widget */
  sound: (kind: 'hover' | 'click' | 'tick' | 'toggle' | 'pad' | 'detent') => void = () => {};
  private prevHot: string | null = null;
  private evPressed = false;
  private evReleased = false;
  private evDbl = false;
  private evRight = false;
  onInteract: () => void = () => {};

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    const toLocal = (e: PointerEvent | MouseEvent | WheelEvent) => {
      const sx = this.canvas.width / Math.max(1, this.canvas.clientWidth);
      const sy = this.canvas.height / Math.max(1, this.canvas.clientHeight);
      this.mx = Math.floor(e.offsetX * sx);
      this.my = Math.floor(e.offsetY * sy);
      this.shift = e.shiftKey;
    };
    canvas.addEventListener('pointerdown', (e) => {
      toLocal(e);
      if (e.button === 2) {
        this.evRight = true;
        return;
      }
      this.down = true;
      this.evPressed = true;
      canvas.setPointerCapture(e.pointerId);
      this.onInteract();
    });
    canvas.addEventListener('pointermove', (e) => toLocal(e));
    canvas.addEventListener('pointerup', (e) => {
      toLocal(e);
      if (e.button === 2) return;
      this.down = false;
      this.evReleased = true;
    });
    canvas.addEventListener('pointerleave', () => {
      if (!this.down) {
        this.mx = -100;
        this.my = -100;
      }
    });
    canvas.addEventListener('dblclick', (e) => {
      toLocal(e);
      this.evDbl = true;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener(
      'wheel',
      (e) => {
        if (!this.captureWheel) return;
        toLocal(e);
        this.wheel += Math.sign(e.deltaY);
        e.preventDefault();
        e.stopPropagation();
      },
      { passive: false },
    );
  }

  begin(dt: number) {
    this.t += dt;
    this.pressed = this.evPressed;
    this.released = this.evReleased;
    this.dbl = this.evDbl;
    this.rightPressed = this.evRight;
    this.evPressed = this.evReleased = this.evDbl = this.evRight = false;
    this.hot = null;
    this.tooltip = '';
    this.ctx.imageSmoothingEnabled = false;
  }
  end() {
    if (this.hot && this.hot !== this.prevHot && !this.down) this.sound('hover');
    this.prevHot = this.hot;
    if (this.released) this.active = null;
    this.wheel = 0;
    this.canvas.style.cursor = this.active ? 'ns-resize' : this.hot ? 'pointer' : 'default';
  }

  hit(x: number, y: number, w: number, h: number) {
    return this.enabled && this.mx >= x && this.my >= y && this.mx < x + w && this.my < y + h;
  }

  /** Area cliccabile generica */
  area(id: string, x: number, y: number, w: number, h: number, tip = ''): { hover: boolean; clicked: boolean; held: boolean } {
    const hover = this.hit(x, y, w, h);
    if (hover) {
      this.hot = id;
      if (tip) this.tooltip = tip;
      if (this.pressed) this.active = id;
    }
    const clicked = hover && this.released && this.active === id;
    return { hover, clicked, held: this.active === id && this.down };
  }

  // ------------------------------------------------------------ manopola
  private knobCache = new Map<string, HTMLCanvasElement>();
  private knobBody(r: number, cap: string): HTMLCanvasElement {
    const key = `${r}|${cap}`;
    let c = this.knobCache.get(key);
    if (c) return c;
    const size = r * 2 + 6;
    const [cv, ctx] = makeCanvas(size, size);
    const cx = size / 2;
    circle(ctx, cx + 1, cx + 2, r + 0.5, 'rgba(0,0,0,0.55)');
    circle(ctx, cx, cx, r + 0.5, '#0a090d');
    circle(ctx, cx, cx, r - 0.5, '#3c3a46');
    // zigrinatura
    const n = Math.max(12, Math.round(r * 3));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      px(ctx, cx + Math.cos(a) * (r - 1) - 0.5, cx + Math.sin(a) * (r - 1) - 0.5, '#1d1c23');
    }
    // cappello cromato con riflesso retinato
    const cr = Math.max(2, r - 2.5);
    for (let y = -Math.ceil(cr); y <= Math.ceil(cr); y++)
      for (let x = -Math.ceil(cr); x <= Math.ceil(cr); x++) {
        const d = Math.hypot(x + 0.5, y + 0.5);
        if (d > cr) continue;
        const l = clamp(0.5 - (x + y) / (cr * 3.2), 0, 1);
        const base = l > 0.72 ? '#ffffff' : l > 0.55 ? mix(cap, '#ffffff', 0.55) : l > 0.38 ? cap : l > 0.22 ? shade(cap, -0.35) : shade(cap, -0.6);
        let col = base;
        if (l > 0.45 && l < 0.6 && bayer(x + 8, y + 8) < 0.5) col = mix(cap, '#ffffff', 0.55);
        ctx.fillStyle = col;
        ctx.fillRect(Math.floor(cx + x), Math.floor(cx + y), 1, 1);
      }
    ring(ctx, cx, cx, cr + 0.5, '#15141a', 1);
    this.knobCache.set(key, cv);
    return cv;
  }

  /**
   * Manopola: trascina in verticale, rotella per regolare, doppio click per il default.
   * Ritorna il nuovo valore 0..1.
   */
  knob(
    id: string,
    cx: number,
    cy: number,
    r: number,
    value: number,
    o: { color: string; def?: number; tip?: string; pending?: boolean; disabled?: boolean; steps?: number; cap?: string; live?: number },
  ): number {
    const ctx = this.ctx;
    let v = value;
    const disabled = !!o.disabled;
    const a = this.area(id, cx - r - 3, cy - r - 3, r * 2 + 6, r * 2 + 6, disabled ? '' : o.tip);
    if (!disabled) {
      if (a.hover && this.pressed) {
        this.dragY = this.my;
        this.dragVal = v;
      }
      if (this.active === id && this.down) {
        const sens = this.shift ? 600 : 140;
        v = clamp(this.dragVal + (this.dragY - this.my) / sens, 0, 1);
      }
      if (a.hover && this.wheel) v = clamp(v - this.wheel * (this.shift ? 0.01 : 0.04), 0, 1);
      if (a.hover && this.dbl && o.def !== undefined) v = o.def;
      if (o.steps) v = Math.round(v * (o.steps - 1)) / (o.steps - 1);
      if (Math.floor(v * 24 + 1e-6) !== Math.floor(value * 24 + 1e-6)) this.sound('tick');
    }
    // anello LED
    const segs = Math.max(11, Math.round(r * 2.2));
    const a0 = Math.PI * 0.75;
    const span = Math.PI * 1.5;
    const blink = o.pending && Math.floor(this.t * 6) % 2 === 0;
    for (let i = 0; i < segs; i++) {
      const t = i / (segs - 1);
      const ang = a0 + span * t;
      const lit = t <= v + 1e-6;
      let col = lit ? (o.pending ? (blink ? '#ffb020' : '#a86a10') : o.color) : '#22202a';
      if (disabled) col = '#1a1920';
      if (o.live !== undefined && o.pending && Math.abs(t - o.live) < 0.5 / segs) col = '#ffffff';
      px(ctx, cx + Math.cos(ang) * (r + 2.2) - 0.5, cy + Math.sin(ang) * (r + 2.2) - 0.5, col);
    }
    const body = this.knobBody(r, disabled ? '#5a5866' : o.cap ?? '#c9ccd8');
    ctx.drawImage(body, Math.round(cx - body.width / 2), Math.round(cy - body.height / 2));
    const ang = a0 + span * v;
    const inner = Math.max(1, r * 0.25);
    line(ctx, cx + Math.cos(ang) * inner - 0.5, cy + Math.sin(ang) * inner - 0.5, cx + Math.cos(ang) * (r - 1.5) - 0.5, cy + Math.sin(ang) * (r - 1.5) - 0.5, disabled ? '#2a2830' : '#0b0a0f');
    if (a.hover && !disabled) ring(ctx, cx, cy, r + 4, 'rgba(255,255,255,0.25)', 1);
    return v;
  }

  /** Selettore a scatti: clic sinistro avanti, destro indietro, rotella */
  stepKnob(id: string, cx: number, cy: number, r: number, index: number, labels: readonly string[], o: { color: string; tip?: string; pending?: boolean; disabled?: (i: number) => boolean; labelColor?: string }) {
    const n = labels.length;
    let idx = index;
    const a = this.area(id, cx - r - 3, cy - r - 3, r * 2 + 6, r * 2 + 6, o.tip);
    const ok = (i: number) => !o.disabled || !o.disabled(i);
    const move = (dir: number) => {
      let j = idx;
      for (let k = 0; k < n; k++) {
        j = clamp(j + dir, 0, n - 1);
        if (ok(j)) {
          idx = j;
          return;
        }
      }
    };
    if (a.clicked) move(this.shift ? -1 : 1);
    if (a.hover && this.rightPressed) move(-1);
    if (a.hover && this.wheel) move(this.wheel > 0 ? -1 : 1);
    if (a.clicked && idx === index && idx === n - 1) {
      // dal fondo torna all'inizio
      for (let j = 0; j < n; j++)
        if (ok(j)) {
          idx = j;
          break;
        }
    }
    if (idx !== index) this.sound('detent');
    const ctx = this.ctx;
    const a0 = Math.PI * 0.75;
    const span = Math.PI * 1.5;
    const blink = o.pending && Math.floor(this.t * 6) % 2 === 0;
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0 : i / (n - 1);
      const ang = a0 + span * t;
      const col = i === idx ? (o.pending ? (blink ? '#ffb020' : '#a86a10') : o.color) : ok(i) ? '#3a3844' : '#1a1920';
      px(ctx, cx + Math.cos(ang) * (r + 2.2) - 0.5, cy + Math.sin(ang) * (r + 2.2) - 0.5, col);
    }
    const body = this.knobBody(r, '#9aa0b4');
    ctx.drawImage(body, Math.round(cx - body.width / 2), Math.round(cy - body.height / 2));
    const ang = a0 + span * (n === 1 ? 0 : idx / (n - 1));
    line(ctx, cx - 0.5, cy - 0.5, cx + Math.cos(ang) * (r - 1) - 0.5, cy + Math.sin(ang) * (r - 1) - 0.5, '#0b0a0f');
    if (a.hover) ring(ctx, cx, cy, r + 4, 'rgba(255,255,255,0.25)', 1);
    return idx;
  }

  /** Pulsante gommoso con LED; draw disegna il contenuto */
  pad(id: string, x: number, y: number, w: number, h: number, lit: boolean, color: string, tip: string, draw?: (ctx: Ctx, x: number, y: number, w: number, h: number) => void, o: { pending?: boolean; disabled?: boolean } = {}) {
    const ctx = this.ctx;
    const a = this.area(id, x, y, w, h, o.disabled ? '' : tip);
    const pressedDown = a.held;
    const oy = pressedDown ? 1 : 0;
    rect(ctx, x, y + 1, w, h, '#050407');
    const base = o.disabled ? '#1c1b22' : lit ? shade(color, -0.55) : '#2e2c37';
    rect(ctx, x, y + oy, w, h - 1, base);
    rect(ctx, x, y + oy, w, 1, o.disabled ? '#26252c' : lit ? shade(color, -0.2) : '#46434f');
    if (lit && !o.disabled) {
      const blink = o.pending && Math.floor(this.t * 6) % 2 === 0;
      rect(ctx, x + 1, y + oy + 1, w - 2, 1, o.pending ? (blink ? '#ffb020' : '#7a4a08') : color);
    }
    if (draw) draw(ctx, x, y + oy, w, h);
    if (a.hover && !o.disabled) strokeRect(ctx, x - 1, y - 1 + oy, w + 2, h + 1, 'rgba(255,255,255,0.35)');
    if (a.clicked && !o.disabled) this.sound('pad');
    return a.clicked && !o.disabled;
  }

  /** Levetta a 2 posizioni */
  toggle(id: string, x: number, y: number, on: boolean, tip: string, o: { pending?: boolean; color?: string; disabled?: boolean } = {}) {
    const ctx = this.ctx;
    const a = this.area(id, x - 1, y - 1, 9, 13, o.disabled ? '' : tip);
    let v = on;
    if (a.clicked && !o.disabled) {
      v = !v;
      this.sound('toggle');
    }
    rect(ctx, x, y + 2, 7, 9, '#0b0a0f');
    rect(ctx, x + 1, y + 3, 5, 7, '#2a2832');
    circle(ctx, x + 3.5, y + 6.5, 2, '#8a8fa2');
    const ty = v ? y : y + 7;
    rect(ctx, x + 2, Math.min(ty + 2, y + 6), 3, 4, '#c9ccd8');
    rect(ctx, x + 1, ty, 5, 3, v ? '#f0f2ff' : '#9aa0b4');
    rect(ctx, x + 1, ty, 5, 1, '#ffffff');
    const blink = o.pending && Math.floor(this.t * 6) % 2 === 0;
    const led = o.disabled ? '#1a1920' : v ? (o.pending ? (blink ? '#ffb020' : '#7a4a08') : o.color ?? '#ff2e4d') : '#3a1218';
    rect(ctx, x + 9, y + 4, 2, 2, led);
    if (a.hover && !o.disabled) strokeRect(ctx, x - 1, y - 1, 9, 13, 'rgba(255,255,255,0.3)');
    return v;
  }

  led(x: number, y: number, on: boolean, color: string, size = 2) {
    rect(this.ctx, x, y, size, size, on ? color : shade(color, -0.75));
    if (on && size >= 2) px(this.ctx, x, y, mix(color, '#ffffff', 0.6));
  }

  label(text: string, x: number, y: number, color = '#c9ccd8', align: 'left' | 'center' | 'right' = 'center') {
    drawText(this.ctx, text, x, y, color, FONT_SMALL, { align });
  }
}

/** pannello metallico con viti */
export function metalPanel(ctx: Ctx, x: number, y: number, w: number, h: number, base = '#2b2934', title?: string, titleColor = '#ff2e88') {
  rect(ctx, x, y, w, h, '#09080c');
  rect(ctx, x + 1, y + 1, w - 2, h - 2, base);
  // spazzolato
  for (let j = y + 2; j < y + h - 2; j += 2) {
    for (let i = x + 2; i < x + w - 2; i++) if (bayer(i, j) < 0.18) px(ctx, i, j, shade(base, 0.08));
  }
  rect(ctx, x + 1, y + 1, w - 2, 1, shade(base, 0.25));
  rect(ctx, x + 1, y + h - 2, w - 2, 1, shade(base, -0.4));
  const screw = (sx: number, sy: number) => {
    circle(ctx, sx + 1.5, sy + 1.5, 1.6, '#0d0c10');
    px(ctx, sx + 1, sy + 1, '#9aa0b4');
    px(ctx, sx + 2, sy + 1, '#5a5866');
    px(ctx, sx + 1, sy + 2, '#5a5866');
  };
  screw(x + 2, y + 2);
  screw(x + w - 5, y + 2);
  screw(x + 2, y + h - 5);
  screw(x + w - 5, y + h - 5);
  if (title) {
    const tw = title.length * 4 + 5;
    const tx = Math.round(x + w / 2 - tw / 2);
    rect(ctx, tx, y + 2, tw, 7, '#0d0c10');
    rect(ctx, tx, y + 8, tw, 1, titleColor);
    drawText(ctx, title, x + w / 2, y + 3, '#e8e8f4', FONT_SMALL, { align: 'center' });
  }
}

/** display VFD verde-azzurro */
export function vfd(ctx: Ctx, x: number, y: number, w: number, h: number) {
  rect(ctx, x - 1, y - 1, w + 2, h + 2, '#000000');
  rect(ctx, x, y, w, h, '#06140f');
  for (let j = 0; j < h; j += 2) for (let i = 0; i < w; i += 2) px(ctx, x + i, y + j, '#0a1f18');
  rect(ctx, x, y, w, 1, '#0f2a22');
}
export const VFD_ON = '#5dffd0';
export const VFD_DIM = '#1d5a48';
