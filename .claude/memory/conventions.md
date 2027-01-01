---
type: conventions
tags: [memory, conventions]
updated: [2026-08-21]
---

# Convenzioni Locali
Pattern e regole specifiche del progetto. Workaround che generano debito → [[tech-debt]].

## Lingua
- **Tutta l'interfaccia utente e i testi visibili sono in italiano** (richiesta esplicita dell'utente) — label, messaggi di errore, copy dei bottoni, nomi delle decisioni/eventi.
- Codice, commenti, nomi di variabili/funzioni restano in inglese come da standard.
- I nomi propri (club, competizioni, nazionalità) restano nella loro forma reale/originale (es. "Champions League", non tradotto).

## RNG testabile
- Ogni funzione del motore che usa casualità accetta un parametro `rng: Rng = Math.random` opzionale (tipo `() => number`), per permettere test deterministici passando un RNG finto. Pattern usato in `progression.ts`, `engine.ts`, `decisions.ts` — mantenerlo per ogni nuova funzione probabilistica.

## Struttura cartelle
- `lib/career/`: dominio puro, zero dipendenze da React — nessun file qui deve importare da `components/`.
- `components/ui/`: primitive generiche (Button, Card, Field, SegmentedControl) — nessuna logica di dominio.
- `components/features/career/`: componenti specifici del gioco, possono importare da `lib/career/` e `data/`.
- Test co-locati (`*.test.ts`/`*.test.tsx` accanto al file), mai in cartella `tests/` separata.

## Design tokens
- `constants/design-tokens.ts` è la fonte di verità TypeScript; `app/globals.css` duplica gli stessi valori come CSS custom properties (necessario per Tailwind v4 `@theme inline` + dark mode via classe). Se si cambia un colore, aggiornare **entrambi** i file.
- `--color-pitch` (verde campo) è **sempre verde**, non segue light/dark — usarlo per qualunque elemento che rappresenta un campo da calcio o una maglia. Non usare `--color-primary` per quello (cambia colore col tema).

