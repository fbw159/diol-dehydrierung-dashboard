# Diole als Wasserstoffspeicher – Dashboard

Interaktiver Vergleich von Diol/Lacton-Paaren als flüssige Wasserstoffspeicher (LOHC):

```
Diol(l)  ⇌  Lacton(l) + 2 H₂(g)
```

Das Dashboard berechnet, wie viel Wärme die Dehydrierung je freigesetztem Mol H₂ braucht –
aufgeteilt in **Reaktionsenthalpie**, **Aufheizen des Zulaufs** und **Verdampfung** von Diol und
Lacton in den H₂-Strom – und vergleicht R-substituierte 1,5-Pentandiol/δ-Valerolacton-Systeme mit
der Referenz **1,4-Butandiol/γ-Butyrolacton**. Alle Listen und Diagramme sind aufsteigend nach der
Reaktionsenthalpie Δ<sub>r</sub>H° (298 K) geordnet.

**Online:** https://fbw159.github.io/diol-dehydrierung-dashboard/

## Was das Dashboard zeigt

| Bereich | Inhalt |
|---|---|
| Übersicht | Ergebnis in einem Satz; Wärmebedarf je System (gestapelt) neben dem ausgewählten System mit Reaktionsgleichung, Anteilen und Kennzahlen; Verlauf über dem Zielumsatz; sortierbare Vergleichstabelle |
| Kandidaten | Vergleichsliste mit Reaktionsgleichungen und Strukturformeln (Substituent R grün markiert) und den wichtigsten Zahlen in ausgerichteten Spalten; Datenblatt je System zum Aufklappen |
| Stoffdaten | Drei Unterbereiche: Daten aller 24 Stoffe bei 298 K mit Herkunft; Wärmekapazität, Verdampfungsenthalpie und Dampfdruck bei wählbarer Temperatur; Modelle für Wärmekapazität und Dampfdruck gegen Messwerte |
| Methodik | Bilanzskizze mit den Zahlen des ausgewählten Systems; Herleitung Schritt für Schritt in zwölf Abschnitten mit mitlaufendem Inhaltsverzeichnis (Gl. 1–21): Gleichgewicht, Gleichgewichtstemperatur, Reaktortemperatur bei Zielumsatz, temperaturabhängige Stoffwerte, Wärmebedarf; Rechenbeispiel mit den Zahlen des ausgewählten Systems; Kennzahlen, Datenhinweise |
| Quellen | Alle verwendeten Quellen, Arbeiten der Arbeitsgruppe zuerst, mit „wofür verwendet“ |

Prozessparameter (Zielumsatz oder Reaktortemperatur, Druck, Zulauftemperatur, Wärmerückgewinnung,
Shortlist/alle Systeme) stehen in der Leiste oben; sie läuft beim Rollen mit. In schmalen Fenstern
zeigt sie eine Kurzfassung der Einstellungen, die Felder klappen über „Parameter“ auf. Die
Einstellungen werden in der Adresszeile gespeichert – ein kopierter Link öffnet genau dieselbe Ansicht.

Jeder Zahlenwert ist gekennzeichnet (● Messung, ◐ Auswertung, ○ Schätzung, ◇ berechnet) und trägt
die Nummern seiner Quellen; Zeiger oder Tastaturfokus auf einem Wert zeigen Herkunft und Hinweise.

## Benutzen

- **Online** über den Link oben (GitHub Pages, Ordner `docs/`).
- **Lokal:** `docs/index.html` im Browser öffnen – ohne Server, ohne Internetverbindung.

## Kurzvortrag

Neben dem Dashboard steht ein Kurzvortrag zum Herunterladen bereit (Knopf unter dem Ergebnis der
Übersicht und Link im Fuß jeder Seite): `docs/vortrag/Diol-Lactone_H2-Carriers_Overview.pptx`.
Die Angaben daneben (Titel, Folienzahl, Größe, Stand) stehen in `docs/vortrag/vortrag.js`.
Eine geänderte Präsentation wird so übernommen:

```
python3 tools/vortrag-aktualisieren.py "<Pfad zur geänderten .pptx>"
```

Das Skript kopiert die Datei nach `docs/vortrag/`, schreibt `vortrag.js` neu und meldet
„unverändert“, wenn sich nichts geändert hat. `npm test` prüft, dass Datei und Angaben zusammenpassen.

## Aufbau

```
docs/                     die Webseite (GitHub Pages)
  index.html              Seitengerüst und Methodiktext
  css/dashboard.css       Gestaltung (hell/dunkel, breite und schmale Fenster, Druck)
  js/daten.js             alle Stoff- und Reaktionsdaten mit Quellen – einzige Datenquelle
  js/energiebilanz.js     Rechenkern (Gleichgewicht, Dampfdruck, Wärmebedarf)
  js/app.js               Oberfläche und Diagramme (ohne externe Bibliotheken)
  js/strukturen.js        Abmessungen der Strukturformeln (automatisch erzeugt)
  img/strukturen/*.svg    Strukturformeln (automatisch erzeugt)
  vortrag/                Kurzvortrag (.pptx) zum Herunterladen und vortrag.js mit den Angaben dazu
  fonts/                  Sofia Sans (Bedienung, Tabellen, Diagramme) und STIX Two (Überschriften, Formeln,
                          Lesetext); beide SIL Open Font License, siehe OFL-*.txt
tests/                    Prüfungen der Daten und des Rechenkerns (npm test)
tools/
  strukturen-erzeugen.mjs Strukturformeln aus den SMILES in daten.js zeichnen (RDKit)
  nachrechnung.py         unabhängige Nachrechnung des Rechenkerns in Python
  cp-anpassung.py         Herleitung und Prüfung der Koeffizienten c_p(T) aus den Messreihen
```

