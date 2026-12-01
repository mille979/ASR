import { GATE_STEPS, GenreId, LOOP_BY_ID, Wave, loopWeight } from './config';
import { clamp } from './util';

export interface Patch {
  genre: GenreId;
  osc1: { wave: Wave; level: number };
  osc2: { on: boolean; wave: Wave; oct: number; level: number };
  env: { a: number; s: number; r: number; gate: number };
  filter: { cutoff: number; reso: number; push: number };
  lfo: { on: boolean; rate: number; depth: number; target: 'cut' | 'amp' | 'pan' };
  drums: { loopBass: string; loopDark: string; level: number };
  arp: { on: boolean; wave: Wave; level: number; rate: number; steps: boolean[]; notes: number[] };
}

export function defaultPatch(): Patch {
  return {
    genre: 'bass',
    osc1: { wave: 'sine', level: 0.8 },
    osc2: { on: false, wave: 'square', oct: 0, level: 0.5 },
    env: { a: 0.08, s: 0.55, r: 0.3, gate: 3 },
    filter: { cutoff: 0.5, reso: 0, push: 0.3 },
    lfo: { on: false, rate: 2, depth: 0.5, target: 'cut' },
    drums: { loopBass: 'trap_hats', loopDark: 'four_floor', level: 0.6 },
    arp: {
      on: false,
      wave: 'saw',
      level: 0.6,
      rate: 0,
      steps: [true, false, true, false, true, false, true, true, true, false, true, false, true, false, true, false],
      notes: [0, 2, 4, 2, 5, 4, 2, 1, 0, 2, 4, 2, 6, 5, 4, 2],
    },
  };
}

export function clonePatch(p: Patch): Patch {
  return JSON.parse(JSON.stringify(p)) as Patch;
}

export function patchEquals(a: Patch, b: Patch): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export interface Unlocks {
  has(id: string): boolean;
}

/** Riporta una patch dentro ai moduli sbloccati (per preset salvati in un'altra run). */
export function sanitizePatch(src: Patch, unlocks: Unlocks, fallback: Patch): Patch {
  const p = clonePatch(src);
  const d = defaultPatch();
  // garantisce la forma
  p.osc1 = { ...d.osc1, ...p.osc1 };
  p.osc2 = { ...d.osc2, ...p.osc2 };
  p.env = { ...d.env, ...p.env };
  p.filter = { ...d.filter, ...p.filter };
  p.lfo = { ...d.lfo, ...p.lfo };
  p.drums = { ...d.drums, ...p.drums };
  p.arp = { ...d.arp, ...p.arp };
  if (!Array.isArray(p.arp.steps) || p.arp.steps.length !== 16) p.arp.steps = d.arp.steps.slice();
  if (!Array.isArray(p.arp.notes) || p.arp.notes.length !== 16) p.arp.notes = d.arp.notes.slice();
  if (p.genre !== 'bass' && p.genre !== 'dark') p.genre = 'bass';
  if (!unlocks.has('osc2')) p.osc2 = clonePatch(fallback).osc2;
  if (!unlocks.has('lfo')) p.lfo = clonePatch(fallback).lfo;
  if (!unlocks.has('arp')) p.arp = clonePatch(fallback).arp;
  if (!unlocks.has('reso')) p.filter.reso = 0;
  if (!unlocks.has('gate16') && p.env.gate === 5) p.env.gate = 4;
  if (!loopOwned(p.drums.loopBass, unlocks)) p.drums.loopBass = fallback.drums.loopBass;
  if (!loopOwned(p.drums.loopDark, unlocks)) p.drums.loopDark = fallback.drums.loopDark;
  p.osc1.level = clamp(p.osc1.level, 0, 1);
  p.osc2.level = clamp(p.osc2.level, 0, 1);
  p.env.a = clamp(p.env.a, 0, 1);
  p.env.s = clamp(p.env.s, 0, 1);
  p.env.r = clamp(p.env.r, 0, 1);
  p.env.gate = clamp(Math.round(p.env.gate), 0, 5);
  p.filter.push = clamp(p.filter.push ?? 0.3, 0, 1);
  return p;
}

export function loopOwned(id: string, unlocks: Unlocks) {
  const l = LOOP_BY_ID[id];
  if (!l) return false;
  return l.starter || unlocks.has('loop_' + id);
}

export function currentLoopId(p: Patch) {
  return p.genre === 'bass' ? p.drums.loopBass : p.drums.loopDark;
}

// ---------------------------------------------------------------- envelope
export const DECAY_BEATS = 0.08;
export const attackBeats = (a: number) => 0.01 * Math.pow(100, a);
export const releaseBeats = (r: number) => 0.02 * Math.pow(100, r);

export interface EnvSegment {
  tOn: number;
  l0: number;
  A: number; // secondi
  D: number;
  S: number;
  tOff: number; // Infinity per HOLD
  R: number;
}

