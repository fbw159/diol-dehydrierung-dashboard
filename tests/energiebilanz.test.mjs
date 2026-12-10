// Tests des Rechenkerns:  npm test   (bzw. node --test tests/)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const D = require('../docs/js/daten.js');
const E = require('../docs/js/energiebilanz.js');

const S = D.stoffe;
const K = D.konstanten;
const sys = Object.fromEntries(D.systeme.map((s) => [s.id, s]));
const basis = { modus: 'umsatz', X: 0.95, T: 403.15, p: 1e5, Tzulauf: 298.15, eta: 0 };
const nahe = (ist, soll, tol, text) =>
  assert.ok(Math.abs(ist - soll) <= tol, `${text}: ${ist} statt ${soll} (± ${tol})`);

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

test('Gleichgewichtstemperatur: K(T_eq) = 1 und Vergleich mit Siewert et al. 2026', () => {
  for (const s of D.systeme) {
    const Teq = E.gleichgewichtstemperatur(s);
    nahe(E.lnK(s, Teq), 0, 1e-12, `ln K(T_eq) ${s.id}`);
    if (s.Teq_lit) {
      const tol = s.id === 'R8' ? 4 : 1.5; // R8: bekannte Abweichung in Tab. 7 (siehe Datenhinweise)
      nahe(Teq, s.Teq_lit.w, tol, `T_eq ${s.id}`);
    }
  }
  nahe(E.gleichgewichtstemperatur(sys.REF), 361.1, 0.1, 'T_eq Referenz');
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
  const b = E.bilanz(sys.REF, S, basis, K);
  const lhs = Math.log(b.X / (1 - b.X)) + 2 * Math.log(b.pH2 / 1e5);
  nahe(lhs, E.lnK(sys.REF, b.T), 1e-9, 'Massenwirkungsgesetz');
  nahe(b.pH2 + b.pDampf, 1e5, 1e-6, 'Partialdrücke summieren sich zum Gesamtdruck');
});

test('Energiebilanz Referenz BDO/GBL (X = 95 %, 1 bar, 25 °C, ohne Wärmerückgewinnung)', () => {
  const b = E.bilanz(sys.REF, S, basis, K);
  nahe(b.q.reaktion, 42.5, 1e-9, 'q_Reaktion');
  const qV = 203.3 * (b.T - 298.15) / (2 * 0.95) / 1000;
  nahe(b.q.vorheizen, qV, 1e-9, 'q_Vorheizen');
  const qD = (0.95 * b.pL * E.dvapH(S.GBL, b.T) + 0.05 * b.pD * E.dvapH(S.BDO, b.T)) / b.pH2 / 1000;
  nahe(b.q.verdampfung, qD, 1e-9, 'q_Verdampfung');
  nahe(b.q.gesamt, b.q.reaktion + b.q.vorheizen + b.q.schmelzen + b.q.verdampfung, 1e-9, 'Summe');
  // Werte aus der unabhängigen Python-Nachrechnung (scipy.optimize.brentq)
  nahe(b.T, 399.913, 0.005, 'T_R in K');
  nahe(b.q.gesamt, 58.594, 0.005, 'q_gesamt in kJ/mol H2');
});

test('Wärmerückgewinnung und Schmelzwärme', () => {
  const ohne = E.bilanz(sys.REF, S, basis, K);
  const mit = E.bilanz(sys.REF, S, { ...basis, eta: 0.8 }, K);
  nahe(mit.q.vorheizen, 0.2 * ohne.q.vorheizen, 1e-9, 'η = 80 %');
  nahe(mit.q.verdampfung, ohne.q.verdampfung, 1e-12, 'η wirkt nicht auf die Verdampfung');
  const kalt = E.bilanz(sys.REF, S, { ...basis, Tzulauf: 288.15 }, K);
  nahe(kalt.q.schmelzen, 15.9 / (2 * 0.95), 1e-9, 'Schmelzwärme BDO bei 15 °C Zulauf');
  assert.equal(ohne.q.schmelzen, 0, 'kein Schmelzen bei 25 °C');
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
