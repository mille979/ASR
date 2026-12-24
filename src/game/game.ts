import { AudioEngine } from '../audio/audio';
import { StepEvent, Transport } from '../audio/transport';
import { SectionId } from '../audio/arranger';
import {
  ARENA, ARP_DMG, KEYTAR_DMG, KEYTAR_RANGE, KEYTAR_SPEED, AURA_BASE_RADIUS, AURA_DPS, BOOTH_POS, CONSOLES, CONSOLE_HP, DOCK_RADIUS, DrumInst, ENEMIES, EnemyDef, EnemyKind,
  GENRES, HYPE_BASE, KO_BARS, LFO_STEPS, LOOP_BY_ID, LOOT_LIFE_BARS, OTHER_MULT, PLAYER_HP, PLAYER_SPEED, PUNCH_DPS, REPAIR_COST,
  POWERS, POWER_BY_ID, PowerId, REPAIR_HP, RESO_DPS, RING, SHOP_POOL, SPEAKERS, SPEAKER_POS, ShopItem, WAVES as WAVE_LIST, WAVE_COLOR, WAVE_NAME, WEAK_MULT, Wave,
  speakerStats,
} from '../core/config';
import {
  MixInfo, Patch, clonePatch, computeMix, currentLoopId, cutoffDamageMult, cutoffRadiusMult, defaultPatch, panConeGain, panConeHalf, patchEquals, pushDamageMult, pushKnockMult, sanitizePatch,
} from '../core/patch';
import { clamp, dist2, easeOutCubic, lerp, pick, rand, shuffle, storageGet, storageSet } from '../core/util';
import { CONSOLE_JOG_PX, consoleFrames, consolePumpFrame, speakerFrames } from '../gfx/gear';
import { CHAR_IDS, CharId, Dir as CharDir } from '../gfx/characters';
import { art } from '../gfx/sprites';
import { Input, KeyEv } from '../input';
import { WSprite, World } from '../world/world';
import { Side, WaveDef, bossHpScale, hpScale, waveDef } from './waves';

export type Phase = 'title' | 'playing' | 'intermission' | 'gameover' | 'victory';

export interface Banner {
  text: string;
  sub?: string;
  color: string;
  t: number;
  dur: number;
  big?: boolean;
}
export interface FloatText {
  x: number;
  y: number;
  z: number;
  text: string;
  color: string;
  t: number;
  dur: number;
}

/** direzione a 8 vie da un vettore (x destra, z giu sullo schermo) */
function dir8(x: number, z: number): CharDir {
  const a = Math.atan2(z, x);
  const sector = Math.round(a / (Math.PI / 4));
  switch ((sector + 8) % 8) {
    case 0:
      return 'right';
    case 1:
      return 'dr';
    case 2:
      return 'down';
    case 3:
      return 'dl';
    case 4:
      return 'left';
    case 5:
      return 'ul';
    case 6:
      return 'up';
    default:
      return 'ur';
  }
}

export class Enemy {
  def: EnemyDef;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  weak: Wave;
  nextWeak: Wave;
  sprite: WSprite;
  flash = 0;
  slowT = 0;
  slowAmt = 0;
  auraSlow = 0;
  stunT = 0;
  kx = 0;
  kz = 0;
  frameT = Math.random() * 4;
  facing: 'left' | 'right' = 'right';
  dead = false;
  attacking = false;
  spawnT = 0;
  spawnBar: number;
  recentDmg = 0;
  sparkT = 0;
  matchedT = 0;
  constructor(def: EnemyDef, x: number, z: number, hpMul: number, sprite: WSprite, bar: number) {
    this.def = def;
    this.x = x;
    this.z = z;
    this.maxHp = this.hp = Math.round(def.hp * hpMul);
    this.weak = def.weak === 'cycle' ? pick<Wave>(['sine', 'square', 'saw', 'tri']) : def.weak;
    this.nextWeak = this.weak;
    this.sprite = sprite;
    this.spawnBar = bar;
  }
}

interface Ring {
  x: number;
  z: number;
  r: number;
  speed: number;
  range: number;
  thick: number;
  dmg: number;
  knock: number;
  slow: number;
  hit: Set<Enemy>;
  mesh: ReturnType<World['ring']>;
  big: boolean;
}

interface Shot {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  life: number;
  dmg: number;
  wave: Wave;
}

interface Bolt {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  target: Enemy | null;
  speed: number;
  dmg: number;
  wave: Wave;
  life: number;
}

type LootKind = 'vinyl' | 'battery' | 'heart' | 'tape' | 'hype';
interface Loot {
  kind: LootKind;
  x: number;
  z: number;
  y: number;
  vy: number;
  value: number;
  sprite: WSprite;
  bornBar: number;
  t: number;
  magnet: boolean;
}

interface GearVis {
  sprite: WSprite;
  frames: HTMLCanvasElement[];
  pumpFrame: HTMLCanvasElement | null;
  pump: number;
  x: number;
  z: number;
  trans: { t: number; next: HTMLCanvasElement[]; nextPump: HTMLCanvasElement | null; landed: boolean } | null;
}

export class Run {
  wave = 0;
  vinyl = 0;
  consoleHp = CONSOLE_HP;
  consoleMax = CONSOLE_HP;
  playerHp = PLAYER_HP;
  playerMax = PLAYER_HP;
  speakerLevel = 1;
  consoleTier = 1;
  unlocks = new Set<string>();
  counts: Record<string, number> = {};
  auraMult = 1;
  drumMult = 1;
  headroomBonus = 0;
  magnet = 0;
  speedMult = 1;
  hype = 0;
  hypeMax = HYPE_BASE;
  kills = 0;
  drops = 0;
  perfects = 0;
  vinylTotal = 0;
  frenzyUntil = -1;
  frenzyMult = 1;
  tapeUntil = -1;
  has(id: string) {
    return this.unlocks.has(id);
  }
}

export type QteKind = 'fill' | 'drop';
export interface QteState {
  kind: QteKind;
  stage: 'wait' | 'input' | 'result';
  seq: string[];
  idx: number;
  target: number; // tempo audio del downbeat
  targetBar: number;
  start: number;
  result: '' | 'PERFECT' | 'GOOD' | 'OK' | 'MISS';
  wrongT: number;
  resultT: number;
  pressed: boolean;
}

const KEY_LABEL: Record<string, string> = { KeyW: 'W', KeyA: 'A', KeyS: 'S', KeyD: 'D' };
const QTE_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD'];
const PERFECT_WIN = 0.09;
const GOOD_WIN = 0.2;
const CONSOLE_BOX = { x0: -1.75, x1: 1.75, z0: -0.4, z1: 0.55 };
const BOSS_RANGE = 4.4;

export class Game {
  eng: AudioEngine;
  tr: Transport;
  world: World;
  input: Input;
  phase: Phase = 'title';
  paused = false;
  run = new Run();
  staged: Patch = defaultPatch();
  live: Patch = defaultPatch();
  presets: (Patch | null)[];
  mix: MixInfo;
  enemies: Enemy[] = [];
  rings: Ring[] = [];
  bolts: Bolt[] = [];
  shots: Shot[] = [];
  /** battuta da cui ogni potere e di nuovo pronto */
  powerReady: Record<PowerId, number> = { tapestop: -1, scratch: -1, rewind: -1 };
  keytarT = 0;
  aimX = 0;
  aimZ = 0;
  /** il mouse e sopra un pulsante dell'HUD: niente keytar */
  uiBlock = false;
  keytarSprite!: WSprite;
  loot: Loot[] = [];
  banners: Banner[] = [];
  texts: FloatText[] = [];
  synthOpen = false;
  shopOpen = false;
  offers: ShopItem[] = [];
  rerollCost = 5;
  // posizione musicale
  bar = -1;
  sib = 0;
  stepDur = 60 / 140 / 4;
  lastBeatTime = 0;
  lastBarTime = 0;
  beatFlash = 0;
  applyFlash = 0;
  section: SectionId = 'A';
  sectionFlash = 0;
  now = 0;
  // ondate
  waveDefCur: WaveDef | null = null;
  waveStartBar = 1e9;
  waveActive = false;
  pendingSpawns: { time: number; kind: EnemyKind; x: number; z: number }[] = [];
  spawnsDone = true;
  introQueue: EnemyKind[] = [];
  introCard: { kind: EnemyKind; t: number; tip: string } | null = null;
  /** consiglio dell'ondata in attesa della scheda del nuovo nemico */
  private waveTip = '';
  /** suggerimenti gia imparati: spariscono dall'HUD e restano memorizzati */
  hints = new Set<string>(storageGet<string[]>('asr_hints_v1', []));
  seenIntro = new Set<EnemyKind>();
  // giocatore
  px = BOOTH_POS.x;
  pz = BOOTH_POS.z;
  pdir: CharDir = 'down';
  pFrameT = 0;
  pMoving = false;
  pInv = 0;
  koUntilBar = -1;
  playerSprite!: WSprite;
  // effetti
  timed: { time: number; fn: () => void }[] = [];
  punchVis = 0;
  pullVis = 0;
  qte: QteState | null = null;
  nextFillBar = 12;
  dropArmed = false;
  speakers: GearVis[] = [];
  consoleVis!: GearVis;
  props: WSprite[] = [];
  flashScreen = 0;
  shopMsg = '';
  tutorial = { synth: false, preset: false, dock: false };
  debug = false;
  charId: CharId = (() => {
    const c = storageGet<string>('asr_char', 'miko');
    return (CHAR_IDS as string[]).includes(c) ? (c as CharId) : 'miko';
  })();
  onPhaseChange: (p: Phase) => void = () => {};

  constructor(eng: AudioEngine, world: World, input: Input) {
    this.eng = eng;
    this.world = world;
    this.input = input;
    this.tr = new Transport(eng, this, this.staged);
    this.presets = storageGet<(Patch | null)[]>('asr_presets_v1', new Array(10).fill(null));
    if (!Array.isArray(this.presets) || this.presets.length !== 10) this.presets = new Array(10).fill(null);
    this.mix = computeMix(this.live, 140, 1);
    this.buildStatic();
  }

  // ================================================================ setup
  private buildStatic() {
    const A = art();
    this.playerSprite = new WSprite(this.world, A.chars[this.charId].down[0], 1.0);
    this.playerSprite.setPos(this.px, this.pz);
    this.keytarSprite = new WSprite(this.world, A.keytar.down, 0);
    this.keytarSprite.visible = false;
    this.consoleVis = this.makeGear(consoleFrames(1), consolePumpFrame(1), 0, 0.55);
    this.speakers = SPEAKER_POS.map((p) => this.makeGear(speakerFrames(1), null, p.x, p.z));
    const propDefs: [keyof ReturnType<typeof art>['props'], number, number][] = [
      ['pillar', -12, -7],
      ['pillar', 12, -7],
      ['pillar', -12, 7],
      ['pillar', 12, 7],
      ['crate', -19, -12],
      ['crate', -17.8, -12.3],
      ['barrel', 19.5, -12],
      ['barrel', 18.4, -11.6],
      ['trash', -19, 12.5],
      ['cone', 17, 12],
      ['cone', 18.2, 12.6],
      ['crate', 19.5, 4],
      ['barrel', -20, -2],
    ];
    for (const [k, x, z] of propDefs) {
      const s = new WSprite(this.world, A.props[k], k === 'pillar' ? 1.2 : 1.0);
      s.setPos(x, z);
      this.props.push(s);
    }
  }

