/*
 * Rechenkern: Wärmebedarf der Dehydrierung Diol(l) ⇌ Lacton(l) + 2 H2(g)
 * =======================================================================
 * Reine Funktionen ohne Bezug zur Oberfläche – im Browser als window.ENERGIEBILANZ,
 * in Node über require() (Tests).
 *
 * Bilanzraum: Reaktor im Flüssigphasenbetrieb, kontinuierlich, Zulauf reines Diol (T_Z),
 * Austritt bei Reaktortemperatur T_R im chemischen und im Phasengleichgewicht.
 * Bezug: 1 mol freigesetztes H2. Die Energiebilanz ist eine Enthalpiebilanz
 * (Austritt bei T_R minus Zulauf bei T_Z), aufgeteilt in drei Anteile:
 *
 *   q_R = Δ_rH(T_R) / 2                                   Reaktion bei Reaktortemperatur
 *   q_A = (1 − η) · [∫_{T_Z}^{T_R} c_p,D dT + Δ_fusH] / (2X)   Aufheizen des Zulaufs (ggf. Schmelzen)
 *   q_V = Σ_i x_i·p_i^s(T_R)·Δ_vapH_i(T_R) / p_H2         Verdampfung in den H2-Strom
 *
 * Temperaturabhängigkeit (T0 = 298,15 K, τ = T − T0):
 *   c_p,l(T)   = c_p,l(T0) + b·τ·(1 − τ/θ)                Flüssigkeiten (ohne θ: linear)
 *   c_p,H2(T)  = Shomate-Gleichung (NIST)
 *   Δ_rH(T)    = Δ_rH°(T0) + ∫ Δ_r c_p dT                 Kirchhoff
 *   Δ_rS(T)    = Δ_rS°(T0) + ∫ Δ_r c_p / T dT
 *   Δ_vapH(T)  = Δ_vapH(T0) + Δ_l^g c_p·τ                 Kirchhoff, Δ_l^g c_p konstant
 *   Δ_vapS(T)  = Δ_vapS(T0) + Δ_l^g c_p·ln(T/T0)
 *
 * Gleichgewicht (ideale flüssige Mischung, ideales Gas, p° = 0,1 MPa):
 *   ln K(T) = −[Δ_rH(T) − T·Δ_rS(T)] / (R·T) = ln[X/(1 − X)] + 2·ln(p_H2/p°)
 *   p_H2 = p − X·p_L^s(T) − (1 − X)·p_D^s(T)
 *   ln(p^s/p°) = −[Δ_vapH(T) − T·Δ_vapS(T)] / (R·T)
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

  // ----- Wärmekapazität der Flüssigkeit: c_p(T) = c0 + b·τ − k·τ², k = b/θ -----
  function cpKoeffizienten(stoff) {
    const c0 = wert(stoff.cp_l);
    const b = wert(stoff.cp_b) || 0;
    const theta = wert(stoff.cp_theta);
    return { c0, b, k: theta ? b / theta : 0 };
  }

  /** Wärmekapazität der Flüssigkeit in J/(mol·K) bei T */
  function cpFluessig(stoff, T) {
    const { c0, b, k } = cpKoeffizienten(stoff);
    const tau = T - T0;
    return c0 + b * tau - k * tau * tau;
  }

  /** Enthalpieänderung der Flüssigkeit ∫ c_p dT von Ta nach Tb in J/mol */
  function enthalpieFluessig(stoff, Ta, Tb) {
    const { c0, b, k } = cpKoeffizienten(stoff);
    const F = (T) => {
      const tau = T - T0;
      return c0 * tau + b * tau * tau / 2 - k * tau * tau * tau / 3;
    };
    return F(Tb) - F(Ta);
  }

  /** Entropieänderung der Flüssigkeit ∫ c_p/T dT von Ta nach Tb in J/(mol·K) */
  function entropieFluessig(stoff, Ta, Tb) {
    const { c0, b, k } = cpKoeffizienten(stoff);
    // c_p als Polynom in T: A + B·T + C·T²
    const A = c0 - b * T0 - k * T0 * T0;
    const B = b + 2 * k * T0;
    const C = -k;
    return A * Math.log(Tb / Ta) + B * (Tb - Ta) + C * (Tb * Tb - Ta * Ta) / 2;
  }

  /** Mittlere Wärmekapazität der Flüssigkeit zwischen Ta und Tb in J/(mol·K) */
  function cpMittel(stoff, Ta, Tb) {
    return Math.abs(Tb - Ta) < 1e-9 ? cpFluessig(stoff, Ta) : enthalpieFluessig(stoff, Ta, Tb) / (Tb - Ta);
  }

  // ----- Wasserstoff (ideales Gas), Shomate-Gleichung mit t = T/1000 -----
  /** Wärmekapazität von H2 in J/(mol·K) */
  function cpH2(T, sh) {
    const t = T / 1000;
    return sh.A + sh.B * t + sh.C * t * t + sh.D * t * t * t + sh.E / (t * t);
  }

  /** Enthalpieänderung von H2 von Ta nach Tb in J/mol */
  function enthalpieH2(Ta, Tb, sh) {
    const F = (T) => {
      const t = T / 1000;
      return 1000 * (sh.A * t + sh.B * t * t / 2 + sh.C * t * t * t / 3 + sh.D * t * t * t * t / 4 - sh.E / t);
    };
    return F(Tb) - F(Ta);
  }

  /** Entropieänderung von H2 (bei p°) von Ta nach Tb in J/(mol·K) */
  function entropieH2(Ta, Tb, sh) {
    const F = (T) => {
      const t = T / 1000;
      return sh.A * Math.log(t) + sh.B * t + sh.C * t * t / 2 + sh.D * t * t * t / 3 - sh.E / (2 * t * t);
    };
    return F(Tb) - F(Ta);
  }

  // ----- Verdampfung -----
  /** Verdampfungsenthalpie in J/mol bei T (Kirchhoff mit konstantem Δ_l^g c_p) */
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
  /** Δ_rH° in J/mol und Δ_rS° in J/(mol·K) bei 298,15 K für die Gesamtreaktion (2 H2) */
  function reaktion(sys, dRHproH2Override) {
    const proH2 = dRHproH2Override != null ? dRHproH2Override : wert(sys.dRH_proH2);
    return { dH: 2 * proH2 * 1000, dS: wert(sys.dRS) };
  }

  /**
   * Reaktionsgrößen bei der Temperatur T (Kirchhoff):
   * dH in J/mol, dS und dcp in J/(mol·K), dG = dH − T·dS in J/mol, jeweils für die Gesamtreaktion.
   * Standardzustände: reine Flüssigkeiten, H2 als ideales Gas bei p°.
   */
  function reaktionBeiT(sys, D, L, T, konstanten, dRHproH2Override) {
    const r0 = reaktion(sys, dRHproH2Override);
    const sh = konstanten.shomateH2;
    const dH = r0.dH + enthalpieFluessig(L, T0, T) + 2 * enthalpieH2(T0, T, sh) - enthalpieFluessig(D, T0, T);
    const dS = r0.dS + entropieFluessig(L, T0, T) + 2 * entropieH2(T0, T, sh) - entropieFluessig(D, T0, T);
    const dcp = cpFluessig(L, T) + 2 * cpH2(T, sh) - cpFluessig(D, T);
    return { dH, dS, dcp, dG: dH - T * dS, dH0: r0.dH, dS0: r0.dS };
  }

  /** ln K(T) */
  function lnK(sys, D, L, T, konstanten, dRHproH2Override) {
    return -reaktionBeiT(sys, D, L, T, konstanten, dRHproH2Override).dG / (R * T);
  }

  /** Kennzahl Gleichgewichtstemperatur T_eq = Δ_rH°/Δ_rS° (Werte bei 298,15 K) in K */
  function gleichgewichtstemperatur(sys, dRHproH2Override) {
    const r = reaktion(sys, dRHproH2Override);
    return r.dH / r.dS;
  }

  /** Temperatur in K, bei der im Modell K = 1 ist (Δ_rG°(T) = 0 mit temperaturabhängigen Δ_rH und Δ_rS) */
  function temperaturK1(sys, D, L, konstanten, dRHproH2Override) {
    return bisektion((T) => lnK(sys, D, L, T, konstanten, dRHproH2Override), 150, 1200);
  }

  /** Dampfdruck über der Mischung (Raoult) in Pa */
  function mischungsdampfdruck(D, L, X, T) {
    return X * dampfdruck(L, T) + (1 - X) * dampfdruck(D, T);
  }

  /** Siedetemperatur der Reaktormischung (Lacton-Anteil X) beim Druck p */
  function siedetemperaturMischung(D, L, X, p) {
    return bisektion((T) => Math.log(mischungsdampfdruck(D, L, X, T) / p), 150, 1200);
  }

  /**
   * Reaktortemperatur in K, bei der im Gleichgewicht der Umsatz X erreicht wird.
   * Gesucht ist die Nullstelle von
   *   f(T) = ln K(T) − ln[X/(1 − X)] − 2·ln[p_H2(T)/p°]
   * zwischen 150 K und der Siedetemperatur der Mischung (dort geht p_H2 gegen null). f steigt monoton:
   * K wächst mit T (endotherme Reaktion), p_H2 fällt mit T (mehr Dampf).
   */
  function temperaturFuerUmsatz(sys, D, L, X, p, konstanten, dRHproH2Override) {
    const Tsiede = siedetemperaturMischung(D, L, X, p);
    const ziel = Math.log(X / (1 - X));
    const f = (T) => {
      const pH2 = p - mischungsdampfdruck(D, L, X, T);
      if (pH2 <= 0) return Infinity;
      return lnK(sys, D, L, T, konstanten, dRHproH2Override) - ziel - 2 * Math.log(pH2 / P0);
    };
    const Tmin = 150;
    if (f(Tmin) > 0) return { T: Tmin, Tsiede, ok: true, untergrenze: true };
    const T = bisektion(f, Tmin, Tsiede - 1e-9);
    return { T, Tsiede, ok: true };
  }

  /**
   * Näherung ohne Dampf (p_H2 = p) und ohne Kirchhoff-Korrektur – geschlossene Lösung, dient nur zur
   * Darstellung des Rechenwegs und als Plausibilitätskontrolle (die Bisektion braucht keinen Startwert):
   *   T = Δ_rH° / (Δ_rS° − R·ln[X/(1 − X)·(p/p°)²])
   */
  function temperaturOhneDampf(sys, X, p, dRHproH2Override) {
    const r = reaktion(sys, dRHproH2Override);
    return r.dH / (r.dS - R * (Math.log(X / (1 - X)) + 2 * Math.log(p / P0)));
  }

  /** Gleichgewichtsumsatz bei vorgegebener Reaktortemperatur T (K) und Druck p (Pa) */
  function umsatzBeiTemperatur(sys, D, L, T, p, konstanten, dRHproH2Override) {
    const pD = dampfdruck(D, T);
    const pL = dampfdruck(L, T);
    if (Math.max(pD, pL) >= p) return { ok: false, grund: 'siedet', pD, pL };
    const lk = lnK(sys, D, L, T, konstanten, dRHproH2Override);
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
   * optionen: { dRHproH2 (kJ/mol H2 bei 298 K, überschreibt die Reaktionsenthalpie) }
   */
  function bilanz(sys, stoffe, par, konstanten, optionen = {}) {
    const D = stoffe[sys.diol];
    const L = stoffe[sys.lacton];
    const p = par.p;
    const warnungen = [];
    let T, X, Tsiede;

    if (par.modus === 'temperatur') {
      T = par.T;
      const u = umsatzBeiTemperatur(sys, D, L, T, p, konstanten, optionen.dRHproH2);
      if (!u.ok) {
        return { ok: false, grund: u.grund, T, pD: u.pD, pL: u.pL,
          text: `Bei ${(T - 273.15).toFixed(0)} °C und ${(p / 1e5).toFixed(2).replace('.', ',')} bar siedet die Reaktormischung – kein Flüssigphasenbetrieb möglich.` };
      }
      X = u.X;
      Tsiede = siedetemperaturMischung(D, L, X, p);
    } else {
      X = par.X;
      const r = temperaturFuerUmsatz(sys, D, L, X, p, konstanten, optionen.dRHproH2);
      T = r.T;
      Tsiede = r.Tsiede;
      if (r.untergrenze) warnungen.push('Gleichgewicht schon unterhalb 150 K erreicht (Rechengrenze).');
    }

    const pD = dampfdruck(D, T);
    const pL = dampfdruck(L, T);
    const pDampf = X * pL + (1 - X) * pD;
    const pH2 = p - pDampf;
    const nH2 = 2 * X; // mol H2 je mol Diol im Zulauf
    const rT = reaktionBeiT(sys, D, L, T, konstanten, optionen.dRHproH2);

    // Aufheizen des Zulaufs (fühlbar + ggf. Schmelzen)
    const Tz = par.Tzulauf;
    let fuehlbar = enthalpieFluessig(D, Tz, T); // J je mol Diol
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

    // Dampf je mol H2 und Verdampfungsenthalpien bei T_R
    const nL = X * pL / pH2;
    const nD = (1 - X) * pD / pH2;
    const hvL = dvapH(L, T);
    const hvD = dvapH(D, T);

    const q = {
      reaktion: rT.dH / 2 / 1000,
      vorheizen: fuehlbar * (1 - eta) / nH2 / 1000,
      schmelzen: schmelzen * (1 - eta) / nH2 / 1000,
      verdampfung: (nL * hvL + nD * hvD) / 1000
    };
    q.gesamt = q.reaktion + q.vorheizen + q.schmelzen + q.verdampfung;

    const Mh2 = 2 * konstanten.atommassen.H;
    const ML = molmasse(L.formel, konstanten.atommassen);
    const MD = molmasse(D.formel, konstanten.atommassen);
    const molDampfJeH2 = pDampf / pH2;
    const kgDampfJeKgH2 = (X * pL * ML + (1 - X) * pD * MD) / pH2 / Mh2;

    if (pDampf > 0.5 * p) warnungen.push('Mehr als die Hälfte des Gasraums ist Trägerdampf – Betrieb nahe am Siedepunkt.');
    if (T > 523.15) warnungen.push('Reaktortemperatur über 250 °C: Die Stoffdaten werden weit über ihren Messbereich hinaus extrapoliert.');
    if (Math.max(wert(D.Tm) || 0, wert(L.Tm) || 0) > T) warnungen.push('Reaktortemperatur unter einem Schmelzpunkt.');

    return {
      ok: true, T, X, p, pH2, pD, pL, pDampf, Tsiede,
      Teq: gleichgewichtstemperatur(sys, optionen.dRHproH2),
      q,
      anteilHeizwert: q.gesamt / konstanten.Hu_H2,
      kWhJeKg: q.gesamt / Mh2 / 3.6,
      molDampfJeH2, kgDampfJeKgH2,
      // Zwischengrößen für die Darstellung des Rechenwegs
      detail: {
        dRH0: rT.dH0, dRS0: rT.dS0,                 // 298,15 K, Gesamtreaktion
        dRH: rT.dH, dRS: rT.dS, dRG: rT.dG, dRcp: rT.dcp, // bei T_R
        lnK: -rT.dG / (R * T),
        Tz, eta,
        hDiol: fuehlbar,                             // ∫ c_p dT von T_Z bis T_R, J je mol Diol
        cpDiolTz: cpFluessig(D, Tz), cpDiolTR: cpFluessig(D, T),
        cpDiolMittel: T > Tz ? fuehlbar / (T - Tz) : cpFluessig(D, T),
        nDiolJeH2: 1 / nH2,                          // mol Diol im Zulauf je mol H2
        hSchmelzen: schmelzen,
        nL, nD, hvL, hvD,                            // mol Dampf je mol H2, J/mol
        TohneDampf: temperaturOhneDampf(sys, X, p, optionen.dRHproH2)
      },
      warnungen
    };
  }

  /** Gleichgewichtsumsatz und Wärmebedarf über der Reaktortemperatur (bis zum Sieden der Mischung) */
  function temperaturScan(sys, stoffe, par, konstanten, Tmin, Tmax, schritt = 1) {
    const punkte = [];
    for (let T = Tmin; T <= Tmax + 1e-9; T += schritt) {
      const b = bilanz(sys, stoffe, { ...par, modus: 'temperatur', T }, konstanten);
      if (!b.ok) break;
      punkte.push({ T, X: b.X, q: b.q.gesamt, b });
    }
    return punkte;
  }

  /**
   * Gleichgewichtsumsatz über der Temperatur beim Druck p: [{T, X}] von Tmin bis Tmax,
   * endet, sobald die Mischung siedet.
   */
  function gleichgewichtskurve(sys, stoffe, p, konstanten, Tmin, Tmax, schritt = 2) {
    const D = stoffe[sys.diol];
    const L = stoffe[sys.lacton];
    const punkte = [];
    for (let T = Tmin; T <= Tmax + 1e-9; T += schritt) {
      const u = umsatzBeiTemperatur(sys, D, L, T, p, konstanten);
      if (!u.ok) break;
      punkte.push({ T, X: u.X });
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
   * um wie viel darf Δ_rH° des Systems höher sein (positiv) bzw. muss es niedriger sein (negativ),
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
    molmasse, h2Kapazitaet,
    cpFluessig, enthalpieFluessig, entropieFluessig, cpMittel, cpH2, enthalpieH2, entropieH2,
    dvapH, dvapS, dampfdruck, siedetemperatur,
    reaktion, reaktionBeiT, lnK, gleichgewichtstemperatur, temperaturK1,
    mischungsdampfdruck, siedetemperaturMischung,
    temperaturFuerUmsatz, temperaturOhneDampf, umsatzBeiTemperatur,
    bilanz, temperaturScan, gleichgewichtskurve, umsatzScan, puffer
  };
});
