import { DrumInst, GenreId, LFO_STEPS, Wave } from '../core/config';
import { Patch } from '../core/patch';
import { mtof, rand } from '../core/util';

const OSC_TYPE: Record<Wave, OscillatorType> = { sine: 'sine', square: 'square', saw: 'sawtooth', tri: 'triangle' };

export function cutoffHz(c: number) {
  return 180 * Math.pow(2, c * 5.6);
}

export class AudioEngine {
  ctx: AudioContext;
  master: GainNode;
  comp: DynamicsCompressorNode;
  music: GainNode;
  sfx: GainNode;
  drumBus: GainNode;
  reverb: ConvolverNode;
  reverbSend: GainNode;
  noise: AudioBuffer;
  satCurve: Float32Array<ArrayBuffer>;
  hardCurve: Float32Array<ArrayBuffer>;
  voice: DroneVoice;
  drumFilter: BiquadFilterNode;
  musicLP: BiquadFilterNode;
  layers: GainNode;
  delaySend: GainNode;
  delay: DelayNode;
  private calm = false;
  private lastSfx: Record<string, number> = {};

  constructor() {
    const AC: typeof AudioContext = (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext);
    this.ctx = new AC({ latencyHint: 'interactive' });
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.85;
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -12;
    this.comp.knee.value = 6;
    this.comp.ratio.value = 10;
    this.comp.attack.value = 0.003;
    this.comp.release.value = 0.18;
    this.comp.connect(this.master);
    this.master.connect(ctx.destination);

    this.music = ctx.createGain();
    this.music.gain.value = 0.9;
    // filtro sul bus musicale (tape stop)
    this.musicLP = ctx.createBiquadFilter();
    this.musicLP.type = 'lowpass';
    this.musicLP.frequency.value = 20000;
    this.music.connect(this.musicLP).connect(this.comp);
    this.sfx = ctx.createGain();
    this.sfx.gain.value = 0.55;
    this.sfx.connect(this.comp);
    this.drumBus = ctx.createGain();
    this.drumBus.gain.value = 0.8;
    // filtro sul bus della batteria: si chiude nei break (solo suono, gli anelli restano)
    this.drumFilter = ctx.createBiquadFilter();
    this.drumFilter.type = 'lowpass';
    this.drumFilter.frequency.value = 20000;
    this.drumBus.connect(this.drumFilter).connect(this.music);
    // strati dell'arrangiamento (pad, melodie, stab)
    this.layers = ctx.createGain();
    this.layers.gain.value = 0.9;
    this.layers.connect(this.music);
    // eco a tempo per melodie e stab
    this.delaySend = ctx.createGain();
    this.delaySend.gain.value = 1;
    this.delay = ctx.createDelay(2);
    this.delay.delayTime.value = 0.32;
    const fb = ctx.createGain();
    fb.gain.value = 0.38;
    const dlp = ctx.createBiquadFilter();
    dlp.type = 'lowpass';
    dlp.frequency.value = 2600;
    this.delaySend.connect(this.delay);
    this.delay.connect(dlp);
    dlp.connect(fb).connect(this.delay);
    const dOut = ctx.createGain();
    dOut.gain.value = 0.55;
    dlp.connect(dOut).connect(this.music);

    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this.makeImpulse(2.4, 2.8);
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 0.5;
    this.reverbSend.connect(this.reverb);
    this.reverb.connect(this.music);

    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    this.satCurve = makeCurve(2.5);
    this.hardCurve = makeCurve(8);
    this.voice = new DroneVoice(this);
  }

  get now() {
    return this.ctx.currentTime;
  }
  get latency() {
    const c = this.ctx as AudioContext & { outputLatency?: number };
    return (c.outputLatency || 0) + (c.baseLatency || 0);
  }

  async resume() {
    if (this.ctx.state !== 'running') await this.ctx.resume();
  }

