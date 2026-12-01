// Playtest di bilanciamento automatici.
// Uso: npm run dev (in un altro terminale), poi (PUSH=0.5 per fissare la manopola PUSH)
//   node tools/balance/run.cjs [skilled,average,casual] [partite per livello] [nome-output]
// Richiede Playwright (npm i -D playwright && npx playwright install chromium).
const { chromium } = require('playwright');
const fs = require('fs');
const URL = process.env.ASR_URL || 'http://localhost:5173/';
const SIM = fs.readFileSync(__dirname + '/sim.js', 'utf8');
const skills = (process.argv[2] || 'skilled,average,casual').split(',');
const runs = parseInt(process.argv[3] || '3', 10);
const tag = process.argv[4] || 'run';
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const all = {};
  for (const skill of skills) {
    all[skill] = [];
    for (let r = 0; r < runs; r++) {
      const page = await browser.newPage({ viewport: { width: 800, height: 450 } });
      const errs = [];
      page.on('pageerror', (e) => errs.push(e.message));
      await page.addInitScript(() => {
        const raf = window.requestAnimationFrame.bind(window);
        window.requestAnimationFrame = (cb) => raf((t) => { if (!window.__simPause) cb(t); else window.requestAnimationFrame(cb); });
      });
      await page.goto(URL, { waitUntil: 'load' });
      await page.waitForTimeout(400);
      await page.evaluate(SIM);
      const t0 = Date.now();
      const stats = await page.evaluate(([s, push]) => window.runSim({ skill: s, push }), [skill, process.env.PUSH !== undefined ? parseFloat(process.env.PUSH) : null]);
      all[skill].push(stats);
      const real = stats.filter((x) => !x.final); const last = real[real.length - 1]; const fin = stats.find((x) => x.final); const totalDeaths = real.reduce((a, x) => a + (x.deaths || 0), 0);
      console.log(`${skill} #${r + 1}: ondata ${last ? last.wave : '?'} morti ${totalDeaths} fine=${JSON.stringify(fin)} in ${((Date.now() - t0) / 1000).toFixed(0)}s reali` + (errs.length ? ' ERR ' + errs.slice(0, 2).join(' | ') : ''));
      await page.close();
    }
  }
  fs.writeFileSync(`balance-${tag}.json`, JSON.stringify(all, null, 1));
  // tabella riassuntiva: media per ondata
  for (const skill of skills) {
    console.log(`\n=== ${skill} (${runs} run) ===`);
    console.log('ond | dist min | dist media | vivi max | vicino al giocatore s');
    for (let w = 1; w <= 10; w++) {
      const rows = all[skill].map((st) => st.find((x) => x.wave === w)).filter(Boolean);
      if (!rows.length) continue;
      const f = (k) => rows.map((x) => x[k]).join('/');
      console.log(`${String(w).padStart(3)} | ${f('minDist')} | ${f('avgDist')} | ${f('maxAlive')} | ${f('nearPlayer')}`);
    }
    console.log('ond | sec | danni | hp min% | morti | vinili | KO | match% | boss sec | fill | drop');
    for (let w = 1; w <= 10; w++) {
      const rows = all[skill].map((st) => st.find((x) => x.wave === w)).filter(Boolean);
      if (!rows.length) continue;
      const avg = (k) => (rows.reduce((a, x) => a + (x[k] || 0), 0) / rows.length).toFixed(0);
      const deaths = rows.reduce((a, x) => a + (x.deaths || 0), 0);
      const boss = rows.filter((x) => x.bossSecs).map((x) => x.bossSecs);
      console.log(`${String(w).padStart(3)} | ${avg('secs').padStart(3)} | ${avg('dmg').padStart(5)} | ${avg('minHpPct').padStart(7)} | ${String(deaths).padStart(5)} | ${avg('vinyl').padStart(6)} | ${avg('ko').padStart(2)} | ${avg('matchPct').padStart(6)} | ${(boss.length ? (boss.reduce((a, b) => a + b, 0) / boss.length).toFixed(0) : '-').padStart(8)} | ${rows.map((x) => x.fills).join('/')} | ${rows.map((x) => x.drops).join('/')} | ${rows.map((x) => x.by).filter(Boolean).join(' / ')}`);
    }
  }
  await browser.close();
})();