  setChar(id: CharId) {
    if (id === this.charId) return;
    this.charId = id;
    storageSet('asr_char', id);
    this.playerSprite.setFrame(art().chars[id].down[0]);
    this.eng.sfxSelect();
  }

  private makeGear(frames: HTMLCanvasElement[], pump: HTMLCanvasElement | null, x: number, z: number): GearVis {
    const sprite = new WSprite(this.world, frames[0], frames[0].width / 16 + 0.4);
    sprite.setPos(x, z);
    return { sprite, frames, pumpFrame: pump, pump: 0, x, z, trans: null };
  }

  get docked() {
    return !this.isKO && Math.hypot(this.px - BOOTH_POS.x, this.pz - BOOTH_POS.z) < DOCK_RADIUS;
  }
  get isKO() {
    return this.bar < this.koUntilBar;
  }
  get headroom() {
    return speakerStats(this.run.speakerLevel).headroom + this.run.headroomBonus;
  }
  get bpm() {
    return GENRES[this.live.genre].bpm;
  }
  get pending() {
    return !patchEquals(this.staged, this.live);
  }
  get quantSteps() {
    return CONSOLES[this.run.consoleTier - 1].quantSteps;
  }
  get canProgram() {
    return this.docked && (this.phase === 'playing' || this.phase === 'intermission');
  }

  recomputeMix() {
    this.mix = computeMix(this.live, this.bpm, this.headroom);
  }
  stagedMix(): MixInfo {
    return computeMix(this.staged, GENRES[this.staged.genre].bpm, this.headroom);
  }

  // ================================================================ flusso partita
  async startRun() {
    await this.eng.resume();
    this.clearEntities();
    this.run = new Run();
    this.staged = defaultPatch();
    this.live = clonePatch(this.staged);
    this.tr.scheduled = clonePatch(this.staged);
    this.tr.quantSteps = this.quantSteps;
    this.tr.dropRequested = false;
    this.tr.buildBar = -1;
    this.tr.fillBar = -100;
    this.tr.muteDrums = false;
    this.recomputeMix();
    this.px = BOOTH_POS.x;
    this.pz = BOOTH_POS.z;
    this.koUntilBar = -1;
    this.powerReady = { tapestop: -1, scratch: -1, rewind: -1 };
    this.qte = null;
    this.dropArmed = false;
    this.synthOpen = false;
    this.shopOpen = false;
    this.setGearInstant();
    this.tr.stop();
    this.tr.start();
    this.bar = -1;
    this.now = this.eng.now - this.eng.latency;
    this.startIntroCine();
    this.nextFillBar = 14;
    this.setPhase('playing');
    this.run.wave = 0;
    this.startWave(1, 2);
    this.timed.push({ time: this.now + 2.5, fn: () => this.banner('ASR', 'ATTACK · SUSTAIN · RELEASE', '#ff2e88', 3, true) });
  }

  /** carrellata: dal jog sinistro della console fino all'inquadratura di gioco */
  startIntroCine() {
    const f = this.consoleVis.frames[0];
    const dx = (CONSOLE_JOG_PX.x + 1 + 0.5 - f.width / 2) / 16;
    const dy = (f.height - 1 - (CONSOLE_JOG_PX.y + 1)) / 16;
    this.world.startCine(this.consoleVis.x, this.consoleVis.z, dx, dy, 1.6, 88.5, 2.8);
  }

  private setGearInstant() {
    const sf = speakerFrames(this.run.speakerLevel);
    for (const s of this.speakers) {
      s.frames = sf;
      s.trans = null;
      s.sprite.setFrame(sf[0]);
      s.sprite.setPos(s.x, s.z, 0);
      s.sprite.visible = true;
    }
    this.consoleVis.frames = consoleFrames(this.run.consoleTier);
    this.consoleVis.pumpFrame = consolePumpFrame(this.run.consoleTier);
    this.consoleVis.trans = null;
    this.consoleVis.sprite.setFrame(this.consoleVis.frames[0]);
    this.consoleVis.sprite.setPos(0, 0.55, 0);
  }

  private clearEntities() {
    for (const e of this.enemies) e.sprite.dispose();
    for (const r of this.rings) this.world.releaseRing(r.mesh);
    for (const l of this.loot) l.sprite.dispose();
    this.enemies = [];
    this.rings = [];
    this.bolts = [];
    this.shots = [];
    this.loot = [];
    this.pendingSpawns = [];
    this.timed = [];
    this.texts = [];
    this.banners = [];
  }

  setPhase(p: Phase) {
    this.phase = p;
    this.onPhaseChange(p);
  }

  startWave(n: number, inBars: number) {
    this.run.wave = n;
    this.waveDefCur = waveDef(n);
    this.waveStartBar = this.bar + inBars;
    this.waveActive = true;
    this.spawnsDone = false;
    this.shopOpen = false;
    this.setPhase('playing');
    const def = this.waveDefCur;
    let fresh = false;
    for (const k of def.intro)
      if (!this.seenIntro.has(k)) {
        this.introQueue.push(k);
        fresh = true;
      }
    this.banner(`ONDATA ${n}`, def.name, n % 5 === 0 ? '#ff3b3b' : '#3df0ff', 3, true);
    // il consiglio va nella scheda del nuovo nemico; senza nemici nuovi diventa un messaggio in basso
    this.waveTip = '';
    if (def.tip && fresh) this.waveTip = def.tip;
    else if (def.tip) this.timed.push({ time: this.now + 3.2, fn: () => this.banner(def.tip!, undefined, '#ffe23d', 7) });
  }

  private waveCleared() {
    this.waveActive = false;
    const bonus = 8 + this.run.wave * 2;
    this.run.vinyl += bonus;
    this.run.vinylTotal += bonus;
    if (this.run.wave === 10) {
      this.setPhase('victory');
      this.banner('PLAYTEST COMPLETATO!', 'Hai sconfitto LARSEN', '#a6ff3d', 5, true);
      return;
    }
    this.banner('ONDATA SUPERATA!', `+${bonus} VINILI BONUS`, '#a6ff3d', 3, true);
    this.enterIntermission();
  }

  enterIntermission() {
    this.setPhase('intermission');
    this.rerollCost = 5;
    this.rollOffers();
    this.shopOpen = true;
    this.synthOpen = false;
    if (this.qte) this.qte = null;
  }

  continueEndless() {
    this.enterIntermission();
  }

  nextWave() {
    if (this.phase !== 'intermission') return;
    this.shopOpen = false;
    this.startWave(this.run.wave + 1, 2);
  }

  gameOver() {
    this.setPhase('gameover');
    this.synthOpen = false;
    this.shopOpen = false;
    this.qte = null;
    for (const r of this.rings) this.world.releaseRing(r.mesh);
    this.rings = [];
    this.bolts = [];
    this.tr.stop();
    this.eng.impact(this.eng.now + 0.05, 41, 0.8);
    storageSet('asr_best', Math.max(storageGet<number>('asr_best', 0), this.run.wave));
  }

  // ================================================================ negozio
  rollOffers() {
    const r = this.run;
    const avail = SHOP_POOL.filter((it) => (r.counts[it.id] || 0) < it.max);
    // priorita ai moduli utili presto
    const weighted: ShopItem[] = [];
    for (const it of avail) {
      let w = 2;
      if (it.kind === 'unlock') w = 3;
      if (it.id === 'osc2' && r.wave >= 2) w = 6;
      if (it.id === 'lfo' && r.wave >= 3) w = 4;
      for (let i = 0; i < w; i++) weighted.push(it);
    }
    shuffle(weighted);
    const out: ShopItem[] = [];
    for (const it of weighted) {
      if (out.length >= 3) break;
      if (!out.includes(it)) out.push(it);
    }
    this.offers = out;
  }

  reroll() {
    if (this.run.vinyl < this.rerollCost) {
      this.eng.sfxDeny();
      return;
    }
    this.run.vinyl -= this.rerollCost;
    this.rerollCost += 2;
    this.rollOffers();
    this.eng.sfxBuy();
  }

  speakerUpgradeCost() {
    return this.run.speakerLevel < SPEAKERS.length ? SPEAKERS[this.run.speakerLevel].cost : 0;
  }
  consoleUpgradeCost() {
    return this.run.consoleTier < CONSOLES.length ? CONSOLES[this.run.consoleTier].cost : 0;
  }

  buySpeaker() {
    const r = this.run;
    if (r.speakerLevel >= SPEAKERS.length) return;
    const c = this.speakerUpgradeCost();
    if (r.vinyl < c) return this.eng.sfxDeny();
    r.vinyl -= c;
    r.speakerLevel++;
    this.recomputeMix();
    const next = speakerFrames(r.speakerLevel);
    for (const s of this.speakers) s.trans = { t: 0, next, nextPump: null, landed: false };
    this.eng.sfxBuy();
    this.banner(SPEAKERS[r.speakerLevel - 1].name, `CASSE LV.${r.speakerLevel}`, '#ff2e88', 2.5);
  }

  buyConsole() {
    const r = this.run;
    if (r.consoleTier >= CONSOLES.length) return;
    const c = this.consoleUpgradeCost();
    if (r.vinyl < c) return this.eng.sfxDeny();
    r.vinyl -= c;
    r.consoleTier++;
    const m = CONSOLES[r.consoleTier - 1];
    r.consoleMax += m.hpBonus - CONSOLES[r.consoleTier - 2].hpBonus;
    r.consoleHp = Math.min(r.consoleMax, r.consoleHp + (m.hpBonus - CONSOLES[r.consoleTier - 2].hpBonus));
    this.tr.quantSteps = m.quantSteps;
    this.consoleVis.trans = { t: 0, next: consoleFrames(r.consoleTier), nextPump: consolePumpFrame(r.consoleTier), landed: false };
    this.eng.sfxBuy();
    this.banner(m.name, `MODIFICHE OGNI ${m.quantName}`, '#3df0ff', 2.5);
  }

  buyRepair() {
    const r = this.run;
    if (r.consoleHp >= r.consoleMax) return;
    if (r.vinyl < REPAIR_COST) return this.eng.sfxDeny();
    r.vinyl -= REPAIR_COST;
    r.consoleHp = Math.min(r.consoleMax, r.consoleHp + REPAIR_HP);
    this.eng.sfxBuy();
  }

  buyItem(it: ShopItem) {
    const r = this.run;
    if ((r.counts[it.id] || 0) >= it.max) return;
    if (r.vinyl < it.cost) return this.eng.sfxDeny();
    r.vinyl -= it.cost;
    r.counts[it.id] = (r.counts[it.id] || 0) + 1;
    switch (it.id) {
      case 'magnet':
        r.magnet++;
        break;
      case 'shoes':
        r.speedMult += 0.15;
        break;
      case 'heart':
        r.playerMax++;
        r.playerHp = r.playerMax;
        break;
      case 'power':
        r.auraMult += 0.15;
        break;
      case 'drumbus':
        r.drumMult += 0.15;
        break;
      case 'headroom':
        r.headroomBonus += 0.15;
        break;
      default:
        r.unlocks.add(it.id);
    }
    // attiva subito il modulo appena comprato, così si sente
    if (it.id === 'osc2') this.staged.osc2.on = true;
    if (it.id === 'lfo') this.staged.lfo.on = true;
    if (it.id === 'arp') this.staged.arp.on = true;
    if (it.kind === 'loop') {
      const id = it.id.replace('loop_', '');
      const loop = LOOP_BY_ID[id];
      if (loop) {
        this.staged.genre = loop.genre;
        if (loop.genre === 'bass') this.staged.drums.loopBass = id;
        else this.staged.drums.loopDark = id;
      }
    }
    this.offers = this.offers.filter((o) => o !== it);
    this.recomputeMix();
    this.eng.sfxBuy();
    this.banner(it.name, 'ACQUISTATO', '#a6ff3d', 2);
  }

