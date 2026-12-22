# Umbra Arcana — regolamento

Tagline: **Every card has a dark side.**

Non si vince togliendo punti vita. Si conquista il tavolo con luce, ombra, posizione e anomalie. La candela è una risorsa e una mossa, non un ornamento.

I numeri qui sotto sono i valori iniziali, raccolti in `game/src/rules/config.ts`.

## Tavolo

Cinque colonne, due file. Una creatura per casella. Le colonne si contano da 1 a 5.

La candela sta nelle colonne 2, 3 o 4. Illumina la propria colonna e le due vicine:

| Candela | Luce | Ombra |
| --- | --- | --- |
| 2 | 1–3 | 4–5 |
| 3 | 2–4 | 1 e 5 |
| 4 | 3–5 | 1–2 |

I due lati condividono la stessa luce. Si parte dalla colonna 3. La specifica propone 7 tacche; in prova quelle bastavano a circa tre round e troppi duelli finivano pari. Il valore in uso è 11, sempre in `config.ts`. Se la cera finisce e le stelle sono pari, last light riaccende 2 tacche. Un secondo pari è un pareggio.

Ogni creatura ha un effetto Light e un effetto Shadow. Non ha attacco né vita. L'effetto si decide quando la carta viene giocata, dopo lo spostamento simultaneo della candela, e resta quello anche se la luce cambia dopo. Le creature già in tavola contano per l'anomalia, ma non riattivano l'effetto, salvo regola scritta sulla carta.

## Mazzo e obiettivo

Mazzo da 15, al massimo 3 copie. Mano iniziale 4. Dal secondo round si pesca 1 carta, fino a 6. Mano piena: non si pesca. Mazzo vuoto: non si rimescola. Senza carte in mano si può passare.

Vince subito chi arriva a 3 stelle. Se la cera finisce prima, vince chi ha più stelle dopo quel round. Parità: pareggio. La vita non spareggia.

## Round

1. Si rivela un'anomalia. Non cambia dopo la scelta.
2. Planning segreto: una carta e una casella libera della propria fila, oppure passo. Fila piena: si può sostituire una propria creatura, che va nello scarto. Si sceglie anche di lasciare la candela, o di spostarla a sinistra o a destra.
3. Commit. L'avversario non vede la carta appena scelta.
4. Reveal. I due spostamenti si sommano e il risultato resta tra 2 e 4. Versi opposti si annullano. Ogni intenzione valida di spostamento costa 1 cera, anche se viene annullata. Una mossa impossibile sul bordo è disabilitata.
5. Si posano le carte. Si congela Light o Shadow in base alla luce dopo lo spostamento.
6. Gli effetti si risolvono nell'ordine di iniziativa, che alterna ogni round ed è mostrato prima della scelta. Una creatura rimossa prima di attivarsi non risolve l'effetto. Una creatura mossa prima di attivarsi conserva l'effetto già congelato.
7. Si valuta l'anomalia sul tavolo finale. Punteggio più alto: una stella. Pari, o entrambi a zero: nessuna stella.
8. Si consuma 1 tacca di fine round. Se i costi superano la cera, la cera va a zero e il round si risolve comunque. Il duello finisce alla fine del round in cui la cera arriva a zero.

Non c'è un timer. La cera conta le decisioni.

## Anomalie

- **Moonwalk.** Punti = proprie creature in ombra.
- **In the Spotlight.** Punti = proprie creature in luce.
- **Center Stage.** 1 se occupi la colonna 3, altrimenti 0.
- **Edge Lords.** Punti = proprie estremità occupate, colonne 1 e 5.
- **Strange Company.** Punti = identità diverse nella propria fila.
- **Perfect Pair.** 1 se hai esattamente due creature in luce, altrimenti 0.
- **The Threshold.** 1 per coppia adiacente con una creatura in luce e una in ombra.
- **Twin Orbit.** 1 per coppia speculare occupata (1–5, 2–4).
- **The Constellation.** 1 per coppia adiacente di creature diverse (una creatura può partecipare a due coppie).

Il mazzo delle nove anomalie è mescolato con il seed. Nessuna ripetizione nel set né tra due set consecutivi. L’anteprima tattica mostra il punteggio potenziale e la faccia della carta per ogni movimento legale rivale, prima della carta avversaria e degli effetti.

## Carte

