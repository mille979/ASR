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
| Camera | Sempre un po' inclinata (80° da lontano, 42° da vicino); si inclina già dai primi scatti di rotella |
| Pausa | Un pezzo di CDJ: il tasto PLAY/PAUSE lampeggia come su un deck fermo e un click riprende |
| Menu iniziale | Un CDJ in metallo spazzolato: il tasto **PLAY/PAUSE** illuminato avvia la partita, gli hot cue scelgono il personaggio |
| Transizione | Al PLAY il menu si tuffa nel jog e la camera arretra dal piatto della console di gioco fino all'inquadratura normale |
| Personaggi | DJ MIKO, KIKA, NINA: solo estetici |
| Attacco direzionale | Keytar a tracolla: mouse premuto, arpeggi a crome verso il cursore |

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
| **FILTER · PUSH** | CUTOFF, RESO 🔒, PUSH | Cutoff: distanza contro intensità. Reso: il bordo brucia. Push: spinta contro danno |
| **LFO** 🔒 | ON, RATE (1/1…1/16), DEPTH, TARGET (CUT / AMP / PAN) | CUT: l'aura "respira". AMP: colpi wub a tempo. PAN: l'aura diventa un fascio rotante |
| **DRUM LOOP** | Loop (◀ ▶), LEVEL | Onde di batteria che si propagano dal centro |
| **ARP** 🔒 | ON, forma d'onda, RATE, LEVEL, 16 passi con nota | Ogni nota spara un dardo a ricerca |
| **PRESET** | 10 slot | `1-0` carica, `SHIFT+1-0` salva (salvati nel browser) |

🔒 = si sblocca nel negozio.

### Mix e limiter
Ogni sorgente (oscillatori, batteria, arp) occupa una parte dell'**headroom** del mix (VU meter). Oltre il 100% il **limiter** abbassa *tutti* i danni in proporzione. Casse migliori e il LIMITER MASTERING alzano l'headroom. I transienti (PUNCH, onde di batteria) costano poco headroom: un inviluppo "pluck" è efficiente, un "pad" pieno copre di più ma consuma il mix.

---

## 4. Forme d'onda, inviluppo e danni

### Debolezze
- Nemico debole a quella forma d'onda: **danno ×2**. Altrimenti: **×0.4**.
- Le onde di batteria sono neutre (×1), ma l'armatura le riduce e perdono energia allargandosi (fino a −55% a fine corsa): sono un supporto a media distanza, l'arma principale resta l'aura con la forma d'onda giusta.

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

### Cutoff: intensità contro distanza
Il filtro regola il rapporto intensità/distanza **a energia costante** (raggio × danno resta uguale). I bassi viaggiano lontano, gli alti colpiscono forte da vicino:
- cutoff chiuso (0): raggio ×1.41, danno ×0.71;
- cutoff a metà: raggio ×1, danno ×1;
- cutoff aperto (1): raggio ×0.71, danno ×1.41.

Esempio: invece di 10 danni/s entro 5 caselle, col cutoff basso fa 5 danni/s entro 10. Anche il suono segue: più cupo e "lontano" col cutoff basso.

### PUSH: spinta contro danno
Tutto ciò che spinge indietro i nemici (punch dell'attacco corto, colpi wub dell'LFO, anelli di batteria) passa dalla manopola **PUSH**, che scambia la spinta con il danno:
La curva del danno è esponenziale attorno al default, più ripida verso il basso: abbassare il PUSH deve ripagare davvero.

| PUSH | Spinta | Danno | Carattere (playtest automatici) |
|---|---|---|---|
| 0 | nessuna | ×1.75 | partite rapide (~7 min), boss abbattuti in fretta; punisce chi sbaglia forma d'onda |
| 0.15 | ×0.3 | ×1.37 | |
| 0.3 (default) | ×0.6 | ×1.08 | equilibrato |
| 0.6 | ×1.2 | ×0.84 | orde tenute a bada, partite più lunghe |
| 1 | ×2 | ×0.60 | quasi intoccabile contro le orde, pessimo coi boss (che non si spingono), partite da 16-19 min |

In pratica conviene un preset a PUSH alto per le ondate affollate e uno a PUSH basso per i boss.

Ogni nemico ha una **massa** che divide la spinta: HUM 1.7, WOBBLER 2.4, MINI WOB 1.3, SHRED 1.1, GLITCH 1; i boss non vengono spinti. Gli HUM scattano sul **controtempo**, così non si scontrano più col punch che arriva sul beat. I poteri SCRATCH e REWIND e il DROP spingono sempre, a prescindere dalla manopola.