  // ================================================================ preset
  savePreset(i: number) {
    if (!this.docked) {
      this.banner('SALVI I PRESET SOLO ALLA CONSOLE', undefined, '#ff8a1f', 2);
      return this.eng.sfxDeny();
    }
    this.presets[i] = clonePatch(this.staged);
    storageSet('asr_presets_v1', this.presets);
    this.tutorial.preset = true;
    this.markHint('preset');
    this.eng.sfxBuy();
    this.banner(`PRESET ${(i + 1) % 10} SALVATO`, undefined, '#3df0ff', 1.5);
  }
  loadPreset(i: number) {
    const p = this.presets[i];
    if (!p) {
      this.banner(`PRESET ${(i + 1) % 10} VUOTO · SHIFT+${(i + 1) % 10} PER SALVARE`, undefined, '#ff8a1f', 2);
      return this.eng.sfxDeny();
    }
    if (!this.docked && !this.run.has('wireless')) {
      this.banner('TORNA ALLA CONSOLE (o compra MIDI WIRELESS)', undefined, '#ff8a1f', 2);
      return this.eng.sfxDeny();
    }
    this.staged = sanitizePatch(p, this.run.unlocks, this.staged);
    this.markHint('preset');
    this.eng.sfxClick();
    this.banner(`PRESET ${(i + 1) % 10} IN CODA`, `entra tra poco (${CONSOLES[this.run.consoleTier - 1].quantName})`, '#3df0ff', 1.5);
  }

  // ================================================================ input
  handleKeys(keys: KeyEv[]) {
    for (const k of keys) {
      if (k.repeat && k.code !== 'Tab') continue;
      if (this.phase === 'title' || this.phase === 'gameover') continue;
      if (k.code === 'Escape') {
        if (this.synthOpen) this.synthOpen = false;
        else if (this.phase === 'intermission' && this.shopOpen) this.shopOpen = false;
        else if (this.phase === 'playing') this.togglePause();
        continue;
      }
      if (this.paused) continue;
      if (k.code === 'KeyM') {
        this.eng.master.gain.value = this.eng.master.gain.value > 0 ? 0 : 0.85;
        continue;
      }
      if (this.debug) this.debugKey(k);
      if (this.phase === 'victory') continue;
      // QTE ha la precedenza su WASD/SPAZIO quando sei alla console
      if (this.qte && this.qte.stage === 'input' && this.docked) {
        if (QTE_KEYS.includes(k.code)) {
          this.qteKey(k.code);
          continue;
        }
        if (k.code === 'Space') {
          this.qteHit(k);
          continue;
        }
      }
      if (k.code === 'Tab') {
        if (k.repeat) continue;
        if (this.synthOpen) this.synthOpen = false;
        else if (this.docked) {
          this.synthOpen = true;
          this.shopOpen = false;
          this.tutorial.synth = true;
          this.markHint('synth');
        } else this.banner('IL SYNTH SI PROGRAMMA SOLO ALLA CONSOLE', 'avvicinati alla postazione', '#ff8a1f', 2);
        continue;
      }
      const pw = POWERS.find((x) => x.key === k.code);
      if (pw && (this.phase === 'playing' || this.phase === 'intermission')) {
        this.usePower(pw.id);
        continue;
      }
      const dm = /^Digit(\d)$/.exec(k.code);
      if (dm) {
        const n = parseInt(dm[1], 10);
        const idx = n === 0 ? 9 : n - 1;
        if (k.shift) this.savePreset(idx);
        else this.loadPreset(idx);
        continue;
      }
      if (k.code === 'Space') {
        if (this.dropReady && this.docked && !this.qte && this.phase === 'playing') this.armDrop();
        continue;
      }
      if (this.phase === 'intermission') {
        if (k.code === 'Enter') this.nextWave();
        if (k.code === 'KeyB') {
          this.shopOpen = !this.shopOpen;
          if (this.shopOpen) this.synthOpen = false;
        }
      }
    }
  }

  togglePause() {
    this.paused = !this.paused;
    if (this.paused) this.eng.ctx.suspend();
    else this.eng.ctx.resume();
  }

  private debugKey(k: KeyEv) {
    if (k.code === 'F2') this.run.vinyl += 200;
    if (k.code === 'F3') for (const e of this.enemies) this.damage(e, 99999, null);
    if (k.code === 'F4') this.run.hype = this.run.hypeMax;
    if (k.code === 'F6') this.nextFillBar = this.bar + 1;
  }

  // ================================================================ QTE
  get dropReady() {
    return this.run.hype >= this.run.hypeMax;
  }

  private makeSeq(n: number) {
    const s: string[] = [];
    for (let i = 0; i < n; i++) {
      let k = pick(QTE_KEYS);
      // niente tre tasti uguali di fila
      while (i >= 2 && k === s[i - 1] && k === s[i - 2]) k = pick(QTE_KEYS);
      s.push(k);
    }
    return s;
  }

  private armDrop() {
    this.tr.dropRequested = true;
    this.dropArmed = true;
    this.markHint('drop');
    this.banner('BUILD-UP IN ARRIVO!', 'preparati alla sequenza', '#ffe23d', 1.6);
  }

  private qteKey(code: string) {
    const q = this.qte!;
    if (q.idx >= q.seq.length) return;
    if (q.seq[q.idx] === code) {
      q.idx++;
      this.eng.sfxQteKey();
    } else {
      // tasto sbagliato: la combo si rompe
      q.wrongT = 0.6;
      this.qteResolve('MISS', 0, 'tasto sbagliato: combo rotta');
    }
  }

  private qteHit(k: KeyEv) {
    const q = this.qte!;
    if (q.pressed) return;
    if (q.idx < q.seq.length) {
      // SPAZIO prima di finire la sequenza non brucia il tentativo
      q.wrongT = 0.25;
      this.eng.sfxQteWrong();
      return;
    }
    const ctxAtKey = this.eng.ctx.currentTime - (performance.now() - k.time) / 1000;
    const heard = ctxAtKey - this.eng.latency;
    const delta = heard - q.target;
    if (delta < -GOOD_WIN * 2.5) return; // troppo presto: ignoriamo
    q.pressed = true;
    const res: QteState['result'] = Math.abs(delta) <= PERFECT_WIN ? 'PERFECT' : Math.abs(delta) <= GOOD_WIN ? 'GOOD' : 'OK';
    this.qteResolve(res, delta);
  }

  private qteResolve(res: QteState['result'], delta = 0, why = '') {
    const q = this.qte;
    if (!q || q.stage === 'result') return;
    q.stage = 'result';
    q.result = res;
    q.resultT = 0;
    const late = delta > 0 ? 'TARDI' : 'PRESTO';
    if (res === 'PERFECT') {
      this.eng.sfxPerfect();
      this.run.perfects++;
    } else if (res === 'MISS') this.eng.sfxQteWrong();
    else this.eng.sfxQteKey();
    if (q.kind === 'fill') {
      if (res !== 'MISS') {
        this.tr.fillMult = res === 'PERFECT' ? 2.2 : res === 'GOOD' ? 1.5 : 1.15;
        this.tr.fillBar = q.targetBar;
        this.addHype(res === 'PERFECT' ? 6 : res === 'GOOD' ? 3 : 1);
        if (res === 'OK') this.banner('FILL FUORI TEMPO', `SPAZIO ${late}: colpisci sul primo beat`, '#ffe23d', 1.6);
        else this.banner(res === 'PERFECT' ? 'FILL PERFETTO!' : 'FILL!', res === 'GOOD' ? `un po' ${late}` : undefined, res === 'PERFECT' ? '#a6ff3d' : '#3df0ff', 1.5);
      } else this.banner(why ? 'COMBO ROTTA' : 'FILL MANCATO', why || 'digita la sequenza alla console', '#ff3b3b', 1.4);
    } else {
      this.doDrop(res, why);
    }
  }

  private doDrop(res: QteState['result'], why = '') {
    const r = this.run;
    r.hype = 0;
    r.hypeMax += 5;
    r.drops++;
    this.dropArmed = false;
    const power = res === 'PERFECT' ? 1 : res === 'GOOD' ? 0.7 : res === 'OK' ? 0.45 : 0.25;
    for (const e of this.enemies) {
      const pct = e.def.boss ? 0.08 : 0.25;
      this.damage(e, (120 * power + e.maxHp * pct * power) * (res === 'MISS' ? 0.3 : 1), null);
      e.stunT = Math.max(e.stunT, power * this.stepDur * 8);
      const d = Math.hypot(e.x, e.z) || 1;
      this.knock(e, e.x / d, e.z / d, 6 * power, true);
    }
    if (res === 'PERFECT' || res === 'GOOD') {
      r.frenzyUntil = this.bar + 2;
      r.frenzyMult = res === 'PERFECT' ? 2 : 1.5;
    }
    this.world.shake(0.9 * power + 0.2);
    this.flashScreen = 0.6 * power + 0.2;
    for (let i = 0; i < 6; i++) {
      const ring = this.world.ring(0, 0.2, i % 2 ? '#ff2e88' : '#ffffff');
      this.rings.push({ x: 0, z: 0.2, r: 0.2 + i * 0.6, speed: 18, range: 26, thick: 1.6, dmg: 0, knock: 0, slow: 0, hit: new Set(), mesh: ring, big: true });
    }
    this.world.burst(0, 1, 0, '#ffffff', 80, 10, 3, 1, 4);
    this.world.burst(0, 1, 0, '#ff2e88', 60, 8, 3, 1, 4);
    if (res === 'MISS') this.banner(why ? 'COMBO ROTTA: DROP MOSCIO' : 'DROP MOSCIO...', why || 'la sequenza non era completa', '#ff8a1f', 2.5, true);
    else if (res === 'OK') this.banner('DROP FUORI TEMPO', 'sequenza giusta, SPAZIO fuori tempo', '#ffe23d', 2.5, true);
    else this.banner(res === 'PERFECT' ? 'DROP PERFETTO!!' : 'DROP!', `x${r.frenzyMult} DANNI PER 2 BATTUTE`, '#ffe23d', 2.5, true);
  }

  private startFillQte() {
    // due battute per leggere e digitare 3 tasti
    const t = this.tr.barStart(this.bar + 2);
    this.qte = { kind: 'fill', stage: 'input', seq: this.makeSeq(3), idx: 0, target: t, targetBar: this.bar + 2, start: this.now, result: '', resultT: 0, pressed: false, wrongT: 0 };
    if (!this.docked) this.banner('DRUM FILL! TORNA ALLA CONSOLE', 'WASD per la sequenza, SPAZIO sul primo beat', '#ffe23d', 2);
  }

