#!/usr/bin/env python3
"""
Unabhängige Nachrechnung des Rechenkerns
=========================================
Rechnet die Energiebilanz mit eigener Implementierung (Python, SciPy) nach und vergleicht
sie mit docs/js/energiebilanz.js – für alle Systeme und mehrere Parametersätze.

    python3 tools/nachrechnung.py        (benötigt Node.js sowie Python 3 mit SciPy)

Anders als der Rechenkern
  * integriert dieses Skript die Wärmekapazitäten numerisch (scipy.integrate.quad) statt
    mit geschlossenen Formeln,
  * löst es die Gleichgewichtsbedingung mit dem Brent-Verfahren statt mit Bisektion und
  * bildet es die Energiebilanz über den zweiten Weg der Enthalpiebilanz:
    Reaktion bei 298,15 K, danach Aufheizen der Produkte auf Reaktortemperatur.
    Weil die Enthalpie eine Zustandsgröße ist, muss dieselbe Wärme herauskommen wie auf dem
    Weg des Rechenkerns (Zulauf aufheizen, dann Reaktion bei Reaktortemperatur).

Die Gleichungen stehen im Dashboard unter „Methodik“.
"""
import json
import math
import subprocess
from pathlib import Path

from scipy.integrate import quad
from scipy.optimize import brentq

R = 8.314462618  # J/(mol·K)
T0 = 298.15      # K
P0 = 1e5         # Pa
WURZEL = Path(__file__).resolve().parent.parent
DATEN_JS = (WURZEL / 'docs' / 'js' / 'daten.js').as_posix()
KERN_JS = (WURZEL / 'docs' / 'js' / 'energiebilanz.js').as_posix()

D = json.loads(subprocess.check_output(['node', '-e', f"console.log(JSON.stringify(require('{DATEN_JS}')))"]))
S = D['stoffe']
SH = D['konstanten']['shomateH2']


def w(x):
    return x['w'] if isinstance(x, dict) else x


# ---------------------------------------------------------------- Stoffwerte
def cp_fl(st, T):
    """c_p der Flüssigkeit, J/(mol·K)"""
    tau = T - T0
    b = w(st['cp_b']) if 'cp_b' in st else 0.0
    kruemmung = (1 - tau / w(st['cp_theta'])) if 'cp_theta' in st else 1.0
    return w(st['cp_l']) + b * tau * kruemmung


def cp_h2(T):
    t = T / 1000
    return SH['A'] + SH['B'] * t + SH['C'] * t ** 2 + SH['D'] * t ** 3 + SH['E'] / t ** 2


def integral(f, a, b):
    return quad(f, a, b, epsabs=1e-10, epsrel=1e-12)[0]


def dampfdruck(st, T):
    dH = w(st['dvapH']) * 1e3 + w(st['dcp']) * (T - T0)
    dS = w(st['dvapS']) + w(st['dcp']) * math.log(T / T0)
    return P0 * math.exp(-(dH - T * dS) / (R * T))


def dvapH(st, T):
    return w(st['dvapH']) * 1e3 + w(st['dcp']) * (T - T0)


# ---------------------------------------------------------------- Reaktion
def reaktion_bei_T(sys_, T):
    """Δ_rH(T) in J/mol und Δ_rS(T) in J/(mol·K) nach Kirchhoff, numerisch integriert"""
    Dd, L = S[sys_['diol']], S[sys_['lacton']]
    dcp = lambda t: cp_fl(L, t) + 2 * cp_h2(t) - cp_fl(Dd, t)
    dH = 2 * w(sys_['dRH_proH2']) * 1e3 + integral(dcp, T0, T)
    dS = w(sys_['dRS']) + integral(lambda t: dcp(t) / t, T0, T)
    return dH, dS


def ln_k(sys_, T):
    dH, dS = reaktion_bei_T(sys_, T)
    return -(dH - T * dS) / (R * T)


