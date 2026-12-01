// Dati di gioco centrali di ASR 0.1.0. Tutti i numeri di bilanciamento stanno qui.

export type Wave = 'sine' | 'square' | 'saw' | 'tri';
export const WAVES: Wave[] = ['sine', 'square', 'saw', 'tri'];
export const WAVE_COLOR: Record<Wave, string> = {
  sine: '#3df0ff',
  square: '#ff3dd8',
  saw: '#ff8a1f',
  tri: '#a6ff3d',
};
export const WAVE_DARK: Record<Wave, string> = {
  sine: '#0f6c80',
  square: '#7a1468',
  saw: '#803a08',
  tri: '#3f7a10',
};
export const WAVE_NAME: Record<Wave, string> = { sine: 'SINE', square: 'SQUARE', saw: 'SAW', tri: 'TRI' };
export const WAVE_TRAIT: Record<Wave, string> = {
  sine: 'SINE: raggio +10%',
  square: 'SQUARE: punch x1.5',
  saw: 'SAW: ignora armatura',
  tri: 'TRI: rallenta i nemici',
};
/** Moltiplicatore danno contro un nemico debole a quella forma d'onda / non debole */
export const WEAK_MULT = 2.0;
export const OTHER_MULT = 0.4;

// ---------------------------------------------------------------- generi
export type GenreId = 'bass' | 'dark';
export interface Chord {
  root: number; // nota MIDI della radice (ottava del drone)
  minor: boolean;
}
export interface Genre {
  id: GenreId;
  name: string;
  bpm: number;
  chords: Chord[]; // una per battuta, in loop
  ringDmgMult: number;
  ringRangeMult: number;
  accent: string;
  accent2: string;
  desc: string;
}
export const GENRES: Record<GenreId, Genre> = {
  bass: {
    id: 'bass',
    name: 'BASS 140',
    bpm: 140,
    chords: [
      { root: 53, minor: true }, // Fm
      { root: 49, minor: false }, // Db
      { root: 56, minor: false }, // Ab
      { root: 51, minor: false }, // Eb
    ],
    ringDmgMult: 1.0,
    ringRangeMult: 1.0,
    accent: '#ff2e88',
    accent2: '#3df0ff',
    desc: 'BASS 140: veloce e fitta',
  },
  dark: {
    id: 'dark',
    name: 'DARK 115',
    bpm: 115,
    chords: [
      { root: 50, minor: true }, // Dm
      { root: 46, minor: false }, // Bb
      { root: 48, minor: false }, // C
      { root: 45, minor: true }, // Am
    ],
    ringDmgMult: 1.22,
    ringRangeMult: 1.18,
    accent: '#ff3b3b',
    accent2: '#a24dff',
    desc: 'DARK 115: lenta e pesante, onde +22% danno e +18% portata',
  },
};

// ---------------------------------------------------------------- gate / lfo
export const GATES = ['HOLD', '1/1', '1/2', '1/4', '1/8', '1/16'] as const;
/** periodo del gate in sedicesimi (0 = HOLD, drone continuo) */
export const GATE_STEPS = [0, 16, 8, 4, 2, 1];
export const LFO_RATES = ['1/1', '1/2', '1/4', '1/8', '1/16'] as const;
export const LFO_STEPS = [16, 8, 4, 2, 1];

// ---------------------------------------------------------------- batteria
export type DrumInst = 'kick' | 'sub808' | 'snare' | 'clap' | 'hat' | 'ohat' | 'gsnare' | 'tom';
export interface RingStats {
  dmg: number;
  speed: number; // caselle al secondo
  range: number; // caselle
  thick: number; // caselle
  knock: number; // spinta in caselle
  color: string;
  loud: number; // peso nel loudness del mix per colpo
}
export const RING: Record<DrumInst, RingStats> = {
  kick: { dmg: 3.2, speed: 11, range: 6.5, thick: 0.5, knock: 0.35, color: '#ffd0f0', loud: 0.035 },
  sub808: { dmg: 5.6, speed: 6.5, range: 8.5, thick: 1.1, knock: 0.6, color: '#b04dff', loud: 0.06 },
  snare: { dmg: 2.4, speed: 13, range: 5.5, thick: 0.45, knock: 0.15, color: '#ffe23d', loud: 0.03 },
  clap: { dmg: 2, speed: 13, range: 5, thick: 0.4, knock: 0.1, color: '#ffb03d', loud: 0.025 },
  hat: { dmg: 0.56, speed: 15, range: 3.6, thick: 0.25, knock: 0, color: '#c8fcff', loud: 0.008 },
  ohat: { dmg: 1.1, speed: 12, range: 4.2, thick: 0.3, knock: 0, color: '#9ef0ff', loud: 0.014 },
  gsnare: { dmg: 4.4, speed: 10, range: 7.5, thick: 0.8, knock: 0.25, color: '#ff4d4d', loud: 0.05 },
  tom: { dmg: 2.4, speed: 12, range: 5.5, thick: 0.4, knock: 0.15, color: '#ff9d5c', loud: 0.03 },
};
export const DRUM_ROWS: DrumInst[] = ['kick', 'sub808', 'snare', 'clap', 'gsnare', 'tom', 'hat', 'ohat'];