  private updateQte(dt: number) {
    const q = this.qte;
    if (!q) return;
    if (q.stage === 'input') {
      q.wrongT = Math.max(0, q.wrongT - dt);
      if (this.now > q.target + GOOD_WIN) this.qteResolve(q.idx >= q.seq.length ? 'OK' : 'MISS');
    } else if (q.stage === 'result') {
      q.resultT += dt;
      if (q.resultT > 1.2) this.qte = null;
    }
  }

  addHype(n: number) {
    const before = this.dropReady;
    this.run.hype = Math.min(this.run.hypeMax, this.run.hype + n);
    if (!before && this.dropReady) this.banner('DROP PRONTO!', 'SPAZIO alla console per il build-up', '#ffe23d', 3);
  }

  // ================================================================ eventi musicali
  private handleStep(ev: StepEvent) {
    if (ev.section !== this.section) {
      this.section = ev.section;
      this.sectionFlash = 1;
    }
    this.bar = ev.bar;
    this.sib = ev.sib;
    this.stepDur = ev.stepDur;
    if (ev.applied) {
      this.live = ev.applied;
      this.recomputeMix();
      this.applyFlash = 1;
      this.eng.sfxApply();
    }
    if (ev.sib % 4 === 0) {
      this.lastBeatTime = ev.time;
      this.beatFlash = 1;
      this.onBeat(ev);
    }
    if (ev.sib === 0) {
      this.lastBarTime = ev.time;
      this.onBar(ev);
    }
    // anelli di batteria (dal centro)
    for (const h of ev.hits) {
      const delay = h.time - ev.time;
      if (delay > 0.001) this.timed.push({ time: h.time, fn: () => this.spawnRing(h.inst, h.mult, h.fill) });
      else this.spawnRing(h.inst, h.mult, h.fill);
    }
    if (ev.gateOn) this.punch(ev.gatePeriod > 0 ? ev.gatePeriod : ev.stepDur * 16);
    for (const pk of ev.lfoPeaks) this.timed.push({ time: pk, fn: () => this.lfoHit() });
    if (ev.arp) this.fireBolt(ev.arp.note);
    if (ev.keytar) this.fireKeytar();
    if (ev.buildBar === 0 && ev.sib === 0) {
      this.qte = { kind: 'drop', stage: 'input', seq: this.makeSeq(4), idx: 0, target: ev.time + ev.stepDur * 32, targetBar: ev.bar + 2, start: this.now, result: '', resultT: 0, pressed: false, wrongT: 0 };
      this.banner('BUILD-UP!', 'digita la sequenza, poi SPAZIO sul DROP', '#ffe23d', 2);
    }
    if (ev.dropDownbeat) {
      this.world.shake(0.3);
    }
  }

  private onBeat(ev: StepEvent) {
    for (const s of this.speakers) s.pump = 1;
    this.consoleVis.pump = 1;
    // danni alla console da chi la sta attaccando
    if (this.phase === 'playing') {
      let dmg = 0;
      for (const e of this.enemies) if (e.attacking && e.stunT <= 0 && e.def.target === 'console' && !e.def.boss) dmg += e.def.dmg;
      if (dmg > 0) {
        this.run.consoleHp -= dmg;
        this.eng.sfxConsoleHit();
        this.world.shake(0.08);
        this.texts.push({ x: rand(-1, 1), y: 2.2, z: 0.3, text: `-${dmg}`, color: '#ff3b3b', t: 0, dur: 0.9 });
        if (this.run.consoleHp <= 0) {
          this.run.consoleHp = 0;
          this.gameOver();
        }
      }
      // teletrasporto dei glitch ogni 2 beat
      if ((ev.sib / 4) % 2 === 0) {
        for (const e of this.enemies) {
          if (e.def.kind !== 'glitch' || e.stunT > 0 || e.spawnT < 0.5) continue;
          const [tx, tz] = this.enemyTarget(e);
          const dx = tx - e.x;
          const dz = tz - e.z;
          const d = Math.hypot(dx, dz) || 1;
          const jump = Math.min(1.7, Math.max(0, d - 0.8));
          this.world.burst(e.x, 0.4, e.z, WAVE_COLOR.square, 6, 2, 2, 0.3, 0);
          e.x += (dx / d) * jump;
          e.z += (dz / d) * jump;
        }
      }
    }
  }

  private onBar(ev: StepEvent) {
    const bar = ev.bar;
    // urlo di feedback dei boss arrivati vicino alla console
    if (this.phase === 'playing') {
      for (const e of this.enemies) {
        if (!e.def.boss || !e.attacking || e.stunT > 0) continue;
        this.run.consoleHp -= e.def.dmg;
        const ring = this.world.ring(e.x, e.z, '#ff2e4d');
        this.rings.push({ x: e.x, z: e.z, r: 0.5, speed: 9, range: Math.hypot(e.x, e.z) + 1, thick: 0.9, dmg: 0, knock: 0, slow: 0, hit: new Set(), mesh: ring, big: true });
        this.world.shake(0.35);
        this.eng.sfxConsoleHit();
        this.texts.push({ x: rand(-1, 1), y: 2.4, z: 0.3, text: `-${e.def.dmg}`, color: '#ff3b3b', t: 0, dur: 1.1 });
        if (this.run.consoleHp <= 0) {
          this.run.consoleHp = 0;
          this.gameOver();
          return;
        }
      }
    }
    // ondata
    if (this.waveActive && this.waveDefCur) {
      const rel = bar - this.waveStartBar;
      if (rel === 0 && this.introQueue.length) {
        /* le schede compaiono in update */
      }
      const groups = this.waveDefCur.groups;
      let last = 0;
      for (const g of groups) {
        last = Math.max(last, g.bar);
        if (g.bar === rel) this.queueGroup(g.kind, g.count, g.side, g.spread, ev.time, ev.stepDur * 4);
      }
      if (rel > last) this.spawnsDone = true;
    }
    // boss: cambio debolezza
    for (const e of this.enemies) {
      if (!e.def.boss || !e.def.cycleBars) continue;
      const age = bar - e.spawnBar;
      const cyc = e.def.cycleBars;
      if (age > 0 && age % cyc === 0) {
        e.weak = e.nextWeak;
        this.banner(`${e.def.name}: ORA DEBOLE A ${WAVE_NAME[e.weak]}`, undefined, WAVE_COLOR[e.weak], 1.8);
        this.world.burst(e.x, 1.5, e.z, WAVE_COLOR[e.weak], 40, 5, 3, 0.8, 2);
      }
      if ((age + 1) % cyc === 0) {
        const opts = (['sine', 'square', 'saw', 'tri'] as Wave[]).filter((w) => w !== e.weak);
        e.nextWeak = pick(opts);
      }
      if (age > 0 && age % 4 === 2 && this.phase === 'playing') {
        const kind: EnemyKind = e.def.kind === 'larsen' ? 'glitch' : 'hum';
        for (let i = 0; i < 2; i++) this.spawnEnemy(kind, e.x + rand(-1.5, 1.5), e.z + rand(-0.5, 1.5));
      }
    }
    // KO
    if (this.koUntilBar === bar) {
      this.px = BOOTH_POS.x;
      this.pz = BOOTH_POS.z;
      this.run.playerHp = this.run.playerMax;
      this.pInv = 2;
      this.banner('DI NUOVO IN PIEDI!', undefined, '#a6ff3d', 1.5);
    }
    // loot scaduto
    for (const l of this.loot) if (bar - l.bornBar >= LOOT_LIFE_BARS) l.t = -1;
    // drum fill casuale
    if (this.phase === 'playing' && this.waveActive && bar >= this.nextFillBar && !this.qte && this.tr.buildBar < 0 && !this.tr.dropRequested && this.enemies.length > 0) {
      this.startFillQte();
      this.nextFillBar = bar + 10 + Math.floor(rand(0, 8));
    }
  }

  // ================================================================ spawn
  private spawnPos(side: Side, i: number): [number, number] {
    const m = 1.2;
    let s = side;
    if (s === 'any') s = pick<Side>(['N', 'S', 'E', 'W']);
    if (s === 'all') s = (['N', 'E', 'S', 'W'] as Side[])[i % 4];
    switch (s) {
      case 'N':
        return [rand(-ARENA.halfW + 2, ARENA.halfW - 2), -ARENA.halfH + m];
      case 'S':
        return [rand(-ARENA.halfW + 2, ARENA.halfW - 2), ARENA.halfH - m];
      case 'E':
        return [ARENA.halfW - m, rand(-ARENA.halfH + 2, ARENA.halfH - 2)];
      default:
        return [-ARENA.halfW + m, rand(-ARENA.halfH + 2, ARENA.halfH - 2)];
    }
  }

  private queueGroup(kind: EnemyKind, count: number, side: Side, spread: number, t0: number, beat: number) {
    const anchor = side === 'any' ? pick<Side>(['N', 'S', 'E', 'W']) : side;
    for (let i = 0; i < count; i++) {
      const [x, z] = this.spawnPos(anchor, i);
      this.pendingSpawns.push({ time: t0 + i * spread * beat, kind, x, z });
    }
  }

  spawnEnemy(kind: EnemyKind, x: number, z: number) {
    const def = ENEMIES[kind];
    const A = art();
    let frame: HTMLCanvasElement;
    if (kind === 'feedback' || kind === 'larsen') frame = A.bosses[kind].sine.frames[0];
    else frame = A.enemies[kind].right.frames[0];
    const sprite = new WSprite(this.world, frame, Math.max(0.9, def.radius * 2.2));
    const e = new Enemy(def, clamp(x, -ARENA.halfW + 0.6, ARENA.halfW - 0.6), clamp(z, -ARENA.halfH + 0.6, ARENA.halfH - 0.6), def.boss ? bossHpScale(this.run.wave) : hpScale(this.run.wave), sprite, this.bar);
    sprite.setPos(e.x, e.z);
    this.enemies.push(e);
    this.world.burst(e.x, 0.3, e.z, def.weak === 'cycle' ? '#ffffff' : WAVE_COLOR[def.weak], def.boss ? 40 : 10, 3, 2, 0.5, 3);
    if (def.boss) {
      this.world.shake(0.5);
      this.eng.sfxUpgrade();
    }
    return e;
  }

  // ================================================================ combattimento
  private oscs(p: Patch): { wave: Wave; level: number }[] {
    const o = [{ wave: p.osc1.wave, level: p.osc1.level }];
    if (p.osc2.on && this.run.has('osc2')) o.push({ wave: p.osc2.wave, level: p.osc2.level });
    return o;
  }

  private typeMult(w: Wave, e: Enemy) {
    return e.weak === w ? WEAK_MULT : OTHER_MULT;
  }
  private armor(w: Wave | null, e: Enemy) {
    if (e.def.armor <= 0) return 1;
    if (w === 'saw') return 1.1;
    return 1 - e.def.armor;
  }

  /** spinta all'indietro: scalata dalla manopola PUSH e divisa per la massa del nemico */
  knock(e: Enemy, dx: number, dz: number, amount: number, ignorePush = false) {
    if (e.def.boss) return;
    const k = (amount * (ignorePush ? 1 : pushKnockMult(this.live.filter.push))) / e.def.mass;
    e.kx += dx * k;
    e.kz += dz * k;
    const m = Math.hypot(e.kx, e.kz);
    if (m > 7) {
      e.kx *= 7 / m;
      e.kz *= 7 / m;
    }
  }

