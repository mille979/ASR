import { EnemyKind } from '../core/config';
import { pick, randInt } from '../core/util';

export type Side = 'N' | 'S' | 'E' | 'W' | 'any' | 'all';
export interface Group {
  bar: number; // battuta relativa all'inizio dell'ondata
  kind: EnemyKind;
  count: number;
  side: Side;
  spread: number; // beat tra uno spawn e l'altro
}
export interface WaveDef {
  name: string;
  intro: EnemyKind[]; // nemici presentati con la scheda "NUOVO NEMICO"
  tip?: string;
  groups: Group[];
}

const g = (bar: number, kind: EnemyKind, count: number, side: Side = 'any', spread = 0.5): Group => ({ bar, kind, count, side, spread });

export const WAVES: WaveDef[] = [
  {
    name: 'SOUNDCHECK',
    intro: ['hum'],
    tip: 'Gli HUM sono deboli a SINE: la tua aura li scioglie. Raccogli i vinili!',
    groups: [g(0, 'hum', 4, 'N', 1), g(2, 'hum', 4, 'S', 1), g(4, 'hum', 5, 'E', 0.5), g(5, 'hum', 5, 'W', 0.5), g(7, 'hum', 8, 'all', 0.25)],
  },
  {
    name: 'GLITCH NEL MIX',
    intro: ['glitch'],
    tip: 'I GLITCH inseguono TE e sono deboli a SQUARE. Apri il synth (TAB) e cambia forma d\'onda.',
    groups: [g(0, 'glitch', 3, 'N', 1), g(2, 'hum', 6, 'S', 0.5), g(4, 'glitch', 5, 'any', 0.5), g(6, 'hum', 6, 'all', 0.25), g(8, 'glitch', 7, 'all', 0.5), g(10, 'hum', 8, 'any', 0.25)],
  },
  {
    name: 'SEGHE ELETTRICHE',
    intro: ['shred'],
    tip: 'Gli SHRED sono veloci e corazzati. SAW ignora la loro armatura. Salva i preset con SHIFT+1..0!',
    groups: [g(0, 'shred', 4, 'E', 0.5), g(2, 'hum', 8, 'W', 0.25), g(4, 'shred', 6, 'any', 0.5), g(6, 'glitch', 4, 'N', 0.5), g(8, 'shred', 8, 'all', 0.25), g(10, 'hum', 10, 'all', 0.25)],
  },
  {
    name: 'WOBBLE ZONE',
    intro: ['wobbler'],
    tip: 'I WOBBLER sono deboli a TRI e si dividono in due. Il TRI rallenta tutti quelli nell\'aura.',
    groups: [g(0, 'wobbler', 2, 'N', 2), g(2, 'shred', 6, 'S', 0.5), g(4, 'wobbler', 3, 'any', 1), g(6, 'hum', 10, 'all', 0.25), g(8, 'wobbler', 4, 'all', 1), g(10, 'glitch', 6, 'any', 0.5), g(11, 'shred', 6, 'any', 0.5)],
  },
  {
    name: 'BOSS: FEEDBACK',
    intro: ['feedback'],
    tip: 'FEEDBACK cambia debolezza ogni 6 battute. Prepara 4 preset (uno per forma d\'onda) e caricali con 1-0!',
    groups: [g(0, 'feedback', 1, 'N', 1), g(1, 'hum', 6, 'S', 0.5), g(5, 'glitch', 4, 'any', 0.5), g(9, 'shred', 6, 'any', 0.5), g(13, 'hum', 8, 'all', 0.25), g(17, 'wobbler', 2, 'any', 1)],
  },
  {
    name: 'CAMBI DI SCENA',
    intro: [],
    tip: 'Sezioni alternate: HUM, poi SHRED, poi GLITCH. Cambia preset a ogni sezione.',
    groups: [g(0, 'hum', 10, 'all', 0.25), g(2, 'hum', 8, 'any', 0.25), g(4, 'shred', 8, 'all', 0.25), g(6, 'shred', 8, 'any', 0.25), g(8, 'glitch', 8, 'all', 0.5), g(10, 'glitch', 6, 'any', 0.5), g(12, 'wobbler', 4, 'all', 1)],
  },
  {
    name: 'MAREA VERDE',
    intro: [],
    tip: 'Tanti WOBBLER e GLITCH insieme: con OSC 2 puoi coprire due tipi.',
    groups: [g(0, 'wobbler', 4, 'all', 0.5), g(2, 'glitch', 6, 'any', 0.5), g(4, 'wobbler', 4, 'any', 0.5), g(6, 'glitch', 8, 'all', 0.5), g(8, 'wobbler', 6, 'all', 0.5), g(10, 'glitch', 8, 'all', 0.25), g(12, 'hum', 10, 'all', 0.25)],
  },
  {
    name: 'DOPPIO TAGLIO',
    intro: [],
    tip: 'HUM e SHRED arrivano sempre insieme. SINE + SAW sui due oscillatori?',
    groups: [g(0, 'hum', 8, 'N', 0.25), g(0, 'shred', 6, 'S', 0.5), g(3, 'hum', 8, 'E', 0.25), g(3, 'shred', 6, 'W', 0.5), g(6, 'hum', 12, 'all', 0.25), g(6, 'shred', 8, 'all', 0.25), g(10, 'glitch', 8, 'all', 0.25), g(10, 'wobbler', 4, 'any', 1)],
  },
  {
    name: 'SALA PIENA',
    intro: [],
    tip: 'Tutto insieme. Usa i DROP quando la barra HYPE e piena!',
    groups: [g(0, 'hum', 12, 'all', 0.25), g(1, 'glitch', 6, 'any', 0.5), g(3, 'shred', 10, 'all', 0.25), g(5, 'wobbler', 5, 'all', 0.5), g(7, 'hum', 14, 'all', 0.25), g(8, 'glitch', 8, 'all', 0.25), g(10, 'shred', 12, 'all', 0.25), g(12, 'wobbler', 6, 'all', 0.5), g(13, 'hum', 14, 'all', 0.25)],
  },
  {
    name: 'BOSS FINALE: LARSEN',
    intro: ['larsen'],
    tip: 'LARSEN cambia debolezza ogni 4 battute ed evoca GLITCH. Console veloce + preset = vittoria.',
    groups: [g(0, 'larsen', 1, 'N', 1), g(2, 'hum', 10, 'all', 0.25), g(6, 'shred', 10, 'all', 0.25), g(10, 'wobbler', 5, 'all', 0.5), g(14, 'hum', 12, 'all', 0.25), g(18, 'shred', 10, 'all', 0.25), g(22, 'wobbler', 6, 'all', 0.5)],
  },
];

