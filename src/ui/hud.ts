// HUD in pixel art: stato partita, avvisi, QTE, negozio, schermate.
import { CONSOLES, ENEMIES, EnemyKind, GATES, GENRES, LOOP_BY_ID, POWERS, REPAIR_COST, REPAIR_HP, SPEAKERS, ShopItem, WAVE_COLOR, WAVE_NAME, Wave } from '../core/config';
import { currentLoopId } from '../core/patch';
import { clamp } from '../core/util';
import { FONT_BIG, FONT_SMALL, drawText, textWidth, wrapText } from '../gfx/font';
import { consoleFrames, speakerFrames } from '../gfx/gear';
import { Ctx, circle, ditherRect, line, px, rect, ring, shade, strokeRect } from '../gfx/pixel';
import { art, waveIcon } from '../gfx/sprites';
import { Enemy, Game, KEY_LABEL } from '../game/game';
import { Gui } from './gui';
import { SECTIONS } from '../audio/arranger';
import { PlayButton, TitleDeck, brushed, screwHead } from './titleDeck';
import { CHAR_IDS, LOOKS } from '../gfx/characters';

export class Hud {
  gui: Gui;
  game: Game;
  scale = 3;
  w = 480;
  h = 270;
  private icons = new Map<string, HTMLCanvasElement>();
  private gearIcons = new Map<string, HTMLCanvasElement>();
  private deck = new TitleDeck();
  private lastDt = 0.016;
  /** istantanea del menu che si tuffa nel jog quando premi PLAY */
  private snap: HTMLCanvasElement | null = null;
  private snapT = 0;
  private snapJog = { x: 0, y: 0 };
  onStart: () => void = () => {};

  constructor(canvas: HTMLCanvasElement, game: Game) {
    this.gui = new Gui(canvas);
    this.gui.captureWheel = false;
    this.game = game;
    this.gui.sound = (k) => {
      if (k === 'hover') game.eng.sfxHover();
      else if (k === 'click') game.eng.sfxClick();
    };
    this.resize();
  }

  resize() {
    const W = window.innerWidth;
    const H = window.innerHeight;
    this.scale = Math.max(2, Math.round(Math.min(W / 480, H / 270)));
    this.w = Math.ceil(W / this.scale);
    this.h = Math.ceil(H / this.scale);
    this.gui.canvas.width = this.w;
    this.gui.canvas.height = this.h;
  }

  private icon(w: Wave, color = WAVE_COLOR[w]) {
    const k = w + color;
    let c = this.icons.get(k);
    if (!c) {
      c = waveIcon(w, color);
      this.icons.set(k, c);
    }
    return c;
  }

  /** mondo -> coordinate HUD */
  private proj(x: number, y: number, z: number): [number, number, boolean] {
    const [sx, sy, ok] = this.game.world.toScreen(x, y, z);
    return [sx / this.scale, sy / this.scale, ok];
  }

  draw(dt: number) {
    const g = this.game;
    const gui = this.gui;
    const ctx = gui.ctx;
    gui.enabled = true;
    this.lastDt = dt;
    gui.begin(dt);
    ctx.clearRect(0, 0, this.w, this.h);
    if (g.phase === 'title') {
      this.title(ctx);
      gui.end();
      return;
    }
    // durante la carrellata iniziale l'HUD compare solo alla fine
    const cineA = g.world.cine ? clamp((g.world.cineProgress - 0.72) / 0.28, 0, 1) : 1;
    ctx.globalAlpha = cineA;
    // negozio aperto: finestra modale, sotto resta solo la barra superiore
    if (g.phase === 'intermission' && g.shopOpen && !g.paused) {
      this.topBar(ctx);
      this.intermission(ctx);
      ctx.globalAlpha = 1;
      this.drawSnap(ctx, dt);
      gui.end();
      return;
    }
    this.worldOverlays(ctx);
    this.topBar(ctx);
    this.upcoming(ctx);
    if (!g.synthOpen) {
      this.bottomBar(ctx);
      this.powerSlots(ctx);
    } else this.toastBase = Math.round(this.h * 0.38) - 6;
    // i messaggi non devono finire sotto il pannello del QTE
    if (g.qte && !g.synthOpen) this.toastBase = Math.min(this.toastBase, this.h - 70 - 18);
    this.bossBar(ctx);
    this.banners(ctx);
    this.qte(ctx);
    this.introCard(ctx);
    if (g.phase === 'intermission' && !g.synthOpen) this.intermission(ctx);
    if (g.phase === 'gameover') this.gameOver(ctx);
    if (g.phase === 'victory') this.victory(ctx);
    if (g.paused) this.pause(ctx);
    if (g.run.consoleHp < g.run.consoleMax * 0.3 && g.phase === 'playing') {
      const a = 0.25 + 0.25 * g.beatFlash;
      ctx.fillStyle = `rgba(255,30,60,${a})`;
      ctx.fillRect(0, 0, this.w, 2);
      ctx.fillRect(0, this.h - 2, this.w, 2);
      ctx.fillRect(0, 0, 2, this.h);
      ctx.fillRect(this.w - 2, 0, 2, this.h);
    }
    if (g.flashScreen > 0) {
      ctx.fillStyle = `rgba(255,255,255,${Math.min(0.8, g.flashScreen)})`;
      ctx.fillRect(0, 0, this.w, this.h);
    }
    ctx.globalAlpha = 1;
    this.drawSnap(ctx, dt);
    gui.end();
  }

  // ------------------------------------------------------------ overlay sul mondo
  private worldOverlays(ctx: Ctx) {
    const g = this.game;
    // barre vita nemici
    for (const e of g.enemies) {
      if (e.def.boss) continue;
      const [x, y, ok] = this.proj(e.x, e.sprite.frameH + 0.15, e.z);
      if (!ok) continue;
      if (x < -10 || y < -10 || x > this.w + 10 || y > this.h + 10) {
        this.edgeArrow(ctx, x, y, e);
        continue;
      }
      // barre vita solo sui nemici grossi: sui piccoli bastano flash e scintille
      if (e.hp < e.maxHp && e.def.hp >= 60) {
        const w = Math.max(8, Math.round(e.def.radius * 16));
        rect(ctx, x - w / 2 - 1, y - 1, w + 2, 3, '#000');
        rect(ctx, x - w / 2, y, Math.round(w * clamp(e.hp / e.maxHp, 0, 1)), 1, WAVE_COLOR[e.weak]);
      }
    }
    // barra della console
    if (g.run.consoleHp < g.run.consoleMax) {
      const [x, y] = this.proj(0, 2.4, 0.55);
      const w = 30;
      rect(ctx, x - w / 2 - 1, y - 1, w + 2, 4, '#000');
      const f = g.run.consoleHp / g.run.consoleMax;
      rect(ctx, x - w / 2, y, Math.round(w * f), 2, f > 0.5 ? '#3df07a' : f > 0.25 ? '#ffe23d' : '#ff2e4d');
    }
    // indicatore "sei alla console"
    if (g.docked && g.phase !== 'gameover') {
      const [x, y] = this.proj(g.px, 1.9, g.pz);
      const bob = Math.round(Math.sin(g.now * 6) * 1);
      drawText(ctx, '♪', x, y - 6 + bob, '#3df0ff', FONT_BIG, { align: 'center', shadow: '#000' });
    } else if (g.phase === 'playing' || g.phase === 'intermission') {
      // freccia verso la console quando sei lontano
      const [cx, cy] = this.proj(0, 0.3, -1);
      if (cx < 0 || cy < 0 || cx > this.w || cy > this.h) this.arrowTo(ctx, cx, cy, '#3df0ff');
    }
    // testi fluttuanti
    for (const t of g.texts) {
      const [x, y] = this.proj(t.x, t.y + t.t * 0.8, t.z);
      const a = 1 - t.t / t.dur;
      if (a <= 0) continue;
      drawText(ctx, t.text, x, y, t.color, FONT_SMALL, { align: 'center', shadow: '#000' });
    }
  }