  /** moltiplicatore globale (limiter, frenzy, nastro d'oro, PUSH) */
  private globalMult() {
    let m = this.mix.gain * pushDamageMult(this.live.filter.push);
    if (this.bar < this.run.frenzyUntil) m *= this.run.frenzyMult;
    if (this.bar < this.run.tapeUntil) m *= 2;
    return m;
  }

  auraRadius(p: Patch = this.live): number {
    const sp = speakerStats(this.run.speakerLevel);
    let r = AURA_BASE_RADIUS * cutoffRadiusMult(p.filter.cutoff) * sp.auraRadius;
    if (this.oscs(p).some((o) => o.wave === 'sine' && o.level > 0.05)) r *= 1.1;
    return r;
  }
  private lfoValue(): number {
    const p = this.live;
    if (!p.lfo.on || !this.run.has('lfo')) return 0;
    const cyc = LFO_STEPS[p.lfo.rate] * this.stepDur;
    return Math.sin(((this.now - this.eng.voice.lfoStart) / cyc) * Math.PI * 2);
  }
  currentRadius(): number {
    const p = this.live;
    let r = this.auraRadius(p);
    if (p.lfo.on && this.run.has('lfo') && p.lfo.target === 'cut') r *= 1 + 0.4 * p.lfo.depth * this.lfoValue();
    return r;
  }

