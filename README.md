# ASR — Attack · Sustain · Release

Roguelite musicale top-down in pixel art. Sei un compositore emo alla console di un rave abbandonato: programmi al volo un sintetizzatore (forme d'onda, inviluppo ASR, filtro, LFO, drum loop, arpeggiatore) per respingere ondate di mostri del rumore, ognuno sensibile a una forma d'onda.

**Playtest 0.1.0**: 10 ondate, 2 boss, negozio roguelite, 10 modelli di casse, 4 console, QTE di fill e drop, due generi (BASS 140 e DARK 115), keytar direzionale, tre personaggi (DJ MIKO, KIKA, NINA) scelti dal menu CDJ. Il game design completo è in [`docs/GDD.md`](docs/GDD.md).

## Avvio

Serve Node 20 o superiore.

```bash
npm install
npm run dev      # server di sviluppo su http://localhost:5173
npm run build    # typecheck + build di produzione in dist/
npm run preview  # serve la build
```

Consigliate le cuffie: il basso a 140 BPM è sintetizzato in tempo reale con Web Audio.

## Comandi

| Tasto | Azione |
|---|---|
| WASD | muovi · alla console, durante un QTE: sequenza |
| TAB | apri/chiudi il synth (solo alla console) |
| 1-0 / SHIFT+1-0 | carica / salva preset |
| SPAZIO | colpo sul beat nei QTE · avvia il DROP |
| Mouse (tieni premuto) | keytar: arpeggi a tempo verso il cursore |
| Rotella | zoom (da top-down a vista inclinata) |
| B / INVIO | negozio / prossima ondata (tra le ondate) |
| ESC | chiudi pannelli · pausa |
| Q / E / R | poteri (si comprano nel negozio): TAPE STOP, SCRATCH, REWIND |
| M | muto |

Aggiungendo `?debug` all'URL si attivano le scorciatoie di test: F2 = +200 vinili, F3 = uccidi tutti, F4 = hype pieno, F6 = drum fill alla prossima battuta.

## Struttura

```
src/
  audio/      motore audio, transport a tempo e arrangiatore (sezioni, accordi, melodie)
  core/       dati di bilanciamento (config.ts) e modello della patch del synth
  game/       logica di gioco, ondate, nemici, QTE, negozio
  gfx/        pixel art generata via codice: font bitmap, sprite, casse, console, ambiente
  world/      scena Three.js: camera inclinabile, sprite billboard, aura, anelli, particelle
  ui/         GUI immediate-mode, synth ASR-01, HUD, menu CDJ
```

Tutti i numeri di bilanciamento sono in `src/core/config.ts`.

## Playtest di bilanciamento automatici

`tools/balance/` contiene un bot che gioca le 10 ondate in tempo accelerato (audio silenziato) con tre livelli di abilità e stampa, per ogni ondata, durata, HP minimo della console, "morti", vinili, precisione dei QTE e chi ha fatto danni.

```bash
npm i -D playwright && npx playwright install chromium   # una volta
npm run dev                                                # in un altro terminale
node tools/balance/run.cjs skilled,average,casual 4 prova
```

I risultati completi finiscono in `balance-prova.json`.
