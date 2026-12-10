#!/usr/bin/env node
/*
 * Erzeugt die Strukturformeln (SVG) aller Stoffe aus docs/js/daten.js mit RDKit.js
 * und prüft dabei, ob die hinterlegte Summenformel zum SMILES passt.
 *
 *   npm install            (einmalig, installiert @rdkit/rdkit)
 *   npm run strukturen     (schreibt docs/img/strukturen/<ID>.svg)
 */
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const initRDKitModule = require('@rdkit/rdkit');
const DATEN = require('../docs/js/daten.js');

const hier = dirname(fileURLToPath(import.meta.url));
const ziel = join(hier, '..', 'docs', 'img', 'strukturen');

// Zeichenoptionen: feste Bindungslänge, damit alle Moleküle im gleichen Maßstab erscheinen
const OPTIONEN = {
  width: 300,
  height: 190,
  fixedBondLength: 30,
  bondLineWidth: 2,
  padding: 0.06,
  clearBackground: false,
  addStereoAnnotation: false,
  minFontSize: 14
};

// Textmarker-Grün für den Substituenten R (RGB 0…1)
const MARKER = [0.71, 0.89, 0.69];

/** Atome und Bindungen außerhalb des Grundgerüsts (Substituent R) */
function substituenten(mol, geruest) {
  const json = JSON.parse(mol.get_json());
  const m = json.molecules[0];
  const atoms = [];
  for (let i = 0; i < m.atoms.length; i++) if (!geruest.has(i)) atoms.push(i);
  const r = new Set(atoms);
  const bonds = [];
  m.bonds.forEach((b, i) => {
    const [a1, a2] = b.atoms;
    if (r.has(a1) || r.has(a2)) bonds.push(i);
  });
  return { atoms, bonds };
}

/** Summenformel (Hill-Notation für C, H, O) aus dem RDKit-Molekül */
export function summenformel(mol) {
  const json = JSON.parse(mol.get_json());
  const m = json.molecules[0];
  const def = (json.defaults && json.defaults.atom) || { z: 6, impHs: 0 };
  const anzahl = {};
  for (const a of m.atoms) {
    const z = a.z ?? def.z;
    const sym = { 1: 'H', 6: 'C', 7: 'N', 8: 'O' }[z] || `Z${z}`;
    anzahl[sym] = (anzahl[sym] || 0) + 1;
    anzahl.H = (anzahl.H || 0) + (a.impHs ?? def.impHs ?? 0);
  }
  const teil = (s) => (anzahl[s] ? s + (anzahl[s] > 1 ? anzahl[s] : '') : '');
  const rest = Object.keys(anzahl).filter((s) => !['C', 'H'].includes(s) && anzahl[s]).sort();
  return teil('C') + teil('H') + rest.map(teil).join('');
}

/**
 * Zeichenfläche auf das Molekül zuschneiden. Der Maßstab (feste Bindungslänge) bleibt erhalten,
 * die Abmessungen landen in docs/js/strukturen.js, damit die Oberfläche alle Moleküle gleich groß zeichnet.
 */
function zuschneiden(svg, rand = 3) {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  const punkt = (x, y) => {
    x0 = Math.min(x0, x); y0 = Math.min(y0, y);
    x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  };
  // Pfade (Bindungen, Atomsymbole, Markierungen): alle Befehle (M, L, Q, C) haben absolute x/y-Paare
  for (const [, d] of svg.matchAll(/ d='([^']*)'/g)) {
    const zahlen = [...d.matchAll(/-?\d+(?:\.\d+)?/g)].map((m) => Number(m[0]));
    for (let i = 0; i + 1 < zahlen.length; i += 2) punkt(zahlen[i], zahlen[i + 1]);
  }
  for (const [, cx, cy, rx, ry] of svg.matchAll(/<ellipse cx='([-\d.]+)' cy='([-\d.]+)' rx='([-\d.]+)' ry='([-\d.]+)'/g)) {
    punkt(Number(cx) - Number(rx), Number(cy) - Number(ry));
    punkt(Number(cx) + Number(rx), Number(cy) + Number(ry));
  }
  const x = Math.floor(x0 - rand);
  const y = Math.floor(y0 - rand);
  const b = Math.ceil(x1 + rand) - x;
  const h = Math.ceil(y1 + rand) - y;
  const kopf = /width='\d+px' height='\d+px' viewBox='0 0 \d+ \d+'/;
  if (!kopf.test(svg)) throw new Error('SVG-Kopf nicht erkannt');
  return { svg: svg.replace(kopf, `width='${b}px' height='${h}px' viewBox='${x} ${y} ${b} ${h}'`), b, h };
}

