---
type: decisions
tags: [memory, architecture]
updated: [2027-01-01]
---

# Decisioni Architetturali
Registro scelte tecniche con motivazioni.

> **Archiviazione 2026-08-12, ripetuta 2026-08-19, 2026-08-21 e 2027-01-01:** questo file supera
> periodicamente la soglia di lettura diretta di 100KB del tool Read. Le decisioni dal 2026-08-04
> al 2026-08-18 sono state spostate in **`decisions-archive.md`**
> ([[decisions-archive]], **non auto-caricato** — leggerlo on-demand con Grep/Read offset+limit
> quando serve contesto storico). Qui restano il template e le decisioni dal piano "Due classifiche" in poi.
> Quando questo file si riavvicina ai 100KB, ripetere lo stesso spostamento (le voci più vecchie
> in cima vanno in archivio, non cancellate).

## Template
### [Titolo breve]
- **Data:** [YYYY-MM-DD]
- **Decisione:** [scelta fatta]
- **Perché:** [motivazione e trade-off]
- **Alternative:** [scartate e perché]
- **Impatto:** [moduli coinvolti] — entità in [[domain]], se formalizzata vedi [[adr]]

---

### Piano "Due classifiche" (campionato posizionale + ranking globale) — Fasi 1-3 implementate, NON committate
- **Data:** 2026-08-18/19
- **Decisione:** l'utente ha portato un piano già scritto (`C:\Users\Gioix\.cursor\plans\due_classifiche_8e0866c3.plan.md`,
  esterno al repo — **leggerlo per il disegno completo**, qui solo il riassunto di cosa è stato
  realmente implementato e perché diverge in alcuni punti). Piano in 6 fasi: 1) motore condiviso
  posizione/zone, 2) wiring allenatore, 3) wiring calciatore, 4) ritaratura con l'harness, 5)
  schema Supabase incrementale per una classifica globale a punteggio unico (due piste
  calciatore/allenatore), 6) esecuzione SQL live + release. Prima di implementare, una review ha
  trovato 4 criticità concrete nel piano stesso (poi corrette nel file del piano, non solo qui):
  1) il cambio "una stint per ciclo" → "una stint per stagione" rompe in silenzio 4 contatori che
     leggevano `clubHistory.length`/`.filter().length` come proxy di "cicli allo stesso club"
     (soglia rivale, tenure allenatore, chip "Stile", **e un quinto trovato solo implementando**:
     `summarizeClubHistory`'s `stintCount`, mostrato come "×N" nel riepilogo — mostrava "×3" per
     un giocatore rimasto 3 stagioni consecutive nello stesso club in un solo ciclo Express) — fix
     comune: `cycleId?: number` opzionale su `ClubStint`/`CoachStint` (tag condiviso da tutte le
     stagioni dello stesso ciclo, incrementato via `Player.cyclesPlayed`/`Coach.cyclesPlayed`) +
     nuovo `lib/shared/club-tenure.ts::cyclesAtClub` (conta cicli distinti, non stint — fallback a
     indice negativo univoco per le stint pre-migrazione senza `cycleId`, dove una stint era già
     un ciclo per definizione).
  2) le zone `continental`/`promotion` collassavano sullo stesso `LeagueFinish` derivato usato
     anche per il copy societario — fix: `objectiveLabelFor`/`offerHint` (coach) ora scelgono il
     testo in base al **tier del club**, non solo al rank numerico (niente "qualifica il club a
     una coppa europea" per una promozione dalla Championship).
  3) il trigger di unicità nickname (`myroad_00_claim_nickname_trigger`) è agganciato solo a
     `myroad_leaderboard_entries` — **non ancora rilevante**, la Fase 5 (schema) non è stata
     toccata in questa sessione, resta un promemoria per quando si arriverà lì.
  4) cadenza del roll coppa nazionale calciatore non specificata dal piano originale — decisa
     esplicitamente durante l'implementazione: **per stagione**, come il campionato (vedi sotto).
