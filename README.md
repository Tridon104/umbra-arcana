# Umbra Arcana

Gioco di carte per PC, cupo e magico, con testi in inglese. Sul tetto di un vecchio osservatorio si gioca sotto una candela. Ogni carta ha un lato in luce e un lato in ombra. Spostare la candela cambia quale lato conta.

*Every card has a dark side.*

## Come si gioca

```bash
cd game
npm install
npm run dev
npm test
npm run sim
npm run build
```

Il regolamento è in `GAME_DESIGN.md`. Il piano e le fasi sono in `IMPLEMENTATION_PLAN.md`.

Una partita: scegli una carta, una colonna della tua fila e se muovere la candela. L'avversario sceglie insieme a te. Vince chi arriva a 3 stelle, oppure chi ne ha di più quando la cera finisce. Se le stelle sono pari, last light riaccende la candela per un ultimo giro.

Play apre Tonight: tre duelli, tavoli che si sbloccano vincendo. Quick Duel è una partita sola. Deck costruisce il mazzo da 15. Lo shop è Coming Soon.

## Prove sul tavolo

Al primo ingresso, **Learn** apre una mano guidata in otto passaggi. Puoi saltarla o ripeterla durante la scelta di una carta. La lezione usa un duello separato e conserva la mossa in corso. **Rules** riunisce le fasi del turno e i nove obiettivi.

Durante i test, **Packs → Test packs** permette aperture gratuite illimitate anche con la collezione completa. Tocca la busta o trascina il dito sul sigillo. Puoi girare una carta per volta o usare **Reveal all**. **Open another** apre subito la prossima. Le carte di prova non modificano collezione, polvere, premi o missioni.

**Collection packs** usa le buste guadagnate o la polvere, come prima. Una busta già riscattata viene ripresa alla riapertura di Packs. Per distribuire il gioco senza la modalità di prova, imposta `VITE_TEST_PACKS=false` durante la build.

## File

| File | Contenuto |
| --- | --- |
| `game/src/rules/engine.ts` | Regole del duello, senza grafica |
| `game/src/rules/cards.ts` | Catalogo delle 12 carte |
| `game/src/rules/anomalies.ts` | Le nove anomalie |
| `game/src/rules/bot.ts` | I cinque profili di avversario |
| `game/src/duel.ts` | Tavolo, planning, reveal, log, replay |
| `game/src/lesson.ts` | Mano guidata |
| `game/src/packs.ts` | Apertura delle buste e modalità di prova |
| `game/src/rules/forecast.ts` | Anteprima tattica delle mosse della candela |
| `game/src/rules/rivals.ts` | Mazzi unici degli avversari |
| `game/src/progress.ts` | Collezione, buste, missioni |
| `game/src/screens.ts` | Menu e schermate fuori dal tavolo |

Wax Moth, Paper Crow, Sleepwalker e Crooked Clock hanno un disegno proprio sul tavolo e in mano.

## Concept

Le schermate in `concept/` sono i dipinti di partenza. Menu, tavolo, creature e carte illustrate vengono da lì. Il duello a vita e attacco non è più il gioco.
