// Simulatore di playtest: un bot gioca in tempo virtuale accelerato, audio silenziato.
// Si inietta nella pagina del gioco e si lancia con window.runSim(opts).
window.runSim = async function (opts) {
  const o = Object.assign(
    {
      skill: 'skilled', // skilled | average | casual
      maxWave: 10,
      maxMinutes: 25,
    },
    opts || {},
  );
  const P = {
    skilled: { think: 1, wrongPick: 0.0, seqP: 0.92, sigma: 0.05, greed: 1, anticipate: true, thinkDelay: 0.3 },
    average: { think: 2, wrongPick: 0.12, seqP: 0.75, sigma: 0.09, greed: 0.6, anticipate: true, thinkDelay: 0.8 },
    casual: { think: 4, wrongPick: 0.25, seqP: 0.55, sigma: 0.13, greed: 0.35, anticipate: false, thinkDelay: 1.5 },
  }[o.skill];

  const { game, eng } = window.__asr;
  window.__simPause = true;
  const noop = () => {};
  for (const k of Object.getOwnPropertyNames(Object.getPrototypeOf(eng))) {
    if (/^(drum|crash|riser|impact|arpNote|pad|lead|perc|sfx|stab|shaker|setCalm|setDelay)/.test(k)) eng[k] = noop;
  }
  eng.voice.rampEnv = noop;
  eng.voice.setRoot = noop;
  eng.voice.silence = noop;
  eng.voice.apply = function (p, t) {
    this.lfoStart = t;
  };
  let vt = 1000;
  Object.defineProperty(eng, 'now', { get: () => vt, configurable: true });
  Object.defineProperty(eng, 'latency', { get: () => 0, configurable: true });
  eng.resume = async () => {};
  await game.startRun();
  clearInterval(game.tr.timer);
  if (typeof o.push === 'number') game.staged.filter.push = o.push;

  const input = game.input;
  const dmgBy = {};
  const origOnBeat = game.onBeat.bind(game);
  game.onBeat = function (ev) {
    if (game.phase === 'playing') for (const e of game.enemies) if (e.attacking && e.stunT <= 0 && e.def.target === 'console') dmgBy[e.def.kind] = (dmgBy[e.def.kind] || 0) + e.def.dmg;
    return origOnBeat(ev);
  };
  const origOnBar = game.onBar.bind(game);
  game.onBar = function (ev) {
    if (game.phase === 'playing') for (const e of game.enemies) if (e.def.boss && e.attacking && e.stunT <= 0) dmgBy[e.def.kind] = (dmgBy[e.def.kind] || 0) + e.def.dmg;
    return origOnBar(ev);
  };
  const WAVES = ['sine', 'square', 'saw', 'tri'];
  const keys = ['KeyW', 'KeyA', 'KeyS', 'KeyD'];
  const setMove = (dx, dz) => {
    for (const k of keys) input.down.delete(k);
    if (dx > 0.2) input.down.add('KeyD');
    if (dx < -0.2) input.down.add('KeyA');
    if (dz > 0.2) input.down.add('KeyS');
    if (dz < -0.2) input.down.add('KeyW');
  };
  const BOOTH = { x: 0, z: -1.0 };
  // torna alla postazione girando attorno a console e casse
  const goBooth = () => {
    const px = game.px;
    const pz = game.pz;
    if (pz > -0.75 && Math.abs(px) < 3.7) {
      const side = px >= 0 ? 1 : -1;
      if (Math.abs(px) < 3.5) setMove(side * 3.8 - px, 0.6 - pz > 0 && pz < 1.2 ? 0 : 0);
      else setMove(0, -1.4 - pz);
      return false;
    }
    if (pz > -0.75) {
      setMove(0, -1.4 - pz);
      return false;
    }
    const dx = BOOTH.x - px;
    const dz = BOOTH.z - pz;
    if (Math.hypot(dx, dz) < 0.4) {
      setMove(0, 0);
      return true;
    }
    setMove(dx, dz);
    return false;
  };

  const stats = [];
  let cur = null;
  let bot = { mode: 'console', target: null, outT: 0, lastThinkBar: -99, qteDone: false, qteDelay: 0 };
  const startWave = () => {
    cur = {
      wave: game.run.wave,
      t0: vt,
      hp0: game.run.consoleHp,
      hpMax: game.run.consoleMax,
      minHp: game.run.consoleHp,
      kills0: game.run.kills,
      vinyl0: game.run.vinylTotal,
      ko: 0,
      fills: [],
      drops: [],
      bossT: null,
      bossAlive: false,
      matchedTime: 0,
      fightTime: 0,
    };
  };
  const endWave = (result) => {
    if (!cur) return;
    const by = Object.entries(dmgBy).map(([k, v]) => k + ':' + v).join(' ');
    for (const k of Object.keys(dmgBy)) delete dmgBy[k];
    stats.push({
      minDist: cur.minDist !== undefined ? +cur.minDist.toFixed(1) : null,
      avgDist: cur.distN ? +(cur.distSum / cur.distN).toFixed(1) : null,
      nearPlayer: +(cur.nearPlayer || 0).toFixed(1),
      maxAlive: cur.maxAlive || 0,
      by,
      wave: cur.wave,
      secs: +(vt - cur.t0).toFixed(1),
      dmg: Math.round(cur.hp0 - game.run.consoleHp),
      hpEnd: Math.round(game.run.consoleHp),
      minHpPct: Math.round((cur.minHp / cur.hpMax) * 100),
      kills: game.run.kills - cur.kills0,
      vinyl: game.run.vinylTotal - cur.vinyl0,
      ko: cur.ko,
      fills: cur.fills.join(','),
      drops: cur.drops.join(','),
      bossSecs: cur.bossT,
      matchPct: cur.fightTime > 0 ? Math.round((cur.matchedTime / cur.fightTime) * 100) : 0,
      result: cur.deaths ? 'DEAD x' + cur.deaths : result,
      deaths: cur.deaths || 0,
      speaker: game.run.speakerLevel,
      console: game.run.consoleTier,
      unlocks: [...game.run.unlocks].join('+'),
    });
    cur = null;
  };

  // valutazione delle minacce: quale forma d'onda serve adesso
  const threatOrder = () => {
    const score = { sine: 0, square: 0, saw: 0, tri: 0 };
    for (const e of game.enemies) {
      const d = Math.hypot(e.x, e.z);
      let w = (e.hp / 20) * (1 / (1 + d / 5));
      if (e.def.target === 'player') w *= 1.3;
      if (e.def.boss) {
        w = 6;
        const age = game.bar - e.spawnBar;
        const cyc = e.def.cycleBars || 4;
        const left = cyc - (((age % cyc) + cyc) % cyc);
        if (P.anticipate && left === 1 && game.sib >= 4) {
          score[e.nextWeak] += w;
          continue;
        }
      }
      score[e.weak] += w;
    }
    // anche i gruppi in arrivo pesano un po'
    for (const u of game.upcoming()) {
      if (u.inBars <= 1) {
        const def = { hum: 'sine', glitch: 'square', shred: 'saw', wobbler: 'tri', mini: 'tri' }[u.kind];
        if (def) score[def] += u.count * 0.15;
      }
    }
    return WAVES.slice().sort((a, b) => score[b] - score[a]).filter((w) => score[w] > 0);
  };

  const think = () => {
    if (!game.docked) return;
    const order = threatOrder();
    if (!order.length) return;
    let first = order[0];
    if (Math.random() < P.wrongPick) first = WAVES[Math.floor(Math.random() * 4)];
    const s = game.staged;
    s.osc1.wave = first;
    s.osc1.level = 0.85;
    if (game.run.has('osc2')) {
      s.osc2.on = true;
      s.osc2.wave = order[1] || (first === 'sine' ? 'square' : 'sine');
      s.osc2.level = 0.6;
    }
    if (game.run.has('arp')) {
      s.arp.on = true;
      s.arp.wave = order[2] || order[1] || first;
    }
    if (game.run.has('reso')) s.filter.reso = 0.5;
    if (typeof o.push === 'number') s.filter.push = o.push;
  };

  const buy = () => {
    const r = game.run;
    if (r.consoleHp < r.consoleMax * 0.6) game.buyRepair();
    if (r.consoleHp < r.consoleMax * 0.6) game.buyRepair();
    const prio = ['osc2', 'power', 'arp', 'headroom', 'drumbus', 'reso', 'gate16', 'heart', 'magnet', 'wireless', 'shoes'];
    for (let pass = 0; pass < 6; pass++) {
      for (const id of prio) {
        const it = game.offers.find((x) => x.id === id);
        if (it && r.vinyl >= it.cost + 10) game.buyItem(it);
      }
      if (r.speakerLevel < 10 && r.vinyl >= game.speakerUpgradeCost()) game.buySpeaker();
      if (r.consoleTier < 4 && r.speakerLevel >= 3 && r.vinyl >= game.consoleUpgradeCost()) game.buyConsole();
      if (r.vinyl > 60 && game.rerollCost <= 9) game.reroll();
    }
  };

  const dt = 1 / 60;
  const maxFrames = o.maxMinutes * 60 * 60;
  let lastWave = 0;
  let wasKO = false;
  let interT = 0;
  for (let i = 0; i < maxFrames; i++) {
    vt += dt;
    game.tr.tick();

    // ---------------- bot
    const ph = game.phase;
    if (ph === 'playing') {
      if (game.run.wave !== lastWave) {
        if (cur) endWave('ok');
        lastWave = game.run.wave;
        startWave();
      }
      if (cur) {
        cur.minHp = Math.min(cur.minHp, game.run.consoleHp);
        if (game.run.consoleHp < 12) {
          // "morte" virtuale: contiamo e ricarichiamo per misurare le ondate successive
          cur.deaths = (cur.deaths || 0) + 1;
          cur.hp0 += game.run.consoleMax - game.run.consoleHp;
          game.run.consoleHp = game.run.consoleMax;
        }
        if (game.isKO && !wasKO) cur.ko++;
        const boss = game.enemies.find((e) => e.def.boss);
        if (boss && !cur.bossAlive) {
          cur.bossAlive = true;
          cur.bossT0 = vt;
        }
        if (cur.bossAlive && !boss) {
          cur.bossAlive = false;
          cur.bossT = +(vt - cur.bossT0).toFixed(1);
        }
        for (const e of game.enemies) {
          if (e.def.boss) continue;
          const d = Math.hypot(e.x, e.z);
          if (cur.minDist === undefined || d < cur.minDist) cur.minDist = d;
          cur.distSum = (cur.distSum || 0) + d;
          cur.distN = (cur.distN || 0) + 1;
          if (e.def.target === 'player') {
            const dp = Math.hypot(e.x - game.px, e.z - game.pz);
            if (dp < 1.2) cur.nearPlayer = (cur.nearPlayer || 0) + dt;
          }
        }
        cur.maxAlive = Math.max(cur.maxAlive || 0, game.enemies.length);
        if (game.enemies.length) {
          cur.fightTime += dt;
          const p = game.live;
          const top = threatOrder()[0];
          if (top && (p.osc1.wave === top || (p.osc2.on && game.run.has('osc2') && p.osc2.wave === top))) cur.matchedTime += dt;
        }
      }
      wasKO = game.isKO;
      // pensa ogni N battute (con un ritardo di reazione)
      if (game.bar - bot.lastThinkBar >= P.think && game.sib >= Math.round(P.thinkDelay * 4)) {
        bot.lastThinkBar = game.bar;
        think();
      }
      // QTE
      const q = game.qte;
      if (q && q.stage === 'input') {
        if (bot.mode !== 'console') bot.mode = 'return';
        if (game.docked) {
          if (!bot.qteDone) {
            bot.qteDone = true;
            bot.qteOk = Math.random() < P.seqP;
            bot.qteErr = (Math.random() + Math.random() + Math.random() - 1.5) * 2 * P.sigma;
          }
          if (bot.qteOk && q.idx < q.seq.length && game.now > q.start + 0.6) q.idx = q.seq.length;
          if (game.now >= q.target + bot.qteErr && !q.pressed) {
            q.pressed = true;
            const err = bot.qteErr;
            const W = window.__asr.windows || { perfect: 0.065, good: 0.15 };
            let res = 'MISS';
            if (q.idx >= q.seq.length) res = Math.abs(err) <= W.perfect ? 'PERFECT' : Math.abs(err) <= W.good ? 'GOOD' : (W.okWhenSeq ? 'OK' : 'MISS');
            game.qteResolve(res, err);
            (q.kind === 'fill' ? cur.fills : cur.drops).push(res[0]);
          }
        }
      } else if (!q) bot.qteDone = false;
      // drop quando l'hype e pieno
      if (game.dropReady && game.docked && !game.qte && !game.tr.dropRequested && !game.dropArmed) game.armDrop();
      // movimento: raccolta vinili quando e sicuro
      if (bot.mode === 'console') {
        if (game.loot.length && Math.random() < 0.02 * P.greed && game.run.consoleHp > game.run.consoleMax * 0.35 && !game.qte) {
          let best = null;
          let bd = 1e9;
          for (const l of game.loot) {
            const d = Math.hypot(l.x - BOOTH.x, l.z - BOOTH.z);
            const danger = game.enemies.some((e) => Math.hypot(e.x - l.x, e.z - l.z) < 3);
            if (!danger && d < 9 && d < bd) {
              bd = d;
              best = l;
            }
          }
          if (best) {
            bot.mode = 'loot';
            bot.target = best;
            bot.outT = 0;
          }
        }
        goBooth();
      } else if (bot.mode === 'loot') {
        bot.outT += dt;
        const t = bot.target;
        if (!t || !game.loot.includes(t) || bot.outT > 3) bot.mode = 'return';
        else setMove(t.x - game.px, t.z - game.pz);
        if (game.enemies.some((e) => e.def.target === 'player' && Math.hypot(e.x - game.px, e.z - game.pz) < 3)) bot.mode = 'return';
      } else if (bot.mode === 'return') {
        if (goBooth()) bot.mode = 'console';
      }
    } else if (ph === 'intermission') {
      if (cur) endWave('ok');
      interT += dt;
      // raccoglie i vinili rimasti, poi compra e riparte
      game.shopOpen = false;
      if (game.loot.length && interT < 12) {
        const l = game.loot[0];
        setMove(l.x - game.px, l.z - game.pz);
      } else {
        if (goBooth()) {
          buy();
          think();
          interT = 0;
          if (game.run.wave >= o.maxWave) break;
          game.nextWave();
        }
      }
    } else if (ph === 'gameover') {
      endWave('DEAD');
      break;
    } else if (ph === 'victory') {
      endWave('WIN');
      break;
    }
    game.update(dt);
    if (i % 900 === 0) await new Promise((r) => setTimeout(r, 0));
  }
  if (cur) endWave('timeout');
  stats.push({ final: true, phase: game.phase, wave: game.run.wave, vt: Math.round(vt - 1000), interT, bar: game.bar, enemies: game.enemies.length, pending: game.pendingSpawns.length, spawnsDone: game.spawnsDone, waveActive: game.waveActive });
  return stats;
};
