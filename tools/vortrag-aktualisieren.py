#!/usr/bin/env python3
"""Übernimmt den Kurzvortrag ins Dashboard.

    python3 tools/vortrag-aktualisieren.py <Pfad zur .pptx> [--mtime-ms <Änderungszeit der Quelle in ms>]

Kopiert die Präsentation nach docs/vortrag/ und schreibt docs/vortrag/vortrag.js mit den Angaben,
die das Dashboard neben dem Download zeigt (Titel, Folienzahl, Größe, Stand) sowie Prüfsumme, Größe
und Änderungszeit der Quelle. An den drei letzten Angaben lässt sich erkennen, ob die Datei im
Projektordner neuer ist als die veröffentlichte. Ausgabe: „unverändert“ oder „aktualisiert“.
"""
import argparse, datetime, hashlib, json, os, re, shutil, sys, zipfile
from zoneinfo import ZoneInfo

ZIELNAME = 'Diol-Lactone_H2-Carriers_Overview.pptx'
WURZEL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ORDNER = os.path.join(WURZEL, 'docs', 'vortrag')


def angaben(pfad, mtime_ms):
    daten = open(pfad, 'rb').read()
    with zipfile.ZipFile(pfad) as z:          # schlägt fehl, wenn die Datei keine gültige .pptx ist
        namen = z.namelist()
        folien = sorted((n for n in namen if re.fullmatch(r'ppt/slides/slide\d+\.xml', n)), key=lambda n: int(re.findall(r'\d+', n)[0]))
        if not folien or 'ppt/presentation.xml' not in namen:
            raise ValueError('keine PowerPoint-Datei mit Folien')
        # Reihenfolge der Folien aus presentation.xml; Titel = erster Textabsatz der ersten Folie
        rels = z.read('ppt/_rels/presentation.xml.rels').decode('utf-8')
        ziel = dict(re.findall(r'<Relationship\b[^>]*?Id="([^"]+)"[^>]*?Target="([^"]+)"', rels))
        ziel.update({i: t for t, i in re.findall(r'<Relationship\b[^>]*?Target="([^"]+)"[^>]*?Id="([^"]+)"', rels)})
        ids = re.findall(r'<p:sldId\b[^>]*?r:id="([^"]+)"', z.read('ppt/presentation.xml').decode('utf-8'))
        erste = 'ppt/' + ziel[ids[0]].lstrip('/') if ids and ids[0] in ziel else folien[0]
        xml = z.read(erste).decode('utf-8')
        absaetze = [''.join(re.findall(r'<a:t>([^<]*)</a:t>', a)) for a in re.findall(r'<a:p\b.*?</a:p>', xml, flags=re.S)]
        titel = next((a.strip() for a in absaetze if a.strip()), '')
        for alt, neu in (('&amp;', '&'), ('&lt;', '<'), ('&gt;', '>'), ('&quot;', '"'), ('&apos;', "'")):
            titel = titel.replace(alt, neu)
    if mtime_ms is None:
        mtime_ms = int(os.path.getmtime(pfad) * 1000)
    stand = datetime.datetime.fromtimestamp(mtime_ms / 1000, ZoneInfo('Europe/Berlin')).date().isoformat()
    return {'datei': ZIELNAME, 'titel': titel, 'folien': len(ids) or len(folien), 'bytes': len(daten), 'stand': stand,
            'sha256': hashlib.sha256(daten).hexdigest(), 'quelleMtimeMs': int(mtime_ms)}


def main():
    p = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    p.add_argument('pptx')
    p.add_argument('--mtime-ms', type=int, default=None, help='Änderungszeit der Quelldatei in Millisekunden (z. B. aus dem Projektordner)')
    a = p.parse_args()
    neu = angaben(a.pptx, a.mtime_ms)
    js = os.path.join(ORDNER, 'vortrag.js')
    alt = None
    if os.path.exists(js):
        m = re.search(r'window\.VORTRAG = (\{.*\});', open(js, encoding='utf-8').read(), flags=re.S)
        alt = json.loads(m.group(1)) if m else None
    ziel = os.path.join(ORDNER, ZIELNAME)
    if alt and alt.get('sha256') == neu['sha256'] and os.path.exists(ziel):
        print('unverändert')
        return 0
    os.makedirs(ORDNER, exist_ok=True)
    if os.path.abspath(a.pptx) != ziel:
        shutil.copyfile(a.pptx, ziel)
    with open(js, 'w', encoding='utf-8') as f:
        f.write('// Automatisch erzeugt von tools/vortrag-aktualisieren.py – nicht von Hand ändern.\n')
        f.write('// Angaben zum Kurzvortrag, der neben dem Dashboard zum Herunterladen bereitsteht.\n')
        f.write('window.VORTRAG = ' + json.dumps(neu, ensure_ascii=False, indent=2) + ';\n')
    print('aktualisiert:', json.dumps(neu, ensure_ascii=False))
    return 0


if __name__ == '__main__':
    sys.exit(main())