  private edgeArrow(ctx: Ctx, x: number, y: number, e: Enemy) {
    const cx = clamp(x, 6, this.w - 6);
    const cy = clamp(y, 6, this.h - 6);
    const col = WAVE_COLOR[e.weak];
    const a = Math.atan2(y - this.h / 2, x - this.w / 2);
    for (let i = 0; i < 4; i++) {
      const bx = cx - Math.cos(a) * i;
      const by = cy - Math.sin(a) * i;
      rect(ctx, bx - (3 - i) / 2, by - (3 - i) / 2, 4 - i, 4 - i, col);
    }
  }
  private arrowTo(ctx: Ctx, x: number, y: number, col: string) {
    const cx = clamp(x, 10, this.w - 10);
    const cy = clamp(y, 18, this.h - 18);
    const a = Math.atan2(y - cy, x - cx) || Math.atan2(y - this.h / 2, x - this.w / 2);
    for (let i = 0; i < 6; i++) {
      const bx = cx + Math.cos(a) * (3 - i);
      const by = cy + Math.sin(a) * (3 - i);
      rect(ctx, bx - i / 2, by - i / 2, i + 1, i + 1, col);
    }
    drawText(ctx, 'CONSOLE', cx, cy + 6, col, FONT_SMALL, { align: 'center', shadow: '#000' });
  }

  // ------------------------------------------------------------ barra superiore
  private box(ctx: Ctx, x: number, y: number, w: number, h: number, border = '#ff2e88') {
    ctx.fillStyle = 'rgba(7,6,11,0.86)';
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    strokeRect(ctx, x, y, w, h, '#000');
    rect(ctx, x + 1, y + h - 1, w - 2, 1, border);
  }

  private topBar(ctx: Ctx) {
    const g = this.game;
    const r = g.run;
    const H = 18;
    // sinistra: cuori e console
    this.box(ctx, 3, 3, 88, H, '#3df07a');
    const heart = art().heart;
    for (let i = 0; i < r.playerMax; i++) {
      ctx.globalAlpha = i < r.playerHp ? ctx.globalAlpha : ctx.globalAlpha * 0.25;
      ctx.drawImage(heart, 6 + i * 9, 5);
      ctx.globalAlpha = g.world.cine ? clamp((g.world.cineProgress - 0.72) / 0.28, 0, 1) : 1;
    }
    if (g.isKO) drawText(ctx, 'K.O.', 86, 6, '#ff3b3b', FONT_SMALL, { align: 'right' });
    const f = clamp(r.consoleHp / r.consoleMax, 0, 1);
    // icona console
    rect(ctx, 6, 14, 7, 4, '#9aa0b4');
    rect(ctx, 7, 15, 2, 2, '#3df0ff');
    rect(ctx, 10, 15, 2, 2, '#3df0ff');
    rect(ctx, 16, 14, 52, 4, '#000');
    rect(ctx, 17, 15, Math.round(50 * f), 2, f > 0.5 ? '#3df07a' : f > 0.25 ? '#ffe23d' : '#ff2e4d');
    drawText(ctx, `${Math.ceil(r.consoleHp)}`, 87, 13, '#c9ccd8', FONT_SMALL, { align: 'right' });
    // centro: ondata, battuta, genere e sezione
    const cx = Math.round(this.w / 2);
    const genre = GENRES[g.live.genre];
    this.box(ctx, cx - 62, 3, 124, H, genre.accent);
    let line1 = `ONDATA ${r.wave}`;
    if (g.phase === 'intermission') line1 = 'BACKSTAGE';
    else if (g.waveActive) {
      const rel = g.bar - g.waveStartBar;
      line1 += rel < 0 ? ` · VIA TRA ${-rel}` : ` · BATTUTA ${rel + 1}`;
    }
    drawText(ctx, line1, cx, 5, '#ffffff', FONT_SMALL, { align: 'center' });
    for (let i = 0; i < 4; i++) {
      const on = Math.floor(g.sib / 4) === i;
      rect(ctx, cx - 57 + i * 5, 14, 3, 3, on ? (i === 0 ? '#ff2e4d' : '#3df07a') : '#26242e');
    }
    const sec = SECTIONS[g.section];
    const secCol = g.sectionFlash > 0 && Math.floor(g.now * 10) % 2 === 0 ? '#ffffff' : sec.color;
    const gw = textWidth(genre.name, FONT_SMALL);
    const sw = textWidth(`♪ ${sec.name}`, FONT_SMALL);
    const lx = Math.round(cx + 4 - (gw + 6 + sw) / 2);
    drawText(ctx, genre.name, lx, 13, genre.accent, FONT_SMALL);
    drawText(ctx, `♪ ${sec.name}`, lx + gw + 6, 13, secCol, FONT_SMALL);
    // destra: vinili e hype
    const rx = this.w - 85;
    this.box(ctx, rx, 3, 82, H, '#ffe23d');
    ctx.drawImage(art().vinyl[Math.abs(Math.floor(g.now * 6)) % 4], rx + 3, 5);
    drawText(ctx, String(r.vinyl), rx + 14, 5, '#ffffff', FONT_SMALL);
    const hf = clamp(r.hype / r.hypeMax, 0, 1);
    const full = hf >= 1;
    const blink = Math.floor(g.now * 8) % 2 === 0;
    rect(ctx, rx + 3, 14, 76, 4, '#000');
    rect(ctx, rx + 4, 15, Math.round(74 * hf), 2, full ? (blink ? '#ffffff' : '#ffe23d') : '#ff8a1f');
    drawText(ctx, full ? 'DROP!' : 'HYPE', rx + 79, 5, full ? (blink ? '#ffe23d' : '#ff2e88') : '#9a7a2a', FONT_SMALL, { align: 'right' });
    // moltiplicatori attivi come piccole etichette
    let my = 24;
    const chip = (text: string, col: string) => {
      const w = textWidth(text, FONT_SMALL) + 6;
      this.box(ctx, this.w - 3 - w, my, w, 9, col);
      drawText(ctx, text, this.w - 6, my + 2, col, FONT_SMALL, { align: 'right' });
      my += 11;
    };
    if (g.bar < r.frenzyUntil) chip(`FRENZY X${r.frenzyMult}`, '#ff2e88');
    if (g.bar < r.tapeUntil) chip('NASTRO D\'ORO X2', '#ffe066');
    this.chipsBottom = my;
  }