/** Livello di un segmento d'inviluppo al tempo t (lineare a tratti, identico a quanto programmato nell'audio) */
export function segLevel(seg: EnvSegment, t: number): number {
  if (t <= seg.tOn) return seg.l0;
  if (t < seg.tOff) return segAttackDecay(seg, t);
  const lOff = segAttackDecay(seg, seg.tOff);
  const rel = (t - seg.tOff) / Math.max(1e-4, seg.R);
  return rel >= 1 ? 0 : lOff * (1 - rel);
}
function segAttackDecay(seg: EnvSegment, t: number): number {
  const dt = t - seg.tOn;
  if (dt < seg.A) return seg.l0 + (1 - seg.l0) * (dt / Math.max(1e-4, seg.A));
  if (dt < seg.A + seg.D) return 1 + (seg.S - 1) * ((dt - seg.A) / Math.max(1e-4, seg.D));
  return seg.S;
}
/** Punti di rottura del segmento (per programmare rampe lineari esatte) */
export function segBreakpoints(seg: EnvSegment): number[] {
  const pts = [seg.tOn + seg.A, seg.tOn + seg.A + seg.D];
  if (isFinite(seg.tOff)) {
    pts.push(seg.tOff, seg.tOff + seg.R);
  }
  return pts;
}

export function makeSegment(p: Patch, tOn: number, l0: number, stepDur: number): EnvSegment {
  const beat = stepDur * 4;
  const period = GATE_STEPS[p.env.gate];
  const A = attackBeats(p.env.a) * beat;
  const D = DECAY_BEATS * beat;
  const tOff = period === 0 ? Infinity : tOn + period * stepDur * 0.5;
  return { tOn, l0, A, D, S: p.env.s, tOff, R: releaseBeats(p.env.r) * beat };
}

/** Livello medio dell'inviluppo a regime (per il loudness del mix) */
export function averageEnvelope(p: Patch, stepDur: number): number {
  const period = GATE_STEPS[p.env.gate];
  if (period === 0) return p.env.s;
  const T = period * stepDur;
  let l0 = 0;
  let avg = 0;
  for (let cycle = 0; cycle < 4; cycle++) {
    const seg = makeSegment(p, 0, l0, stepDur);
    const N = 120;
    let sum = 0;
    for (let i = 0; i < N; i++) sum += segLevel(seg, ((i + 0.5) / N) * T);
    avg = sum / N;
    l0 = segLevel(seg, T);
  }
  return avg;
}

export function stepDurFor(bpm: number) {
  return 60 / bpm / 4;
}

export interface MixInfo {
  osc: number;
  drums: number;
  arp: number;
  total: number;
  headroom: number;
  gain: number; // riduzione del limiter applicata a tutti i danni
  avgEnv: number;
}

export function computeMix(p: Patch, bpm: number, headroom: number): MixInfo {
  const sd = stepDurFor(bpm);
  const avgEnv = averageEnvelope(p, sd);
  let oscLevels = p.osc1.level + (p.osc2.on ? p.osc2.level : 0);
  let osc = avgEnv * oscLevels;
  if (p.lfo.on && p.lfo.target === 'amp') osc *= 1 - p.lfo.depth * 0.5;
  const loop = LOOP_BY_ID[currentLoopId(p)];
  const drums = loop ? p.drums.level * loopWeight(loop) : 0;
  const arp = p.arp.on ? p.arp.level * (p.arp.steps.filter(Boolean).length / 16) * (p.arp.rate === 1 ? 0.5 : 1) * 0.35 : 0;
  const total = osc + drums + arp;
  const gain = total > headroom ? headroom / total : 1;
  return { osc, drums, arp, total, headroom, gain, avgEnv };
}

/**
 * Il cutoff regola il rapporto intensita/distanza a energia costante:
 * chiuso (bassi) = l'aura arriva lontano ma colpisce piano; aperto (alti) = stretta e intensa.
 * raggio x danno resta costante: da x1.41 di raggio e x0.71 di danno (cutoff 0) a x0.71 e x1.41 (cutoff 1).
 */
export function cutoffRadiusMult(c: number) {
  return Math.pow(Math.SQRT2, 1 - 2 * c);
}
export function cutoffDamageMult(c: number) {
  return 1 / cutoffRadiusMult(c);
}

/** LFO su PAN: semi-ampiezza del fascio (radianti) e concentrazione dell'energia nel cono */
export function panConeHalf(depth: number) {
  return Math.PI - (Math.PI - Math.PI / 6) * depth;
}
export function panConeGain(depth: number) {
  return Math.min(3.5, Math.PI / panConeHalf(depth));
}

/**
 * PUSH: quanto i colpi spingono indietro i nemici, in cambio di danno.
 * Curva esponenziale attorno al default 0.3 (spinta x0.6, danno x1.08):
 * meno spinta = molto piu danno, piu spinta = molto meno danno.
 */
export const PUSH_DEFAULT = 0.3;
/** pendenze della curva sotto e sopra il default (tarate coi playtest automatici) */
const PUSH_K_LOW = 2.3;
const PUSH_K_HIGH = 1.2;
export function pushKnockMult(push: number) {
  return 2 * push;
}
export function pushDamageMult(push: number) {
  const k = push < PUSH_DEFAULT ? PUSH_K_LOW : PUSH_K_HIGH;
  return 1.08 * Math.pow(2, (PUSH_DEFAULT - push) * k);
}
