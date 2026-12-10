#!/usr/bin/env python3
"""
Unabhängige Nachrechnung des Rechenkerns
=========================================
Rechnet die Energiebilanz mit eigener Implementierung (Python, SciPy) nach und vergleicht
sie mit docs/js/energiebilanz.js – für alle Systeme und mehrere Parametersätze.

    python3 tools/nachrechnung.py        (benötigt Node.js sowie Python 3 mit SciPy)

Die Gleichungen stehen im Dashboard unter „Methodik“ (Gl. 1–11).
"""
import json
import math
import subprocess
from pathlib import Path

from scipy.optimize import brentq

R = 8.314462618  # J/(mol·K)
T0 = 298.15      # K
P0 = 1e5         # Pa
WURZEL = Path(__file__).resolve().parent.parent
DATEN_JS = (WURZEL / 'docs' / 'js' / 'daten.js').as_posix()
KERN_JS = (WURZEL / 'docs' / 'js' / 'energiebilanz.js').as_posix()

D = json.loads(subprocess.check_output(['node', '-e', f"console.log(JSON.stringify(require('{DATEN_JS}')))"]))
S = D['stoffe']


def w(x):
    return x['w'] if isinstance(x, dict) else x


def dampfdruck(st, T):
    """Gl. (9)–(11), Pa"""
    dH = w(st['dvapH']) * 1e3 + w(st['dcp']) * (T - T0)
    dS = w(st['dvapS']) + w(st['dcp']) * math.log(T / T0)
    return P0 * math.exp(-(dH - T * dS) / (R * T))


def dvapH(st, T):
    return w(st['dvapH']) * 1e3 + w(st['dcp']) * (T - T0)


def bilanz(sys_, par):
    """Wärmebedarf je mol H2 (kJ/mol) – None, wenn die Mischung bei Vorgabe der Temperatur siedet"""
    Dd, L = S[sys_['diol']], S[sys_['lacton']]
    dH = 2 * w(sys_['dRH_proH2']) * 1e3
    dS = w(sys_['dRS'])
    lnK = lambda T: -dH / (R * T) + dS / R
    p = par['p']
    if par['modus'] == 'umsatz':
        X = par['X']
        siede = lambda T: X * dampfdruck(L, T) + (1 - X) * dampfdruck(Dd, T) - p
        Tb = brentq(siede, 200, 1200) if siede(1200) > 0 else 1200.0
        f = lambda T: lnK(T) - math.log(X / (1 - X)) - 2 * math.log((p - X * dampfdruck(L, T) - (1 - X) * dampfdruck(Dd, T)) / P0)
        T = brentq(f, 151, Tb - 1e-7, xtol=1e-12)
    else:
        T = par['T']
        pL, pD = dampfdruck(L, T), dampfdruck(Dd, T)
        if max(pL, pD) >= p:
            return None
        g = lambda X: math.log(X / (1 - X)) + 2 * math.log((p - X * pL - (1 - X) * pD) / P0) - lnK(T)
        X = brentq(g, 1e-12, 1 - 1e-12, xtol=1e-14)
    pL, pD = dampfdruck(L, T), dampfdruck(Dd, T)
    pH2 = p - X * pL - (1 - X) * pD
    eta, Tz = par['eta'], par['Tzulauf']
    qR = dH / 2 / 1e3
    qA = max(0.0, w(Dd['cp_l']) * (T - Tz)) * (1 - eta) / (2 * X) / 1e3
    if Dd.get('Tm') and Tz < w(Dd['Tm']) and Dd.get('dfusH'):
        qA += w(Dd['dfusH']) * 1e3 * (1 - eta) / (2 * X) / 1e3
    qV = (X * pL * dvapH(L, T) + (1 - X) * pD * dvapH(Dd, T)) / pH2 / 1e3
    return {'T': T, 'X': X, 'qR': qR, 'qA': qA, 'qV': qV, 'q': qR + qA + qV}


PARAMETER = [
    {'modus': 'umsatz', 'X': 0.95, 'p': 1e5, 'Tzulauf': 298.15, 'eta': 0.0},
    {'modus': 'umsatz', 'X': 0.99, 'p': 1e5, 'Tzulauf': 298.15, 'eta': 0.8},
    {'modus': 'umsatz', 'X': 0.80, 'p': 3e5, 'Tzulauf': 288.15, 'eta': 0.5},
    {'modus': 'umsatz', 'X': 0.995, 'p': 10e5, 'Tzulauf': 273.15, 'eta': 0.9},
    {'modus': 'temperatur', 'T': 393.15, 'p': 1e5, 'Tzulauf': 298.15, 'eta': 0.0},
    {'modus': 'temperatur', 'T': 423.15, 'p': 2e5, 'Tzulauf': 298.15, 'eta': 0.3},
    {'modus': 'temperatur', 'T': 503.15, 'p': 1e5, 'Tzulauf': 298.15, 'eta': 0.0},
]

JS = json.loads(subprocess.check_output(['node', '-e', f"""
const D = require('{DATEN_JS}'), E = require('{KERN_JS}');
const saetze = {json.dumps(PARAMETER)};
const aus = [];
for (const par of saetze) for (const s of D.systeme) {{
  const b = E.bilanz(s, D.stoffe, par, D.konstanten);
  aus.push(b.ok ? {{ T: b.T, X: b.X, q: b.q.gesamt, qR: b.q.reaktion, qA: b.q.vorheizen + b.q.schmelzen, qV: b.q.verdampfung }} : null);
}}
console.log(JSON.stringify(aus));
"""]))


def main():
    groesste = {k: 0.0 for k in ('T', 'X', 'qR', 'qA', 'qV', 'q')}
    i = 0
    faelle = 0
    for par in PARAMETER:
        for sys_ in D['systeme']:
            js, py = JS[i], bilanz(sys_, par)
            i += 1
            if js is None or py is None:
                assert js is None and py is None, f"{sys_['id']}: Siedebedingung unterschiedlich ({par})"
                continue
            faelle += 1
            for k in groesste:
                groesste[k] = max(groesste[k], abs(js[k] - py[k]))
    print(f'{faelle} Fälle verglichen ({len(PARAMETER)} Parametersätze × {len(D["systeme"])} Systeme, siedende ausgenommen)')
    print('Größte Abweichung JavaScript − Python:')
    for k, v in groesste.items():
        print(f'  {k:3s} {v:.1e}')
    grenze = {'T': 1e-6, 'X': 1e-9, 'qR': 1e-9, 'qA': 1e-6, 'qV': 1e-6, 'q': 1e-6}
    zu_gross = [k for k, v in groesste.items() if v > grenze[k]]
    if zu_gross:
        raise SystemExit(f'Abweichung zu groß bei: {", ".join(zu_gross)}')
    print('Übereinstimmung innerhalb der Rechengenauigkeit.')


if __name__ == '__main__':
    main()