  private chipsBottom = 24;

  private upcoming(ctx: Ctx) {
    const g = this.game;
    const list = g.upcoming();
    if (!list.length || g.phase !== 'playing') return;
    const w = 82;
    const x = this.w - 3 - w;
    let y = this.chipsBottom + 1;
    const rows = list.length;
    this.box(ctx, x, y, w, 9 + rows * 9, '#ff8a1f');
    drawText(ctx, 'IN ARRIVO', x + 3, y + 2, '#ff8a1f', FONT_SMALL);
    y += 9;
    for (const u of list) {
      const def = ENEMIES[u.kind];
      if (def.weak !== 'cycle') ctx.drawImage(this.icon(def.weak), x + 3, y + 1);
      else drawText(ctx, '?', x + 6, y + 1, '#ffffff', FONT_SMALL);
      drawText(ctx, `${def.name} X${u.count}`, x + 17, y + 2, '#ffffff', FONT_SMALL);
      const soon = u.inBars <= 1;
      drawText(ctx, String(u.inBars), x + w - 4, y + 2, soon ? (Math.floor(g.now * 6) % 2 === 0 ? '#ff2e4d' : '#ffffff') : '#9aa0b4', FONT_SMALL, { align: 'right' });
      y += 9;
    }
  }

  private bottomBar(ctx: Ctx) {
    const g = this.game;
    if (g.phase === 'gameover' || g.phase === 'victory') return;
    const p = g.live;
    // patch attuale: le forme d'onda in uso, piu avvisi solo quando servono
    const bx = 4;
    const by = this.h - 13;
    ctx.drawImage(this.icon(p.osc1.wave), bx, by + 2);
    let x = bx + 14;
    if (p.osc2.on && g.run.has('osc2')) {
      ctx.drawImage(this.icon(p.osc2.wave), x, by + 2);
      x += 14;
    }
    const chip = (text: string, col: string) => {
      const w = textWidth(text, FONT_SMALL) + 6;
      this.box(ctx, x, by, w, 10, col);
      drawText(ctx, text, x + 3, by + 2, col, FONT_SMALL);
      x += w + 3;
    };
    if (g.mix.gain < 0.999) chip('LIMIT', '#ff2e4d');
    if (g.pending) chip(Math.floor(g.now * 6) % 2 === 0 ? 'IN CODA' : 'IN CODA', Math.floor(g.now * 6) % 2 === 0 ? '#ffb020' : '#a86a10');
    // preset: solo alla console (o col MIDI wireless), dove si usano
    let hy = this.h - 9;
    if (g.docked || g.run.has('wireless')) {
      const n = 10;
      const pw = 11;
      const total = n * (pw + 1);
      const px0 = Math.round(this.w / 2 - total / 2);
      const py0 = this.h - 12;
      for (let i = 0; i < n; i++) {
        const pr = g.presets[i];
        const sx = px0 + i * (pw + 1);
        rect(ctx, sx, py0, pw, 10, '#000');
        rect(ctx, sx + 1, py0 + 1, pw - 2, 8, pr ? shade(WAVE_COLOR[pr.osc1.wave], -0.55) : '#121117');
        if (pr) rect(ctx, sx + 1, py0 + 1, pw - 2, 1, WAVE_COLOR[pr.osc1.wave]);
        drawText(ctx, String((i + 1) % 10), sx + pw / 2, py0 + 3, pr ? '#ffffff' : '#3a3844', FONT_SMALL, { align: 'center' });
      }
      hy = py0 - 9;
    }
    // un solo suggerimento, e solo finche serve
    const hint = g.qte ? '' : g.currentHint();
    const urgent = hint.includes('DROP') || hint.startsWith('K.O.');
    if (hint) drawText(ctx, hint, this.w / 2, hy, urgent ? '#ffe23d' : '#3df0ff', FONT_SMALL, { align: 'center', shadow: '#000' });
    this.toastBase = hy - 4;
  }

  private toastBase = 200;

  private powerIcon(ctx: Ctx, id: string, x: number, y: number) {
    const A = art();
    if (id === 'tapestop') ctx.drawImage(A.tape, x, y + 2);
    else if (id === 'scratch') ctx.drawImage(A.vinyl[Math.abs(Math.floor(this.game.now * 8)) % 4], x + 1, y + 1);
    else {
      for (let k = 0; k < 2; k++)
        for (let i = 0; i < 4; i++) rect(ctx, x + 1 + k * 5 + i, y + 4 - i, 1, 1 + i * 2, '#ffe23d');
    }
  }

  private powerSlots(ctx: Ctx) {
    const g = this.game;
    if (g.phase !== 'playing' && g.phase !== 'intermission') return;
    if (!POWERS.some((p) => g.hasPower(p.id))) return;
    const sz = 18;
    const x0 = this.w - POWERS.length * (sz + 3) - 1;
    const y0 = this.h - sz - 3;
    POWERS.forEach((p, i) => {
      const x = x0 + i * (sz + 3);
      const own = g.hasPower(p.id);
      const left = g.powerLeft(p.id);
      const ready = own && left === 0;
      const usable = ready && (!p.atConsole || g.docked);
      this.box(ctx, x, y0, sz, sz, own ? p.color : '#3a3844');
      if (own) {
        this.powerIcon(ctx, p.id, x + 4, y0 + 4);
        if (left > 0) {
          const f = left / p.cooldownBars;
          ctx.fillStyle = 'rgba(0,0,0,0.7)';
          ctx.fillRect(x + 1, y0 + 1, sz - 2, Math.round((sz - 2) * f));
          drawText(ctx, String(left), x + sz / 2, y0 + 8, '#ffffff', FONT_SMALL, { align: 'center', shadow: '#000' });
        } else if (usable && Math.floor(g.now * 3) % 2 === 0) strokeRect(ctx, x - 1, y0 - 1, sz + 2, sz + 2, p.color);
      } else drawText(ctx, '×', x + sz / 2, y0 + 7, '#3a3844', FONT_BIG, { align: 'center' });
      drawText(ctx, p.label, x + 2, y0 + sz - 6, usable ? '#ffffff' : '#6a6878', FONT_SMALL);
    });
  }

