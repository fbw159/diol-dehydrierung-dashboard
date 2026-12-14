#!/usr/bin/env python3
"""
Temperaturabhängigkeit der Flüssig-Wärmekapazität: Anpassung und Prüfung
=========================================================================
Leitet die Koeffizienten cp_b (und cp_theta) in docs/js/daten.js aus den dort abgelegten
Messreihen (messdatenCp) her und prüft, dass die gespeicherten Werte dazu passen.

    python3 tools/cp-anpassung.py        (benötigt Node.js sowie Python 3 mit NumPy)

Modell (τ = T − 298,15 K):
    Diole    c_p(T) = c_p(298) + b·τ·(1 − τ/θ)       θ = 650 K für alle Diole
    Lactone  c_p(T) = c_p(298) + b·τ

Vorgehen
  1. θ beschreibt das Abflachen oberhalb von etwa 400 K. Die Fehlerquadratsumme ist zwischen 650 und
     750 K flach; gewählt ist 650 K, weil damit die größte Abweichung aller Messreihen am kleinsten
     ist (±1,6 %).
  2. Reihe der α,ω-Alkandiole (C4–C9, c_p(298) nach Gl. S5 bzw. Messwert): b = b0 + b1·N_C.
  3. 1,4-Butandiol und 1,5-Pentandiol erhalten ein eigenes b aus ihren Messwerten.
  4. γ-Butyrolacton: b aus den empfohlenen Werten 290–410 K; die übrigen Lactone übernehmen die
     relative Steigung b/c_p(298).
  5. Gegenprüfung an 1,3-Butandiol und 1,2-Propandiol (sekundäre OH-Gruppen), die nicht in die
     Anpassung eingehen.
"""
import json
import subprocess
from pathlib import Path

import numpy as np

T0 = 298.15
WURZEL = Path(__file__).resolve().parent.parent
DATEN_JS = (WURZEL / 'docs' / 'js' / 'daten.js').as_posix()
D = json.loads(subprocess.check_output(['node', '-e', f"console.log(JSON.stringify(require('{DATEN_JS}')))"]))
S = D['stoffe']
CP = D['messdatenCp']
THETA = S['BDO']['cp_theta']['w']


def h(tau, theta=THETA):
    return tau * (1 - tau / theta)


def gl_s5(n_c):
    """c_p(l, 298 K) der α,ω-Alkandiole nach Siewert et al. (PCCP 2026, Gl. S5)"""
    return round(30.85 * n_c + 80.0, 1)


def c298(satz):
    """Bezugswert bei 298,15 K: Dashboard-Stoff → Wert aus daten.js, sonst Gl. S5"""
    return S[satz['stoff']]['cp_l']['w'] if satz['stoff'] else gl_s5(satz['nC'])


def abweichung(modell, punkte):
    p = np.array(punkte)
    return (modell(p[:, 0]) - p[:, 1]) / p[:, 1] * 100


def reihe(saetze, theta):
    """Gewichtete Ausgleichsrechnung b = b0 + b1·N_C; jeder Datensatz hat dasselbe Gewicht"""
    zeilen, y = [], []
    for s in saetze:
        p = np.array(s['punkte'])
        hh = h(p[:, 0] - T0, theta)
        w = 1 / (p[:, 1] * np.sqrt(len(p)))
        zeilen += [[a * g, s['nC'] * a * g] for a, g in zip(hh, w)]
        y += list((p[:, 1] - c298(s)) * w)
    (b0, b1), rest = np.linalg.lstsq(np.array(zeilen), np.array(y), rcond=None)[:2]
    return b0, b1, float(rest[0]) if len(rest) else float('nan')


def einzel_b(satz, theta, t_min=0.0):
    p = np.array([x for x in satz['punkte'] if x[0] >= t_min])
    hh = h(p[:, 0] - T0, theta) if theta else p[:, 0] - T0
    return float(np.sum(hh * (p[:, 1] - c298(satz)) / p[:, 1] ** 2) / np.sum(hh ** 2 / p[:, 1] ** 2))