  private makeImpulse(seconds: number, decay: number) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  noiseSource(t: number, dur: number) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    src.start(t, Math.random() * 1.5);
    src.stop(t + dur + 0.05);
    return src;
  }

  // ------------------------------------------------------------ batteria
  drum(inst: DrumInst, t: number, genre: GenreId, rootMidi: number, vel = 1) {
    const ctx = this.ctx;
    const out = ctx.createGain();
    out.gain.value = vel;
    out.connect(this.drumBus);
    const retro = genre === 'dark';
    const env = (g: GainNode, peak: number, decay: number, at = t) => {
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(peak, at + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, at + decay);
    };
    switch (inst) {
      case 'kick': {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(retro ? 130 : 165, t);
        o.frequency.exponentialRampToValueAtTime(retro ? 48 : 44, t + (retro ? 0.13 : 0.09));
        env(g, 1.0, retro ? 0.42 : 0.32);
        o.connect(g).connect(out);
        o.start(t);
        o.stop(t + 0.5);
        const n = this.noiseSource(t, 0.02);
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 2500;
        const ng = ctx.createGain();
        env(ng, 0.25, 0.015);
        n.connect(hp).connect(ng).connect(out);
        if (retro) {
          const s = ctx.createGain();
          s.gain.value = 0.15;
          g.connect(s).connect(this.reverbSend);
        }
        break;
      }
      case 'sub808': {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        const sh = ctx.createWaveShaper();
        sh.curve = this.satCurve;
        const f = mtof(rootMidi - 24);
        o.type = 'sine';
        o.frequency.setValueAtTime(f * 2.2, t);
        o.frequency.exponentialRampToValueAtTime(f, t + 0.06);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.9, t + 0.004);
        g.gain.setTargetAtTime(0.0001, t + 0.15, 0.28);
        o.connect(sh).connect(g).connect(out);
        o.start(t);
        o.stop(t + 1.6);
        break;
      }
      case 'snare':
      case 'gsnare': {
        const big = inst === 'gsnare';
        const n = this.noiseSource(t, big ? 0.4 : 0.25);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = big ? 1500 : 1900;
        bp.Q.value = 0.7;
        const ng = ctx.createGain();
        if (big) {
          ng.gain.setValueAtTime(0.0001, t);
          ng.gain.exponentialRampToValueAtTime(0.9, t + 0.003);
          ng.gain.setValueAtTime(0.7, t + 0.24);
          ng.gain.linearRampToValueAtTime(0.0001, t + 0.27);
        } else env(ng, 0.75, retro ? 0.22 : 0.17);
        n.connect(bp).connect(ng).connect(out);
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.setValueAtTime(220, t);
        o.frequency.exponentialRampToValueAtTime(170, t + 0.08);
        const og = ctx.createGain();
        env(og, 0.5, 0.11);
        o.connect(og).connect(out);
        o.start(t);
        o.stop(t + 0.2);
        if (retro || big) {
          const s = ctx.createGain();
          s.gain.value = big ? 0.9 : 0.35;
          ng.connect(s).connect(this.reverbSend);
        }
        break;
      }
      case 'clap': {
        const n = this.noiseSource(t, 0.3);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1150;
        bp.Q.value = 1.1;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        for (let i = 0; i < 3; i++) {
          const tt = t + i * 0.011;
          g.gain.setValueAtTime(0.85, tt);
          g.gain.exponentialRampToValueAtTime(0.15, tt + 0.009);
        }
        g.gain.setValueAtTime(0.7, t + 0.034);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
        n.connect(bp).connect(g).connect(out);
        const s = ctx.createGain();
        s.gain.value = retro ? 0.5 : 0.2;
        g.connect(s).connect(this.reverbSend);
        break;
      }
      case 'hat':
      case 'ohat': {
        const open = inst === 'ohat';
        const n = this.noiseSource(t, open ? 0.3 : 0.06);
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 7200;
        const g = ctx.createGain();
        env(g, open ? 0.32 : 0.28, open ? 0.26 : 0.045);
        n.connect(hp).connect(g).connect(out);
        break;
      }
      case 'tom': {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sine';
        const base = rand(105, 150);
        o.frequency.setValueAtTime(base * 1.6, t);
        o.frequency.exponentialRampToValueAtTime(base, t + 0.1);
        env(g, 0.8, 0.3);
        o.connect(g).connect(out);
        o.start(t);
        o.stop(t + 0.35);
        const s = ctx.createGain();
        s.gain.value = 0.3;
        g.connect(s).connect(this.reverbSend);
        break;
      }
    }
  }

  crash(t: number, vel = 0.6) {
    const ctx = this.ctx;
    const n = this.noiseSource(t, 2);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 4200;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vel, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
    n.connect(hp).connect(g).connect(this.drumBus);
    const s = ctx.createGain();
    s.gain.value = 0.3;
    g.connect(s).connect(this.reverbSend);
  }

  riser(t: number, dur: number, level = 1) {
    const ctx = this.ctx;
    const n = this.noiseSource(t, dur);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 3;
    bp.frequency.setValueAtTime(300, t);
    bp.frequency.exponentialRampToValueAtTime(7000, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5 * level + 0.0001, t + dur * 0.95);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    n.connect(bp).connect(g).connect(this.music);
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(880, t + dur);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.0001, t);
    og.gain.exponentialRampToValueAtTime(0.09 * level + 0.0001, t + dur * 0.95);
    og.gain.linearRampToValueAtTime(0.0001, t + dur);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 3000;
    o.connect(lp).connect(og).connect(this.music);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  impact(t: number, rootMidi: number, power = 1) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const sh = ctx.createWaveShaper();
    sh.curve = this.hardCurve;
    const f = mtof(rootMidi - 24);
    o.type = 'sine';
    o.frequency.setValueAtTime(f * 4, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.25);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.9 * power, t + 0.005);
    g.gain.setTargetAtTime(0.0001, t + 0.4, 0.5);
    o.connect(sh).connect(g).connect(this.music);
    o.start(t);
    o.stop(t + 2.5);
    this.crash(t, 0.8 * power);
    const n = this.noiseSource(t, 0.6);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(5000, t);
    lp.frequency.exponentialRampToValueAtTime(200, t + 0.5);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.6 * power, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    n.connect(lp).connect(ng).connect(this.music);
  }

  arpNote(t: number, freq: number, wave: Wave, level: number, dur: number) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = OSC_TYPE[wave];
    o.frequency.value = freq;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 6;
    lp.frequency.setValueAtTime(4200, t);
    lp.frequency.exponentialRampToValueAtTime(700, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16 * level + 0.0001, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(lp).connect(g).connect(this.music);
    const s = ctx.createGain();
    s.gain.value = 0.25;
    g.connect(s).connect(this.reverbSend);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  // ------------------------------------------------------------ strati dell'arrangiamento
  /** eco sincronizzata: 3/16 di battuta (croma puntata) */
  setDelayTempo(beatSec: number, t: number) {
    this.delay.delayTime.setTargetAtTime(beatSec * 0.75, t, 0.05);
  }

  /** break: la batteria si chiude dietro un filtro (solo suono) */
  setCalm(calm: boolean, t: number) {
    if (calm === this.calm) return;
    this.calm = calm;
    this.drumFilter.frequency.setTargetAtTime(calm ? 650 : 20000, t, calm ? 0.4 : 0.15);
  }

  /** pad di accordi morbido con saw detunate */
  padChord(t: number, midis: number[], dur: number, level: number, dark: boolean) {
    const ctx = this.ctx;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 0.8;
    lp.frequency.setValueAtTime(dark ? 700 : 1100, t);
    lp.frequency.linearRampToValueAtTime(dark ? 1300 : 2200, t + dur * 0.6);
    lp.frequency.linearRampToValueAtTime(dark ? 800 : 1200, t + dur);
    const g = ctx.createGain();
    const peak = 0.032 * level;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + Math.min(0.5, dur * 0.3));
    g.gain.setValueAtTime(peak, t + dur * 0.8);
    g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.25);
    lp.connect(g).connect(this.layers);
    const send = ctx.createGain();
    send.gain.value = 0.6;
    g.connect(send).connect(this.reverbSend);
    for (const m of midis) {
      for (const det of [-9, 8]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = mtof(m);
        o.detune.value = det;
        o.connect(lp);
        o.start(t);
        o.stop(t + dur + 0.3);
      }
    }
  }

  /** nota di melodia con eco */
  leadNote(t: number, midi: number, dur: number, wave: OscillatorType, level: number, bend = 0) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = wave;
    o.frequency.setValueAtTime(mtof(midi + bend), t);
    if (bend) o.frequency.exponentialRampToValueAtTime(mtof(midi), t + Math.min(0.08, dur * 0.5));
    // vibrato leggero sulle note lunghe
    if (dur > 0.25) {
      const v = ctx.createOscillator();
      v.frequency.value = 5.5;
      const vg = ctx.createGain();
      vg.gain.setValueAtTime(0, t);
      vg.gain.linearRampToValueAtTime(mtof(midi) * 0.012, t + dur);
      v.connect(vg).connect(o.frequency);
      v.start(t);
      v.stop(t + dur + 0.05);
    }
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(wave === 'sawtooth' ? 2600 : 3800, t);
    lp.frequency.exponentialRampToValueAtTime(wave === 'sawtooth' ? 900 : 1600, t + dur);
    const g = ctx.createGain();
    const pk = 0.075 * level;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(pk, t + 0.006);
    g.gain.setValueAtTime(pk * 0.8, t + dur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(lp).connect(g).connect(this.layers);
    const ds = ctx.createGain();
    ds.gain.value = 0.45;
    g.connect(ds).connect(this.delaySend);
    const rs = ctx.createGain();
    rs.gain.value = 0.25;
    g.connect(rs).connect(this.reverbSend);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  /** stab di accordo "supersaw" corto, sui controtempi */
  stab(t: number, midis: number[], level: number) {
    const ctx = this.ctx;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 4;
    lp.frequency.setValueAtTime(4200, t);
    lp.frequency.exponentialRampToValueAtTime(500, t + 0.14);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.03 * level, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    lp.connect(g).connect(this.layers);
    const ds = ctx.createGain();
    ds.gain.value = 0.35;
    g.connect(ds).connect(this.delaySend);
    for (const m of midis)
      for (const det of [-14, 0, 13]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = mtof(m);
        o.detune.value = det;
        o.connect(lp);
        o.start(t);
        o.stop(t + 0.2);
      }
  }

  /** shaker: rumore filtrato cortissimo */
  shaker(t: number, vel: number) {
    const ctx = this.ctx;
    const n = this.noiseSource(t, 0.05);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 6500;
    bp.Q.value = 1.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.12 * vel + 0.0001, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
    n.connect(bp).connect(g).connect(this.drumBus);
  }

  // ------------------------------------------------------------ effetti
  private limit(key: string, gap: number) {
    const n = this.ctx.currentTime;
    if ((this.lastSfx[key] || 0) + gap > n) return false;
    this.lastSfx[key] = n;
    return true;
  }

  private blip(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, at = 0) {
    const ctx = this.ctx;
    const t = ctx.currentTime + at;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.sfx);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
  private noiseHit(dur: number, vol: number, freq: number, type: BiquadFilterType = 'lowpass') {
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const n = this.noiseSource(t, dur);
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(f).connect(g).connect(this.sfx);
  }

  sfxKill(big = false) {
    if (!this.limit('kill', 0.035)) return;
    const f = rand(500, 800);
    this.blip('square', f, f * 0.25, big ? 0.25 : 0.09, big ? 0.16 : 0.07);
    if (big) this.noiseHit(0.4, 0.3, 1200);
  }
  sfxPickup() {
    if (!this.limit('pick', 0.03)) return;
    this.blip('square', 988, 988, 0.05, 0.06);
    this.blip('square', 1480, 1480, 0.07, 0.06, 0.05);
  }
  sfxClick() {
    if (!this.limit('click', 0.02)) return;
    this.blip('square', 2400, 1800, 0.012, 0.05);
  }
  sfxApply() {
    this.noiseHit(0.06, 0.25, 900);
    this.blip('square', 300, 120, 0.05, 0.08);
  }
  sfxQteKey() {
    this.blip('square', 1320, 1320, 0.04, 0.07);
  }
  sfxQteWrong() {
    this.blip('sawtooth', 160, 90, 0.18, 0.12);
  }
  sfxPerfect() {
    [0, 4, 7, 12].forEach((s, i) => this.blip('square', 880 * Math.pow(2, s / 12), 880 * Math.pow(2, s / 12), 0.08, 0.06, i * 0.045));
  }
  sfxHurt() {
    if (!this.limit('hurt', 0.15)) return;
    this.noiseHit(0.18, 0.4, 1800, 'bandpass');
    this.blip('sawtooth', 220, 60, 0.2, 0.12);
  }
  sfxConsoleHit() {
    if (!this.limit('chit', 0.18)) return;
    this.blip('sine', 140, 50, 0.18, 0.25);
    this.noiseHit(0.08, 0.15, 600);
  }
  sfxBuy() {
    this.blip('square', 660, 660, 0.06, 0.07);
    this.blip('square', 1320, 1320, 0.12, 0.07, 0.06);
  }
  sfxDeny() {
    this.blip('square', 140, 120, 0.2, 0.09);
  }
  sfxUpgrade() {
    this.blip('sine', 300, 40, 0.6, 0.35);
    this.noiseHit(0.7, 0.35, 2500);
    [0, 7, 12, 19].forEach((s, i) => this.blip('square', 440 * Math.pow(2, s / 12), 440 * Math.pow(2, s / 12), 0.12, 0.05, 0.1 + i * 0.07));
  }
  // ------------------------------------------------------------ suoni dell'interfaccia
  sfxHover() {
    if (!this.limit('hover', 0.05)) return;
    this.blip('triangle', 3200, 2800, 0.018, 0.025);
  }
  /** scatto della manopola */
  sfxTick() {
    if (!this.limit('tick', 0.025)) return;
    this.blip('square', 1600 + Math.random() * 300, 1200, 0.008, 0.03);
  }
  /** levetta metallica */
  sfxToggle() {
    this.noiseHit(0.025, 0.18, 3500, 'highpass');
    this.blip('square', 520, 260, 0.03, 0.06);
  }
  /** pad gommoso */
  sfxPad() {
    if (!this.limit('pad', 0.03)) return;
    this.blip('sine', 420, 180, 0.05, 0.13);
    this.noiseHit(0.015, 0.06, 1800, 'bandpass');
  }
  /** selettore a scatti */
  sfxDetent() {
    this.blip('square', 900, 700, 0.012, 0.05);
    this.blip('square', 1300, 1100, 0.01, 0.035, 0.018);
  }
  /** woosh: rumore filtrato che sale (apertura) o scende (chiusura) */
  sfxWoosh(open: boolean, dur = 0.28, vol = 0.22) {
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const n = this.noiseSource(t, dur + 0.05);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(open ? 350 : 2600, t);
    bp.frequency.exponentialRampToValueAtTime(open ? 2600 : 300, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.4);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(bp).connect(g).connect(this.sfx);
  }
  /** il piatto che parte: motore che prende giri + woosh lungo */
  sfxSpinUp() {
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(40, t);
    o.frequency.exponentialRampToValueAtTime(330, t + 0.55);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(300, t);
    lp.frequency.exponentialRampToValueAtTime(3000, t + 0.55);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.12, t + 0.1);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.75);
    o.connect(lp).connect(g).connect(this.sfx);
    o.start(t);
    o.stop(t + 0.8);
    this.sfxWoosh(false, 1.9, 0.18);
  }
  // ------------------------------------------------------------ poteri
  /** TAPE STOP: la musica scende di filtro e volume come un nastro che si ferma, poi riparte */
  sfxTapeStop(holdSec: number) {
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const f = this.musicLP.frequency;
    f.cancelScheduledValues(t);
    f.setValueAtTime(f.value, t);
    f.exponentialRampToValueAtTime(260, t + 0.45);
    f.setValueAtTime(260, t + holdSec);
    f.exponentialRampToValueAtTime(20000, t + holdSec + 0.35);
    const g = this.music.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(0.35, t + 0.45);
    g.setValueAtTime(0.35, t + holdSec);
    g.linearRampToValueAtTime(0.9, t + holdSec + 0.35);
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(320, t);
    o.frequency.exponentialRampToValueAtTime(28, t + 0.6);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.14, t);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.65);
    o.connect(og).connect(this.sfx);
    o.start(t);
    o.stop(t + 0.7);
  }
  /** SCRATCH: rumore filtrato avanti e indietro (wiki-wiki) */
  sfxScratch() {
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const n = this.noiseSource(t, 0.4);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 6;
    bp.frequency.setValueAtTime(500, t);
    bp.frequency.exponentialRampToValueAtTime(3200, t + 0.08);
    bp.frequency.exponentialRampToValueAtTime(400, t + 0.17);
    bp.frequency.exponentialRampToValueAtTime(2600, t + 0.25);
    bp.frequency.exponentialRampToValueAtTime(300, t + 0.36);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.6, t + 0.02);
    g.gain.setValueAtTime(0.5, t + 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
    n.connect(bp).connect(g).connect(this.sfx);
    this.blip('sine', 90, 40, 0.3, 0.3);
  }
  /** REWIND: la ruota che gira all'indietro e il "pull up" */
  sfxRewind() {
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(90, t);
    o.frequency.exponentialRampToValueAtTime(1400, t + 0.7);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 8;
    lp.frequency.setValueAtTime(400, t);
    lp.frequency.exponentialRampToValueAtTime(5000, t + 0.7);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.13, t + 0.1);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
    o.connect(lp).connect(g).connect(this.sfx);
    o.start(t);
    o.stop(t + 0.85);
    this.sfxWoosh(true, 0.7, 0.3);
    this.blip('sine', 160, 35, 0.6, 0.35, 0.7);
  }

  sfxSelect() {
    this.blip('square', 660, 660, 0.04, 0.06);
    this.blip('square', 990, 990, 0.06, 0.06, 0.05);
  }

  /** nota della keytar: saw+square brillante con un piccolo glide */
  keytarNote(t: number, midi: number, wave: Wave) {
    const ctx = this.ctx;
    const f = mtof(midi);
    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    o1.type = OSC_TYPE[wave];
    o2.type = 'square';
    o1.frequency.setValueAtTime(f * 0.97, t);
    o1.frequency.exponentialRampToValueAtTime(f, t + 0.03);
    o2.frequency.value = f * 2;
    const g2 = ctx.createGain();
    g2.gain.value = 0.25;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 5;
    lp.frequency.setValueAtTime(5200, t);
    lp.frequency.exponentialRampToValueAtTime(1200, t + 0.16);
    const g = ctx.createGain();
    const lv = wave === 'sine' ? 0.16 : wave === 'tri' ? 0.13 : 0.07;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(lv, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    o1.connect(lp);
    o2.connect(g2).connect(lp);
    lp.connect(g).connect(this.layers);
    const ds = ctx.createGain();
    ds.gain.value = 0.3;
    g.connect(ds).connect(this.delaySend);
    o1.start(t);
    o2.start(t);
    o1.stop(t + 0.22);
    o2.stop(t + 0.22);
  }

  sfxPowerup() {
    [0, 5, 9, 12, 17].forEach((s, i) => this.blip('triangle', 660 * Math.pow(2, s / 12), 660 * Math.pow(2, s / 12), 0.08, 0.1, i * 0.035));
  }
}

