# ASR — Attack · Sustain · Release

**Game design document — playtest 0.1.0**

Roguelite musicale top-down in pixel art. Sei un compositore emo che, da una console DJ al centro di un rave abbandonato, programma al volo un sintetizzatore per respingere ondate di mostri del rumore. Ogni mostro è sensibile a una forma d'onda.

---

## 1. Decisioni prese

| Tema | Decisione |
|---|---|
| Tecnologia | Web, TypeScript + Three.js + Web Audio (il synth suona davvero) |
| Input | Tastiera + mouse. Mobile più avanti |
| Synth principale | **Drone** continuo sull'OSC 1; l'**ARP** (sequencer a 16 passi) si sblocca |
| Synth aperto | Il gioco **non si ferma** mai |
| Progressione | **Run roguelite** con negozio tra le ondate. Campagna (meta permanente + livelli fissi) in futuro |
| Personaggio | **Si muove** con WASD, ma **programma solo alla console** |
| Bersagli dei nemici | Misto: alcuni puntano alla console, altri inseguono il giocatore |
| QTE | Sequenza di tasti, poi **SPAZIO sul primo beat** della battuta dopo (Perfect / Good / Miss) |
| Tasti QTE | **WASD, solo alla console** (lontano dalla console WASD muove) |
| Generi | **BASS 140** e **DARK 115** (darksynth), cambiabili dal synth a inizio battuta. Altri in futuro |
| Ambientazione | Capannone rave abbandonato, mostri del rumore colorati per debolezza |
| Camera | Top-down; zoomando si inclina come le mappe (rotella) |
| Menu iniziale | Un CDJ in metallo spazzolato: il tasto **PLAY/PAUSE** illuminato avvia la partita |

---

## 2. Ciclo di gioco

1. L'ondata parte dopo 2 battute di count-in.
2. I nemici entrano dai bordi a gruppi, sincronizzati con le battute. L'HUD avvisa **4 battute prima** con tipo, debolezza e numero.
3. Alla console programmi il synth (TAB). Ogni modifica va **in coda** e si applica **a tempo**: di base a fine battuta (le manopole lampeggiano in ambra finché non sono applicate).
4. I nemici morti lasciano **vinili** (la valuta) da raccogliere a piedi: rischio contro ricompensa.
5. Ondata superata → **backstage/negozio** → ondata successiva (INVIO).
6. Game over quando la console arriva a 0 HP. Se il giocatore va K.O. torna alla console dopo 2 battute (e la console perde 8 HP).
7. **Ondata 5** boss FEEDBACK, **ondata 10** boss LARSEN (fine del playtest). Poi modalità endless opzionale.

---

## 3. Il synth ASR-01

Il pannello si apre dal basso ruotando in avanti come un coperchio. È in stile VST, in pixel art skeuomorfica: manopole cromate con anello LED, levette, pad gommosi, display VFD, VU meter analogico.

### Moduli

| Modulo | Controlli | Effetto in gioco |
|---|---|---|
| **OSC 1** | Forma d'onda (SINE / SQUARE / SAW / TRI), LEVEL | Aura di danno attorno alla console |
| **OSC 2** 🔒 | ON, forma d'onda, ottava, LEVEL | Seconda forma d'onda nell'aura: copre due tipi di nemico |
| **ENVELOPE ASR** | ATTACK, SUSTAIN, RELEASE, GATE (HOLD, 1/1 … 1/16🔒) | Dà forma nel tempo al danno dell'aura (vedi §4) |
| **FILTER** | CUTOFF, RESO 🔒 | Cutoff: raggio contro concentrazione. Reso: il bordo brucia |
| **LFO** 🔒 | ON, RATE (1/1…1/16), DEPTH, TARGET (CUTOFF / AMP) | CUTOFF: l'aura "respira" e arriva più lontano. AMP: colpi wub a tempo |
| **DRUM LOOP** | Loop (◀ ▶), LEVEL | Onde di batteria che si propagano dal centro |
| **ARP** 🔒 | ON, forma d'onda, RATE, LEVEL, 16 passi con nota | Ogni nota spara un dardo a ricerca |
| **PRESET** | 10 slot | `1-0` carica, `SHIFT+1-0` salva (salvati nel browser) |

