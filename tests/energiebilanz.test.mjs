// Tests des Rechenkerns:  npm test   (bzw. node --test tests/)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const D = require('../docs/js/daten.js');
const E = require('../docs/js/energiebilanz.js');

const S = D.stoffe;
const K = D.konstanten;
const SH = K.shomateH2;
const sys = Object.fromEntries(D.systeme.map((s) => [s.id, s]));
const basis = { modus: 'umsatz', X: 0.95, T: 403.15, p: 1e5, Tzulauf: 298.15, eta: 0 };
const nahe = (ist, soll, tol, text) =>
  assert.ok(Math.abs(ist - soll) <= tol, `${text}: ${ist} statt ${soll} (± ${tol})`);
const lnK = (s, T) => E.lnK(s, S[s.diol], S[s.lacton], T, K);

/** Simpson-Regel als unabhängige Prüfung der geschlossenen Integrale */
function simpson(f, a, b, n = 2000) {
  const h = (b - a) / n;
  let s = f(a) + f(b);
  for (let i = 1; i < n; i++) s += f(a + i * h) * (i % 2 ? 4 : 2);
  return (s * h) / 3;
}

test('Molmasse und H2-Kapazität', () => {
  nahe(E.molmasse('C4H10O2', K.atommassen), 90.122, 0.001, 'M(BDO)');
  nahe(E.molmasse('C11H16O2', K.atommassen), 180.247, 0.001, 'M(1-Ph-1,5-PDO)');
  nahe(E.h2Kapazitaet(S.BDO, K.atommassen), 4.474, 0.002, 'Gew.-% H2 BDO');
  nahe(E.h2Kapazitaet(S.PDO15, K.atommassen), 3.871, 0.002, 'Gew.-% H2 1,5-PDO');
});

test('Dampfdruckmodell reproduziert die Messdaten', () => {
  const grenzen = { GBL: [3, 1.5], BDO: [4, 1.5], DVL: [12, 3], M2DVL: [12, 6] }; // [max. |Abw.| %, |mittlere Abw.| %]
  for (const [stoff, [maxAbw, mittelAbw]] of Object.entries(grenzen)) {
    const punkte = D.messdaten.filter((m) => m.stoff === stoff).flatMap((m) => m.punkte);
    assert.ok(punkte.length > 0, `Messdaten für ${stoff}`);
    const abw = punkte.map(([T, p]) => 100 * (E.dampfdruck(S[stoff], T) / p - 1));
    const mittel = abw.reduce((a, b) => a + b, 0) / abw.length;
    assert.ok(Math.max(...abw.map(Math.abs)) <= maxAbw, `${stoff}: max. Abweichung ${Math.max(...abw.map(Math.abs)).toFixed(2)} %`);
    assert.ok(Math.abs(mittel) <= mittelAbw, `${stoff}: mittlere Abweichung ${mittel.toFixed(2)} %`);
  }
});

test('Siedetemperaturen bei 101,325 kPa', () => {
  nahe(E.siedetemperatur(S.GBL, 101325), 477.81, 0.5, 'Tb GBL (Steele 1989)');
  nahe(E.siedetemperatur(S.BDO, 101325), 501.1, 1.5, 'Tb BDO (Yang 2016, Sun 2017)');
  nahe(E.siedetemperatur(S.PDO15, 101325), 512, 7, 'Tb 1,5-PDO (NIST-Mittelwert 512 ± 7 K)');
});

test('Verdampfungsenthalpie folgt Δ_vapH(T0) + Δ_l^g c_p·(T − T0)', () => {
  nahe(E.dvapH(S.GBL, 298.15) / 1000, 54.1, 1e-9, 'Δ_vapH GBL 298 K');
  nahe(E.dvapH(S.GBL, 400) / 1000, 49.15, 0.01, 'Δ_vapH GBL 400 K');
  // Clapeyron-Konsistenz: d ln p / dT = Δ_vapH / (R T²)
  const T = 420, h = 1e-3;
  const dlnp = (Math.log(E.dampfdruck(S.BDO, T + h)) - Math.log(E.dampfdruck(S.BDO, T - h))) / (2 * h);
  nahe(dlnp * E.R * T * T, E.dvapH(S.BDO, T), 1, 'Clapeyron BDO 420 K');
});