export interface LoopBonus {
  ringSpeed?: number; // moltiplicatore
  slow?: number; // rallentamento applicato dagli anelli (0..1)
  kickKnock?: number; // moltiplicatore spinta kick
  snareRange?: number; // moltiplicatore portata rullante
}
export interface DrumLoop {
  id: string;
  name: string;
  genre: GenreId;
  /** 16 passi: x = colpo, g = ghost (metà danno), r = rullata (2 colpi a 1/32) */
  pattern: Partial<Record<DrumInst, string>>;
  aggressive: boolean;
  bonus: LoopBonus;
  desc: string;
  starter: boolean;
}
export const LOOPS: DrumLoop[] = [
  {
    id: 'trap_hats',
    name: 'TRAP HATS',
    genre: 'bass',
    pattern: {
      sub808: 'x.........x.....',
      snare: '........x.......',
      hat: 'x.x.x.x.xrx.x.rr',
    },
    aggressive: false,
    bonus: {},
    desc: 'Tante onde piccole e fitte (hi-hat)',
    starter: true,
  },
  {
    id: 'halftime',
    name: 'HALFTIME 808',
    genre: 'bass',
    pattern: {
      kick: 'x.........x.....',
      sub808: 'x.....x...x.....',
      snare: '........x.......',
      ohat: '....x.......x...',
    },
    aggressive: false,
    bonus: {},
    desc: 'Onde rade ma potenti (kick + 808)',
    starter: false,
  },
  {
    id: 'riddim',
    name: 'RIDDIM',
    genre: 'bass',
    pattern: {
      kick: 'x..x..x...x..x..',
      sub808: 'x.....x.....x...',
      snare: '........x.......',
      hat: '..x...x...x...x.',
    },
    aggressive: true,
    bonus: { slow: 0.35 },
    desc: 'AGGRESSIVO: gli anelli rallentano i nemici',
    starter: false,
  },
  {
    id: 'dnb',
    name: 'DNB ROLLER',
    genre: 'bass',
    pattern: {
      kick: 'x.........x.....',
      snare: '....x..g....x..g',
      hat: 'x.x.x.x.x.x.x.x.',
      sub808: 'x.........x.....',
    },
    aggressive: true,
    bonus: { ringSpeed: 1.5 },
    desc: 'AGGRESSIVO: anelli +50% velocita',
    starter: false,
  },
  {
    id: 'four_floor',
    name: 'FOUR ON FLOOR',
    genre: 'dark',
    pattern: {
      kick: 'x...x...x...x...',
      clap: '....x.......x...',
      ohat: '..x...x...x...x.',
    },
    aggressive: false,
    bonus: {},
    desc: 'Cassa dritta, onde regolari',
    starter: true,
  },
  {
    id: 'gated80',
    name: 'GATED 80S',
    genre: 'dark',
    pattern: {
      kick: 'x.....x.x.......',
      gsnare: '....x.......x...',
      hat: 'x.x.x.x.x.x.x.x.',
    },
    aggressive: false,
    bonus: { snareRange: 1.3 },
    desc: 'Rullante gated enorme: portata +30%',
    starter: false,
  },
  {
    id: 'ebm',
    name: 'EBM STOMP',
    genre: 'dark',
    pattern: {
      kick: 'x.x.x.x.x.x.x.x.',
      clap: '....x.......x...',
      hat: 'x...x...x...x...',
    },
    aggressive: true,
    bonus: { kickKnock: 2.2 },
    desc: 'AGGRESSIVO: kick con doppia spinta',
    starter: false,
  },
];
export const LOOP_BY_ID: Record<string, DrumLoop> = Object.fromEntries(LOOPS.map((l) => [l.id, l]));