function makeCurve(k: number): Float32Array<ArrayBuffer> {
  const n = 1024;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.tanh(k * x) / Math.tanh(k);
  }
  return curve;
}

/** Voce del synth principale: OSC1 + OSC2 -> filtro -> VCA (ASR) -> tremolo -> drive */
export class DroneVoice {
  eng: AudioEngine;
  osc1: OscillatorNode;
  osc2: OscillatorNode;
  g1: GainNode;
  g2: GainNode;
  filter: BiquadFilterNode;
  vca: GainNode;
  trem: GainNode;
  panner: StereoPannerNode;
  private cosWave: PeriodicWave;
  out: GainNode;
  lfo: OscillatorNode | null = null;
  lfoGain: GainNode | null = null;
  lfoStart = 0;
  lfoKey = '';
  private octave2 = 0;
  private rootMidi = 53;

  constructor(eng: AudioEngine) {
    this.eng = eng;
    const ctx = eng.ctx;
    this.osc1 = ctx.createOscillator();
    this.osc2 = ctx.createOscillator();
    this.osc2.detune.value = 7;
    this.g1 = ctx.createGain();
    this.g2 = ctx.createGain();
    this.g1.gain.value = 0;
    this.g2.gain.value = 0;
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.vca = ctx.createGain();
    this.vca.gain.value = 0;
    this.trem = ctx.createGain();
    this.trem.gain.value = 1;
    const drive = ctx.createWaveShaper();
    drive.curve = eng.satCurve;
    this.out = ctx.createGain();
    this.out.gain.value = 0.16;
    this.osc1.connect(this.g1).connect(this.filter);
    this.osc2.connect(this.g2).connect(this.filter);
    this.panner = ctx.createStereoPanner();
    this.cosWave = ctx.createPeriodicWave(new Float32Array([0, 1]), new Float32Array([0, 0]));
    this.filter.connect(this.vca).connect(this.trem).connect(this.panner).connect(drive).connect(this.out).connect(eng.music);
    const send = ctx.createGain();
    send.gain.value = 0.18;
    this.out.connect(send).connect(eng.reverbSend);
    this.osc1.start();
    this.osc2.start();
  }

