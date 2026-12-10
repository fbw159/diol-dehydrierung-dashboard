// Konsistenzprüfung der Datenbasis (docs/js/daten.js):  npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const D = require('../docs/js/daten.js');
const hier = dirname(fileURLToPath(import.meta.url));

const ARTEN = new Set(['mess', 'ausw', 'schaetz']);
const PFLICHT_DIOL = ['dvapH', 'dvapS', 'dcp', 'cp_l'];
const PFLICHT_LACTON = ['dvapH', 'dvapS', 'dcp'];
const istWert = (x) => x && typeof x === 'object' && 'w' in x && 'q' in x;

function alleWerte() {
  const liste = [];
  for (const [id, s] of Object.entries(D.stoffe)) for (const [k, x] of Object.entries(s)) if (istWert(x)) liste.push([`${id}.${k}`, x]);
  for (const s of D.systeme) for (const [k, x] of Object.entries(s)) if (istWert(x)) liste.push([`${s.id}.${k}`, x]);
  return liste;
}

test('Jeder Zahlenwert hat Quelle(n) und eine gültige Datenart', () => {
  for (const [name, x] of alleWerte()) {
    assert.ok(Number.isFinite(x.w), `${name}: Wert`);
    assert.ok(Array.isArray(x.q) && x.q.length > 0, `${name}: Quelle fehlt`);
    for (const q of x.q) assert.ok(D.quellen[q], `${name}: unbekannte Quelle ${q}`);
    for (const q of x.vgl || []) assert.ok(D.quellen[q], `${name}: unbekannte Vergleichsquelle ${q}`);
    assert.ok(ARTEN.has(x.art), `${name}: Datenart ${x.art}`);
    if ('u' in x) assert.ok(x.u > 0, `${name}: Unsicherheit`);
  }
});

test('Quellen: Pflichtfelder, „genutzt“ stimmt mit der Verwendung überein', () => {
  const benutzt = new Set(alleWerte().flatMap(([, x]) => [...x.q, ...(x.vgl || [])]));
  D.messdaten.forEach((m) => m.q.forEach((q) => benutzt.add(q)));
  D.hinweise.forEach((h) => h.q.forEach((q) => benutzt.add(q)));
  for (const [id, q] of Object.entries(D.quellen)) {
    for (const feld of ['autoren', 'titel', 'ort', 'kurz', 'verwendung']) assert.ok(q[feld], `${id}.${feld}`);
    assert.ok(q.doi || q.url, `${id}: DOI oder URL`);
    assert.ok(['ag', 'lit', 'db'].includes(q.gruppe), `${id}: Gruppe`);
    if (q.genutzt && !['RDKit', 'PubChem', 'ThermoML'].includes(id)) assert.ok(benutzt.has(id), `${id} als genutzt markiert, aber nirgends zitiert`);
  }
});

test('Stoffe: Pflichtdaten, Strukturbild, Diol = Lacton + 4 H', () => {
  for (const [id, s] of Object.entries(D.stoffe)) {
    const pflicht = s.typ === 'diol' ? PFLICHT_DIOL : PFLICHT_LACTON;
    for (const k of pflicht) assert.ok(istWert(s[k]), `${id}.${k}`);
    assert.match(s.cas, /^\d{2,7}-\d{2}-\d$/, `${id}: CAS-Format`);
    assert.ok(existsSync(join(hier, '..', 'docs', 'img', 'strukturen', `${id}.svg`)), `${id}: Strukturbild fehlt (npm run strukturen)`);
  }
  const zaehle = (f) => Object.fromEntries([...f.matchAll(/([A-Z][a-z]?)(\d*)/g)].map((m) => [m[1], +(m[2] || 1)]));
  for (const s of D.systeme) {
    const d = zaehle(D.stoffe[s.diol].formel), l = zaehle(D.stoffe[s.lacton].formel);
    assert.deepEqual({ C: d.C, H: d.H - 4, O: d.O }, { C: l.C, H: l.H, O: l.O }, `${s.id}: Stöchiometrie`);
    assert.equal(D.stoffe[s.diol].typ, 'diol');
    assert.equal(D.stoffe[s.lacton].typ, 'lacton');
  }
});

test('Reaktionsdaten R1–R11 sind mit den Stoffdaten konsistent (Hess, Entropiebilanz)', () => {
  const SH2 = D.konstanten.S_H2;
  for (const s of D.systeme.filter((x) => /^R\d+$/.test(x.id))) {
    const Dd = D.stoffe[s.diol], L = D.stoffe[s.lacton];
    const dH = (L.dfH_l.w - Dd.dfH_l.w) / 2;
    assert.ok(Math.abs(dH - s.dRH_proH2.w) <= 0.1, `${s.id}: Δ_rH ${s.dRH_proH2.w} vs. Hess ${dH.toFixed(2)}`);
    const dS = L.S_l.w + 2 * SH2 - Dd.S_l.w;
    const tol = s.id === 'R1' ? 2.5 : 0.8; // R1: siehe Datenhinweise (S°(l) δ-VL 219,0 vs. 221,3)
    assert.ok(Math.abs(dS - s.dRS.w) <= tol, `${s.id}: Δ_rS ${s.dRS.w} vs. ${dS.toFixed(2)}`);
  }
});

test('Shortlist-Regel: alle 6-Ring-Systeme mit R ≠ H und Δ_rH unter der Referenz', () => {
  const ref = D.systeme.find((s) => s.gruppe === 'referenz');
  for (const s of D.systeme.filter((x) => x.gruppe !== 'referenz')) {
    const soll = s.R !== 'H' && s.dRH_proH2.w < ref.dRH_proH2.w;
    assert.equal(s.gruppe === 'shortlist', soll, `${s.id}: Gruppe ${s.gruppe}`);
  }
  assert.equal(D.systeme.filter((s) => s.gruppe === 'shortlist').length, 6);
});

test('Verdampfungsentropie 2-tBu-δ-VL = S°(g) − S°(l) (korrigierter Tabellenwert)', () => {
  const t = D.stoffe.tBu2DVL;
  assert.ok(Math.abs(478.5 - t.S_l.w - t.dvapS.w) < 1e-9);
});