| Carta | Rarità | Light | Shadow |
| --- | --- | --- | --- |
| Bog Eye | Common | Rivela una carta a caso della mano rivale. | Pesca, se puoi. |
| Cheddar Fiend | Common | Protegge una tua creatura adiacente dal prossimo spostamento forzato. | Scambia colonna con una creatura avversaria nella stessa zona, se le caselle d'arrivo sono libere. |
| Ember Imp | Common | Consuma 1 cera in più. | Si sposta verso la casella illuminata libera più vicina. Pareggio: sinistra, o la scelta già pianificata. |
| Vial of Doom | Common, azione | Toglie un sigillo. | Toglie una tua creatura e peschi. |
| Wax Moth | Common | Protegge una tua creatura adiacente. | Recupera 1 cera, senza superare 11. |
| Sleepwalker | Common | Si blocca fino a fine round successivo. | Scambia colonna con una tua creatura non protetta. |
| Toad Hexer | Unusual | Sigilla una casella libera rivale fino a fine round successivo. | Sposta una creatura avversaria di una colonna verso una casella libera, non sigillata e non protetta. |
| Old Diver | Unusual | Blocca gli spostamenti forzati su di sé fino a fine round successivo. | Recupera la carta in cima al tuo scarto, se hai spazio. |
| Voltjelly | Unusual | Si sposta in una casella adiacente illuminata e libera. | Sposta una tua creatura adiacente di una colonna in una casella libera. |
| Paper Crow | Unusual | Guardi la prima carta del mazzo: la lasci o la mandi in fondo. | Si sposta in una casella libera in ombra. |
| Mister Smoke | Arcane | Muove la candela di un passo nella direzione pianificata, senza costo extra. | Inverte luce e ombra solo per il punteggio di questo round. |
| Crooked Clock | Arcane, azione | Annulla un sigillo nella tua fila e peschi se ci è riuscito. | Recupera l'ultima carta dello scarto che non sia Crooked Clock. |

Le azioni non restano in tavola. La colonna scelta decide Light o Shadow, anche se la casella è occupata.

I bersagli si scelgono in Planning, sia per Light sia per Shadow, perché la candela finale dipende anche dall'avversario. Se il bersaglio non è più valido, l'effetto non si applica e il log lo dice. Nessuna scelta casuale nascosta, tranne la rivelazione di Bog Eye, che la carta dichiara casuale. Senza bersagli validi, una creatura può comunque essere giocata come corpo.

Protezione, blocco e sigillo durano fino a fine round successivo, oppure fino al primo uso per la protezione. Uno spostamento forzato consuma la protezione e fallisce. Un blocco ferma qualsiasi spostamento.

## Scelte non specificate

- In Planning si scelgono i bersagli di entrambi i lati della carta. In risoluzione conta solo il lato congelato.
- Lo scambio di Cheddar riesce solo se la casella d'arrivo di ciascuna creatura, sulla propria fila, è libera.
- Mister Smoke Light usa la direzione di candela già pianificata. Se hai scelto di restare, l'effetto non muove nulla.
- Se entrambi attivano Mister Smoke Shadow, le due inversioni si annullano.
- La notte è una sequenza di 3 duelli tra i tavoli sbloccati. La sconfitta non chiude la notte e non toglie ricompense già date.
- Le famiglie per il segreto "solo le sue carte": Cheddar con Wax Moth; Imp con Vial of Doom; Toad con Bog Eye; Diver con Voltjelly; Smoke con Paper Crow, Sleepwalker e Crooked Clock.

## Fuori da questo regolamento

Niente valuta a pagamento. Lo shop resta Coming Soon finché non vende cosmetici a prezzo fisso. Twitch, multiplayer e cattura clip non fanno parte di questa versione.


## Collezione e progressione

Il mazzo iniziale ha 15 carte e lascia Mister Smoke e Crooked Clock da scoprire. I cinque avversari hanno mazzi propri indipendenti dalla collezione del giocatore. I salvataggi precedenti conservano carte, mazzi e premi validi. Ogni premio busta guadagnato si accumula e le probabilità si ricalcolano in base alle copie disponibili, massimo tre per carta. Una busta interrotta è ripresa senza pagare di nuovo; se mancano copie disponibili gli slot residui restituiscono 2 Star Dust ciascuno. A collezione completa non si consumano buste o polvere. Nessuna busta è acquistabile con denaro reale.

## Segreto aggiuntivo

"The Candle Refuses": conquista una stella in un round in cui le due intenzioni opposte annullano lo spostamento della candela. La pagina del notebook è nascosta fino alla scoperta ed è riscattabile una sola volta.