🔒 = si sblocca nel negozio.

### Mix e limiter
Ogni sorgente (oscillatori, batteria, arp) occupa una parte dell'**headroom** del mix (VU meter). Oltre il 100% il **limiter** abbassa *tutti* i danni in proporzione. Casse migliori e il LIMITER MASTERING alzano l'headroom. I transienti (PUNCH, onde di batteria) costano poco headroom: un inviluppo "pluck" è efficiente, un "pad" pieno copre di più ma consuma il mix.

---

## 4. Forme d'onda, inviluppo e danni

### Debolezze
- Nemico debole a quella forma d'onda: **danno ×2**. Altrimenti: **×0.5**.
- Le onde di batteria sono neutre (×1), ma l'armatura le riduce.

| Forma d'onda | Colore | Tratto speciale |
|---|---|---|
| SINE | ciano | raggio dell'aura +10% |
| SQUARE | magenta | punch ×1.5 |
| SAW | arancione | ignora l'armatura |
| TRI | lime | rallenta i nemici nell'aura |

### Inviluppo ASR
- **ATTACK corto (PUNCH)**: a ogni apertura del gate, colpo istantaneo e spinta verso l'esterno. Il danno del punch è normalizzato sul gate: gate veloci danno colpi più piccoli ma più frequenti.
- **ATTACK lungo (SWELL)**: durante la salita l'aura **risucchia** i nemici verso il centro.
- **SUSTAIN**: livello del danno continuo mentre il gate è aperto.
- **RELEASE**: quanto resta accesa l'aura dopo la chiusura del gate.
- **GATE**: ogni quanto si riapre l'inviluppo. HOLD = drone puro.

### Cutoff
Aperto = aura grande (raggio ×1.35) ma danno diluito (×0.75). Chiuso = aura piccola (×0.65) e concentrata (×1.4).

### Batteria
Ogni colpo genera un anello che parte dal centro e colpisce una volta ogni nemico che attraversa.

| Strumento | Danno | Portata | Note |
|---|---|---|---|
| HI-HAT | 0.7 | 4.5 | tante onde piccole e veloci |
| KICK | 4 | 8.5 | spinta |
| 808 | 7 | 12 | onda lenta, spessa, potente |
| SNARE / CLAP | 3 / 2.5 | 7.5 / 7 | |
| GATED SNARE | 5.5 | 10 | darksynth |

DARK 115: anelli +22% danno e +18% portata (compensa il tempo più lento).

### Loop

| Loop | Genere | Stato | Bonus |
|---|---|---|---|
| TRAP HATS | BASS | iniziale | onde piccole e fitte |
| HALFTIME 808 | BASS | negozio | onde rade e potenti |
| RIDDIM | BASS | negozio, aggressivo | gli anelli rallentano |
| DNB ROLLER | BASS | negozio, aggressivo | anelli +50% velocità |
| FOUR ON FLOOR | DARK | iniziale | cassa dritta |
| GATED 80S | DARK | negozio | rullante: portata +30% |
| EBM STOMP | DARK | negozio, aggressivo | kick a doppia spinta |

---

## 5. Nemici (mostri del rumore)

| Nemico | Debolezza | Bersaglio | Note |
|---|---|---|---|
| HUM | SINE | console | blob lento, avanza a scatti sul beat |
| GLITCH | SQUARE | **giocatore** | si teletrasporta ogni 2 beat |
| SHRED | SAW | console | velocissimo, armatura −40% |
| WOBBLER | TRI | console | grosso, si divide in 2 MINI WOB |
| FEEDBACK (boss) | cambia ogni 4 battute | console | evoca HUM. Avviso 1 battuta prima |
| LARSEN (boss) | cambia ogni 2 battute | console | evoca GLITCH |

