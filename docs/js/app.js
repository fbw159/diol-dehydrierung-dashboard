/*
 * Oberfläche des Dashboards „Diole als Wasserstoffspeicher“
 * ==========================================================
 * Liest die Daten aus DATEN (daten.js) und rechnet mit ENERGIEBILANZ (energiebilanz.js).
 * Keine externen Bibliotheken: Diagramme entstehen als HTML/SVG, Texte nur über textContent.
 *
 * Aufbau
 *    1  Hilfsfunktionen (Zahlenformat, DOM)
 *    2  Begriffe und Größen
 *    3  Zustand und Adresszeile   (#/ansicht/ziel?parameter – Links lassen sich teilen)
 *    4  Rechnung
 *    5  Tooltip
 *    6  Bausteine (Werte mit Herkunft, Strukturformeln, Reaktionsgleichung)
 *    7  Übersicht
 *    8  Kandidaten
 *    9  Stoffdaten
 *   10  Methodik und Quellen
 *   11  Parameterleiste, Navigation, Start
 */
(function () {
  'use strict';

  const D = window.DATEN;
  const E = window.ENERGIEBILANZ;
  if (!D || !E) {
    document.getElementById('inhalt').textContent =
      'Daten (js/daten.js) oder Rechenkern (js/energiebilanz.js) konnten nicht geladen werden.';
    return;
  }
  const K = D.konstanten;
  const w = E.wert;
  const REF = D.systeme.find((s) => s.gruppe === 'referenz');
  const QUELLEN_IDS = Object.keys(D.quellen);
  const quellenNr = (id) => QUELLEN_IDS.indexOf(id) + 1;
  const SYSTEM_VON_STOFF = {};
  for (const s of D.systeme) {
    SYSTEM_VON_STOFF[s.diol] = s;
    SYSTEM_VON_STOFF[s.lacton] = s;
  }

  // ===========================================================================
  // 1  Hilfsfunktionen
  // ===========================================================================
  const formate = new Map();

  /** Zahl im deutschen Format mit echtem Minuszeichen */
  function zahl(x, stellen = 1, vorzeichen = false) {
    if (x == null || !Number.isFinite(x)) return '–';
    const f = 10 ** stellen;
    let r = Math.round(x * f) / f;
    if (r === 0) r = 0; // −0 vermeiden
    const schluessel = `${stellen}${vorzeichen ? '+' : ''}`;
    let nf = formate.get(schluessel);
    if (!nf) {
      nf = new Intl.NumberFormat('de-DE', {
        minimumFractionDigits: stellen,
        maximumFractionDigits: stellen,
        signDisplay: vorzeichen ? 'exceptZero' : 'auto'
      });
      formate.set(schluessel, nf);
    }
    return nf.format(r).replace(/-/g, '−');
  }
  /** ganze Zahlen ohne, sonst mit einer Nachkommastelle */
  const zahlKurz = (x) => zahl(x, Math.abs(x - Math.round(x)) < 1e-9 ? 0 : 1);

  /** Nachkommastellen, mit denen ein Wert in daten.js angegeben ist (höchstens 2) */
  function stellenVon(x) {
    const s = String(x);
    const i = s.indexOf('.');
    return i < 0 ? 0 : Math.min(2, s.length - i - 1);
  }

  const C = (T) => T - 273.15;  // K → °C
  const KV = (t) => t + 273.15; // °C → K
  const begrenze = (x, [a, b]) => Math.min(b, Math.max(a, x));

  function setzeAttribute(e, attrs) {
    if (!attrs) return;
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : String(v));
    }
  }
  function anhaengen(e, kinder) {
    for (const k of kinder.flat(Infinity)) {
      if (k == null || k === false || k === '') continue;
      e.append(k instanceof Node ? k : String(k));
    }
  }
  /** HTML-Element erzeugen: el('p', {class: 'x'}, 'Text', kind, …) */
  function el(tag, attrs, ...kinder) {
    const e = document.createElement(tag);
    setzeAttribute(e, attrs);
    anhaengen(e, kinder);
    return e;
  }
  const SVGNS = 'http://www.w3.org/2000/svg';
  function sv(tag, attrs, ...kinder) {
    const e = document.createElementNS(SVGNS, tag);
    setzeAttribute(e, attrs);
    anhaengen(e, kinder);
    return e;
  }

  /** Text mit _{tief} und ^{hoch} als DOM-Fragment (ohne innerHTML) */
  function mathe(text) {
    const frag = document.createDocumentFragment();
    const re = /_\{([^}]*)\}\^\{([^}]*)\}|([_^])\{([^}]*)\}/g;
    let i = 0;
    let m;
    while ((m = re.exec(text)) !== null) {
      if (m.index > i) frag.append(text.slice(i, m.index));
      if (m[1] != null) frag.append(el('span', { class: 'ss' }, el('span', null, m[2]), el('span', null, m[1])));
      else frag.append(el(m[3] === '_' ? 'sub' : 'sup', null, m[4]));
      i = re.lastIndex;
    }
    if (i < text.length) frag.append(text.slice(i));
    return frag;
  }
  const ohneMarkup = (text) => text.replace(/[_^]\{([^}]*)\}/g, '$1');

  /** Summenformel mit tiefgestellten Zahlen */
  function summenformel(f) {
    const frag = document.createDocumentFragment();
    for (const [, sym, n] of f.matchAll(/([A-Z][a-z]?)(\d*)/g)) {
      frag.append(sym);
      if (n) frag.append(el('sub', null, n));
    }
    return frag;
  }
  const H2 = () => ['H', el('sub', null, '2')];

  /** „schöne“ Achsenteilung */
  function schoeneAchse(lo, hi, ziel = 5) {
    if (!(hi > lo)) hi = lo + 1;
    const roh = (hi - lo) / ziel;
    const mag = 10 ** Math.floor(Math.log10(roh));
    const schritt = [1, 2, 2.5, 5, 10].map((f) => f * mag).find((s) => (hi - lo) / s <= ziel) || 10 * mag;
    const min = Math.floor(lo / schritt + 1e-9) * schritt;
    const max = Math.ceil(hi / schritt - 1e-9) * schritt;
    const ticks = [];
    for (let t = min; t <= max + schritt * 1e-6; t += schritt) ticks.push(Math.round(t / schritt) * schritt);
    return { min, max, schritt, ticks };
  }
  const aufzaehlung = (liste) =>
    liste.length < 2 ? liste.join('') : `${liste.slice(0, -1).join(', ')} und ${liste[liste.length - 1]}`;

  // ===========================================================================
  // 2  Begriffe und Größen
  // ===========================================================================
  const ART = { mess: 'Messung', ausw: 'Auswertung', schaetz: 'Schätzung', rechnung: 'Berechnet' };
  const ART_TEXT = {
    mess: 'direkt gemessen (Kalorimetrie, Dampfdruckmessung)',
    ausw: 'empfohlener Literaturwert, Kombination aus Messung und Quantenchemie (G3MP2) oder hier an Messdaten angepasst',
    schaetz: 'Inkrement- oder Korrelationsmethode, nur wo Daten fehlen',
    rechnung: 'im Dashboard aus den übrigen Daten berechnet'
  };

  // Bezeichnungen der Größen in daten.js (sym mit _{…}/^{…})
  const GROESSEN = {
    dfH_l: { sym: 'Δ_{f}H°(l)', name: 'Standardbildungsenthalpie, flüssig', einheit: 'kJ/mol' },
    S_l: { sym: 'S°(l)', name: 'Standardentropie, flüssig', einheit: 'J/(mol·K)' },
    cp_l: { sym: 'c_{p}(l)', name: 'Wärmekapazität, flüssig', einheit: 'J/(mol·K)' },
    cp_g: { sym: 'c_{p}(g)', name: 'Wärmekapazität, ideales Gas', einheit: 'J/(mol·K)' },
    dvapH: { sym: 'Δ_{vap}H°', name: 'Verdampfungsenthalpie bei 298,15 K', einheit: 'kJ/mol' },
    dvapS: { sym: 'Δ_{vap}S°', name: 'Verdampfungsentropie bei 298,15 K', einheit: 'J/(mol·K)' },
    dcp: { sym: 'Δ_{l}^{g}c_{p}', name: 'Wärmekapazitätsdifferenz Gas − Flüssigkeit', einheit: 'J/(mol·K)' },
    Tm: { sym: 'T_{m}', name: 'Schmelztemperatur', einheit: 'K' },
    dfusH: { sym: 'Δ_{fus}H', name: 'Schmelzenthalpie', einheit: 'kJ/mol' },
    Tb: { sym: 'T_{b}', name: 'Normalsiedetemperatur, gemessen', einheit: 'K' },
    dRH_proH2: { sym: 'Δ_{r}H°(l)', name: 'Reaktionsenthalpie je mol\u00a0H₂, flüssig', einheit: 'kJ/mol\u00a0H₂' },
    dRS: { sym: 'Δ_{r}S°(l)', name: 'Reaktionsentropie der Gesamtreaktion, flüssig', einheit: 'J/(mol·K)' },
    dRH_g_proH2: { sym: 'Δ_{r}H°(g)', name: 'Reaktionsenthalpie je mol\u00a0H₂, Gasphase', einheit: 'kJ/mol\u00a0H₂' },
    Teq_lit: { sym: 'T_{eq}', name: 'Gleichgewichtstemperatur laut Literatur, flüssig', einheit: 'K', d: 0 },
    Teq_g_lit: { sym: 'T_{eq}(g)', name: 'Gleichgewichtstemperatur laut Literatur, Gasphase', einheit: 'K', d: 0 }
  };

  // Anteile des Wärmebedarfs (Reihenfolge = Stapelreihenfolge; Farben geprüft auf Farbfehlsichtigkeit)
  const KOMPONENTEN = [
    { id: 'reaktion', name: 'Reaktionsenthalpie', farbe: 'var(--d-reaktion)', wert: (b) => b.q.reaktion },
    { id: 'aufheizen', name: 'Aufheizen des Zulaufs', farbe: 'var(--d-aufheizen)', wert: (b) => b.q.vorheizen + b.q.schmelzen },
    { id: 'verdampfung', name: 'Verdampfung in den H₂-Strom', farbe: 'var(--d-verdampfung)', wert: (b) => b.q.verdampfung }
  ];

  // Größen für den Verlauf über dem Zielumsatz
  const VERLAUF = {
    q: { titel: 'Wärmebedarf', einheit: 'kJ je mol\u00a0H₂', wert: (b) => b.q.gesamt, fmt: (y) => zahl(y, 1), log: false },
    T: { titel: 'Reaktortemperatur', einheit: '°C', wert: (b) => C(b.T), fmt: (y) => zahl(y, 0), log: false },
    dampf: { titel: 'Dampf im H₂-Strom', einheit: 'kg je kg\u00a0H₂', wert: (b) => b.kgDampfJeKgH2, fmt: (y) => zahl(y, y < 1 ? 2 : 1), log: true }
  };
  const X_SCAN = [0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.92, 0.94, 0.95, 0.96, 0.97, 0.98, 0.985, 0.99, 0.995];

  const sysName = (s) => (s.id === REF.id ? 'Referenz' : s.nr);
  const sysVoll = (s) => `${sysName(s)} (${s.kurz})`;
  /** Kurzname „Diol / Lacton“ mit Umbruch nur am Schrägstrich */
  const kurzNode = (s) => {
    const [d, l] = s.kurz.split(' / ');
    return [el('span', { class: 'nb' }, d), ' / ', el('span', { class: 'nb' }, l)];
  };
  /** Systemname für Fließtext: Umbruch nur zwischen Diol und Lacton */
  const sysVollNode = (s) => {
    const [d, l] = s.kurz.split(' / ');
    return [`${sysName(s)} (`, el('span', { class: 'nb' }, d), ' / ', el('span', { class: 'nb' }, `${l})`)];
  };

  // ===========================================================================
  // 3  Zustand und Adresszeile
  // ===========================================================================
  const ANSICHTEN = ['uebersicht', 'kandidaten', 'stoffdaten', 'methodik', 'quellen'];
  const TITEL = { uebersicht: 'Übersicht', kandidaten: 'Kandidaten', stoffdaten: 'Stoffdaten', methodik: 'Methodik', quellen: 'Quellen' };
  const MIT_PARAMETERN = ['uebersicht', 'kandidaten'];
  const V = D.voreinstellungen;
  const GRENZEN = { X: [50, 99.5], T: [40, 300], p: [0.2, 10], T0: [0, 150], eta: [0, 90] };

  const zustand = {
    ansicht: 'uebersicht',
    ziel: null,                 // geöffnetes System (Kandidaten) bzw. Quelle
    modus: V.modus,
    X: V.X,
    T_C: V.T_C,
    p_bar: V.p_bar,
    T0_C: V.T0_C,
    eta: V.eta,
    auswahl: V.auswahl,
    sys: null,                  // ausgewähltes System; null = das beste
    groesse: 'q',               // Verlauf: q | T | dampf
    dampfStoff: 'GBL',          // Stoffdaten: Dampfdruckvergleich
    sortierung: { spalte: 'q', richtung: 1 }
  };

  function ausAdresse() {
    const roh = location.hash.replace(/^#\/?/, '');
    const [pfad, query = ''] = roh.split('?');
    const teile = decodeURIComponent(pfad || '').split('/').filter(Boolean);
    zustand.ansicht = ANSICHTEN.includes(teile[0]) ? teile[0] : 'uebersicht';
    zustand.ziel = teile[1] || null;
    const q = new URLSearchParams(query);
    const zahlAus = (k) => {
      const x = parseFloat((q.get(k) || '').replace(',', '.'));
      return Number.isFinite(x) ? x : null;
    };
    let x;
    if (q.has('modus')) zustand.modus = q.get('modus') === 'temperatur' ? 'temperatur' : 'umsatz';
    if ((x = zahlAus('X')) != null) zustand.X = begrenze(x, GRENZEN.X) / 100;
    if ((x = zahlAus('T')) != null) zustand.T_C = begrenze(x, GRENZEN.T);
    if ((x = zahlAus('p')) != null) zustand.p_bar = begrenze(x, GRENZEN.p);
    if ((x = zahlAus('T0')) != null) zustand.T0_C = begrenze(x, GRENZEN.T0);
    if ((x = zahlAus('eta')) != null) zustand.eta = begrenze(x, GRENZEN.eta) / 100;
    if (q.has('wahl')) zustand.auswahl = q.get('wahl') === 'alle' ? 'alle' : 'shortlist';
    if (q.has('sys')) zustand.sys = D.systeme.some((s) => s.id === q.get('sys')) ? q.get('sys') : null;
    if (q.has('y') && VERLAUF[q.get('y')]) zustand.groesse = q.get('y');
  }

  const runde = (x, s) => String(Math.round(x * 10 ** s) / 10 ** s);
  function zuQuery() {
    const q = new URLSearchParams();
    q.set('modus', zustand.modus);
    q.set('X', runde(zustand.X * 100, 1));
    q.set('T', runde(zustand.T_C, 0));
    q.set('p', runde(zustand.p_bar, 2));
    q.set('T0', runde(zustand.T0_C, 0));
    q.set('eta', runde(zustand.eta * 100, 0));
    q.set('wahl', zustand.auswahl);
    if (zustand.sys) q.set('sys', zustand.sys);
    if (zustand.groesse !== 'q') q.set('y', zustand.groesse);
    return q.toString();
  }
  const adresse = (ansicht, ziel) => `#/${ansicht}${ziel ? `/${ziel}` : ''}?${zuQuery()}`;

  /** Adresszeile und Reiter-Links an den Zustand anpassen (ohne neuen Verlaufseintrag) */
  function schreibeAdresse() {
    history.replaceState(null, '', adresse(zustand.ansicht, zustand.ziel));
    for (const a of document.querySelectorAll('[data-ansicht]')) a.setAttribute('href', adresse(a.dataset.ansicht));
  }

  // ===========================================================================
  // 4  Rechnung
  // ===========================================================================
  function parameter() {
    return {
      modus: zustand.modus,
      X: zustand.X,
      T: KV(zustand.T_C),
      p: zustand.p_bar * 1e5,
      Tzulauf: KV(zustand.T0_C),
      eta: zustand.eta
    };
  }

  let R = null; // Ergebnis der letzten Rechnung
  let rechnungGueltig = false;

  function rechne() {
    const par = parameter();
    const erg = new Map();
    for (const s of D.systeme) {
      erg.set(s.id, {
        sys: s,
        b: E.bilanz(s, D.stoffe, par, K),
        kap: E.h2Kapazitaet(D.stoffe[s.diol], K.atommassen),
        Teq: E.gleichgewichtstemperatur(s),
        scan: E.umsatzScan(s, D.stoffe, par, K, X_SCAN)
      });
    }
    const ref = erg.get(REF.id);
    for (const e of erg.values()) {
      const beideOk = e.b.ok && ref.b.ok;
      e.relRef = beideOk ? e.b.q.gesamt / ref.b.q.gesamt - 1 : null;
      e.puffer = beideOk ? (e.sys.id === REF.id ? { wert: 0 } : E.puffer(e.sys, REF, D.stoffe, par, K)) : null;
    }
    return { par, erg, ref };
  }

  const sichtbar = () => D.systeme.filter((s) => zustand.auswahl === 'alle' || s.gruppe !== 'weitere');

  /** ausgewähltes System; ohne Wahl das sichtbare System mit dem geringsten Wärmebedarf */
  function gewaehltId() {
    const vis = sichtbar();
    if (zustand.sys && vis.some((s) => s.id === zustand.sys)) return zustand.sys;
    let best = null;
    for (const s of vis) {
      const e = R.erg.get(s.id);
      if (s.id === REF.id || !e.b.ok) continue;
      if (!best || e.b.q.gesamt < R.erg.get(best).b.q.gesamt) best = s.id;
    }
    return best || REF.id;
  }

  // ===========================================================================
  // 5  Tooltip (Zeiger und Tastaturfokus zeigen dasselbe)
  // ===========================================================================
  const tipEl = document.getElementById('tooltip');
  let tipAnker = null;

  function tipPosition(x, y) {
    const r = tipEl.getBoundingClientRect();
    const a = 14;
    let left = x + a;
    let top = y + a;
    if (left + r.width > window.innerWidth - 8) left = x - a - r.width;
    if (top + r.height > window.innerHeight - 8) top = y - a - r.height;
    tipEl.style.left = `${Math.max(8, left)}px`;
    tipEl.style.top = `${Math.max(8, top)}px`;
  }
  function tipZeigen(inhalt, x, y) {
    tipEl.replaceChildren(inhalt);
    tipEl.hidden = false;
    tipPosition(x, y);
  }
  function tipVerbergen() {
    tipEl.hidden = true;
    tipAnker = null;
  }
  /** Tooltip an ein Element binden; bauen() liefert den Inhalt */
  function mitTip(element, bauen) {
    element.addEventListener('pointerenter', (ev) => {
      if (ev.pointerType === 'touch') return;
      tipAnker = element;
      tipZeigen(bauen(), ev.clientX, ev.clientY);
    });
    element.addEventListener('pointermove', (ev) => {
      if (tipAnker === element) tipPosition(ev.clientX, ev.clientY);
    });
    element.addEventListener('pointerleave', () => {
      if (tipAnker === element) tipVerbergen();
    });
    element.addEventListener('focus', () => {
      tipAnker = element;
      const r = element.getBoundingClientRect();
      tipZeigen(bauen(), r.left + Math.min(r.width, 48), r.bottom);
    });
    element.addEventListener('blur', () => {
      if (tipAnker === element) tipVerbergen();
    });
  }
  /** Tooltip-Inhalt: Titel, Zeilen (Wert zuerst, dann Bezeichnung), Textzeilen */
  function tipInhalt({ titel, zeilen = [], texte = [] }) {
    const box = el('div');
    if (titel) box.append(el('div', { class: 'tt-titel' }, titel));
    if (zeilen.length) {
      const g = el('div', { class: 'tt-zeilen' });
      for (const z of zeilen) {
        if (z === '—') {
          g.append(el('i', { class: 'tt-trenner' }));
          continue;
        }
        g.append(
          el('i', { class: 'tt-key', style: z.farbe ? `--c:${z.farbe}` : 'border-color:transparent' }),
          el('span', { class: 'tt-wert' }, z.wert),
          el('span', { class: `tt-label${z.hervor ? ' hervor' : ''}` }, z.label));
      }
      box.append(g);
    }
    for (const t of texte) box.append(el('div', { class: 'tt-text' }, t));
    return box;
  }

  // ===========================================================================
  // 6  Bausteine
  // ===========================================================================
  /** Zahlenwert aus daten.js mit Datenart, Quellennummern und Tooltip */
  function wertElement(x, gKey, kontext) {
    if (!x) return el('span', { class: 'leer' }, '–');
    const g = GROESSEN[gKey];
    const d = Math.max(g.d ?? 1, stellenVon(x.w));
    const zahlText = zahl(x.w, d) + (x.u != null ? ` ± ${zahl(x.u, Math.max(1, stellenVon(x.u)))}` : '');
    const nummern = x.q.map(quellenNr);
    const span = el('span', { class: 'wert', tabindex: '0' },
      el('span', { class: 'zahl' }, zahlText),
      el('i', { class: `art ${x.art}`, 'aria-hidden': 'true' }),
      el('sup', { class: 'zit', 'aria-hidden': 'true' }, nummern.join(',')),
      el('span', { class: 'visuell-versteckt' }, ` ${g.einheit}, ${ART[x.art]}, Quelle ${nummern.join(', ')}`));
    mitTip(span, () => {
      const texte = [el('span', null, el('strong', null, ART[x.art]), `: ${ART_TEXT[x.art]}`)];
      for (const q of x.q) texte.push(`[${quellenNr(q)}] ${D.quellen[q].kurz}`);
      if (x.anm) texte.push(mathe(x.anm));
      for (const q of x.vgl || []) texte.push(`Vergleich: [${quellenNr(q)}] ${D.quellen[q].kurz}`);
      return tipInhalt({
        titel: [mathe(g.sym), ` ${g.name}`, kontext ? `, ${kontext}` : ''],
        zeilen: [{ wert: `${zahlText} ${g.einheit}`, label: '' }],
        texte
      });
    });
    return span;
  }

  /** im Dashboard berechneter Wert */
  function rechenElement(text, titel, texte = []) {
    const span = el('span', { class: 'wert', tabindex: '0' },
      el('span', { class: 'zahl' }, text),
      el('i', { class: 'art rechnung', 'aria-hidden': 'true' }),
      el('span', { class: 'visuell-versteckt' }, ', berechnet'));
    mitTip(span, () => tipInhalt({
      titel,
      zeilen: [{ wert: text, label: '' }],
      texte: [el('span', null, el('strong', null, ART.rechnung), `: ${ART_TEXT.rechnung}`), ...texte.map((t) => (typeof t === 'string' ? mathe(t) : t))]
    }));
    return span;
  }

  function rChip(R_, mitR) {
    const text = mitR ? `R\u00a0=\u00a0${R_}` : R_;
    return R_ === 'H' ? el('span', { class: 'r-chip ohne' }, text) : el('span', { class: 'r-chip' }, text);
  }

  function infoKnopf(text) {
    const b = el('button', { type: 'button', class: 'info-knopf', 'aria-label': `Erklärung: ${ohneMarkup(text)}` }, '?');
    mitTip(b, () => tipInhalt({ texte: [mathe(text)] }));
    return b;
  }

  /** Legende der Datenarten */
  function artLegende(ziel) {
    ziel.replaceChildren(...['mess', 'ausw', 'schaetz', 'rechnung'].map((a) =>
      el('span', null, el('i', { class: `art ${a}`, 'aria-hidden': 'true' }), ART[a])));
  }

  // Strukturformeln: je Ort ein eigenes <img>, das bei neuem Zeichnen wiederverwendet wird.
  // Alle Moleküle sind mit derselben Bindungslänge gezeichnet; die Breite (aus js/strukturen.js)
  // wird je Ort mit einem gemeinsamen Faktor skaliert, damit die Größenverhältnisse stimmen.
  const bildCache = new Map();
  function strukturBild(id, ort, alt) {
    const schluessel = `${id}|${ort}`;
    let img = bildCache.get(schluessel);
    if (!img) {
      const [bb, hh] = (window.STRUKTUREN && window.STRUKTUREN[id]) || [300, 190];
      img = el('img', { class: 'struktur', src: `img/strukturen/${id}.svg`, alt, width: bb, height: hh, decoding: 'async', style: `--b:${bb}` });
      bildCache.set(schluessel, img);
    }
    return img;
  }

  /** Gleichgewichtspfeil (⇌), optional mit Beschriftung */
  function pfeil(mitText) {
    const b = mitText ? 86 : 52;
    const svg = sv('svg', { width: b, height: 22, viewBox: `0 0 ${b} 22`, 'aria-hidden': 'true' },
      sv('path', { d: `M3 8.5H${b - 4}M${b - 4} 8.5L${b - 11} 3.5` }),
      sv('path', { d: `M${b - 3} 13.5H4M4 13.5L11 18.5` }));
    return el('span', { class: 'pfeil', role: 'img', 'aria-label': 'steht im Gleichgewicht mit' },
      mitText ? el('span', null, 'Dehydrierung') : null, svg, mitText ? el('span', null, 'Hydrierung') : null);
  }

  /** Reaktionsgleichung eines Systems mit Strukturformeln */
  function reaktionsZeile(s, ort, mitNamen = true) {
    const fig = (id) => {
      const st = D.stoffe[id];
      return el('figure', null, strukturBild(id, ort, `Strukturformel ${st.name}`), mitNamen ? el('figcaption', null, st.name) : null);
    };
    return el('div', { class: 'reaktion' }, fig(s.diol), pfeil(false), fig(s.lacton), el('span', { class: 'h2' }, '+ 2 H', el('sub', null, '2')));
  }

  function baueSchema() {
    document.getElementById('schema').replaceChildren(
      el('div', { class: 'reaktion' },
        el('figure', null, strukturBild('schema-diol', 'schema', '1,5-Diol mit dem Substituenten R am Kohlenstoff der sekundären OH-Gruppe'), el('figcaption', null, '1,5-Diol')),
        pfeil(true),
        el('figure', null, strukturBild('schema-lacton', 'schema', 'δ-Valerolacton mit dem Substituenten R neben dem Ring-Sauerstoff'), el('figcaption', null, 'δ-Valerolacton')),
        el('span', { class: 'h2' }, '+ 2 H', el('sub', null, '2'))),
      el('figcaption', null, 'Schema der untersuchten Reihe, grün markiert der Substituent R. Er verändert Reaktionsenthalpie, Wärmekapazität und Dampfdruck. Referenz ist ',
        el('span', { class: 'nb' }, '1,4-Butandiol/γ-Butyrolacton'), ' (5-Ring, R\u00a0=\u00a0H).'));
  }

  function bedingungen() {
    const t = [];
    if (zustand.modus === 'umsatz') t.push(`Bei ${zahlKurz(zustand.X * 100)}\u00a0% Umsatz, `);
    else t.push(`Bei ${zahl(zustand.T_C, 0)}\u00a0°C Reaktortemperatur, `);
    t.push(`${zahlKurz(zustand.p_bar)}\u00a0bar und ${zahl(zustand.T0_C, 0)}\u00a0°C Zulauf`);
    if (zustand.eta > 0) t.push(` mit ${zahl(zustand.eta * 100, 0)}\u00a0% Wärmerückgewinnung`);
    return t;
  }
  function bedingungenText() {
    const t = [];
    t.push(zustand.modus === 'umsatz' ? `${zahlKurz(zustand.X * 100)}\u00a0% Zielumsatz` : `Reaktortemperatur ${zahl(zustand.T_C, 0)}\u00a0°C`);
    t.push(`${zahlKurz(zustand.p_bar)}\u00a0bar`);
    t.push(`Zulauf ${zahl(zustand.T0_C, 0)}\u00a0°C`);
    t.push(zustand.eta > 0 ? `${zahl(zustand.eta * 100, 0)}\u00a0% Wärmerückgewinnung` : 'ohne Wärmerückgewinnung');
    return t.join(', ');
  }

  function pufferInhalt(e) {
    if (!e.puffer) return '–';
    if (e.puffer.wert != null) return [el('strong', null, zahl(e.puffer.wert, 1, true)), '\u00a0kJ/mol\u00a0H₂'];
    return e.puffer.grenze === 'unter' ? 'mehr als −30 kJ/mol nötig' : 'über +30 kJ/mol';
  }
  const PUFFER_INFO = 'Um so viel dürfte Δ_{r}H je mol\u00a0H₂ höher liegen, bis der Wärmebedarf dem der Referenz entspricht (negativ: so viel müsste Δ_{r}H sinken). Zeigt, wie robust ein Vorteil gegenüber der Unsicherheit der Reaktionsenthalpie ist.';

  // ===========================================================================
  // 7  Übersicht
  // ===========================================================================
  function ergebnisSatz() {
    const p = document.getElementById('ergebnis');
    const vis = sichtbar().map((s) => R.erg.get(s.id));
    const ref = R.ref;
    const kandidaten = vis.filter((e) => e.sys.id !== REF.id && e.b.ok).sort((a, b) => a.b.q.gesamt - b.b.q.gesamt);
    const teile = [...bedingungen()];
    if (!kandidaten.length) {
      teile.push(' siedet die Reaktormischung aller Systeme. Eine niedrigere Temperatur oder ein höherer Druck ermöglichen den Flüssigphasenbetrieb.');
      p.replaceChildren(...teile);
      return;
    }
    const best = kandidaten[0];
    const q = best.b.q.gesamt;
    const umsatzText = zustand.modus === 'temperatur' ? ` bei ${zahl(best.b.X * 100, 1)}\u00a0% Gleichgewichtsumsatz` : '';
    const refText = ref.b.ok
      ? `${zahl(ref.b.q.gesamt, 1)}\u00a0kJ${zustand.modus === 'temperatur' ? ` bei ${zahl(ref.b.X * 100, 1)}\u00a0% Umsatz` : ''}`
      : null;
    if (ref.b.ok && q >= ref.b.q.gesamt) {
      teile.push(' braucht kein System weniger Wärme als die Referenz BDO/GBL (', refText, ' je mol ', ...H2(), '). Am nächsten kommt ',
        el('strong', null, sysVollNode(best.sys)), ` mit ${zahl(q, 1)}\u00a0kJ${umsatzText} (${zahl((q / ref.b.q.gesamt - 1) * 100, 0, true)}\u00a0%).`);
    } else {
      teile.push(' braucht ', el('strong', null, sysVollNode(best.sys)), ' am wenigsten Wärme: ', el('strong', null, `${zahl(q, 1)}\u00a0kJ`), ' je mol ', ...H2(), umsatzText);
      const heizwert = ` Das entspricht ${zahl(best.b.anteilHeizwert * 100, 0)}\u00a0% des Heizwerts von Wasserstoff.`;
      if (ref.b.ok) teile.push(` – ${zahl((1 - q / ref.b.q.gesamt) * 100, 0)}\u00a0% weniger als die Referenz BDO/GBL (${refText}).`, heizwert);
      else teile.push('.', heizwert, ' Die Referenz BDO/GBL siedet bei dieser Temperatur.');
    }
    const siedend = vis.filter((e) => !e.b.ok && e.sys.id !== REF.id).length;
    if (siedend) {
      const anzahl = siedend === 1 ? 'ein System' : `${siedend} Systeme`;
      teile.push(ref.b.ok ? ` Unter diesen Bedingungen ${siedend === 1 ? 'siedet' : 'sieden'} ${anzahl}.` : ` Außerdem ${siedend === 1 ? 'siedet' : 'sieden'} ${anzahl}.`);
    }
    p.replaceChildren(...teile);
  }

  /** Wärmebedarf je System als gestapelte Balken (HTML) */
  function balken(ziel, gew) {
    const vis = sichtbar().map((s) => R.erg.get(s.id));
    const ok = vis.filter((e) => e.b.ok).sort((a, b) => a.b.q.gesamt - b.b.q.gesamt);
    const nichtOk = vis.filter((e) => !e.b.ok);
    const ref = R.ref;

    const legende = el('div', { class: 'legende' },
      KOMPONENTEN.map((k) => el('span', null, el('i', { class: 'rechteck', style: `--c:${k.farbe}` }), k.name)));
    const flaeche = el('div', { class: 'balken' });
    const raster = el('div', { class: 'b-raster', 'aria-hidden': 'true' });
    flaeche.append(raster);
    ziel.replaceChildren(legende, flaeche);

    const breite = raster.clientWidth || 600;
    const qs = ok.map((e) => e.b.q.gesamt);
    if (ref.b.ok) qs.push(ref.b.q.gesamt);
    const qMax = qs.length ? Math.max(...qs) : 100;
    // Platz für die Wertbeschriftung am Balkenende reservieren
    const achse = schoeneAchse(0, (qMax * breite) / Math.max(breite - 52, 40), breite < 420 ? 4 : 7);
    const pos = (q) => (q / achse.max) * 100;

    for (const t of achse.ticks) if (t > 0) raster.append(el('div', { class: 'b-gitter', style: `left:${pos(t)}%` }));
    if (ref.b.ok) {
      const p = pos(ref.b.q.gesamt);
      raster.append(el('div', { class: `b-ref${p > 62 ? ' links' : ''}`, style: `left:${p}%` },
        el('span', null, `Referenz ${zahl(ref.b.q.gesamt, 1)}`)));
    }

    for (const e of [...ok, ...nichtOk]) {
      const s = e.sys;
      const zeile = el('button', {
        type: 'button', class: 'b-zeile', 'aria-pressed': String(s.id === gew),
        'aria-label': e.b.ok ? `${sysVoll(s)}: ${zahl(e.b.q.gesamt, 1)}\u00a0kJ je mol\u00a0H₂` : `${sysVoll(s)}: siedet`,
        onclick: () => waehle(s.id)
      }, el('span', { class: 'b-name' }, el('strong', null, sysName(s)), el('span', null, kurzNode(s))));
      const spur = el('span', { class: 'b-spur' });
      if (e.b.ok) {
        const teile = KOMPONENTEN.map((k) => ({ k, v: k.wert(e.b) })).filter((t) => (t.v * breite) / achse.max >= 1);
        let x0 = 0;
        teile.forEach((t, i) => {
          const letzte = i === teile.length - 1;
          spur.append(el('span', {
            class: `b-seg${letzte ? ' ende' : ''}`,
            style: `left:${pos(x0)}%;width:calc(${pos(t.v)}% - ${letzte ? 0 : 2}px);background:${t.k.farbe}`
          }));
          x0 += t.v;
        });
        spur.append(el('span', { class: 'b-wert', style: `left:${pos(e.b.q.gesamt)}%` }, zahl(e.b.q.gesamt, 1)));
      } else {
        spur.append(el('span', { class: 'b-hinweis' }, `siedet bei ${zahl(C(e.b.T), 0)}\u00a0°C und ${zahlKurz(zustand.p_bar)}\u00a0bar`));
      }
      zeile.append(spur);
      mitTip(zeile, () => tipSystem(e));
      flaeche.append(zeile);
    }
    ziel.append(
      el('div', { class: 'b-achse', 'aria-hidden': 'true' }, achse.ticks.map((t) => el('span', { style: `left:${pos(t)}%` }, zahl(t, 0)))),
      el('div', { class: 'b-achsentitel' }, 'Wärmebedarf in kJ je mol\u00a0H₂'));
  }

  function tipSystem(e) {
    const s = e.sys;
    if (!e.b.ok) return tipInhalt({ titel: sysVoll(s), texte: [e.b.text] });
    const b = e.b;
    const zeilen = KOMPONENTEN.map((k) => ({ farbe: k.farbe, wert: zahl(k.wert(b), 1), label: k.name }));
    zeilen.push('—', { wert: zahl(b.q.gesamt, 1), label: 'kJ je mol\u00a0H₂ gesamt', hervor: true });
    const texte = [];
    if (s.id !== REF.id && e.relRef != null) texte.push(`${zahl(e.relRef * 100, 1, true)}\u00a0% gegenüber der Referenz`);
    texte.push(zustand.modus === 'umsatz'
      ? `Reaktortemperatur ${zahl(C(b.T), 0)}\u00a0°C bei ${zahlKurz(b.X * 100)}\u00a0% Umsatz`
      : `Gleichgewichtsumsatz ${zahl(b.X * 100, 1)}\u00a0% bei ${zahl(C(b.T), 0)}\u00a0°C`);
    if (b.q.schmelzen > 0) texte.push(`Aufheizen enthält ${zahl(b.q.schmelzen, 1)}\u00a0kJ Schmelzwärme.`);
    for (const t of b.warnungen) texte.push(t);
    return tipInhalt({ titel: sysVoll(s), zeilen, texte });
  }

  function verlaufLegende(gew) {
    const s = D.systeme.find((x) => x.id === gew);
    document.getElementById('verlauf-legende').replaceChildren(el('div', { class: 'legende' },
      el('span', null, el('i', { class: 'linie', style: '--c:var(--marker-tief)' }), `${sysName(s)} (ausgewählt)`),
      gew !== REF.id ? el('span', null, el('i', { class: 'linie', style: '--c:var(--tinte-2)' }), 'Referenz BDO/GBL') : null,
      el('span', null, el('i', { class: 'linie duenn', style: '--c:var(--tinte-3)' }), 'übrige Systeme')));
  }

  /** Verlauf einer Größe über dem Zielumsatz (SVG, Hervorhebung des ausgewählten Systems) */
  function verlauf(ziel, gew) {
    const g = VERLAUF[zustand.groesse];
    const vis = sichtbar();
    const W = Math.max(320, Math.round(ziel.clientWidth || 640));
    const H = W < 520 ? 260 : 300;
    const m = { l: 46, r: 78, o: 28, u: 42 };
    const serien = vis.map((s) => ({
      s,
      pk: R.erg.get(s.id).scan
        .map((p) => ({ X: p.X, y: g.wert(p.b) }))
        .filter((p) => Number.isFinite(p.y) && (!g.log || p.y > 0))
    }));
    const alle = serien.flatMap((se) => se.pk.map((p) => p.y));
    if (!alle.length) {
      ziel.replaceChildren(el('p', { class: 'neben' }, 'Für diese Bedingungen gibt es keine Werte.'));
      return;
    }
    const xS = (X) => m.l + ((X - 0.5) / 0.5) * (W - m.l - m.r);
    let yS;
    let yTicks;
    let yFmt;
    if (g.log) {
      const lo = Math.floor(Math.log10(Math.min(...alle)));
      let hi = Math.ceil(Math.log10(Math.max(...alle)));
      if (hi === lo) hi = lo + 1;
      yTicks = [];
      for (let k = lo; k <= hi; k++) yTicks.push(10 ** k);
      yS = (y) => H - m.u - ((Math.log10(y) - lo) / (hi - lo)) * (H - m.o - m.u);
      yFmt = (y) => zahl(y, Math.max(0, -Math.round(Math.log10(y))));
    } else {
      const a = schoeneAchse(Math.min(...alle), Math.max(...alle), 5);
      yTicks = a.ticks;
      yS = (y) => H - m.u - ((y - a.min) / (a.max - a.min)) * (H - m.o - m.u);
      yFmt = (y) => zahl(y, a.schritt < 1 ? 1 : 0);
    }

    const svg = sv('svg', {
      viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', tabindex: '0',
      'aria-label': `${g.titel} über dem Zielumsatz für ${vis.length} Systeme. Mit den Pfeiltasten lassen sich die Werte einzelner Umsätze abrufen.`
    });
    for (const t of yTicks) {
      const y = yS(t);
      svg.append(
        sv('line', { class: 'gitter', x1: m.l, x2: W - m.r + 6, y1: y, y2: y }),
        sv('text', { class: 'ax-text', x: m.l - 8, y: y + 4, 'text-anchor': 'end' }, yFmt(t)));
    }
    svg.append(
      sv('text', { class: 'ax-titel', x: 0, y: 12 }, `${g.titel} in ${g.einheit}${g.log ? ' (logarithmisch)' : ''}`),
      sv('line', { class: 'ax-linie', x1: m.l, x2: W - m.r + 6, y1: H - m.u, y2: H - m.u }));
    for (const t of [0.5, 0.6, 0.7, 0.8, 0.9, 1.0]) {
      svg.append(sv('text', { class: 'ax-text', x: xS(t), y: H - m.u + 18, 'text-anchor': 'middle' }, zahl(t * 100, 0)));
    }
    svg.append(sv('text', { class: 'ax-titel', x: m.l + (W - m.l - m.r) / 2, y: H - 4, 'text-anchor': 'middle' }, 'Zielumsatz X in %'));

    const pfad = (pk) => pk.map((p, i) => `${i ? 'L' : 'M'}${xS(p.X).toFixed(1)},${yS(p.y).toFixed(1)}`).join('');
    const rang = (s) => (s.id === gew ? 2 : s.id === REF.id ? 1 : 0);
    for (const se of [...serien].sort((a, b) => rang(a.s) - rang(b.s))) {
      if (!se.pk.length) continue;
      const klasse = se.s.id === gew ? 'l-wahl' : se.s.id === REF.id ? 'l-ref' : 'l-andere';
      svg.append(sv('path', { class: klasse, d: pfad(se.pk) }));
    }

    // Beschriftung am Linienende: Referenz und ausgewähltes System
    const enden = [];
    for (const id of gew === REF.id ? [REF.id] : [REF.id, gew]) {
      const se = serien.find((x) => x.s.id === id);
      if (!se || !se.pk.length) continue;
      const p = se.pk[se.pk.length - 1];
      enden.push({ id, x: xS(p.X), y: yS(p.y), text: id === REF.id ? 'Referenz' : se.s.nr });
    }
    if (enden.length === 2 && Math.abs(enden[0].y - enden[1].y) < 15) {
      const mitte = (enden[0].y + enden[1].y) / 2;
      const [oben, unten] = enden[0].y <= enden[1].y ? enden : [enden[1], enden[0]];
      oben.ty = mitte - 8;
      unten.ty = mitte + 8;
    }
    for (const e of enden) {
      const ty = e.ty ?? e.y;
      if (e.ty != null) svg.append(sv('line', { class: 'l-leit', x1: e.x + 3, y1: e.y, x2: e.x + 11, y2: ty }));
      svg.append(sv('text', { class: `end-text${e.id === REF.id ? ' neben' : ''}`, x: e.x + 13, y: ty + 4 }, e.text));
    }

    // aktueller Betriebspunkt
    for (const id of gew === REF.id ? [REF.id] : [REF.id, gew]) {
      const e = R.erg.get(id);
      if (!e.b.ok || e.b.X < 0.5) continue;
      const y = g.wert(e.b);
      if (!Number.isFinite(y) || (g.log && y <= 0)) continue;
      svg.append(sv('circle', { class: `punkt ${id === gew ? 'wahl' : 'ref'}`, cx: xS(Math.min(e.b.X, 0.995)), cy: yS(y), r: id === gew ? 5 : 4 }));
    }

    // Fadenkreuz: rastet auf dem nächsten berechneten Umsatz ein, Tooltip mit allen Systemen
    const kreuz = sv('line', { class: 'kreuz', y1: m.o - 8, y2: H - m.u, visibility: 'hidden' });
    const fang = sv('rect', { class: 'fang', x: m.l - 6, y: m.o - 8, width: W - m.l - m.r + 12, height: H - m.o - m.u + 8 });
    svg.append(kreuz, fang);
    let index = X_SCAN.length - 1;
    const zeige = (i, cx, cy) => {
      index = i;
      const X = X_SCAN[i];
      kreuz.setAttribute('x1', xS(X));
      kreuz.setAttribute('x2', xS(X));
      kreuz.setAttribute('visibility', 'visible');
      const zeilen = serien
        .map((se) => ({ se, p: se.pk.find((q) => q.X === X) }))
        .filter((z) => z.p)
        .sort((a, b) => a.p.y - b.p.y)
        .map(({ se, p }) => ({
          wert: g.fmt(p.y),
          label: `${sysName(se.s)} ${se.s.kurz}`,
          farbe: se.s.id === gew ? 'var(--marker-tief)' : se.s.id === REF.id ? 'var(--tinte-2)' : 'var(--tinte-3)',
          hervor: se.s.id === gew
        }));
      tipAnker = svg;
      tipZeigen(tipInhalt({ titel: `X = ${zahlKurz(X * 100)}\u00a0%, ${g.titel} in ${g.einheit}`, zeilen }), cx, cy);
    };
    const verberge = () => {
      kreuz.setAttribute('visibility', 'hidden');
      tipVerbergen();
    };
    fang.addEventListener('pointermove', (ev) => {
      const r = svg.getBoundingClientRect();
      const sx = (ev.clientX - r.left) * (W / r.width);
      let best = 0;
      X_SCAN.forEach((X, i) => {
        if (Math.abs(xS(X) - sx) < Math.abs(xS(X_SCAN[best]) - sx)) best = i;
      });
      zeige(best, ev.clientX, ev.clientY);
    });
    fang.addEventListener('pointerleave', verberge);
    const amKreuz = () => {
      const r = svg.getBoundingClientRect();
      return [r.left + (xS(X_SCAN[index]) * r.width) / W, r.top + (m.o * r.height) / H];
    };
    svg.addEventListener('focus', () => zeige(index, ...amKreuz()));
    svg.addEventListener('blur', verberge);
    svg.addEventListener('keydown', (ev) => {
      if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') {
        ev.preventDefault();
        const neu = begrenze(index + (ev.key === 'ArrowLeft' ? -1 : 1), [0, X_SCAN.length - 1]);
        zeige(neu, ...amKreuz().map((v, i) => (i === 0 ? v + ((xS(X_SCAN[neu]) - xS(X_SCAN[index])) * svg.getBoundingClientRect().width) / W : v)));
      } else if (ev.key === 'Escape') verberge();
    });
    ziel.replaceChildren(svg);
  }

  /** Tabellenansicht des Verlaufs (wird nur bei geöffnetem Aufklapper gebaut) */
  function verlaufTabelle(gew) {
    const det = document.getElementById('verlauf-tabelle');
    const box = det.querySelector('.tabelle-rahmen');
    if (!det.open) {
      box.replaceChildren();
      return;
    }
    const g = VERLAUF[zustand.groesse];
    const vis = sichtbar();
    const werte = new Map(vis.map((s) => [s.id, new Map(R.erg.get(s.id).scan.map((p) => [p.X, g.wert(p.b)]))]));
    box.replaceChildren(el('table', { class: 'daten' },
      el('caption', { class: 'visuell-versteckt' }, `${g.titel} in ${g.einheit} über dem Zielumsatz`),
      el('thead', null, el('tr', null, el('th', { scope: 'col' }, 'X in %'),
        vis.map((s) => el('th', { scope: 'col', class: s.id === gew ? 'gewaehlt' : null }, sysName(s))))),
      el('tbody', null, X_SCAN.map((X) => el('tr', null,
        el('th', { scope: 'row', class: 'n' }, zahlKurz(X * 100)),
        vis.map((s) => el('td', { class: 'n' }, g.fmt(werte.get(s.id).get(X)))))))));
  }

  /** Kurzprofil des ausgewählten Systems */
  function profil(gew) {
    const ziel = document.getElementById('profil');
    const e = R.erg.get(gew);
    const s = e.sys;
    const auswahl = el('select', { 'aria-label': 'System auswählen', onchange: (ev) => waehle(ev.target.value) },
      sichtbar().map((x) => el('option', { value: x.id, selected: x.id === gew }, `${sysName(x)}: ${x.kurz}`)));
    const kenn = [];
    const zeile = (dt, ...dd) => kenn.push(el('dt', null, dt), el('dd', null, ...dd));
    if (e.b.ok) {
      zeile('Wärmebedarf', el('strong', null, zahl(e.b.q.gesamt, 1)), '\u00a0kJ/mol\u00a0H₂',
        s.id !== REF.id && e.relRef != null ? el('span', { class: 'neben' }, ` (${zahl(e.relRef * 100, 1, true)}\u00a0%)`) : null);
      zeile('Anteil am Heizwert', el('strong', null, zahl(e.b.anteilHeizwert * 100, 1)), '\u00a0%');
      zeile('Spezifisch', el('strong', null, zahl(e.b.kWhJeKg, 2)), '\u00a0kWh/kg\u00a0H₂');
      if (zustand.modus === 'umsatz') zeile('Reaktortemperatur', el('strong', null, zahl(C(e.b.T), 0)), '\u00a0°C');
      else zeile('Gleichgewichtsumsatz', el('strong', null, zahl(e.b.X * 100, 1)), '\u00a0%');
      zeile('Dampf im H₂-Strom', el('strong', null, zahl(e.b.kgDampfJeKgH2, 2)), '\u00a0kg/kg\u00a0H₂');
    } else {
      zeile('Betrieb', 'siedet unter diesen Bedingungen');
    }
    zeile(mathe('Reaktionsenthalpie Δ_{r}H°(l)'), el('strong', null, zahl(w(s.dRH_proH2), 1)), '\u00a0kJ/mol\u00a0H₂');
    zeile(mathe('Gleichgewichtstemperatur T_{eq}'), el('strong', null, zahl(C(e.Teq), 0)), '\u00a0°C', el('span', { class: 'neben' }, ` (${zahl(e.Teq, 0)}\u00a0K)`));
    zeile('H₂-Kapazität', el('strong', null, zahl(e.kap, 2)), '\u00a0Gew.-%');
    if (s.id !== REF.id) zeile([mathe('Δ_{r}H-Puffer'), infoKnopf(PUFFER_INFO)], pufferInhalt(e));
    ziel.replaceChildren(
      el('div', { class: 'tafel-kopf' }, el('h2', { id: 't-profil' }, 'Ausgewähltes System'), auswahl),
      reaktionsZeile(s, 'profil'),
      el('dl', { class: 'kennwerte' }, kenn),
      el('a', { class: 'mehr', href: adresse('kandidaten', s.id), 'data-nav': `kandidaten/${s.id}` }, 'Datenblatt öffnen'));
  }

  const GRUPPEN_VERGLEICH = ['Gleichgewicht', 'Wärmebedarf in kJ je mol\u00a0H₂', 'Kennzahlen'];
  function spaltenVergleich() {
    const umsatz = zustand.modus === 'umsatz';
    const ok = (f) => (e) => (e.b.ok ? f(e) : null);
    return [
      { id: 'Teq', gruppe: 0, titel: 'T_{eq}', einheit: '°C', wert: (e) => C(e.Teq), d: 0,
        info: 'Gleichgewichtstemperatur Δ_{r}H°/Δ_{r}S°, bei der K = 1 ist.' },
      umsatz
        ? { id: 'TR', gruppe: 0, titel: 'T_{R}', einheit: '°C', wert: ok((e) => C(e.b.T)), d: 0, siedet: true,
          info: 'Reaktortemperatur, bei der das Gleichgewicht den Zielumsatz erreicht.' }
        : { id: 'X', gruppe: 0, titel: 'X', einheit: '%', wert: ok((e) => e.b.X * 100), d: 1, siedet: true,
          info: 'Gleichgewichtsumsatz bei der eingestellten Reaktortemperatur.' },
      { id: 'qR', gruppe: 1, titel: 'Reaktion', wert: ok((e) => KOMPONENTEN[0].wert(e.b)), d: 1,
        info: 'Reaktionsenthalpie Δ_{r}H°(l) je mol H₂ (Literatur, 298 K).' },
      { id: 'qA', gruppe: 1, titel: 'Aufheizen', wert: ok((e) => KOMPONENTEN[1].wert(e.b)), d: 1 },
      { id: 'qV', gruppe: 1, titel: 'Verdampfung', wert: ok((e) => KOMPONENTEN[2].wert(e.b)), d: 1 },
      { id: 'q', gruppe: 1, titel: 'Gesamt', wert: ok((e) => e.b.q.gesamt), d: 1, fett: true },
      { id: 'rel', gruppe: 1, titel: 'zur Referenz', einheit: '%', wert: (e) => (e.relRef != null ? e.relRef * 100 : null), d: 1, vz: true },
      { id: 'hu', gruppe: 2, titel: 'Heizwert', einheit: '%', wert: ok((e) => e.b.anteilHeizwert * 100), d: 1,
        info: 'Wärmebedarf bezogen auf den unteren Heizwert von H₂ (241,8 kJ/mol).' },
      { id: 'dampf', gruppe: 2, titel: 'Dampf', einheit: 'kg/kg\u00a0H₂', wert: ok((e) => e.b.kgDampfJeKgH2), d: 2,
        info: 'Masse an Diol und Lacton, die gesättigt mit 1 kg H₂ den Reaktor verlässt und kondensiert werden muss.' },
      { id: 'kap', gruppe: 2, titel: 'H₂-Kapazität', einheit: 'Gew.-%', wert: (e) => e.kap, d: 2,
        info: 'Freisetzbarer Wasserstoff bezogen auf das Diol.' },
      { id: 'puffer', gruppe: 2, titel: 'Δ_{r}H-Puffer', einheit: 'kJ/mol\u00a0H₂', wert: (e) => (e.puffer && e.puffer.wert != null ? e.puffer.wert : null), d: 1, vz: true,
        info: PUFFER_INFO }
    ];
  }

  function sortiere(id) {
    const s = zustand.sortierung;
    if (s.spalte === id) s.richtung = -s.richtung;
    else {
      s.spalte = id;
      s.richtung = 1;
    }
    vergleich(gewaehltId());
    const knopf = document.querySelector(`#vergleich [data-sortieren="${id}"]`);
    if (knopf) knopf.focus();
  }

  function vergleich(gew) {
    const t = document.getElementById('vergleich');
    const spalten = spaltenVergleich();
    const vis = sichtbar().map((s) => R.erg.get(s.id));
    const { spalte, richtung } = zustand.sortierung;
    const def = spalten.find((s) => s.id === spalte);
    const schluessel = def ? def.wert : (e) => D.systeme.indexOf(e.sys);
    vis.sort((a, b) => {
      const x = schluessel(a);
      const y = schluessel(b);
      if (x == null && y == null) return 0;
      if (x == null) return 1;
      if (y == null) return -1;
      return (x - y) * richtung;
    });
    const ariaSort = (id) => (spalte === id ? (richtung > 0 ? 'ascending' : 'descending') : null);
    const sortKnopf = (id, inhalt) => el('button', { type: 'button', class: 'sortieren', 'data-sortieren': id, onclick: () => sortiere(id) }, inhalt);
    const kopf1 = el('tr', { class: 'gruppen' },
      el('th', { rowspan: 2, scope: 'col', class: 'links', 'aria-sort': ariaSort('sys') }, sortKnopf('sys', 'System')),
      el('th', { rowspan: 2, scope: 'col', class: 'links' }, 'R'),
      GRUPPEN_VERGLEICH.map((g, i) => el('th', { colspan: spalten.filter((s) => s.gruppe === i).length, scope: 'colgroup' }, g)));
    const kopf2 = el('tr', null, spalten.map((s) => el('th', { scope: 'col', 'aria-sort': ariaSort(s.id) },
      el('span', { class: 'kopfzeile' }, sortKnopf(s.id, mathe(s.titel)), s.info ? infoKnopf(s.info) : null),
      el('span', { class: 'einheit' }, s.einheit || '\u00a0'))));
    const zeilen = vis.map((e) => {
      const s = e.sys;
      const klassen = [s.id === REF.id ? 'ref' : '', s.id === gew ? 'gewaehlt' : ''].filter(Boolean).join(' ');
      return el('tr', { class: klassen || null },
        el('th', { scope: 'row', class: 'links' },
          el('button', { type: 'button', class: 'sys-knopf', 'aria-pressed': String(s.id === gew), onclick: () => waehle(s.id) },
            el('strong', null, sysName(s)), el('span', null, kurzNode(s)))),
        el('td', { class: 'links' }, rChip(s.R)),
        spalten.map((sp) => {
          const v = sp.wert(e);
          const text = v == null ? (sp.siedet && !e.b.ok ? 'siedet' : '–') : zahl(v, sp.d, sp.vz);
          return el('td', { class: `n${sp.fett ? ' fett' : ''}` }, text);
        }));
    });
    t.replaceChildren(
      el('caption', { class: 'visuell-versteckt' }, `Vergleich der Systeme: ${bedingungenText()}`),
      el('thead', null, kopf1, kopf2),
      el('tbody', null, zeilen));
  }

  function zeichneUebersicht() {
    const gew = gewaehltId();
    ergebnisSatz();
    document.getElementById('balken-unterzeile').textContent = `${bedingungenText()}; sortiert nach dem Gesamtbedarf`;
    balken(document.getElementById('balken'), gew);
    for (const b of document.querySelectorAll('#verlauf-groesse button')) b.setAttribute('aria-pressed', String(b.dataset.groesse === zustand.groesse));
    verlaufLegende(gew);
    verlauf(document.getElementById('verlauf'), gew);
    verlaufTabelle(gew);
    profil(gew);
    vergleich(gew);
  }

  // ===========================================================================
  // 8  Kandidaten
  // ===========================================================================
  const kRefs = new Map(); // System-ID → Elemente, die sich mit den Parametern ändern
  let kandidatenGebaut = false;

  function baueKandidaten() {
    const wurzel = document.getElementById('kandidaten-liste');
    const refH = zahl(w(REF.dRH_proH2), 1);
    const gruppen = [
      { id: 'basis', titel: 'Referenz und Stammsystem',
        text: 'Die Referenz 1,4-Butandiol/γ-Butyrolacton (5-Ring) und das unsubstituierte Stammsystem der Reihe, 1,5-Pentandiol/δ-Valerolacton (6-Ring).',
        filter: (s) => s.gruppe === 'referenz' || s.gruppe === 'vergleich' },
      { id: 'shortlist', titel: 'Shortlist',
        text: `R-substituierte Systeme aus Siewert et al. (Energy & Fuels 2026) mit einer Reaktionsenthalpie unter der Referenz: Δ_{r}H°(l) < ${refH}\u00a0kJ/mol\u00a0H₂.`,
        filter: (s) => s.gruppe === 'shortlist' },
      { id: 'weitere', titel: 'Weitere Systeme',
        text: `Ebenfalls in Siewert et al. untersucht, mit einer Reaktionsenthalpie über ${refH}\u00a0kJ/mol\u00a0H₂.`,
        filter: (s) => s.gruppe === 'weitere' }
    ];
    for (const g of gruppen) {
      const liste = el('div', { class: 'k-liste' }, D.systeme.filter(g.filter).map(kandidatZeile));
      wurzel.append(el('section', { class: 'k-gruppe', 'data-gruppe': g.id, 'aria-label': g.titel }, el('h3', null, g.titel), el('p', null, mathe(g.text)), liste));
    }
    const weitere = D.systeme.filter((s) => s.gruppe === 'weitere').map((s) => s.nr);
    wurzel.append(el('p', { class: 'ausgeblendet', id: 'k-ausgeblendet' },
      `Ausgeblendet: ${aufzaehlung(weitere)} mit einer Reaktionsenthalpie über der Referenz. `,
      el('button', { type: 'button', class: 'link-knopf', onclick: () => setzeParameter({ auswahl: 'alle' }) }, 'Alle Systeme anzeigen')));
  }

  function kandidatZeile(s) {
    const Dd = D.stoffe[s.diol];
    const zQ = el('strong');
    const zT = el('span');
    const zTlabel = el('dt');
    const det = el('details', { class: 'k-system', id: `sys-${s.id}` });
    det.append(el('summary', null,
      el('div', { class: 'k-id' }, el('strong', null, s.id === REF.id ? 'Ref.' : s.nr), rChip(s.R, true)),
      reaktionsZeile(s, 'kandidat'),
      el('dl', { class: 'k-zahlen' },
        el('dt', null, mathe('Δ_{r}H°(l)')), el('dd', null, `${zahl(w(s.dRH_proH2), 1)}\u00a0kJ/mol\u00a0H₂`),
        el('dt', null, mathe('T_{eq}')), el('dd', null, `${zahl(C(E.gleichgewichtstemperatur(s)), 0)}\u00a0°C`),
        zTlabel, el('dd', null, zT),
        el('dt', null, 'Wärmebedarf'), el('dd', null, zQ, '\u00a0kJ/mol\u00a0H₂'),
        el('dt', null, 'H₂-Kapazität'), el('dd', null, `${zahl(E.h2Kapazitaet(Dd, K.atommassen), 2)}\u00a0Gew.-%`)),
      el('i', { class: 'chevron', 'aria-hidden': 'true' })));
    const ref = { det, zQ, zT, zTlabel, energie: null };
    det.addEventListener('toggle', () => {
      if (det.open) {
        if (!ref.energie) {
          det.append(datenblatt(s, ref));
          aktualisiereKandidat(s.id, ref);
        }
        if (zustand.ansicht === 'kandidaten' && zustand.ziel !== s.id) {
          zustand.ziel = s.id;
          schreibeAdresse();
        }
      } else if (zustand.ziel === s.id) {
        zustand.ziel = null;
        schreibeAdresse();
      }
    });
    kRefs.set(s.id, ref);
    return det;
  }

  function aktualisiereKandidat(id, ref) {
    const e = R.erg.get(id);
    if (zustand.modus === 'umsatz') {
      ref.zTlabel.textContent = 'Reaktortemperatur';
      ref.zT.textContent = e.b.ok ? `${zahl(C(e.b.T), 0)}\u00a0°C` : '–';
    } else {
      ref.zTlabel.textContent = 'Umsatz';
      ref.zT.textContent = e.b.ok ? `${zahl(e.b.X * 100, 1)}\u00a0%` : 'siedet';
    }
    ref.zQ.textContent = e.b.ok ? zahl(e.b.q.gesamt, 1) : '–';
    if (ref.energie) ref.energie.replaceChildren(energieBlock(e));
  }

  function stoffSteckbrief(st, rolle) {
    return el('dl', { class: 'k-namen' },
      el('dt', null, rolle), el('dd', null, el('strong', null, st.name), ` (${st.kurzname})`),
      el('dt', null, 'IUPAC'), el('dd', null, st.iupac),
      el('dt', null, 'CAS-Nr.'), el('dd', null, st.cas),
      el('dt', null, 'Formel'), el('dd', null, summenformel(st.formel), `, ${zahl(E.molmasse(st.formel, K.atommassen), 2)}\u00a0g/mol`));
  }

  function reaktionsTabelle(s) {
    const Teq = E.gleichgewichtstemperatur(s);
    const zeilen = [
      [GROESSEN.dRH_proH2, wertElement(s.dRH_proH2, 'dRH_proH2', s.kurz)],
      [GROESSEN.dRS, wertElement(s.dRS, 'dRS', s.kurz)],
      [{ sym: 'T_{eq}', name: 'berechnet', einheit: 'K' },
        rechenElement(`${zahl(Teq, 0)}\u00a0K (${zahl(C(Teq), 0)}\u00a0°C)`, mathe('Gleichgewichtstemperatur T_{eq}'), ['T_{eq} = Δ_{r}H°/Δ_{r}S° (Gl. 8)'])]
    ];
    if (s.Teq_lit) zeilen.push([{ ...GROESSEN.Teq_lit, name: 'laut Literatur' }, wertElement(s.Teq_lit, 'Teq_lit', s.kurz)]);
    if (s.dRH_g_proH2) zeilen.push([GROESSEN.dRH_g_proH2, wertElement(s.dRH_g_proH2, 'dRH_g_proH2', s.kurz)]);
    if (s.Teq_g_lit) zeilen.push([{ ...GROESSEN.Teq_g_lit, name: 'Gasphase, Literatur' }, wertElement(s.Teq_g_lit, 'Teq_g_lit', s.kurz)]);
    return el('div', { class: 'tabelle-rahmen' }, el('table', { class: 'daten' },
      el('tbody', null, zeilen.map(([g, wertEl]) => el('tr', null,
        el('th', { scope: 'row' }, mathe(g.sym), el('span', { class: 'einheit' }, g.name)),
        el('td', { class: 'n' }, wertEl),
        el('td', { class: 'neben' }, g.einheit))))));
  }

  function stoffVergleichstabelle(Dd, Ld) {
    const keys = ['dfH_l', 'S_l', 'cp_l', 'cp_g', 'dvapH', 'dvapS', 'dcp', 'Tm', 'dfusH', 'Tb'].filter((k) => Dd[k] || Ld[k]);
    const zeilen = keys.map((k) => el('tr', null,
      el('th', { scope: 'row' }, mathe(GROESSEN[k].sym), el('span', { class: 'einheit' }, GROESSEN[k].einheit)),
      el('td', { class: 'n' }, wertElement(Dd[k], k, Dd.name)),
      el('td', { class: 'n' }, wertElement(Ld[k], k, Ld.name))));
    const tb = (st) => E.siedetemperatur(st, 101325);
    zeilen.push(el('tr', null,
      el('th', { scope: 'row' }, mathe('T_{b} bei 101,3 kPa'), el('span', { class: 'einheit' }, 'K, berechnet')),
      el('td', { class: 'n' }, siedeElement(Dd, tb(Dd))),
      el('td', { class: 'n' }, siedeElement(Ld, tb(Ld)))));
    zeilen.push(el('tr', null,
      el('th', { scope: 'row' }, mathe('p^{s} bei 150 °C'), el('span', { class: 'einheit' }, 'kPa, berechnet')),
      el('td', { class: 'n' }, dampfdruckElement(Dd)),
      el('td', { class: 'n' }, dampfdruckElement(Ld))));
    return el('div', { class: 'tabelle-rahmen' }, el('table', { class: 'daten' },
      el('thead', null, el('tr', null,
        el('th', { scope: 'col', class: 'links' }, 'Größe'),
        el('th', { scope: 'col' }, 'Diol', el('span', { class: 'einheit' }, Dd.kurzname)),
        el('th', { scope: 'col' }, 'Lacton', el('span', { class: 'einheit' }, Ld.kurzname)))),
      el('tbody', null, zeilen)));
  }

  function siedeElement(st, Tb) {
    const texte = ['Gl. (9)–(11) mit Δ_{vap}H°, Δ_{vap}S° und Δ_{l}^{g}c_{p}'];
    if (st.Tb) texte.push(`gemessen: ${zahl(st.Tb.w, 1)}\u00a0K [${st.Tb.q.map(quellenNr).join(', ')}]`);
    return rechenElement(zahl(Tb, 1), [mathe('Normalsiedetemperatur T_{b}'), `, ${st.name}`], texte);
  }
  function dampfdruckElement(st) {
    const p = E.dampfdruck(st, 423.15) / 1000;
    return rechenElement(zahl(p, p < 1 ? 3 : p < 10 ? 2 : 1), [mathe('Dampfdruck p^{s} bei 150 °C'), `, ${st.name}`],
      ['Gl. (9)–(11); Vergleichsgröße für die Flüchtigkeit im Prozessbereich']);
  }

  function energieBlock(e) {
    if (!e.b.ok) return el('p', { class: 'neben' }, e.b.text);
    const b = e.b;
    const ref = R.ref;
    const skala = Math.max(b.q.gesamt, ref.b.ok ? ref.b.q.gesamt : 0);
    const balkenZeile = (bb, titel) => el('div', { style: 'display:grid;grid-template-columns:72px minmax(0,1fr);gap:8px;align-items:center;font-size:13px' },
      el('span', { class: 'neben' }, titel),
      el('div', { class: 'segmentbalken', style: `width:${(bb.q.gesamt / skala) * 100}%`, role: 'img', 'aria-label': `${titel}: ${zahl(bb.q.gesamt, 1)}\u00a0kJ je mol\u00a0H₂` },
        KOMPONENTEN.map((k) => ({ k, v: k.wert(bb) })).filter((t) => t.v > 0.05).map((t) => el('i', { style: `--c:${t.k.farbe};flex:${t.v} 1 0` }))));
    const dl = [];
    for (const k of KOMPONENTEN) {
      dl.push(el('dt', null, el('i', { class: 'tt-key', style: `--c:${k.farbe};display:inline-block;vertical-align:middle;margin-right:6px` }), k.name),
        el('dd', null, el('strong', null, zahl(k.wert(b), 1)), '\u00a0kJ/mol\u00a0H₂'));
    }
    dl.push(el('dt', null, 'Gesamt'), el('dd', null, el('strong', null, zahl(b.q.gesamt, 1)), '\u00a0kJ/mol\u00a0H₂',
      e.sys.id !== REF.id && e.relRef != null ? el('span', { class: 'neben' }, ` (${zahl(e.relRef * 100, 1, true)}\u00a0%)`) : null));
    dl.push(zustand.modus === 'umsatz'
      ? [el('dt', null, 'Reaktortemperatur'), el('dd', null, el('strong', null, zahl(C(b.T), 0)), '\u00a0°C')]
      : [el('dt', null, 'Gleichgewichtsumsatz'), el('dd', null, el('strong', null, zahl(b.X * 100, 1)), '\u00a0%')]);
    dl.push(el('dt', null, 'Dampf im H₂-Strom'), el('dd', null, el('strong', null, zahl(b.kgDampfJeKgH2, 2)), '\u00a0kg/kg\u00a0H₂'));
    if (e.sys.id !== REF.id) dl.push(el('dt', null, mathe('Δ_{r}H-Puffer'), infoKnopf(PUFFER_INFO)), el('dd', null, pufferInhalt(e)));
    return el('div', null,
      el('p', { class: 'neben', style: 'font-size:13px;margin:0 0 6px' }, bedingungenText()),
      balkenZeile(b, sysName(e.sys)),
      ref.b.ok && e.sys.id !== REF.id ? balkenZeile(ref.b, 'Referenz') : null,
      el('dl', { class: 'kennwerte', style: 'margin-top:10px' }, dl),
      b.warnungen.length ? el('ul', { class: 'k-bemerkungen neben', style: 'margin-top:8px' }, b.warnungen.map((t) => el('li', null, t))) : null);
  }

  function datenblatt(s, ref) {
    ref.energie = el('div');
    const links = el('div', null,
      el('h4', null, 'Stoffe'),
      stoffSteckbrief(D.stoffe[s.diol], 'Diol'),
      stoffSteckbrief(D.stoffe[s.lacton], 'Lacton'),
      el('h4', null, 'Reaktion'),
      reaktionsTabelle(s),
      el('h4', { style: 'margin-top:16px' }, 'Wärmebedarf bei den eingestellten Bedingungen'),
      ref.energie);
    const rechts = el('div', null, el('h4', null, 'Stoffdaten der Reaktionspartner'), stoffVergleichstabelle(D.stoffe[s.diol], D.stoffe[s.lacton]));
    const bem = el('div', { class: 'k-voll' }, el('h4', null, 'Bemerkungen'),
      el('ul', { class: 'k-bemerkungen' }, s.bemerkungen.map((b) => el('li', null, mathe(b)))));
    return el('div', { class: 'k-blatt' }, links, rechts, bem);
  }

  function zeichneKandidaten() {
    if (!kandidatenGebaut) {
      baueKandidaten();
      kandidatenGebaut = true;
    }
    const alle = zustand.auswahl === 'alle';
    document.querySelector('[data-gruppe="weitere"]').hidden = !alle;
    document.getElementById('k-ausgeblendet').hidden = alle;
    for (const [id, ref] of kRefs) aktualisiereKandidat(id, ref);
  }

  // ===========================================================================
  // 9  Stoffdaten
  // ===========================================================================
  let stoffdatenGebaut = false;
  const DAMPF_STOFFE = [...new Set(D.messdaten.map((m) => m.stoff))];
  const FORMEN = ['kreis', 'quadrat', 'dreieck', 'raute'];

  function baueStoffdaten() {
    artLegende(document.getElementById('arten-legende'));
    const t = document.getElementById('stofftabelle');
    const spalten = ['dfH_l', 'S_l', 'cp_l', 'dvapH', 'dvapS', 'dcp'];
    const kopf = el('tr', null,
      el('th', { scope: 'col', class: 'links' }, 'Stoff'),
      el('th', { scope: 'col' }, el('i', null, 'M'), el('span', { class: 'einheit' }, 'g/mol')),
      spalten.map((k) => el('th', { scope: 'col' }, mathe(GROESSEN[k].sym), el('span', { class: 'einheit' }, GROESSEN[k].einheit))),
      el('th', { scope: 'col' }, mathe('T_{b}'), el('span', { class: 'einheit' }, 'K, berechnet')),
      el('th', { scope: 'col' }, mathe('p^{s}(150 °C)'), el('span', { class: 'einheit' }, 'kPa, berechnet')),
      el('th', { scope: 'col' }, mathe('T_{m}'), el('span', { class: 'einheit' }, 'K')));
    const body = el('tbody');
    for (const [typ, titel] of [['diol', 'Diole'], ['lacton', 'Lactone']]) {
      body.append(el('tr', { class: 'zwischen' }, el('th', { colspan: 11, scope: 'rowgroup', class: 'links' }, titel)));
      for (const [id, st] of Object.entries(D.stoffe).filter(([, x]) => x.typ === typ)) {
        const sys = SYSTEM_VON_STOFF[id];
        body.append(el('tr', null,
          el('th', { scope: 'row', class: 'links' }, el('strong', { class: 'nb' }, st.name),
            el('span', { class: 'stoff-unterzeile' }, `${st.kurzname}, `, summenformel(st.formel), `, CAS\u00a0${st.cas}, `,
              el('a', { href: adresse('kandidaten', sys.id), 'data-nav': `kandidaten/${sys.id}` }, sys.id === REF.id ? 'Referenzsystem' : `System\u00a0${sys.nr}`))),
          el('td', { class: 'n' }, zahl(E.molmasse(st.formel, K.atommassen), 2)),
          spalten.map((k) => el('td', { class: 'n' }, wertElement(st[k], k, st.name))),
          el('td', { class: 'n' }, siedeElement(st, E.siedetemperatur(st, 101325))),
          el('td', { class: 'n' }, dampfdruckElement(st)),
          el('td', { class: 'n' }, st.Tm ? wertElement(st.Tm, 'Tm', st.name) : el('span', { class: 'leer' }, '–'))));
      }
    }
    t.replaceChildren(el('caption', { class: 'visuell-versteckt' }, 'Stoffdaten der Diole und Lactone'), el('thead', null, kopf), body);
  }

  function formSymbol(form, x, y, r) {
    switch (form) {
      case 'quadrat': return sv('rect', { x: x - r + 0.5, y: y - r + 0.5, width: 2 * r - 1, height: 2 * r - 1 });
      case 'dreieck': return sv('path', { d: `M${x},${y - r - 0.8}L${x + r + 0.6},${y + r * 0.8}L${x - r - 0.6},${y + r * 0.8}Z` });
      case 'raute': return sv('path', { d: `M${x},${y - r - 1}L${x + r + 0.6},${y}L${x},${y + r + 1}L${x - r - 0.6},${y}Z` });
      default: return sv('circle', { cx: x, cy: y, r });
    }
  }

  function dampfAuswahl() {
    document.getElementById('dampf-wahl').replaceChildren(...DAMPF_STOFFE.map((id) =>
      el('button', {
        type: 'button', 'aria-pressed': String(id === zustand.dampfStoff),
        onclick: () => {
          zustand.dampfStoff = id;
          dampfAuswahl();
          dampfDiagramm();
        }
      }, D.stoffe[id].kurzname)));
  }

  /** Druck mit drei gültigen Ziffern, unter 1 kPa in Pa */
  function druckText(pa) {
    if (pa < 1000) return `${zahl(pa, pa < 10 ? 2 : pa < 100 ? 1 : 0)}\u00a0Pa`;
    const k = pa / 1000;
    return `${zahl(k, k < 10 ? 2 : k < 100 ? 1 : 0)}\u00a0kPa`;
  }

  function dampfDiagramm() {
    const ziel = document.getElementById('dampf-diagramm');
    const st = D.stoffe[zustand.dampfStoff];
    const saetze = D.messdaten
      .filter((m) => m.stoff === zustand.dampfStoff)
      .map((m, i) => ({ m, form: FORMEN[i % FORMEN.length], quelle: D.quellen[m.q[0]] }));
    const punkte = [];
    for (const sa of saetze) {
      for (const [T, p] of sa.m.punkte) {
        const pm = E.dampfdruck(st, T);
        punkte.push({ sa, T, p, pm, abw: (pm / p - 1) * 100 });
      }
    }

    // Legende
    const symbol = (form) => {
      const s = sv('svg', { width: 14, height: 14, viewBox: '0 0 14 14', 'aria-hidden': 'true' });
      const f = formSymbol(form, 7, 7, 4.5);
      f.setAttribute('class', 'mess');
      s.append(f);
      return s;
    };
    document.getElementById('dampf-legende').replaceChildren(el('div', { class: 'legende' },
      el('span', null, el('i', { class: 'linie', style: '--c:var(--tinte)' }), 'Modell, Gl. (9)–(11)'),
      saetze.map((sa) => el('span', null, symbol(sa.form), `${sa.quelle.kurz} (${sa.m.methode}, ${sa.m.punkte.length} Werte)`))));

    const W = Math.max(320, Math.round(ziel.clientWidth || 800));
    const m = { l: 52, r: 16, o: 30, u: 42 };
    const h1 = W < 520 ? 200 : 240;
    const h2 = 130;
    const luecke = 40;
    const H = m.o + h1 + luecke + h2 + m.u;
    const Ts = punkte.map((p) => C(p.T));
    const ax = schoeneAchse(Math.min(...Ts) - 2, Math.max(...Ts) + 2, W < 520 ? 4 : 8);
    const xS = (t) => m.l + ((t - ax.min) / (ax.max - ax.min)) * (W - m.l - m.r);
    const modell = [];
    for (let i = 0; i <= 90; i++) {
      const t = ax.min + ((ax.max - ax.min) * i) / 90;
      modell.push({ t, p: E.dampfdruck(st, KV(t)) / 1000 });
    }
    const alleP = [...punkte.map((p) => p.p / 1000), ...modell.map((x) => x.p)];
    const lo = Math.floor(Math.log10(Math.min(...alleP)));
    let hi = Math.ceil(Math.log10(Math.max(...alleP)));
    if (hi === lo) hi = lo + 1;
    const yO = (pk) => m.o + h1 - ((Math.log10(pk) - lo) / (hi - lo)) * h1;
    const dMax = Math.max(2, ...punkte.map((p) => Math.abs(p.abw)));
    const ad = schoeneAchse(-dMax, dMax, 4);
    const y0 = m.o + h1 + luecke;
    const yU = (d) => y0 + h2 - ((d - ad.min) / (ad.max - ad.min)) * h2;

    const svg = sv('svg', {
      viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img',
      'aria-label': `Dampfdruck von ${st.name}: Modell und ${punkte.length} Messwerte; darunter die Abweichung des Modells in Prozent. Die Zahlen stehen in der Tabelle darunter.`
    });
    // oberes Feld
    for (let k = lo; k <= hi; k++) {
      const y = yO(10 ** k);
      svg.append(
        sv('line', { class: 'gitter', x1: m.l, x2: W - m.r, y1: y, y2: y }),
        sv('text', { class: 'ax-text', x: m.l - 8, y: y + 4, 'text-anchor': 'end' }, zahl(10 ** k, Math.max(0, -k))));
    }
    svg.append(
      sv('text', { class: 'ax-titel', x: 0, y: m.o - 14 }, 'Dampfdruck in kPa (logarithmisch)'),
      sv('line', { class: 'ax-linie', x1: m.l, x2: W - m.r, y1: m.o + h1, y2: m.o + h1 }),
      sv('path', { class: 'l-modell', d: modell.map((x, i) => `${i ? 'L' : 'M'}${xS(x.t).toFixed(1)},${yO(x.p).toFixed(1)}`).join('') }));
    // unteres Feld
    for (const t of ad.ticks) {
      const y = yU(t);
      svg.append(
        sv('line', { class: t === 0 ? 'null-linie' : 'gitter', x1: m.l, x2: W - m.r, y1: y, y2: y }),
        sv('text', { class: 'ax-text', x: m.l - 8, y: y + 4, 'text-anchor': 'end' }, zahl(t, ad.schritt < 1 ? 1 : 0, t !== 0)));
    }
    svg.append(sv('text', { class: 'ax-titel', x: 0, y: y0 - 14 }, 'Abweichung des Modells von der Messung in %'));
    for (const t of ax.ticks) {
      if (t < ax.min || t > ax.max) continue;
      svg.append(sv('text', { class: 'ax-text', x: xS(t), y: y0 + h2 + 18, 'text-anchor': 'middle' }, zahl(t, 0)));
    }
    svg.append(sv('text', { class: 'ax-titel', x: m.l + (W - m.l - m.r) / 2, y: H - 4, 'text-anchor': 'middle' }, 'Temperatur in °C'));
    // Messpunkte
    for (const pt of punkte) {
      pt.oben = formSymbol(pt.sa.form, xS(C(pt.T)), yO(pt.p / 1000), 4);
      pt.unten = formSymbol(pt.sa.form, xS(C(pt.T)), yU(pt.abw), 4);
      pt.oben.setAttribute('class', 'mess');
      pt.unten.setAttribute('class', 'mess');
      svg.append(pt.oben, pt.unten);
    }
    // Zeiger: nächster Messpunkt im jeweiligen Feld (Fangradius 24 px)
    const fang = sv('rect', { class: 'fang', x: m.l - 8, y: m.o - 8, width: W - m.l - m.r + 16, height: h1 + luecke + h2 + 16 });
    svg.append(fang);
    let aktiv = null;
    const setze = (pt, ev) => {
      if (aktiv) {
        aktiv.oben.classList.remove('aktiv');
        aktiv.unten.classList.remove('aktiv');
      }
      aktiv = pt;
      if (!pt) {
        tipVerbergen();
        return;
      }
      pt.oben.classList.add('aktiv');
      pt.unten.classList.add('aktiv');
      tipAnker = svg;
      tipZeigen(tipInhalt({
        titel: `${pt.sa.quelle.kurz}, ${pt.sa.m.methode}`,
        zeilen: [
          { wert: `${zahl(pt.T, 2)}\u00a0K`, label: `${zahl(C(pt.T), 1)}\u00a0°C` },
          { wert: druckText(pt.p), label: 'gemessen' },
          { wert: druckText(pt.pm), label: 'Modell' },
          { wert: `${zahl(pt.abw, 1, true)}\u00a0%`, label: 'Abweichung', hervor: true }
        ]
      }), ev.clientX, ev.clientY);
    };
    fang.addEventListener('pointermove', (ev) => {
      const r = svg.getBoundingClientRect();
      const f = W / r.width;
      const sx = (ev.clientX - r.left) * f;
      const sy = (ev.clientY - r.top) * f;
      const imUnteren = sy > y0 - luecke / 2;
      let best = null;
      let bd = Infinity;
      for (const pt of punkte) {
        const d = Math.hypot(xS(C(pt.T)) - sx, (imUnteren ? yU(pt.abw) : yO(pt.p / 1000)) - sy);
        if (d < bd) {
          bd = d;
          best = pt;
        }
      }
      setze(bd <= 24 ? best : null, ev);
    });
    fang.addEventListener('pointerleave', () => setze(null));
    ziel.replaceChildren(svg);

    // Tabelle: Abweichungen je Datensatz (zugleich Tabellenansicht des Diagramms)
    const zeilen = saetze.map((sa) => {
      const a = punkte.filter((p) => p.sa === sa).map((p) => p.abw);
      const Ts2 = sa.m.punkte.map((p) => p[0]);
      return el('tr', null,
        el('th', { scope: 'row', class: 'links' }, `[${quellenNr(sa.m.q[0])}] ${sa.quelle.kurz}`),
        el('td', { class: 'links' }, sa.m.methode),
        el('td', { class: 'n' }, String(a.length)),
        el('td', { class: 'n' }, `${zahl(Math.min(...Ts2), 1)} … ${zahl(Math.max(...Ts2), 1)}`),
        el('td', { class: 'n' }, zahl(a.reduce((x, y) => x + y, 0) / a.length, 1, true)),
        el('td', { class: 'n' }, `${zahl(Math.min(...a), 1, true)} … ${zahl(Math.max(...a), 1, true)}`));
    });
    const tbMod = E.siedetemperatur(st, 101325);
    document.getElementById('dampf-tabelle').replaceChildren(
      el('caption', { class: 'visuell-versteckt' }, `Abweichung des Dampfdruckmodells für ${st.name}`),
      el('thead', null, el('tr', null,
        el('th', { scope: 'col', class: 'links' }, 'Quelle'),
        el('th', { scope: 'col', class: 'links' }, 'Methode'),
        el('th', { scope: 'col' }, 'Werte'),
        el('th', { scope: 'col' }, 'Temperaturbereich', el('span', { class: 'einheit' }, 'K')),
        el('th', { scope: 'col' }, 'Mittlere Abweichung', el('span', { class: 'einheit' }, '%')),
        el('th', { scope: 'col' }, 'Spanne', el('span', { class: 'einheit' }, '%')))),
      el('tbody', null, zeilen,
        el('tr', null,
          el('th', { scope: 'row', class: 'links' }, 'Normalsiedetemperatur'),
          el('td', { class: 'links', colspan: 5 },
            `Modell ${zahl(tbMod, 1)}\u00a0K`, st.Tb ? `, gemessen ${zahl(st.Tb.w, 1)}\u00a0K [${st.Tb.q.map(quellenNr).join(', ')}]` : ', kein Messwert hinterlegt'))));
  }

  function zeichneStoffdaten() {
    if (!stoffdatenGebaut) {
      baueStoffdaten();
      stoffdatenGebaut = true;
    }
    dampfAuswahl();
    dampfDiagramm();
  }

  // ===========================================================================
  // 10  Methodik und Quellen
  // ===========================================================================
  let methodikGebaut = false;
  let quellenGebaut = false;

  function baueMethodik() {
    document.getElementById('arten-legende-methodik').replaceChildren(el('ul', { style: 'margin:0;padding-left:0;list-style:none;display:grid;gap:4px' },
      ['mess', 'ausw', 'schaetz', 'rechnung'].map((a) => el('li', null,
        el('i', { class: `art ${a}`, 'aria-hidden': 'true', style: 'margin-right:8px' }), el('strong', null, ART[a]), `: ${ART_TEXT[a]}`))));
    const refH = zahl(w(REF.dRH_proH2), 1);
    const sl = D.systeme.filter((s) => s.gruppe === 'shortlist').map((s) => s.nr);
    const weitere = D.systeme.filter((s) => s.gruppe === 'weitere').map((s) => `${s.nr} (${zahl(w(s.dRH_proH2), 1)})`);
    document.getElementById('shortlist-text').replaceChildren(mathe(
      `Die Shortlist enthält alle R-substituierten Systeme aus Siewert et al. (Energy & Fuels 2026), deren Reaktionsenthalpie in der flüssigen Phase unter der Referenz BDO/GBL liegt (Δ_{r}H°(l) < ${refH}\u00a0kJ/mol\u00a0H₂): ${aufzaehlung(sl)}. ` +
      `Das unsubstituierte Stammsystem 1,5-Pentandiol/δ-Valerolacton (R1) dient als Vergleich. Über der Referenz liegen ${aufzaehlung(weitere)}\u00a0kJ/mol\u00a0H₂; sie erscheinen mit „Alle“ in der Parameterleiste.`));
    document.getElementById('hinweise').replaceChildren(...D.hinweise.map((h) => el('div', { class: 'hinweis' },
      el('h4', null, mathe(h.titel)),
      el('p', null, mathe(h.text)),
      el('p', { class: 'neben' }, `Quellen: ${h.q.map((q) => `[${quellenNr(q)}] ${D.quellen[q].kurz}`).join('; ')}`))));
  }

  /** „R1, R2, R3, R5“ → „R1–R3, R5“ */
  function kompakt(namen) {
    const nr = namen.filter((n) => /^R\d+$/.test(n)).map((n) => Number(n.slice(1))).sort((a, b) => a - b);
    const rest = namen.filter((n) => !/^R\d+$/.test(n));
    const teile = [];
    for (let i = 0; i < nr.length;) {
      let j = i;
      while (j + 1 < nr.length && nr[j + 1] === nr[j] + 1) j++;
      teile.push(j - i >= 2 ? `R${nr[i]}–R${nr[j]}` : nr.slice(i, j + 1).map((x) => `R${x}`).join(', '));
      i = j + 1;
    }
    return [...rest, ...teile].join(', ');
  }

  /** Wofür eine Quelle verwendet wird – aus den Daten ermittelt */
  function verwendungListe(id) {
    const proGroesse = new Map();
    const dazu = (label, name) => {
      if (!proGroesse.has(label)) proGroesse.set(label, []);
      const liste = proGroesse.get(label);
      if (!liste.includes(name)) liste.push(name);
    };
    const istWert = (x) => x && typeof x === 'object' && 'w' in x && Array.isArray(x.q);
    for (const st of Object.values(D.stoffe)) {
      for (const [k, x] of Object.entries(st)) {
        if (!istWert(x)) continue;
        if (x.q.includes(id)) dazu(GROESSEN[k].sym, st.kurzname);
        if (x.vgl && x.vgl.includes(id)) dazu(`Vergleichswert ${GROESSEN[k].sym}`, st.kurzname);
      }
    }
    for (const s of D.systeme) {
      for (const [k, x] of Object.entries(s)) if (istWert(x) && x.q.includes(id)) dazu(GROESSEN[k].sym, sysName(s));
    }
    for (const m of D.messdaten) if (m.q.includes(id)) dazu('Dampfdruck-Messwerte', `${D.stoffe[m.stoff].kurzname} (${m.punkte.length})`);
    const kurz = [];
    const lang = [];
    for (const [label, namen] of proGroesse) {
      const nurSysteme = namen.every((n) => /^(R\d+|Referenz)$/.test(n));
      kurz.push([mathe(label), ` (${nurSysteme || namen.length <= 3 ? kompakt(namen) : `${namen.length} Stoffe`})`]);
      lang.push([mathe(label), `: ${kompakt(namen)}`]);
    }
    const hinweise = D.hinweise.filter((h) => h.q.includes(id));
    for (const h of hinweise) lang.push(['Datenhinweis: ', mathe(h.titel)]);
    if (hinweise.length) kurz.push([`${hinweise.length} ${hinweise.length === 1 ? 'Datenhinweis' : 'Datenhinweise'}`]);
    return { kurz, lang };
  }

  function quellenEintrag(id) {
    const q = D.quellen[id];
    const link = q.doi
      ? el('a', { href: `https://doi.org/${q.doi}`, target: '_blank', rel: 'noopener' }, `doi:${q.doi}`)
      : el('a', { href: q.url, target: '_blank', rel: 'noopener' }, q.url.replace(/^https?:\/\//, '').replace(/\/$/, ''));
    const verw = verwendungListe(id);
    const autoren = q.autoren.endsWith('.') ? q.autoren : `${q.autoren}.`;
    const kurzListe = [];
    verw.kurz.forEach((teil, i) => kurzListe.push(i ? '; ' : '', ...teil));
    return el('li', { class: 'q-eintrag', id: `q-${id}` },
      el('span', { class: 'q-nr' }, `[${quellenNr(id)}]`),
      el('div', null,
        el('div', { class: 'q-kopf' }, q.kurz, q.genutzt ? null : el('span', { class: 'q-marke' }, 'Kontext, keine Zahlenwerte')),
        el('div', { class: 'q-titel' }, q.titel),
        el('div', { class: 'q-meta' }, `${autoren} ${q.ort}. `, link),
        el('div', { class: 'q-verw' }, mathe(q.verwendung)),
        verw.kurz.length ? el('div', { class: 'q-verw' }, el('span', { class: 'neben' }, 'Werte im Dashboard: '), kurzListe) : null,
        verw.lang.length ? el('details', { class: 'q-details' }, el('summary', null, 'Einzeln anzeigen'),
          el('ul', null, verw.lang.map((v) => el('li', null, v)))) : null,
        q.pdf ? el('div', { class: 'q-meta', style: 'margin-top:4px' }, `PDF im Projektordner: ${q.pdf}`) : null));
  }

  function baueQuellen() {
    const wurzel = document.getElementById('quellen-liste');
    const gruppen = [['ag', 'Veröffentlichungen der Arbeitsgruppe'], ['lit', 'Weitere Literatur'], ['db', 'Datenbanken und Werkzeuge']];
    for (const [g, titel] of gruppen) {
      const ids = QUELLEN_IDS.filter((id) => D.quellen[id].gruppe === g);
      if (!ids.length) continue;
      wurzel.append(el('section', { class: 'q-gruppe' }, el('h3', null, titel), el('ul', { class: 'q-liste' }, ids.map(quellenEintrag))));
    }
  }

  // ===========================================================================
  // 11  Parameterleiste, Navigation, Start
  // ===========================================================================
  let geplant = false;
  function zeichne() {
    if (!rechnungGueltig) {
      R = rechne();
      rechnungGueltig = true;
    }
    switch (zustand.ansicht) {
      case 'uebersicht': zeichneUebersicht(); break;
      case 'kandidaten': zeichneKandidaten(); break;
      case 'stoffdaten': zeichneStoffdaten(); break;
      case 'methodik':
        if (!methodikGebaut) {
          baueMethodik();
          methodikGebaut = true;
        }
        break;
      case 'quellen':
        if (!quellenGebaut) {
          baueQuellen();
          quellenGebaut = true;
        }
        break;
      default: break;
    }
  }
  function planeZeichnen() {
    if (geplant) return;
    geplant = true;
    requestAnimationFrame(() => {
      geplant = false;
      zeichne();
    });
  }

  function waehle(id) {
    zustand.sys = id;
    schreibeAdresse();
    zeichne();
  }

  function setzeParameter(teil, ohneAbgleich) {
    Object.assign(zustand, teil);
    rechnungGueltig = false;
    if (!ohneAbgleich) syncParameter();
    schreibeAdresse();
    planeZeichnen();
  }

  /** Eingabeelemente auf den Zustand setzen */
  function syncParameter() {
    for (const r of document.querySelectorAll('input[name="modus"]')) r.checked = r.value === zustand.modus;
    for (const r of document.querySelectorAll('input[name="auswahl"]')) r.checked = r.value === zustand.auswahl;
    const setze = (id, v) => {
      const e = document.getElementById(id);
      if (e && document.activeElement !== e) e.value = v;
    };
    setze('X-regler', runde(zustand.X * 100, 1));
    setze('X-zahl', runde(zustand.X * 100, 1));
    setze('T-regler', runde(zustand.T_C, 0));
    setze('T-zahl', runde(zustand.T_C, 0));
    setze('p-zahl', runde(zustand.p_bar, 2));
    setze('T0-zahl', runde(zustand.T0_C, 0));
    setze('eta-zahl', runde(zustand.eta * 100, 0));
    document.getElementById('steuer-X').hidden = zustand.modus !== 'umsatz';
    document.getElementById('steuer-T').hidden = zustand.modus !== 'temperatur';
  }

  function zahlFeld(id, abbild, grenzen, regler) {
    const feld = document.getElementById(id);
    feld.addEventListener('input', () => {
      const v = parseFloat(feld.value);
      if (Number.isFinite(v) && v >= grenzen[0] && v <= grenzen[1]) {
        if (regler) regler.value = v;
        setzeParameter(abbild(v), true);
      }
    });
    feld.addEventListener('change', () => {
      const v = parseFloat(feld.value);
      if (!Number.isFinite(v)) {
        feld.blur();
        syncParameter();
        return;
      }
      const b = begrenze(v, grenzen);
      feld.value = b;
      if (regler) regler.value = b;
      setzeParameter(abbild(b), true);
    });
  }
  function koppeln(name, abbild, grenzen) {
    const regler = document.getElementById(`${name}-regler`);
    const feld = document.getElementById(`${name}-zahl`);
    regler.addEventListener('input', () => {
      feld.value = regler.value;
      setzeParameter(abbild(Number(regler.value)), true);
    });
    zahlFeld(`${name}-zahl`, abbild, grenzen, regler);
  }

  function ansage(text) {
    const a = document.getElementById('ansage');
    a.textContent = '';
    setTimeout(() => {
      a.textContent = text;
    }, 30);
  }

  async function linkKopieren() {
    const knopf = document.getElementById('link-kopieren');
    const url = location.href;
    let ok = false;
    try {
      await navigator.clipboard.writeText(url);
      ok = true;
    } catch (_) {
      const ta = el('textarea', { readonly: true, style: 'position:fixed;left:-9999px;opacity:0' });
      ta.value = url;
      document.body.append(ta);
      ta.select();
      try {
        ok = document.execCommand('copy');
      } catch (__) {
        ok = false;
      }
      ta.remove();
    }
    knopf.textContent = ok ? 'Link kopiert' : 'Kopieren nicht möglich';
    ansage(ok ? 'Link zur aktuellen Ansicht kopiert' : 'Der Link konnte nicht kopiert werden; bitte aus der Adresszeile kopieren.');
    setTimeout(() => {
      knopf.textContent = 'Link kopieren';
    }, 2200);
  }

  function initParameter() {
    for (const r of document.querySelectorAll('input[name="modus"]')) r.addEventListener('change', () => setzeParameter({ modus: r.value }));
    for (const r of document.querySelectorAll('input[name="auswahl"]')) r.addEventListener('change', () => setzeParameter({ auswahl: r.value }));
    koppeln('X', (v) => ({ X: v / 100 }), GRENZEN.X);
    koppeln('T', (v) => ({ T_C: v }), GRENZEN.T);
    zahlFeld('p-zahl', (v) => ({ p_bar: v }), GRENZEN.p);
    zahlFeld('T0-zahl', (v) => ({ T0_C: v }), GRENZEN.T0);
    zahlFeld('eta-zahl', (v) => ({ eta: v / 100 }), GRENZEN.eta);
    document.getElementById('zuruecksetzen').addEventListener('click', () => {
      setzeParameter({ modus: V.modus, X: V.X, T_C: V.T_C, p_bar: V.p_bar, T0_C: V.T0_C, eta: V.eta, auswahl: V.auswahl, sys: null });
      ansage('Parameter zurückgesetzt');
    });
    document.getElementById('link-kopieren').addEventListener('click', linkKopieren);
    for (const b of document.querySelectorAll('#verlauf-groesse button')) {
      b.addEventListener('click', () => {
        zustand.groesse = b.dataset.groesse;
        schreibeAdresse();
        zeichne();
      });
    }
    document.getElementById('verlauf-tabelle').addEventListener('toggle', () => verlaufTabelle(gewaehltId()));
  }

  let scrollZumZiel = false;
  function navigiere() {
    const vorher = zustand.ansicht;
    ausAdresse();
    // Datenblatt eines ausgeblendeten Systems angefordert: alle Systeme zeigen
    if (zustand.ansicht === 'kandidaten' && zustand.ziel) {
      const s = D.systeme.find((x) => x.id === zustand.ziel);
      if (s && s.gruppe === 'weitere') zustand.auswahl = 'alle';
    }
    rechnungGueltig = false;
    scrollZumZiel = Boolean(zustand.ziel);
    syncParameter();
    schreibeAdresse();
    zeigeAnsicht(vorher !== zustand.ansicht);
  }

  function zeigeAnsicht(wechsel) {
    for (const a of ANSICHTEN) document.getElementById(`ansicht-${a}`).hidden = a !== zustand.ansicht;
    for (const a of document.querySelectorAll('.reiter a')) {
      if (a.dataset.ansicht === zustand.ansicht) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    }
    document.getElementById('parameter').hidden = !MIT_PARAMETERN.includes(zustand.ansicht);
    document.title = `${TITEL[zustand.ansicht]} – Diole als Wasserstoffspeicher`;
    tipVerbergen();
    zeichne();
    if (scrollZumZiel && zustand.ziel) springeZuZiel();
    else if (wechsel) window.scrollTo(0, 0);
    scrollZumZiel = false;
  }

  function springeZuZiel() {
    if (zustand.ansicht === 'kandidaten') {
      const det = document.getElementById(`sys-${zustand.ziel}`);
      if (!det) return;
      det.open = true;
      det.scrollIntoView({ block: 'start' });
      det.querySelector('summary').focus({ preventScroll: true });
    } else if (zustand.ansicht === 'quellen') {
      const li = document.getElementById(`q-${zustand.ziel}`);
      if (!li) return;
      for (const x of document.querySelectorAll('.q-eintrag.ziel')) x.classList.remove('ziel');
      li.classList.add('ziel');
      li.scrollIntoView({ block: 'center' });
    }
  }

  function start() {
    const [j, mo, t] = D.stand.split('-').map(Number);
    document.getElementById('stand').textContent = new Date(j, mo - 1, t).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });
    baueSchema();
    initParameter();
    // Links innerhalb der Inhalte tragen die aktuellen Parameter mit
    document.addEventListener('click', (ev) => {
      const a = ev.target.closest('a[data-nav]');
      if (!a || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
      ev.preventDefault();
      const [ansicht, ziel] = a.dataset.nav.split('/');
      location.hash = adresse(ansicht, ziel);
    });
    window.addEventListener('hashchange', navigiere);
    let zeitgeber = null;
    window.addEventListener('resize', () => {
      clearTimeout(zeitgeber);
      zeitgeber = setTimeout(zeichne, 120);
    });
    window.addEventListener('scroll', () => {
      if (!tipEl.hidden) tipVerbergen();
    }, { passive: true });
    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') tipVerbergen();
    });
    navigiere();
  }

  start();
})();