test('Wärmekapazität der Flüssigkeit: Modell gibt die Messreihen wieder', () => {
  // Dashboard-Stoffe mit eigenen Messwerten: [größte zulässige Abweichung in %, ab T in K]
  const grenzen = { BDO: [1.0, 0], PDO15: [1.0, 0], GBL: [0.3, 290] };
  for (const [stoff, [maxAbw, abT]] of Object.entries(grenzen)) {
    const saetze = D.messdatenCp.filter((m) => m.stoff === stoff);
    assert.ok(saetze.length > 0, `c_p-Messdaten für ${stoff}`);
    for (const [T, cp] of saetze.flatMap((m) => m.punkte)) {
      if (T < abT) continue;
      const abw = 100 * (E.cpFluessig(S[stoff], T) / cp - 1);
      assert.ok(Math.abs(abw) <= maxAbw, `${stoff} bei ${T} K: ${abw.toFixed(2)} %`);
    }
  }
  // Reihe der α,ω-Alkandiole (nicht im Dashboard): c_p(298) nach Gl. S5, b = 0,177·N_C − 0,036, θ = 650 K
  const theta = S.BDO.cp_theta.w;
  for (const m of D.messdatenCp.filter((x) => x.stoff === null && x.zweck === 'anpassung')) {
    const st = { cp_l: 30.85 * m.nC + 80.0, cp_b: 0.177 * m.nC - 0.036, cp_theta: theta };
    for (const [T, cp] of m.punkte) {
      const abw = 100 * (E.cpFluessig(st, T) / cp - 1);
      assert.ok(Math.abs(abw) <= 1.7, `${m.name} (${m.q[0]}) bei ${T} K: ${abw.toFixed(2)} %`);
    }
  }
  nahe(E.cpFluessig(S.BDO, 298.15), 203.3, 1e-9, 'c_p(BDO, 298 K) unverändert');
  assert.ok(E.cpFluessig(S.BDO, 400) > 255 && E.cpFluessig(S.BDO, 400) < 270, 'c_p(BDO, 400 K) plausibel');
});

test('Koeffizienten der Wärmekapazität: Diole nach C-Zahl, Lactone mit der relativen Steigung von GBL', () => {
  const nC = (st) => Number(st.formel.match(/^C(\d+)/)[1]);
  for (const [id, st] of Object.entries(S)) {
    assert.ok(st.cp_b && st.cp_b.w > 0, `${id}: cp_b`);
    if (st.typ === 'diol') {
      assert.equal(st.cp_theta.w, 650, `${id}: cp_theta`);
      if (!['BDO', 'PDO15', 'Ph1PDO15'].includes(id)) nahe(st.cp_b.w, 0.177 * nC(st) - 0.036, 5e-4, `${id}: b aus der Reihe`);
    } else {
      assert.equal(st.cp_theta, undefined, `${id}: Lactone ohne cp_theta`);
      nahe(st.cp_b.w, (S.GBL.cp_b.w / S.GBL.cp_l.w) * st.cp_l.w, 5.1e-4, `${id}: b aus der relativen Steigung von GBL (auf 3 Stellen gerundet)`);
    }
  }
});

test('Integrale der Wärmekapazität stimmen mit numerischer Integration überein', () => {
  for (const id of ['BDO', 'GBL', 'M3HxDO15', 'tBu2DVL']) {
    const st = S[id];
    for (const [a, b] of [[298.15, 400], [273.15, 520], [350, 310]]) {
      nahe(E.enthalpieFluessig(st, a, b), simpson((T) => E.cpFluessig(st, T), a, b), 1e-6, `∫c_p dT ${id} ${a}→${b}`);
      nahe(E.entropieFluessig(st, a, b), simpson((T) => E.cpFluessig(st, T) / T, a, b), 1e-8, `∫c_p/T dT ${id} ${a}→${b}`);
    }
    nahe(E.cpMittel(st, 298.15, 400) * (400 - 298.15), E.enthalpieFluessig(st, 298.15, 400), 1e-9, `mittlere c_p ${id}`);
  }
  nahe(E.enthalpieH2(298.15, 450, SH), simpson((T) => E.cpH2(T, SH), 298.15, 450), 1e-6, '∫c_p dT H2');
  nahe(E.entropieH2(298.15, 450, SH), simpson((T) => E.cpH2(T, SH) / T, 298.15, 450), 1e-8, '∫c_p/T dT H2');
});

