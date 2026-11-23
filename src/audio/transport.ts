import { Chord, DrumInst, GATE_STEPS, GENRES, LFO_STEPS, LOOP_BY_ID, Wave } from '../core/config';
import { EnvSegment, Patch, clonePatch, currentLoopId, makeSegment, patchEquals, segBreakpoints, segLevel, stepDurFor } from '../core/patch';
import { mtof } from '../core/util';
import { AudioEngine } from './audio';
import { Mode, PHRASE, SECTIONS, Section, SectionId, chordFor, chordTones, leadFor, riffOffset, sectionFor, LeadNote } from './arranger';

export interface DrumHitEv {
  inst: DrumInst;
  time: number;
  mult: number;
  fill: boolean;
}

export interface StepEvent {
  time: number;
  step: number; // contatore globale di sedicesimi
  bar: number;
  sib: number; // sedicesimo nella battuta 0..15
  stepDur: number;
  bpm: number;
  chord: Chord;
  hits: DrumHitEv[];
  gateOn: boolean;
  gatePeriod: number; // secondi (0 = HOLD)
  applied: Patch | null;
  lfoPeaks: number[];
  arp: { time: number; note: number } | null;
  buildBar: number; // -1, 0, 1
  dropDownbeat: boolean;
  fillBar: boolean;
  section: SectionId;
  keytar: { note: number } | null;
}

const LOOKAHEAD = 0.12;
const FILL: Partial<Record<DrumInst, string>> = {
  tom: '....x.x.x.x.....',
  snare: '...........xrrrr',
  kick: '........x.......',
};
const BUILD: Partial<Record<DrumInst, string>>[] = [
  { kick: 'x...x...x...x...', snare: 'x...x...x.x.x.x.' },
  { kick: 'x...x...x...x...', snare: 'xxxxxxxxrrrrrrrr' },
];

export interface PatchSource {
  staged: Patch;
}

export class Transport {
  eng: AudioEngine;
  src: PatchSource;
  scheduled: Patch;
  running = false;
  bpm = 140;
  stepDur = stepDurFor(140);
  nextTime = 0;
  step = 0;
  bar = -1;
  sib = 15;
  quantSteps = 16;
  events: StepEvent[] = [];
  segments: EnvSegment[] = [];
  dropRequested = false;
  buildBar = -1;
  buildStartBar = -1;
  fillBar = -100;
  fillMult = 1;
  muteDrums = false;
  /** impostati dal gioco: modo dell'arrangiamento e intensita (0..1) */
  mode: Mode = 'fight';
  intensity = 0;
  /** keytar suonata dal giocatore (mouse premuto) e sua forma d'onda */
  keytar = false;
  keytarWave: Wave = 'sine';
  private keytarIdx = 0;
  sec: Section = SECTIONS.A;
  private gateIdx = 0;
  private leadNotes: LeadNote[] = [];
  private timer = 0;
  private pendingHold = true;
  /** inizio della battuta corrente per ogni battuta schedulata */
  barTimes = new Map<number, number>();

  constructor(eng: AudioEngine, src: PatchSource, initial: Patch) {
    this.eng = eng;
    this.src = src;
    this.scheduled = clonePatch(initial);
  }

  start() {
    if (this.running) return;
    this.running = true;
    const p = this.scheduled;
    this.bpm = GENRES[p.genre].bpm;
    this.stepDur = stepDurFor(this.bpm);
    this.nextTime = this.eng.now + 0.15;
    this.step = 0;
    this.bar = -1;
    this.sib = 15;
    this.segments = [{ tOn: this.nextTime, l0: 0, A: 0.01, D: 0.01, S: 0, tOff: this.nextTime, R: 0.01 }];
    this.eng.voice.vca.gain.cancelScheduledValues(0);
    this.eng.voice.vca.gain.setValueAtTime(0, this.nextTime);
    this.eng.voice.apply(p, this.nextTime, this.stepDur);
    this.eng.setDelayTempo(this.stepDur * 4, this.nextTime);
    this.pendingHold = true;
    this.timer = window.setInterval(() => this.tick(), 25);
    this.tick();
  }

  stop() {
    this.running = false;
    window.clearInterval(this.timer);
    this.eng.voice.silence(this.eng.now + 0.02);
    this.events.length = 0;
  }