export function loopWeight(loop: DrumLoop): number {
  let w = 0;
  for (const inst of Object.keys(loop.pattern) as DrumInst[]) {
    const p = loop.pattern[inst]!;
    for (const ch of p) {
      if (ch === 'x') w += RING[inst].loud;
      else if (ch === 'g') w += RING[inst].loud * 0.5;
      else if (ch === 'r') w += RING[inst].loud * 2;
    }
  }
  return w;
}

// ---------------------------------------------------------------- nemici
export type EnemyKind = 'hum' | 'glitch' | 'shred' | 'wobbler' | 'mini' | 'feedback' | 'larsen';
export interface EnemyDef {
  kind: EnemyKind;
  name: string;
  weak: Wave | 'cycle';
  hp: number;
  speed: number;
  radius: number;
  target: 'console' | 'player';
  dmg: number; // danno alla console per battito (boss: per battuta), o cuori al giocatore
  armor: number;
  vinyl: number;
  hype: number;
  boss: boolean;
  mass: number; // resistenza alla spinta (2 = si sposta la meta)
  cycleBars?: number;
  desc: string;
}
export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  hum: {
    kind: 'hum', name: 'HUM', weak: 'sine', hp: 34, speed: 1.32, radius: 0.42, target: 'console',
    dmg: 3, armor: 0, vinyl: 1, hype: 1, boss: false, mass: 1.7,
    desc: 'Blob di ronzio. Debole a SINE. Punta alla console.',
  },
  glitch: {
    kind: 'glitch', name: 'GLITCH', weak: 'square', hp: 28, speed: 2.1, radius: 0.4, target: 'player',
    dmg: 1, armor: 0, vinyl: 1, hype: 1, boss: false, mass: 1.0,
    desc: 'Cubo glitchato che si teletrasporta sul beat. Debole a SQUARE. Insegue TE.',
  },
  shred: {
    kind: 'shred', name: 'SHRED', weak: 'saw', hp: 27, speed: 2.85, radius: 0.36, target: 'console',
    dmg: 2, armor: 0.4, vinyl: 1, hype: 1, boss: false, mass: 1.1,
    desc: 'Velocissimo e corazzato (-40% danni). Debole a SAW, che ignora l\'armatura.',
  },
  wobbler: {
    kind: 'wobbler', name: 'WOBBLER', weak: 'tri', hp: 96, speed: 0.86, radius: 0.72, target: 'console',
    dmg: 6, armor: 0, vinyl: 3, hype: 2, boss: false, mass: 2.4,
    desc: 'Grosso e lento, si divide in due quando muore. Debole a TRI.',
  },
  mini: {
    kind: 'mini', name: 'MINI WOB', weak: 'tri', hp: 20, speed: 1.55, radius: 0.34, target: 'console',
    dmg: 2, armor: 0, vinyl: 0, hype: 1, boss: false, mass: 1.3,
    desc: 'Frammento di Wobbler. Debole a TRI.',
  },
  feedback: {
    kind: 'feedback', name: 'FEEDBACK', weak: 'cycle', hp: 660, speed: 0.38, radius: 1.35, target: 'console',
    dmg: 4, armor: 0, vinyl: 30, hype: 15, boss: true, mass: 99, cycleBars: 6,
    desc: 'BOSS: cambia debolezza ogni 6 battute (avviso 1 battuta prima). Usa i PRESET!',
  },
  larsen: {
    kind: 'larsen', name: 'LARSEN', weak: 'cycle', hp: 1100, speed: 0.4, radius: 1.6, target: 'console',
    dmg: 4, armor: 0, vinyl: 60, hype: 20, boss: true, mass: 99, cycleBars: 4,
    desc: 'BOSS FINALE: l\'uomo-uccello del feedback urla nel microfono. Cambia debolezza ogni 4 battute ed evoca Glitch.',
  },
};