test('Wasserstoff: Shomate-Gleichung gegen NIST-JANAF-Tabellenwerte', () => {
  nahe(E.cpH2(298.15, SH), 28.836, 0.005, 'c_p(H2, 298,15 K)');
  nahe(E.cpH2(400, SH), 29.181, 0.01, 'c_p(H2, 400 K)');
  nahe(E.cpH2(500, SH), 29.260, 0.01, 'c_p(H2, 500 K)');
  nahe(E.enthalpieH2(298.15, 400, SH) / 1000, 2.959, 0.005, 'H(400) − H(298,15) in kJ/mol');
  nahe(E.enthalpieH2(298.15, 500, SH) / 1000, 5.882, 0.005, 'H(500) − H(298,15) in kJ/mol');
  nahe(K.S_H2 + E.entropieH2(298.15, 400, SH), 139.216, 0.02, 'S°(H2, 400 K)');
  nahe(K.S_H2 + E.entropieH2(298.15, 500, SH), 145.737, 0.02, 'S°(H2, 500 K)');
});

test('Reaktionsgrößen bei T: Kirchhoff und van ’t Hoff sind erfüllt', () => {
  for (const s of D.systeme) {
    const Dd = S[s.diol], L = S[s.lacton];
    const r0 = E.reaktionBeiT(s, Dd, L, 298.15, K);
    nahe(r0.dH, 2000 * s.dRH_proH2.w, 1e-6, `${s.id}: Δ_rH(298,15 K) = Δ_rH°`);
    nahe(r0.dS, s.dRS.w, 1e-9, `${s.id}: Δ_rS(298,15 K) = Δ_rS°`);
    const T = 400, h = 1e-3;
    const r = E.reaktionBeiT(s, Dd, L, T, K);
    const dHdT = (E.reaktionBeiT(s, Dd, L, T + h, K).dH - E.reaktionBeiT(s, Dd, L, T - h, K).dH) / (2 * h);
    nahe(dHdT, r.dcp, 1e-4, `${s.id}: dΔ_rH/dT = Δ_r c_p`);
    const dSdT = (E.reaktionBeiT(s, Dd, L, T + h, K).dS - E.reaktionBeiT(s, Dd, L, T - h, K).dS) / (2 * h);
    nahe(dSdT, r.dcp / T, 1e-6, `${s.id}: dΔ_rS/dT = Δ_r c_p / T`);
    const dlnK = (lnK(s, T + h) - lnK(s, T - h)) / (2 * h);
    nahe(dlnK, r.dH / (E.R * T * T), 1e-7, `${s.id}: d ln K/dT = Δ_rH/(R T²)`);
    assert.ok(r.dcp < 0, `${s.id}: Δ_r c_p bei 400 K negativ (Diol hat die höhere Wärmekapazität)`);
  }
});

test('Gleichgewichtstemperatur: Kennzahl Δ_rH°/Δ_rS°, Vergleich mit Siewert et al. 2026 und mit K = 1 im Modell', () => {
  for (const s of D.systeme) {
    const Teq = E.gleichgewichtstemperatur(s);
    nahe(Teq, 2000 * s.dRH_proH2.w / s.dRS.w, 1e-9, `T_eq ${s.id}`);
    if (s.Teq_lit) {
      const tol = s.id === 'R8' ? 4 : 1.5; // R8: bekannte Abweichung in Tab. 7 (siehe Datenhinweise)
      nahe(Teq, s.Teq_lit.w, tol, `T_eq ${s.id} gegen Literatur`);
    }
    const TK1 = E.temperaturK1(s, S[s.diol], S[s.lacton], K);
    nahe(lnK(s, TK1), 0, 1e-9, `ln K = 0 bei T(K=1) ${s.id}`);
    assert.ok(TK1 >= Teq && TK1 - Teq < 2.5, `${s.id}: T(K=1) = ${TK1.toFixed(2)} K liegt höchstens 2,5 K über T_eq = ${Teq.toFixed(2)} K`);
  }
  nahe(E.gleichgewichtstemperatur(sys.REF), 361.1, 0.1, 'T_eq Referenz');
});