/** Kopfzeilen und Kommentare entfernen, Größe über viewBox steuern */
function aufraeumen(svg) {
  return svg
    .replace(/<\?xml[^>]*>\s*/, '')
    .replace(/<!--[\s\S]*?-->\s*/g, '')
    .replace(/<rect[^>]*style='opacity:1\.0;fill:#FFFFFF[^>]*>\s*<\/rect>\s*/i, '')
    .replace(/\n\s*\n/g, '\n')
    .trim() + '\n';
}

// Allgemeines Reaktionsschema (Kopf der Übersicht): R am Ring-C neben dem Ring-O (CXSMILES mit Atombeschriftung „R“)
const SCHEMA = {
  'schema-diol': 'OCCCCC(O)* |$;;;;;;;R$|',
  'schema-lacton': 'O=C1CCCC(*)O1 |$;;;;;;R;$|'
};

/** Zeichnet ein Molekül als SVG; Ausrichtung an der Vorlage, Substituent R grün markiert */
function zeichne(RDKit, vorlagen, smiles) {
  const mol = RDKit.get_mol(smiles);
  if (!mol || !mol.is_valid()) return null;
  mol.set_new_coords(true);
  let markierung = null;
  for (const v of vorlagen) {
    const qmol = RDKit.get_qmol(v.smarts);
    const treffer = JSON.parse(mol.get_substruct_match(qmol));
    qmol.delete();
    if (!treffer.atoms) continue;
    if (smiles !== v.smarts) {
      mol.generate_aligned_coords(v.mol, JSON.stringify({ useCoordGen: true, allowRGroups: true, acceptFailure: true }));
      markierung = substituenten(mol, new Set(treffer.atoms));
    }
    break; // erste passende Vorlage gilt (Lactone: Ring vor Kette)
  }
  const details = { ...OPTIONEN };
  if (markierung && markierung.atoms.length) {
    Object.assign(details, markierung, {
      highlightColour: MARKER,
      highlightBondWidthMultiplier: 12,
      highlightRadius: 0.32,
      fillHighlights: true
    });
  }
  const { svg, b, h } = zuschneiden(aufraeumen(mol.get_svg_with_highlights(JSON.stringify(details))));
  const formel = summenformel(mol);
  mol.delete();
  return { svg, formel, b, h };
}

async function main() {
  const RDKit = await initRDKitModule();
  RDKit.prefer_coordgen(true);
  mkdirSync(ziel, { recursive: true });
  // Vorlagen, damit Moleküle einer Reihe gleich ausgerichtet sind
  // (δ-Valerolacton-Ring bzw. 1,5-Pentandiol-Kette)
  const vorlagen = [
    { smarts: 'O=C1CCCCO1', mol: RDKit.get_mol('O=C1CCCCO1') },
    { smarts: 'OCCCCCO', mol: RDKit.get_mol('OCCCCCO') }
  ];
  for (const v of vorlagen) v.mol.set_new_coords(true);
  let fehler = 0;
  const masse = {};
  for (const [id, stoff] of Object.entries(DATEN.stoffe)) {
    const bild = zeichne(RDKit, vorlagen, stoff.smiles);
    if (!bild) {
      console.error(`✗ ${id}: SMILES ungültig (${stoff.smiles})`);
      fehler++;
      continue;
    }
    if (bild.formel !== stoff.formel) {
      console.error(`✗ ${id}: Summenformel ${stoff.formel} in daten.js, aus SMILES ${bild.formel}`);
      fehler++;
    }
    writeFileSync(join(ziel, `${id}.svg`), bild.svg, 'utf8');
    masse[id] = [bild.b, bild.h];
    console.log(`✓ ${id.padEnd(13)} ${stoff.formel.padEnd(9)} ${stoff.name}`);
  }
  for (const [id, smiles] of Object.entries(SCHEMA)) {
    const bild = zeichne(RDKit, vorlagen, smiles);
    if (!bild) { console.error(`✗ ${id}: SMILES ungültig`); fehler++; continue; }
    writeFileSync(join(ziel, `${id}.svg`), bild.svg, 'utf8');
    masse[id] = [bild.b, bild.h];
    console.log(`✓ ${id.padEnd(13)} Reaktionsschema`);
  }
  const js = '// Automatisch erzeugt von tools/strukturen-erzeugen.mjs (npm run strukturen) – nicht von Hand ändern.\n' +
    '// Breite und Höhe der Strukturformeln in px bei gleicher Bindungslänge (30 px).\n' +
    `window.STRUKTUREN = ${JSON.stringify(masse, null, 0).replace(/],/g, '],\n  ').replace('{', '{\n  ').replace(/}$/, '\n}')};\n`;
  writeFileSync(join(hier, '..', 'docs', 'js', 'strukturen.js'), js, 'utf8');
  for (const v of vorlagen) v.mol.delete();
  if (fehler) {
    console.error(`\n${fehler} Fehler`);
    process.exit(1);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main();