// ---------------------------------------------------------------- casse e console
export interface SpeakerModel {
  name: string;
  cost: number; // costo per arrivare a questo livello
}
export const SPEAKERS: SpeakerModel[] = [
  { name: 'CASSE DA PC', cost: 0 },
  { name: 'BOOMBOX', cost: 20 },
  { name: 'MONITOR DA SCAFFALE', cost: 35 },
  { name: 'MONITOR DA STUDIO', cost: 55 },
  { name: 'PA SU ASTA', cost: 80 },
  { name: 'SUB + TOP', cost: 110 },
  { name: 'LINE ARRAY', cost: 150 },
  { name: 'MURO DI CASSE', cost: 200 },
  { name: 'BASS BIN A TROMBA', cost: 260 },
  { name: 'TOTEM NEON', cost: 330 },
];
export function speakerStats(level: number) {
  const l = level - 1;
  return {
    headroom: 1.0 + 0.12 * l,
    auraRadius: 1 + 0.04 * l,
    ringRange: 1 + 0.045 * l,
    ringDmg: 1 + 0.07 * l,
  };
}

export interface ConsoleModel {
  name: string;
  cost: number;
  quantSteps: number; // ogni quanti sedicesimi si applicano le modifiche
  quantName: string;
  hpBonus: number;
}
export const CONSOLES: ConsoleModel[] = [
  { name: 'CONTROLLER USB', cost: 0, quantSteps: 16, quantName: '1 BATTUTA', hpBonus: 0 },
  { name: 'GIRADISCHI + MIXER', cost: 40, quantSteps: 8, quantName: '1/2 BATTUTA', hpBonus: 25 },
  { name: 'BOOTH PRO', cost: 90, quantSteps: 4, quantName: '1 BEAT', hpBonus: 50 },
  { name: 'TORRE MODULARE', cost: 160, quantSteps: 1, quantName: '1/16', hpBonus: 80 },
];