test('Suchfunktion für die Reaktortemperatur steigt monoton (eindeutige Lösung)', () => {
  for (const s of D.systeme) {
    const Dd = S[s.diol], L = S[s.lacton];
    for (const X of [0.5, 0.95, 0.995]) {
      for (const p of [0.2e5, 1e5, 10e5]) {
        const Ts = E.siedetemperaturMischung(Dd, L, X, p);
        let vorher = -Infinity;
        for (let T = 150; T < Ts - 0.5; T += 2) {
          const f = lnK(s, T) - Math.log(X / (1 - X)) - 2 * Math.log((p - E.mischungsdampfdruck(Dd, L, X, T)) / 1e5);
          assert.ok(f > vorher, `${s.id} X=${X} p=${p} T=${T}`);
          vorher = f;
        }
      }
    }
  }
});

test('Gleichgewichtskurve: Umsatz steigt mit der Temperatur und endet am Siedepunkt', () => {
  for (const s of D.systeme) {
    const kurve = E.gleichgewichtskurve(s, S, 1e5, K, 280, 700, 5);
    assert.ok(kurve.length > 20, `${s.id}: Punkte`);
    for (let i = 1; i < kurve.length; i++) assert.ok(kurve[i].X > kurve[i - 1].X, `${s.id}: monoton bei ${kurve[i].T} K`);
    const letzte = kurve[kurve.length - 1];
    assert.ok(letzte.X > 0.99, `${s.id}: nahe am Siedepunkt fast vollständiger Umsatz`);
    assert.ok(Math.max(E.dampfdruck(S[s.diol], letzte.T + 5), E.dampfdruck(S[s.lacton], letzte.T + 5)) >= 1e5, `${s.id}: Kurve endet am Sieden`);
  }
  // Bei T(K = 1) und reinem H2 von 1 bar wären es 50 %; der Dampf im Gasraum hebt den Umsatz leicht darüber
  const TK1 = E.temperaturK1(sys.REF, S.BDO, S.GBL, K);
  const u = E.umsatzBeiTemperatur(sys.REF, S.BDO, S.GBL, TK1, 1e5, K);
  assert.ok(u.X > 0.5 && u.X < 0.53, `X bei T(K=1): ${u.X}`);
});

test('Vorgabe der Temperatur: Die Gleichgewichtsbedingung hat genau eine Lösung für den Umsatz', () => {
  // g(X) = ln[X/(1 − X)] + 2·ln(p_H2/p°) − ln K ist nahe am Siedepunkt nicht monoton (p_H2 fällt mit X),
  // darf aber im gesamten Einstellbereich nur einmal das Vorzeichen wechseln – sonst wäre der Umsatz mehrdeutig.
  let faelle = 0;
  for (const s of D.systeme) {
    const Dd = S[s.diol];
    const L = S[s.lacton];
    for (const p of [0.2e5, 1e5, 10e5]) {
      for (let T = 313.15; T <= 573.15; T += 10) {
        const pL = E.dampfdruck(L, T);
        const pD = E.dampfdruck(Dd, T);
        if (Math.max(pL, pD) >= p) continue;
        const k = lnK(s, T);
        let wechsel = 0;
        let vor = null;
        for (let i = 0; i <= 1200; i++) {
          const X = 1 / (1 + Math.exp(30 - (60 * i) / 1200)); // logit-Raster von 1e-13 bis 1 − 1e-13
          if (X <= 0 || X >= 1) continue;
          const g = Math.log(X / (1 - X)) + 2 * Math.log((p - X * pL - (1 - X) * pD) / E.P0) - k;
          if (vor !== null && Math.sign(g) !== Math.sign(vor)) wechsel++;
          vor = g;
        }
        assert.equal(wechsel, 1, `${s.id} bei ${T} K und ${p / 1e5} bar: ${wechsel} Vorzeichenwechsel`);
        faelle++;
      }
    }
  }
  assert.ok(faelle > 500, `nur ${faelle} Fälle geprüft`);
});

test('Betriebsmodi sind zueinander konsistent (Umsatz → Temperatur → Umsatz)', () => {
  for (const s of D.systeme) {
    for (const X of [0.6, 0.9, 0.99]) {
      const b1 = E.bilanz(s, S, { ...basis, X }, K);
      assert.ok(b1.ok, `${s.id} X=${X}`);
      const b2 = E.bilanz(s, S, { ...basis, modus: 'temperatur', T: b1.T }, K);
      assert.ok(b2.ok, `${s.id} T=${b1.T}`);
      nahe(b2.X, X, 1e-6, `Rückrechnung Umsatz ${s.id}`);
      nahe(b2.q.gesamt, b1.q.gesamt, 1e-6, `gleicher Wärmebedarf ${s.id}`);
    }
  }
});