def bilanz(sys_, par):
    """Wärmebedarf je mol H2 (kJ/mol) – None, wenn die Mischung bei Vorgabe der Temperatur siedet"""
    Dd, L = S[sys_['diol']], S[sys_['lacton']]
    p = par['p']
    if par['modus'] == 'umsatz':
        X = par['X']
        siede = lambda T: X * dampfdruck(L, T) + (1 - X) * dampfdruck(Dd, T) - p
        Tb = brentq(siede, 200, 1200) if siede(1200) > 0 else 1200.0
        f = lambda T: ln_k(sys_, T) - math.log(X / (1 - X)) - 2 * math.log((p - X * dampfdruck(L, T) - (1 - X) * dampfdruck(Dd, T)) / P0)
        T = brentq(f, 151, Tb - 1e-7, xtol=1e-12)
    else:
        T = par['T']
        pL, pD = dampfdruck(L, T), dampfdruck(Dd, T)
        if max(pL, pD) >= p:
            return None
        lk = ln_k(sys_, T)
        g = lambda X: math.log(X / (1 - X)) + 2 * math.log((p - X * pL - (1 - X) * pD) / P0) - lk
        X = brentq(g, 1e-12, 1 - 1e-12, xtol=1e-14)
    pL, pD = dampfdruck(L, T), dampfdruck(Dd, T)
    pH2 = p - X * pL - (1 - X) * pD
    eta, Tz = par['eta'], par['Tzulauf']

    # Anteile wie im Rechenkern (Weg A: Zulauf aufheizen, Reaktion bei T_R)
    dH_T, _ = reaktion_bei_T(sys_, T)
    qR = dH_T / 2 / 1e3
    fuehlbar = max(0.0, integral(lambda t: cp_fl(Dd, t), Tz, T))
    schmelzen = w(Dd['dfusH']) * 1e3 if Dd.get('Tm') and Tz < w(Dd['Tm']) and Dd.get('dfusH') else 0.0
    qA = (fuehlbar + schmelzen) * (1 - eta) / (2 * X) / 1e3
    qV = (X * pL * dvapH(L, T) + (1 - X) * pD * dvapH(Dd, T)) / pH2 / 1e3

    # Weg B (nur ohne Wärmerückgewinnung und mit T_R ≥ T_Z vergleichbar):
    # Zulauf von T_Z auf T0, Reaktion bei T0, Produkte und Restdiol von T0 auf T_R
    weg_b = None
    if eta == 0 and T >= Tz:
        produkte = lambda t: X * cp_fl(L, t) + 2 * X * cp_h2(t) + (1 - X) * cp_fl(Dd, t)
        je_diol = integral(lambda t: cp_fl(Dd, t), Tz, T0) + X * 2 * w(sys_['dRH_proH2']) * 1e3 + integral(produkte, T0, T) + schmelzen
        weg_b = je_diol / (2 * X) / 1e3 + qV
    return {'T': T, 'X': X, 'qR': qR, 'qA': qA, 'qV': qV, 'q': qR + qA + qV, 'wegB': weg_b}


PARAMETER = [
    {'modus': 'umsatz', 'X': 0.95, 'p': 1e5, 'Tzulauf': 298.15, 'eta': 0.0},
    {'modus': 'umsatz', 'X': 0.99, 'p': 1e5, 'Tzulauf': 298.15, 'eta': 0.8},
    {'modus': 'umsatz', 'X': 0.80, 'p': 3e5, 'Tzulauf': 288.15, 'eta': 0.5},
    {'modus': 'umsatz', 'X': 0.60, 'p': 0.5e5, 'Tzulauf': 283.15, 'eta': 0.0},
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
    weg_b_max = 0.0
    weg_b_faelle = 0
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
            if py['wegB'] is not None:
                weg_b_faelle += 1
                weg_b_max = max(weg_b_max, abs(py['wegB'] - js['q']))
    print(f'{faelle} Fälle verglichen ({len(PARAMETER)} Parametersätze × {len(D["systeme"])} Systeme, siedende ausgenommen)')
    print('Größte Abweichung JavaScript − Python:')
    for k, v in groesste.items():
        print(f'  {k:3s} {v:.1e}')
    print(f'Enthalpiebilanz über den zweiten Weg (Reaktion bei 298 K, dann Produkte aufheizen), {weg_b_faelle} Fälle:')
    print(f'  größte Abweichung zum Rechenkern {weg_b_max:.1e} kJ/mol H2')
    grenze = {'T': 1e-6, 'X': 1e-9, 'qR': 1e-6, 'qA': 1e-6, 'qV': 1e-6, 'q': 1e-6}
    zu_gross = [k for k, v in groesste.items() if v > grenze[k]]
    if zu_gross or weg_b_max > 1e-6:
        raise SystemExit(f'Abweichung zu groß bei: {", ".join(zu_gross) or "Weg B"}')
    ref = bilanz(D['systeme'][0], PARAMETER[0])
    print(f"Referenz bei 95 % Umsatz, 1 bar, 25 °C: T_R = {ref['T']:.4f} K, q_R = {ref['qR']:.4f}, q_A = {ref['qA']:.4f}, q_V = {ref['qV']:.4f}, q = {ref['q']:.4f} kJ/mol H2")
    print('Übereinstimmung innerhalb der Rechengenauigkeit.')


if __name__ == '__main__':
    main()