  private bossBar(ctx: Ctx) {
    const g = this.game;
    const boss = g.enemies.find((e) => e.def.boss);
    if (!boss) return;
    const w = 160;
    const x = Math.round(this.w / 2 - w / 2);
    const y = 26;
    this.box(ctx, x - 2, y - 2, w + 4, 18, WAVE_COLOR[boss.weak]);
    drawText(ctx, boss.def.name, x, y, '#ffffff', FONT_SMALL);
    drawText(ctx, 'DEBOLE A', x + 70, y, '#9aa0b4', FONT_SMALL);
    ctx.drawImage(this.icon(boss.weak), x + 104, y - 1);
    drawText(ctx, WAVE_NAME[boss.weak], x + 118, y, WAVE_COLOR[boss.weak], FONT_SMALL);
    rect(ctx, x, y + 8, w, 6, '#000');
    rect(ctx, x + 1, y + 9, Math.round((w - 2) * clamp(boss.hp / boss.maxHp, 0, 1)), 4, WAVE_COLOR[boss.weak]);
    const cyc = boss.def.cycleBars ?? 4;
    const age = g.bar - boss.spawnBar;
    const left = cyc - (((age % cyc) + cyc) % cyc);
    if (left === 1) {
      const blink = Math.floor(g.now * 8) % 2 === 0;
      drawText(ctx, `PROSSIMA: ${WAVE_NAME[boss.nextWeak]}`, x + w / 2, y + 17, blink ? WAVE_COLOR[boss.nextWeak] : '#ffffff', FONT_SMALL, { align: 'center', shadow: '#000' });
    }
  }

  private banners(ctx: Ctx) {
    const g = this.game;
    // annuncio grande: uno solo, in alto
    const big = g.banners.filter((b) => b.big).slice(-1)[0];
    if (big) {
      const y = g.enemies.some((e) => e.def.boss) ? 48 : 30;
      const slide = Math.round((1 - Math.min(1, big.t * 5)) * -6);
      const w = textWidth(big.text, FONT_BIG) * 2;
      const sc = w > this.w - 20 ? 1 : 2;
      const fade = clamp((big.dur - big.t) * 3, 0, 1);
      const a0 = ctx.globalAlpha;
      ctx.globalAlpha = a0 * fade;
      drawText(ctx, big.text, this.w / 2, y + slide, big.color, FONT_BIG, { align: 'center', scale: sc, shadow: '#000' });
      if (big.sub) drawText(ctx, big.sub, this.w / 2, y + slide + 7 * sc + 3, '#ffffff', FONT_SMALL, { align: 'center', shadow: '#000' });
      ctx.globalAlpha = a0;
    }
    // messaggi piccoli: al massimo due, in basso sopra il suggerimento
    const toasts = g.banners.filter((b) => !b.big).slice(-2).reverse();
    let y = this.toastBase;
    for (const b of toasts) {
      const lines = wrapText(b.text.toUpperCase(), Math.min(260, this.w - 60), FONT_SMALL).slice(0, 2);
      const sub = b.sub ? b.sub.toUpperCase() : '';
      const lw = Math.max(...lines.map((l) => textWidth(l, FONT_SMALL)), sub ? textWidth(sub, FONT_SMALL) : 0);
      const h = lines.length * 7 + (sub ? 7 : 0) + 4;
      y -= h;
      const slide = Math.round((1 - Math.min(1, b.t * 6)) * 6);
      const fade = clamp((b.dur - b.t) * 3, 0, 1);
      const a0 = ctx.globalAlpha;
      ctx.globalAlpha = a0 * fade;
      const bx = Math.round(this.w / 2 - lw / 2 - 6);
      this.box(ctx, bx, y + slide - 2, lw + 12, h, b.color);
      rect(ctx, bx + 1, y + slide - 1, 2, h - 2, b.color);
      lines.forEach((l, i) => drawText(ctx, l, this.w / 2 + 1, y + slide + i * 7, b.color, FONT_SMALL, { align: 'center' }));
      if (sub) drawText(ctx, sub, this.w / 2 + 1, y + slide + lines.length * 7, '#c9ccd8', FONT_SMALL, { align: 'center' });
      ctx.globalAlpha = a0;
      y -= 3;
    }
  }

  // ------------------------------------------------------------ QTE
  private keycap(ctx: Ctx, x: number, y: number, label: string, state: 'todo' | 'done' | 'next', w = 13) {
    const base = state === 'done' ? '#1f5a2c' : state === 'next' ? '#5a4a10' : '#24222c';
    const top = state === 'done' ? '#3df07a' : state === 'next' ? '#ffe23d' : '#4a4856';
    rect(ctx, x, y + 2, w, 12, '#000');
    rect(ctx, x, y, w, 12, base);
    rect(ctx, x + 1, y + 1, w - 2, 1, top);
    drawText(ctx, label, x + w / 2, y + 3, state === 'todo' ? '#c9ccd8' : '#ffffff', FONT_BIG, { align: 'center' });
  }

  private qte(ctx: Ctx) {
    const g = this.game;
    const q = g.qte;
    if (!q) return;
    const cx = Math.round(this.w / 2);
    const y = this.h - (g.synthOpen ? this.h * 0.62 + 10 : 70);
    const w = Math.max(120, q.seq.length * 16 + 60);
    this.box(ctx, cx - w / 2, y - 14, w, 42, q.kind === 'drop' ? '#ffe23d' : '#3df0ff');
    drawText(ctx, q.kind === 'drop' ? 'DROP!' : 'DRUM FILL', cx, y - 11, q.kind === 'drop' ? '#ffe23d' : '#3df0ff', FONT_SMALL, { align: 'center' });
    if (q.stage === 'result') {
      const col = q.result === 'PERFECT' ? '#a6ff3d' : q.result === 'GOOD' ? '#3df0ff' : q.result === 'OK' ? '#ffe23d' : '#ff3b3b';
      const sc = 1 + Math.max(0, 0.6 - q.resultT * 2);
      drawText(ctx, q.result, cx, y + 2, col, FONT_BIG, { align: 'center', scale: sc >= 1.3 ? 2 : 1, shadow: '#000' });
      return;
    }
    const n = q.seq.length;
    const sx = cx - ((n * 16 + 40) / 2);
    const shakeX = q.wrongT > 0 ? Math.round(Math.sin(g.now * 80) * 2) : 0;
    for (let i = 0; i < n; i++) {
      const st = i < q.idx ? 'done' : i === q.idx ? 'next' : 'todo';
      this.keycap(ctx, sx + i * 16 + (i === q.idx ? shakeX : 0), y, KEY_LABEL[q.seq[i]], st);
    }
    const ready = q.idx >= n;
    const spx = sx + n * 16 + 4;
    this.keycap(ctx, spx, y, 'SPC', ready ? 'next' : 'todo', 34);
    // barra di timing che si riempie fino al primo beat
    const total = Math.max(0.01, q.target - q.start);
    const left = clamp((q.target - g.now) / total, 0, 1);
    const bw = w - 12;
    const bx0 = cx - bw / 2;
    rect(ctx, bx0, y + 14, bw, 3, '#000');
    rect(ctx, bx0 + 1, y + 15, Math.round((bw - 2) * (1 - left)), 1, left < 0.08 ? '#ffffff' : ready ? '#ffe23d' : '#5a5866');
    rect(ctx, bx0 + bw - 2, y + 13, 1, 5, '#ffffff');
    if (!g.docked) {
      const blink = Math.floor(g.now * 8) % 2 === 0;
      drawText(ctx, 'TORNA ALLA CONSOLE!', cx, y + 20, blink ? '#ff2e4d' : '#ffffff', FONT_SMALL, { align: 'center' });
    } else drawText(ctx, ready ? 'SPAZIO SUL PRIMO BEAT!' : 'DIGITA LA SEQUENZA (WASD)', cx, y + 20, '#c9ccd8', FONT_SMALL, { align: 'center' });
  }

