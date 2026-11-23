// Il synth "ASR-01": pannello stile VST in pixel art che si apre dal basso.
import {
  CONSOLES, DRUM_ROWS, DrumInst, GATES, GATE_STEPS, GENRES, LFO_RATES, LOOPS, LOOP_BY_ID, OTHER_MULT, WAVES, WAVE_COLOR, WAVE_NAME, WAVE_TRAIT, WEAK_MULT, Wave,
} from '../core/config';
import { attackBeats, currentLoopId, cutoffDamageMult, cutoffRadiusMult, loopOwned, makeSegment, panConeGain, panConeHalf, pushDamageMult, pushKnockMult, releaseBeats, segLevel, stepDurFor } from '../core/patch';
import { clamp } from '../core/util';
import { FONT_BIG, FONT_SMALL, drawText, wrapText } from '../gfx/font';
import { Ctx, bayer, circle, ditherRect, line, px, rect, shade, strokeRect } from '../gfx/pixel';
import { waveIcon } from '../gfx/sprites';
import { Game } from '../game/game';
import { Gui, VFD_DIM, VFD_ON, metalPanel, vfd } from './gui';

export const SYNTH_W = 480;
export const SYNTH_H = 204;

const ROW1 = 32;
const ROW2 = 114;
const INST_LABEL: Record<DrumInst, string> = { kick: 'KCK', sub808: '808', snare: 'SNR', clap: 'CLP', hat: 'HAT', ohat: 'OHT', gsnare: 'GSN', tom: 'TOM' };

export class SynthPanel {
  gui: Gui;
  game: Game;
  private bg: HTMLCanvasElement | null = null;
  private icons = new Map<string, HTMLCanvasElement>();
  private arpDrag: { mode: 'pitch'; step: number } | null = null;

  constructor(canvas: HTMLCanvasElement, game: Game) {
    canvas.width = SYNTH_W;
    canvas.height = SYNTH_H;
    this.gui = new Gui(canvas);
    this.game = game;
    const e = game.eng;
    this.gui.sound = (k) => {
      if (k === 'hover') e.sfxHover();
      else if (k === 'tick') e.sfxTick();
      else if (k === 'toggle') e.sfxToggle();
      else if (k === 'detent') e.sfxDetent();
      else e.sfxPad();
    };
  }

  private icon(w: Wave, color: string) {
    const k = w + color;
    let c = this.icons.get(k);
    if (!c) {
      c = waveIcon(w, color);
      this.icons.set(k, c);
    }
    return c;
  }

  private background(): HTMLCanvasElement {
    if (this.bg) return this.bg;
    const c = document.createElement('canvas');
    c.width = SYNTH_W;
    c.height = SYNTH_H;
    const ctx = c.getContext('2d')!;
    // fianchi in legno laccato
    for (const x0 of [0, SYNTH_W - 10]) {
      rect(ctx, x0, 0, 10, SYNTH_H, '#3a0f1e');
      for (let y = 0; y < SYNTH_H; y++) {
        const grain = Math.sin(y * 0.21 + x0) * 0.5 + 0.5;
        if (grain > 0.8) rect(ctx, x0 + 1, y, 8, 1, '#4f1729');
      }
      rect(ctx, x0 + 2, 0, 1, SYNTH_H, '#7a2a44');
      rect(ctx, x0 + (x0 === 0 ? 9 : 0), 0, 1, SYNTH_H, '#d8dce8');
    }
    // corpo
    rect(ctx, 10, 0, SYNTH_W - 20, SYNTH_H, '#1a1820');
    for (let y = 0; y < SYNTH_H; y += 2) for (let x = 10; x < SYNTH_W - 10; x++) if (bayer(x, y) < 0.08) px(ctx, x, y, '#24222c');
    rect(ctx, 10, 0, SYNTH_W - 20, 1, '#d8dce8');
    rect(ctx, 10, 30, SYNTH_W - 20, 1, '#0b0a0e');
    rect(ctx, 10, 31, SYNTH_W - 20, 1, '#ff2e88');
    // logo cromato
    drawText(ctx, 'ASR-01', 15, 6, '#ff2e88', FONT_BIG, { scale: 2, spacing: 1 });
    drawText(ctx, 'ASR-01', 14, 5, '#f0f2ff', FONT_BIG, { scale: 2, spacing: 1 });
    for (let x = 14; x < 84; x++) if (bayer(x, 9) < 0.5) px(ctx, x, 9, '#9aa0b4');
    drawText(ctx, 'DRONE SYNTHESIZER', 14, 22, '#ff8ac0', FONT_SMALL);
    // etichette fisse
    drawText(ctx, 'GENERE', 108, 3, '#9aa0b4', FONT_SMALL, { align: 'center' });
    drawText(ctx, 'QUANTIZZA', 359, 3, '#9aa0b4', FONT_SMALL, { align: 'center' });
    drawText(ctx, 'MIX', 412, 3, '#9aa0b4', FONT_SMALL, { align: 'center' });
    drawText(ctx, 'PRESET', 14, SYNTH_H - 10, '#9aa0b4', FONT_SMALL);
    this.bg = c;
    return c;
  }