  envLevel(t: number): number {
    const segs = this.segments;
    for (let i = segs.length - 1; i >= 0; i--) {
      if (segs[i].tOn <= t) return segLevel(segs[i], t);
    }
    return 0;
  }
  segmentAt(t: number): EnvSegment | null {
    const segs = this.segments;
    for (let i = segs.length - 1; i >= 0; i--) if (segs[i].tOn <= t) return segs[i];
    return null;
  }

  tick() {
    if (!this.running) return;
    const now = this.eng.now;
    if (this.nextTime < now - 0.25) {
      // siamo rimasti indietro (tab in background): risincronizziamo
      const skip = Math.ceil((now - this.nextTime) / this.stepDur);
      for (let i = 0; i < skip; i++) this.advanceCounters();
      this.nextTime = now + 0.05;
    }
    while (this.nextTime < now + LOOKAHEAD) {
      this.scheduleStep();
    }
    // pulizia segmenti vecchi
    while (this.segments.length > 2 && this.segments[1].tOn < now - 1) this.segments.shift();
  }

  private advanceCounters() {
    this.step++;
    this.sib++;
    if (this.sib >= 16) {
      this.sib = 0;
      this.bar++;
    }
  }

  private scheduleStep() {
    this.advanceCounters();
    const t = this.nextTime;
    const sib = this.sib;
    const bar = this.bar;
    const eng = this.eng;
    let applied: Patch | null = null;

    // --- applicazione modifiche quantizzate
    const staged = this.src.staged;
    if (!patchEquals(staged, this.scheduled)) {
      const genreChange = staged.genre !== this.scheduled.genre;
      const ok = genreChange ? sib === 0 : sib % this.quantSteps === 0;
      if (ok) {
        const prev = this.scheduled;
        this.scheduled = clonePatch(staged);
        applied = clonePatch(staged);
        if (genreChange) {
          this.bpm = GENRES[this.scheduled.genre].bpm;
          this.stepDur = stepDurFor(this.bpm);
          eng.setDelayTempo(this.stepDur * 4, t);
        }
        eng.voice.apply(this.scheduled, t, this.stepDur);
        const envChanged =
          prev.env.gate !== this.scheduled.env.gate ||
          prev.env.a !== this.scheduled.env.a ||
          prev.env.s !== this.scheduled.env.s ||
          prev.env.r !== this.scheduled.env.r;
        if (envChanged && GATE_STEPS[this.scheduled.env.gate] === 0) this.pendingHold = true;
      }
    }
    const p = this.scheduled;
    const genre = GENRES[p.genre];
    if (sib === 0) {
      this.barTimes.set(bar, t);
      if (this.barTimes.size > 16) {
        const first = this.barTimes.keys().next().value as number;
        this.barTimes.delete(first);
      }
    }
    // --- arrangiamento: sezione e accordo della battuta
    if (sib === 0) {
      const prevId = this.sec.id;
      this.sec = sectionFor(bar, this.mode);
      this.gateIdx = 0;
      eng.setCalm(this.mode === 'calm', t);
      if (this.sec.id !== prevId) this.leadNotes = [];
    }
    const sec = this.sec;
    const chord = chordFor(p.genre, sec, bar);
    void genre;

    // --- drop / build-up
    let dropDownbeat = false;
    if (sib === 0) {
      if (this.buildBar >= 0) {
        this.buildBar++;
        if (this.buildBar >= 2) {
          this.buildBar = -1;
          dropDownbeat = true;
          eng.impact(t, chord.root, 1);
        }
      } else if (this.dropRequested) {
        this.dropRequested = false;
        this.buildBar = 0;
        this.buildStartBar = bar;
        eng.riser(t, this.stepDur * 32);
      }
    }
    const buildBar = this.buildBar;
    const fillBar = this.fillBar === bar;

    // --- batteria
    const hits: DrumHitEv[] = [];
    let pattern: Partial<Record<DrumInst, string>> | null = null;
    let fillHit = false;
    if (buildBar >= 0) pattern = BUILD[buildBar];
    else if (fillBar && sib >= 4) {
      pattern = FILL;
      fillHit = true;
    } else if (!this.muteDrums) {
      const loop = LOOP_BY_ID[currentLoopId(p)];
      pattern = loop ? loop.pattern : null;
    }
    if (fillBar && sib === 0) eng.crash(t, 0.4);
    if (this.fillBar === bar - 1 && sib === 0) eng.crash(t, 0.55);
    const inPhrase = ((bar % PHRASE) + PHRASE) % PHRASE;
    const special = buildBar >= 0 || fillBar || dropDownbeat || this.fillBar === bar - 1;
    // crash a inizio frase e riser prima delle sezioni che "aprono"
    if (sib === 0 && inPhrase === 0 && bar > 0 && !special) eng.crash(t, 0.35);
    if (sib === 0 && inPhrase === PHRASE - 1 && !special && this.mode === 'fight') {
      const next = sectionFor(bar + 1, this.mode);
      if (next.id === 'B' || next.id === 'C') eng.riser(t, this.stepDur * 16, 0.4);
    }
    if (pattern) {
      const vel = 0.35 + 0.65 * p.drums.level;
      for (const inst of Object.keys(pattern) as DrumInst[]) {
        const ch = pattern[inst]![sib];
        const hat = inst === 'hat' || inst === 'ohat';
        // hi-hat umanizzati: accenti sugli ottavi, swing nelle sezioni che lo chiedono
        const hv = hat ? (sib % 4 === 0 ? 1 : sib % 2 === 0 ? 0.78 : 0.58) * (0.9 + Math.random() * 0.2) : 1;
        const tt = hat && sib % 2 === 1 && buildBar < 0 ? t + sec.swing * this.stepDur : t;
        if (ch === 'x' || ch === 'g') {
          const m = ch === 'g' ? 0.5 : 1;
          eng.drum(inst, tt, p.genre, chord.root, vel * hv * (ch === 'g' ? 0.5 : 1) * (buildBar >= 0 ? 0.8 : 1));
          hits.push({ inst, time: tt, mult: m * (fillHit ? this.fillMult : 1) * (buildBar >= 0 ? 0.6 : 1), fill: fillHit });
        } else if (ch === 'r') {
          for (let k = 0; k < 2; k++) {
            const tt = t + (k * this.stepDur) / 2;
            eng.drum(inst, tt, p.genre, chord.root, vel * 0.8);
            hits.push({ inst, time: tt, mult: 0.7 * (fillHit ? this.fillMult : 1), fill: fillHit });
          }
        }
      }
    }

    // --- ornamenti di batteria (solo suono, non lanciano anelli)
    if (!special && !this.muteDrums && pattern) {
      const dv = 0.35 + 0.5 * p.drums.level;
      if (inPhrase === PHRASE - 1 && sib >= 12) {
        // mini-fill a fine frase
        if (sib === 12 || sib === 13) eng.drum('snare', t, p.genre, chord.root, dv * (sib === 12 ? 0.45 : 0.6));
        if (sib === 14) eng.drum('tom', t, p.genre, chord.root, dv * 0.8);
        if (sib === 15) {
          eng.drum('tom', t, p.genre, chord.root, dv * 0.9);
          eng.drum('snare', t + this.stepDur / 2, p.genre, chord.root, dv * 0.7);
        }
      } else if (bar % 4 === 3 && sib === 14 && !(pattern.kick && pattern.kick[14] === 'x')) {
        eng.drum('kick', t, p.genre, chord.root, dv * 0.6);
        eng.drum('ohat', t, p.genre, chord.root, dv * 0.5);
      }
      if (sec.shaker && buildBar < 0) {
        const sv = sib % 4 === 2 ? 0.9 : 0.4;
        eng.shaker(sib % 2 === 1 ? t + sec.swing * this.stepDur : t, sv * (0.85 + Math.random() * 0.3));
      }
    }

    // --- strati: pad, stab, melodia
    const dark = p.genre === 'dark';
    if (sec.pad && sib === 0) eng.padChord(t, chordTones(chord), this.stepDur * 16, this.mode === 'calm' ? 1.2 : 1, dark);
    const busy = this.intensity > 0.25 || sec.id === 'C' || sec.id === 'BOSS';
    if (sec.stabs && busy && buildBar < 0 && sib % 4 === 2 && !(inPhrase === PHRASE - 1 && sib >= 12)) eng.stab(t, chordTones(chord).slice(0, 3), dark ? 0.8 : 1);
    if (sec.lead && buildBar < 0) {
      if (sib === 0) this.leadNotes = this.mode === 'fight' && this.intensity < 0.08 ? [] : leadFor(sec, chord, bar, this.mode === 'calm');
      for (const n of this.leadNotes) {
        if (n.step !== sib) continue;
        const wave: OscillatorType = sec.id === 'BOSS' || dark ? 'sawtooth' : 'square';
        eng.leadNote(t, n.midi, n.len * this.stepDur, wave, this.mode === 'calm' ? 0.7 : 1, sec.id === 'BOSS' ? -2 : 0);
      }
    }

    // --- gate dell'inviluppo
    const period = GATE_STEPS[p.env.gate];
    let gateOn = false;
    if (period > 0) {
      if (sib % period === 0) gateOn = true;
    } else if (this.pendingHold) {
      gateOn = true;
    }
    if (gateOn) {
      this.pendingHold = false;
      const l0 = this.envLevel(t);
      this.segments.push(makeSegment(p, t, l0, this.stepDur));
    }
    // giro di basso del drone: cambia nota sui gate (o sui beat in HOLD)
    let note: number | null = null;
    if (period > 0) {
      if (gateOn) note = chord.root + riffOffset(sec, chord, this.gateIdx++);
    } else if (sib % 4 === 0) note = chord.root + riffOffset(sec, chord, sib / 4);
    if (note === null && (sib === 0 || applied)) note = chord.root;
    if (note !== null) eng.voice.setRoot(note, t);
    // rampe lineari esatte per questo sedicesimo
    const t1 = t + this.stepDur;
    const seg = this.segmentAt(t)!;
    const pts = segBreakpoints(seg).filter((x) => x > t && x < t1);
    pts.push(t1);
    pts.sort((a, b) => a - b);
    for (const x of pts) eng.voice.rampEnv(this.envLevel(x), x);

    // --- picchi LFO (per la modalita AMP)
    const lfoPeaks: number[] = [];
    if (p.lfo.on && p.lfo.target === 'amp') {
      const cyc = LFO_STEPS[p.lfo.rate] * this.stepDur;
      const st = eng.voice.lfoStart;
      let k = Math.ceil((t - st) / cyc - 0.25);
      for (;;) {
        const pk = st + cyc * (k + 0.25);
        if (pk >= t1) break;
        if (pk >= t) lfoPeaks.push(pk);
        k++;
      }
    }

    // --- arpeggiatore
    let arp: StepEvent['arp'] = null;
    if (p.arp.on) {
      let idx = -1;
      if (p.arp.rate === 0) idx = this.step % 16;
      else if (sib % 2 === 0) idx = Math.floor(this.step / 2) % 16;
      if (idx >= 0 && p.arp.steps[idx]) {
        const tones = chord.minor ? [0, 3, 7, 10, 12, 15, 19, 22] : [0, 4, 7, 11, 12, 16, 19, 23];
        const note = p.arp.notes[idx];
        const midi = chord.root + 12 + tones[Math.max(0, Math.min(7, note))];
        eng.arpNote(t, mtof(midi), p.arp.wave, p.arp.level, this.stepDur * (p.arp.rate === 1 ? 1.8 : 1.1));
        arp = { time: t, note };
      }
    }

    // --- keytar: arpeggio a crome sugli accordi del momento
    let keytar: StepEvent['keytar'] = null;
    if (!this.keytar) this.keytarIdx = 0;
    else if (sib % 2 === 0) {
      const tones = chordTones(chord);
      const up = [...tones, ...tones.map((n) => n + 12)];
      const pattern = [0, 1, 2, 3, 4, 3, 2, 1];
      const k = pattern[this.keytarIdx++ % pattern.length];
      eng.keytarNote(t, up[k], this.keytarWave);
      keytar = { note: k };
    }

    this.events.push({
      time: t,
      step: this.step,
      bar,
      sib,
      stepDur: this.stepDur,
      bpm: this.bpm,
      chord,
      hits,
      gateOn,
      gatePeriod: period * this.stepDur,
      applied,
      lfoPeaks,
      arp,
      buildBar,
      dropDownbeat,
      fillBar,
      section: sec.id,
      keytar,
    });
    this.nextTime += this.stepDur;
  }

  drain(now: number, out: StepEvent[]) {
    const ev = this.events;
    let i = 0;
    while (i < ev.length && ev[i].time <= now) i++;
    if (i > 0) out.push(...ev.splice(0, i));
  }

  /** Tempo audio della prossima battuta già nota (o stimata) */
  barStart(bar: number): number {
    const known = this.barTimes.get(bar);
    if (known !== undefined) return known;
    // stima dalla prossima battuta schedulata
    const stepsAhead = (bar - this.bar) * 16 - this.sib;
    return this.nextTime - this.stepDur + stepsAhead * this.stepDur;
  }
}