  // ------------------------------------------------------------ scheda nuovo nemico
  private introCard(ctx: Ctx) {
    const g = this.game;
    const c = g.introCard;
    if (!c) return;
    const def = ENEMIES[c.kind];
    const life = c.tip ? 8 : 5;
    const slide = Math.round((1 - Math.min(1, c.t * 4)) * -150 + Math.max(0, c.t - (life - 0.4)) * -400);
    const x = 4 + slide;
    const tipLines = c.tip ? wrapText(c.tip.toUpperCase(), 124, FONT_SMALL).slice(0, 4) : [];
    const descLines = wrapText(def.desc.toUpperCase(), 124, FONT_SMALL).slice(0, c.tip ? 2 : 3);
    const h = 44 + descLines.length * 7 + (tipLines.length ? tipLines.length * 7 + 6 : 0);
    const y = Math.round(this.h / 2 - h / 2);
    const col = def.weak === 'cycle' ? '#ffffff' : WAVE_COLOR[def.weak];
    this.box(ctx, x, y, 132, h, col);
    drawText(ctx, def.boss ? 'BOSS!' : 'NUOVO NEMICO', x + 4, y + 3, col, FONT_SMALL);
    const A = art();
    const spr = def.boss ? A.bosses[c.kind as 'feedback' | 'larsen'].sine.frames[Math.abs(Math.floor(g.now * 4)) % 2] : A.enemies[c.kind as Exclude<EnemyKind, 'feedback' | 'larsen'>].right.frames[Math.abs(Math.floor(g.now * 6)) % 4];
    const sc = def.boss ? Math.min(1, 30 / spr.height) : 2;
    ctx.drawImage(spr, x + 6, y + 11, Math.round(spr.width * sc), Math.round(spr.height * sc));
    drawText(ctx, def.name, x + 46, y + 12, '#ffffff', FONT_BIG);
    if (def.weak !== 'cycle') {
      drawText(ctx, 'DEBOLE A', x + 46, y + 23, '#9aa0b4', FONT_SMALL);
      ctx.drawImage(this.icon(def.weak), x + 80, y + 22);
      drawText(ctx, WAVE_NAME[def.weak], x + 94, y + 23, col, FONT_SMALL);
    } else drawText(ctx, 'DEBOLEZZA CHE CAMBIA', x + 46, y + 23, '#ffffff', FONT_SMALL);
    drawText(ctx, def.target === 'player' ? 'INSEGUE TE' : 'PUNTA ALLA CONSOLE', x + 46, y + 30, def.target === 'player' ? '#ff2e4d' : '#ff8a1f', FONT_SMALL);
    let ty = y + 42;
    descLines.forEach((l) => {
      drawText(ctx, l, x + 4, ty, '#c9ccd8', FONT_SMALL);
      ty += 7;
    });
    if (tipLines.length) {
      rect(ctx, x + 4, ty + 1, 124, 1, '#3a3844');
      ty += 4;
      tipLines.forEach((l) => {
        drawText(ctx, l, x + 4, ty, '#ffe23d', FONT_SMALL);
        ty += 7;
      });
    }
  }

  // ------------------------------------------------------------ negozio
  private gearIcon(kind: 'speaker' | 'console', level: number) {
    const k = kind + level;
    let c = this.gearIcons.get(k);
    if (!c) {
      c = kind === 'speaker' ? speakerFrames(level)[0] : consoleFrames(level)[0];
      this.gearIcons.set(k, c);
    }
    return c;
  }

  private drawItemIcon(ctx: Ctx, id: string, x: number, y: number) {
    const W = WAVE_COLOR;
    switch (id) {
      case 'osc2':
        ctx.drawImage(this.icon('square'), x, y);
        ctx.drawImage(this.icon('saw'), x, y + 8);
        break;
      case 'lfo':
        ctx.drawImage(waveIcon('sine', '#a24dff', 13, 9), x - 1, y + 3);
        break;
      case 'arp':
        for (let i = 0; i < 5; i++) rect(ctx, x + i * 3, y + 12 - ((i * 3) % 9), 2, 2, W.saw);
        break;
      case 'reso':
        for (let i = 0; i < 12; i++) px(ctx, x + i, y + 10 - (i === 8 ? 8 : i === 7 || i === 9 ? 4 : 1), '#ff2e88');
        break;
      case 'gate16':
        for (let i = 0; i < 6; i++) rect(ctx, x + i * 2, y + (i % 2 ? 4 : 10), 1, 4, '#ff2e88');
        break;
      case 'wireless':
        rect(ctx, x + 2, y + 6, 8, 8, '#3a3844');
        for (let i = 0; i < 3; i++) rect(ctx, x + 3 + i * 2, y + 8, 1, 3, '#ff2e88');
        line(ctx, x + 9, y + 6, x + 12, y + 1, '#c9ccd8');
        ring(ctx, x + 12, y + 1, 3, '#3df0ff', 1);
        break;
      case 'magnet':
        rect(ctx, x + 1, y + 2, 3, 9, '#ff2e4d');
        rect(ctx, x + 8, y + 2, 3, 9, '#ff2e4d');
        rect(ctx, x + 1, y + 10, 10, 3, '#ff2e4d');
        rect(ctx, x + 1, y + 2, 3, 2, '#c9ccd8');
        rect(ctx, x + 8, y + 2, 3, 2, '#c9ccd8');
        break;
      case 'shoes':
        rect(ctx, x, y + 7, 12, 4, '#101015');
        rect(ctx, x, y + 11, 13, 2, '#ececf4');
        rect(ctx, x + 8, y + 7, 4, 2, '#ececf4');
        break;
      case 'heart':
        ctx.drawImage(art().heart, x + 2, y + 4);
        break;
      case 'power':
        rect(ctx, x + 3, y + 1, 6, 10, '#5a3a20');
        circle(ctx, x + 6, y + 5, 2.5, '#ff8a1f');
        rect(ctx, x + 2, y + 11, 8, 3, '#3a3844');
        break;
      case 'drumbus':
        circle(ctx, x + 6, y + 7, 6, '#c9ccd8');
        circle(ctx, x + 6, y + 7, 4.5, '#ececf4');
        rect(ctx, x, y + 7, 13, 1, '#ff2e4d');
        break;
      case 'pow_tapestop':
        this.powerIcon(ctx, 'tapestop', x, y);
        break;
      case 'pow_scratch':
        this.powerIcon(ctx, 'scratch', x, y);
        break;
      case 'pow_rewind':
        this.powerIcon(ctx, 'rewind', x, y + 3);
        break;
      case 'headroom':
        for (let i = 0; i < 5; i++) rect(ctx, x + i * 3, y + 12 - i * 2, 2, i * 2 + 2, i > 3 ? '#ff2e4d' : '#3df07a');
        break;
      default:
        if (id.startsWith('loop_')) {
          rect(ctx, x + 1, y + 4, 11, 8, '#c9ccd8');
          rect(ctx, x + 1, y + 4, 11, 2, '#ececf4');
          rect(ctx, x + 2, y + 6, 9, 5, '#7a2a44');
          line(ctx, x - 1, y, x + 4, y + 4, '#9a6a3a');
          line(ctx, x + 13, y, x + 9, y + 4, '#9a6a3a');
        }
    }
  }