def main():
    fehler = []
    diole = [s for s in CP if s['zweck'] == 'anpassung' and s['name'] != 'γ-Butyrolacton']

    print('1. Krümmung θ: Fehlerquadratsumme der Reihe (relativ, gewichtet) und größte Abweichung')
    for theta in (500, 550, 600, 650, 700, 750, 850, None):
        b0, b1, rest = reihe(diole, theta or 1e12)
        groesste = max(np.abs(abweichung(lambda T, s=s: c298(s) + (b0 + b1 * s['nC']) * h(T - T0, theta or 1e12), s['punkte'])).max() for s in diole)
        name = f'{theta:>4.0f} K' if theta else 'ohne  '
        print(f'   θ = {name}: b = {b1:.4f}·N_C {b0:+.4f}   Σ = {rest:.2e}   max. |Abweichung| = {groesste:.2f} %')
    print(f'   verwendet: θ = {THETA:.0f} K')

    b0, b1, _ = reihe(diole, THETA)
    print(f'\n2. Reihe der α,ω-Alkandiole: b = {b1:.4f}·N_C {b0:+.4f}  →  gerundet 0,177·N_C − 0,036')
    if abs(b1 - 0.177) > 0.001 or abs(b0 + 0.036) > 0.002:
        fehler.append('Reihenkoeffizienten weichen von 0,177/−0,036 ab')
    alle = []
    for s in diole:
        b = round(0.177 * s['nC'] - 0.036, 3)
        d = abweichung(lambda T, b=b, c=c298(s): c + b * h(T - T0), s['punkte'])
        alle += list(d)
        print(f"   {s['name']:<15} ({D['quellen'][s['q'][0]]['kurz'][:22]:<22}) N_C={s['nC']}  b={b:.3f}  Abweichung {d.min():+.2f} … {d.max():+.2f} %")
    print(f'   insgesamt {min(alle):+.2f} … {max(alle):+.2f} %')

    print('\n3. Eigene Anpassung für die gemessenen Diole des Dashboards')
    for sid in ('BDO', 'PDO15'):
        satz = next(s for s in CP if s['stoff'] == sid)
        b = einzel_b(satz, THETA)
        gespeichert = S[sid]['cp_b']['w']
        d = abweichung(lambda T: c298(satz) + gespeichert * h(T - T0), satz['punkte'])
        print(f"   {satz['name']:<15} b = {b:.4f} (daten.js: {gespeichert})  Abweichung {d.min():+.2f} … {d.max():+.2f} %")
        if abs(b - gespeichert) > 0.002:
            fehler.append(f'cp_b von {sid} passt nicht zur Anpassung')

    print('\n4. Substituierte Diole: b aus der Reihe')
    for sid, st in S.items():
        if st['typ'] != 'diol' or sid in ('BDO', 'PDO15', 'Ph1PDO15'):
            continue
        n_c = int(st['formel'][1:st['formel'].index('H')])
        soll = round(0.177 * n_c - 0.036, 3)
        if abs(st['cp_b']['w'] - soll) > 1e-9:
            fehler.append(f'cp_b von {sid}: {st["cp_b"]["w"]} statt {soll}')
    print('   daten.js stimmt mit b = 0,177·N_C − 0,036 überein' if not fehler else '   Abweichungen, siehe unten')

    print('\n5. γ-Butyrolacton (linear, 290–410 K)')
    gbl = next(s for s in CP if s['stoff'] == 'GBL')
    b = einzel_b(gbl, None, t_min=290)
    gespeichert = S['GBL']['cp_b']['w']
    d = abweichung(lambda T: c298(gbl) + gespeichert * (T - T0), [x for x in gbl['punkte'] if x[0] >= 290])
    rel = gespeichert / c298(gbl)
    print(f'   b = {b:.4f} (daten.js: {gespeichert})  Abweichung {d.min():+.2f} … {d.max():+.2f} %;  relativ {100 * rel:.3f} %/K')
    if abs(b - gespeichert) > 0.002:
        fehler.append('cp_b von GBL passt nicht zur Anpassung')
    for sid, st in S.items():
        if st['typ'] == 'lacton' and sid != 'GBL':
            soll = round(rel * st['cp_l']['w'], 3)
            if abs(st['cp_b']['w'] - soll) > 1e-9:
                fehler.append(f'cp_b von {sid}: {st["cp_b"]["w"]} statt {soll}')

    print('\n6. Gegenprüfung an Diolen mit sekundärer OH-Gruppe (c_p(298) und b frei, θ fest)')
    for s in (x for x in CP if x['zweck'] == 'pruefung'):
        p = np.array(s['punkte'])
        hh = h(p[:, 0] - T0)
        c0, b = np.linalg.lstsq(np.vstack([np.ones_like(hh), hh]).T, p[:, 1], rcond=None)[0]
        d = (c0 + b * hh - p[:, 1]) / p[:, 1] * 100
        b_reihe = 0.177 * s['nC'] - 0.036
        print(f"   {s['name']:<15} c_p(298) = {c0:.1f}, b = {b:.3f} (Reihe für N_C = {s['nC']}: {b_reihe:.3f}, {100 * (b / b_reihe - 1):+.1f} %)  "
              f"Form {d.min():+.2f} … {d.max():+.2f} %;  c_p(298) liegt {c0 - gl_s5(s['nC']):+.1f} J/(mol·K) über Gl. S5")

    if fehler:
        raise SystemExit('\nFEHLER:\n  ' + '\n  '.join(fehler))
    print('\nAlle gespeicherten Koeffizienten passen zu den Messreihen.')


if __name__ == '__main__':
    main()