  draw(dt: number) {
    const g = this.game;
    const gui = this.gui;
    const ctx = gui.ctx;
    gui.enabled = g.synthOpen && g.canProgram;
    gui.begin(dt);
    ctx.drawImage(this.background(), 0, 0);
    this.header(ctx);
    this.osc1(ctx);
    this.osc2(ctx);
    this.env(ctx);
    this.filter(ctx);
    this.lfo(ctx);
    this.drums(ctx);
    this.arp(ctx);
    this.presets(ctx);
    this.info(ctx);
    gui.end();
  }

  // ------------------------------------------------------------ intestazione
  private header(ctx: Ctx) {
    const g = this.game;
    const s = g.staged;
    const gui = this.gui;
    // genere
    const gp = s.genre !== g.live.genre;
    if (gui.pad('g-bass', 88, 10, 40, 9, s.genre === 'bass', GENRES.bass.accent, 'GENERE BASS 140: veloce e fitto. Il cambio di genere entra sempre a inizio battuta.', (c, x, y) => drawText(c, 'BASS 140', x + 20, y + 2, s.genre === 'bass' ? '#ffffff' : '#9aa0b4', FONT_SMALL, { align: 'center' }), { pending: gp && s.genre === 'bass' }))
      s.genre = 'bass';
    if (gui.pad('g-dark', 88, 20, 40, 9, s.genre === 'dark', GENRES.dark.accent, 'GENERE DARK 115: lento e pesante, anelli +22% danno e +18% portata.', (c, x, y) => drawText(c, 'DARK 115', x + 20, y + 2, s.genre === 'dark' ? '#ffffff' : '#9aa0b4', FONT_SMALL, { align: 'center' }), { pending: gp && s.genre === 'dark' }))
      s.genre = 'dark';
    // quantizzazione: LED dei 4 beat
    const beat = Math.floor(g.sib / 4);
    for (let i = 0; i < 4; i++) gui.led(340 + i * 10, 11, i === beat, i === 0 ? '#ff2e4d' : '#3df07a', 4);
    const q = CONSOLES[g.run.consoleTier - 1];
    drawText(ctx, q.quantName, 359, 18, '#c9ccd8', FONT_SMALL, { align: 'center' });
    if (g.pending) {
      const blink = Math.floor(gui.t * 6) % 2 === 0;
      drawText(ctx, 'IN CODA', 359, 24, blink ? '#ffb020' : '#7a4a08', FONT_SMALL, { align: 'center' });
    } else drawText(ctx, 'SYNC', 359, 24, '#3df07a', FONT_SMALL, { align: 'center' });
    // VU meter analogico
    const mix = g.stagedMix();
    const vx = 388;
    const vy = 9;
    rect(ctx, vx - 1, vy - 1, 50, 20, '#000');
    rect(ctx, vx, vy, 48, 18, '#e8b04a');
    ditherRect(ctx, vx, vy + 10, 48, 8, '#c98a2a', 0.5);
    // scala
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * (1.2 + 0.6 * (i / 10));
      const cx = vx + 24;
      const cy = vy + 26;
      px(ctx, cx + Math.cos(a) * 20, cy + Math.sin(a) * 20, i >= 8 ? '#b0141c' : '#3a2408');
    }
    const ratio = clamp(mix.total / mix.headroom, 0, 1.4);
    const wob = Math.sin(gui.t * 21) * 0.01 * g.beatFlash;
    const a = Math.PI * (1.2 + 0.6 * clamp((ratio + wob) / 1.25, 0, 1));
    line(ctx, vx + 24, vy + 17, vx + 24 + Math.cos(a) * 18, vy + 26 + Math.sin(a) * 18, '#1a1008');
    rect(ctx, vx, vy + 15, 48, 3, '#2a1a08');
    const limit = mix.gain < 0.999;
    gui.led(vx + 52, vy + 2, limit, '#ff2e4d', 3);
    drawText(ctx, 'LIM', vx + 51, vy + 7, limit ? '#ff6a6a' : '#5a3a3a', FONT_SMALL);
    gui.area('vu', vx, vy, 48, 18, `MIX ${Math.round(ratio * 100)}% dell'headroom. Oltre il 100% il LIMITER abbassa TUTTI i danni (ora x${mix.gain.toFixed(2)}). Casse e LIMITER MASTERING alzano l'headroom.`);
    // chiudi
    if (gui.pad('close', 452, 8, 14, 14, false, '#ff2e4d', 'Chiudi il synth (TAB o ESC)', (c, x, y) => drawText(c, '×', x + 7, y + 3, '#ffffff', FONT_BIG, { align: 'center' }))) g.synthOpen = false;
    drawText(ctx, 'TAB', 459, 24, '#5a5866', FONT_SMALL, { align: 'center' });
  }

  private info(ctx: Ctx) {
    const g = this.game;
    vfd(ctx, 140, 4, 188, 23);
    let tip = this.gui.tooltip;
    if (!tip) {
      if (!g.canProgram) tip = 'TORNA ALLA CONSOLE PER PROGRAMMARE IL SYNTH.';
      else if (g.pending) tip = 'MODIFICHE IN CODA: entrano a tempo, sul prossimo ' + CONSOLES[g.run.consoleTier - 1].quantName + '. Le manopole lampeggiano finche non sono applicate.';
      else tip = 'Passa sopra un controllo per sapere cosa fa. Trascina le manopole in verticale (SHIFT = fine), doppio click = default.';
    }
    const lines = wrapText(tip.toUpperCase(), 184, FONT_SMALL);
    lines.slice(0, 3).forEach((l, i) => drawText(ctx, l, 143, 6 + i * 7, VFD_ON, FONT_SMALL));
    if (g.applyFlash > 0) strokeRect(ctx, 139, 3, 190, 25, `rgba(93,255,208,${g.applyFlash})`);
  }

  private locked(ctx: Ctx, x: number, y: number, w: number, h: number, name: string) {
    for (let j = y + 10; j < y + h - 1; j++) for (let i = x + 1; i < x + w - 1; i++) if ((i + j) % 2 === 0) px(ctx, i, j, '#0b0a0e');
    const cx = x + w / 2;
    const cy = y + h / 2 + 2;
    rect(ctx, cx - 5, cy - 2, 11, 9, '#c9a24a');
    rect(ctx, cx - 3, cy - 7, 1, 5, '#9aa0b4');
    rect(ctx, cx + 3, cy - 7, 1, 5, '#9aa0b4');
    rect(ctx, cx - 3, cy - 8, 7, 1, '#9aa0b4');
    px(ctx, cx, cy + 1, '#3a2a08');
    px(ctx, cx, cy + 2, '#3a2a08');
    drawText(ctx, 'BLOCCATO', cx, cy + 10, '#c9a24a', FONT_SMALL, { align: 'center' });
    this.gui.area('lock-' + name, x, y, w, h, `${name} BLOCCATO: si compra nel NEGOZIO tra un'ondata e l'altra.`);
  }

  // ------------------------------------------------------------ OSC 1
  private osc1(ctx: Ctx) {
    const g = this.game;
    const s = g.staged;
    const x = 10;
    const y = ROW1;
    metalPanel(ctx, x, y, 76, 80, '#2b2934', 'OSC 1', WAVE_COLOR[s.osc1.wave]);
    WAVES.forEach((w, i) => {
      const bx = x + 6 + (i % 2) * 34;
      const by = y + 12 + Math.floor(i / 2) * 17;
      const lit = s.osc1.wave === w;
      const tip = `${WAVE_NAME[w]}: x${WEAK_MULT} danno contro i nemici deboli a ${WAVE_NAME[w]}, x${OTHER_MULT} contro gli altri. ${WAVE_TRAIT[w]}.`;
      if (this.gui.pad('o1-' + w, bx, by, 30, 14, lit, WAVE_COLOR[w], tip, (c, px0, py0) => c.drawImage(this.icon(w, lit ? WAVE_COLOR[w] : '#6a6878'), px0 + 9, py0 + 4), { pending: lit && g.live.osc1.wave !== w }))
        s.osc1.wave = w;
    });
    s.osc1.level = this.gui.knob('o1-lvl', x + 38, y + 58, 9, s.osc1.level, {
      color: WAVE_COLOR[s.osc1.wave],
      def: 0.8,
      tip: `LEVEL OSC 1: quanto danno fa l'aura (${Math.round(s.osc1.level * 100)}%). Alzarlo consuma headroom del mix.`,
      pending: s.osc1.level !== g.live.osc1.level,
    });
    this.gui.label('LEVEL', x + 38, y + 72);
  }

  // ------------------------------------------------------------ OSC 2
  private osc2(ctx: Ctx) {
    const g = this.game;
    const s = g.staged;
    const L = g.live;
    const x = 88;
    const y = ROW1;
    const unlocked = g.run.has('osc2');
    metalPanel(ctx, x, y, 92, 80, '#2b2934', 'OSC 2', WAVE_COLOR[s.osc2.wave]);
    if (!unlocked) return this.locked(ctx, x, y, 92, 80, 'OSC 2');
    s.osc2.on = this.gui.toggle('o2-on', x + 6, y + 13, s.osc2.on, 'OSC 2 ON/OFF: un secondo oscillatore che aggiunge la sua forma d\'onda all\'aura.', { pending: s.osc2.on !== L.osc2.on, color: WAVE_COLOR[s.osc2.wave] });
    this.gui.label('ON', x + 9, y + 27);
    WAVES.forEach((w, i) => {
      const bx = x + 22 + i * 17;
      const lit = s.osc2.wave === w;
      if (this.gui.pad('o2-' + w, bx, y + 13, 16, 12, lit, WAVE_COLOR[w], `OSC 2 ${WAVE_NAME[w]}. ${WAVE_TRAIT[w]}.`, (c, px0, py0) => c.drawImage(this.icon(w, lit ? WAVE_COLOR[w] : '#6a6878'), px0 + 2, py0 + 3), { pending: lit && L.osc2.wave !== w }))
        s.osc2.wave = w;
    });
    const octs = [-1, 0, 1];
    octs.forEach((o, i) => {
      const lit = s.osc2.oct === o;
      if (this.gui.pad('o2-oct' + o, x + 6 + i * 15, y + 36, 14, 9, lit, '#ffe23d', 'OTTAVA di OSC 2 (solo suono).', (c, px0, py0) => drawText(c, o > 0 ? '+1' : String(o), px0 + 7, py0 + 2, lit ? '#ffffff' : '#9aa0b4', FONT_SMALL, { align: 'center' }), { pending: lit && L.osc2.oct !== o }))
        s.osc2.oct = o;
    });
    this.gui.label('OTTAVA', x + 28, y + 48);
    s.osc2.level = this.gui.knob('o2-lvl', x + 72, y + 46, 9, s.osc2.level, {
      color: WAVE_COLOR[s.osc2.wave],
      def: 0.5,
      tip: `LEVEL OSC 2 (${Math.round(s.osc2.level * 100)}%): danno della seconda forma d'onda nell'aura.`,
      pending: s.osc2.level !== L.osc2.level,
      disabled: !s.osc2.on,
    });
    this.gui.label('LEVEL', x + 72, y + 60);
    drawText(ctx, WAVE_TRAIT[s.osc2.wave], x + 46, y + 70, s.osc2.on ? WAVE_COLOR[s.osc2.wave] : '#5a5866', FONT_SMALL, { align: 'center' });
  }

  // ------------------------------------------------------------ ENVELOPE ASR
  private env(ctx: Ctx) {
    const g = this.game;
    const s = g.staged;
    const L = g.live;
    const x = 182;
    const y = ROW1;
    metalPanel(ctx, x, y, 168, 80, '#302a36', 'ATTACK · SUSTAIN · RELEASE', '#ffe23d');
    const beat = stepDurFor(GENRES[s.genre].bpm) * 4;
    const aMs = Math.round(attackBeats(s.env.a) * beat * 1000);
    const mode = s.env.a < 0.3 ? 'PUNCH' : s.env.a > 0.5 ? 'SWELL' : 'MORBIDO';
    s.env.a = this.gui.knob('env-a', x + 22, y + 30, 12, s.env.a, {
      color: '#ffe23d',
      def: 0.08,
      tip: `ATTACK ${aMs}MS. Corto = PUNCH: colpo + spinta a ogni gate. Lungo = SWELL: risucchia i nemici verso il centro.`,
      pending: s.env.a !== L.env.a,
    });
    s.env.s = this.gui.knob('env-s', x + 58, y + 30, 12, s.env.s, {
      color: '#ffe23d',
      def: 0.55,
      tip: `SUSTAIN ${Math.round(s.env.s * 100)}%: danno continuo dell'aura mentre il gate e aperto. Alto = piu danno ma piu headroom usato.`,
      pending: s.env.s !== L.env.s,
    });
    const rMs = Math.round(releaseBeats(s.env.r) * beat * 1000);
    s.env.r = this.gui.knob('env-r', x + 94, y + 30, 12, s.env.r, {
      color: '#ffe23d',
      def: 0.3,
      tip: `RELEASE ${rMs}MS: quanto resta accesa l'aura dopo il gate. Lunga = copertura continua, costa headroom.`,
      pending: s.env.r !== L.env.r,
    });
    this.gui.label('A', x + 22, y + 45, '#ffe23d');
    this.gui.label('S', x + 58, y + 45, '#ffe23d');
    this.gui.label('R', x + 94, y + 45, '#ffe23d');
    drawText(ctx, mode, x + 22, y + 51, mode === 'PUNCH' ? '#ff8a1f' : mode === 'SWELL' ? '#3df0ff' : '#6a6878', FONT_SMALL, { align: 'center' });
    const gateOk = (i: number) => i !== 5 || g.run.has('gate16');
    s.env.gate = this.gui.stepKnob('env-gate', x + 138, y + 30, 10, s.env.gate, GATES, {
      color: '#ff2e88',
      tip: `GATE ${GATES[s.env.gate]}: ogni quanto si riapre l'inviluppo (e parte un PUNCH). HOLD = drone continuo.${g.run.has('gate16') ? '' : ' 1/16 si sblocca nel negozio.'}`,
      pending: s.env.gate !== L.env.gate,
      disabled: (i) => !gateOk(i),
    });
    this.gui.label('GATE ' + GATES[s.env.gate], x + 138, y + 45, '#ff8ac0');
    // display dell'inviluppo
    const dx = x + 8;
    const dy = y + 57;
    const dw = 152;
    const dh = 18;
    vfd(ctx, dx, dy, dw, dh);
    const sd = stepDurFor(GENRES[s.genre].bpm);
    const period = GATE_STEPS[s.env.gate];
    const T = period === 0 ? sd * 16 : period * sd;
    const cycles = period === 0 ? 1 : Math.min(4, Math.max(1, Math.round((sd * 16) / T)));
    let seg = makeSegment(s, 0, 0, sd);
    let prevY = dy + dh - 2;
    let l0 = 0;
    for (let i = 0; i < dw; i++) {
      const tt = (i / dw) * T * cycles;
      const c = Math.floor(tt / T);
      if (i === 0 || Math.floor((((i - 1) / dw) * T * cycles) / T) !== c) {
        seg = makeSegment(s, c * T, l0, sd);
      }
      const lv = segLevel(seg, tt);
      l0 = segLevel(seg, (c + 1) * T);
      const yy = Math.round(dy + dh - 2 - lv * (dh - 4));
      line(ctx, dx + i - 1, prevY, dx + i, yy, VFD_ON);
      prevY = yy;
    }
    for (let c = 0; c <= cycles; c++) px(ctx, dx + Math.round((c / cycles) * (dw - 1)), dy + dh - 1, VFD_DIM);
    // posizione attuale
    const env = g.tr.envLevel(g.now);
    rect(ctx, dx + dw - 4, dy + dh - 2 - Math.round(env * (dh - 4)), 3, 2, '#ffe23d');
  }

  // ------------------------------------------------------------ FILTER
  private filter(ctx: Ctx) {
    const g = this.game;
    const s = g.staged;
    const L = g.live;
    const x = 352;
    const y = ROW1;
    metalPanel(ctx, x, y, 118, 80, '#2b2934', 'FILTER · PUSH', '#3df0ff');
    const radius = g.auraRadius(s);
    s.filter.cutoff = this.gui.knob('flt-cut', x + 22, y + 30, 11, s.filter.cutoff, {
      color: '#3df0ff',
      def: 0.5,
      tip: `CUTOFF: chiuso = i bassi arrivano lontano ma colpiscono piano; aperto = aura stretta e intensa. Raggio ${radius.toFixed(1)}, danno x${cutoffDamageMult(s.filter.cutoff).toFixed(2)}.`,
      pending: s.filter.cutoff !== L.filter.cutoff,
    });
    this.gui.label('CUTOFF', x + 22, y + 44);
    const resoOk = g.run.has('reso');
    s.filter.reso = this.gui.knob('flt-res', x + 59, y + 30, 8, s.filter.reso, {
      color: '#ff2e88',
      def: 0,
      tip: resoOk ? `RESONANCE ${Math.round(s.filter.reso * 100)}%: il bordo dell'aura brucia con danno extra.` : 'RESONANCE bloccata: si compra nel negozio.',
      pending: s.filter.reso !== L.filter.reso,
      disabled: !resoOk,
    });
    this.gui.label(resoOk ? 'RESO' : 'RESO ×', x + 59, y + 44, resoOk ? '#c9ccd8' : '#5a5866');
    s.filter.push = this.gui.knob('flt-push', x + 94, y + 30, 8, s.filter.push, {
      color: '#ffe23d',
      def: 0.3,
      tip: `PUSH ${Math.round(s.filter.push * 100)}%: quanto colpi e onde spingono indietro i nemici. Piu spinta = meno danno (x${pushDamageMult(s.filter.push).toFixed(2)}). A zero i nemici avanzano ma prendono il 20% in piu.`,
      pending: s.filter.push !== L.filter.push,
    });
    this.gui.label('PUSH', x + 94, y + 44, '#ffe23d');
    vfd(ctx, x + 8, y + 54, 102, 21);
    drawText(ctx, `RAGGIO ${radius.toFixed(1)}`, x + 11, y + 56, VFD_ON, FONT_SMALL);
    drawText(ctx, `DANNO  X${(cutoffDamageMult(s.filter.cutoff) * pushDamageMult(s.filter.push)).toFixed(2)}`, x + 11, y + 63, VFD_ON, FONT_SMALL);
    drawText(ctx, `SPINTA X${pushKnockMult(s.filter.push).toFixed(1)}`, x + 11, y + 70, VFD_ON, FONT_SMALL);
    // mini barre di raggio e spinta
    rect(ctx, x + 72, y + 58, Math.round(cutoffRadiusMult(s.filter.cutoff) * 16), 2, '#3df0ff');
    rect(ctx, x + 72, y + 72, Math.round(pushKnockMult(s.filter.push) * 10), 2, '#ffe23d');
  }

  // ------------------------------------------------------------ LFO
  private lfo(ctx: Ctx) {
    const g = this.game;
    const s = g.staged;
    const L = g.live;
    const x = 10;
    const y = ROW2;
    metalPanel(ctx, x, y, 104, 76, '#2b2934', 'LFO', '#a24dff');
    if (!g.run.has('lfo')) return this.locked(ctx, x, y, 104, 76, 'LFO');
    s.lfo.on = this.gui.toggle('lfo-on', x + 6, y + 13, s.lfo.on, 'LFO ON/OFF: modula il synth a tempo.', { pending: s.lfo.on !== L.lfo.on, color: '#a24dff' });
    this.gui.label('ON', x + 9, y + 27);
    s.lfo.rate = this.gui.stepKnob('lfo-rate', x + 38, y + 30, 9, s.lfo.rate, LFO_RATES, { color: '#a24dff', tip: `RATE ${LFO_RATES[s.lfo.rate]}: velocita dell'LFO, sempre a tempo.`, pending: s.lfo.rate !== L.lfo.rate });
    this.gui.label('RATE ' + LFO_RATES[s.lfo.rate], x + 38, y + 43);
    s.lfo.depth = this.gui.knob('lfo-dep', x + 78, y + 30, 9, s.lfo.depth, { color: '#a24dff', def: 0.5, tip: `DEPTH ${Math.round(s.lfo.depth * 100)}%: intensita della modulazione.`, pending: s.lfo.depth !== L.lfo.depth, disabled: !s.lfo.on });
    this.gui.label('DEPTH', x + 78, y + 43);
    const tgts: ['cut' | 'amp' | 'pan', string, string][] = [
      ['cut', 'CUT', 'Target CUTOFF: l\'aura respira, arriva piu lontano sui picchi (e fa WUB).'],
      ['amp', 'AMP', 'Target AMP: colpi WUB a tempo che spingono e feriscono, e libera headroom.'],
      ['pan', 'PAN', 'Target PAN: l\'aura diventa un FASCIO che ruota a tempo (un giro per ciclo). DEPTH lo stringe: piu stretto = piu intenso, fino a x3.5.'],
    ];
    tgts.forEach(([t, name, tip], i) => {
      const lit = s.lfo.target === t;
      if (this.gui.pad('lfo-' + t, x + 7 + i * 31, y + 53, 28, 11, lit, '#a24dff', tip, (c, px0, py0) => drawText(c, name, px0 + 14, py0 + 3, lit ? '#ffffff' : '#9aa0b4', FONT_SMALL, { align: 'center' }), { pending: lit && L.lfo.target !== t }))
        s.lfo.target = t;
    });
    if (s.lfo.target === 'pan' && s.lfo.on) drawText(ctx, `FASCIO ${Math.round((panConeHalf(s.lfo.depth) * 360) / Math.PI)}° X${panConeGain(s.lfo.depth).toFixed(1)}`, x + 52, y + 66, '#c9a6ff', FONT_SMALL, { align: 'center' });
  }

  // ------------------------------------------------------------ DRUMS
  private drums(ctx: Ctx) {
    const g = this.game;
    const s = g.staged;
    const L = g.live;
    const x = 116;
    const y = ROW2;
    metalPanel(ctx, x, y, 154, 76, '#2b2934', 'DRUM LOOP', '#ffe23d');
    const genreLoops = LOOPS.filter((l) => l.genre === s.genre);
    const owned = genreLoops.filter((l) => loopOwned(l.id, g.run.unlocks));
    const curId = currentLoopId(s);
    const ci = Math.max(0, owned.findIndex((l) => l.id === curId));
    const setLoop = (id: string) => {
      if (s.genre === 'bass') s.drums.loopBass = id;
      else s.drums.loopDark = id;
    };
    const pend = currentLoopId(s) !== currentLoopId(L);
    if (this.gui.pad('dr-prev', x + 6, y + 12, 12, 11, false, '#ffe23d', 'Loop precedente', (c, px0, py0) => drawText(c, '◀', px0 + 6, py0 + 2, '#ffe23d', FONT_BIG, { align: 'center' })))
      setLoop(owned[(ci - 1 + owned.length) % owned.length].id);
    if (this.gui.pad('dr-next', x + 136, y + 12, 12, 11, false, '#ffe23d', 'Loop successivo', (c, px0, py0) => drawText(c, '▶', px0 + 6, py0 + 2, '#ffe23d', FONT_BIG, { align: 'center' })))
      setLoop(owned[(ci + 1) % owned.length].id);
    vfd(ctx, x + 21, y + 12, 112, 11);
    const loop = LOOP_BY_ID[currentLoopId(s)];
    const blink = pend && Math.floor(this.gui.t * 6) % 2 === 0;
    drawText(ctx, loop.name, x + 77, y + 14, pend ? (blink ? '#ffb020' : '#7a4a08') : VFD_ON, FONT_BIG, { align: 'center' });
    const lockedCount = genreLoops.length - owned.length;
    this.gui.area('dr-name', x + 21, y + 12, 112, 11, `${loop.name}: ${loop.desc}. ${owned.length}/${genreLoops.length} loop ${s.genre === 'bass' ? 'BASS' : 'DARK'} posseduti${lockedCount ? ', altri nel negozio' : ''}.`);
    // griglia del pattern
    const rows = DRUM_ROWS.filter((r) => loop.pattern[r]);
    const gx = x + 22;
    const gy = y + 27;
    const playing = currentLoopId(L) === loop.id && L.genre === s.genre;
    rows.slice(0, 4).forEach((inst, ri) => {
      drawText(ctx, INST_LABEL[inst], x + 6, gy + ri * 6, '#9aa0b4', FONT_SMALL);
      const pat = loop.pattern[inst]!;
      for (let i = 0; i < 16; i++) {
        const ch = pat[i];
        const on = ch !== '.';
        const head = playing && i === g.sib;
        const col = on ? (head ? '#ffffff' : ch === 'r' ? '#ff2e88' : ch === 'g' ? '#7a6a20' : '#ffe23d') : head ? '#4a4856' : i % 4 === 0 ? '#2e2c36' : '#211f28';
        rect(ctx, gx + i * 6, gy + ri * 6, 5, 4, col);
      }
    });
    this.gui.area('dr-grid', gx, gy, 96, 24, 'Ogni colpo di batteria lancia un\'onda che si propaga dal centro. HI-HAT = tante onde piccole, KICK/808 = onde rade e potenti.');
    s.drums.level = this.gui.knob('dr-lvl', x + 133, y + 42, 9, s.drums.level, {
      color: '#ffe23d',
      def: 0.6,
      tip: `LEVEL BATTERIA ${Math.round(s.drums.level * 100)}%: danno delle onde di batteria. Consuma headroom.`,
      pending: s.drums.level !== L.drums.level,
    });
    this.gui.label('LEVEL', x + 133, y + 56);
    const desc = wrapText(loop.desc.toUpperCase(), 116, FONT_SMALL);
    desc.slice(0, 2).forEach((l, i) => drawText(ctx, l, x + 6, y + 54 + i * 7, loop.aggressive ? '#ff6a6a' : '#9aa0b4', FONT_SMALL));
  }

  // ------------------------------------------------------------ ARP
  private arp(ctx: Ctx) {
    const g = this.game;
    const s = g.staged;
    const L = g.live;
    const gui = this.gui;
    const x = 272;
    const y = ROW2;
    metalPanel(ctx, x, y, 198, 76, '#2b2934', 'ARP SEQUENCER', WAVE_COLOR[s.arp.wave]);
    if (!g.run.has('arp')) return this.locked(ctx, x, y, 198, 76, 'ARP');
    s.arp.on = gui.toggle('arp-on', x + 6, y + 12, s.arp.on, 'ARP ON/OFF: ogni nota del sequencer spara un dardo a ricerca col tipo d\'onda scelto.', { pending: s.arp.on !== L.arp.on, color: WAVE_COLOR[s.arp.wave] });
    WAVES.forEach((w, i) => {
      const lit = s.arp.wave === w;
      if (gui.pad('arp-' + w, x + 20 + i * 15, y + 12, 14, 10, lit, WAVE_COLOR[w], `Dardi ${WAVE_NAME[w]}: x2 contro i deboli a ${WAVE_NAME[w]}.`, (c, px0, py0) => c.drawImage(this.icon(w, lit ? WAVE_COLOR[w] : '#6a6878'), px0 + 1, py0 + 2), { pending: lit && L.arp.wave !== w }))
        s.arp.wave = w;
    });
    const rates = ['1/16', '1/8'];
    rates.forEach((r, i) => {
      const lit = s.arp.rate === i;
      if (gui.pad('arp-r' + i, x + 84 + i * 22, y + 12, 21, 10, lit, '#ffe23d', `Velocita ARP ${r}.`, (c, px0, py0) => drawText(c, r, px0 + 11, py0 + 3, lit ? '#ffffff' : '#9aa0b4', FONT_SMALL, { align: 'center' }), { pending: lit && L.arp.rate !== i }))
        s.arp.rate = i;
    });
    s.arp.level = gui.knob('arp-lvl', x + 160, y + 18, 7, s.arp.level, { color: WAVE_COLOR[s.arp.wave], def: 0.6, tip: `LEVEL ARP ${Math.round(s.arp.level * 100)}%: danno dei dardi.`, pending: s.arp.level !== L.arp.level, disabled: !s.arp.on });
    drawText(ctx, 'LVL', x + 176, y + 16, '#9aa0b4', FONT_SMALL);
    // 16 passi
    const playIdx = L.arp.on ? (L.arp.rate === 0 ? g.sib : Math.floor(((g.bar * 16 + g.sib) / 2) % 16)) : -1;
    const changed = JSON.stringify(s.arp.steps) !== JSON.stringify(L.arp.steps) || JSON.stringify(s.arp.notes) !== JSON.stringify(L.arp.notes);
    if (!gui.down) this.arpDrag = null;
    for (let i = 0; i < 16; i++) {
      const sx = x + 7 + i * 11.6;
      const bx = Math.round(sx);
      // slider di pitch
      const sy = y + 29;
      const sh = 26;
      rect(ctx, bx + 3, sy, 3, sh, '#0b0a0e');
      for (let k = 0; k < 8; k++) px(ctx, bx + 1, sy + 1 + k * 3, '#3a3844');
      const note = s.arp.notes[i];
      const cy = sy + sh - 4 - note * 3;
      const on = s.arp.steps[i];
      rect(ctx, bx + 1, cy, 7, 3, on ? (changed ? '#ffb020' : WAVE_COLOR[s.arp.wave]) : '#6a6878');
      rect(ctx, bx + 1, cy, 7, 1, '#ffffff');
      const a = gui.area('arp-p' + i, bx, sy - 1, 10, sh + 2, `Passo ${i + 1}: trascina per la nota (piu alta = dardo piu veloce, piu bassa = piu danno).`);
      if (a.hover && gui.pressed) this.arpDrag = { mode: 'pitch', step: i };
      if (this.arpDrag && this.arpDrag.step === i && gui.down) {
        s.arp.notes[i] = clamp(Math.round((sy + sh - 3 - gui.my) / 3), 0, 7);
      }
      if (a.hover && gui.wheel) s.arp.notes[i] = clamp(s.arp.notes[i] - Math.sign(gui.wheel), 0, 7);
      // pulsante del passo
      const head = i === playIdx;
      if (gui.pad('arp-s' + i, bx, y + 58, 10, 9, on, WAVE_COLOR[s.arp.wave], `Passo ${i + 1} ${on ? 'ON' : 'OFF'}: click per accendere o spegnere.`, (c, px0, py0) => {
        if (head) rect(c, px0 + 3, py0 + 4, 4, 2, '#ffffff');
      }))
        s.arp.steps[i] = !s.arp.steps[i];
      if (i % 4 === 0) px(ctx, bx + 4, y + 69, '#5a5866');
    }
  }

  // ------------------------------------------------------------ PRESET
  private presets(ctx: Ctx) {
    const g = this.game;
    for (let i = 0; i < 10; i++) {
      const x = 46 + i * 42.4;
      const bx = Math.round(x);
      const p = g.presets[i];
      const n = (i + 1) % 10;
      const col = p ? WAVE_COLOR[p.osc1.wave] : '#3a3844';
      const tip = p
        ? `PRESET ${n}: ${WAVE_NAME[p.osc1.wave]}${p.osc2.on ? ' + ' + WAVE_NAME[p.osc2.wave] : ''} · ${GENRES[p.genre].name}. Click/${n} carica, SHIFT+click o SHIFT+${n} salva.`
        : `PRESET ${n} vuoto: SHIFT+click o SHIFT+${n} per salvare la patch attuale.`;
      if (
        this.gui.pad('pre' + i, bx, SYNTH_H - 13, 40, 11, !!p, col, tip, (c, px0, py0) => {
          drawText(c, String(n), px0 + 4, py0 + 3, p ? '#ffffff' : '#6a6878', FONT_SMALL);
          if (p) {
            c.drawImage(this.icon(p.osc1.wave, col), px0 + 11, py0 + 2);
            if (p.osc2.on) c.drawImage(this.icon(p.osc2.wave, WAVE_COLOR[p.osc2.wave]), px0 + 25, py0 + 2);
          }
        })
      ) {
        if (this.gui.shift) g.savePreset(i);
        else g.loadPreset(i);
      }
    }
  }
}

// sopprime l'avviso di import non usato in alcune configurazioni
void circle;
void shade;