### LFO su PAN: il fascio rotante
Con target PAN l'aura diventa un **fascio** che ruota attorno alla console, un giro per ciclo di LFO (RATE 1/1 = un giro a battuta). DEPTH lo stringe da 360° fino a 60°. A energia costante, più è stretto più è intenso: dentro il fascio il danno arriva fino a ×3.5, fuori resta il 10%. Il punch colpisce solo dentro il fascio. Nell'audio il drone si sposta davvero tra sinistra e destra, seguendo la direzione del fascio.

### Batteria
Ogni colpo genera un anello che parte dal centro e colpisce una volta ogni nemico che attraversa.

| Strumento | Danno | Portata | Note |
|---|---|---|---|
| HI-HAT | 0.56 | 3.6 | tante onde piccole e veloci |
| KICK | 3.2 | 6.5 | spinta |
| 808 | 5.6 | 8.5 | onda lenta, spessa, potente |
| SNARE / CLAP | 2.4 / 2 | 5.5 / 5 | |
| GATED SNARE | 4.4 | 7.5 | darksynth |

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

| Nemico | Debolezza | Bersaglio | Vita | Velocità | Note |
|---|---|---|---|---|---|
| HUM | SINE | console | 34 | 1.32 | blob, avanza a scatti sul beat |
| GLITCH | SQUARE | **giocatore** | 28 | 2.1 | si teletrasporta ogni 2 beat |
| SHRED | SAW | console | 27 | 2.85 | velocissimo, armatura −40% |
| WOBBLER | TRI | console | 96 | 0.86 | grosso, si divide in 2 MINI WOB |
| FEEDBACK (boss) | cambia ogni **6** battute | console | 660 | 0.38 | evoca 2 HUM ogni 4 battute |
| LARSEN (boss) | cambia ogni **4** battute | console | 1100 | 0.40 | uomo-uccello in giacca che urla nel microfono (omaggio al video di "Larsen" di Caparezza); evoca 2 GLITCH ogni 4 battute |

- La vita dei nemici normali cresce del **19% per ondata**, e il numero di nemici del 6% per ondata.
- I boss crescono solo del 4% per ondata: la sfida è il cambio di debolezza, avvisato una battuta prima.
- I boss **non arrivano alla console**: si fermano sul bordo dell'aura ed emettono un urlo di feedback **una volta per battuta** (4 danni), visibile come un anello rosso. I nemici colpiti con la forma d'onda giusta emettono scintille del loro colore, così si capisce subito se il synth è impostato bene.

---

## 6. Quick time event

- **DRUM FILL**: compare casualmente ogni 10-18 battute. Hai **due battute** per digitare **3 tasti** WASD, poi SPAZIO sul primo beat. Parte un fill di tom e rullante con anelli potenziati (Perfect ×2.2, Good ×1.5, OK ×1.15) e un po' di hype.
- **DROP**: la barra HYPE si riempie uccidendo nemici. Quando è piena, SPAZIO alla console avvia un **build-up** di 2 battute (riser + rullata). Digiti **4 tasti** e premi SPAZIO sul drop.
  - Perfect: forte danno a tutti, stordimento, **danni ×2 per 2 battute**.
  - Good: danno medio, ×1.5 per 2 battute.
  - OK: sequenza giusta ma SPAZIO fuori tempo, drop a metà potenza.
  - Miss: sequenza incompleta, drop moscio.
- Un tasto sbagliato **rompe la combo**: il fill salta e il drop esce moscio. SPAZIO premuto prima di finire la sequenza invece non brucia il tentativo.
- Finestre di timing: Perfect ±90 ms, Good ±200 ms (compensando la latenza audio).

---

## 6a. Keytar: l'attacco direzionale

Il compositore porta a tracolla una **keytar** collegata al synth. È la giustificazione dell'attacco direzionale: mentre la console difende il centro, il performer può suonare dove vuole.

- **Tieni premuto il mouse**: suona un arpeggio a crome sugli accordi del brano (sempre a tempo e intonato) e ogni nota parte verso il cursore come un proiettile.
- Usa la **forma d'onda di OSC 1**, con le stesse debolezze (×2 / ×0.4) e lo stesso tratto contro l'armatura per SAW. Danno base 3.6 a nota, portata 8.5 caselle, colpisce il primo nemico.
- Funziona **ovunque**, anche lontano dalla console: è l'unico modo di difendersi mentre raccogli i vinili o scappi dai GLITCH. Mentre suoni ti muovi un po' più piano (−15%).
- Non suona con il synth o il negozio aperti, durante il K.O. e quando il mouse è su un pulsante.