  setRoot(midi: number, t: number) {
    this.rootMidi = midi;
    this.osc1.frequency.setTargetAtTime(mtof(midi), t, 0.012);
    this.osc2.frequency.setTargetAtTime(mtof(midi + this.octave2 * 12), t, 0.012);
  }

  /** Applica i parametri continui della patch al tempo t. */
  apply(p: Patch, t: number, stepDur: number) {
    const ctx = this.eng.ctx;
    const delay = Math.max(0, (t - ctx.currentTime) * 1000);
    const w1 = OSC_TYPE[p.osc1.wave];
    const w2 = OSC_TYPE[p.osc2.wave];
    window.setTimeout(() => {
      this.osc1.type = w1;
      this.osc2.type = w2;
    }, delay);
    // le onde quadra/saw sono molto piu forti della sinusoide: compensiamo
    const comp = (w: Wave) => (w === 'sine' ? 1.25 : w === 'tri' ? 1.1 : w === 'square' ? 0.55 : 0.6);
    this.g1.gain.setTargetAtTime(p.osc1.level * comp(p.osc1.wave), t, 0.01);
    this.g2.gain.setTargetAtTime(p.osc2.on ? p.osc2.level * comp(p.osc2.wave) * 0.9 : 0, t, 0.01);
    this.octave2 = p.osc2.oct;
    this.osc2.frequency.setTargetAtTime(mtof(this.rootMidi + this.octave2 * 12), t, 0.012);
    const fc = cutoffHz(p.filter.cutoff);
    this.filter.frequency.setTargetAtTime(fc, t, 0.015);
    this.filter.Q.setTargetAtTime(0.7 + p.filter.reso * 13, t, 0.015);

    const key = `${p.lfo.on}|${p.lfo.rate}|${p.lfo.depth.toFixed(3)}|${p.lfo.target}|${stepDur.toFixed(5)}|${p.filter.cutoff.toFixed(3)}`;
    if (key !== this.lfoKey) {
      this.lfoKey = key;
      if (this.lfo) {
        this.lfo.stop(t);
        const old = this.lfoGain!;
        window.setTimeout(() => old.disconnect(), delay + 100);
        this.lfo = null;
        this.lfoGain = null;
      }
      this.trem.gain.setValueAtTime(1, t);
      this.panner.pan.setValueAtTime(0, t);
      if (p.lfo.on) {
        const cycle = LFO_STEPS[p.lfo.rate] * stepDur;
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = 1 / cycle;
        const g = ctx.createGain();
        if (p.lfo.target === 'cut') {
          g.gain.value = fc * 0.85 * p.lfo.depth;
          o.connect(g).connect(this.filter.frequency);
        } else if (p.lfo.target === 'pan') {
          // coseno: il suono va a destra quando il fascio punta a destra (est)
          o.setPeriodicWave(this.cosWave);
          g.gain.value = 0.2 + 0.7 * p.lfo.depth;
          o.connect(g).connect(this.panner.pan);
        } else {
          this.trem.gain.setValueAtTime(1 - p.lfo.depth * 0.5, t);
          g.gain.value = p.lfo.depth * 0.5;
          o.connect(g).connect(this.trem.gain);
        }
        o.start(t);
        this.lfo = o;
        this.lfoGain = g;
        this.lfoStart = t;
      }
    }
  }

  rampEnv(level: number, t: number) {
    this.vca.gain.linearRampToValueAtTime(level, t);
  }

  silence(t: number) {
    this.vca.gain.cancelScheduledValues(t);
    this.vca.gain.setValueAtTime(0, t);
  }
}
