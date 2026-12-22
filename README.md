# Umbra Arcana

Gioco di carte per PC (Steam / Epic Games), cupo e magico, con testi in inglese. Una giovane scienziata sfida Mister Smoke, una creatura di fumo con tuba e candela, sul tetto di un vecchio osservatorio. Per ora il progetto contiene la fase di concept design.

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
| `08-in-the-dark.jpg` | Proposta: al buio Mister Smoke dichiara una carta, credergli o no |
| `09-caught.jpg` | Proposta: il fiammifero rivela la bugia |
| `10-shop.jpg` | Shop: Mister Smoke al carretto |
| `11-settings.jpg` | Impostazioni, sezione audio |

## Proposta di gioco: la candela

Da confermare. *A card game where you can cheat, but only in the dark.*

- **Una sola candela per tutti e due.** Non c'è mana: ogni carta giocata consuma cera pari al suo costo. Si parte da 20.
- **La luce si restringe.** Con più di 12 di cera tutto il tavolo è illuminato, da 12 a 1 solo il centro, a 0 niente.
- **Alla luce si gioca scoperto.** Al buio la carta va coperta e si dichiara cos'è. Vale come la carta dichiarata, e si paga la cera di quella.
- **Tre fiammiferi a testa.** Uno serve a scoprire una carta avversaria. Se era una bugia, la carta brucia. Se era vera, chi ha dubitato subisce il suo attacco.
- **Il mazzo è un indizio.** Le copie per carta sono poche e note, quindi se sul tavolo ci sono tre Old Diver almeno uno è falso.

I numeri sono un punto di partenza da provare giocando. `03-match.jpg` mostra ancora il mana: va aggiornata se la proposta passa.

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