La vita dei nemici cresce dell'11% per ondata. I nemici colpiti con la forma d'onda giusta emettono scintille del loro colore, così si capisce subito se il synth è impostato bene.

---

## 6. Quick time event

- **DRUM FILL**: compare casualmente ogni 10-18 battute. Hai una battuta per digitare 4 tasti WASD, poi SPAZIO sul primo beat. Con Perfect o Good parte un fill di tom e rullante con anelli potenziati (×2.2 / ×1.4) e un po' di hype.
- **DROP**: la barra HYPE si riempie uccidendo nemici. Quando è piena, SPAZIO alla console avvia un **build-up** di 2 battute (riser + rullata). Digiti 6 tasti e premi SPAZIO sul drop.
  - Perfect: forte danno a tutti, stordimento, **danni ×2 per 2 battute**.
  - Good: danno medio, ×1.5.
  - Miss: drop moscio.
- Finestre di timing: Perfect ±65 ms, Good ±150 ms (compensando la latenza audio).

---

## 7. Negozio (backstage)

- **Casse** (10 modelli): casse da PC → boombox → monitor da scaffale → monitor da studio → PA su asta → sub + top → line array → muro di casse → bass bin a tromba → totem neon. Ogni livello aumenta headroom, raggio dell'aura, portata e danno degli anelli. Il cambio di modello ha una transizione: la vecchia cassa lampeggia e svanisce, la nuova cade dall'alto con polvere e scossone.
- **Console** (4 modelli): controller USB → giradischi + mixer → booth pro → torre modulare. Le modifiche si applicano ogni 1 battuta → 1/2 → 1 beat → 1/16, e la console guadagna HP.
- **Ripara console**: +30 HP.
- **Offerte casuali** (3, con reroll): OSC 2, LFO, ARP, RESONANCE, GATE 1/16, MIDI WIRELESS (carica i preset lontano dalla console), loop, magnete per vinili, sneakers, +1 cuore, valvole calde (+15% aura), drum bus comp (+15% batteria), limiter mastering (+0.15 headroom).

---

## 8. Comandi (tastiera)

| Tasto | Azione |
|---|---|
| WASD | muovi · alla console, durante un QTE: sequenza |
| TAB | apri/chiudi il synth (solo alla console) |
| 1-0 / SHIFT+1-0 | carica / salva preset |
| SPAZIO | colpo sul beat nei QTE · avvia il DROP |
| Rotella | zoom (la camera si inclina) |
| B / INVIO | negozio / prossima ondata (tra le ondate) |
| ESC | chiudi pannelli · pausa |
| M | muto |

Sul synth: trascina le manopole in verticale (SHIFT = regolazione fine), rotella per ritoccare, doppio click per il valore di default.

---

## 9. Direzione artistica

- Pixel art 2D con contorno nero e personaggi chibi, in stile "prison sim" anni 2010. Sprite billboard su un mondo 3D renderizzato a bassa risoluzione (circa 290 px di altezza) e ingrandito con filtro nearest.
- Palette "tamarra": neon rosa, ciano, lime, viola su cemento scuro. Retini ordinati (Bayer) al posto delle sfumature.
- Personaggio: vestito di nero, ciuffo emo nero che copre un occhio, cuffie rosa al collo, cintura borchiata, sneakers bianche e nere.
- Tutta la grafica è generata via codice (`src/gfx/*`): si può sostituire con asset disegnati a mano senza cambiare la logica.

---

## 10. Fuori dallo scope di 0.1.0 (idee annotate)

- Campagna con meta-progressione permanente e livelli fissi.
- Altri generi (techno, DnB a 174, synthwave…).
- Controlli mobile / touch, supporto gamepad.
- Calibrazione della latenza per i QTE nelle opzioni.
- Altri personaggi, altre arene.