  private card(ctx: Ctx, id: string, x: number, y: number, w: number, h: number, name: string, desc: string, cost: number, enabled: boolean, accent: string, icon: (ctx: Ctx, x: number, y: number) => void): boolean {
    const g = this.game;
    const afford = g.run.vinyl >= cost;
    const a = this.gui.area(id, x, y, w, h, '');
    rect(ctx, x, y, w, h, '#0d0c12');
    strokeRect(ctx, x, y, w, h, a.hover && enabled ? accent : '#2e2c36');
    rect(ctx, x + 1, y + 1, w - 2, 1, enabled ? accent : '#2e2c36');
    icon(ctx, x + 4, y + 5);
    const lines = wrapText(name.toUpperCase(), w - 30, FONT_SMALL);
    lines.slice(0, 2).forEach((l, i) => drawText(ctx, l, x + 26, y + 5 + i * 7, enabled ? '#ffffff' : '#5a5866', FONT_SMALL));
    const dl = wrapText(desc.toUpperCase(), w - 8, FONT_SMALL);
    dl.slice(0, 3).forEach((l, i) => drawText(ctx, l, x + 4, y + 22 + i * 7, enabled ? '#9aa0b4' : '#4a4856', FONT_SMALL));
    // prezzo
    if (enabled) {
      const pw = 34;
      const bx = x + w - pw - 3;
      const by = y + h - 12;
      rect(ctx, bx, by, pw, 9, afford ? (a.hover ? '#3df07a' : '#1f5a2c') : '#3a1218');
      ctx.drawImage(art().vinyl[0], bx + 1, by);
      drawText(ctx, String(cost), bx + pw - 3, by + 2, '#ffffff', FONT_SMALL, { align: 'right' });
    } else drawText(ctx, 'MAX', x + w - 5, y + h - 10, '#5a5866', FONT_SMALL, { align: 'right' });
    return a.clicked && enabled;
  }

  private intermission(ctx: Ctx) {
    const g = this.game;
    if (!g.shopOpen) {
      // pulsanti rapidi quando il negozio e chiuso
      const bw = 120;
      const bx = Math.round(this.w / 2 - bw / 2);
      const by = 46;
      if (this.button(ctx, 'shop-open', bx, by, bw, 13, 'NEGOZIO (B)', '#ffe23d')) g.shopOpen = true;
      if (this.button(ctx, 'go2', bx, by + 16, bw, 13, 'PROSSIMA ONDATA ▶ (INVIO)', '#a6ff3d')) g.nextWave();
      return;
    }
    const w = Math.min(this.w - 12, 372);
    const h = Math.min(this.h - 40, 214);
    const x = Math.round(this.w / 2 - w / 2);
    const y = Math.round(this.h / 2 - h / 2) + 8;
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.fillRect(0, 0, this.w, this.h);
    this.box(ctx, x, y, w, h, '#ffe23d');
    rect(ctx, x, y, w, h - 1, '#09080d');
    drawText(ctx, 'BACKSTAGE · NEGOZIO', x + 6, y + 5, '#ffe23d', FONT_BIG);
    ctx.drawImage(art().vinyl[Math.abs(Math.floor(g.now * 6)) % 4], x + w - 60, y + 4);
    drawText(ctx, String(g.run.vinyl), x + w - 46, y + 5, '#ffffff', FONT_BIG);
    const cw = Math.floor((w - 16) / 3);
    const ch = 54;
    // fissi
    const r = g.run;
    const spMax = r.speakerLevel >= SPEAKERS.length;
    const coMax = r.consoleTier >= CONSOLES.length;
    const y1 = y + 18;
    if (
      this.card(ctx, 'buy-sp', x + 4, y1, cw, ch, spMax ? 'CASSE AL MASSIMO' : `CASSE: ${SPEAKERS[r.speakerLevel].name}`, spMax ? '' : 'Headroom, raggio e onde di batteria piu grandi e forti.', g.speakerUpgradeCost(), !spMax, '#ff2e88', (c, ix, iy) => {
        const ic = this.gearIcon('speaker', Math.min(SPEAKERS.length, r.speakerLevel + (spMax ? 0 : 1)));
        const s = Math.min(1, 16 / ic.height, 18 / ic.width);
        c.drawImage(ic, ix, iy, Math.round(ic.width * s), Math.round(ic.height * s));
      })
    )
      g.buySpeaker();
    if (
      this.card(ctx, 'buy-co', x + 8 + cw, y1, cw, ch, coMax ? 'CONSOLE AL MASSIMO' : `CONSOLE: ${CONSOLES[r.consoleTier].name}`, coMax ? '' : `Le modifiche entrano ogni ${CONSOLES[r.consoleTier].quantName} invece di ${CONSOLES[r.consoleTier - 1].quantName}. +HP.`, g.consoleUpgradeCost(), !coMax, '#3df0ff', (c, ix, iy) => {
        const ic = this.gearIcon('console', Math.min(CONSOLES.length, r.consoleTier + (coMax ? 0 : 1)));
        const s = Math.min(1, 18 / ic.width, 16 / ic.height);
        c.drawImage(ic, ix, iy, Math.round(ic.width * s), Math.round(ic.height * s));
      })
    )
      g.buyConsole();
    const full = r.consoleHp >= r.consoleMax;
    if (
      this.card(ctx, 'buy-rep', x + 12 + cw * 2, y1, cw, ch, 'RIPARA CONSOLE', full ? 'La console e gia integra.' : `+${REPAIR_HP} HP alla console (${Math.ceil(r.consoleHp)}/${r.consoleMax}).`, REPAIR_COST, !full, '#3df07a', (c, ix, iy) => c.drawImage(art().battery, ix + 4, iy + 2))
    )
      g.buyRepair();
    // offerte
    const y2 = y1 + ch + 6;
    drawText(ctx, 'OFFERTE', x + 6, y2, '#9aa0b4', FONT_SMALL);
    const offers: ShopItem[] = g.offers.slice();
    for (let i = 0; i < 3; i++) {
      const it = offers[i];
      const cx = x + 4 + i * (cw + 4);
      if (!it) {
        ditherRect(ctx, cx, y2 + 8, cw, ch, '#16151b', 0.5);
        drawText(ctx, 'VENDUTO', cx + cw / 2, y2 + 8 + ch / 2 - 3, '#3a3844', FONT_SMALL, { align: 'center' });
        continue;
      }
      const accent = it.kind === 'unlock' ? '#ff2e88' : it.kind === 'loop' ? '#ffe23d' : '#3df0ff';
      if (this.card(ctx, 'offer' + i, cx, y2 + 8, cw, ch, it.name, it.desc, it.cost, true, accent, (c, ix, iy) => this.drawItemIcon(c, it.id, ix, iy))) g.buyItem(it);
    }
    // pulsanti
    const by = y + h - 20;
    if (this.button(ctx, 'reroll', x + 6, by, 92, 14, `REROLL (${g.rerollCost})`, '#ff8a1f')) g.reroll();
    if (this.button(ctx, 'tosynth', x + 104, by, 96, 14, 'CHIUDI (ESC)', '#3df0ff')) g.shopOpen = false;
    if (this.button(ctx, 'go', x + w - 136, by, 130, 14, 'PROSSIMA ONDATA ▶', '#a6ff3d')) g.nextWave();
    drawText(ctx, 'Chiudi il negozio per camminare e programmare i preset alla console.'.toUpperCase(), x + w / 2, by - 8, '#5a5866', FONT_SMALL, { align: 'center' });
  }