// ---------------------------------------------------------------- negozio
export type ShopKind = 'unlock' | 'loop' | 'stat';
export interface ShopItem {
  id: string;
  name: string;
  desc: string;
  cost: number;
  kind: ShopKind;
  max: number; // quante volte acquistabile
  icon: string;
}
export const SHOP_POOL: ShopItem[] = [
  { id: 'osc2', name: 'OSC 2', desc: 'Secondo oscillatore: copri due tipi di nemico insieme.', cost: 30, kind: 'unlock', max: 1, icon: 'osc' },
  { id: 'lfo', name: 'LFO', desc: 'Modula CUTOFF (raggio che respira) o AMP (colpi wub sul tempo).', cost: 35, kind: 'unlock', max: 1, icon: 'lfo' },
  { id: 'arp', name: 'ARP SEQUENCER', desc: 'Sequencer a 16 passi: ogni nota spara un dardo a ricerca.', cost: 45, kind: 'unlock', max: 1, icon: 'arp' },
  { id: 'reso', name: 'RESONANCE', desc: 'Il bordo dell\'aura brucia: danno extra sul perimetro.', cost: 25, kind: 'unlock', max: 1, icon: 'reso' },
  { id: 'gate16', name: 'GATE 1/16', desc: 'Sblocca il gate a sedicesimi: punch a raffica.', cost: 15, kind: 'unlock', max: 1, icon: 'gate' },
  { id: 'pow_tapestop', name: 'POTERE: TAPE STOP (Q)', desc: 'Alla console: nemici congelati per 1 battuta. Ricarica 16 battute.', cost: 35, kind: 'unlock', max: 1, icon: 'pow' },
  { id: 'pow_scratch', name: 'POTERE: SCRATCH (E)', desc: 'Ovunque: onda d\'urto attorno a te. Ricarica 6 battute.', cost: 30, kind: 'unlock', max: 1, icon: 'pow' },
  { id: 'pow_rewind', name: 'POTERE: REWIND (R)', desc: 'Alla console: ricaccia indietro i nemici e ripara 12. Ricarica 24 battute.', cost: 45, kind: 'unlock', max: 1, icon: 'pow' },
  { id: 'wireless', name: 'MIDI WIRELESS', desc: 'Carica i preset 1-0 anche lontano dalla console.', cost: 35, kind: 'unlock', max: 1, icon: 'midi' },
  { id: 'loop_halftime', name: 'LOOP: HALFTIME 808', desc: 'BASS: onde rade e potentissime.', cost: 25, kind: 'loop', max: 1, icon: 'loop' },
  { id: 'loop_riddim', name: 'LOOP: RIDDIM', desc: 'BASS, aggressivo: gli anelli rallentano.', cost: 40, kind: 'loop', max: 1, icon: 'loop' },
  { id: 'loop_dnb', name: 'LOOP: DNB ROLLER', desc: 'BASS, aggressivo: anelli +50% velocita.', cost: 40, kind: 'loop', max: 1, icon: 'loop' },
  { id: 'loop_gated80', name: 'LOOP: GATED 80S', desc: 'DARK: rullante gated enorme.', cost: 25, kind: 'loop', max: 1, icon: 'loop' },
  { id: 'loop_ebm', name: 'LOOP: EBM STOMP', desc: 'DARK, aggressivo: kick a doppia spinta.', cost: 40, kind: 'loop', max: 1, icon: 'loop' },
  { id: 'magnet', name: 'MAGNETE VINILI', desc: 'Raccogli i vinili da piu lontano.', cost: 15, kind: 'stat', max: 2, icon: 'magnet' },
  { id: 'shoes', name: 'SNEAKERS NUOVE', desc: 'Velocita di movimento +15%.', cost: 15, kind: 'stat', max: 2, icon: 'shoes' },
  { id: 'heart', name: '+1 CUORE', desc: 'Un cuore in piu (e cura completa).', cost: 20, kind: 'stat', max: 3, icon: 'heart' },
  { id: 'power', name: 'VALVOLE CALDE', desc: 'Danno dell\'aura degli oscillatori +15%.', cost: 30, kind: 'stat', max: 3, icon: 'tube' },
  { id: 'drumbus', name: 'DRUM BUS COMP', desc: 'Danno degli anelli di batteria +15%.', cost: 30, kind: 'stat', max: 3, icon: 'comp' },
  { id: 'headroom', name: 'LIMITER MASTERING', desc: 'Headroom del mix +0.15: suona piu forte prima di limitare.', cost: 30, kind: 'stat', max: 3, icon: 'meter' },
];
// ---------------------------------------------------------------- poteri (tecniche da DJ)
export type PowerId = 'tapestop' | 'scratch' | 'rewind';
export interface PowerDef {
  id: PowerId;
  key: string;
  label: string;
  name: string;
  desc: string;
  cooldownBars: number;
  atConsole: boolean;
  color: string;
}
export const POWERS: PowerDef[] = [
  { id: 'tapestop', key: 'KeyQ', label: 'Q', name: 'TAPE STOP', desc: 'La musica si ferma come un nastro: tutti i nemici congelati per 1 battuta.', cooldownBars: 16, atConsole: true, color: '#3df0ff' },
  { id: 'scratch', key: 'KeyE', label: 'E', name: 'SCRATCH', desc: 'Onda d\'urto attorno a te: danno e spinta forte. Funziona ovunque.', cooldownBars: 6, atConsole: false, color: '#ff2e88' },
  { id: 'rewind', key: 'KeyR', label: 'R', name: 'REWIND', desc: 'Pull up! Ricaccia indietro i nemici vicini alla console (anche i boss) e la ripara di 12.', cooldownBars: 24, atConsole: true, color: '#ffe23d' },
];
export const POWER_BY_ID: Record<PowerId, PowerDef> = Object.fromEntries(POWERS.map((p) => [p.id, p])) as Record<PowerId, PowerDef>;

export const REPAIR_COST = 12;
export const REPAIR_HP = 30;

// ---------------------------------------------------------------- arena
export const ARENA = { halfW: 22, halfH: 15 };
export const CONSOLE_POS = { x: 0, z: 0 };
export const BOOTH_POS = { x: 0, z: -1.0 }; // dove sta il giocatore per suonare
export const DOCK_RADIUS = 1.35;
export const SPEAKER_POS = [
  { x: -2.6, z: 0.15 },
  { x: 2.6, z: 0.15 },
];

// ---------------------------------------------------------------- combattimento
export const AURA_BASE_RADIUS = 3.4;
export const AURA_DPS = 28; // a cutoff 0.5 il moltiplicatore del filtro vale 1
export const PUNCH_DPS = 12; // danno punch al secondo equivalente (normalizzato sul gate)
export const RESO_DPS = 26;
export const ARP_DMG = 7;
// keytar a tracolla: attacco direzionale a crome, usa la forma d'onda di OSC 1
export const KEYTAR_DMG = 3.6;
export const KEYTAR_SPEED = 16;
export const KEYTAR_RANGE = 8.5;
export const PLAYER_SPEED = 4.6;
export const PLAYER_HP = 5;
export const CONSOLE_HP = 100;
export const HYPE_BASE = 25;
export const KO_BARS = 2;
export const LOOT_LIFE_BARS = 7;