  /** LFO su PAN: angolo del fascio adesso, o null se l'aura e piena */
  coneDir(): number | null {
    const p = this.live;
    if (!p.lfo.on || p.lfo.target !== 'pan' || !this.run.has('lfo')) return null;
    const cyc = LFO_STEPS[p.lfo.rate] * this.stepDur;
    return ((this.now - this.eng.voice.lfoStart) / cyc) * Math.PI * 2;
  }
  /** moltiplicatore del fascio per un nemico: concentrato dentro il cono, quasi nullo fuori */
  coneFactor(e: Enemy): number {
    const dir = this.coneDir();
    if (dir === null) return 1;
    const half = panConeHalf(this.live.lfo.depth);
    const ang = Math.atan2(e.z - 0.2, e.x);
    let da = Math.abs(((ang - dir) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI);
    if (e.def.boss) da = Math.max(0, da - 0.35); // i boss sono grossi
    return da <= half ? panConeGain(this.live.lfo.depth) : 0.1;
  }

  private oscDamageFactor(e: Enemy, p: Patch) {
    let s = 0;
    let matched = false;
    for (const o of this.oscs(p)) {
      const tm = this.typeMult(o.wave, e);
      if (tm > 1) matched = true;
      s += o.level * tm * this.armor(o.wave, e);
    }
    return { s, matched };
  }

  private updateAura(dt: number) {
    const p = this.live;
    const env = this.tr.envLevel(this.now);
    const R = this.currentRadius();
    const dmgMul = cutoffDamageMult(p.filter.cutoff) * this.globalMult() * this.run.auraMult;
    const seg = this.tr.segmentAt(this.now);
    const swell = p.env.a > 0.5 && seg && this.now - seg.tOn < seg.A ? (p.env.a - 0.5) * 2 : 0;
    this.pullVis = lerp(this.pullVis, swell, 0.2);
    const triLevel = this.oscs(p).filter((o) => o.wave === 'tri').reduce((a, o) => a + o.level, 0);
    const reso = this.run.has('reso') ? p.filter.reso : 0;
    for (const e of this.enemies) {
      e.auraSlow = 0;
      const d = Math.hypot(e.x, e.z - 0.2);
      if (d > R + e.def.radius) continue;
      const { s, matched } = this.oscDamageFactor(e, p);
      const cone = this.coneFactor(e);
      let dps = AURA_DPS * env * s * dmgMul * cone;
      if (reso > 0 && d > R * 0.8) dps += RESO_DPS * reso * env * dmgMul * cone;
      if (dps > 0) this.damage(e, dps * dt, matched ? WAVE_COLOR[p.osc1.wave] : null, true);
      if (matched) e.matchedT = 0.3;
      if (triLevel > 0) e.auraSlow = Math.min(0.5, 0.3 * triLevel * env);
      if (swell > 0 && !e.def.boss && d > 1.2) {
        const pull = 1.8 * swell * dt;
        e.x -= (e.x / d) * pull;
        e.z -= ((e.z - 0.2) / d) * pull;
      }
    }
  }

  private punch(periodSec: number) {
    const p = this.live;
    const a = p.env.a;
    if (a >= 0.3) return;
    const strength = 1 - a / 0.3;
    const R = this.currentRadius();
    const sq = this.oscs(p).some((o) => o.wave === 'square') ? 1.5 : 1;
    const dmgMul = cutoffDamageMult(p.filter.cutoff) * this.globalMult() * this.run.auraMult;
    const base = PUNCH_DPS * Math.min(periodSec, this.stepDur * 16) * strength * sq * dmgMul;
    this.punchVis = 1;
    for (const e of this.enemies) {
      const d = Math.hypot(e.x, e.z - 0.2);
      if (d > R + e.def.radius) continue;
      const { s, matched } = this.oscDamageFactor(e, p);
      const cone = this.coneFactor(e);
      if (cone < 0.5) continue;
      this.damage(e, base * s * cone, matched ? WAVE_COLOR[p.osc1.wave] : null);
      if (!e.def.boss) {
        const k = 0.55 * strength * sq;
        this.knock(e, e.x / (d || 1), (e.z - 0.2) / (d || 1), k * 6);
      }
    }
  }

  private lfoHit() {
    const p = this.live;
    if (!p.lfo.on || p.lfo.target !== 'amp' || !this.run.has('lfo')) return;
    const R = this.currentRadius();
    const cyc = LFO_STEPS[p.lfo.rate] * this.stepDur;
    const dmgMul = cutoffDamageMult(p.filter.cutoff) * this.globalMult() * this.run.auraMult;
    const base = PUNCH_DPS * cyc * p.lfo.depth * 0.9 * dmgMul;
    this.punchVis = Math.max(this.punchVis, 0.6 * p.lfo.depth);
    for (const e of this.enemies) {
      const d = Math.hypot(e.x, e.z - 0.2);
      if (d > R + e.def.radius) continue;
      const { s, matched } = this.oscDamageFactor(e, p);
      this.damage(e, base * s, matched ? WAVE_COLOR[p.osc1.wave] : null);
      if (!e.def.boss) {
        this.knock(e, e.x / (d || 1), (e.z - 0.2) / (d || 1), 1.5 * p.lfo.depth);
      }
    }
  }

  private spawnRing(inst: DrumInst, mult: number, fill: boolean) {
    if (this.phase === 'gameover' || this.phase === 'title') return;
    const st = RING[inst];
    const p = this.live;
    const genre = GENRES[p.genre];
    const sp = speakerStats(this.run.speakerLevel);
    const loop = LOOP_BY_ID[currentLoopId(p)];
    const bonus = loop ? loop.bonus : {};
    let range = st.range * genre.ringRangeMult * sp.ringRange;
    if ((inst === 'snare' || inst === 'gsnare' || inst === 'clap') && bonus.snareRange) range *= bonus.snareRange;
    if (fill) range *= 1.2;
    let knock = st.knock;
    if (inst === 'kick' && bonus.kickKnock) knock *= bonus.kickKnock;
    const dmg = st.dmg * mult * genre.ringDmgMult * sp.ringDmg * this.run.drumMult * (p.drums.level / 0.6) * this.globalMult();
    const mesh = this.world.ring(0, 0.2, fill ? '#ffffff' : st.color);
    this.rings.push({
      x: 0,
      z: 0.2,
      r: 0.3,
      speed: st.speed * (bonus.ringSpeed ?? 1),
      range,
      thick: st.thick * (fill ? 1.4 : 1),
      dmg,
      knock,
      slow: bonus.slow ?? 0,
      hit: new Set(),
      mesh,
      big: fill,
    });
    if (inst === 'kick' || inst === 'sub808' || inst === 'gsnare') {
      for (const s of this.speakers) s.pump = 1;
      if (inst === 'sub808') this.world.shake(0.05);
    }
  }

  private updateRings(dt: number) {
    let n = 0;
    for (const r of this.rings) {
      r.r += r.speed * dt;
      const alpha = clamp(1 - r.r / r.range, 0, 1);
      this.world.updateRing(r.mesh, r.r, r.thick, Math.min(1, alpha * 1.6));
      if (r.dmg > 0) {
        for (const e of this.enemies) {
          if (r.hit.has(e)) continue;
          const d = Math.hypot(e.x - r.x, e.z - r.z);
          if (Math.abs(d - r.r) < r.thick * 0.5 + e.def.radius) {
            r.hit.add(e);
            // l'onda perde energia mentre si allarga
            const falloff = 1 - 0.55 * clamp(r.r / r.range, 0, 1);
            this.damage(e, r.dmg * falloff * this.armor(null, e), null);
            if (r.knock > 0 && !e.def.boss) {
              this.knock(e, (e.x - r.x) / (d || 1), (e.z - r.z) / (d || 1), r.knock * 7);
            }
            if (r.slow > 0) {
              e.slowAmt = r.slow;
              e.slowT = this.stepDur * 4;
            }
          }
        }
      }
      if (r.r >= r.range) this.world.releaseRing(r.mesh);
      else this.rings[n++] = r;
    }
    this.rings.length = n;
  }

  private fireBolt(note: number) {
    if (!this.run.has('arp')) return;
    const p = this.live;
    let best: Enemy | null = null;
    let bd = 12 * 12;
    for (const e of this.enemies) {
      const d = dist2(e.x, e.z, 0, 0);
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    if (!best) return;
    const speed = 9 + note * 1.6;
    const dmg = ARP_DMG * p.arp.level * (1.3 - note * 0.07) * this.globalMult() * this.run.auraMult;
    const a = Math.atan2(best.z, best.x) + rand(-0.6, 0.6);
    this.bolts.push({ x: 0, y: 1.3, z: 0.3, vx: Math.cos(a) * speed, vz: Math.sin(a) * speed, target: best, speed, dmg, wave: p.arp.wave, life: 2.5 });
  }

  private updateBolts(dt: number) {
    let n = 0;
    for (const b of this.bolts) {
      b.life -= dt;
      if (b.target && b.target.dead) b.target = null;
      if (!b.target) {
        let bd = 8 * 8;
        for (const e of this.enemies) {
          const d = dist2(e.x, e.z, b.x, b.z);
          if (d < bd) {
            bd = d;
            b.target = e;
          }
        }
      }
      if (b.target) {
        const dx = b.target.x - b.x;
        const dz = b.target.z - b.z;
        const d = Math.hypot(dx, dz) || 1;
        const turn = 1 - Math.pow(0.0005, dt);
        b.vx = lerp(b.vx, (dx / d) * b.speed, turn);
        b.vz = lerp(b.vz, (dz / d) * b.speed, turn);
        if (d < b.target.def.radius + 0.3) {
          const e = b.target;
          this.damage(e, b.dmg * this.typeMult(b.wave, e) * this.armor(b.wave, e), WAVE_COLOR[b.wave]);
          this.world.burst(b.x, b.y, b.z, WAVE_COLOR[b.wave], 5, 2, 2, 0.25, 2);
          continue;
        }
      }
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      b.y = lerp(b.y, 0.5, 1 - Math.pow(0.05, dt));
      this.world.spark(b.x, b.y, b.z, 0, 0, 0, WAVE_COLOR[b.wave], 0.18, 2);
      if (b.life > 0) this.bolts[n++] = b;
    }
    this.bolts.length = n;
  }

  // ================================================================ poteri
  hasPower(id: PowerId) {
    return this.run.has('pow_' + id);
  }
  powerLeft(id: PowerId) {
    return Math.max(0, this.powerReady[id] - this.bar);
  }

  usePower(id: PowerId) {
    const def = POWER_BY_ID[id];
    if (!this.hasPower(id)) {
      this.banner(`${def.name} NON ANCORA SBLOCCATO`, 'si compra nel negozio', '#9aa0b4', 1.6);
      return this.eng.sfxDeny();
    }
    if (this.isKO || this.world.cine) return this.eng.sfxDeny();
    if (def.atConsole && !this.docked) {
      this.banner(`${def.name} SI USA ALLA CONSOLE`, undefined, '#ff8a1f', 1.6);
      return this.eng.sfxDeny();
    }
    const left = this.powerLeft(id);
    if (left > 0) {
      this.banner(`${def.name} PRONTO TRA ${left} BATTUT${left === 1 ? 'A' : 'E'}`, undefined, '#9aa0b4', 1.2);
      return this.eng.sfxDeny();
    }
    this.powerReady[id] = this.bar + def.cooldownBars;
    this.markHint('powers');
    const barSec = this.stepDur * 16;
    if (id === 'tapestop') {
      for (const e of this.enemies) e.stunT = Math.max(e.stunT, barSec);
      this.eng.sfxTapeStop(barSec);
      this.flashScreen = Math.max(this.flashScreen, 0.25);
      this.banner('TAPE STOP!', 'nemici congelati per una battuta', def.color, 1.8, true);
      for (const e of this.enemies) this.world.burst(e.x, 0.6, e.z, '#bff8ff', 4, 1.5, 2, 0.6, -1);
    } else if (id === 'scratch') {
      const R = 3.8;
      for (const e of this.enemies) {
        const d = Math.hypot(e.x - this.px, e.z - this.pz);
        if (d > R + e.def.radius) continue;
        this.damage(e, 22 * this.globalMult() * (1 - e.def.armor * 0.5), def.color);
        this.knock(e, (e.x - this.px) / (d || 1), (e.z - this.pz) / (d || 1), 10, true);
        e.stunT = Math.max(e.stunT, 0.3);
      }
      for (let i = 0; i < 2; i++) {
        const ring = this.world.ring(this.px, this.pz, i ? '#ffffff' : def.color);
        this.rings.push({ x: this.px, z: this.pz, r: 0.3 + i * 0.4, speed: 14, range: R, thick: 0.8, dmg: 0, knock: 0, slow: 0, hit: new Set(), mesh: ring, big: true });
      }
      this.world.burst(this.px, 0.7, this.pz, def.color, 24, 6, 2, 0.4, 3);
      this.world.shake(0.3);
      this.eng.sfxScratch();
    } else {
      const R = 8;
      for (const e of this.enemies) {
        const d = Math.hypot(e.x, e.z - 0.2) || 1;
        if (d > R + e.def.radius) continue;
        const dx = e.x / d;
        const dz = (e.z - 0.2) / d;
        if (e.def.boss) {
          e.x += dx * 2.5;
          e.z += dz * 2.5;
        } else {
          this.knock(e, dx, dz, 15, true);
          e.stunT = Math.max(e.stunT, 0.6);
        }
      }
      this.run.consoleHp = Math.min(this.run.consoleMax, this.run.consoleHp + 12);
      for (let i = 0; i < 3; i++) {
        const ring = this.world.ring(0, 0.2, i % 2 ? '#ffffff' : def.color);
        this.rings.push({ x: 0, z: 0.2, r: 0.3 + i * 0.7, speed: 16, range: R + 2, thick: 1.2, dmg: 0, knock: 0, slow: 0, hit: new Set(), mesh: ring, big: true });
      }
      this.world.shake(0.6);
      this.flashScreen = Math.max(this.flashScreen, 0.35);
      this.texts.push({ x: 0, y: 2.4, z: 0.3, text: '+12', color: '#3fd65a', t: 0, dur: 1.2 });
      this.banner('REWIND! PULL UP!', 'tutti indietro', def.color, 2, true);
      this.eng.sfxRewind();
    }
  }

  // ================================================================ keytar
  canKeytar() {
    return (this.phase === 'playing' || this.phase === 'intermission') && !this.isKO && !this.synthOpen && !this.shopOpen && !this.world.cine && !this.paused && !this.uiBlock;
  }

  private fireKeytar() {
    if (!this.canKeytar()) return;
    const dx = this.aimX - this.px;
    const dz = this.aimZ - this.pz;
    const d = Math.hypot(dx, dz) || 1;
    const wave = this.live.osc1.wave;
    const ox = this.px + (dx / d) * 0.45;
    const oz = this.pz + (dz / d) * 0.45;
    this.shots.push({
      x: ox,
      y: 0.55,
      z: oz,
      vx: (dx / d) * KEYTAR_SPEED,
      vz: (dz / d) * KEYTAR_SPEED,
      life: KEYTAR_RANGE / KEYTAR_SPEED,
      dmg: KEYTAR_DMG * this.globalMult() * this.run.auraMult,
      wave,
    });
    this.keytarT = 0.9;
    this.markHint('keytar');
    this.world.burst(ox, 0.55, oz, WAVE_COLOR[wave], 4, 2.5, 2, 0.18, 0);
  }

  private updateShots(dt: number) {
    let n = 0;
    for (const sh of this.shots) {
      sh.life -= dt;
      sh.x += sh.vx * dt;
      sh.z += sh.vz * dt;
      let hit: Enemy | null = null;
      for (const e of this.enemies) {
        if (Math.hypot(e.x - sh.x, e.z - sh.z) < e.def.radius + 0.28) {
          hit = e;
          break;
        }
      }
      const col = WAVE_COLOR[sh.wave];
      if (hit) {
        this.damage(hit, sh.dmg * this.typeMult(sh.wave, hit) * this.armor(sh.wave, hit), col);
        this.world.burst(sh.x, sh.y, sh.z, col, 6, 3, 2, 0.25, 2);
        continue;
      }
      this.world.spark(sh.x, sh.y, sh.z, 0, 0, 0, col, 0.14, 3);
      this.world.spark(sh.x - sh.vx * 0.02, sh.y, sh.z - sh.vz * 0.02, 0, 0, 0, '#ffffff', 0.08, 2);
      if (sh.life > 0 && Math.abs(sh.x) < ARENA.halfW && Math.abs(sh.z) < ARENA.halfH) this.shots[n++] = sh;
    }
    this.shots.length = n;
  }

  damage(e: Enemy, amount: number, color: string | null, continuous = false) {
    if (e.dead || amount <= 0) return;
    e.hp -= amount;
    e.recentDmg += amount;
    if (!continuous || e.flash <= 0) e.flash = continuous ? 0.04 : 0.09;
    if (color && !continuous) this.world.burst(e.x, 0.5, e.z, color, 3, 2, 2, 0.25, 3);
    if (e.hp <= 0) this.kill(e);
  }

  private kill(e: Enemy) {
    e.dead = true;
    const def = e.def;
    this.run.kills++;
    this.addHype(def.hype);
    const col = def.weak === 'cycle' ? WAVE_COLOR[e.weak] : WAVE_COLOR[def.weak];
    this.world.burst(e.x, 0.5, e.z, col, def.boss ? 120 : 16, def.boss ? 9 : 4, def.boss ? 3 : 2, def.boss ? 1.2 : 0.55, 5);
    this.world.burst(e.x, 0.5, e.z, '#ffffff', def.boss ? 40 : 5, 3, 1, 0.4, 2);
    this.eng.sfxKill(def.boss || def.kind === 'wobbler');
    for (let i = 0; i < def.vinyl; i++) this.dropLoot('vinyl', e.x + rand(-0.3, 0.3), e.z + rand(-0.3, 0.3), 1);
    if (def.boss) {
      this.world.shake(1);
      this.flashScreen = 0.5;
      for (let i = 0; i < 3; i++) this.dropLoot('battery', e.x + rand(-1, 1), e.z + rand(-1, 1), 1);
      this.banner(`${def.name} SCONFITTO!`, undefined, '#a6ff3d', 3, true);
    } else {
      const r = Math.random();
      if (r < 0.03) this.dropLoot('battery', e.x, e.z, 1);
      else if (r < 0.055) this.dropLoot('heart', e.x, e.z, 1);
      else if (r < 0.075) this.dropLoot('tape', e.x, e.z, 1);
      else if (r < 0.1) this.dropLoot('hype', e.x, e.z, 1);
    }
    if (def.kind === 'wobbler') {
      for (let i = 0; i < 2; i++) {
        const m = this.spawnEnemy('mini', e.x + rand(-0.6, 0.6), e.z + rand(-0.6, 0.6));
        m.kx = rand(-3, 3);
        m.kz = rand(-3, 3);
      }
    }
  }

  private dropLoot(kind: LootKind, x: number, z: number, value: number) {
    const A = art();
    const frame = kind === 'vinyl' ? A.vinyl[0] : kind === 'battery' ? A.battery : kind === 'heart' ? A.heart : kind === 'tape' ? A.tape : A.hype;
    const sprite = new WSprite(this.world, frame, 0.5);
    sprite.sortBias = -0.05;
    this.loot.push({ kind, x, z, y: 0.3, vy: rand(2, 4), value, sprite, bornBar: this.bar, t: 0, magnet: false });
  }

  private updateLoot(dt: number) {
    const mag = 1.4 + this.run.magnet * 1.3;
    let n = 0;
    for (const l of this.loot) {
      if (l.t < 0) {
        l.sprite.dispose();
        continue;
      }
      l.t += dt;
      l.vy -= 14 * dt;
      l.y += l.vy * dt;
      if (l.y < 0) {
        l.y = 0;
        l.vy = Math.abs(l.vy) > 1 ? -l.vy * 0.4 : 0;
      }
      const d = Math.hypot(this.px - l.x, this.pz - l.z);
      if (!this.isKO && (d < mag || l.magnet)) {
        l.magnet = true;
        const sp = 9 * dt;
        l.x += ((this.px - l.x) / (d || 1)) * Math.min(d, sp);
        l.z += ((this.pz - l.z) / (d || 1)) * Math.min(d, sp);
      }
      if (!this.isKO && d < 0.45) {
        this.collect(l);
        l.sprite.dispose();
        continue;
      }
      if (l.kind === 'vinyl') l.sprite.setFrame(art().vinyl[Math.abs(Math.floor(l.t * 10)) % 4]);
      const age = this.bar - l.bornBar;
      l.sprite.visible = !(age >= LOOT_LIFE_BARS - 1 && Math.floor(l.t * 10) % 2 === 0);
      l.sprite.setPos(l.x, l.z, l.y + Math.sin(l.t * 5) * 0.05);
      this.loot[n++] = l;
    }
    this.loot.length = n;
  }

  private collect(l: Loot) {
    const r = this.run;
    switch (l.kind) {
      case 'vinyl':
        r.vinyl += l.value;
        r.vinylTotal += l.value;
        this.eng.sfxPickup();
        break;
      case 'battery':
        r.consoleHp = Math.min(r.consoleMax, r.consoleHp + 15);
        this.eng.sfxPowerup();
        this.texts.push({ x: this.px, y: 1.8, z: this.pz, text: '+15 CONSOLE', color: '#3fd65a', t: 0, dur: 1.2 });
        break;
      case 'heart':
        r.playerHp = Math.min(r.playerMax, r.playerHp + 1);
        this.eng.sfxPowerup();
        this.texts.push({ x: this.px, y: 1.8, z: this.pz, text: '+1 ♥', color: '#ff2e4d', t: 0, dur: 1.2 });
        break;
      case 'tape':
        r.tapeUntil = this.bar + 4;
        this.eng.sfxPowerup();
        this.banner('NASTRO D\'ORO!', 'DANNI x2 PER 4 BATTUTE', '#ffe066', 2);
        break;
      case 'hype':
        this.addHype(8);
        this.eng.sfxPowerup();
        this.texts.push({ x: this.px, y: 1.8, z: this.pz, text: '+HYPE', color: '#ffe23d', t: 0, dur: 1.2 });
        break;
    }
  }

  // ================================================================ nemici
  private enemyTarget(e: Enemy): [number, number] {
    if (e.def.target === 'player' && !this.isKO) return [this.px, this.pz];
    return [0, 0.1];
  }

  private updateEnemies(dt: number) {
    const A = art();
    const beatPhase = clamp((this.now - this.lastBeatTime) / (this.stepDur * 4), 0, 1);
    // gli HUM scattano sul controtempo: non si scontrano col punch che arriva sul beat
    const off = 1 - Math.abs(2 * beatPhase - 1);
    const lunge = 0.45 + 1.1 * off * off;
    const list = this.enemies;
    // separazione
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const min = (a.def.radius + b.def.radius) * 0.9;
        const d2 = dx * dx + dz * dz;
        if (d2 < min * min && d2 > 1e-6) {
          const d = Math.sqrt(d2);
          const push = ((min - d) / d) * 0.5;
          const wa = a.def.boss ? 0.1 : 1;
          const wb = b.def.boss ? 0.1 : 1;
          a.x -= dx * push * wa;
          a.z -= dz * push * wa;
          b.x += dx * push * wb;
          b.z += dz * push * wb;
        }
      }
    }
    let n = 0;
    for (const e of list) {
      if (e.dead) {
        e.sprite.dispose();
        continue;
      }
      e.spawnT += dt;
      e.flash -= dt;
      e.stunT -= dt;
      if (e.slowT > 0) e.slowT -= dt;
      e.matchedT -= dt;
      // movimento
      const [tx, tz] = this.enemyTarget(e);
      const dx = tx - e.x;
      const dz = tz - e.z;
      const d = Math.hypot(dx, dz) || 1;
      let speed = e.def.speed;
      if (e.def.kind === 'hum' || e.def.kind === 'mini') speed *= lunge;
      speed *= 1 - Math.min(0.8, (e.slowT > 0 ? e.slowAmt : 0) + e.auraSlow);
      if (e.stunT > 0) speed = 0;
      // contatto
      e.attacking = false;
      if (e.def.boss) {
        // i boss si fermano sul bordo dell'aura e urlano una volta per battuta
        if (Math.hypot(e.x, e.z - 0.1) < BOSS_RANGE) {
          e.attacking = true;
          speed = 0;
        }
      } else if (e.def.target === 'console' || this.isKO) {
        const r = e.def.radius + 0.25;
        if (e.x > CONSOLE_BOX.x0 - r && e.x < CONSOLE_BOX.x1 + r && e.z > CONSOLE_BOX.z0 - r && e.z < CONSOLE_BOX.z1 + r) {
          e.attacking = true;
          speed = 0;
        }
      } else if (d < e.def.radius + 0.4 && e.stunT <= 0) {
        this.hurtPlayer(e);
      }
      let mx = (dx / d) * speed;
      let mz = (dz / d) * speed;
      if (e.def.kind === 'wobbler' || e.def.kind === 'mini') {
        const w = Math.sin(this.now * 3 + e.frameT) * 0.6;
        mx += (-dz / d) * w * speed;
        mz += (dx / d) * w * speed;
      }
      if (e.spawnT < 0.4) {
        mx = 0;
        mz = 0;
      }
      e.x += (mx + e.kx) * dt;
      e.z += (mz + e.kz) * dt;
      const damp = Math.pow(0.02, dt);
      e.kx *= damp;
      e.kz *= damp;
      e.x = clamp(e.x, -ARENA.halfW + 0.5, ARENA.halfW - 0.5);
      e.z = clamp(e.z, -ARENA.halfH + 0.5, ARENA.halfH - 0.6);
      if (Math.abs(mx) > 0.05) e.facing = mx > 0 ? 'right' : 'left';
      // animazione
      e.frameT += dt * (e.stunT > 0 ? 2 : 7);
      let anim;
      if (e.def.kind === 'feedback' || e.def.kind === 'larsen') anim = A.bosses[e.def.kind][e.weak];
      else anim = A.enemies[e.def.kind as Exclude<EnemyKind, 'feedback' | 'larsen'>][e.facing];
      const fi = Math.abs(Math.floor(e.frameT)) % anim.frames.length;
      e.sprite.setFrame(e.flash > 0 ? anim.flash[fi] : anim.frames[fi]);
      const sc = e.spawnT < 0.4 ? easeOutCubic(e.spawnT / 0.4) : 1;
      e.sprite.setScale(sc);
      const hop = e.def.kind === 'hum' ? Math.max(0, Math.sin(beatPhase * Math.PI)) * 0.12 * (1 - beatPhase) : 0;
      e.sprite.setPos(e.x, e.z, hop);
      // scintille di "debolezza"
      if (e.matchedT > 0) {
        e.sparkT -= dt;
        if (e.sparkT <= 0) {
          e.sparkT = 0.08;
          const col = WAVE_COLOR[e.weak];
          this.world.spark(e.x + rand(-0.3, 0.3), rand(0.3, 1.0), e.z + rand(-0.2, 0.2), 0, rand(1, 2), 0, col, 0.35, 2);
        }
      }
      list[n++] = e;
    }
    list.length = n;
  }