## Rechenmodell in Kürze

Je mol H₂: `q = q_R + q_A + q_V`

- `q_R = Δ_rH(T_R)/2` – Reaktionsenthalpie bei Reaktortemperatur (Kirchhoff, mit den Wärmekapazitäten
  von Diol, Lacton und H₂),
- `q_A = (1 − η)·[∫ c_p,l(Diol) dT + Δ_fusH]/(2X)` – Aufheizen des Zulaufs mit temperaturabhängiger
  Wärmekapazität; je mol H₂ werden 1/(2X) mol Diol aufgeheizt,
- `q_V` – Verdampfung von Lacton und Diol in den H₂-Strom (Raoult) mit Dampfdruck und
  Verdampfungsenthalpie bei Reaktortemperatur.

Die Reaktortemperatur für einen Zielumsatz ist die Nullstelle von
`ln K(T) − ln[X/(1 − X)] − 2·ln[p_H2(T)/p°]` (Bisektion; die Funktion steigt streng monoton).
Die Gleichgewichtstemperatur `T_eq = Δ_rH°/Δ_rS°` ist die Kennzahl, bei der K = 1 ist.
Herleitung, Annahmen und ein Rechenbeispiel stehen im Dashboard unter „Methodik“.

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
npm test                    # 34 Tests: Daten vollständig und konsistent, Rechenkern gegen Handrechnungen, Kurzvortrag
npm install && npm run strukturen   # Strukturformeln neu erzeugen (installiert RDKit.js)
python3 tools/nachrechnung.py       # unabhängige Nachrechnung in Python (benötigt SciPy)
python3 tools/cp-anpassung.py       # Koeffizienten c_p(T) gegen die Messreihen (benötigt NumPy)
```

Die Tests prüfen unter anderem: jede Zahl hat Quelle und Datenart; Diol und Lacton unterscheiden sich
um genau 4 H; Hess’scher Satz und Entropiebilanz der Reaktionsdaten; Dampfdruck- und
Wärmekapazitätsmodell gegen Messreihen; Kirchhoff- und van-’t-Hoff-Beziehung; geschlossene Integrale
gegen numerische Integration; Eindeutigkeit der Temperatur- und der Umsatzsuche; Massenwirkungsgesetz
im Ergebnis; Wegunabhängigkeit der Enthalpiebilanz (Reaktion bei 298 K und Aufheizen der Produkte
ergibt dieselbe Wärme). `tools/nachrechnung.py` rechnet alle Systeme für acht Parametersätze mit
anderem Löser und numerischer Integration nach. Bei jedem Push laufen die Tests automatisch
(GitHub Actions).

## Grenzen des Modells

Gleichgewichtsbetrachtung eines kontinuierlichen Flüssigphasenreaktors mit idealer Mischung. Nicht
enthalten sind Kinetik, Nebenreaktionen, Wärmeverluste und die Verdichtung des Wasserstoffs.

- Die Wärmekapazität ist nur für 1,4-Butandiol, 1,5-Pentandiol und γ-Butyrolacton über der Temperatur
  gemessen (Diole bis 80 °C). Die substituierten Diole übernehmen den Verlauf der α,ω-Alkandiole
  C4–C9, die übrigen Lactone die relative Steigung von γ-Butyrolacton.
- Für Diole mit sekundärer OH-Gruppe liegt die Wärmekapazität bei 298 K nach Gl. S5 der
  Arbeitsgruppe vermutlich rund 5 % zu niedrig (Vergleich mit gemessenen Isomeren); das Aufheizen
  dieser Systeme wird entsprechend leicht unterschätzt.
- Die Differenz der Wärmekapazitäten von Dampf und Flüssigkeit ist im Dampfdruckmodell konstant
  (Auswertung der Arbeitsgruppe Verevkin); Dampfdrücke der substituierten Systeme sind bei
  Prozesstemperatur extrapoliert.

Einzelheiten unter „Methodik“ im Dashboard. Das Dashboard dient der Vorauswahl von Kandidaten,
nicht der Reaktorauslegung.

## Quellen

Grundlage sind vor allem die Arbeiten von Siewert, Müller, Verevkin et al. (Energy & Fuels 2026,
PCCP 2026, Fuel 2027) sowie NIST-Daten und Dampfdruckmessungen aus der Literatur – vollständig mit
DOI im Bereich „Quellen“ des Dashboards. Die PDFs der Veröffentlichungen sind nicht Teil des
Repositorys.

## Lizenz

Für Code und Daten ist noch keine Lizenz festgelegt. Die Schriften Sofia Sans und STIX Two (Text und
ein Auszug der Formelzeichen aus STIX Two Math) stehen unter der SIL Open Font License 1.1
(`docs/fonts/OFL-SofiaSans.txt`, `docs/fonts/OFL-STIX.txt`).