  private button(ctx: Ctx, id: string, x: number, y: number, w: number, h: number, label: string, col: string) {
    const a = this.gui.area(id, x, y, w, h, '');
    rect(ctx, x, y + 1, w, h, '#000');
    rect(ctx, x, y + (a.held ? 1 : 0), w, h - 1, a.hover ? shade(col, -0.35) : shade(col, -0.65));
    rect(ctx, x, y + (a.held ? 1 : 0), w, 1, col);
    drawText(ctx, label, x + w / 2, y + Math.round(h / 2) - 2 + (a.held ? 1 : 0), '#ffffff', FONT_SMALL, { align: 'center' });
    if (a.clicked) this.gui.sound('click');
    return a.clicked;
  }

  // ------------------------------------------------------------ schermate
  private title(ctx: Ctx) {
    const g = this.game;
    const t = g.now;
    ditherRect(ctx, 0, 0, this.w, this.h, '#000000', 0.5);
    const best = (() => {
      try {
        return parseInt(localStorage.getItem('asr_best') || '0', 10) || 0;
      } catch {
        return 0;
      }
    })();
    const A = art();
    const pick = {
      index: Math.max(0, CHAR_IDS.indexOf(g.charId)),
      names: CHAR_IDS.map((id) => LOOKS[id].name),
      frames: CHAR_IDS.map((id) => A.chars[id].down[0]),
      onPick: (i: number) => g.setChar(CHAR_IDS[i]),
    };
    this.deck.draw(
      ctx,
      this.gui,
      this.w,
      this.h,
      t,
      this.lastDt,
      best,
      () => this.onStart(),
      () => {
        const eng = g.eng;
        eng.resume();
        const at = eng.now + 0.02;
        eng.drum('kick', at, 'bass', 53, 1);
        eng.drum('sub808', at, 'bass', 53, 1);
      },
      pick,
    );
    const deckW = Math.round(Math.min(this.h - 16, 250) * 0.86);
    const side = Math.floor((this.w - deckW) / 2);
    // comandi a sinistra
    if (side >= 118) {
      const bx = Math.max(4, side - 124);
      const by = Math.round(this.h / 2 - 50);
      this.box(ctx, bx, by, 118, 120, '#ff2e88');
      drawText(ctx, 'COMANDI', bx + 59, by + 4, '#ff2e88', FONT_SMALL, { align: 'center' });
      const lines: [string, string][] = [
        ['WASD', 'MUOVI / SEQUENZE'],
        ['TAB', 'SYNTH (ALLA CONSOLE)'],
        ['1-0', 'CARICA PRESET'],
        ['SHIFT+1-0', 'SALVA PRESET'],
        ['SPAZIO', 'BEAT / DROP'],
        ['MOUSE', 'KEYTAR (TIENI PREMUTO)'],
        ['Q E R', 'POTERI'],
        ['ROTELLA', 'ZOOM E INCLINAZIONE'],
        ['ESC', 'PAUSA'],
        ['M', 'MUTO'],
      ];
      lines.forEach(([k, d], i) => {
        drawText(ctx, k, bx + 5, by + 14 + i * 10, '#ffe23d', FONT_SMALL);
        drawText(ctx, d, bx + 113, by + 14 + i * 10, '#c9ccd8', FONT_SMALL, { align: 'right' });
      });
    }
    // il personaggio scelto a destra
    if (side >= 90) {
      const look = LOOKS[g.charId];
      const frames = A.chars[g.charId].down;
      const emo = frames[0];
      const es = side >= 130 ? 4 : 3;
      const ex = Math.round(this.w - side / 2 - (emo.width * es) / 2);
      const ey = Math.round(this.h / 2 - (emo.height * es) / 2 - 8 + Math.abs(Math.sin(t * 7.33)) * -2);
      ctx.drawImage(emo, ex, ey, emo.width * es, emo.height * es);
      const cx2 = ex + (emo.width * es) / 2;
      drawText(ctx, look.name, cx2, ey + emo.height * es + 4, '#ffffff', FONT_BIG, { align: 'center', shadow: '#000' });
      drawText(ctx, look.tag, cx2, ey + emo.height * es + 14, '#ff8ac0', FONT_SMALL, { align: 'center' });
      const sel = Math.max(0, CHAR_IDS.indexOf(g.charId));
      const prev = this.button(ctx, 'ch-prev', Math.round(cx2 - 44), ey + emo.height * es + 22, 14, 11, '◀', '#ff2e88');
      const next = this.button(ctx, 'ch-next', Math.round(cx2 + 30), ey + emo.height * es + 22, 14, 11, '▶', '#ff2e88');
      drawText(ctx, `${sel + 1}/${CHAR_IDS.length}`, cx2, ey + emo.height * es + 25, '#9aa0b4', FONT_SMALL, { align: 'center' });
      if (prev) g.setChar(CHAR_IDS[(sel + CHAR_IDS.length - 1) % CHAR_IDS.length]);
      if (next) g.setChar(CHAR_IDS[(sel + 1) % CHAR_IDS.length]);
    }
    drawText(ctx, 'HOT CUE A B C (O 1-3) = PERSONAGGIO · PLAY (O SPAZIO) = VIA', this.w / 2, this.h - 7, Math.floor(t * 2.5) % 2 === 0 ? '#3df07a' : '#6a6878', FONT_SMALL, { align: 'center', shadow: '#000' });
  }