- **Fase 1 — `lib/shared/league-season.ts` + `src/data/league-rules.ts`** (nuovi): `LeagueRules`
  (size/title/continental/promotion/relegation spots) derivate da `leagueForTier` per la reale
  disponibilità dei tier in `data/clubs.ts` (es. Championship: 7 club in dati ma 24 "posizioni"
  astratte — il piazzamento non richiede un club reale per ogni posto, solo per chi promuove/
  retrocede davvero). `rollLeaguePosition`/`zoneForPosition`/`applySeasonToClub` — promozione/
  retrocessione ora deterministica dalla zona (niente secondo roll indipendente come il vecchio
  `applyClubTierMovement`, rimosso insieme al suo equivalente allenatore). `expectedLeagueFinishRank`
  (già esistente solo per l'allenatore in `coach-career/season-outcome.ts`) spostata qui: stessa
  formula (`prestige*0.55 + rating/40`) riusata da entrambi i motori, OVR al posto della
  reputazione per il calciatore. 23 test dedicati.
  - **Continental access — idea del piano scartata a metà implementazione**: la prima versione di
    `applySeasonToClub` rendeva l'accesso alla coppa continentale "guadagnato" stagione per
    stagione (zona `title`/`continental`), sostituendo il comportamento attuale (sempre attivo per
    un club di tier 1, derivato dal prestigio). Scartato non appena un test di regressione ha
    mostrato l'effetto a catena: `shouldTriggerContinentalFinal` (evento forzato "finale
    continentale") legge `player.club?.competitions.continental` come gate booleano — renderlo
    quasi sempre `false` avrebbe reso l'evento quasi mai raggiungibile, un cambiamento enorme e non
    richiesto esplicitamente. `applySeasonToClub` fa **solo** promozione/retrocessione.
- **Fase 2 — allenatore** (`lib/coach-career/{engine,season-outcome,loop,coach-satisfaction,
  coach-relations,decisions}.ts`): `advanceOneSeason` estratta da `advanceSeasons`, che ora cicla
  N volte (una `CoachStint` per stagione). **Due bug di raddoppio trovati e corretti prima ancora
  di essere osservati** (stesso meccanismo già noto per `BOARD_CONFIDENCE_DECAY`, segnalato nella
  review del piano): sia il decay di `boardConfidence` sia il logorio di reputazione per età
  (`REPUTATION_AGE_DECLINE_PER_CYCLE`) erano "per ciclo" per costruzione ma sarebbero stati
  applicati N volte per stagione — entrambi ora applicati una sola volta a fine ciclo
  (`reputationAgeDeclineForCycle`, nuova funzione). `STORAGE_VERSION` coach 1→2 (nessuna
  migrazione incrementale, i save v1 vengono scartati — pattern già in uso in questo file).
  `CoachHistoryTable.tsx` mostra il piazzamento reale ("12° · Serie A") invece dell'etichetta
  ambigua.
- **Fase 3 — calciatore** (`lib/career/{engine,trophies,loop,relations,summary}.ts`): stesso
  split `advanceOneSeason`, riusando le primitive **già** a grana singola stagione esistenti in
  `progression.ts` (`projectOvr(...,1,...)`, `projectSeasonStats`) — non servite formule nuove.
  `rollClubTrophies` sostituita da `rollCupTrophy` (solo coppa, il campionato viene dalla zona).
  In `loop.ts`, trofei/movimento categoria ora raccolti su **tutte** le stagioni del ciclo (non
  solo l'ultima, `newTrophiesForCycle`/`lastClubTierMovementInCycle`) — altrimenti un Express
  perdeva 2/3 dei trofei. **Bug reale trovato implementando**: `cycleAgeFrom` (finestra di età per
  il Mondiale/Europei) leggeva `clubHistory[length-1].ageFrom`, che con una stint per stagione è
  solo l'ultima stagione, non l'intero ciclo — corretto a `cycleStints[0].ageFrom`. L'infortunio
  ora taglia le statistiche di **tutte** le stagioni del ciclo (`applyInjuryStatCut` riscritta),
  con la stessa risincronizzazione dell'OVR storico dell'ultima stint già nota da BUG-01
  (2026-08-18) — ripristinata dopo essere stata inizialmente rimossa per errore (il motivo
  originale di BUG-01 non era ovvio a un primo sguardo del nuovo codice). `STORAGE_VERSION`
  calciatore 14→15, `migratePlayerV15` (no-op, `cyclesPlayed` default 0). `CareerTable.tsx`
  mostra il piazzamento reale.
  - **Test flakiness scoperta e isolata**: alcuni test `loop.test.ts` (soglie di promozione/
    retrocessione per un club a prestigio 0) erano intermittenti tra un run e l'altro — causa:
    `createPlayer`/`playerAt()` nei test rollano `attributes` con `Math.random` non seedato di
    default, e con la sensibilità più alta della nuova formula posizionale (OVR nel divisore 40,
    contro il piccolo bonus `CLUB_TROPHY_OVR_BONUS_CAP=0.03` di prima) quel rumore poteva spostare
    il piazzamento oltre il confine di zona tra un run e l'altro. Fix: i test a rischio ora usano
    velocità "intense" (1 stagione) per isolare una singola transizione invece di incatenarne due
    con lo stesso rng costante.
- **Verificato:** suite completa **610/610 test verdi** (stabile su 3 run consecutivi dopo il fix
  di flakiness), `tsc --noEmit` pulito, `npm run simulate`/`npm run coach-simulate` girano senza
  crash su migliaia di carriere simulate — numeri chiaramente fuori bersaglio ma **attesi**, non
  bug: trofeo di club calciatore salito a 90.5% (era ~72%), reputazione di picco allenatore salita
  a 64.2 (era ~43.5) — più roll per carriera con lo stagione-per-stagione. **Nessun rilascio, nessun
  commit** — tutte le modifiche sono nel working tree (`git status` mostra ~33 file modificati/
  nuovi/rimossi), la sessione si è fermata qui su richiesta esplicita dell'utente (Fase 4/5 in una
  sessione futura). Vedi [[sprint]] per lo stato e [[tech-debt]] per i gap noti.
- **Alternative:** nessuna — piano già approvato dall'utente (con le 4 correzioni), implementazione
  fedele salvo la rinuncia al continental-access "guadagnato" (vedi sopra, decisione presa in corsa
  con motivazione tecnica chiara).
- **Impatto:** `lib/shared/{league-season,club-tenure}.ts` + test (nuovi), `data/league-rules.ts`
  (nuovo), `types/{career,coach}.ts` (+campi opzionali `cycleId`/`clubTierChange`/`zone`/`cupWon`/
  `leaguePosition`/`leagueSize`/`cyclesPlayed`), `lib/career/*` e `lib/coach-career/*` (motori
  riscritti), `lib/career/club-progression.ts` e `lib/coach-career/club-progression.ts` **eliminati**
  (superati), `CareerTable.tsx`/`CoachHistoryTable.tsx`/`PlayerCard.tsx`/`CoachCareerGame.tsx` (UI).
  `STORAGE_VERSION` calciatore 15, allenatore 2. **Non toccato**: schema Supabase (Fase 5, il
  piano stesso richiede l'esecuzione SQL manuale dell'utente prima del deploy client), harness
  retuning (Fase 4), release/versione.

### Piano "Due classifiche" — Fase 4 (ritaratura con l'harness), NON committata
- **Data:** 2026-08-19
- **Decisione:** su richiesta dell'utente di proseguire il piano, eseguita la Fase 4 (bilanciamento
  post-wiring per-stagione) seguendo lo stesso standard "misura → aggiusta → rimisura" già
  consolidato nel progetto, con `npm run simulate`/`npm run coach-simulate` come unica fonte di
  verità (mai a tavolino, come richiesto esplicitamente dal piano). Nuovo script di debug ad-hoc
  (`scripts/debug-position-tuning.ts`, rimosso a fine sessione insieme al suo config vitest
  temporaneo) per isolare `rollLeaguePosition`/`zoneForPosition` da tutto il resto del motore e
  campionare la distribuzione di zona per singola combinazione prestigio/rating/lega — necessario
  perché i sintomi aggregati (trofeo di club 91%, reputazione di picco allenatore 65-68) non
  bastavano da soli a capire quale delle 3 costanti in gioco (spread del rumore, peso prestigio,
  step di overperformance) fosse la causa.
  1. **Scoperta chiave, non anticipata dal piano**: il titolo di lega per un club di prestigio 3
     con rating alto restava sopra il 40%/stagione per **qualunque** `POSITION_NOISE_SPREAD`
     testato (sweep 0.2→2.0) — non un problema di rumore ma di `expectedPosition` troppo vicino al
     vertice (~2 su una lega da 20 squadre) col peso prestigio 0.55: `round()` + clamp a 1 assorbe
     strutturalmente circa metà della probabilità sulla posizione 1 quando il valore atteso è già a
     una sola posizione di distanza dal bordo, a prescindere da quanto rumore si aggiunga attorno.
     Fix: **`EXPECTED_FINISH_PRESTIGE_WEIGHT` abbassato da 0.55 a 0.4** (in
     `lib/shared/league-season.ts`, condiviso calciatore/allenatore) — sposta l'`expectedPosition`
     di un club prestigio 3/rating 85 da ~2 a ~4, portando il titolo/stagione al 15-25% indicato
     dal piano **senza** toccare `POSITION_NOISE_SPREAD` (confermato a 0.5, il valore iniziale —
     lo spread non era la causa). Prestigio 0 non è toccato dal fix (il peso moltiplica solo il
     prestigio), quindi il rischio di retrocessione a basso prestigio resta quello di prima.
  2. **Reputazione di picco allenatore — trade-off deliberato, non un match esatto col vecchio
     target**: `REPUTATION_OVERPERFORM_STEP` dimezzato da 4 a 2 (il ragionamento "2 stagioni/ciclo
     su Normal quindi dimezzare" del piano) — insufficiente da solo (64.7→61.4 con lo stesso giro
     che ha anche abbassato il peso prestigio sopra, che se applicato da solo aveva perfino
     PEGGIORATO la media a 68.4). Un secondo giro di misurazione ha esplorato l'intera gamma
     0.4-4: sotto ~1.2 la media si avvicina di più al vecchio target ante-refactor (~43-45 a step
     0.4-0.5) ma **trofei/award crollano quasi a zero** (0.00-0.01 medi/carriera, contro 0.4/0.3
     prima di questa sessione) — quasi nessuna carriera raggiunge più una reputazione abbastanza
     alta da avere una vera chance di titolo/premio, lo stesso tipo di "meccanica morta" già
     diagnosticato e corretto nella sessione Fase C del 2026-08-16 (vedi voce sopra). Scelto
     **step=2** come compromesso deliberato: media resta più alta del vecchio target single-roll
     (~61 contro ~43.5) ma trofei/award restano vivi (0.08/0.12 medi, ~23% delle carriere sopra
     reputazione 70) — preferita la raggiungibilità del contenuto di fine carriera a un numero
     medio più fedele a un sistema ormai strutturalmente diverso (season-level, non più
     cycle-level). Non ulteriormente iterato oltre questo giro, stesso principio "non riaperto
     senza nuovi dati" già consolidato nel progetto per tarature analoghe.
  3. **Coppa nazionale calciatore**: `CUP_TROPHY_RELATIVE_CHANCE` dimezzato da 0.7 a 0.35 in
     `trophies.ts` (stesso ragionamento "ora un roll a stagione invece che a ciclo" del piano),
     non ulteriormente iterato — l'effetto si vede solo indirettamente nell'aggregato "trofei
     medi per carriera" (calciatore, sotto).
  4. **Promozioni/retrocessioni restano vicine a zero in aggregato** (0.00-0.01 calciatore,
     0.00 promozioni/0.16 retrocessioni allenatore) — **non un difetto di questo giro di
     taratura**: confermato con l'harness di debug che, isolando `rollLeaguePosition` per singola
     combinazione, la zona di promozione/retrocessione è raggiungibile e ha probabilità plausibili
     ovunque esista un secondo tier modellato in `data/clubs.ts`. Il problema reale è a monte,
     preesistente al piano "Due classifiche": **solo 4 dei ~26 paesi del catalogo (Italia/
     Inghilterra/Spagna/Brasile) hanno un secondo tier di campionato modellato** — per tutti gli
     altri `relegationSpots`/`promotionSpots` sono strutturalmente 0 (vedi
     `relegationSpotsFor`/`league-rules.ts`), quindi la stragrande maggioranza delle carriere
     simulate (nazionalità/club distribuiti su tutto il catalogo) non ha mai la possibilità di
     promuovere/retrocedere a prescindere da qualunque costante di posizione. Stesso item di
     backlog già aperto prima di questa sessione ("Promozione/retrocessione estesa oltre i 4 paesi
     multi-tier attuali") — non risolvibile con una taratura di costanti, richiede nuovi dati
     club/lega. Non riaperto in questo giro.
  5. **Fix di un test reso obsoleto dalla taratura**: `loop.test.ts` (allenatore) forzava
     `leagueFinish: "title"` con un rng costante a 0.5 (rumore zero) sfruttando il fatto che col
     vecchio peso prestigio 0.55 il rank atteso si clampava esattamente a 4 (posizione 1
     garantita) a prestigio 3/reputazione 99 — con peso 0.4 questo non è più vero (il rank atteso
     massimo raggiungibile è 3.675, mai clampato). Fix: rng costante a 0 (rumore negativo massimo)
     invece di 0.5, che garantisce la clamp a posizione 1 a prescindere dal preciso valore atteso —
     più robusto del valore precedente rispetto a future ritarature dello stesso tipo.
- **Perché:** stesso standard già consolidato nel progetto per ogni sessione di bilanciamento
  (misura con l'harness, aggiusta, rimisura, fermati quando il risultato non è più chiaramente
  degenere) — qui applicato per la prima volta a un problema dove il sintomo aggregato non
  indicava da solo quale delle 3 costanti in gioco fosse la causa, da cui il nuovo script di debug
  isolato (poi rimosso, coerente con la stessa convenzione di script di debug ad-hoc "usa e getta"
  già vista altrove nel progetto, es. Fase C allenatore 2026-08-16).
- **Alternative:** calibrare `POSITION_NOISE_SPREAD` per `size` di lega, come suggerito dal piano
  — esplorata ma scartata come causa principale (il titolo restava >36% a qualunque spread
  testato finché il peso prestigio non è stato corretto): resta un residuo di calibrazione più
  fine non applicato in questo giro (es. la promozione da leghe a 24 squadre come la Championship
  resta raggiungibile solo per prestigio/rating già alti per quella categoria) — non un difetto
  bloccante, lasciato per una sessione futura se emergesse un problema concreto in game.
- **Impatto:** `src/lib/shared/league-season.ts` (`EXPECTED_FINISH_PRESTIGE_WEIGHT` 0.55→0.4,
  `POSITION_NOISE_SPREAD` confermato 0.5), `src/lib/coach-career/engine.ts`
  (`REPUTATION_OVERPERFORM_STEP` 4→2), `src/lib/career/trophies.ts` (`CUP_TROPHY_RELATIVE_CHANCE`
  0.7→0.35), `src/lib/coach-career/loop.test.ts` (1 fixture aggiornata). 610/610 test verdi (era
  610, stessa suite, 1 test riparato), `tsc --noEmit` pulito, lint invariato (solo i 5 warning
  `react-hooks/set-state-in-effect` pre-esistenti, nessuno nuovo). Risultati post-taratura
  (`npm run simulate`/`npm run coach-simulate`, 2000 carriere ciascuno): **trofeo di club
  calciatore 91.2%→74.5%** (target piano ~72%, vicino), **reputazione di picco allenatore
  64.7→61.4** (target informale ~43.5 non raggiunto per la scelta deliberata del punto 2 sopra),
  trofei/award allenatore rimasti vivi (0.08/0.12 medi, non azzerati), promozioni/retrocessioni
  invariate vicino a zero per il gap di dati pre-esistente (punto 4). **Nessuna carriera giocata a
  mano nel browser in questo giro** — solo harness/test automatici, stesso gap già aperto per le
  Fasi 1-3 (vedi [[tech-debt]]). **Nessun commit, nessun rilascio** — lavoro nel working tree
  insieme alle Fasi 1-3 già presenti. Restano da fare: Fase 5 (schema Supabase classifica a
  punteggio + publish allenatore), Fase 6 (esecuzione SQL live + release), e un giro di playtest
  reale nel browser prima di considerare l'intero piano "Due classifiche" chiuso.

### Piano "Due classifiche" — Fase 5 (classifica globale a punteggio) implementata, Fase 6 bloccata sull'azione manuale utente
- **Data:** 2026-08-19
- **Decisione:** su richiesta dell'utente di proseguire con Fase 5/6, implementata la classifica a
  punteggio descritta nel piano — due piste (Calciatori/Allenatori), un solo numero
  (`career_score`, calcolato in SQL, mai inviato dal client) al posto delle 4 categorie/Pareto a 4
  assi della vecchia classifica, e la pubblicazione dell'allenatore (**assente prima d'ora**).
  1. **Schema incrementale nuovo** (`supabase/career-ranks.sql`, non eseguito sul DB live in questa
     sessione — vedi sotto): tabella `myroad_career_ranks` (non un allargamento della tabella
     vecchia, stesso motivo già nel piano — i CHECK su `retired_age`/`peak_ovr` obbligatorio
     litigano con l'allenatore), colonna generata `nickname_key` (`lower(trim(nickname))`, usata
     come chiave dell'unique index invece di un calcolo lato client sempre a rischio di
     disallineamento) e `career_score` (generata, pesi calciatore/allenatore diversi solo sul
     moltiplicatore trofeo — 40 vs 50 — il resto della formula condiviso). RLS abilitata **senza
     nessuna policy per `anon`** sulla tabella base (né lettura né scrittura) — a differenza della
     tabella vecchia (che aveva una policy INSERT diretta), qui l'unica via di scrittura è una RPC.
  2. **"Upsert nativo" tramite RPC, non un trigger BEFORE INSERT dedicato**: `myroad_submit_career_rank`
     (SECURITY DEFINER) esegue un vero `INSERT ... ON CONFLICT (track, nickname_key) DO UPDATE ...
     WHERE excluded.career_score > career_score` — un solo asse di confronto non giustifica più la
     complessità PL/pgSQL procedurale del trigger `myroad_leaderboard_keep_best` (Pareto a 4 assi)
     della classifica vecchia. Il trigger di unicità nickname (`myroad_claim_nickname`, riusato
     senza ridefinirlo — resta globale, non per-pista, così lo stesso dispositivo non può comparire
     come persone diverse tra le due classifiche) continua a scattare correttamente anche sul path
     ON CONFLICT DO UPDATE: in Postgres un BEFORE INSERT row trigger si attiva sempre per la riga
     proposta, prima che il conflitto/update venga anche solo determinato.
  3. **Deviazione deliberata dal piano: niente `security_invoker = true` sulla vista pubblica**
     (`myroad_career_ranks_public`) — il piano lo suggeriva come "cintura" aggiuntiva oltre alla
     `revoke` esplicita, ma analizzandolo prima di scriverlo si è trovato un problema reale non
     considerato nel testo del piano: su Postgres 15+, una vista `security_invoker` valuta i
     privilegi/RLS del **chiamante** sulla tabella sottostante, il che richiede `grant select` (più
     una policy RLS permissiva) su `anon` **sulla tabella base stessa**, non solo sulla vista —
     ma PostgREST espone automaticamente ogni oggetto su cui `anon` ha un grant come proprio
     endpoint REST, quindi quel grant riaprirebbe `/rest/v1/myroad_career_ranks` con `device_id`
     incluso nel payload: esattamente la fuga di dati che la vista esiste per evitare (la stessa
     classe di bug già trovata e corretta il 2026-08-13/14 sulla vista vecchia, ma dal lato
     opposto — lì mancava la `revoke` in scrittura, qui sarebbe stata la lettura ad aprirsi).
     Scelto invece il comportamento di **default** (owner-security, come `myroad_leaderboard_public`
     già in produzione) — sicuro in lettura perché la vista seleziona solo colonne pubbliche, e
     sicuro in scrittura perché `anon` non ha (e non deve mai avere) alcun grant INSERT/UPDATE/
     DELETE su di essa, applicato esplicitamente con la stessa `revoke` del piano. La classe di bug
     che `security_invoker` avrebbe dovuto prevenire (scrittura che bypassa la RLS della tabella
     base attraverso la vista) è comunque strutturalmente impossibile qui per un motivo diverso e
     più robusto: **tutte** le scritture passano dalla RPC SECURITY DEFINER, `anon` non ha mai
     alcun grant diretto sulla tabella base da bypassare.
  4. **Backfill**: una riga per dispositivo dalla vecchia `myroad_leaderboard_entries` (solo pista
     "player", l'allenatore parte vuoto) — scelta la carriera con lo score più alto secondo la
     **nuova** formula (non semplicemente il `peak_ovr` più alto, che mescolerebbe statistiche di
     carriere Pareto-incomparabili diverse dello stesso dispositivo). Le tabelle/viste vecchie
     (`myroad_leaderboard_entries`, `myroad_leaderboard_by_*`) restano nel DB intatte, il client
     smette solo di leggerle/scriverle.
  5. **Client**: `src/lib/leaderboard/types.ts`/`client.ts` riscritti da zero (categoria→pista,
     4 funzioni di fetch/submit per-categoria→`fetchLeaderboard(track)`/
     `submitPlayerCareerRank`/`submitCoachCareerRank`), `Leaderboard.tsx` da 3 tab (OVR/trofei/
     ricchezza, Pareto) a 2 tab (Calciatori/Allenatori, un punteggio in evidenza per riga). Ruolo
     mostrato in classifica per il calciatore ora è l'etichetta italiana già tradotta
     (`POSITION_LABELS[entry.position]`, es. "ATT") invece del codice grezzo ("ST") che la vecchia
     `Leaderboard.tsx` traduceva lato render — spostata la traduzione lato submit perché il nuovo
     schema ha un `role_label` testuale generico (condiviso con "Allenatore" per l'altra pista),
     non più un campo `position` tipizzato.
  6. **Pubblicazione allenatore, prima assente**: stesso pattern `useRef` + `publishStatus` di
     `CareerGame.tsx`, aggiunto a `CoachCareerGame.tsx`/`CoachSummary.tsx`. Il nickname è
     obbligatorio per iniziare una carriera calciatore ma non esisteva alcun equivalente per
     l'allenatore — `CoachIdentityStep` ora mostra un campo nickname (stesso pattern onBlur/
     `checkNicknameAvailable` di `IdentityForm.tsx`) **solo se il nickname nelle Impostazioni è
     ancora vuoto** (allenatore standalone su un dispositivo nuovo, mai giocato prima come
     calciatore) — se è già impostato (caso comune, il calciatore lo richiede da tempo) viene
     riusato in silenzio senza richiederlo di nuovo.
  7. **Bug di test scoperto verificando il fix di Fase 4** (non nuovo, preesistente ma non ancora
     osservato): `loop.test.ts` → "dovrebbe promuovere il club se il piazzamento di campionato è
     tra i primi" è risultato intermittente girando la suite più volte dopo l'abbassamento di
     `EXPECTED_FINISH_PRESTIGE_WEIGHT` (Fase 4, 0.55→0.4, vedi sopra) — causa: `playerAt()` nei
     test usa `Math.random` non seedato per gli attributi del giocatore, che determinano il fit
     tattico (`tacticalFit`, "ottimo"/"neutro"/"scarso") con quel club; un fit "scarso"
     (moltiplicatore 0.92 sul rank atteso) poteva far mancare per pura sfortuna la soglia di
     promozione che il test assumeva garantita dal solo `rng` costante passato a `resolveCycle`.
     Con il margine più stretto introdotto dal peso ritarato in Fase 4, la probabilità di questo
     esito sfavorevole è salita abbastanza da farlo emergere in una sessione normale (prima
     presumibilmente troppo raro per essere notato). Fix: attributi mappati (`pace`/`shooting`/
     `passing`/`defending`/`physical`) impostati tutti uguali nel fixture del test — sia il sistema
     "preferito" sia quello "più debole" del giocatore risolvono allora allo stesso valore per
     costruzione (nessun confronto stretto `>`/`<` scatta mai in un pareggio), quindi il fit
     tattico è sempre "neutro" a prescindere dal roll casuale degli attributi, eliminando la fonte
     di flakiness senza toccare la logica di produzione.
- **Perché:** la deviazione su `security_invoker` è stata presa PRIMA di scrivere il file SQL,
  non scoperta durante un test contro il DB reale come le due vulnerabilità precedenti di questo
  progetto (2026-08-13/14, 2026-08-16) — analizzando il meccanismo Postgres in anticipo si è
  visto che avrebbe riaperto esattamente la stessa classe di problema che l'accorgimento voleva
  prevenire, applicato al lato lettura invece che scrittura. L'RPC "upsert nativo" preserva
  comunque l'intento del piano (niente trigger PL/pgSQL dedicato per un solo asse di confronto)
  usando il meccanismo SQL nativo `ON CONFLICT ... WHERE`, solo esposto via RPC invece che POST
  diretto alla tabella (che comunque `anon` non potrebbe fare, RLS senza policy).
- **Alternative:** `security_invoker = true` + `grant select` sulla tabella base con una policy
  RLS che nasconde `device_id` — scartata, RLS filtra RIGHE non COLONNE, non esiste un modo di
  nascondere una singola colonna via RLS; l'unica alternativa reale sarebbe stata una vista
  invocata con un ruolo intermedio dedicato (non `anon` diretto) — sproporzionata per un progetto
  hobby quando il pattern owner-security già in produzione (`myroad_leaderboard_public`) risolve
  lo stesso problema in modo più semplice.
- **Impatto:** `supabase/career-ranks.sql` (nuovo, **non ancora eseguito sul DB Supabase live** —
  azione manuale utente richiesta prima che submit/fetch funzionino in produzione, stesso rituale
  di `one-row-per-device.sql`/`nickname-uniqueness.sql`), `src/lib/leaderboard/{types,client}.ts`
  (riscritti), `src/components/features/career/Leaderboard.tsx` (riscritto), `CareerGame.tsx`
  (`submitLeaderboardEntry`→`submitPlayerCareerRank`), `src/components/features/coach/
  {CoachCareerGame,CoachSummary}.tsx` (publish + nickname allenatore, nuovi), `src/lib/career/
  loop.test.ts` (1 fixture riparata, vedi punto 7). 613 test verdi (era 610, +3: 2 nuovi
  `buildCoachSubmitPayload` + 1 submit coach in `client.test.ts`, `Leaderboard.test.tsx`
  riscritto per le 2 piste), `tsc --noEmit` pulito, lint invariato (solo i 5 warning
  `react-hooks/set-state-in-effect` pre-esistenti, nessuno nuovo). **Nessun test UI dedicato per
  `CoachCareerGame`/`CoachSummary`** (il progetto non ne ha mai avuti, coerente con la copertura
  già accettata altrove per componenti allenatore — vedi [[tech-debt]]). **Fase 6 (esecuzione SQL
  live + verifica REST + release) bloccata**: richiede che l'utente esegua
  `supabase/career-ranks.sql` nell'SQL editor del progetto Supabase — finché non succede, submit/
  fetch della nuova classifica falliscono in produzione (le viste/RPC non esistono ancora) e non è
  possibile verificarli dal vivo. **Nessuna carriera giocata a mano nel browser** anche per questa
  Fase 5 — stesso gap delle Fasi 1-4, vedi [[tech-debt]].

- **Aggiornamento stessa sessione — Fase 6, verifica REST live dopo l'esecuzione utente di
  `career-ranks.sql`**: l'utente ha eseguito la migrazione sul progetto Supabase reale; verificato
  con richieste REST dirette (non solo lette dal codice) contro il DB live, stesso standard già
  seguito per la classifica vecchia il 2026-08-13/14: (1) vista pubblica `myroad_career_ranks_public`
  raggiungibile (200) e già popolata dal backfill (3 righe player pre-esistenti, `career_score`
  calcolato correttamente); (2) tabella base `myroad_career_ranks` **non leggibile da anon** — un
  GET diretto torna 200 con `[]` (RLS filtra a zero righe, non un endpoint assente — comportamento
  corretto, non un mancato grant che si confonderebbe con un 404); (3) INSERT diretto sulla tabella
  base rifiutato (401, RLS violation) — solo la RPC può scrivere; (4) UPDATE/DELETE diretti sulla
  tabella base tornano 204 ma **senza alcun effetto reale** (verificato rileggendo la riga
  interessata, invariata) — 204 "vuoto" perché RLS nasconde tutte le righe ad anon anche per
  update/delete, non perché l'operazione sia riuscita; (5) scrittura diretta sulla vista pubblica
  rifiutata (401 "permission denied for view") — conferma che il pattern owner-security + revoke
  esplicita (la deviazione dal `security_invoker` del piano, vedi sopra) blocca la stessa classe di
  vulnerabilità trovata sulla vista vecchia il 2026-08-13/14, senza bisogno di quell'accorgimento;
  (6) RPC `myroad_submit_career_rank`: prima pubblicazione di test crea la riga con `career_score`
  esatto (formula verificata a mano); un secondo submit con punteggio più basso è un no-op (la riga
  resta quella con lo score alto); un terzo submit con punteggio più alto sostituisce correttamente
  tutti i campi; (7) lo stesso nickname da un **altro** device è rifiutato (409 NICKNAME_TAKEN, il
  trigger riagganciato funziona); (8) lo stesso nickname dallo **stesso** device ma pista diversa
  (`coach`) crea una seconda riga distinta, come da design (una per `(track, nickname_key)`); (9)
  il filtro `track=eq.coach` nella query della classifica isola correttamente le righe.
  **Bug reale trovato durante questa verifica**: il backfill di `career-ranks.sql` aveva copiato
  `position` (codice grezzo, es. "LW"/"CAM") direttamente in `role_label` per le righe
  pre-esistenti, invece dell'etichetta italiana tradotta che il client ora invia per le nuove
  pubblicazioni (`POSITION_LABELS[entry.position]`, vedi sopra) — visibile subito interrogando la
  vista pubblica popolata. Corretto con un fixup SQL separato e idempotente
  (`supabase/career-ranks-fixup.sql`, **non ancora eseguito dall'utente** a fine di questa voce),
  che include anche la pulizia delle righe di verifica (nickname "QARankVerify", entrambe le
  piste) e il rilascio della relativa rivendicazione nickname — dati di test inseriti durante
  questa stessa verifica REST, anon non ha DELETE quindi la pulizia richiede lo stesso rituale
  manuale già consolidato nel progetto per questa classe di dati (vedi [[conventions]]). Fase 6
  ora sbloccata (schema live verificato funzionante).

- **Aggiornamento stessa sessione — fixup eseguito e riverificato**: l'utente ha eseguito
  `supabase/career-ranks-fixup.sql`; riverificato via REST diretti — `role_label` ora mostra le
  etichette italiane tradotte per le 3 righe pre-esistenti (AS/TRQ/MED, non più LW/CAM/CDM), i
  dati di test "QARankVerify" sono spariti dalla vista pubblica, e la RPC `myroad_nickname_available`
  conferma che quel nickname è di nuovo libero (rivendicazione rilasciata correttamente). Schema
  Supabase live ora pienamente pulito e funzionante.

- **Aggiornamento stessa sessione — playtest reale nel browser (Claude in Chrome)**: prima
  carriera calciatore e prima carriera allenatore mai giocate a mano su tutto il lavoro "Due
  classifiche" (Fasi 1-5). **Prima di qualunque azione che potesse arrivare al ritiro/
  pubblicazione**, installato l'override `window.fetch` che blocca le richieste verso
  `supabase.co` (stessa convenzione già in [[conventions]] dopo gli incidenti di dati di test
  reali pubblicati in produzione durante il QA del 2026-08-18) — verificato con
  `read_network_requests` **due volte** (dopo ogni ritiro) che zero richieste reali siano partite.
  Calciatore (ritmo Rapida/Express, Torino→Como, 16→31 anni): colonna posizione per stagione
  (`CareerTable`) verificata su 10 stagioni con piazzamenti realistici mai fuori 1-20; overlay
  traguardo OVR e overlay "Obiettivo raggiunto" (quest'ultimo mai visto prima, introdotto v0.9.0);
  cambio nazionalità (rifiutato), cambio ruolo funzionale (ATT→TRQ, accettato — anche questo mai
  visto prima, vedi [[tech-debt]]); infortunio; convocazione in nazionale; trasferimento con fit
  tattico; ritiro esplicito; `CareerSummary` completo (Hall of Fame, titoli di stagione, storico
  club multi-club, bottone "Inizia carriera da allenatore"); **pubblicazione automatica in
  classifica confermata** ("Punteggio pubblicato in classifica ✓"). Continuità Fase C: form
  allenatore precompilato, nickname riusato in silenzio (campo nascosto, già impostato nelle
  Impostazioni) — comportamento esatto atteso da `needsNickname` in `CoachIdentityStep`.
  Allenatore (Torino→Tottenham Hotspur, Serie A→Premier League): colonna posizione/coppa per
  stagione (`CoachHistoryTable`) verificata su 8 stagioni; decisione "corsa in coppa"; rinnovo/
  trasferimento di fine stagione. **Ritiro automatico verificato forzando l'età a 74→76 via
  localStorage** (accelerare oltre COACH_RETIREMENT_AUTOMATIC_AGE senza cliccare decine di cicli
  manuali, stessa tecnica già consolidata in [[conventions]]) — scattato correttamente al ciclo
  successivo. `CoachSummary` completo con **pubblicazione automatica allenatore confermata per la
  prima volta in assoluto** (funzionalità introdotta in questa stessa sessione, Fase 5) — "Punteggio
  pubblicato in classifica ✓", nessuna chiamata reale. "Nuova carriera" allenatore standalone (senza
  continuità): form vuoto corretto, nickname ancora nascosto (già impostato). `Leaderboard.tsx`:
  toggle Calciatori/Allenatori verificato con dati reali (override esteso temporaneamente per
  permettere le sole GET di lettura sulla vista pubblica, mai scritture) — pista Allenatori vuota
  corretta (nessun allenatore reale mai pubblicato), pista Calciatori mostra le 3 righe del
  backfill con **etichette ruolo tradotte** (AS/TRQ/MED, conferma visiva del fixup) e punteggio in
  evidenza ordinato correttamente. **Osservazione minore, non un bug confermato**: un'offerta di
  trasferimento per la Juventus (Serie A) mostrava l'hint "Salto di categoria" — non approfondito,
  plausibilmente il tier del club del giocatore in quel momento specifico, non necessariamente
  un difetto.
  **Pulizia post-verifica**: rimosse solo le voci "Verifica-*" create in questa sessione
  dall'archivio locale REALE del browser dell'utente (Claude in Chrome opera sul profilo reale,
  non isolato), lasciando intatti i dati preesistenti (es. un'entry "Andersson" nell'archivio
  allenatore); rimosso il save calciatore concluso.
- **Perché:** ultimo gap esplicito prima di poter considerare il piano "Due classifiche"
  realmente pronto per commit/release — tutto il lavoro precedente (Fasi 1-5) era verificato solo
  via test automatici, harness statistici o richieste REST dirette, mai osservato renderizzato
  davvero.
- **Impatto:** nessun file di codice toccato in questo giro (solo verifica), nessuna richiesta di
  scrittura reale contro Supabase. Piano "Due classifiche" ora verificato end-to-end su tutti i
  livelli (unit test, harness statistico, REST diretti, browser reale) — pronto per commit delle
  Fasi 4-5 e valutazione release, restano solo Fase 6 vera e propria (SQL live già eseguito e
  verificato in un giro precedente di questa stessa sessione) e la decisione di procedere.

### Piano "Due classifiche" — commit, push e release v0.16.0 pubblicata
- **Data:** 2026-08-19
- **Decisione:** su richiesta esplicita dell'utente ("commit e push e rilascia versione"), chiuso
  l'intero piano "Due classifiche" con 3 commit su `main`: (1) `f4d0806` — housekeeping di memoria
  già pendente da prima di questa sessione (submodule `.claude/libs` + note tecniche QA 2026-08-18
  in `conventions.md`, mai committate); (2) `56400f4` — tutto il lavoro di Fase 4 (ritaratura) e
  Fase 5 (classifica a punteggio, `supabase/career-ranks*.sql`, client/UI, pubblicazione
  allenatore) più l'aggiornamento di [[decisions]]/[[tech-debt]]/[[sprint]]/[[MEMORY]]; (3)
  `07a6f3c` — bump versione (`package.json`/`package-lock.json` 0.15.0→**0.16.0**, minor: nuova
  feature — classifica a punteggio — non solo fix, coerente col criterio già usato per bundle di
  questo volume), `APP_RELEASE_DATE_ISO` aggiornato. Tag annotato `v0.16.0`, push `main` + tag su
  origin (`77b0513..07a6f3c`). `dist/MyRoad.exe` (FileVersion 0.16.0.0, dotnet publish self-
  contained win-x64) e `dist/MyRoad.apk` (versionCode 1600/versionName 0.16.0 via `aapt2 dump
  badging`, firma verificata con `apksigner verify --print-certs` — stesso certificato
  `CN=Giuseppe Mantello` del keystore stabile del progetto) rigenerati e allegati alla [release
  GitHub v0.16.0](https://github.com/Gioixxx/MyRoad/releases/tag/v0.16.0). Deploy GitHub Pages
  verificato verde dopo il push (`gh run list`). Le Fasi 1-3 (`de5ca3e`, committate in una sessione
  precedente lo stesso giorno) erano già su `main` ma mai pushate/taggate prima d'ora — questo
  rilascio le include.
- **Perché:** primo rilascio pubblico del piano "Due classifiche" — chiude un ciclo di lavoro
  iniziato il 2026-08-18 (motore condiviso) e verificato su ogni livello disponibile nel corso di
  questa stessa giornata (test unitari, harness statistico, REST diretti contro Supabase live,
  playtest reale nel browser) prima di essere considerato pronto per il rilascio.
- **Alternative:** nessuna — commit/push/release erano il passo esplicitamente richiesto
  dall'utente dopo aver confermato che tutte le verifiche precedenti erano a posto.
- **Impatto:** `main` ora a `07a6f3c` (era `77b0513`), tag `v0.16.0` pubblico. Nessun problema
  incontrato nel giro di build/release (a differenza di alcune release passate con incidenti su
  auto-updater/versione stantia) — verificato ogni artefatto prima di allegarlo (FileVersion exe,
  versionCode/firma APK) per non ripetere l'incidente "APK v0.9.0 stantio" del 2026-08-12.
  **Non verificato in questo giro**: nessun nuovo playtest oltre a quello già fatto nella sessione
  precedente immediatamente prima del rilascio (stesso giorno) — non necessario, nessun codice è
  cambiato tra la verifica e il rilascio, solo bump di versione.

### Dettaglio trofei/premi nella classifica globale — bug reale in un CREATE OR REPLACE FUNCTION con parametri aggiunti
- **Data:** 2026-08-21
- **Decisione:** su richiesta esplicita dell'utente ("valutiamo l'impatto e cosa dobbiamo
  implementare"), sessione di pianificazione (2 agenti Explore paralleli + 1 agente Plan) seguita
  da implementazione diretta. La classifica globale mostrava solo `trophy_count`/`award_count`
  (numeri) — aggiunto il dettaglio **aggregato per competizione/tipo premio** (es. "3× Serie A ·
  1× Champions League · Pallone d'Oro"), non l'elenco puntuale di ogni trofeo (una carriera può
  averne fino a 300, l'elenco puntuale avrebbe gonfiato payload/UI senza motivo) — scelta
  confermata dall'utente via `AskUserQuestion` insieme a "espandi la riga esistente al click"
  (stesso idioma chevron già usato in `PlayerCard.tsx`), lista unica trofei club+nazionale (non
  separati), righe solo testo (no immagini per riga). Nuovo `lib/career/trophy-breakdown.ts`
  (`summarizeTrophies`/`summarizeAwards<T>`, generica per calciatore/allenatore) alimenta due
  campi opzionali aggiunti a `ArchivedCareer`/`ArchivedCoachCareer` (nessun bump `STORAGE_VERSION`
  necessario, additivi) calcolati in `buildArchiveEntry`/`buildCoachArchiveEntry` mentre il
  `Player`/`Coach` completo è ancora in scope — il dato grezzo esisteva già in memoria nel punto
  esatto di pubblicazione, veniva solo scartato subito dopo (`.length`).
  - **Bug reale trovato verificando dal vivo la migrazione SQL** (`supabase/career-ranks-trophy-
    detail.sql`, nuove colonne `trophy_breakdown`/`award_breakdown` jsonb + CHECK di dimensione
    sulla tabella base, vista pubblica estesa, RPC `myroad_submit_career_rank` estesa con 2
    parametri finali `default '[]'::jsonb` pensati come rete di sicurezza per un client non
    ancora aggiornato): `create or replace function` che AGGIUNGE parametri (anche con default)
    **non sostituisce la funzione esistente** — Postgres considera una lista di tipi argomento
    diversa come una funzione nuova e distinta (vedi doc `CREATE FUNCTION`: "It is not possible to
    change... the argument types of a function this way"). Risultato osservato: due overload
    `myroad_submit_career_rank` (14 e 16 parametri) coesistevano sul DB, e PostgREST rifiutava con
    `PGRST203` "Could not choose the best candidate function" qualunque chiamata con i soli 14
    parametri vecchi — l'esatto opposto della rete di sicurezza voluta (rompe il client vecchio con
    un errore invece di degradare in silenzio). Le chiamate con tutti e 16 i parametri (quello che
    il client fa sempre da questo rilascio) risolvevano già senza ambiguità. Fix: nuovo
    `supabase/career-ranks-trophy-detail-fixup.sql` con `drop function if exists` sulla firma a 14
    parametri — stesso rituale già consolidato nel progetto (fixup incrementale separato dalla
    migrazione originale, mai riscritta a posteriori).
- **Perché:** riuso quasi totale di dati/pattern già esistenti (il grezzo `Trophy[]`/`Award[]` era
  già in memoria, il toggle chevron già esisteva in `PlayerCard.tsx`) ha reso il lavoro applicativo
  quasi interamente additivo — il solo punto realmente nuovo per questo progetto era una modifica
  di firma a una funzione Postgres già in produzione, dove il vincolo reale (Postgres tratta un
  cambio di argomenti come una funzione diversa, non un replace) non era mai stato incontrato prima
  in nessuna delle migrazioni Supabase precedenti di questo progetto (tutte finora aggiungevano
  solo colonne/viste/trigger, mai parametri a una funzione già esistente).
- **Alternative:** per la RPC, `drop function` + `create function` esplicito fin dall'inizio
  invece di `create or replace` — avrebbe evitato il problema a monte, ma il ragionamento errato
  ("i parametri con default in coda sono compatibili con create or replace") sembrava plausibile
  senza aver letto la nota specifica della documentazione Postgres su questo caso; il fixup
  successivo ottiene lo stesso risultato finale.
- **Impatto:** `src/lib/career/trophy-breakdown.ts` (+test, nuovo), `src/types/career.ts`/
  `coach.ts` (+`trophyBreakdown?`/`awardBreakdown?`), `src/lib/career/storage.ts`/`src/lib/
  coach-career/storage.ts` (+wiring in `buildArchiveEntry`/`buildCoachArchiveEntry`, +test),
  `src/lib/leaderboard/{types,client}.ts` (+test), `src/components/features/career/
  Leaderboard.tsx` (+test, riga espandibile). `supabase/career-ranks-trophy-detail.sql` (nuovo) +
  `supabase/career-ranks-trophy-detail-fixup.sql` (nuovo, corregge l'overload). 650/650 test
  verdi, `tsc --noEmit`/eslint puliti. **Verificato a fondo dal vivo contro Supabase live**: vista
  pubblica con le nuove colonne, tabella base ancora chiusa ad anon (lettura e scrittura, incluso
  un DELETE diretto confermato senza effetto reale — RLS filtra a zero righe anche per anon con un
  grant implicito), RPC a 14 parametri (post-fixup) e a 16 parametri entrambe funzionanti, CHECK di
  dimensione che rifiuta un payload sovradimensionato (100 voci finte, limite 60), dati di test
  puliti ad ogni giro (`QATrophyDetail`/`QATrophyDetail2`/`QATrophyOversize`, incluse le
  rivendicazioni nickname associate). **Non verificato in questo giro**: nessun playtest nel
  browser (creare una carriera reale con più trofei/premi e vedere il pannello espanso renderizzato
  con dati veri, non solo test/REST) — vedi [[tech-debt]] se si vuole chiudere anche quel punto.

### Restyling "Matchday" esteso a tutta l'app, con maglia vettoriale al posto della foto
- **Data:** 2026-10-30 (voce scritta il 2027-01-01 a partire dai commit)
- **Decisione:** lo stile "diretta TV" scelto dall'utente per la schermata di gioco è stato esteso a
  tutte le schermate di calciatore e allenatore. La maglia è un SVG (`Jersey.tsx`) con sei fantasie;
  colori da `CLUB_COLORS`, fantasie scritte a mano per 40 club e per le nazionali, verde e oro come
  ripiego per svincolati e club senza colori. Rimossi `JerseyBadge.tsx` e `public/jersey/base.webp`.
- **Impatto:** `src/lib/career/{kits,club-colors,summary}.ts`, `src/data/{club-kits,national-kits}.ts`,
  `src/types/kit.ts`, `MdButton.tsx`, `ResumeCareerCard.tsx`, componenti `career/` e `coach/`.
  Archivio e classifica si aprono anche dal menu; il riepilogo allenatore ha il bottone "Menu".

### Correzioni dopo la verifica nel browser del restyling Matchday
- **Data:** 2027-01-01
- **Decisione:**
  - Immagini TheSportsDB solo da `r2.thesportsdb.com`: su `www.` le stesse immagini danno 404. I test
    di `clubs`, `competition-badges` e `competition-trophies` ora rifiutano `www`.
  - `.matchday-shell`: al posto della fascia diagonale al 45% un alone che si spegne prima dei bordi.
    L'intensità sta in `--club-glow` e `--field-vignette`, diversa per tema.
  - Verde, rosso e grigio dei testi ritarati in `globals.css` e `design-tokens.ts` per stare sopra
    4,5:1 anche nei chip colorati. Il testo su fondo rosso usa `--color-background`, non bianco.
  - "Ricomincia" chiede conferma con un pannello dell'app, focus iniziale su "Continua a giocare".
- **Perché:** con un secondario bianco (Vélez) la fascia rendeva illeggibili menu e timeline; un tocco
  sbagliato su "Ricomincia", accanto a "Menu", cancellava la carriera.
- **Alternative:** `window.confirm`, scartato: fuori dallo stile e blocca la pagina nel WebView2.
- **Impatto:** `src/data/*`, `globals.css`, `design-tokens.ts`, `CareerGame.tsx`, `RestartDialog.tsx`,
  `CareerTimeline.tsx`, `PlayerCard.tsx`, `IdentityForm.tsx`, archivi e overlay dei momenti.

### Secondo sito sul Raspberry Pi (`myroad.gioix.dev`), GitHub Pages resta
- **Data:** 2027-01-01
- **Decisione:** export statico root-relative in un'immagine nginx arm64 costruita sul PC
  (`Dockerfile`, `deploy/`, `scripts/build-pi.ps1`), dietro il tunnel Cloudflare `pi-pubblico`, aperto a
  tutti. Nessuna porta sull'host, rete interna senza uscita, file system in sola lettura.
- **Limiti:** aggiornamento a mano. `localStorage` è per indirizzo: le carriere di GitHub Pages non si
  vedono qui, e il `device_id` è diverso, quindi un nickname già usato là risulta occupato.
- **Da ricordare:** la CSP in `deploy/nginx.conf` elenca gli host esterni; uno nuovo usato dal gioco va
  aggiunto lì o sul Pi viene bloccato, mentre su Pages, exe e APK funziona.
- **Alternative:** build Node dentro l'immagine, scartata: lenta in emulazione e senza vantaggi per file statici.

### Classifica con profili: stesso nickname su più dispositivi, codice via email
- **Data:** 2027-01-01
- **Decisione:** il nickname appartiene a un profilo e più `device_id` puntano allo stesso profilo. Un
  dispositivo si collega con un codice mandato per email. Ogni carriera si salva una volta
  (`unique(profile_id, client_entry_id)`) e la classifica mostra la migliore per profilo e pista.
  L'invio passa da una coda in `localStorage` (`carriera:publish-queue`): senza rete il punteggio parte
  al prossimo avvio. L'utente ha autorizzato l'azzeramento della classifica (fase di test).
- **Email:** richiesta dell'utente, perché un codice da conservare si dimentica. Di email e codici si
  salva solo sha256; l'email ha un valore casuale in `myroad_secrets`: se cambia, nessuno recupera il profilo.
  La casella è quella di GestionaleTabacchi, per scelta dell'utente: la funzione legge `reporting_config`
  (di quell'app, sola lettura), quindi cambiare lì la password vale anche per il gioco.
- **Unione:** se l'email è già di un profilo, il dispositivo ci si collega; il profilo corrente senza email
  confluisce (carriere comprese), uno con una sua email resta intatto.
- **Formula:** calciatore `(OVR-60)*25 + trofei*60`, allenatore `(reputazione-30)*20 + trofei*120`, più
  `premi*120` e `min(M€,100)*2`. Prima l'OVR copriva da solo l'84-99% del punteggio (18.000 carriere simulate).
- **Launcher:** porta casuale a ogni avvio voleva dire un `localStorage` nuovo, quindi salvataggi e
  nickname persi. Ora porte fisse 47623-47625. I salvataggi sulle vecchie porte non si recuperano.
- **Alternative:** login completo (Supabase Auth), scartato: l'istanza è condivisa con un'altra app.
  Cloudflare Email, scartato: col piano gratuito invia solo a indirizzi verificati.
- **Impatto:** `supabase/player-profiles.sql` (sostituisce tutti gli altri `.sql`),
  `supabase/functions/myroad-send-code/`, `lib/leaderboard/`, `useCareerPublish`, `useLeaderboardSettings`,
  `NicknameField`, `ProfileLinkPanel`, `PublishStatusLine`, `Leaderboard`, `EmbeddedStaticServer.cs`.
  Lo schema nuovo mantiene le RPC usate fino alla 0.19.0.