---

## 6b. Musica: l'arrangiatore

La musica è generata dal vivo e segue la partita, così non ripete per minuti lo stesso giro. Tutto ciò che l'arrangiatore aggiunge è **solo audio**: anelli e danni restano quelli del loop di batteria scelto, quindi il bilanciamento non dipende dalla sezione.

- **Frasi di 8 battute** che si alternano: STROFA → RITORNELLO → VARIAZIONE → CLIMAX, poi da capo. La sezione corrente è indicata sotto il riquadro centrale dell'HUD.
- Ogni sezione ha la sua **progressione di accordi** (quattro per genere, compresa una per il boss) e il suo **giro di basso** sul drone: tonica, ottave, quinte o arpeggio di triade. Il giro scatta su ogni gate dell'inviluppo, o su ogni beat in HOLD.

| Sezione | Strati |
|---|---|
| STROFA | drone + batteria, asciutta |
| RITORNELLO | pad di accordi, melodia con eco a tempo, shaker, swing sugli hi-hat |
| VARIAZIONE | progressione alternativa, stab "supersaw" sui controtempi |
| CLIMAX | progressione di climax, pad + melodia + stab + shaker |
| BREAK | nel backstage: batteria filtrata, pad e melodia rada |
| BOSS | progressione minacciosa, sirena e strati pieni finché il boss è vivo |

- Le melodie usano motivi a domanda e risposta che cambiano a ogni frase. Gli stab e le melodie compaiono solo quando ci sono abbastanza nemici: nelle pause la musica respira.
- Ornamenti: mini-fill a fine frase, crash a inizio frase, riser prima di RITORNELLO e CLIMAX, kick e open-hat di passaggio ogni 4 battute, hi-hat con accenti umanizzati.

---

## 6c. Bilanciamento

Il gioco è tarato con playtest automatici (`tools/balance/`): un bot gioca le 10 ondate in tempo accelerato con tre livelli di abilità. I livelli differiscono per frequenza e ritardo nel cambiare forma d'onda, probabilità di errore e precisione nei QTE. Quando la console sta per cadere il bot conta una "morte" e ricarica, così si misurano anche le ondate successive.

