// Kurzvortrag: Die Angaben in docs/vortrag/vortrag.js müssen zur abgelegten Datei passen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ordner = join(dirname(fileURLToPath(import.meta.url)), '..', 'docs', 'vortrag');
const quelltext = readFileSync(join(ordner, 'vortrag.js'), 'utf8');
const V = JSON.parse(quelltext.match(/window\.VORTRAG = (\{[\s\S]*\});/)[1]);

test('Kurzvortrag: Datei liegt vor und ist eine PowerPoint-Datei', () => {
  const daten = readFileSync(join(ordner, V.datei));
  assert.match(V.datei, /^[\w.-]+\.pptx$/);
  assert.equal(daten.subarray(0, 2).toString('latin1'), 'PK', 'ZIP-Kennung am Dateianfang');
  assert.ok(daten.includes(Buffer.from('ppt/presentation.xml')), 'enthält ppt/presentation.xml');
});

test('Kurzvortrag: Größe und Prüfsumme in vortrag.js stimmen mit der Datei überein', () => {
  const daten = readFileSync(join(ordner, V.datei));
  assert.equal(statSync(join(ordner, V.datei)).size, V.bytes);
  assert.equal(createHash('sha256').update(daten).digest('hex'), V.sha256);
});

test('Kurzvortrag: Angaben für die Anzeige sind vollständig', () => {
  assert.ok(V.titel.length > 3);
  assert.ok(Number.isInteger(V.folien) && V.folien > 0);
  assert.match(V.stand, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(Number.isInteger(V.quelleMtimeMs) && V.quelleMtimeMs > 0);
});

test('Kurzvortrag: Die Seite bindet die Angaben ein und bietet den Download an', () => {
  const html = readFileSync(join(ordner, '..', 'index.html'), 'utf8');
  assert.ok(html.includes('<script src="vortrag/vortrag.js"></script>'));
  assert.ok(html.includes('id="vortrag-link"') && html.includes('id="vortrag-fuss-link"'));
});
