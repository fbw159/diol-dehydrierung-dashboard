# Diole als Wasserstoffspeicher – Dashboard

Interaktiver Vergleich von Diol/Lacton-Paaren als flüssige Wasserstoffspeicher (LOHC):

```
Diol(l)  ⇌  Lacton(l) + 2 H₂(g)
```

Das Dashboard berechnet, wie viel Wärme die Dehydrierung je freigesetztem Mol H₂ braucht –
aufgeteilt in **Reaktionsenthalpie**, **Aufheizen des Zulaufs** und **Verdampfung** von Diol und
Lacton in den H₂-Strom – und vergleicht R-substituierte 1,5-Pentandiol/δ-Valerolacton-Systeme mit
der Referenz **1,4-Butandiol/γ-Butyrolacton**.

**Online:** https://fbw159.github.io/diol-dehydrierung-dashboard/

## Was das Dashboard zeigt

| Bereich | Inhalt |
|---|---|
| Übersicht | Ergebnis in einem Satz, Wärmebedarf je System (gestapelt), Verlauf über dem Zielumsatz, ausgewähltes System, sortierbare Vergleichstabelle |
| Kandidaten | Reaktionsgleichungen mit Strukturformeln (Substituent R grün markiert) und Datenblatt je System |
| Stoffdaten | Thermochemische Daten aller 24 Stoffe mit Herkunft; Dampfdruckmodell gegen Messwerte |
| Methodik | Bilanzraum, Gleichungen, Kennzahlen, Shortlist-Kriterium, Datenhinweise |
| Quellen | Alle verwendeten Quellen, Arbeiten der Arbeitsgruppe zuerst, mit „wofür verwendet“ |

Prozessparameter (Zielumsatz oder Reaktortemperatur, Druck, Zulauftemperatur, Wärmerückgewinnung,
Shortlist/alle Systeme) stehen in der Leiste oben. Sie werden in der Adresszeile gespeichert –
ein kopierter Link öffnet genau dieselbe Ansicht.

Jeder Zahlenwert ist gekennzeichnet (● Messung, ◐ Auswertung, ○ Schätzung, ◇ berechnet) und trägt
die Nummern seiner Quellen; Zeiger oder Tastaturfokus auf einem Wert zeigen Herkunft und Hinweise.

## Benutzen

- **Online** über den Link oben (GitHub Pages, Ordner `docs/`).
- **Lokal:** `docs/index.html` im Browser öffnen – ohne Server, ohne Internetverbindung.

## Aufbau

```
docs/                     die Webseite (GitHub Pages)
  index.html              Seitengerüst und Methodiktext
  css/dashboard.css       Gestaltung (hell/dunkel)
  js/daten.js             alle Stoff- und Reaktionsdaten mit Quellen – einzige Datenquelle
  js/energiebilanz.js     Rechenkern (Gleichgewicht, Dampfdruck, Wärmebedarf)
  js/app.js               Oberfläche und Diagramme (ohne externe Bibliotheken)
  js/strukturen.js        Abmessungen der Strukturformeln (automatisch erzeugt)
  img/strukturen/*.svg    Strukturformeln (automatisch erzeugt)
  fonts/                  STIX Two Text (SIL Open Font License, siehe OFL.txt)
tests/                    Prüfungen der Daten und des Rechenkerns (npm test)
tools/
  strukturen-erzeugen.mjs Strukturformeln aus den SMILES in daten.js zeichnen (RDKit)
  nachrechnung.py         unabhängige Nachrechnung des Rechenkerns in Python
```

## Daten ändern oder ergänzen

Alle Zahlen stehen in `docs/js/daten.js`. Jeder Wert ist ein Objekt

```js
dvapH: v(87.0, ['SiewertEF2026'], 'ausw', 0.7, 'Hinweis')
//       Wert  Quellen            Datenart Unsicherheit
```

- **Neuer Wert oder neue Quelle:** Quelle unter `quellen` eintragen, Wert mit ihrer ID versehen.
- **Neuer Stoff:** unter `stoffe` mit SMILES und Summenformel anlegen, dann `npm run strukturen`
  (zeichnet die Strukturformel und prüft, ob Summenformel und SMILES zusammenpassen).
- **Neues System:** unter `systeme` mit Diol, Lacton, Δ<sub>r</sub>H und Δ<sub>r</sub>S eintragen.
- Danach `npm test` ausführen.

## Prüfen

```bash
npm test                    # 18 Tests: Daten vollständig und konsistent, Rechenkern gegen Handrechnungen
npm install && npm run strukturen   # Strukturformeln neu erzeugen (installiert RDKit.js)
python3 tools/nachrechnung.py       # unabhängige Nachrechnung in Python (benötigt SciPy)
```

Die Tests prüfen unter anderem: jede Zahl hat Quelle und Datenart; Diol und Lacton unterscheiden sich
um genau 4 H; Hess’scher Satz und Entropiebilanz der Reaktionsdaten; Dampfdruckmodell gegen
Messwerte; Gleichgewichtstemperatur, Massenwirkungsgesetz und Energiebilanz der Referenz.
Bei jedem Push laufen die Tests automatisch (GitHub Actions).

## Grenzen des Modells

Gleichgewichtsbetrachtung eines kontinuierlichen Flüssigphasenreaktors mit idealer Mischung;
Δ<sub>r</sub>H und Δ<sub>r</sub>S bei 298 K als temperaturunabhängig angenommen. Nicht enthalten sind
Kinetik, Nebenreaktionen, Wärmeverluste und die Verdichtung des Wasserstoffs. Für die substituierten
Systeme sind Wärmekapazitäten geschätzt und die Dampfdrücke bei Prozesstemperatur extrapoliert –
Einzelheiten unter „Methodik“ im Dashboard. Das Dashboard dient der Vorauswahl von Kandidaten,
nicht der Reaktorauslegung.

## Quellen

Grundlage sind vor allem die Arbeiten von Siewert, Müller, Verevkin et al. (Energy & Fuels 2026,
PCCP 2026, Fuel 2027) sowie NIST-Daten und Dampfdruckmessungen aus der Literatur – vollständig mit
DOI im Bereich „Quellen“ des Dashboards. Die PDFs der Veröffentlichungen sind nicht Teil des
Repositorys.

## Lizenz

Für Code und Daten ist noch keine Lizenz festgelegt. Die Schrift STIX Two Text steht unter der
SIL Open Font License 1.1 (`docs/fonts/OFL.txt`).
