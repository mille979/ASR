import { AudioEngine } from './audio/audio';
import { clamp } from './core/util';
import { GOOD_WIN, Game, PERFECT_WIN } from './game/game';
import { Input } from './input';
import { Hud } from './ui/hud';
import { CHAR_IDS } from './gfx/characters';
import { SYNTH_H, SYNTH_W, SynthPanel } from './ui/synthPanel';
import { World } from './world/world';

const worldCanvas = document.getElementById('world') as HTMLCanvasElement;
const hudCanvas = document.getElementById('hud') as HTMLCanvasElement;
const synthCanvas = document.getElementById('synth') as HTMLCanvasElement;

const eng = new AudioEngine();
const world = new World(worldCanvas);
const input = new Input();
const game = new Game(eng, world, input);
const hud = new Hud(hudCanvas, game);
const synth = new SynthPanel(synthCanvas, game);

const params = new URLSearchParams(location.search);
game.debug = params.has('debug');
(window as unknown as { __asr: unknown }).__asr = { game, world, eng, hud, synth, windows: { perfect: PERFECT_WIN, good: GOOD_WIN, okWhenSeq: true } };

// l'audio parte solo dopo un gesto dell'utente
const unlock = () => {
  eng.resume();
};
window.addEventListener('pointerdown', unlock);
window.addEventListener('keydown', unlock);

let starting = false;
hud.onStart = () => {
  if (starting) return;
  starting = true;
  if (game.phase === 'title') hud.beginTitleOut();
  eng.sfxSpinUp();
  eng.resume().finally(() => {
    game.startRun().finally(() => {
      starting = false;
    });
  });
};
window.addEventListener('keydown', (e) => {
  if (game.phase !== 'title') return;
  if (e.code === 'Space' || e.code === 'Enter') hud.onStart();
  const i = CHAR_IDS.indexOf(game.charId);
  if (e.code === 'ArrowLeft') game.setChar(CHAR_IDS[(i + CHAR_IDS.length - 1) % CHAR_IDS.length]);
  if (e.code === 'ArrowRight') game.setChar(CHAR_IDS[(i + 1) % CHAR_IDS.length]);
  const d = /^Digit([1-9])$/.exec(e.code);
  if (d && parseInt(d[1], 10) <= CHAR_IDS.length) game.setChar(CHAR_IDS[parseInt(d[1], 10) - 1]);
});

// pausa automatica se la scheda va in background
document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.phase === 'playing' && !game.paused) game.togglePause();
});

// --------------------------------------------------------------- pannello synth: animazione apertura
let synthOpenAmt = 0;
let synthScale = 2;
function layoutSynth() {
  const W = window.innerWidth;
  const H = window.innerHeight;
  synthScale = Math.max(1, Math.floor(Math.min(W / SYNTH_W, (H * 0.64) / SYNTH_H)));
  synthCanvas.style.width = `${SYNTH_W * synthScale}px`;
  synthCanvas.style.height = `${SYNTH_H * synthScale}px`;
}
let lastSynthOpen = false;
let lastShopOpen = false;
function animateSynth(dt: number) {
  if (game.synthOpen !== lastSynthOpen) {
    lastSynthOpen = game.synthOpen;
    eng.sfxWoosh(game.synthOpen);
  }
  if (game.shopOpen !== lastShopOpen) {
    lastShopOpen = game.shopOpen;
    eng.sfxWoosh(game.shopOpen, 0.22, 0.16);
  }
  const target = game.synthOpen ? 1 : 0;
  const speed = 6;
  synthOpenAmt = clamp(synthOpenAmt + Math.sign(target - synthOpenAmt) * dt * speed, 0, 1);
  const t = synthOpenAmt;
  // apertura dal basso: sale ruotando in avanti come un coperchio, con un piccolo rimbalzo
  const e = game.synthOpen ? 1 - Math.pow(1 - t, 3) * (1 - 1.7 * t * (1 - t)) : t * t;
  const rot = (1 - e) * 72;
  const ty = (1 - e) * 105;
  synthCanvas.style.transform = `translateY(${ty}%) rotateX(${rot}deg)`;
  synthCanvas.style.visibility = t > 0.001 ? 'visible' : 'hidden';
  synthCanvas.style.pointerEvents = game.synthOpen ? 'auto' : 'none';
}

function resize() {
  world.resize();
  hud.resize();
  layoutSynth();
}
window.addEventListener('resize', resize);
resize();

let last = performance.now();
let errors = 0;
function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  try {
    game.update(dt);
    world.render();
    hud.draw(dt);
    game.uiBlock = !!hud.gui.hot;
    animateSynth(dt);
    if (synthOpenAmt > 0.001) synth.draw(dt);
  } catch (err) {
    // un errore in un frame non deve congelare il gioco
    if (errors++ < 5) console.error(err);
  }
}
requestAnimationFrame(frame);