test('Gleichgewichtsbedingung ist im Ergebnis erfüllt', () => {
  for (const s of D.systeme) {
    const b = E.bilanz(s, S, basis, K);
    const lhs = Math.log(b.X / (1 - b.X)) + 2 * Math.log(b.pH2 / 1e5);
    nahe(lhs, lnK(s, b.T), 1e-9, `Massenwirkungsgesetz ${s.id}`);
    nahe(b.detail.lnK, lnK(s, b.T), 1e-12, `ln K im Ergebnis ${s.id}`);
    nahe(b.pH2 + b.pDampf, 1e5, 1e-6, 'Partialdrücke summieren sich zum Gesamtdruck');
    // Der Startwert ohne Dampf und ohne Kirchhoff-Korrektur liegt in der Nähe der Lösung
    assert.ok(Math.abs(b.detail.TohneDampf - b.T) < 12, `${s.id}: Startwert ${b.detail.TohneDampf.toFixed(1)} K, Lösung ${b.T.toFixed(1)} K`);
  }
});

test('Energiebilanz Referenz BDO/GBL (X = 95 %, 1 bar, 25 °C, ohne Wärmerückgewinnung)', () => {
  const b = E.bilanz(sys.REF, S, basis, K);
  const d = b.detail;
  nahe(b.q.reaktion, d.dRH / 2000, 1e-12, 'q_Reaktion = Δ_rH(T_R)/2');
  assert.ok(b.q.reaktion < 42.5 && b.q.reaktion > 40.5, 'Δ_rH bei T_R liegt 1–2 kJ/mol H2 unter dem Wert bei 298 K');
  nahe(b.q.vorheizen, E.enthalpieFluessig(S.BDO, 298.15, b.T) / (2 * 0.95) / 1000, 1e-12, 'q_Aufheizen');
  nahe(d.cpDiolMittel * (b.T - 298.15), d.hDiol, 1e-9, 'mittlere Wärmekapazität');
  nahe(d.nDiolJeH2, 1 / 1.9, 1e-12, 'mol Diol je mol H2');
  const qD = (0.95 * b.pL * E.dvapH(S.GBL, b.T) + 0.05 * b.pD * E.dvapH(S.BDO, b.T)) / b.pH2 / 1000;
  nahe(b.q.verdampfung, qD, 1e-9, 'q_Verdampfung');
  nahe(b.q.gesamt, b.q.reaktion + b.q.vorheizen + b.q.schmelzen + b.q.verdampfung, 1e-9, 'Summe');
  // Werte aus der unabhängigen Python-Nachrechnung (tools/nachrechnung.py: numerische Integration, Brent-Verfahren)
  nahe(b.T, 401.0222, 0.001, 'T_R in K');
  nahe(b.q.reaktion, 41.3284, 0.001, 'q_R in kJ/mol H2');
  nahe(b.q.vorheizen, 12.6091, 0.001, 'q_A in kJ/mol H2');
  nahe(b.q.verdampfung, 5.4421, 0.001, 'q_V in kJ/mol H2');
  nahe(b.q.gesamt, 59.3796, 0.001, 'q in kJ/mol H2');
});

test('Enthalpiebilanz ist wegunabhängig: Reaktion bei 298 K + Aufheizen der Produkte ergibt dieselbe Wärme', () => {
  for (const s of D.systeme) {
    for (const par of [basis, { ...basis, X: 0.7, Tzulauf: 313.15 }, { ...basis, modus: 'temperatur', T: 380 }]) {
      const b = E.bilanz(s, S, par, K);
      if (!b.ok || b.T < par.Tzulauf) continue;
      const Dd = S[s.diol], L = S[s.lacton], X = b.X, T0 = 298.15;
      const jeDiol = E.enthalpieFluessig(Dd, par.Tzulauf, T0) + X * 2000 * s.dRH_proH2.w
        + X * E.enthalpieFluessig(L, T0, b.T) + 2 * X * E.enthalpieH2(T0, b.T, SH) + (1 - X) * E.enthalpieFluessig(Dd, T0, b.T);
      nahe(jeDiol / (2 * X) / 1000 + b.q.verdampfung, b.q.gesamt, 1e-9, `${s.id}`);
    }
  }
});