/** Ondate infinite dopo la 10 */
export function endlessWave(n: number): WaveDef {
  const kinds: EnemyKind[] = ['hum', 'glitch', 'shred', 'wobbler'];
  const groups: Group[] = [];
  const lvl = n - 10;
  for (let b = 0; b < 14; b += 2) {
    const k = pick(kinds);
    const base = k === 'wobbler' ? 3 : 8;
    groups.push(g(b, k, base + randInt(0, 3) + lvl * (k === 'wobbler' ? 1 : 2), pick<Side>(['all', 'any', 'N', 'S', 'E', 'W']), k === 'wobbler' ? 0.5 : 0.25));
  }
  if (n % 5 === 0) groups.unshift(g(0, n % 10 === 0 ? 'larsen' : 'feedback', 1, 'N', 1));
  return { name: `ENDLESS ${n}`, intro: [], groups };
}

/** Piu nemici nelle ondate avanzate (i boss restano uno) */
export function countScale(n: number) {
  return 1 + 0.06 * (n - 1);
}

export function waveDef(n: number): WaveDef {
  const base = n <= WAVES.length ? WAVES[n - 1] : endlessWave(n);
  const k = countScale(Math.min(n, 10));
  return { ...base, groups: base.groups.map((gr) => (ENEMY_IS_BOSS[gr.kind] ? gr : { ...gr, count: Math.round(gr.count * k) })) };
}
const ENEMY_IS_BOSS: Record<EnemyKind, boolean> = { hum: false, glitch: false, shred: false, wobbler: false, mini: false, feedback: true, larsen: true };

/** Scala dei punti vita in base al numero dell'ondata */
export function hpScale(n: number) {
  return 1 + 0.19 * (n - 1) + (n > 10 ? 0.08 * (n - 10) : 0);
}
/** I boss crescono molto meno: la difficolta sta nel cambio di debolezza */
export function bossHpScale(n: number) {
  return 1 + 0.04 * (n - 1) + (n > 10 ? 0.06 * (n - 10) : 0);
}