  private hurtPlayer(e: Enemy) {
    if (this.pInv > 0 || this.isKO) return;
    this.run.playerHp -= e.def.dmg;
    this.pInv = 1.2;
    this.eng.sfxHurt();
    this.world.shake(0.25);
    const d = Math.hypot(this.px - e.x, this.pz - e.z) || 1;
    this.px += ((this.px - e.x) / d) * 0.8;
    this.pz += ((this.pz - e.z) / d) * 0.8;
    e.kx -= ((this.px - e.x) / d) * 5;
    e.kz -= ((this.pz - e.z) / d) * 5;
    this.world.burst(this.px, 0.8, this.pz, '#ff2e4d', 10, 3, 2, 0.4, 5);
    if (this.run.playerHp <= 0) {
      this.run.playerHp = 0;
      this.koUntilBar = this.bar + KO_BARS + 1;
      this.synthOpen = false;
      this.run.consoleHp = Math.max(1, this.run.consoleHp - 8);
      this.banner('K.O.!', `torni alla console tra ${KO_BARS} battute (-8 console)`, '#ff3b3b', 2.5, true);
    }
  }

  // ================================================================ giocatore
  private updatePlayer(dt: number) {
    const A = art();
    this.pInv -= dt;
    let [ax, az] = this.input.axis();
    const qteLock = this.qte && this.qte.stage === 'input' && this.docked;
    if (this.isKO || this.synthOpen || qteLock || this.shopOpen || this.world.cine || this.phase === 'gameover' || this.phase === 'victory') {
      ax = 0;
      az = 0;
    }
    this.keytarT = Math.max(0, this.keytarT - dt);
    const playing = this.keytarT > 0 && this.input.mouseDown;
    const speed = PLAYER_SPEED * this.run.speedMult * (playing ? 0.85 : 1);
    this.pMoving = ax !== 0 || az !== 0;
    if (this.pMoving) this.markHint('move');
    if (this.pMoving) {
      this.px += ax * speed * dt;
      this.pz += az * speed * dt;
      this.pdir = dir8(ax, az);
      this.pFrameT += dt * 9;
    } else this.pFrameT = 0;
    // mentre suona la keytar guarda verso il mirino
    if (playing) {
      this.pdir = dir8(this.aimX - this.px, this.aimZ - this.pz);
    }
    // collisioni
    this.px = clamp(this.px, -ARENA.halfW + 0.5, ARENA.halfW - 0.5);
    this.pz = clamp(this.pz, -ARENA.halfH + 0.5, ARENA.halfH - 0.6);
    const r = 0.3;
    const b = CONSOLE_BOX;
    if (this.px > b.x0 - r && this.px < b.x1 + r && this.pz > b.z0 - r && this.pz < b.z1 + r) {
      const pen = [this.px - (b.x0 - r), b.x1 + r - this.px, this.pz - (b.z0 - r), b.z1 + r - this.pz];
      const m = Math.min(...pen);
      if (m === pen[0]) this.px = b.x0 - r;
      else if (m === pen[1]) this.px = b.x1 + r;
      else if (m === pen[2]) this.pz = b.z0 - r;
      else this.pz = b.z1 + r;
    }
    for (const s of SPEAKER_POS) {
      const dx = this.px - s.x;
      const dz = this.pz - (s.z - 0.1);
      const d = Math.hypot(dx, dz);
      if (d < 0.75 && d > 0) {
        this.px = s.x + (dx / d) * 0.75;
        this.pz = s.z - 0.1 + (dz / d) * 0.75;
      }
    }
    const frames = A.chars[this.charId][this.isKO ? 'down' : this.pdir];
    const fi = this.pMoving ? Math.floor(this.pFrameT) % 4 : 0;
    this.playerSprite.setFrame(frames[fi]);
    const blink = this.pInv > 0 && Math.floor(this.pInv * 12) % 2 === 0;
    this.playerSprite.visible = !blink;
    // quando suona alla console fa headbang sul beat
    const beatPhase = clamp((this.now - this.lastBeatTime) / (this.stepDur * 4), 0, 1);
    const bang = this.docked && !this.pMoving ? Math.pow(1 - beatPhase, 3) * -0.06 : 0;
    this.playerSprite.setPos(this.px, this.pz, this.isKO ? 0 : bang);
    if (this.isKO) this.playerSprite.visible = Math.floor(this.now * 4) % 2 === 0;
    // keytar a tracolla
    const kt = this.keytarSprite;
    kt.visible = this.keytarT > 0 && !this.isKO && this.playerSprite.visible;
    if (kt.visible) {
      const kd = this.pdir;
      kt.setFrame(A.keytar[kd]);
      const ox = kd === 'right' ? 0.32 : kd === 'left' ? -0.32 : kd === 'dr' || kd === 'ur' ? 0.2 : kd === 'dl' || kd === 'ul' ? -0.2 : 0.04;
      const back = kd === 'up' || kd === 'ur' || kd === 'ul';
      kt.sortBias = back ? -0.04 : 0.04;
      const hop = Math.pow(1 - beatPhase, 4) * 0.04;
      kt.setPos(this.px + ox, this.pz + (back ? -0.02 : 0.02), (back ? 0.62 : 0.42) + hop);
    }
  }