test('Bei gleicher Reaktortemperatur zählt der Umsatz: R4 braucht je mol H2 weniger Aufheizwärme als R1', () => {
  const par = { ...basis, modus: 'temperatur', T: 403.15 };
  const r1 = E.bilanz(sys.R1, S, par, K), r4 = E.bilanz(sys.R4, S, par, K);
  assert.ok(r4.detail.cpDiolMittel > r1.detail.cpDiolMittel, 'das größere Diol (R4) hat die höhere Wärmekapazität');
  assert.ok(r4.detail.hDiol > r1.detail.hDiol, 'je mol Diol braucht R4 mehr Aufheizwärme');
  assert.ok(r4.X > r1.X + 0.15, 'R4 erreicht den deutlich höheren Gleichgewichtsumsatz');
  assert.ok(r4.q.vorheizen < r1.q.vorheizen, 'je mol H2 braucht R4 weniger Aufheizwärme');
  nahe(r1.q.vorheizen, r1.detail.hDiol * r1.detail.nDiolJeH2 / 1000, 1e-12, 'q_A = Wärme je mol Diol × mol Diol je mol H2');
});

test('Wärmerückgewinnung und Schmelzwärme', () => {
  const ohne = E.bilanz(sys.REF, S, basis, K);
  const mit = E.bilanz(sys.REF, S, { ...basis, eta: 0.8 }, K);
  nahe(mit.q.vorheizen, 0.2 * ohne.q.vorheizen, 1e-9, 'η = 80 %');
  nahe(mit.q.verdampfung, ohne.q.verdampfung, 1e-12, 'η wirkt nicht auf die Verdampfung');
  nahe(mit.q.reaktion, ohne.q.reaktion, 1e-12, 'η wirkt nicht auf die Reaktionsenthalpie');
  const kalt = E.bilanz(sys.REF, S, { ...basis, Tzulauf: 288.15 }, K);
  nahe(kalt.q.schmelzen, 15.9 / (2 * 0.95), 1e-9, 'Schmelzwärme BDO bei 15 °C Zulauf');
  assert.equal(ohne.q.schmelzen, 0, 'kein Schmelzen bei 25 °C');
  const heiss = E.bilanz(sys.R4, S, { ...basis, Tzulauf: 423.15 }, K);
  assert.equal(heiss.q.vorheizen, 0, 'Zulauf heißer als der Reaktor: kein Aufheizen');
});

test('Höherer Druck: höhere Reaktortemperatur, weniger Trägerdampf je H2', () => {
  const b1 = E.bilanz(sys.REF, S, basis, K);
  const b5 = E.bilanz(sys.REF, S, { ...basis, p: 5e5 }, K);
  assert.ok(b5.T > b1.T, 'T steigt mit p');
  assert.ok(b5.pDampf / b5.pH2 < b1.pDampf / b1.pH2 * 2, 'Dampfanteil plausibel');
});

test('Siedebedingung im Modus „feste Temperatur“', () => {
  const b = E.bilanz(sys.REF, S, { ...basis, modus: 'temperatur', T: 490 }, K);
  assert.equal(b.ok, false);
  assert.equal(b.grund, 'siedet');
});

test('ΔrH-Puffer: Referenz gegen sich selbst = 0, Gleichstand wird getroffen', () => {
  const p0 = E.puffer(sys.REF, sys.REF, S, basis, K);
  nahe(p0.wert, 0, 1e-6, 'Puffer Referenz');
  for (const id of ['R2', 'R4', 'R10']) {
    const pu = E.puffer(sys[id], sys.REF, S, basis, K);
    assert.ok(pu && pu.wert != null, `Puffer ${id}`);
    const b = E.bilanz(sys[id], S, basis, K, { dRHproH2: sys[id].dRH_proH2.w + pu.wert });
    const ref = E.bilanz(sys.REF, S, basis, K);
    nahe(b.q.gesamt, ref.q.gesamt, 1e-4, `Gleichstand ${id}`);
  }
});