  /** fotografa il menu: verra fatto zoomare dentro il jog mentre la camera arretra dal piatto della console */
  beginTitleOut() {
    const c = document.createElement('canvas');
    c.width = this.gui.canvas.width;
    c.height = this.gui.canvas.height;
    const cx = c.getContext('2d')!;
    cx.fillStyle = '#07060b';
    cx.fillRect(0, 0, c.width, c.height);
    cx.drawImage(this.gui.canvas, 0, 0);
    this.snap = c;
    this.snapT = 0;
    this.snapJog = this.deck.jogCenter(this.w, this.h);
  }

  private drawSnap(ctx: Ctx, dt: number) {
    if (!this.snap) return;
    this.snapT += dt;
    const dur = 0.6;
    const u = clamp(this.snapT / dur, 0, 1);
    if (u >= 1) {
      this.snap = null;
      return;
    }
    const s = 1 + 6 * u * u;
    const { x, y } = this.snapJog;
    ctx.save();
    ctx.globalAlpha = 1 - u * u;
    ctx.imageSmoothingEnabled = false;
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.translate(-x, -y);
    ctx.drawImage(this.snap, 0, 0);
    ctx.restore();
  }

  private stats(ctx: Ctx, cx: number, y: number) {
    const r = this.game.run;
    const rows: [string, string][] = [
      ['ONDATA', String(r.wave)],
      ['NEMICI', String(r.kills)],
      ['VINILI', String(r.vinylTotal)],
      ['DROP', String(r.drops)],
      ['PERFECT', String(r.perfects)],
    ];
    rows.forEach(([k, v], i) => {
      drawText(ctx, k, cx - 50, y + i * 10, '#9aa0b4', FONT_SMALL);
      drawText(ctx, v, cx + 50, y + i * 10, '#ffffff', FONT_SMALL, { align: 'right' });
    });
  }

  private gameOver(ctx: Ctx) {
    const cx = Math.round(this.w / 2);
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.fillRect(0, 0, this.w, this.h);
    drawText(ctx, 'SILENZIO.', cx, Math.round(this.h * 0.2), '#ff3b3b', FONT_BIG, { align: 'center', scale: 3, shadow: '#000' });
    drawText(ctx, 'LA CONSOLE SI E SPENTA', cx, Math.round(this.h * 0.2) + 26, '#c9ccd8', FONT_SMALL, { align: 'center' });
    this.stats(ctx, cx, Math.round(this.h * 0.42));
    if (this.button(ctx, 'retry', cx - 60, Math.round(this.h * 0.78), 120, 16, 'RIPROVA', '#ff2e88')) this.onStart();
  }

  private victory(ctx: Ctx) {
    const g = this.game;
    const cx = Math.round(this.w / 2);
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(0, 0, this.w, this.h);
    drawText(ctx, 'PLAYTEST', cx, Math.round(this.h * 0.14), '#a6ff3d', FONT_BIG, { align: 'center', scale: 3, shadow: '#000' });
    drawText(ctx, 'COMPLETATO!', cx, Math.round(this.h * 0.14) + 24, '#a6ff3d', FONT_BIG, { align: 'center', scale: 2, shadow: '#000' });
    this.stats(ctx, cx, Math.round(this.h * 0.42));
    if (this.button(ctx, 'endless', cx - 125, Math.round(this.h * 0.8), 120, 16, 'CONTINUA (ENDLESS)', '#3df0ff')) g.continueEndless();
    if (this.button(ctx, 'newrun', cx + 5, Math.round(this.h * 0.8), 120, 16, 'NUOVA RUN', '#ff2e88')) this.onStart();
  }

  private pausePlate: HTMLCanvasElement | null = null;
  private pausePlay = new PlayButton();
  private pauseT = 0;

  /** pausa: un pezzo di CDJ in metallo spazzolato col tasto PLAY/PAUSE che lampeggia */
  private pause(ctx: Ctx) {
    const g = this.game;
    this.pauseT += this.lastDt;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(0, 0, this.w, this.h);
    const W = 150;
    const H = 124;
    const x = Math.round(this.w / 2 - W / 2);
    const y = Math.round(this.h / 2 - H / 2);
    if (!this.pausePlate) {
      const c = document.createElement('canvas');
      c.width = W + 4;
      c.height = H + 4;
      const pc = c.getContext('2d')!;
      pc.imageSmoothingEnabled = false;
      rect(pc, 3, 4, W, H, 'rgba(0,0,0,0.55)');
      rect(pc, 0, 0, W, H, '#101015');
      brushed(pc, 3, 3, W - 6, H - 6, '#8d929f', 9);
      rect(pc, 3, 3, W - 6, 1, '#e4e7f0');
      rect(pc, 3, H - 4, W - 6, 1, '#4a4d58');
      screwHead(pc, 6, 6);
      screwHead(pc, W - 10, 6);
      screwHead(pc, 6, H - 10);
      screwHead(pc, W - 10, H - 10);
      circle(pc, W / 2, 76, 21, '#2a2930');
      this.pausePlate = c;
    }
    ctx.drawImage(this.pausePlate, x, y);
    // display LCD
    const lx = x + 14;
    const ly = y + 12;
    rect(ctx, lx - 1, ly - 1, W - 26, 26, '#16151a');
    rect(ctx, lx, ly, W - 28, 24, '#05101c');
    for (let j = 0; j < 24; j += 2) for (let i = 0; i < W - 28; i += 2) px(ctx, lx + i, ly + j, '#081a2b');
    const blinkOn = Math.floor(this.pauseT * 2) % 2 === 0;
    drawText(ctx, 'PAUSA', lx + 4, ly + 3, blinkOn ? '#ffb020' : '#7a4a08', FONT_BIG);
    drawText(ctx, `ONDATA ${g.run.wave}`, lx + (W - 28) - 4, ly + 4, '#7fd8ff', FONT_SMALL, { align: 'right' });
    drawText(ctx, `${GENRES[g.live.genre].name} · ${LOOKS[g.charId].name}`, lx + 4, ly + 14, '#3a6a8a', FONT_SMALL);
    // tasto PLAY/PAUSE
    const blink = 0.5 + 0.5 * Math.sin(this.pauseT * Math.PI * 2);
    if (this.pausePlay.draw(ctx, this.gui, 'pause-play', x + W / 2, y + 76, 16, this.lastDt, 0, blink)) {
      g.togglePause();
      g.eng.sfxPad();
      g.eng.sfxWoosh(true, 0.3, 0.18);
    }
    drawText(ctx, 'PLAY/PAUSE', x + W / 2, y + 100, '#2a2930', FONT_SMALL, { align: 'center' });
    drawText(ctx, 'ESC O PLAY PER RIPRENDERE', this.w / 2, y + H + 8, '#9aa0b4', FONT_SMALL, { align: 'center', shadow: '#000' });
  }
}
