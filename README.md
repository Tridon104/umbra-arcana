# Umbra Arcana

Gioco di carte per PC (Steam / Epic Games), cupo e magico, con testi in inglese. Una giovane scienziata sfida Mister Smoke, una creatura di fumo con tuba e candela, sul tetto di un vecchio osservatorio. Il progetto contiene la notte giocabile contro cinque avversari, e i concept da cui nasce.

## Direzione artistica

- **Disegno:** contorno a pennello irregolare, colori pieni, una sola ombra netta. Niente bagliori, scintille, sfumature o cornici metalliche.
- **Palette:** notte viola, verde acqua, arancio, prugna, giallo e color crema per testi e carte.
- **Tono:** umorismo asciutto. I personaggi sono annoiati, stanchi o imbronciati, non mostri che ringhiano.
- **Carte:** bordo crema, disegno grande su un colore pieno, costo in alto a sinistra, attacco (arancio) e vita (cuore rosso) sul disegno, nome sotto. Sul tavolo restano solo disegno, attacco e vita. I puntini indicano la rarità, da uno a quattro.
- **UI:** insegne dipinte come quelle del menu e testo direttamente sulla scena. Font: Londrina Solid.

## Schermate (`concept/`)

| File | Schermata |
| --- | --- |
| `01-main-menu.jpg` | Menu principale (dipinto v4, insegne in inglese, carte nuove) |
| `02-matchmaking.jpg` | Ricerca avversario: la sedia di fronte è vuota |
| `03-match.jpg` | Partita (dipinto v4, pulsante in inglese, carte nuove) |
| `04-pack-opening.jpg` | Busta aperta sul tavolo, ultima carta da girare |
| `05-deck.jpg` | Collezione e mazzo da 20 carte |
| `06-victory.jpg` | Vittoria: lei porta il cappello di Mister Smoke |
| `07-card-design.jpg` | Le otto carte e il dorso |
| `08-in-the-dark.jpg` | Al buio Mister Smoke dichiara una carta, credergli o no |
| `09-caught.jpg` | Il fiammifero rivela la bugia |
| `10-shop.jpg` | Shop: Mister Smoke al carretto |
| `11-settings.jpg` | Impostazioni, sezione audio |

Le schermate 03, 08 e 09 sono nate prima del gioco: mostrano ancora il mana o numeri vecchi. Buste e shop esistono solo come concept.

## Il gioco (`game/`)

Una notte sono cinque tavoli: Cheddar Fiend, Ember Imp, Toad Hexer, Old Diver e Mister Smoke. La candela parte sempre più corta e ogni avversario ha un carattere diverso. Alla terza sconfitta la notte finisce. Ogni tavolo vinto riporta una stella. Ogni carta dice cosa fa quando entra o quando attacca. In una corsia illuminata si può anche posarla coperta: si gira quando l'avversario colpisce quella corsia. Una volta a partita si può soffiare sulla candela. Il Notebook tiene stelle, notti e i capitoli della storia. Buste e missioni non ci sono ancora.

*You share one candle. When it burns low, you can lie.*

```bash
cd game
npm install
npm run dev      # gioca in locale
npm test         # regole ed equilibrio
npm run sim      # migliaia di partite simulate
npm run build    # versione da pubblicare, in game/dist
```

### Regole

1. **Una candela per tutti e due**, 30 di cera. Ogni carta ne brucia quanto il suo costo. Nel tuo turno continui a giocare finché non hai bruciato più di lui.
2. **A fine turno le tue carte colpiscono** quella di fronte, oppure l'avversario se la corsia è vuota. La candela perde 1. Si parte da 25 di vita.
3. **A 18 di cera le corsie laterali vanno al buio**, a 0 anche il centro.
4. **Al buio la carta va coperta e dici tu cos'è.** Combatte come la carta dichiarata e brucia sempre 2 di cera.
5. **Tre fiammiferi a testa.** Una bugia scoperta brucia. Se era vero, chi ha dubitato subisce l'attacco della carta.
6. **A candela spenta** resta un turno a testa. Poi le carte si girano, le bugie bruciano, le altre colpiscono ancora e vince chi ha più vita.

La fiamma sul cappello di Mister Smoke trema nel 70% delle sue bugie e nel 20% delle sue verità.

### Perché questi numeri

Il simulatore ha cambiato due regole della prima idea. Pagando la carta dichiarata, mentire non conveniva mai: ora al buio tutto costa 2. Con un limite fisso di carte per turno la più grossa era sempre la scelta giusta: ora conta chi ha bruciato di più. I test controllano che nessun modo di giocare fisso (sempre onesto, sempre bugiardo, mai un dubbio) batta stabilmente Mister Smoke.

### File

| File | Contenuto |
| --- | --- |
| `src/cards.ts` | Carte e mazzo |
| `src/game.ts` | Regole, senza grafica. `RULES` contiene tutti i numeri |
| `src/smoke.ts` | Come gioca, mente e dubita Mister Smoke |
| `src/match.ts` | Tavolo, animazioni, mouse e tastiera |
| `src/screens.ts` | Menu, regole, mazzo, impostazioni, finale |
| `src/audio.ts` | Valzer, vento ed effetti, generati al momento con WebAudio |

Le immagini in `game/public/` si rigenerano con `npm run game-art` in `concept/source`.

## Carte

| Carta | Costo | Attacco / Vita | Rarità | Copie nel mazzo |
| --- | --- | --- | --- | --- |
| Bog Eye | 1 | 1 / 2 | 1 | 3 |
| Ember Imp | 1 | 2 / 1 | 1 | 3 |
| Cheddar Fiend | 2 | 2 / 3 | 1 | 3 |
| Vial of Doom | 2 | magia: Deal 4 damage. | 2 | 3 |
| Toad Hexer | 3 | 3 / 4 | 2 | 3 |
| Voltjelly | 4 | 4 / 4 | 3 | 2 |
| Old Diver | 5 | 3 / 7 | 3 | 2 |
| Mister Smoke | 7 | 7 / 7 | 4 | 1 |

## Rigenerare le schermate

Le illustrazioni in `concept/source/art/` sono generate con AI. Carte, testi e interfaccia sono impaginati in HTML/CSS: i dati delle carte sono in `screens.mjs`, lo stile in `style.css`. In menu e partita `render.mjs` ritaglia dita, capelli e laser dai dipinti e li rimette davanti alle carte. Servono Node 20+ e Chrome.

```bash
cd concept/source
npm install
npm run render
```

Se Chrome non si trova in `/usr/local/bin/google-chrome`, indica il percorso con `CHROME_PATH`.

## Archivio

`concept/archivio/` contiene le versioni precedenti: `v1/`, `direzioni/`, `v2-serigrafia/`, `v3-3d/`, `v4-cartoon/` (da cui vengono menu e campo), `v5-adult/` e `v6-glossy/`.
