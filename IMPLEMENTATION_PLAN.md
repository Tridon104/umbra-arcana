# Piano di implementazione

Stack tenuto: Vite, TypeScript, niente servizi esterni. Il motore sta in `game/src/rules/` e non dipende dal rendering.

## Cosa si conserva

Logo, dipinti, carte illustrate esistenti, menu con insegne ritagliate, tavolo, candela, notebook, storia, audio generato, cinque avversari.

## Cosa si sostituisce

Il duello a vita e attacco, le corsie al buio, le bugie, i fiammiferi, il soffio sulla candela. Quei sistemi non entrano nel nuovo motore.

## Fase 1 — fetta verticale

- [x] Tavolo 5x2, candela 2–4, luce e ombra leggibili
- [x] 12 carte, 6 anomalie, stelle, cera
- [x] Planning, commit, reveal, log
- [x] Bot Cheddar Fiend, solo mosse legali
- [x] Tutorial interattivo
- [x] Replay deterministico dell'ultimo round
- [x] Test del motore, typecheck, build
- [x] Una partita giocata fino al risultato

## Fase 2 — varietà

- [x] Cinque avversari con profili diversi
- [x] Tonight e Quick Duel
- [x] Indizio di carattere dopo il commit, mai la mossa esatta in anticipo

## Fase 3 — progressione

- [x] Collezione e deck builder
- [x] Star Dust e pacchetti con probabilità pubblicate
- [x] Missioni con premi assegnati una sola volta
- [x] Notebook e il segreto del cappello
- [x] Salvataggio versionato e migrazione
- [x] Shop indicato come Coming Soon

## Fase 4 — dopo

Seed condiviso, Community Night, clip, boss nuovi, Twitch. Non sono in questa versione.

## Limiti

Il replay ricostruisce l'ultimo round da seed e intenzioni. Non esporta un video.
Le quattro carte nuove usano un segnaposto dichiarato.
L'apertura della busta mostra le tre carte e le mette in collezione. Non c'è ancora il sigillo di cera da rompere.
Il secondo segreto, Bog Eye accanto a Cheddar in ombra, non ha ancora la reazione in tavolo.
In simulazione restano molti pareggi: la candela è condivisa e le due file scelgono spesso colonne simili.
La cera iniziale è 11, non 7: con 7 il duello durava circa tre round.
