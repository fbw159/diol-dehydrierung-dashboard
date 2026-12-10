/*
 * Rechenkern: Wärmebedarf der Dehydrierung Diol(l) ⇌ Lacton(l) + 2 H2(g)
 * =======================================================================
 * Reine Funktionen ohne Bezug zur Oberfläche – im Browser als window.ENERGIEBILANZ,
 * in Node über require() (Tests).
 *
 * Bilanzraum: Reaktor im Flüssigphasenbetrieb, kontinuierlich, Zulauf reines Diol (T_Zulauf),
 * Austritt bei Reaktortemperatur T_R im Phasengleichgewicht. Bezug: 1 mol freigesetztes H2.
 *
 *   q_Reaktion    = Δ_rH / 2
 *   q_Vorheizen   = [c_p,l(Diol)·(T_R − T_Zulauf) + Δ_fusH (falls Zulauf fest)] · (1 − η) / (2X)
 *   q_Verdampfung = Σ_i x_i·p_i^s(T_R)·Δ_vapH_i(T_R) / p_H2
 *
 * Gleichgewicht (ideale flüssige Mischung, ideales Gas, p° = 0,1 MPa):
 *   K(T) = exp(−Δ_rH/(R·T) + Δ_rS/R) = x_L/x_D · (p_H2/p°)²,   x_L = X, x_D = 1 − X
 *   p_H2 = p − X·p_L^s(T) − (1 − X)·p_D^s(T)
 *
 * Dampfdruck (Δ_vapH und Δ_vapS bei 298,15 K, Δ_l^g c_p konstant):
 *   ln(p^s/p°) = −[Δ_vapH(T) − T·Δ_vapS(T)] / (R·T)
 *   Δ_vapH(T) = Δ_vapH(T0) + Δ_l^g c_p·(T − T0),  Δ_vapS(T) = Δ_vapS(T0) + Δ_l^g c_p·ln(T/T0)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ENERGIEBILANZ = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const R = 8.314462618; // J/(mol·K)
  const T0 = 298.15;     // K
  const P0 = 1e5;        // Pa

  /** Zahlenwert aus einem Datenobjekt {w: …} oder einer Zahl */
  const wert = (x) => (x == null ? null : typeof x === 'object' ? x.w : x);

  /**
   * Bisektion für eine monoton steigende Funktion f mit f(a) < 0 < f(b).
   * Werte +Infinity (z. B. „siedet“) gelten als positiv.
   */
  function bisektion(f, a, b, iterationen = 100) {
    for (let i = 0; i < iterationen; i++) {
      const m = 0.5 * (a + b);
      if (f(m) > 0) b = m;
      else a = m;
    }
    return 0.5 * (a + b);
  }

  // ---------------------------------------------------------------------------
  // Stoffeigenschaften
  // ---------------------------------------------------------------------------
  /** Molmasse in g/mol aus einer Summenformel wie 'C11H16O2' */
  function molmasse(formel, atommassen) {
    let M = 0;
    const re = /([A-Z][a-z]?)(\d*)/g;
    let m;
    while ((m = re.exec(formel)) !== null) {
      if (!m[1]) continue;
      const masse = atommassen[m[1]];
      if (masse == null) throw new Error(`Unbekanntes Element ${m[1]} in ${formel}`);
      M += masse * (m[2] ? parseInt(m[2], 10) : 1);
    }
    return M;
  }

  /** Gravimetrische H2-Kapazität in Gew.-% bezogen auf das Diol */
  function h2Kapazitaet(diol, atommassen) {
    return 100 * 2 * (2 * atommassen.H) / molmasse(diol.formel, atommassen);
  }

  /** Verdampfungsenthalpie in J/mol bei T */
  function dvapH(stoff, T) {
    return wert(stoff.dvapH) * 1000 + wert(stoff.dcp) * (T - T0);
  }

  /** Verdampfungsentropie in J/(mol·K) bei T (Bezugsdruck p°) */
  function dvapS(stoff, T) {
    return wert(stoff.dvapS) + wert(stoff.dcp) * Math.log(T / T0);
  }

  /** Sättigungsdampfdruck in Pa bei T */
  function dampfdruck(stoff, T) {
    return P0 * Math.exp(-(dvapH(stoff, T) - T * dvapS(stoff, T)) / (R * T));
  }

  /** Siedetemperatur in K beim Druck p (Pa) */
  function siedetemperatur(stoff, p) {
    return bisektion((T) => Math.log(dampfdruck(stoff, T) / p), 150, 1200);
  }

  // ---------------------------------------------------------------------------
  // Reaktion
  // ---------------------------------------------------------------------------
  /** Δ_rH in J/mol und Δ_rS in J/(mol·K) für die Gesamtreaktion (2 H2) */
  function reaktion(sys, dRHproH2Override) {
    const proH2 = dRHproH2Override != null ? dRHproH2Override : wert(sys.dRH_proH2);
    return { dH: 2 * proH2 * 1000, dS: wert(sys.dRS) };
  }

  /** ln K(T) mit Standardzuständen: reine Flüssigkeiten, H2 als ideales Gas bei p° */
  function lnK(sys, T, dRHproH2Override) {
    const r = reaktion(sys, dRHproH2Override);
    return -r.dH / (R * T) + r.dS / R;
  }

  /** Gleichgewichtstemperatur (K = 1) in K */
  function gleichgewichtstemperatur(sys, dRHproH2Override) {
    const r = reaktion(sys, dRHproH2Override);
    return r.dH / r.dS;
  }

  /** Dampfdruck über der Mischung (Raoult) in Pa */
  function mischungsdampfdruck(D, L, X, T) {
    return X * dampfdruck(L, T) + (1 - X) * dampfdruck(D, T);
  }

  /** Siedetemperatur der Reaktormischung (Lacton-Anteil X) beim Druck p */
  function siedetemperaturMischung(D, L, X, p) {
    return bisektion((T) => Math.log(mischungsdampfdruck(D, L, X, T) / p), 150, 1200);
  }

  /** Reaktortemperatur in K, bei der im Gleichgewicht der Umsatz X erreicht wird */
  function temperaturFuerUmsatz(sys, D, L, X, p, dRHproH2Override) {
    const Tsiede = siedetemperaturMischung(D, L, X, p);
    const ziel = Math.log(X / (1 - X));
    const f = (T) => {
      const pH2 = p - mischungsdampfdruck(D, L, X, T);
      if (pH2 <= 0) return Infinity;
      return lnK(sys, T, dRHproH2Override) - ziel - 2 * Math.log(pH2 / P0);
    };
    const Tmin = 150;
    if (f(Tmin) > 0) return { T: Tmin, Tsiede, ok: true, untergrenze: true };
    const T = bisektion(f, Tmin, Tsiede - 1e-9);
    return { T, Tsiede, ok: true };
  }

  /** Gleichgewichtsumsatz bei vorgegebener Reaktortemperatur T (K) und Druck p (Pa) */
  function umsatzBeiTemperatur(sys, D, L, T, p, dRHproH2Override) {
    const pD = dampfdruck(D, T);
    const pL = dampfdruck(L, T);
    if (Math.max(pD, pL) >= p) return { ok: false, grund: 'siedet', pD, pL };
    const lk = lnK(sys, T, dRHproH2Override);
    const g = (X) => {
      const pH2 = p - X * pL - (1 - X) * pD;
      return Math.log(X / (1 - X)) + 2 * Math.log(pH2 / P0) - lk;
    };
    const X = bisektion(g, 1e-12, 1 - 1e-12, 120);
    return { ok: true, X, pD, pL };
  }

  // ---------------------------------------------------------------------------
  // Energiebilanz
  // ---------------------------------------------------------------------------
  /**
   * Wärmebedarf je mol H2 für ein System.
   * par: { modus: 'umsatz'|'temperatur', X, T (K), p (Pa), Tzulauf (K), eta (0…1) }
   * optionen: { dRHproH2 (kJ/mol H2, überschreibt die Reaktionsenthalpie) }
   */
  function bilanz(sys, stoffe, par, konstanten, optionen = {}) {
    const D = stoffe[sys.diol];
    const L = stoffe[sys.lacton];
    const p = par.p;
    const warnungen = [];
    let T, X, Tsiede;

    if (par.modus === 'temperatur') {
      T = par.T;
      const u = umsatzBeiTemperatur(sys, D, L, T, p, optionen.dRHproH2);
      if (!u.ok) {
        return { ok: false, grund: u.grund, T, pD: u.pD, pL: u.pL,
          text: `Bei ${(T - 273.15).toFixed(0)} °C und ${(p / 1e5).toFixed(2)} bar siedet die Reaktormischung – kein Flüssigphasenbetrieb möglich.` };
      }
      X = u.X;
      Tsiede = siedetemperaturMischung(D, L, X, p);
    } else {
      X = par.X;
      const r = temperaturFuerUmsatz(sys, D, L, X, p, optionen.dRHproH2);
      T = r.T;
      Tsiede = r.Tsiede;
      if (r.untergrenze) warnungen.push('Gleichgewicht schon unterhalb 150 K erreicht (Rechengrenze).');
    }

    const pD = dampfdruck(D, T);
    const pL = dampfdruck(L, T);
    const pDampf = X * pL + (1 - X) * pD;
    const pH2 = p - pDampf;
    const nH2 = 2 * X; // mol H2 je mol Diol im Zulauf
    const { dH } = reaktion(sys, optionen.dRHproH2);

    // Aufheizen des Zulaufs (fühlbar + ggf. Schmelzen)
    const cpD = wert(D.cp_l);
    const Tz = par.Tzulauf;
    let fuehlbar = cpD * (T - Tz);
    if (fuehlbar < 0) {
      warnungen.push('Reaktortemperatur liegt unter der Zulauftemperatur – Vorheizen entfällt.');
      fuehlbar = 0;
    }
    let schmelzen = 0;
    const Tm = wert(D.Tm);
    if (Tm != null && Tz < Tm) {
      if (D.dfusH) schmelzen = wert(D.dfusH) * 1000;
      else warnungen.push(`Zulauf unter dem Schmelzpunkt von ${D.name} – Schmelzwärme unbekannt, nicht berücksichtigt.`);
    }
    const eta = Math.min(Math.max(par.eta, 0), 1);

    const q = {
      reaktion: dH / 2 / 1000,
      vorheizen: fuehlbar * (1 - eta) / nH2 / 1000,
      schmelzen: schmelzen * (1 - eta) / nH2 / 1000,
      verdampfung: (X * pL * dvapH(L, T) + (1 - X) * pD * dvapH(D, T)) / pH2 / 1000
    };
    q.gesamt = q.reaktion + q.vorheizen + q.schmelzen + q.verdampfung;

    const Mh2 = 2 * konstanten.atommassen.H;
    const ML = molmasse(L.formel, konstanten.atommassen);
    const MD = molmasse(D.formel, konstanten.atommassen);
    const molDampfJeH2 = pDampf / pH2;
    const kgDampfJeKgH2 = (X * pL * ML + (1 - X) * pD * MD) / pH2 / Mh2;

    if (pDampf > 0.5 * p) warnungen.push('Mehr als die Hälfte des Gasraums ist Trägerdampf – Betrieb nahe am Siedepunkt.');
    if (T > 523.15) warnungen.push('Reaktortemperatur über 250 °C: Die Stoffdaten (298 K) werden weit über ihren Messbereich hinaus extrapoliert.');
    if (Math.max(wert(D.Tm) || 0, wert(L.Tm) || 0) > T) warnungen.push('Reaktortemperatur unter einem Schmelzpunkt.');

    return {
      ok: true, T, X, p, pH2, pD, pL, pDampf, Tsiede,
      Teq: gleichgewichtstemperatur(sys, optionen.dRHproH2),
      q,
      anteilHeizwert: q.gesamt / konstanten.Hu_H2,
      kWhJeKg: q.gesamt / Mh2 / 3.6,
      molDampfJeH2, kgDampfJeKgH2,
      warnungen
    };
  }

  /** Wärmebedarf über der Reaktortemperatur (Modus „feste Temperatur“) */
  function temperaturScan(sys, stoffe, par, konstanten, Tmin, Tmax, schritt = 1) {
    const punkte = [];
    for (let T = Tmin; T <= Tmax + 1e-9; T += schritt) {
      const b = bilanz(sys, stoffe, { ...par, modus: 'temperatur', T }, konstanten);
      if (!b.ok) break;
      punkte.push({ T, X: b.X, q: b.q.gesamt, b });
    }
    return punkte;
  }

  /** Bilanz über dem Zielumsatz (Modus „Zielumsatz“), z. B. X = 0,50 … 0,995 */
  function umsatzScan(sys, stoffe, par, konstanten, Xwerte) {
    const punkte = [];
    for (const X of Xwerte) {
      const b = bilanz(sys, stoffe, { ...par, modus: 'umsatz', X }, konstanten);
      if (b.ok) punkte.push({ X, b });
    }
    return punkte;
  }

  /**
   * ΔrH-Puffer gegenüber der Referenz in kJ/mol H2:
   * um wie viel darf Δ_rH des Systems höher sein (positiv) bzw. muss es niedriger sein (negativ),
   * damit der Gesamtwärmebedarf gleich dem der Referenz ist – bei sonst unveränderten Daten.
   */
  function puffer(sys, ref, stoffe, par, konstanten, spanne = 30) {
    const qRef = bilanz(ref, stoffe, par, konstanten);
    if (!qRef.ok) return null;
    const basis = wert(sys.dRH_proH2);
    const h = (delta) => {
      const r = bilanz(sys, stoffe, par, konstanten, { dRHproH2: basis + delta });
      return r.ok ? r.q.gesamt - qRef.q.gesamt : Infinity;
    };
    const lo = h(-spanne), hi = h(spanne);
    if (!(lo < 0)) return { wert: null, grenze: 'unter', spanne };
    if (!(hi > 0)) return { wert: null, grenze: 'ueber', spanne };
    const d = bisektion(h, -spanne, spanne, 80);
    return { wert: d };
  }

  return {
    R, T0, P0, wert, bisektion,
    molmasse, h2Kapazitaet, dvapH, dvapS, dampfdruck, siedetemperatur,
    reaktion, lnK, gleichgewichtstemperatur, mischungsdampfdruck, siedetemperaturMischung,
    temperaturFuerUmsatz, umsatzBeiTemperatur, bilanz, temperaturScan, umsatzScan, puffer
  };
});