HP minimo della console per ondata (media su 5 partite per livello, dopo l'introduzione di PUSH e masse):

| | Ondate normali | FEEDBACK (5) | LARSEN (10) | Morti (console sotto 12 HP) |
|---|---|---|---|---|
| esperto | 83-100% | 66% | 78% | 0 su 5 partite |
| medio | 60-100% | 51% | 43% | 2 momenti critici all'ondata 10 su 5 partite |
| casual | 73-100% | 60% | 67% | 0 su 5 partite |

Nelle prime versioni i boss facevano crollare la console più volte a partita anche al bot esperto: decine di volte sotto 45 HP, la soglia usata allora. Le ondate normali invece non graffiavano mai la console. Il bot non usa keytar né poteri, quindi un giocatore vero ha margine in più.

Prima i nemici normali morivano in media a 14-15 caselle dalla console, colpiti dagli anelli di batteria quasi appena entrati in campo. Ora arrivano fino a circa 2 caselle, in ondate più lunghe e affollate (fino a ~90 nemici vivi nell'ondata 9). Il bot è più preciso di una persona nel cambiare forma d'onda, quindi una persona sentirà un po' più di pressione.

---

## 7. Negozio (backstage)

- **Casse** (10 modelli): casse da PC → boombox → monitor da scaffale → monitor da studio → PA su asta → sub + top → line array → muro di casse → bass bin a tromba → totem neon. Ogni livello aumenta headroom, raggio dell'aura, portata e danno degli anelli. Il cambio di modello ha una transizione: la vecchia cassa lampeggia e svanisce, la nuova cade dall'alto con polvere e scossone.
- **Console** (4 modelli): controller USB → giradischi + mixer → booth pro → torre modulare. Le modifiche si applicano ogni 1 battuta → 1/2 → 1 beat → 1/16, e la console guadagna HP.
- **Ripara console**: +30 HP.
- **Poteri** (tra le offerte casuali): TAPE STOP (Q), SCRATCH (E), REWIND (R), vedi sotto.
- **Offerte casuali** (3, con reroll): OSC 2, LFO, ARP, RESONANCE, GATE 1/16, MIDI WIRELESS (carica i preset lontano dalla console), loop, magnete per vinili, sneakers, +1 cuore, valvole calde (+15% aura), drum bus comp (+15% batteria), limiter mastering (+0.15 headroom).

---

## 7b. Poteri (tecniche da DJ)

Si comprano nel negozio e si usano con **Q / E / R**. La ricarica si misura in battute ed è visibile negli slot in basso a destra dell'HUD.

| Tasto | Potere | Dove | Ricarica | Effetto |
|---|---|---|---|---|
| Q | TAPE STOP | alla console | 16 battute | la musica rallenta come un nastro che si ferma (filtro e volume giù) e tutti i nemici restano congelati per una battuta |
| E | SCRATCH | ovunque | 6 battute | onda d'urto attorno al personaggio: 22 danni e spinta forte, ottimo contro i GLITCH che ti inseguono |
| R | REWIND | alla console | 24 battute | "pull up!": i nemici entro 8 caselle dalla console vengono ricacciati indietro e storditi, i boss arretrano di 2.5 caselle, la console recupera 12 HP |

---

## 8. Comandi (tastiera)

| Tasto | Azione |
|---|---|
| WASD | muovi · alla console, durante un QTE: sequenza |
| TAB | apri/chiudi il synth (solo alla console) |
| 1-0 / SHIFT+1-0 | carica / salva preset |
| SPAZIO | colpo sul beat nei QTE · avvia il DROP |
| Mouse (tieni premuto) | keytar: arpeggi verso il cursore |
| Rotella | zoom (la camera si inclina) |
| B / INVIO | negozio / prossima ondata (tra le ondate) |
| ESC | chiudi pannelli · pausa |
| Q / E / R | poteri: TAPE STOP, SCRATCH, REWIND |
| M | muto |

Sul synth: trascina le manopole in verticale (SHIFT = regolazione fine), rotella per ritoccare, doppio click per il valore di default.

---

## 8b. Personaggi, interfaccia e regia

- **Personaggi** (solo estetici, scelti dagli hot cue A/B/C del CDJ, con 1-3 o con ◀ ▶; la scelta resta salvata). Hanno sprite in **8 direzioni**: fronte, spalle, profili e le quattro viste di tre quarti per le diagonali, sia camminando sia mirando con la keytar.
  - **DJ MIKO**: vestito di nero, ciuffo emo sull'occhio, cuffie rosa al collo;
  - **KIKA**: capelli fucsia a pon pon, maglietta bianca col cuore, gonna a pieghe;
  - **NINA**: capelli rossi con frangetta, felpa lilla col fulmine (omaggio a Ninajirachi).
- **Transizione dal menu**: al PLAY il menu si tuffa nel jog del CDJ. Sotto, la camera di gioco parte attaccata al jog sinistro del controller sulla console, a pixel giganti, e arretra in 2.8 s fino all'inquadratura di gioco; l'HUD compare alla fine.
- **Camera**: sempre un po' inclinata (80° da lontano), poi si inclina già dai primi scatti di rotella fino a 42°.
- **Pausa** (ESC): un pezzo di CDJ in metallo spazzolato con display e il tasto PLAY/PAUSE che lampeggia; un click o ESC riprende.
- **HUD pulito**, con tre regole:
  - *una voce sola*: un annuncio grande alla volta in alto (ondata, boss, drop); i messaggi piccoli sono toast in basso, al massimo due; il consiglio dell'ondata sta nella scheda del nuovo nemico;
  - *solo ciò che serve adesso*: un solo suggerimento in basso, che sparisce per sempre dopo aver fatto l'azione (muoversi, TAB, keytar, preset, zoom, poteri; memorizzati nel browser); preset visibili solo alla console; avvisi LIMIT e IN CODA solo quando servono; barre vita solo sui nemici grossi;
  - *meno riquadri*: barra superiore sottile (cuori e console · ondata, battuta, genere e sezione · vinili e hype), IN ARRIVO compatto, negozio come finestra modale, timing dei QTE come barra.
- **Suoni dell'interfaccia** (sintetizzati al volo): tick al passaggio sui controlli, scatti delle manopole, levette, pad, selettori, woosh di apertura e chiusura di synth e negozio, motore del piatto che parte al PLAY.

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
