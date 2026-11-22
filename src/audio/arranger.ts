// Arrangiatore: rende la musica meno monotona variando sezioni, accordi, giri di basso e melodie.
// Tutto quello che aggiunge e solo audio: anelli e danni restano quelli del loop di batteria scelto.
import { Chord, GenreId } from '../core/config';

export type Mode = 'fight' | 'calm' | 'boss';
export type SectionId = 'A' | 'B' | 'A2' | 'C' | 'BRK' | 'BOSS';

export interface Section {
  id: SectionId;
  name: string;
  color: string;
  pad: boolean;
  lead: boolean;
  stabs: boolean;
  shaker: boolean;
  swing: number; // ritardo degli hi-hat sui sedicesimi dispari, in frazioni di sedicesimo
  riff: 'root' | 'oct' | 'fifth' | 'walk';
  prog: number; // indice della progressione
}

export const SECTIONS: Record<SectionId, Section> = {
  A: { id: 'A', name: 'STROFA', color: '#9aa0b4', pad: false, lead: false, stabs: false, shaker: false, swing: 0, riff: 'root', prog: 0 },
  B: { id: 'B', name: 'RITORNELLO', color: '#ff2e88', pad: true, lead: true, stabs: false, shaker: true, swing: 0.12, riff: 'oct', prog: 0 },
  A2: { id: 'A2', name: 'VARIAZIONE', color: '#3df0ff', pad: false, lead: false, stabs: true, shaker: false, swing: 0, riff: 'fifth', prog: 1 },
  C: { id: 'C', name: 'CLIMAX', color: '#ffe23d', pad: true, lead: true, stabs: true, shaker: true, swing: 0.1, riff: 'walk', prog: 2 },
  BRK: { id: 'BRK', name: 'BREAK', color: '#a24dff', pad: true, lead: true, stabs: false, shaker: false, swing: 0.15, riff: 'root', prog: 1 },
  BOSS: { id: 'BOSS', name: 'BOSS', color: '#ff3b3b', pad: true, lead: true, stabs: true, shaker: true, swing: 0, riff: 'oct', prog: 3 },
};

const FORM: SectionId[] = ['A', 'B', 'A2', 'C'];
export const PHRASE = 8;

const m = (root: number): Chord => ({ root, minor: true });
const M = (root: number): Chord => ({ root, minor: false });

/** progressioni per genere: 0 base, 1 alternativa, 2 climax, 3 boss */
const PROGS: Record<GenreId, Chord[][]> = {
  bass: [
    [m(53), M(49), M(56), M(51)], // Fm Db Ab Eb
    [m(53), M(51), M(49), M(48)], // Fm Eb Db C
    [m(46), M(49), m(53), M(51)], // Bbm Db Fm Eb
    [m(53), M(54), m(53), M(51)], // Fm Gb Fm Eb
  ],
  dark: [
    [m(50), M(46), M(48), m(45)], // Dm Bb C Am
    [m(50), M(48), M(46), M(45)], // Dm C Bb A
    [m(43), M(46), m(50), M(48)], // Gm Bb Dm C
    [m(50), M(51), m(50), M(48)], // Dm Eb Dm C
  ],
};

export function sectionFor(bar: number, mode: Mode): Section {
  if (mode === 'calm') return SECTIONS.BRK;
  if (mode === 'boss') return SECTIONS.BOSS;
  const phrase = Math.floor(Math.max(0, bar) / PHRASE);
  return SECTIONS[FORM[phrase % FORM.length]];
}

export function chordFor(genre: GenreId, sec: Section, bar: number): Chord {
  const prog = PROGS[genre][sec.prog];
  return prog[((bar % 4) + 4) % 4];
}

/** offset in semitoni del giro di basso del drone per l'n-esimo gate della battuta */
export function riffOffset(sec: Section, chord: Chord, n: number): number {
  switch (sec.riff) {
    case 'root':
      return 0;
    case 'oct':
      return [0, 0, 12, 0][n % 4];
    case 'fifth':
      return [0, 7, 12, 7][n % 4];
    case 'walk':
      return [0, chord.minor ? 3 : 4, 7, 12][n % 4];
  }
}

export function chordTones(chord: Chord): number[] {
  const third = chord.minor ? 3 : 4;
  return [chord.root + 12, chord.root + 12 + third, chord.root + 19, chord.root + 24];
}

// ---------------------------------------------------------------- melodie
/** [passo, grado della scala, durata in sedicesimi] */
type Motif = [number, number, number][];
const MOTIFS: Motif[] = [
  [[0, 4, 3], [4, 3, 2], [6, 2, 2], [8, 4, 4], [14, 5, 2]],
  [[0, 5, 2], [3, 4, 1], [4, 3, 2], [8, 2, 2], [10, 3, 2], [12, 4, 4]],
  [[2, 4, 2], [6, 4, 2], [8, 6, 3], [11, 5, 1], [12, 4, 4]],
  [[0, 2, 2], [2, 3, 2], [4, 4, 4], [10, 3, 2], [12, 2, 4]],
  [[0, 7, 1], [2, 6, 1], [4, 4, 2], [7, 5, 1], [8, 4, 6], [14, 2, 2]],
  [[0, 4, 6], [6, 5, 2], [8, 7, 6], [14, 6, 2]],
];
const SIREN: Motif[] = [
  [[0, 4, 8], [8, 5, 8]],
  [[0, 7, 6], [6, 6, 2], [8, 4, 8]],
];
const SCALE_MINOR = [0, 3, 5, 7, 10, 12, 15, 17, 19];
const SCALE_MAJOR = [0, 2, 4, 7, 9, 12, 14, 16, 19];

export interface LeadNote {
  step: number;
  midi: number;
  len: number;
}

/** note della melodia per una battuta (domanda/risposta su frasi di 8 battute) */
export function leadFor(sec: Section, chord: Chord, bar: number, calm: boolean): LeadNote[] {
  const inPhrase = ((bar % PHRASE) + PHRASE) % PHRASE;
  if (inPhrase === PHRASE - 1) return []; // ultima battuta: c'e il fill
  if (calm && inPhrase % 2 === 1) return []; // nel break la melodia respira
  const phrase = Math.floor(Math.max(0, bar) / PHRASE);
  let motif: Motif;
  if (sec.id === 'BOSS') motif = SIREN[inPhrase % 2];
  else {
    // schema A B A C A B D: la frase cambia i motivi a rotazione
    const a = phrase % MOTIFS.length;
    const order = [a, a + 1, a, a + 2, a, a + 1, a + 3];
    motif = MOTIFS[order[inPhrase] % MOTIFS.length];
  }
  const scale = chord.minor ? SCALE_MINOR : SCALE_MAJOR;
  const base = chord.root + 12;
  return motif.map(([step, deg, len]) => ({ step, midi: base + scale[Math.min(scale.length - 1, deg)], len }));
}