  markHint(id: string) {
    if (this.hints.has(id)) return;
    this.hints.add(id);
    storageSet('asr_hints_v1', [...this.hints]);
  }

  /** il suggerimento piu utile adesso, o '' se non serve niente */
  currentHint(): string {
    const h = this.hints;
    if (this.isKO) return 'K.O. · RIPRENDI FIATO...';
    if (this.dropReady && !this.qte) return this.docked ? 'SPAZIO = DROP!' : 'HYPE PIENO: VAI ALLA CONSOLE PER IL DROP';
    if (this.phase === 'intermission' && !this.shopOpen) return 'B = NEGOZIO · INVIO = PROSSIMA ONDATA';
    if (!h.has('move')) return 'WASD = MUOVITI';
    if (this.docked && !h.has('synth')) return 'TAB = APRI IL SYNTH';
    if (!h.has('keytar')) return 'TIENI PREMUTO IL MOUSE = KEYTAR';
    if (this.run.wave >= 2 && this.docked && !h.has('preset')) return 'SHIFT+1-0 SALVA UN PRESET · 1-0 LO CARICA';
    if (this.run.wave >= 2 && !h.has('zoom')) return 'ROTELLA = ZOOM E INCLINAZIONE';
    if (POWERS.some((p) => this.hasPower(p.id)) && !h.has('powers')) return 'Q E R = POTERI';
    return '';
  }

  // ================================================================ casse e console (transizioni)
  private updateGear(dt: number) {
    const beatPhase = clamp((this.now - this.lastBeatTime) / (this.stepDur * 4), 0, 1);
    for (const s of this.speakers) this.updateGearVis(s, dt, false);
    this.updateGearVis(this.consoleVis, dt, true, beatPhase);
  }

  private updateGearVis(g: GearVis, dt: number, isConsole: boolean, beatPhase = 0) {
    g.pump = Math.max(0, g.pump - dt * 8);
    if (g.trans) {
      const tr = g.trans;
      tr.t += dt;
      if (tr.t < 0.4) {
        g.sprite.visible = Math.floor(tr.t * 20) % 2 === 0;
        g.sprite.setScale(1 - tr.t * 0.8);
        g.sprite.setPos(g.x, g.z, 0);
        if (Math.random() < 0.5) this.world.burst(g.x, 0.6, g.z, '#8a8696', 2, 2, 2, 0.6, -1);
        return;
      }
      if (g.frames !== tr.next) {
        g.frames = tr.next;
        g.pumpFrame = tr.nextPump;
        g.sprite.setFrame(g.frames[0]);
        if (g.sprite.shadow) g.sprite.shadow.scale.set(g.frames[0].width / 16 + 0.4, (g.frames[0].width / 16 + 0.4) * 0.5, 1);
      }
      g.sprite.visible = true;
      g.sprite.setScale(1);
      const u = clamp((tr.t - 0.4) / 0.45, 0, 1);
      let y = 7 * (1 - u * u);
      if (u >= 1) {
        if (!tr.landed) {
          tr.landed = true;
          this.world.shake(0.45);
          this.world.burst(g.x, 0.1, g.z, '#b8b4c4', 30, 5, 2, 0.6, 2);
          this.world.burst(g.x, 0.5, g.z, '#ff2e88', 20, 4, 2, 0.6, 3);
          this.eng.sfxUpgrade();
        }
        const b = (tr.t - 0.85) / 0.35;
        y = Math.max(0, Math.sin(b * Math.PI) * 0.6 * (1 - b));
        if (b >= 1) {
          g.trans = null;
          y = 0;
        }
      }
      g.sprite.setPos(g.x, g.z, y);
      return;
    }
    if (isConsole) {
      const fi = Math.abs(Math.floor(this.now / (this.stepDur * 4)));
      g.sprite.setFrame(g.pump > 0.7 && g.pumpFrame ? g.pumpFrame : g.frames[fi % g.frames.length]);
    } else {
      g.sprite.setFrame(g.frames[g.pump > 0.45 ? 1 : 0]);
      g.sprite.setScale(1 + g.pump * 0.06);
    }
    g.sprite.setPos(g.x, g.z, 0);
  }

  // ================================================================ messaggi
  banner(text: string, sub: string | undefined, color: string, dur: number, big = false) {
    if (big) this.banners = this.banners.filter((b) => !b.big);
    else this.banners = this.banners.filter((b) => b.big || b.text !== text);
    this.banners.push({ text, sub, color, t: 0, dur, big });
    if (this.banners.length > 4) this.banners.splice(0, this.banners.length - 4);
  }

  /** gruppi in arrivo nelle prossime battute (per l'avviso HUD) */
  upcoming(): { kind: EnemyKind; inBars: number; count: number }[] {
    if (!this.waveActive || !this.waveDefCur) return [];
    const rel = this.bar - this.waveStartBar;
    const out: { kind: EnemyKind; inBars: number; count: number }[] = [];
    for (const g of this.waveDefCur.groups) {
      const inBars = g.bar - rel;
      if (inBars >= 1 && inBars <= 4) out.push({ kind: g.kind, inBars, count: g.count });
    }
    return out.sort((a, b) => a.inBars - b.inBars).slice(0, 3);
  }

  // ================================================================ ciclo principale
  update(dt: number) {
    const keys = this.input.takeKeys();
    const wheel = this.input.takeWheel();
    if (wheel && !this.synthOpen) {
      this.world.zoomTarget = clamp(this.world.zoomTarget - wheel * 0.08, 0, 1);
      if (this.phase !== 'title') this.markHint('zoom');
    }
    if (this.phase === 'title') {
      this.titleIdle(dt);
      return;
    }
    this.handleKeys(keys);
    if (this.paused) return;
    this.now = this.eng.now - this.eng.latency;
    // mirino della keytar: punto del pavimento sotto il mouse
    const [gx, gz] = this.world.toGround(this.input.mouseX, this.input.mouseY);
    if (isFinite(gx) && isFinite(gz)) {
      this.aimX = gx;
      this.aimZ = gz;
    }
    this.tr.keytar = this.input.mouseDown && this.canKeytar();
    this.tr.keytarWave = this.live.osc1.wave;
    // l'arrangiamento segue la partita: break nel backstage, tema del boss, strati in base all'intensita
    this.tr.mode = this.phase === 'intermission' || this.phase === 'victory' ? 'calm' : this.enemies.some((e) => e.def.boss) ? 'boss' : 'fight';
    this.tr.intensity = clamp(this.enemies.length / 40, 0, 1);
    const evs: StepEvent[] = [];
    this.tr.drain(this.now, evs);
    for (const ev of evs) this.handleStep(ev);
    // azioni temporizzate
    if (this.timed.length) {
      const due = this.timed.filter((t) => t.time <= this.now);
      if (due.length) {
        this.timed = this.timed.filter((t) => t.time > this.now);
        for (const t of due) t.fn();
      }
    }
    // spawn in coda
    if (this.pendingSpawns.length) {
      const ready = this.pendingSpawns.filter((s) => s.time <= this.now);
      if (ready.length) {
        this.pendingSpawns = this.pendingSpawns.filter((s) => s.time > this.now);
        for (const s of ready) this.spawnEnemy(s.kind, s.x, s.z);
      }
    }
    if (this.phase === 'playing' || this.phase === 'intermission' || this.phase === 'victory') {
      this.updatePlayer(dt);
      this.updateAura(dt);
      this.updateEnemies(dt);
      this.updateRings(dt);
      this.updateBolts(dt);
      this.updateShots(dt);
      this.updateLoot(dt);
      this.updateQte(dt);
    }
    this.updateGear(dt);
    if (this.phase === 'playing' && this.waveActive && this.spawnsDone && this.pendingSpawns.length === 0 && this.enemies.length === 0) {
      this.waveCleared();
    }
    if (this.synthOpen && !this.docked) this.synthOpen = false;
    // schede nuovo nemico
    if (!this.introCard && this.introQueue.length && this.bar >= this.waveStartBar - 1 && !this.world.cine) {
      const k = this.introQueue.shift()!;
      this.seenIntro.add(k);
      this.introCard = { kind: k, t: 0, tip: this.waveTip };
      this.waveTip = '';
    }
    if (this.introCard) {
      this.introCard.t += dt;
      if (this.introCard.t > (this.introCard.tip ? 8 : 5)) this.introCard = null;
    }
    // messaggi
    for (const b of this.banners) b.t += dt;
    this.banners = this.banners.filter((b) => b.t < b.dur);
    for (const t of this.texts) t.t += dt;
    this.texts = this.texts.filter((t) => t.t < t.dur);
    this.beatFlash = Math.max(0, this.beatFlash - dt * 4);
    this.applyFlash = Math.max(0, this.applyFlash - dt * 3);
    this.sectionFlash = Math.max(0, this.sectionFlash - dt * 1.5);
    this.punchVis = Math.max(0, this.punchVis - dt * 5);
    this.flashScreen = Math.max(0, this.flashScreen - dt * 1.5);
    // aura
    const p = this.live;
    const env = this.phase === 'gameover' ? 0 : this.tr.envLevel(this.now);
    const wave2 = p.osc2.on && this.run.has('osc2') ? p.osc2.wave : null;
    this.world.aura.visible = this.phase !== 'gameover';
    const cdir = this.coneDir();
    this.world.setAuraCone(cdir ?? 0, cdir === null ? 4 : panConeHalf(this.live.lfo.depth));
    this.world.setAura(this.currentRadius(), env, p.osc1.wave, wave2, this.run.has('reso') ? p.filter.reso : 0, this.punchVis, this.pullVis, WAVE_COLOR);
    // camera
    const fx = lerp(this.px, 0, 0.3);
    const fz = lerp(this.pz, 0, 0.3);
    const bp = clamp(1 - (this.now - this.lastBeatTime) / (this.stepDur * 4), 0, 1);
    this.world.update(dt, fx, fz, bp);
  }

  private titleIdle(dt: number) {
    this.world.aura.visible = true;
    this.now = Math.max(0, this.now) + dt;
    this.playerSprite.setFrame(art().chars[this.charId].down[0]);
    this.playerSprite.setPos(this.px, this.pz, Math.abs(Math.sin(this.now * 4)) * -0.04);
    for (const s of this.speakers) s.sprite.setFrame(s.frames[Math.abs(Math.floor(this.now * 4)) % 2]);
    this.consoleVis.sprite.setFrame(this.consoleVis.frames[Math.abs(Math.floor(this.now * 2)) % 4]);
    this.world.setAura(2.6, 0.3 + 0.2 * Math.sin(this.now * 3), 'sine', null, 0, 0, 0, WAVE_COLOR);
    this.world.update(dt, Math.sin(this.now * 0.2) * 2, 0, 0.5 + 0.5 * Math.sin(this.now * 6));
  }
}

export { KEY_LABEL, PERFECT_WIN, GOOD_WIN };
export const ALL_WAVES = WAVE_LIST;