## Vincoli noti
- Il piano di implementazione dettagliato vive fuori dal repo: `C:\Users\Gioix\.claude\plans\piped-bouncing-cocke.md` — leggerlo prima di riprendere lo sviluppo.
- Stemmi dei club: solo hotlink a URL esterni se mai implementati, mai download/salvataggio di loghi nel repo (rischio copyright su marchi registrati).
- **Test di layout mobile in browser (Claude in Chrome)**: `resize_window` del tool browser non altera il vero viewport di rendering in questo ambiente (`window.innerWidth` resta quello desktop nonostante l'API dichiari successo, verificato empiricamente il 2026-08-12) — non fidarsi del suo esito per verificare breakpoint Tailwind. Tecnica che funziona: iniettare un iframe con `width`/`height` fissi (es. 390×844) nella pagina via `document.documentElement.innerHTML`, puntato allo stesso `localhost:3000` — un iframe ha un proprio viewport CSS indipendente, quindi le media query rispondono correttamente. Vedi [[decisions]] per il caso reale che ha portato a questa scoperta.
- **Overlay con timer di auto-dismiss (pattern `MomentOverlay`/`CoachMomentOverlay`) richiede una `key` esplicita dal chiamante ad ogni nuovo "moment"** (es. `key={`moment-${momentIndex}-${moment.kind}`}`) — senza remount, il timer interno del componente precedente resta vivo e il countdown del nuovo moment eredita tempo già trascorso, facendolo sparire prima del previsto (o subito, se il moment precedente era quasi scaduto). Bug reale trovato il 2026-08-16 su `CoachMomentOverlay` (mancava la `key`, presente invece nell'equivalente calciatore) da un agente di QA — verificare sempre che ogni nuovo componente overlay-con-timer venga montato con una key legata all'identità del moment corrente, non solo con una condizione booleana.
- **Tradurre un codice interno in un'etichetta italiana: preferire sempre una label-map di sola visualizzazione (`Record<T, string>`, es. `POSITION_LABELS`, `AWARD_LABELS`, `ARCHETYPE_LABELS`, `COACH_SEASON_TITLE_LABELS`) piuttosto che rinominare i valori del tipo sottostante.** Vale soprattutto quando il valore è già persistito (localStorage/Supabase) o usato come chiave di logica altrove (`Record<T, ...>` esaustivi, `Set<T>`, confronti `===`) — rinominare i valori stessi richiederebbe una migrazione dati reale oltre al refactor di ogni sito di logica, per un cambiamento che nell'intento dell'utente è quasi sempre solo estetico. Caso reale: etichette ruoli calciatore tradotte in sigle italiane (2026-08-18, `POSITION_LABELS` in `src/lib/career/position-labels.ts`) senza toccare il tipo `Position` — vedi [[decisions]].
- **Claude in Chrome opera sul browser reale dell'utente, non su un profilo isolato**: qualunque `localStorage`/dato di test scritto durante una sessione di verifica (identità, salvataggi, pubblicazioni in classifica) è **reale**, persiste tra sessioni, e — per la classifica globale — può finire sul DB Supabase di produzione condiviso con un'altra app dell'utente. Va sempre ripulito esplicitamente a fine test (chiavi `carriera:save`/`carriera:coach-save`/entry di archivio), e per qualunque test che possa arrivare al ritiro/pubblicazione va installato **prima** l'override `window.fetch` che blocca le richieste verso `supabase.co` (vedi [[decisions]], sessione QA 2026-08-18) — non a posteriori. Lezione imparata da 3 episodi reali in una singola sessione (2 pubblicazioni accidentali in classifica, 1 salvataggio "Test" dimenticato che ha causato un fraintendimento dell'utente in una sessione successiva) — vedi [[tech-debt]] per il gap strutturale (nessun modo lato UI/env di disabilitare la pubblicazione durante i test).
- **Tecnica per riprodurre deterministicamente uno scenario RNG-gated nel browser**: sovrascrivere `window.Math.random = () => X` via `javascript_tool` prima di innescare l'azione — ma attenzione, un singolo valore fisso `X` si applica a **ogni** chiamata `Math.random()` nell'intero ciclo (crescita OVR, trofei, infortuni, retrocessione, ecc. tutti insieme), quindi un valore troppo basso (es. `0`) può far scattare contemporaneamente eventi che nel gioco reale sarebbero mutuamente rari/esclusivi (es. vittoria del campionato che blocca la retrocessione nello stesso ciclo, vedi `applyClubTierMovement` in `club-progression.ts`) invece del solo scenario che si vuole isolare — va scelto un valore intermedio che soddisfi la sola soglia di probabilità voluta (`rng() < chance`) restando sopra le altre. Caso reale: BUG-02, isolare la retrocessione senza il trofeo ha richiesto `0.05` invece di `0` dopo un primo tentativo fallito — vedi [[decisions]].
- **`CREATE OR REPLACE FUNCTION` con parametri AGGIUNTI non sostituisce una funzione RPC Supabase già in produzione**: Postgres tratta una lista di tipi argomento diversa come una funzione nuova e distinta (anche se i nuovi parametri hanno un default) — non è possibile cambiare gli argomenti di una funzione con un semplice `create or replace`. Risultato osservato: due overload dello stesso nome coesistono sul DB, e PostgREST rifiuta con `PGRST203` "Could not choose the best candidate function" qualunque chiamata con il vecchio numero di parametri (ambiguità tra match esatto e match-coi-default) — l'esatto opposto di una "rete di sicurezza per un client non ancora aggiornato" se quello era lo scopo dei default. Per sostituire davvero la firma di una RPC già live serve un `drop function if exists` esplicito sulla vecchia firma (stesso rituale delle altre migrazioni incrementali del progetto: file `.sql` separato, mai riscrivere quello già eseguito) prima/dopo il `create or replace`. Caso reale: `supabase/career-ranks-trophy-detail.sql`/`-fixup.sql`, 2026-08-21 — vedi [[decisions]].
- **Provare l'app in locale senza toccare la classifica reale**: avviare il dev server su un'altra
  porta, per avere un `localStorage` separato, con `NEXT_PUBLIC_SUPABASE_URL` verso un finto server
  locale. Più sicuro dell'override di `window.fetch`, che si perde a ogni ricarica. Con RTK
  `npx next dev -p` fallisce: usare `node node_modules/next/dist/bin/next dev -p 3100`.
- **Immagini TheSportsDB**: solo `r2.thesportsdb.com`, anche se l'API restituisse `www.`.
- **Articoli davanti ai nomi di club e campionati**: mai `al ${club.name}`, sempre `withArticle(club.name, "al")`
  (`lib/shared/club-article.ts`, forme `il`/`Il`/`al`/`dal`/`del`/`sul`); per i
  campionati `withLeagueArticle`. Un nuovo club femminile che inizia per
  consonante va aggiunto a `FEMININE_CLUB_NAMES`.
- **Classifica**: pubblicare solo con `useCareerPublish` (passa dalla coda) e usare `NicknameField` per
  ogni campo nickname. Mai esporre `device_id`: è la credenziale del dispositivo.
- **Funzione SQL `stable` chiamata nella stessa istruzione di una che scrive**: non vede le righe appena
  create. Servono due istruzioni in plpgsql.
- **Provare l'exe vero senza toccare i dati dell'utente**: avviarlo con `WEBVIEW2_USER_DATA_FOLDER` su una
  cartella temporanea e `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9333`, poi CDP.
- **Script `.ps1`**: niente trattini lunghi nelle stringhe; senza BOM PowerShell 5.1 li legge come virgolette.
- **SQL distruttivo su Supabase**: il connettore chiede una conferma che in sessione si annulla da sola;
  va eseguito nell'SQL Editor, dall'utente o nel suo Chrome con il suo consenso.
