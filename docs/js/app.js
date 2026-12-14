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
 *    9  Stoffdaten             (drei Unterbereiche: #/stoffdaten/daten | temperatur | modell)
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
  // Reihenfolge überall: aufsteigend nach der Reaktionsenthalpie Δ_rH°(l, 298 K) je mol H2
  const SYSTEME = [...D.systeme].sort((a, b) => w(a.dRH_proH2) - w(b.dRH_proH2) || D.systeme.indexOf(a) - D.systeme.indexOf(b));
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

  /** Zahl im deutschen Format: Dezimalkomma, echtes Minuszeichen, Tausender mit schmalem Leerzeichen */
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
    return nf.format(r).replace(/-/g, '−').replace(/\./g, '\u202f');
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
    cp_l: { sym: 'c_{p}(l)', name: 'Wärmekapazität, flüssig, bei 298,15 K', einheit: 'J/(mol·K)' },
    cp_b: { sym: 'b', name: 'Anstieg der Flüssig-Wärmekapazität mit der Temperatur bei 298,15 K (Gl. 11)', einheit: 'J/(mol·K²)', d: 3, zusatz: 'Anstieg von c_{p}(l), Gl. (11)' },
    cp_theta: { sym: 'θ', name: 'Abflachen des Anstiegs der Flüssig-Wärmekapazität zu hohen Temperaturen (Gl. 11)', einheit: 'K', d: 0, zusatz: 'Abflachen des Anstiegs, Gl. (11)' },
    cp_g: { sym: 'c_{p}(g)', name: 'Wärmekapazität, ideales Gas', einheit: 'J/(mol·K)' },
    dvapH: { sym: 'Δ_{vap}H°', name: 'Verdampfungsenthalpie bei 298,15 K', einheit: 'kJ/mol' },
    dvapS: { sym: 'Δ_{vap}S°', name: 'Verdampfungsentropie bei 298,15 K', einheit: 'J/(mol·K)' },
    dcp: { sym: 'Δ_{l}^{g}c_{p}', name: 'Wärmekapazitätsdifferenz Gas − Flüssigkeit', einheit: 'J/(mol·K)' },
    Tm: { sym: 'T_{m}', name: 'Schmelztemperatur', einheit: 'K' },
    dfusH: { sym: 'Δ_{fus}H', name: 'Schmelzenthalpie', einheit: 'kJ/mol' },
    Tb: { sym: 'T_{b}', name: 'Normalsiedetemperatur, gemessen', einheit: 'K' },
    dRH_proH2: { sym: 'Δ_{r}H°(l)', name: 'Reaktionsenthalpie je mol\u00a0H₂, flüssig, bei 298,15 K', einheit: 'kJ/mol\u00a0H₂' },
    dRS: { sym: 'Δ_{r}S°(l)', name: 'Reaktionsentropie der Gesamtreaktion, flüssig, bei 298,15 K', einheit: 'J/(mol·K)' },
    dRH_g_proH2: { sym: 'Δ_{r}H°(g)', name: 'Reaktionsenthalpie je mol\u00a0H₂, Gasphase', einheit: 'kJ/mol\u00a0H₂' },
    Teq_lit: { sym: 'T_{eq}', name: 'Gleichgewichtstemperatur laut Literatur, flüssig', einheit: 'K', d: 0 },
    Teq_g_lit: { sym: 'T_{eq}(g)', name: 'Gleichgewichtstemperatur laut Literatur, Gasphase', einheit: 'K', d: 0 }
  };

  // Anteile des Wärmebedarfs (Reihenfolge = Stapelreihenfolge; Farben geprüft auf Farbfehlsichtigkeit)
  const KOMPONENTEN = [
    { id: 'reaktion', name: 'Reaktionsenthalpie bei Reaktortemperatur', farbe: 'var(--d-reaktion)', wert: (b) => b.q.reaktion },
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
  const MIT_PARAMETERN = ['uebersicht', 'kandidaten', 'methodik'];
  const STOFF_TEILE = ['daten', 'temperatur', 'modell'];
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
    cpStoff: 'BDO',             // Stoffdaten: Vergleich der Wärmekapazität
    stoffT_C: 150,              // Stoffdaten: Temperatur für die berechneten Stoffwerte
    stoffTeil: 'daten',         // Stoffdaten: daten | temperatur | modell
    sortierung: { spalte: 'dRH', richtung: 1 }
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
  function zuQuery(sys = zustand.sys) {
    const q = new URLSearchParams();
    q.set('modus', zustand.modus);
    q.set('X', runde(zustand.X * 100, 1));
    q.set('T', runde(zustand.T_C, 0));
    q.set('p', runde(zustand.p_bar, 2));
    q.set('T0', runde(zustand.T0_C, 0));
    q.set('eta', runde(zustand.eta * 100, 0));
    q.set('wahl', zustand.auswahl);
    if (sys) q.set('sys', sys);
    if (zustand.groesse !== 'q') q.set('y', zustand.groesse);
    return q.toString();
  }
  const adresse = (ansicht, ziel, sys) => `#/${ansicht}${ziel ? `/${ziel}` : ''}?${zuQuery(sys)}`;

  /** Adresszeile und Reiter-Links an den Zustand anpassen (ohne neuen Verlaufseintrag) */
  function schreibeAdresse() {
    // Vollständige Adresse statt nur „#…“: In einer eingebetteten Vorschau (about:srcdoc) würde eine relative Angabe
    // gegen die Adresse der einbettenden Seite aufgelöst und vom Browser abgelehnt.
    try {
      history.replaceState(null, '', location.href.split('#')[0] + adresse(zustand.ansicht, zustand.ziel));
    } catch (_) { /* Adresse nicht änderbar: Die Ansicht folgt trotzdem dem Zustand */ }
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
        TK1: E.temperaturK1(s, D.stoffe[s.diol], D.stoffe[s.lacton], K),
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

  /** sichtbare Systeme, aufsteigend nach der Reaktionsenthalpie */
  const sichtbar = () => SYSTEME.filter((s) => zustand.auswahl === 'alle' || s.gruppe !== 'weitere');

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
    return el('div', { class: `reaktion${mitNamen ? '' : ' ohne-namen'}` }, fig(s.diol), pfeil(false), fig(s.lacton), el('span', { class: 'h2' }, '+ 2 H', el('sub', null, '2')));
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

  /** schmaler gestapelter Balken der drei Anteile; die Breite ist der Wärmebedarf bezogen auf skala */
  function segmentBalken(b, skala, titel) {
    return el('div', { class: 'segmentbalken', style: `width:${(b.q.gesamt / skala) * 100}%`, role: 'img', 'aria-label': `${titel}: ${zahl(b.q.gesamt, 1)}\u00a0kJ je mol\u00a0H₂` },
      KOMPONENTEN.map((k) => ({ k, v: k.wert(b) })).filter((t) => t.v > 0.05).map((t) => el('i', { style: `--c:${t.k.farbe};flex:${t.v} 1 0` })));
  }
  /** Zeilen einer Kennwertliste: die drei Anteile des Wärmebedarfs und ihre Summe */
  function waermeZeilen(e) {
    const dl = [];
    for (const k of KOMPONENTEN) {
      dl.push(el('dt', null, el('i', { class: 'rechteck', style: `--c:${k.farbe}`, 'aria-hidden': 'true' }), k.name),
        el('dd', null, el('strong', null, zahl(k.wert(e.b), 1)), '\u00a0kJ/mol\u00a0H₂'));
    }
    dl.push(el('dt', { class: 'summe' }, 'Gesamt',
      e.sys.id !== REF.id && e.relRef != null ? el('span', { class: 'neben' }, ` (${zahl(e.relRef * 100, 1, true)}\u00a0% zur Referenz)`) : null),
    el('dd', { class: 'summe' }, el('strong', null, zahl(e.b.q.gesamt, 1)), '\u00a0kJ/mol\u00a0H₂'));
    return dl;
  }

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

  /** Wärmebedarf je System als gestapelte Balken (HTML), Zeilen aufsteigend nach Δ_rH° */
  function balken(ziel, gew) {
    const vis = sichtbar().map((s) => R.erg.get(s.id));
    const ok = vis.filter((e) => e.b.ok);
    const ref = R.ref;

    const legende = el('div', { class: 'legende' },
      KOMPONENTEN.map((k) => el('span', null, el('i', { class: 'rechteck', style: `--c:${k.farbe}` }), k.name)));
    const flaeche = el('div', { class: 'balken' });
    const raster = el('div', { class: 'b-raster', 'aria-hidden': 'true' });
    flaeche.append(raster, el('div', { class: 'b-kopf', 'aria-hidden': 'true' },
      el('span', null, 'System'), el('span', null, mathe('Δ_{r}H°'), el('span', { class: 'lang' }, ' in kJ/mol\u00a0H₂'))));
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

    for (const e of vis) {
      const s = e.sys;
      const dRH = zahl(w(s.dRH_proH2), 1);
      const zeile = el('button', {
        type: 'button', class: 'b-zeile', 'data-fokus': `balken-${s.id}`, 'aria-pressed': String(s.id === gew),
        'aria-label': `${sysVoll(s)}, Reaktionsenthalpie bei 298 K ${dRH}\u00a0kJ je mol\u00a0H₂: ` +
          (e.b.ok ? `Wärmebedarf ${zahl(e.b.q.gesamt, 1)}\u00a0kJ je mol\u00a0H₂` : 'siedet'),
        onclick: () => waehle(s.id)
      }, el('span', { class: 'b-name' },
        el('span', { class: 'b-kopfzeile' }, el('strong', null, sysName(s)), el('span', { class: 'b-dRH' }, dRH)),
        el('span', { class: 'b-kurz' }, kurzNode(s))));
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

  /** Aufschlüsselung des Aufheizens: mol Diol je mol H2 × Wärme je mol Diol */
  function aufheizText(b) {
    const d = b.detail;
    if (!(d.hDiol > 0)) return 'Kein Aufheizen: Der Zulauf ist wärmer als der Reaktor.';
    return `Aufheizen: ${zahl(d.nDiolJeH2, 3)}\u00a0mol Diol je mol\u00a0H₂ × ${zahl(d.hDiol / 1000, 1)}\u00a0kJ/mol ` +
      `(mittlere Wärmekapazität ${zahl(d.cpDiolMittel, 0)}\u00a0J/(mol·K) über ${zahl(b.T - d.Tz, 0)}\u00a0K)` +
      (d.eta > 0 ? `, davon ${zahl(d.eta * 100, 0)}\u00a0% zurückgewonnen` : '');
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
    texte.push(mathe(`Reaktion: Δ_{r}H° = ${zahl(w(s.dRH_proH2), 1)} bei 298\u00a0K, ${zahl(b.q.reaktion, 1)}\u00a0kJ/mol\u00a0H₂ bei Reaktortemperatur`));
    texte.push(aufheizText(b));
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

  /** Kurzprofil des ausgewählten Systems: Reaktion, Wärmebedarf mit Anteilen, Betriebspunkt, Kennzahlen */
  function profil(gew) {
    const ziel = document.getElementById('profil');
    const e = R.erg.get(gew);
    const s = e.sys;
    const auswahl = el('select', { 'aria-label': 'System auswählen', 'data-fokus': 'profil-system', onchange: (ev) => waehle(ev.target.value) },
      sichtbar().map((x) => el('option', { value: x.id, selected: x.id === gew }, `${sysName(x)}: ${x.kurz}`)));
    const zeile = (liste, dt, ...dd) => liste.push(el('dt', null, dt), el('dd', null, ...dd));
    const block = (titel, ...inhalt) => [el('h3', { class: 'kenn-titel' }, titel), ...inhalt];
    const teile = [];
    if (e.b.ok) {
      const betrieb = [];
      if (zustand.modus === 'umsatz') zeile(betrieb, 'Reaktortemperatur', el('strong', null, zahl(C(e.b.T), 0)), '\u00a0°C');
      else zeile(betrieb, 'Gleichgewichtsumsatz', el('strong', null, zahl(e.b.X * 100, 1)), '\u00a0%');
      zeile(betrieb, 'Anteil am Heizwert', el('strong', null, zahl(e.b.anteilHeizwert * 100, 1)), '\u00a0%');
      zeile(betrieb, 'Spezifisch', el('strong', null, zahl(e.b.kWhJeKg, 2)), '\u00a0kWh/kg\u00a0H₂');
      zeile(betrieb, 'Dampf im H₂-Strom', el('strong', null, zahl(e.b.kgDampfJeKgH2, 2)), '\u00a0kg/kg\u00a0H₂');
      zeile(betrieb, 'Diol-Zulauf', el('strong', null, zahl(e.b.detail.nDiolJeH2, 3)), '\u00a0mol je mol\u00a0H₂');
      zeile(betrieb, mathe('Mittlere c_{p}(l) des Diols'), el('strong', null, zahl(e.b.detail.cpDiolMittel, 0)), '\u00a0J/(mol·K)');
      teile.push(
        block('Wärmebedarf', segmentBalken(e.b, e.b.q.gesamt, sysName(s)), el('dl', { class: 'kennwerte', id: 'profil-waerme' }, waermeZeilen(e))),
        block('Betriebspunkt', el('dl', { class: 'kennwerte' }, betrieb)));
    } else {
      teile.push(block('Betriebspunkt', el('dl', { class: 'kennwerte' }, el('dt', null, 'Betrieb'), el('dd', null, 'siedet unter diesen Bedingungen'))));
    }
    const kenn = [];
    zeile(kenn, mathe('Reaktionsenthalpie Δ_{r}H° (298\u00a0K)'), el('strong', null, zahl(w(s.dRH_proH2), 1)), '\u00a0kJ/mol\u00a0H₂');
    if (e.b.ok) zeile(kenn, mathe(`Δ_{r}H bei ${zahl(C(e.b.T), 0)}\u00a0°C`), el('strong', null, zahl(e.b.q.reaktion, 1)), '\u00a0kJ/mol\u00a0H₂');
    zeile(kenn, mathe('Gleichgewichtstemperatur T_{eq}'), el('strong', null, zahl(C(e.Teq), 0)), '\u00a0°C', el('span', { class: 'neben' }, ` (${zahl(e.Teq, 0)}\u00a0K)`));
    zeile(kenn, 'H₂-Kapazität', el('strong', null, zahl(e.kap, 2)), '\u00a0Gew.-%');
    if (s.id !== REF.id) zeile(kenn, [mathe('Δ_{r}H-Puffer'), infoKnopf(PUFFER_INFO)], pufferInhalt(e));
    teile.push(block('Reaktion und Speicher', el('dl', { class: 'kennwerte' }, kenn)));
    ziel.replaceChildren(
      el('div', { class: 'tafel-kopf' }, el('h2', { id: 't-profil' }, 'Ausgewähltes System'), auswahl),
      reaktionsZeile(s, 'profil'),
      ...teile.flat(),
      el('p', { class: 'mehr-zeile' },
        el('a', { class: 'mehr', href: adresse('kandidaten', s.id), 'data-nav': `kandidaten/${s.id}` }, 'Datenblatt öffnen'),
        el('a', { class: 'mehr', href: adresse('methodik', 'rechenbeispiel', s.id), 'data-nav': 'methodik/rechenbeispiel', 'data-sys': s.id }, 'Rechenweg mit Zahlen')));
  }

  const GRUPPEN_VERGLEICH = ['Reaktion und Gleichgewicht', 'Wärmebedarf in kJ je mol\u00a0H₂', 'Kennzahlen'];
  function spaltenVergleich() {
    const umsatz = zustand.modus === 'umsatz';
    const ok = (f) => (e) => (e.b.ok ? f(e) : null);
    return [
      { id: 'dRH', gruppe: 0, titel: 'Δ_{r}H°', einheit: 'kJ/mol\u00a0H₂', wert: (e) => w(e.sys.dRH_proH2), d: 1,
        info: 'Reaktionsenthalpie der flüssigen Phase bei 298 K je mol H₂ (Literatur). Nach dieser Größe sind die Systeme geordnet.' },
      { id: 'Teq', gruppe: 0, titel: 'T_{eq}', einheit: '°C', wert: (e) => C(e.Teq), d: 0,
        info: 'Gleichgewichtstemperatur Δ_{r}H°/Δ_{r}S°, bei der K = 1 ist (Kennzahl mit den Werten bei 298 K).' },
      umsatz
        ? { id: 'TR', gruppe: 0, titel: 'T_{R}', einheit: '°C', wert: ok((e) => C(e.b.T)), d: 0, siedet: true,
          info: 'Reaktortemperatur, bei der das Gleichgewicht den Zielumsatz erreicht.' }
        : { id: 'X', gruppe: 0, titel: 'X', einheit: '%', wert: ok((e) => e.b.X * 100), d: 1, siedet: true,
          info: 'Gleichgewichtsumsatz bei der eingestellten Reaktortemperatur.' },
      { id: 'qR', gruppe: 1, titel: 'Reaktion', wert: ok((e) => KOMPONENTEN[0].wert(e.b)), d: 1,
        info: 'Reaktionsenthalpie bei Reaktortemperatur: Δ_{r}H° plus Kirchhoff-Korrektur mit den Wärmekapazitäten (Gl. 12).' },
      { id: 'qA', gruppe: 1, titel: 'Aufheizen', wert: ok((e) => KOMPONENTEN[1].wert(e.b)), d: 1,
        info: 'Aufheizen des Diols vom Zulauf auf Reaktortemperatur mit temperaturabhängiger Wärmekapazität. Je mol H₂ sind 1/(2X) mol Diol aufzuheizen (Gl. 20).' },
      { id: 'qV', gruppe: 1, titel: 'Verdampfung', wert: ok((e) => KOMPONENTEN[2].wert(e.b)), d: 1,
        info: 'Verdampfung von Lacton und Diol in den H₂-Strom, mit der Verdampfungsenthalpie bei Reaktortemperatur (Gl. 21).' },
      { id: 'q', gruppe: 1, titel: 'Gesamt', wert: ok((e) => e.b.q.gesamt), d: 1, fett: true },
      { id: 'rel', gruppe: 1, titel: 'zur Referenz', einheit: '%', wert: (e) => (e.relRef != null ? e.relRef * 100 : null), d: 1, vz: true },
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
          el('button', { type: 'button', class: 'sys-knopf', 'data-fokus': `tabelle-${s.id}`, 'aria-pressed': String(s.id === gew), onclick: () => waehle(s.id) },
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
    document.getElementById('balken-unterzeile').replaceChildren(
      `${bedingungenText()}; geordnet nach der Reaktionsenthalpie `, mathe('Δ_{r}H° (298\u00a0K)'), ', aufsteigend');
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
  const kKopf = { name: null, einheit: null }; // Spaltenkopf „Reaktortemperatur“ bzw. „Umsatz“

  function baueKandidaten() {
    const wurzel = document.getElementById('kandidaten-liste');
    const refH = zahl(w(REF.dRH_proH2), 1);
    const gruppen = [
      { id: 'shortlist', titel: 'Shortlist: Reaktionsenthalpie unter der Referenz',
        text: `R-substituierte Systeme aus Siewert et al. (Energy & Fuels 2026) mit Δ_{r}H°(l) < ${refH}\u00a0kJ/mol\u00a0H₂, aufsteigend nach der Reaktionsenthalpie.`,
        filter: (s) => s.gruppe === 'shortlist' },
      { id: 'referenz', titel: 'Referenz',
        text: `1,4-Butandiol/γ-Butyrolacton (5-Ring) mit Δ_{r}H°(l) = ${refH}\u00a0kJ/mol\u00a0H₂.`,
        filter: (s) => s.gruppe === 'referenz' },
      { id: 'darueber', titel: 'Reaktionsenthalpie über der Referenz',
        text: 'Das unsubstituierte Stammsystem R1 (1,5-Pentandiol/δ-Valerolacton, 6-Ring) und die übrigen Systeme aus Siewert et al.',
        filter: (s) => s.gruppe === 'vergleich' || s.gruppe === 'weitere' }
    ];
    // Legende der kleinen Balken in der Spalte „Wärmebedarf“
    document.getElementById('k-legende').replaceChildren(el('div', { class: 'legende' },
      el('span', null, 'Balken zum Wärmebedarf:'),
      KOMPONENTEN.map((k) => el('span', null, el('i', { class: 'rechteck', style: `--c:${k.farbe}` }), k.name))));
    // Kopfzeile der Zahlenspalten (nur bei breiten Fenstern sichtbar; in schmalen stehen die Bezeichnungen in jeder Zeile)
    kKopf.name = el('b');
    kKopf.einheit = el('span');
    wurzel.append(el('div', { class: 'k-kopf', 'aria-hidden': 'true' },
      el('span', null, 'System'), el('span', null, 'Reaktion'),
      el('span', { class: 'k-kopf-zahlen' },
        el('span', null, el('b', null, mathe('Δ_{r}H°(l)')), 'kJ/mol\u00a0H₂'),
        el('span', null, el('b', null, mathe('T_{eq}')), '°C'),
        el('span', null, kKopf.name, kKopf.einheit),
        el('span', { class: 'k-q-kopf' }, el('b', null, 'Wärmebedarf'), 'kJ/mol\u00a0H₂'),
        el('span', null, el('b', null, 'H₂-Kapazität'), 'Gew.-%')),
      el('span')));
    // eine Tafel; die drei Gruppen stehen darin als Abschnitte mit eigener Überschrift
    wurzel.append(el('div', { class: 'k-liste' }, gruppen.map((g) => el('section', { class: 'k-gruppe', 'data-gruppe': g.id, 'aria-label': g.titel },
      el('div', { class: 'k-gruppe-kopf' }, el('h3', null, g.titel), el('p', null, mathe(g.text))),
      SYSTEME.filter(g.filter).map(kandidatZeile)))));
    const weitere = SYSTEME.filter((s) => s.gruppe === 'weitere').map((s) => s.nr);
    wurzel.append(el('p', { class: 'ausgeblendet', id: 'k-ausgeblendet' },
      `Ausgeblendet: ${aufzaehlung(weitere)} mit einer Reaktionsenthalpie über der Referenz. `,
      el('button', { type: 'button', class: 'link-knopf', onclick: () => setzeParameter({ auswahl: 'alle' }) }, 'Alle Systeme anzeigen')));
  }

  function kandidatZeile(s) {
    const Dd = D.stoffe[s.diol];
    const Ld = D.stoffe[s.lacton];
    const einheit = (text) => el('span', { class: 'k-einheit' }, text);
    const zelle = (dt, dd) => el('div', { class: 'k-z' }, dt, dd);
    const ref = { det: null, zQ: el('strong'), zQE: einheit('\u00a0kJ/mol\u00a0H₂'), zSpur: el('span', { class: 'k-spur' }), zT: el('span'), zTE: einheit(''), zTlabel: el('dt'), energie: null };
    const det = el('details', { class: 'k-system', id: `sys-${s.id}` });
    ref.det = det;
    det.append(el('summary', null,
      el('div', { class: 'k-id' },
        el('div', { class: 'k-id-kopf' }, el('strong', null, s.id === REF.id ? 'Ref.' : s.nr), rChip(s.R, true)),
        el('div', { class: 'k-stoffe' }, el('span', null, Dd.name), el('span', null, Ld.name))),
      reaktionsZeile(s, 'kandidat', false),
      el('dl', { class: 'k-zahlen' },
        zelle(el('dt', null, mathe('Δ_{r}H°(l)')), el('dd', null, zahl(w(s.dRH_proH2), 1), einheit('\u00a0kJ/mol\u00a0H₂'))),
        zelle(el('dt', null, mathe('T_{eq}')), el('dd', null, zahl(C(E.gleichgewichtstemperatur(s)), 0), einheit('\u00a0°C'))),
        zelle(ref.zTlabel, el('dd', null, ref.zT, ref.zTE)),
        zelle(el('dt', null, 'Wärmebedarf'), el('dd', { class: 'k-q' }, el('span', null, ref.zQ, ref.zQE), ref.zSpur)),
        zelle(el('dt', null, 'H₂-Kapazität'), el('dd', null, zahl(E.h2Kapazitaet(Dd, K.atommassen), 2), einheit('\u00a0Gew.-%')))),
      el('i', { class: 'chevron', 'aria-hidden': 'true' })));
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
    mitTip(ref.zSpur.parentElement, () => tipSystem(R.erg.get(s.id)));
    kRefs.set(s.id, ref);
    return det;
  }

  /** größter Wärmebedarf der sichtbaren Systeme: gemeinsamer Maßstab der kleinen Balken in der Liste */
  function kandidatenMassstab() {
    const qs = sichtbar().map((s) => R.erg.get(s.id)).filter((e) => e.b.ok).map((e) => e.b.q.gesamt);
    return qs.length ? Math.max(...qs) : 1;
  }

  function aktualisiereKandidat(id, ref, qMax = kandidatenMassstab()) {
    const e = R.erg.get(id);
    if (zustand.modus === 'umsatz') {
      ref.zTlabel.textContent = 'Reaktortemperatur';
      ref.zT.textContent = e.b.ok ? zahl(C(e.b.T), 0) : '–';
      ref.zTE.textContent = e.b.ok ? '\u00a0°C' : '';
    } else {
      ref.zTlabel.textContent = 'Umsatz';
      ref.zT.textContent = e.b.ok ? zahl(e.b.X * 100, 1) : 'siedet';
      ref.zTE.textContent = e.b.ok ? '\u00a0%' : '';
    }
    ref.zQ.textContent = e.b.ok ? zahl(e.b.q.gesamt, 1) : '–';
    ref.zQE.hidden = !e.b.ok;
    ref.zSpur.replaceChildren(...(e.b.ok ? [segmentBalken(e.b, Math.max(qMax, e.b.q.gesamt), sysName(e.sys))] : []));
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
        rechenElement(`${zahl(Teq, 0)}\u00a0K (${zahl(C(Teq), 0)}\u00a0°C)`, mathe('Gleichgewichtstemperatur T_{eq}'), ['T_{eq} = Δ_{r}H°/Δ_{r}S° (Gl. 7)'])]
    ];
    if (s.Teq_lit) zeilen.push([{ ...GROESSEN.Teq_lit, name: 'laut Literatur' }, wertElement(s.Teq_lit, 'Teq_lit', s.kurz)]);
    if (s.dRH_g_proH2) zeilen.push([GROESSEN.dRH_g_proH2, wertElement(s.dRH_g_proH2, 'dRH_g_proH2', s.kurz)]);
    if (s.Teq_g_lit) zeilen.push([{ ...GROESSEN.Teq_g_lit, name: 'Gasphase, Literatur' }, wertElement(s.Teq_g_lit, 'Teq_g_lit', s.kurz)]);
    return el('div', { class: 'tabelle-rahmen' }, el('table', { class: 'daten' },
      el('tbody', null, zeilen.map(([g, wertEl]) => el('tr', null,
        el('th', { scope: 'row' }, mathe(g.sym), el('span', { class: 'einheit beschreibung' }, g.name)),
        el('td', { class: 'n' }, wertEl),
        el('td', { class: 'neben' }, g.einheit))))));
  }

  function stoffVergleichstabelle(Dd, Ld) {
    const keys = ['dfH_l', 'S_l', 'cp_l', 'cp_b', 'cp_theta', 'cp_g', 'dvapH', 'dvapS', 'dcp', 'Tm', 'dfusH', 'Tb'].filter((k) => Dd[k] || Ld[k]);
    const zeilen = keys.map((k) => el('tr', null,
      el('th', { scope: 'row' }, mathe(GROESSEN[k].sym),
        el('span', { class: 'einheit' }, GROESSEN[k].einheit, GROESSEN[k].zusatz ? ['; ', mathe(GROESSEN[k].zusatz)] : null)),
      el('td', { class: 'n' }, wertElement(Dd[k], k, Dd.name)),
      el('td', { class: 'n' }, wertElement(Ld[k], k, Ld.name))));
    const tb = (st) => E.siedetemperatur(st, 101325);
    zeilen.push(el('tr', null,
      el('th', { scope: 'row' }, mathe('T_{b} bei 101,3 kPa'), el('span', { class: 'einheit' }, 'K, berechnet')),
      el('td', { class: 'n' }, siedeElement(Dd, tb(Dd))),
      el('td', { class: 'n' }, siedeElement(Ld, tb(Ld)))));
    return el('div', { class: 'tabelle-rahmen' }, el('table', { class: 'daten' },
      el('thead', null, el('tr', null,
        el('th', { scope: 'col', class: 'links' }, 'Größe'),
        el('th', { scope: 'col' }, 'Diol', el('span', { class: 'einheit' }, Dd.kurzname)),
        el('th', { scope: 'col' }, 'Lacton', el('span', { class: 'einheit' }, Ld.kurzname)))),
      el('tbody', null, zeilen)));
  }

  function siedeElement(st, Tb) {
    const texte = ['Gl. (15)–(17) mit Δ_{vap}H°, Δ_{vap}S° und Δ_{l}^{g}c_{p}'];
    if (st.Tb) texte.push(`gemessen: ${zahl(st.Tb.w, 1)}\u00a0K [${st.Tb.q.map(quellenNr).join(', ')}]`);
    return rechenElement(zahl(Tb, 1), [mathe('Normalsiedetemperatur T_{b}'), `, ${st.name}`], texte);
  }
  /** Druck in kPa mit sinnvoller Stellenzahl */
  const kPaText = (pa) => {
    const k = pa / 1000;
    return zahl(k, k < 1 ? 3 : k < 10 ? 2 : 1);
  };

  function energieBlock(e) {
    if (!e.b.ok) return el('p', { class: 'neben' }, e.b.text);
    const b = e.b;
    const ref = R.ref;
    const mitRef = ref.b.ok && e.sys.id !== REF.id;
    const skala = Math.max(b.q.gesamt, mitRef ? ref.b.q.gesamt : 0);
    const balkenZeile = (bb, titel) => el('div', { class: 'balkenzeile' }, el('span', null, titel), segmentBalken(bb, skala, titel));
    const dl = waermeZeilen(e);
    dl.push(zustand.modus === 'umsatz'
      ? [el('dt', null, 'Reaktortemperatur'), el('dd', null, el('strong', null, zahl(C(b.T), 0)), '\u00a0°C')]
      : [el('dt', null, 'Gleichgewichtsumsatz'), el('dd', null, el('strong', null, zahl(b.X * 100, 1)), '\u00a0%')]);
    dl.push(el('dt', null, 'Dampf im H₂-Strom'), el('dd', null, el('strong', null, zahl(b.kgDampfJeKgH2, 2)), '\u00a0kg/kg\u00a0H₂'));
    if (e.sys.id !== REF.id) dl.push(el('dt', null, mathe('Δ_{r}H-Puffer'), infoKnopf(PUFFER_INFO)), el('dd', null, pufferInhalt(e)));
    // Stoffwerte bei Reaktortemperatur (ändern sich mit den Prozessparametern)
    const d = b.detail;
    const tr = `${zahl(C(b.T), 0)}\u00a0°C`;
    const dlT = [
      el('dt', null, mathe('Δ_{r}H')), el('dd', null, el('strong', null, zahl(d.dRH / 2000, 1)), '\u00a0kJ/mol\u00a0H₂',
        el('span', { class: 'neben' }, ` (298\u00a0K: ${zahl(d.dRH0 / 2000, 1)})`)),
      el('dt', null, mathe('c_{p}(l) des Diols')), el('dd', null, el('strong', null, zahl(d.cpDiolTR, 0)), '\u00a0J/(mol·K)',
        el('span', { class: 'neben' }, ` (Mittel ab Zulauf: ${zahl(d.cpDiolMittel, 0)})`)),
      el('dt', null, 'Diol-Zulauf'), el('dd', null, el('strong', null, zahl(d.nDiolJeH2, 3)), '\u00a0mol je mol\u00a0H₂'),
      el('dt', null, mathe('Δ_{vap}H Lacton / Diol')), el('dd', null, el('strong', null, `${zahl(d.hvL / 1000, 1)} / ${zahl(d.hvD / 1000, 1)}`), '\u00a0kJ/mol'),
      el('dt', null, mathe('p^{s} Lacton / Diol')), el('dd', null, el('strong', null, `${kPaText(b.pL)} / ${kPaText(b.pD)}`), '\u00a0kPa')
    ];
    return el('div', null,
      el('p', { class: 'k-bedingungen' }, bedingungenText()),
      el('div', { class: 'balkenpaar' }, balkenZeile(b, sysName(e.sys)), mitRef ? balkenZeile(ref.b, 'Referenz') : null),
      el('dl', { class: 'kennwerte' }, dl),
      el('h4', null, `Stoffwerte bei Reaktortemperatur (${tr})`),
      el('dl', { class: 'kennwerte' }, dlT),
      el('p', { class: 'mehr-zeile' },
        el('a', { class: 'mehr', href: adresse('methodik', 'rechenbeispiel', e.sys.id), 'data-nav': 'methodik/rechenbeispiel', 'data-sys': e.sys.id }, 'Rechenweg mit Zahlen')),
      b.warnungen.length ? el('ul', { class: 'k-bemerkungen neben' }, b.warnungen.map((t) => el('li', null, t))) : null);
  }

  /** Datenblatt eines Systems: Stoffe und Reaktion | Wärmebedarf | Stoffdaten, darunter die Bemerkungen */
  function datenblatt(s, ref) {
    ref.energie = el('div');
    const stoffe = el('div', null,
      el('h4', null, 'Stoffe'),
      stoffSteckbrief(D.stoffe[s.diol], 'Diol'),
      stoffSteckbrief(D.stoffe[s.lacton], 'Lacton'),
      el('h4', null, 'Reaktion'),
      reaktionsTabelle(s));
    const waerme = el('div', null, el('h4', null, 'Wärmebedarf bei den eingestellten Bedingungen'), ref.energie);
    const daten = el('div', null, el('h4', null, 'Stoffdaten der Reaktionspartner'), stoffVergleichstabelle(D.stoffe[s.diol], D.stoffe[s.lacton]));
    const bem = el('div', { class: 'k-voll' }, el('h4', null, 'Bemerkungen'),
      el('ul', { class: 'k-bemerkungen' }, s.bemerkungen.map((b) => el('li', null, mathe(b)))));
    return el('div', { class: 'k-blatt' }, stoffe, waerme, daten, bem);
  }

  function zeichneKandidaten() {
    if (!kandidatenGebaut) {
      baueKandidaten();
      kandidatenGebaut = true;
    }
    const alle = zustand.auswahl === 'alle';
    for (const s of D.systeme) if (s.gruppe === 'weitere') kRefs.get(s.id).det.hidden = !alle;
    document.getElementById('k-ausgeblendet').hidden = alle;
    const umsatz = zustand.modus === 'umsatz';
    kKopf.name.replaceChildren(umsatz ? mathe('T_{R}') : 'X');
    kKopf.einheit.textContent = umsatz ? '°C' : '%';
    const qMax = kandidatenMassstab();
    for (const [id, ref] of kRefs) aktualisiereKandidat(id, ref, qMax);
  }

  // ===========================================================================
  // 9  Stoffdaten
  // ===========================================================================
  let stoffdatenGebaut = false;
  const FORMEN = ['kreis', 'quadrat', 'dreieck', 'raute'];
  const DAMPF_STOFFE = [...new Set(D.messdaten.map((m) => m.stoff))];
  const CP_STOFFE = [...new Set(D.messdatenCp.filter((m) => m.stoff).map((m) => m.stoff))];
  // Stoffe in der Reihenfolge der Systeme (aufsteigend nach Δ_rH°)
  const STOFFGRUPPEN = [['diol', 'Diole', SYSTEME.map((s) => s.diol)], ['lacton', 'Lactone', SYSTEME.map((s) => s.lacton)]];

  /** Kopfzelle einer Stoffzeile: Name, Kurzname, Formel, CAS, Verweis auf das System */
  function stoffKopf(id) {
    const st = D.stoffe[id];
    const sys = SYSTEM_VON_STOFF[id];
    return el('th', { scope: 'row', class: 'links' }, el('strong', { class: 'nb' }, st.name),
      el('span', { class: 'stoff-unterzeile' }, `${st.kurzname}, `, summenformel(st.formel), `, CAS\u00a0${st.cas}, `,
        el('a', { href: adresse('kandidaten', sys.id), 'data-nav': `kandidaten/${sys.id}` }, sys.id === REF.id ? 'Referenzsystem' : `System\u00a0${sys.nr}`)));
  }

  /** Tabelle 1: Literatur- und Schätzwerte bei 298,15 K */
  function baueStoffdaten() {
    artLegende(document.getElementById('arten-legende'));
    const t = document.getElementById('stofftabelle');
    const spalten = ['dfH_l', 'S_l', 'cp_l', 'cp_b', 'dvapH', 'dvapS', 'dcp', 'Tm'];
    const kopf = el('tr', null,
      el('th', { scope: 'col', class: 'links' }, 'Stoff'),
      el('th', { scope: 'col' }, el('i', null, 'M'), el('span', { class: 'einheit' }, 'g/mol')),
      spalten.map((k) => el('th', { scope: 'col' }, mathe(GROESSEN[k].sym), el('span', { class: 'einheit' }, GROESSEN[k].einheit))));
    const body = el('tbody');
    for (const [, titel, ids] of STOFFGRUPPEN) {
      body.append(el('tr', { class: 'zwischen' }, el('th', { colspan: spalten.length + 2, scope: 'rowgroup', class: 'links' }, titel)));
      for (const id of ids) {
        const st = D.stoffe[id];
        body.append(el('tr', null,
          stoffKopf(id),
          el('td', { class: 'n' }, zahl(E.molmasse(st.formel, K.atommassen), 2)),
          spalten.map((k) => el('td', { class: 'n' }, wertElement(st[k], k, st.name)))));
      }
    }
    t.replaceChildren(el('caption', { class: 'visuell-versteckt' }, 'Stoffdaten der Diole und Lactone bei 298,15 K'), el('thead', null, kopf), body);

    const feld = document.getElementById('stoffT-zahl');
    feld.value = zustand.stoffT_C;
    const uebernehmen = (streng) => {
      const v = parseFloat(feld.value);
      if (!Number.isFinite(v)) return;
      if (!streng && (v < 0 || v > 300)) return;
      zustand.stoffT_C = begrenze(v, [0, 300]);
      if (streng) feld.value = zustand.stoffT_C;
      stoffTabelleT();
    };
    feld.addEventListener('input', () => uebernehmen(false));
    feld.addEventListener('change', () => uebernehmen(true));
  }

  /** Tabelle 2: mit den Modellgleichungen berechnete Stoffwerte bei der gewählten Temperatur */
  function stoffTabelleT() {
    const T = KV(zustand.stoffT_C);
    const tText = `${zahlKurz(zustand.stoffT_C)}\u00a0°C`;
    const kopf = el('tr', null,
      el('th', { scope: 'col', class: 'links' }, 'Stoff'),
      el('th', { scope: 'col' }, mathe('c_{p}(l, T)'), el('span', { class: 'einheit' }, 'J/(mol·K)')),
      el('th', { scope: 'col' }, mathe('c_{p}(l, T) / c_{p}(l, 298\u00a0K)'), el('span', { class: 'einheit' }, '–')),
      el('th', { scope: 'col' }, mathe('Δ_{vap}H(T)'), el('span', { class: 'einheit' }, 'kJ/mol')),
      el('th', { scope: 'col' }, mathe('Δ_{vap}H(T) / Δ_{vap}H°'), el('span', { class: 'einheit' }, '–')),
      el('th', { scope: 'col' }, mathe('p^{s}(T)'), el('span', { class: 'einheit' }, 'kPa')),
      el('th', { scope: 'col' }, mathe('T_{b} bei 101,3\u00a0kPa'), el('span', { class: 'einheit' }, 'K')));
    const body = el('tbody');
    for (const [, titel, ids] of STOFFGRUPPEN) {
      body.append(el('tr', { class: 'zwischen' }, el('th', { colspan: 7, scope: 'rowgroup', class: 'links' }, titel)));
      for (const id of ids) {
        const st = D.stoffe[id];
        const cp = E.cpFluessig(st, T);
        const hv = E.dvapH(st, T) / 1000;
        const ps = E.dampfdruck(st, T);
        const form = st.cp_theta
          ? `Gl. (11): c_{p}(l) = ${zahl(w(st.cp_l), 1)} + ${zahl(w(st.cp_b), 3)}·τ·(1 − τ/${zahl(w(st.cp_theta), 0)}\u00a0K) mit τ = T − 298,15\u00a0K`
          : `Gl. (11) ohne Krümmung: c_{p}(l) = ${zahl(w(st.cp_l), 1)} + ${zahl(w(st.cp_b), 3)}·τ mit τ = T − 298,15\u00a0K`;
        body.append(el('tr', null,
          stoffKopf(id),
          el('td', { class: 'n' }, rechenElement(zahl(cp, 1), [mathe('Wärmekapazität c_{p}(l)'), ` bei ${tText}, ${st.name}`], [form])),
          el('td', { class: 'n' }, zahl(cp / w(st.cp_l), 2)),
          el('td', { class: 'n' }, rechenElement(zahl(hv, 1), [mathe('Verdampfungsenthalpie Δ_{vap}H'), ` bei ${tText}, ${st.name}`],
            [`Gl. (16): ${zahl(w(st.dvapH), 1)} + (${zahl(w(st.dcp), 1)}/1000)·(T − 298,15\u00a0K)`])),
          el('td', { class: 'n' }, zahl(hv / w(st.dvapH), 2)),
          el('td', { class: 'n' }, rechenElement(kPaText(ps), [mathe('Dampfdruck p^{s}'), ` bei ${tText}, ${st.name}`],
            ['Gl. (15)–(17)', ps > 101325 ? 'Über 101,3 kPa: Der Stoff siedet bei dieser Temperatur unter Normaldruck.' : null].filter(Boolean))),
          el('td', { class: 'n' }, siedeElement(st, E.siedetemperatur(st, 101325)))));
      }
    }
    document.getElementById('stofftabelle-T').replaceChildren(
      el('caption', { class: 'visuell-versteckt' }, `Berechnete Stoffwerte bei ${tText}`), el('thead', null, kopf), body);
  }

  function formSymbol(form, x, y, r) {
    switch (form) {
      case 'quadrat': return sv('rect', { x: x - r + 0.5, y: y - r + 0.5, width: 2 * r - 1, height: 2 * r - 1 });
      case 'dreieck': return sv('path', { d: `M${x},${y - r - 0.8}L${x + r + 0.6},${y + r * 0.8}L${x - r - 0.6},${y + r * 0.8}Z` });
      case 'raute': return sv('path', { d: `M${x},${y - r - 1}L${x + r + 0.6},${y}L${x},${y + r + 1}L${x - r - 0.6},${y}Z` });
      default: return sv('circle', { cx: x, cy: y, r });
    }
  }

  /** Druck mit drei gültigen Ziffern, unter 1 kPa in Pa */
  function druckText(pa) {
    if (pa < 1000) return `${zahl(pa, pa < 10 ? 2 : pa < 100 ? 1 : 0)}\u00a0Pa`;
    const k = pa / 1000;
    return `${zahl(k, k < 10 ? 2 : k < 100 ? 1 : 0)}\u00a0kPa`;
  }

  /** Umschalter für den Stoff eines Vergleichsdiagramms */
  function stoffAuswahl(zielId, ids, aktiv, setzen) {
    document.getElementById(zielId).replaceChildren(...ids.map((id) =>
      el('button', { type: 'button', 'aria-pressed': String(id === aktiv), onclick: () => setzen(id) }, D.stoffe[id].kurzname)));
  }

  /**
   * Vergleich eines Stoffmodells mit Messreihen: oben die Größe über der Temperatur (Modelllinie und
   * Messpunkte), unten die Abweichung des Modells in Prozent, darunter eine Tabelle je Datensatz.
   * cfg: { ziel, legende, tabelle, st, saetze, modell(T), skala, yLog, yTitel, groesse, modellName, wertText(y), fuss,
   *        xBereich: [min, max] in °C (optional; die Modelllinie reicht dann über die Messwerte hinaus), abwMin }
   */
  function vergleichsDiagramm(cfg) {
    const { st } = cfg;
    const saetze = cfg.saetze.map((m, i) => ({ m, form: FORMEN[i % FORMEN.length], quelle: D.quellen[m.q[0]] }));
    const punkte = [];
    for (const sa of saetze) {
      for (const [T, y] of sa.m.punkte) {
        const ym = cfg.modell(T);
        punkte.push({ sa, T, y, ym, abw: (ym / y - 1) * 100 });
      }
    }

    const symbol = (form) => {
      const g = sv('svg', { width: 14, height: 14, viewBox: '0 0 14 14', 'aria-hidden': 'true' });
      const f = formSymbol(form, 7, 7, 4.5);
      f.setAttribute('class', 'mess');
      g.append(f);
      return g;
    };
    cfg.legende.replaceChildren(el('div', { class: 'legende' },
      el('span', null, el('i', { class: 'linie', style: '--c:var(--tinte)' }), cfg.modellName),
      saetze.map((sa) => el('span', null, symbol(sa.form), `${sa.quelle.kurz} (${sa.m.methode}, ${sa.m.punkte.length} Werte)`))));

    const W = Math.max(320, Math.round(cfg.ziel.clientWidth || 800));
    const m = { l: 52, r: 16, o: 30, u: 42 };
    const h1 = W < 520 ? 200 : 240;
    const h2 = 130;
    const luecke = 40;
    const H = m.o + h1 + luecke + h2 + m.u;
    const Ts = punkte.map((p) => C(p.T));
    const xb = cfg.xBereich || [Infinity, -Infinity];
    const ax = schoeneAchse(Math.min(Math.min(...Ts) - 2, xb[0]), Math.max(Math.max(...Ts) + 2, xb[1]), W < 520 ? 4 : 8);
    const xS = (t) => m.l + ((t - ax.min) / (ax.max - ax.min)) * (W - m.l - m.r);
    const modell = [];
    for (let i = 0; i <= 90; i++) {
      const t = ax.min + ((ax.max - ax.min) * i) / 90;
      modell.push({ t, y: cfg.modell(KV(t)) * cfg.skala });
    }
    const alleY = [...punkte.map((p) => p.y * cfg.skala), ...modell.map((x) => x.y)];
    let yO;
    let yTicks;
    let yFmt;
    if (cfg.yLog) {
      const lo = Math.floor(Math.log10(Math.min(...alleY)));
      let hi = Math.ceil(Math.log10(Math.max(...alleY)));
      if (hi === lo) hi = lo + 1;
      yO = (y) => m.o + h1 - ((Math.log10(y) - lo) / (hi - lo)) * h1;
      yTicks = [];
      for (let k = lo; k <= hi; k++) yTicks.push(10 ** k);
      yFmt = (y) => zahl(y, Math.max(0, -Math.round(Math.log10(y))));
    } else {
      const ay = schoeneAchse(Math.min(...alleY), Math.max(...alleY), 5);
      yO = (y) => m.o + h1 - ((y - ay.min) / (ay.max - ay.min)) * h1;
      yTicks = ay.ticks;
      yFmt = (y) => zahl(y, ay.schritt < 1 ? 1 : 0);
    }
    const dMax = Math.max(cfg.abwMin || 2, ...punkte.map((p) => Math.abs(p.abw)));
    const ad = schoeneAchse(-dMax, dMax, 4);
    const y0 = m.o + h1 + luecke;
    const yU = (d) => y0 + h2 - ((d - ad.min) / (ad.max - ad.min)) * h2;

    const svg = sv('svg', {
      viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img',
      'aria-label': `${cfg.groesse} von ${st.name}: Modell und ${punkte.length} Vergleichswerte; darunter die Abweichung des Modells in Prozent. Die Zahlen stehen in der Tabelle darunter.`
    });
    // oberes Feld
    for (const t of yTicks) {
      const y = yO(t);
      svg.append(
        sv('line', { class: 'gitter', x1: m.l, x2: W - m.r, y1: y, y2: y }),
        sv('text', { class: 'ax-text', x: m.l - 8, y: y + 4, 'text-anchor': 'end' }, yFmt(t)));
    }
    svg.append(
      sv('text', { class: 'ax-titel', x: 0, y: m.o - 14 }, cfg.yTitel),
      sv('line', { class: 'ax-linie', x1: m.l, x2: W - m.r, y1: m.o + h1, y2: m.o + h1 }),
      sv('path', { class: 'l-modell', d: modell.map((x, i) => `${i ? 'L' : 'M'}${xS(x.t).toFixed(1)},${yO(x.y).toFixed(1)}`).join('') }));
    // unteres Feld
    for (const t of ad.ticks) {
      const y = yU(t);
      svg.append(
        sv('line', { class: t === 0 ? 'null-linie' : 'gitter', x1: m.l, x2: W - m.r, y1: y, y2: y }),
        sv('text', { class: 'ax-text', x: m.l - 8, y: y + 4, 'text-anchor': 'end' }, zahl(t, ad.schritt < 1 ? 1 : 0, t !== 0)));
    }
    svg.append(sv('text', { class: 'ax-titel', x: 0, y: y0 - 14 }, 'Abweichung des Modells vom Vergleichswert in %'));
    for (const t of ax.ticks) {
      if (t < ax.min || t > ax.max) continue;
      svg.append(sv('text', { class: 'ax-text', x: xS(t), y: y0 + h2 + 18, 'text-anchor': 'middle' }, zahl(t, 0)));
    }
    svg.append(sv('text', { class: 'ax-titel', x: m.l + (W - m.l - m.r) / 2, y: H - 4, 'text-anchor': 'middle' }, 'Temperatur in °C'));
    // Messpunkte
    for (const pt of punkte) {
      pt.oben = formSymbol(pt.sa.form, xS(C(pt.T)), yO(pt.y * cfg.skala), 4);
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
          { wert: cfg.wertText(pt.y), label: pt.sa.m.methode === 'empfohlene Werte' ? 'empfohlen' : 'gemessen' },
          { wert: cfg.wertText(pt.ym), label: 'Modell' },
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
        const d = Math.hypot(xS(C(pt.T)) - sx, (imUnteren ? yU(pt.abw) : yO(pt.y * cfg.skala)) - sy);
        if (d < bd) {
          bd = d;
          best = pt;
        }
      }
      setze(bd <= 24 ? best : null, ev);
    });
    fang.addEventListener('pointerleave', () => setze(null));
    cfg.ziel.replaceChildren(svg);

    // Tabelle: Abweichungen je Datensatz (zugleich Tabellenansicht des Diagramms)
    const zeilen = saetze.map((sa) => {
      const a = punkte.filter((p) => p.sa === sa).map((p) => p.abw);
      const Ts2 = sa.m.punkte.map((p) => p[0]);
      return el('tr', null,
        el('th', { scope: 'row', class: 'links' }, `[${quellenNr(sa.m.q[0])}] ${sa.quelle.kurz}`, el('span', { class: 'einheit beschreibung' }, sa.m.methode)),
        el('td', { class: 'n' }, String(a.length)),
        el('td', { class: 'n' }, `${zahl(Math.min(...Ts2), 1)} … ${zahl(Math.max(...Ts2), 1)}`),
        el('td', { class: 'n' }, zahl(a.reduce((x, y) => x + y, 0) / a.length, 1, true)),
        el('td', { class: 'n' }, `${zahl(Math.min(...a), 1, true)} … ${zahl(Math.max(...a), 1, true)}`));
    });
    cfg.tabelle.replaceChildren(
      el('caption', { class: 'visuell-versteckt' }, `Abweichung des Modells für ${cfg.groesse} von ${st.name}`),
      el('thead', null, el('tr', null,
        el('th', { scope: 'col', class: 'links' }, 'Quelle', el('span', { class: 'einheit' }, 'Methode')),
        el('th', { scope: 'col' }, 'Werte'),
        el('th', { scope: 'col' }, 'Temperatur\u00adbereich', el('span', { class: 'einheit' }, 'K')),
        el('th', { scope: 'col' }, 'Mittlere Abweichung', el('span', { class: 'einheit' }, '%')),
        el('th', { scope: 'col' }, 'Spanne', el('span', { class: 'einheit' }, '%')))),
      el('tbody', null, zeilen, el('tr', null, el('th', { scope: 'row', class: 'links' }, cfg.fuss[0]), el('td', { class: 'links', colspan: 4 }, cfg.fuss[1]))));
  }

  function dampfDiagramm() {
    const st = D.stoffe[zustand.dampfStoff];
    stoffAuswahl('dampf-wahl', DAMPF_STOFFE, zustand.dampfStoff, (id) => {
      zustand.dampfStoff = id;
      dampfDiagramm();
    });
    const tbMod = E.siedetemperatur(st, 101325);
    vergleichsDiagramm({
      ziel: document.getElementById('dampf-diagramm'), legende: document.getElementById('dampf-legende'), tabelle: document.getElementById('dampf-tabelle'),
      st, saetze: D.messdaten.filter((x) => x.stoff === zustand.dampfStoff),
      modell: (T) => E.dampfdruck(st, T), skala: 1 / 1000, yLog: true,
      yTitel: 'Dampfdruck in kPa (logarithmisch)', groesse: 'Dampfdruck', modellName: 'Modell, Gl. (15)–(17)',
      wertText: druckText,
      fuss: ['Normalsiedetemperatur', `Modell ${zahl(tbMod, 1)}\u00a0K${st.Tb ? `, gemessen ${zahl(st.Tb.w, 1)}\u00a0K [${st.Tb.q.map(quellenNr).join(', ')}]` : ', kein Messwert hinterlegt'}`]
    });
  }

  function cpDiagramm() {
    const st = D.stoffe[zustand.cpStoff];
    stoffAuswahl('cp-wahl', CP_STOFFE, zustand.cpStoff, (id) => {
      zustand.cpStoff = id;
      cpDiagramm();
    });
    const koeff = `c_{p}(l, 298\u00a0K) = ${zahl(w(st.cp_l), 1)}\u00a0J/(mol·K), b = ${zahl(w(st.cp_b), 3)}\u00a0J/(mol·K²), ` +
      (st.cp_theta ? `θ = ${zahl(w(st.cp_theta), 0)}\u00a0K` : 'ohne Krümmung') + (st.cp_b.anm ? `; b ${st.cp_b.anm}` : '');
    vergleichsDiagramm({
      ziel: document.getElementById('cp-diagramm'), legende: document.getElementById('cp-legende'), tabelle: document.getElementById('cp-tabelle'),
      st, saetze: D.messdatenCp.filter((x) => x.stoff === zustand.cpStoff),
      modell: (T) => E.cpFluessig(st, T), skala: 1, yLog: false, abwMin: 1, xBereich: [0, 250],
      yTitel: 'Wärmekapazität der Flüssigkeit in J/(mol·K)', groesse: 'Wärmekapazität', modellName: 'Modell, Gl. (11)',
      wertText: (y) => `${zahl(y, 1)}\u00a0J/(mol·K)`,
      fuss: ['Koeffizienten', mathe(koeff)]
    });
  }

  function zeichneStoffdaten() {
    if (!stoffdatenGebaut) {
      baueStoffdaten();
      stoffdatenGebaut = true;
    }
    const teil = zustand.stoffTeil;
    for (const t of STOFF_TEILE) document.getElementById(`stoff-${t}`).hidden = t !== teil;
    for (const a of document.querySelectorAll('#stoff-reiter a')) {
      if (a.dataset.teil === teil) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
      a.setAttribute('href', adresse('stoffdaten', a.dataset.teil));
    }
    // Diagramme messen ihre Breite am sichtbaren Element und werden deshalb erst hier gezeichnet
    if (teil === 'temperatur') stoffTabelleT();
    if (teil === 'modell') {
      cpDiagramm();
      dampfDiagramm();
    }
  }

  // ===========================================================================
  // 10  Methodik und Quellen
  // ===========================================================================
  let methodikGebaut = false;
  let quellenGebaut = false;

  function baueMethodik() {
    document.getElementById('arten-legende-methodik').replaceChildren(el('ul', null,
      ['mess', 'ausw', 'schaetz', 'rechnung'].map((a) => el('li', null,
        el('i', { class: `art ${a}`, 'aria-hidden': 'true' }), el('strong', null, ART[a]), `: ${ART_TEXT[a]}`))));
    const refH = zahl(w(REF.dRH_proH2), 1);
    const sl = SYSTEME.filter((s) => s.gruppe === 'shortlist').map((s) => `${s.nr} (${zahl(w(s.dRH_proH2), 1)})`);
    const weitere = SYSTEME.filter((s) => s.gruppe === 'weitere').map((s) => `${s.nr} (${zahl(w(s.dRH_proH2), 1)})`);
    document.getElementById('shortlist-text').replaceChildren(mathe(
      `Die Shortlist enthält alle R-substituierten Systeme aus Siewert et al. (Energy & Fuels 2026), deren Reaktionsenthalpie in der flüssigen Phase unter der Referenz BDO/GBL liegt (Δ_{r}H°(l) < ${refH}\u00a0kJ/mol\u00a0H₂): ${aufzaehlung(sl)}. ` +
      `Das unsubstituierte Stammsystem 1,5-Pentandiol/δ-Valerolacton (R1) dient als Vergleich. Über der Referenz liegen ${aufzaehlung(weitere)}\u00a0kJ/mol\u00a0H₂; sie erscheinen mit „Alle“ in der Parameterleiste. Alle Listen und Diagramme sind aufsteigend nach Δ_{r}H° geordnet.`));
    document.getElementById('hinweise').replaceChildren(...D.hinweise.map((h) => el('div', { class: 'hinweis' },
      el('h4', null, mathe(h.titel)),
      el('p', null, mathe(h.text)),
      el('p', { class: 'neben' }, `Quellen: ${h.q.map((q) => `[${quellenNr(q)}] ${D.quellen[q].kurz}`).join('; ')}`))));

    // Spannen über alle Systeme bei den Voreinstellungen
    const vor = { modus: V.modus, X: V.X, T: KV(V.T_C), p: V.p_bar * 1e5, Tzulauf: KV(V.T0_C), eta: V.eta };
    const kirchhoff = [];
    const dTeq = [];
    for (const sy of D.systeme) {
      const bil = E.bilanz(sy, D.stoffe, vor, K);
      if (bil.ok) kirchhoff.push((bil.detail.dRH0 - bil.detail.dRH) / 2000);
      dTeq.push(E.temperaturK1(sy, D.stoffe[sy.diol], D.stoffe[sy.lacton], K) - E.gleichgewichtstemperatur(sy));
    }
    document.getElementById('kirchhoff-spanne').textContent =
      `Bei den Voreinstellungen (${zahlKurz(V.X * 100)}\u00a0% Umsatz, ${zahlKurz(V.p_bar)}\u00a0bar) liegt die Reaktionsenthalpie bei Reaktortemperatur je nach System um ` +
      `${zahl(Math.min(...kirchhoff), 1)} bis ${zahl(Math.max(...kirchhoff), 1)}\u00a0kJ je mol\u00a0H₂ unter dem Wert bei 298\u00a0K.`;
    document.getElementById('teq-abweichung').textContent =
      `Mit temperaturabhängigen Reaktionsgrößen (Gl. 12 und 13) liegt die Temperatur, bei der K = 1 ist, um ${zahl(Math.min(...dTeq), 1)} bis ${zahl(Math.max(...dTeq), 1)}\u00a0K höher; das Rechenbeispiel nennt beide Werte.`;

    // Einfluss von Dampf und Kirchhoff-Korrektur auf die Reaktortemperatur, Referenz bei den Voreinstellungen
    const refB = E.bilanz(REF, D.stoffe, vor, K);
    if (refB.ok) {
      const zielK = Math.log(V.X / (1 - V.X)) + 2 * Math.log(vor.p / E.P0);
      const ohneDampf = E.bisektion((T) => E.lnK(REF, D.stoffe[REF.diol], D.stoffe[REF.lacton], T, K) - zielK, 150, 1200);
      document.getElementById('dampf-effekt').textContent =
        `Beispiel Referenz bei ${zahlKurz(V.X * 100)}\u00a0% Umsatz und ${zahlKurz(V.p_bar)}\u00a0bar: Gl. (8) ergibt ${zahl(refB.detail.TohneDampf, 1)}\u00a0K. ` +
        `Mit temperaturabhängigen Reaktionsgrößen, aber ohne Dampf, wären es ${zahl(ohneDampf, 1)}\u00a0K. Der Dampf verdünnt den Wasserstoff und senkt die nötige Temperatur auf ` +
        `${zahl(refB.T, 1)}\u00a0K (${zahl(C(refB.T), 1)}\u00a0°C).`;
    }

    // Beispiel zum Bezug auf 1 mol H2 (feste Bedingungen, unabhängig von der Parameterleiste)
    const par = { modus: 'temperatur', T: KV(130), p: 1e5, Tzulauf: KV(25), eta: 0 };
    const sysVon = (id) => D.systeme.find((s) => s.id === id);
    const a = E.bilanz(sysVon('R1'), D.stoffe, par, K);
    const b = E.bilanz(sysVon('R4'), D.stoffe, par, K);
    const ziel = document.getElementById('beispiel-umsatz');
    if (a.ok && b.ok) {
      ziel.replaceChildren(mathe(
        `Beispiel bei 130\u00a0°C, 1\u00a0bar und 25\u00a0°C Zulauf: Das Diol von R4 (3-Methyl-1,5-hexandiol) hat die höhere Wärmekapazität als das von R1 (1,5-Pentandiol), im Mittel ${zahl(b.detail.cpDiolMittel, 0)} gegenüber ${zahl(a.detail.cpDiolMittel, 0)}\u00a0J/(mol·K). ` +
        `Je mol Diol sind das ${zahl(b.detail.hDiol / 1000, 1)} gegenüber ${zahl(a.detail.hDiol / 1000, 1)}\u00a0kJ. R1 erreicht bei dieser Temperatur aber nur ${zahl(a.X * 100, 0)}\u00a0% Umsatz, R4 ${zahl(b.X * 100, 1)}\u00a0%. ` +
        `Je mol H₂ müssen deshalb bei R1 ${zahl(a.detail.nDiolJeH2, 2)}\u00a0mol Diol aufgeheizt werden, bei R4 nur ${zahl(b.detail.nDiolJeH2, 2)}\u00a0mol: q_{A} = ${zahl(a.q.vorheizen, 1)}\u00a0kJ für R1 und ${zahl(b.q.vorheizen, 1)}\u00a0kJ für R4. ` +
        'Bei gleichem Umsatz braucht das größere Molekül dagegen stets mehr Aufheizwärme.'));
    }
  }

  // ----- Bilanzskizze: Stoffströme und die drei Wärmeanteile, mit den Zahlen des ausgewählten Systems -----
  /** SVG-Text; _{…} wird tiefgestellt */
  function svText(attrs, text) {
    const t = sv('text', attrs);
    const re = /_\{([^}]*)\}/g;
    let i = 0;
    let tief = false;
    let m;
    const normal = (stueck) => {
      t.append(sv('tspan', tief ? { dy: -3 } : null, stueck));
      tief = false;
    };
    while ((m = re.exec(text)) !== null) {
      if (m.index > i) normal(text.slice(i, m.index));
      t.append(sv('tspan', { dy: tief ? 0 : 3, 'font-size': '0.74em' }, m[1]));
      tief = true;
      i = re.lastIndex;
    }
    if (i < text.length) normal(text.slice(i));
    return t;
  }

  function zeichneBilanz() {
    const e = R.erg.get(gewaehltId());
    const s = e.sys;
    const b = e.b;
    const ok = b.ok;
    const W = 664;
    const H = 314;
    const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img',
      'aria-label': 'Bilanzraum: Das flüssige Diol wird im Vorwärmer auf Reaktortemperatur gebracht und im Reaktor zu Lacton und Wasserstoff umgesetzt. ' +
        'Der Wasserstoff verlässt den Reaktor gesättigt mit Diol- und Lactondampf. Wärme wird für das Aufheizen, die Reaktion und die Verdampfung zugeführt.' });
    const spitze = (x, y) => sv('path', { class: 'bz-spitze', d: `M${x},${y}l-10,-5v10z` });
    const text = (x, y, inhalt, klasse = '', anker = 'start') => svText({ class: `bz-text ${klasse}`.trim(), x, y, 'text-anchor': anker }, inhalt);

    // Bilanzraum und Apparate
    svg.append(
      sv('rect', { class: 'bz-raum', x: 104, y: 62, width: 372, height: 150, rx: 8 }),
      text(114, 80, 'Bilanzraum', 'klein'),
      sv('rect', { class: 'bz-kasten', x: 124, y: 110, width: 106, height: 58, rx: 5 }),
      text(177, 144, 'Vorwärmer', 'fett', 'middle'),
      sv('rect', { class: 'bz-kasten', x: 298, y: 88, width: 152, height: 102, rx: 5 }),
      text(374, 122, 'Reaktor', 'fett', 'middle'),
      text(374, 144, ok ? `T_{R} = ${zahl(C(b.T), 0)}\u00a0°C` : 'T_{R}', '', 'middle'),
      text(374, 166, `p = ${zahlKurz(zustand.p_bar)}\u00a0bar`, '', 'middle'));
    // Stoffströme
    svg.append(
      sv('path', { class: 'bz-strom', d: 'M12,139H116' }), spitze(124, 139),
      text(12, 128, 'Diol (l)', 'fett'),
      text(12, 158, `T_{Z} = ${zahl(zustand.T0_C, 0)}\u00a0°C`),
      sv('path', { class: 'bz-strom', d: 'M230,139H290' }), spitze(298, 139),
      sv('path', { class: 'bz-strom', d: 'M374,88V34H486' }), spitze(494, 34),
      text(503, 30, 'H₂ (g)', 'fett'),
      text(503, 48, 'gesättigt mit Diol- und', 'klein'),
      text(503, 64, 'Lactondampf', 'klein'),
      sv('path', { class: 'bz-strom', d: 'M450,139H486' }), spitze(494, 139),
      text(503, 135, 'Lacton (l)', 'fett'),
      text(503, 153, 'mit Rest-Diol (l),', 'klein'),
      text(503, 169, ok ? `Umsatz X = ${zustand.modus === 'umsatz' ? zahlKurz(b.X * 100) : zahl(b.X * 100, 1)}\u00a0%` : 'Umsatz X', 'klein'));
    // Wärmeströme: Farben wie im Balkendiagramm; die Beschriftung bleibt in Textfarbe
    const waerme = (x, yZiel, k, symbol, wert, name, zusatz) => {
      svg.append(
        sv('path', { class: 'bz-waerme', style: `--c:${k.farbe}`, d: `M${x},254V${yZiel + 12}` }),
        sv('path', { class: 'bz-waerme-spitze', style: `--c:${k.farbe}`, d: `M${x},${yZiel + 2}l-8,12h16z` }),
        text(x, 274, ok ? `${symbol} = ${zahl(wert, 1)}\u00a0kJ` : symbol, 'gross', 'middle'),
        text(x, 292, name, 'klein', 'middle'));
      if (zusatz) svg.append(text(x, 308, zusatz, 'klein', 'middle'));
    };
    waerme(177, 168, KOMPONENTEN[1], 'q_{A}', ok ? KOMPONENTEN[1].wert(b) : 0, 'Aufheizen des Zulaufs',
      zustand.eta > 0 ? `nach ${zahl(zustand.eta * 100, 0)}\u00a0% Wärmerückgewinnung` : null);
    waerme(326, 190, KOMPONENTEN[0], 'q_{R}', ok ? b.q.reaktion : 0, 'Reaktion');
    waerme(424, 190, KOMPONENTEN[2], 'q_{V}', ok ? b.q.verdampfung : 0, 'Verdampfung');
    document.getElementById('bilanz-skizze').replaceChildren(svg);

    const fuss = document.getElementById('bilanz-text');
    if (ok) {
      const qA = KOMPONENTEN[1].wert(b);
      fuss.replaceChildren(mathe(
        `Bilanzraum der Rechnung, bezogen auf 1\u00a0mol freigesetzten Wasserstoff, mit den Werten für ${sysVoll(s)} bei den eingestellten Bedingungen: ` +
        `q = q_{R} + q_{A} + q_{V} = ${zahl(b.q.reaktion, 1)} + ${zahl(qA, 1)} + ${zahl(b.q.verdampfung, 1)} = ${zahl(b.q.gesamt, 1)}\u00a0kJ je mol\u00a0H₂. ` +
        'Die Farben der Wärmeströme entsprechen dem Balkendiagramm der Übersicht.'));
    } else {
      fuss.replaceChildren(`Bilanzraum der Rechnung. ${sysVoll(s)}: ${b.text}`);
    }
  }

  // ----- Inhaltsverzeichnis der Methodik: Der gerade gelesene Abschnitt ist markiert -----
  const M_ABSCHNITTE = [...document.querySelectorAll('.inhalt a')].map((a) => ({ a, ziel: document.getElementById(a.dataset.nav.split('/')[1]) })).filter((m) => m.ziel);
  function markiereAbschnitt() {
    if (zustand.ansicht !== 'methodik' || !M_ABSCHNITTE.length) return;
    const grenze = leistenHoehe + 90;
    let aktiv = M_ABSCHNITTE[0];
    for (const m of M_ABSCHNITTE) if (m.ziel.getBoundingClientRect().top <= grenze) aktiv = m;
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) aktiv = M_ABSCHNITTE[M_ABSCHNITTE.length - 1];
    for (const m of M_ABSCHNITTE) {
      if (m === aktiv) m.a.setAttribute('aria-current', 'location');
      else m.a.removeAttribute('aria-current');
    }
  }

  // ----- Rechenbeispiel mit den Zahlen des ausgewählten Systems -----
  const rbZeile = (groesse, rechnung, ergebnis) => el('tr', null,
    el('th', { scope: 'row', class: 'links' }, groesse), el('td', { class: 'links rb-rechnung' }, rechnung), el('td', { class: 'n fett' }, ergebnis));
  const rbSchritt = (nr, titel, zeilen) => [
    el('tr', { class: 'zwischen' }, el('th', { colspan: 3, scope: 'rowgroup', class: 'links' }, `Schritt ${nr}: `, titel)),
    ...zeilen];

  function zeichneRechenbeispiel() {
    const gew = gewaehltId();
    const e = R.erg.get(gew);
    const s = e.sys;
    const Dd = D.stoffe[s.diol];
    const L = D.stoffe[s.lacton];
    document.getElementById('rb-wahl').replaceChildren(
      el('label', { for: 'rb-system' }, 'System'),
      el('select', { id: 'rb-system', 'data-fokus': 'rb-system', onchange: (ev) => waehle(ev.target.value) },
        sichtbar().map((x) => el('option', { value: x.id, selected: x.id === gew }, `${sysName(x)}: ${x.kurz}`))));
    document.getElementById('rb-bedingungen').textContent =
      `${sysVoll(s)}; ${bedingungenText()}. Die Werte folgen der Parameterleiste oben.`;
    const tab = document.getElementById('rb-tabelle');
    const diagramm = document.getElementById('rb-diagramm');
    if (!e.b.ok) {
      tab.replaceChildren(el('tbody', null, el('tr', null, el('td', { class: 'links' }, e.b.text, ' Bitte eine niedrigere Temperatur oder einen höheren Druck einstellen.'))));
      diagramm.replaceChildren();
      document.getElementById('rb-legende').replaceChildren();
      gleichgewichtsTabelle(null);
      return;
    }
    const b = e.b;
    const d = b.detail;
    const umsatz = zustand.modus === 'umsatz';
    const sh = K.shomateH2;
    const T = b.T;
    const X = b.X;
    const kJ = (x, st = 2) => zahl(x / 1000, st);
    const plus = (x, st = 2) => `${x < 0 ? '−' : '+'} ${zahl(Math.abs(x), st)}`;
    /** Druck in kPa mit vier gültigen Ziffern, damit sich die Zeilen von Hand nachrechnen lassen */
    const kPa = (pa) => {
      const k = pa / 1000;
      return zahl(k, Math.min(6, Math.max(0, 3 - Math.floor(Math.log10(Math.abs(k))))));
    };
    // Der Zielumsatz ist auf drei Stellen genau vorgegeben; ein berechneter Umsatz wird so genau gezeigt,
    // dass auch 1 − X drei gültige Ziffern hat (sonst ließe sich die Probe nicht nachrechnen)
    const xStellen = umsatz ? 3 : Math.min(8, Math.max(4, 2 - Math.floor(Math.log10(1 - X))));
    const xT = zahl(X, xStellen);
    const restT = zahl(1 - X, xStellen);
    const verh = X / (1 - X);
    const TR = `${zahl(T, 2)}\u00a0K`;
    const dT = T - E.T0;
    const zeilen = [];
    let nr = 0;
    const schritt = (titel, inhalt) => zeilen.push(rbSchritt(++nr, titel, inhalt));

    schritt('Standardreaktionsgrößen bei 298,15\u00a0K', [
      rbZeile(mathe('Δ_{r}H°'), `2 × ${zahl(d.dRH0 / 2000, 1)}\u00a0kJ/mol\u00a0H₂ (Literaturwert je mol\u00a0H₂)`, `${kJ(d.dRH0)}\u00a0kJ/mol`),
      rbZeile(mathe('Δ_{r}S°'), s.id === REF.id
        ? `Gl. (3): ${zahl(w(L.S_l), 1)} + 2 × ${zahl(K.S_H2, 2)} − ${zahl(w(Dd.S_l), 1)}`
        : 'Literaturwert (Siewert et al. 2026, Tab. 8)', `${zahl(d.dRS0, 2)}\u00a0J/(mol·K)`)
    ]);

    schritt('Gleichgewichtstemperatur (Kennzahl), Gl. (7)', [
      rbZeile(mathe('T_{eq} = Δ_{r}H°/Δ_{r}S°'), `${zahl(d.dRH0, 0)}\u00a0J/mol ÷ ${zahl(d.dRS0, 2)}\u00a0J/(mol·K)`, `${zahl(b.Teq, 1)}\u00a0K (${zahl(C(b.Teq), 1)}\u00a0°C)`),
      rbZeile('K = 1 im Modell', mathe('Nullstelle von Δ_{r}G°(T) mit Δ_{r}H(T) und Δ_{r}S(T) nach Gl. (12) und (13)'), `${zahl(e.TK1, 1)}\u00a0K (${zahl(C(e.TK1), 1)}\u00a0°C)`)
    ]);

    if (umsatz) {
      schritt(`Reaktortemperatur für X = ${zahlKurz(X * 100)}\u00a0%, Gl. (8) bis (10)`, [
        rbZeile('Näherung ohne Dampf, Gl. (8)',
          `${zahl(d.dRH0, 0)} ÷ (${zahl(d.dRS0, 2)} − 8,314 × ln[${zahl(verh, verh < 100 ? 2 : 0)} × ${zahl(b.p / 1e5, 2)}²])`, `${zahl(d.TohneDampf, 1)}\u00a0K (${zahl(C(d.TohneDampf), 1)}\u00a0°C)`),
        rbZeile(mathe('T_{R}: Nullstelle von f(T), Gl. (10)'),
          `Bisektion zwischen 150\u00a0K und der Siedetemperatur der Mischung (${zahl(b.Tsiede, 1)}\u00a0K)`, `${TR} (${zahl(C(T), 1)}\u00a0°C)`)
      ]);
    } else {
      schritt(`Gleichgewichtsumsatz bei ${zahlKurz(C(T))}\u00a0°C, Gl. (10)`, [
        rbZeile(mathe('T_{R}'), 'vorgegeben', `${TR} (${zahl(C(T), 1)}\u00a0°C)`),
        rbZeile('X: Nullstelle von Gl. (10)', 'Bisektion zwischen X = 0 und X = 1 bei fester Temperatur', `${zahl(X * 100, 2)}\u00a0%`)
      ]);
    }

    // Dampfdruck eines Stoffs: Gl. (16), (17), (15)
    const dampf = (st, name, index, ps) => {
      const hv = E.dvapH(st, T);
      const sv_ = E.dvapS(st, T);
      const dcp = w(st.dcp);
      return [
        rbZeile(mathe(`Δ_{vap}H ${name}, Gl. (16)`), `${zahl(w(st.dvapH), 2)} ${plus(dcp / 1000, 4)} × ${zahl(dT, 2)}`, `${kJ(hv)}\u00a0kJ/mol`),
        rbZeile(mathe(`Δ_{vap}S ${name}, Gl. (17)`), `${zahl(w(st.dvapS), 2)} ${plus(dcp, 1)} × ln(${zahl(T, 2)} ÷ 298,15)`, `${zahl(sv_, 2)}\u00a0J/(mol·K)`),
        rbZeile(mathe(`p_{${index}}^{s} ${name}, Gl. (15)`), `100\u00a0kPa × exp(−(${zahl(hv, 0)} − ${zahl(T, 2)} × ${zahl(sv_, 2)}) ÷ (8,314 × ${zahl(T, 2)}))`, `${kPa(ps)}\u00a0kPa`)
      ];
    };
    schritt(mathe(`Dampfdrücke bei T_{R} = ${TR}`), [
      ...dampf(L, 'Lacton', 'L', b.pL),
      ...dampf(Dd, 'Diol', 'D', b.pD),
      rbZeile(mathe('p_{H₂}, Gl. (9)'), `${zahl(b.p / 1000, 1)} − ${xT} × ${kPa(b.pL)} − ${restT} × ${kPa(b.pD)}`, `${kPa(b.pH2)}\u00a0kPa`)
    ]);

    // Kirchhoff: Erwärmung der Reaktionspartner von 298,15 K auf T_R
    const hL = E.enthalpieFluessig(L, E.T0, T);
    const hH = E.enthalpieH2(E.T0, T, sh);
    const hD = E.enthalpieFluessig(Dd, E.T0, T);
    const sL = E.entropieFluessig(L, E.T0, T);
    const sH = E.entropieH2(E.T0, T, sh);
    const sD = E.entropieFluessig(Dd, E.T0, T);
    schritt(mathe(`Reaktionsgrößen bei T_{R}, Gl. (4) und (11) bis (14)`), [
      rbZeile(mathe('c_{p} bei T_{R}: Lacton, H₂, Diol'), 'Gl. (11) und Shomate-Gleichung', `${zahl(E.cpFluessig(L, T), 1)} / ${zahl(E.cpH2(T, sh), 2)} / ${zahl(d.cpDiolTR, 1)}\u00a0J/(mol·K)`),
      rbZeile(mathe('Δ_{r}c_{p}, Gl. (14)'), `${zahl(E.cpFluessig(L, T), 1)} + 2 × ${zahl(E.cpH2(T, sh), 2)} − ${zahl(d.cpDiolTR, 1)}`, `${zahl(d.dRcp, 1)}\u00a0J/(mol·K)`),
      rbZeile(mathe('Δ_{r}H(T_{R}), Gl. (12)'),
        mathe(`${kJ(d.dRH0)} ${plus(hL / 1000)} (Lacton) ${plus(2 * hH / 1000)} (2 H₂) ${plus(-hD / 1000)} (Diol): Enthalpieänderungen von 298,15\u00a0K bis T_{R}`), `${kJ(d.dRH)}\u00a0kJ/mol`),
      rbZeile(mathe('Δ_{r}S(T_{R}), Gl. (13)'),
        mathe(`${zahl(d.dRS0, 2)} ${plus(sL)} (Lacton) ${plus(2 * sH)} (2 H₂) ${plus(-sD)} (Diol): Entropieänderungen von 298,15\u00a0K bis T_{R}`), `${zahl(d.dRS, 2)}\u00a0J/(mol·K)`),
      rbZeile(mathe('Δ_{r}G°(T_{R}), Gl. (4)'), `${kJ(d.dRH)} − ${zahl(T, 2)} × ${zahl(d.dRS, 2)} ÷ 1000`, `${kJ(d.dRG)}\u00a0kJ/mol`),
      rbZeile('K, Gl. (4)', `exp(${zahl(-d.dRG, 0)} ÷ (8,314 × ${zahl(T, 2)}))`, zahl(Math.exp(d.lnK), Math.exp(d.lnK) < 100 ? 2 : 0))
    ]);

    const probe = verh * (b.pH2 / 1e5) ** 2;
    schritt('Probe mit dem Massenwirkungsgesetz, Gl. (6)', [
      rbZeile(mathe('X/(1 − X) · (p_{H₂}/p°)²'), `${xT} ÷ ${restT} × (${kPa(b.pH2)} ÷ 100)²`, `${zahl(probe, probe < 100 ? 2 : 0)} = K`)
    ]);

    const eta = d.eta;
    const aufheizen = [];
    if (d.hDiol > 0) {
      aufheizen.push(rbZeile(mathe('Mittlere c_{p}(l) des Diols, Gl. (11)'),
        mathe(`c_{p} steigt von ${zahl(d.cpDiolTz, 1)} (Zulauf) auf ${zahl(d.cpDiolTR, 1)}\u00a0J/(mol·K) (Reaktor)`), `${zahl(d.cpDiolMittel, 1)}\u00a0J/(mol·K)`));
      aufheizen.push(rbZeile('Aufheizen je mol Diol', `${zahl(d.cpDiolMittel, 1)}\u00a0J/(mol·K) × (${zahl(T, 2)} − ${zahl(d.Tz, 2)})\u00a0K`, `${kJ(d.hDiol)}\u00a0kJ/mol`));
    } else {
      aufheizen.push(rbZeile('Aufheizen je mol Diol', 'entfällt: Der Zulauf ist wärmer als der Reaktor', `0\u00a0kJ/mol`));
    }
    if (d.hSchmelzen > 0) aufheizen.push(rbZeile('Schmelzen des Diols', mathe(`Zulauf unter dem Schmelzpunkt (${zahl(C(w(Dd.Tm)), 1)}\u00a0°C): Δ_{fus}H`), `${kJ(d.hSchmelzen)}\u00a0kJ/mol`));
    aufheizen.push(rbZeile('Diol-Zulauf je mol\u00a0H₂', `1 ÷ (2 × ${xT})`, `${zahl(d.nDiolJeH2, 4)}\u00a0mol`));
    const qA = b.q.vorheizen + b.q.schmelzen;
    schritt('Wärmebedarf je mol\u00a0H₂, Gl. (18) bis (21)', [
      rbZeile(mathe('q_{R}, Gl. (19)'), `${kJ(d.dRH)} ÷ 2`, `${zahl(b.q.reaktion, 2)}\u00a0kJ`),
      ...aufheizen,
      rbZeile(mathe('q_{A}, Gl. (20)'),
        `${eta > 0 ? `(1 − ${zahl(eta, 2)}) × ` : ''}${d.hSchmelzen > 0 ? `(${kJ(d.hDiol)} + ${kJ(d.hSchmelzen)})` : kJ(d.hDiol)} × ${zahl(d.nDiolJeH2, 4)}`, `${zahl(qA, 2)}\u00a0kJ`),
      rbZeile(mathe('q_{V}, Gl. (21)'),
        `(${xT} × ${kPa(b.pL)} × ${kJ(d.hvL)} + ${restT} × ${kPa(b.pD)} × ${kJ(d.hvD)}) ÷ ${kPa(b.pH2)}`, `${zahl(b.q.verdampfung, 2)}\u00a0kJ`),
      rbZeile(mathe('q, Gl. (18)'), `${zahl(b.q.reaktion, 2)} + ${zahl(qA, 2)} + ${zahl(b.q.verdampfung, 2)}`, `${zahl(b.q.gesamt, 2)}\u00a0kJ`),
      rbZeile('Anteil am Heizwert', `${zahl(b.q.gesamt, 2)} ÷ ${zahl(K.Hu_H2, 2)}`, `${zahl(b.anteilHeizwert * 100, 1)}\u00a0%`)
    ]);

    tab.replaceChildren(
      el('caption', { class: 'visuell-versteckt' }, `Rechenweg für ${sysVoll(s)}`),
      el('thead', null, el('tr', null,
        el('th', { scope: 'col', class: 'links' }, 'Größe'), el('th', { scope: 'col', class: 'links' }, 'Rechnung'), el('th', { scope: 'col' }, 'Ergebnis'))),
      el('tbody', null, zeilen));
    document.getElementById('rb-probe').textContent = String(nr - 1);
    gleichgewichtsDiagramm(diagramm, e);
  }

  /** Gleichgewichtsumsatz über der Temperatur: ausgewähltes System und Referenz, mit T_eq und Betriebspunkt */
  function gleichgewichtsDiagramm(ziel, e) {
    const s = e.sys;
    const b = e.b;
    const p = b.p;
    const tR = C(b.T);
    // Beginn auf einem geraden Zehner in °C: rund 70 K unter T_eq, höchstens 10 K unter dem Betriebspunkt
    const paare = s.id === REF.id ? [s] : [REF, s];
    const start = Math.max(0, Math.min(
      ...paare.map((sy) => Math.floor((C(E.gleichgewichtstemperatur(sy)) - 70) / 10) * 10),
      Math.floor((tR - 10) / 10) * 10));
    // Ende: sobald der Umsatz 99,9 % übersteigt (mindestens 20 K über dem Betriebspunkt), spätestens am Siedepunkt
    const kurve = (sy) => {
      const pk = E.gleichgewichtskurve(sy, D.stoffe, p, K, KV(start), 760, 2).map((pt) => ({ t: Math.round(C(pt.T)), X: pt.X * 100 }));
      const ende = pk.findIndex((q) => q.X > 99.9 && q.t >= tR + 20);
      return ende < 0 ? pk : pk.slice(0, ende + 1);
    };
    const serien = paare.map((sy) => ({ s: sy, pk: kurve(sy), wahl: sy.id === s.id }));

    document.getElementById('rb-legende').replaceChildren(el('div', { class: 'legende' },
      el('span', null, el('i', { class: 'linie', style: '--c:var(--marker-tief)' }), `${sysName(s)} (${s.kurz})`),
      s.id !== REF.id ? el('span', null, el('i', { class: 'linie', style: '--c:var(--tinte-2)' }), 'Referenz BDO/GBL') : null));

    const W = Math.max(320, Math.round(ziel.clientWidth || 720));
    const H = W < 520 ? 290 : 330;
    const m = { l: 46, r: 24, o: 46, u: 42 };
    const alleT = serien.flatMap((se) => se.pk.map((q) => q.t));
    const ax = schoeneAchse(Math.min(...alleT), Math.max(...alleT, tR + 5), W < 520 ? 5 : 9);
    const xS = (t) => m.l + ((t - ax.min) / (ax.max - ax.min)) * (W - m.l - m.r);
    const yS = (X) => H - m.u - (X / 100) * (H - m.o - m.u);

    const svg = sv('svg', {
      viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', tabindex: '0',
      'aria-label': `Gleichgewichtsumsatz über der Reaktortemperatur bei ${zahlKurz(p / 1e5)} bar für ${sysVoll(s)}${s.id !== REF.id ? ' und die Referenz' : ''}. ` +
        `Betriebspunkt: ${zahl(b.X * 100, 1)} % bei ${zahl(tR, 0)} °C. Mit den Pfeiltasten lassen sich einzelne Temperaturen abrufen.`
    });
    for (const t of [0, 25, 50, 75, 100]) {
      svg.append(
        sv('line', { class: 'gitter', x1: m.l, x2: W - m.r, y1: yS(t), y2: yS(t) }),
        sv('text', { class: 'ax-text', x: m.l - 8, y: yS(t) + 4, 'text-anchor': 'end' }, String(t)));
    }
    svg.append(
      sv('text', { class: 'ax-titel', x: 0, y: 12 }, 'Gleichgewichtsumsatz X in %'),
      sv('line', { class: 'ax-linie', x1: m.l, x2: W - m.r, y1: yS(0), y2: yS(0) }));
    for (const t of ax.ticks) svg.append(sv('text', { class: 'ax-text', x: xS(t), y: H - m.u + 18, 'text-anchor': 'middle' }, zahl(t, 0)));
    svg.append(sv('text', { class: 'ax-titel', x: m.l + (W - m.l - m.r) / 2, y: H - 4, 'text-anchor': 'middle' }, 'Reaktortemperatur in °C'));

    // Kennlinie T_eq des ausgewählten Systems (K = 1)
    const teq = C(b.Teq);
    if (teq > ax.min && teq < ax.max) {
      const links = xS(teq) > W - m.r - 150;
      svg.append(
        sv('line', { class: 'l-leit', x1: xS(teq), x2: xS(teq), y1: yS(100) - 8, y2: yS(0) }),
        sv('text', { class: 'end-text neben', x: xS(teq) + (links ? -5 : 5), y: yS(100) - 12, 'text-anchor': links ? 'end' : 'start' },
          'T', sv('tspan', { dy: 3, 'font-size': 9 }, 'eq'), sv('tspan', { dy: -3 }, ` = ${zahl(teq, 0)} °C (K = 1)`)));
    }
    const pfad = (pk) => pk.map((q, i) => `${i ? 'L' : 'M'}${xS(q.t).toFixed(1)},${yS(q.X).toFixed(1)}`).join('');
    for (const se of serien) svg.append(sv('path', { class: se.wahl ? 'l-wahl' : 'l-ref', d: pfad(se.pk) }));

    // Betriebspunkt mit Ablesehilfen zu beiden Achsen
    const bx = xS(tR);
    const by = yS(b.X * 100);
    const rechtsPlatz = W - m.r - bx > 150;
    svg.append(
      sv('line', { class: 'l-leit', x1: m.l, x2: bx, y1: by, y2: by }),
      sv('line', { class: 'l-leit', x1: bx, x2: bx, y1: by, y2: yS(0) }),
      sv('circle', { class: 'punkt wahl', cx: bx, cy: by, r: 5 }),
      sv('text', { class: 'end-text halo', x: rechtsPlatz ? bx + 10 : bx - 10, y: by + 20, 'text-anchor': rechtsPlatz ? 'start' : 'end' },
        `${zahl(b.X * 100, 1)} % bei ${zahl(tR, 0)} °C`));

    // Fadenkreuz auf dem Temperaturraster der ausgewählten Kurve
    const raster = serien[serien.length - 1].pk;
    const kreuz = sv('line', { class: 'kreuz', y1: m.o - 8, y2: yS(0), visibility: 'hidden' });
    const fang = sv('rect', { class: 'fang', x: m.l - 6, y: m.o - 8, width: W - m.l - m.r + 12, height: H - m.o - m.u + 8 });
    svg.append(kreuz, fang);
    let index = raster.findIndex((q) => q.t >= tR);
    if (index < 0) index = raster.length - 1;
    const zeige = (i, cx, cy) => {
      index = i;
      const t = raster[i].t;
      kreuz.setAttribute('x1', xS(t));
      kreuz.setAttribute('x2', xS(t));
      kreuz.setAttribute('visibility', 'visible');
      const zeilen = serien.map((se) => ({ se, q: se.pk.find((x) => x.t === t) })).filter((z) => z.q).reverse().map(({ se, q }) => ({
        wert: `${zahl(q.X, q.X > 99 || q.X < 1 ? 2 : 1)}\u00a0%`, label: se.wahl ? sysName(se.s) : 'Referenz',
        farbe: se.wahl ? 'var(--marker-tief)' : 'var(--tinte-2)', hervor: se.wahl
      }));
      tipAnker = svg;
      tipZeigen(tipInhalt({ titel: `${zahl(t, 0)}\u00a0°C, Gleichgewichtsumsatz`, zeilen }), cx, cy);
    };
    const verberge = () => {
      kreuz.setAttribute('visibility', 'hidden');
      tipVerbergen();
    };
    fang.addEventListener('pointermove', (ev) => {
      const r = svg.getBoundingClientRect();
      const sx = (ev.clientX - r.left) * (W / r.width);
      let best = 0;
      raster.forEach((q, i) => {
        if (Math.abs(xS(q.t) - sx) < Math.abs(xS(raster[best].t) - sx)) best = i;
      });
      zeige(best, ev.clientX, ev.clientY);
    });
    fang.addEventListener('pointerleave', verberge);
    const amKreuz = (i) => {
      const r = svg.getBoundingClientRect();
      return [r.left + (xS(raster[i].t) * r.width) / W, r.top + (m.o * r.height) / H];
    };
    svg.addEventListener('focus', () => zeige(index, ...amKreuz(index)));
    svg.addEventListener('blur', verberge);
    svg.addEventListener('keydown', (ev) => {
      if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') {
        ev.preventDefault();
        const neu = begrenze(index + (ev.key === 'ArrowLeft' ? -1 : 1) * (ev.shiftKey ? 5 : 1), [0, raster.length - 1]);
        zeige(neu, ...amKreuz(neu));
      } else if (ev.key === 'Escape') verberge();
    });
    ziel.replaceChildren(svg);
    gleichgewichtsTabelle(serien);
  }

  /** Tabellenansicht der Gleichgewichtskurve in 10-K-Schritten (nur bei geöffnetem Aufklapper) */
  let gleichgewichtsSerien = null;
  function gleichgewichtsTabelle(serien) {
    if (serien !== undefined) gleichgewichtsSerien = serien;
    const det = document.getElementById('rb-tabellenansicht');
    const box = det.querySelector('.tabelle-rahmen');
    if (!det.open || !gleichgewichtsSerien) {
      box.replaceChildren();
      return;
    }
    const ser = [...gleichgewichtsSerien].reverse(); // ausgewähltes System zuerst
    const temperaturen = [...new Set(ser.flatMap((se) => se.pk.map((q) => q.t)))].filter((t) => t % 10 === 0).sort((x, y) => x - y);
    box.replaceChildren(el('table', { class: 'daten' },
      el('caption', { class: 'visuell-versteckt' }, 'Gleichgewichtsumsatz in Prozent über der Reaktortemperatur'),
      el('thead', null, el('tr', null, el('th', { scope: 'col' }, 'T in °C'),
        ser.map((se) => el('th', { scope: 'col' }, se.wahl ? sysName(se.s) : 'Referenz', el('span', { class: 'einheit' }, 'X in %'))))),
      el('tbody', null, temperaturen.map((t) => el('tr', null,
        el('th', { scope: 'row', class: 'n' }, zahl(t, 0)),
        ser.map((se) => {
          const q = se.pk.find((x) => x.t === t);
          return el('td', { class: 'n' }, q ? zahl(q.X, q.X > 99 || q.X < 1 ? 2 : 1) : '–');
        }))))));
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
    for (const m of D.messdatenCp) {
      if (m.q.includes(id)) dazu(m.methode === 'empfohlene Werte' ? 'Wärmekapazität über der Temperatur, empfohlene Werte' : 'Wärmekapazität über der Temperatur, Messwerte', `${m.name} (${m.punkte.length})`);
    }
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
        q.pdf ? el('div', { class: 'q-meta q-pdf' }, `PDF im Projektordner: ${q.pdf}`) : null));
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
        zeichneBilanz();
        zeichneRechenbeispiel();
        markiereAbschnitt();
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

  /** System auswählen. Die Ansicht wird neu gezeichnet; der Tastaturfokus bleibt auf dem auslösenden Element. */
  function waehle(id) {
    const fokus = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.fokus : null;
    zustand.sys = id;
    schreibeAdresse();
    zeichne();
    if (fokus) {
      const e = document.querySelector(`[data-fokus="${fokus}"]`);
      if (e && e !== document.activeElement) e.focus({ preventScroll: true });
    }
  }

  function setzeParameter(teil, ohneAbgleich) {
    Object.assign(zustand, teil);
    rechnungGueltig = false;
    if (!ohneAbgleich) syncParameter();
    else kurzfassung();
    schreibeAdresse();
    planeZeichnen();
  }

  /** Kurzfassung der Parameter; in schmalen Fenstern steht sie anstelle der Eingabefelder */
  function kurzfassung() {
    document.getElementById('p-kurztext').textContent = `${bedingungenText()}; ${zustand.auswahl === 'alle' ? 'alle Systeme' : 'Shortlist'}`;
  }

  /** Höhe der mitlaufenden Parameterleiste als CSS-Variable: Sprungziele und mitlaufende Elemente richten sich danach */
  let leistenHoehe = 0;
  function messeLeiste() {
    const l = document.getElementById('parameter');
    const h = l.hidden || getComputedStyle(l).position !== 'sticky' ? 0 : Math.round(l.getBoundingClientRect().height);
    if (h === leistenHoehe) return;
    leistenHoehe = h;
    document.documentElement.style.setProperty('--leiste', `${h}px`);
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
    kurzfassung();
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
    // Aufklapper der Parameter in schmalen Fenstern
    const leiste = document.getElementById('parameter');
    const umschalter = document.getElementById('p-umschalter');
    umschalter.addEventListener('click', () => {
      umschalter.setAttribute('aria-expanded', String(leiste.classList.toggle('offen')));
      messeLeiste();
    });
    if (window.ResizeObserver) new ResizeObserver(messeLeiste).observe(leiste);
    for (const b of document.querySelectorAll('#verlauf-groesse button')) {
      b.addEventListener('click', () => {
        zustand.groesse = b.dataset.groesse;
        schreibeAdresse();
        zeichne();
      });
    }
    document.getElementById('verlauf-tabelle').addEventListener('toggle', () => verlaufTabelle(gewaehltId()));
    document.getElementById('rb-tabellenansicht').addEventListener('toggle', () => gleichgewichtsTabelle());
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
    // Stoffdaten: Unterbereich aus der Adresse, sonst der zuletzt gezeigte
    if (zustand.ansicht === 'stoffdaten') {
      if (STOFF_TEILE.includes(zustand.ziel)) zustand.stoffTeil = zustand.ziel;
      zustand.ziel = zustand.stoffTeil;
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
    messeLeiste();
    document.title = `${TITEL[zustand.ansicht]} – Diole als Wasserstoffspeicher`;
    tipVerbergen();
    zeichne();
    const gesprungen = scrollZumZiel && zustand.ziel ? springeZuZiel() : false;
    if (!gesprungen && wechsel) window.scrollTo(0, 0);
    scrollZumZiel = false;
    markiereAbschnitt();
  }

  /** zum Ziel der Adresse springen; liefert true, wenn es ein Sprungziel gab */
  function springeZuZiel() {
    if (zustand.ansicht === 'kandidaten') {
      const det = document.getElementById(`sys-${zustand.ziel}`);
      if (!det) return false;
      det.open = true;
      det.scrollIntoView({ block: 'start' });
      det.querySelector('summary').focus({ preventScroll: true });
      return true;
    }
    if (zustand.ansicht === 'methodik') {
      const ziel = document.getElementById(zustand.ziel);
      if (!ziel || !ziel.closest('#ansicht-methodik')) return false;
      ziel.scrollIntoView({ block: 'start' });
      return true;
    }
    if (zustand.ansicht === 'quellen') {
      const li = document.getElementById(`q-${zustand.ziel}`);
      if (!li) return false;
      for (const x of document.querySelectorAll('.q-eintrag.ziel')) x.classList.remove('ziel');
      li.classList.add('ziel');
      li.scrollIntoView({ block: 'center' });
      return true;
    }
    return false;
  }

  const langesDatum = (iso) => {
    const [j, mo, t] = iso.split('-').map(Number);
    return new Date(j, mo - 1, t).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });
  };

  /** Download des Kurzvortrags: Die Angaben stehen in docs/vortrag/vortrag.js (schreibt tools/vortrag-aktualisieren.py) */
  function zeigeVortrag() {
    const V = window.VORTRAG;
    if (!V || !V.datei) return;
    const ziel = `vortrag/${V.datei}`;
    const format = `PowerPoint, ${V.folien}\u00a0Folien, ${zahl(V.bytes / 1e6, 1)}\u00a0MB, Stand ${langesDatum(V.stand)}`;
    document.getElementById('vortrag-link').setAttribute('href', ziel);
    document.getElementById('vortrag-info').textContent = `„${V.titel}“ (englisch), ${format}`;
    const fuss = document.getElementById('vortrag-fuss-link');
    fuss.setAttribute('href', ziel);
    fuss.textContent = `„${V.titel}“ herunterladen`;
    document.getElementById('vortrag-fuss-info').textContent = ` (${format}).`;
    document.getElementById('vortrag').hidden = false;
    document.getElementById('vortrag-fuss').hidden = false;
  }

  function start() {
    document.getElementById('stand').textContent = langesDatum(D.stand);
    zeigeVortrag();
    baueSchema();
    initParameter();
    // Reiter und Links innerhalb der Inhalte: Die Navigation läuft über location.hash und trägt die aktuellen
    // Parameter mit. So funktioniert sie auch in einer eingebetteten Vorschau, in der der Browser „#…“-Links
    // gegen die Adresse der einbettenden Seite auflösen würde.
    document.addEventListener('click', (ev) => {
      const a = ev.target.closest('a[data-nav], a[data-ansicht]');
      if (!a || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey || ev.button !== 0) return;
      ev.preventDefault();
      const [ansicht, ziel] = (a.dataset.nav || a.dataset.ansicht).split('/');
      if (a.dataset.sys) zustand.sys = a.dataset.sys;
      const neu = adresse(ansicht, ziel);
      if (location.hash !== neu) location.hash = neu;
      else if (ziel) {
        // gleiche Adresse (z. B. derselbe Sprunglink noch einmal): nur zum Ziel springen
        zustand.ziel = ziel;
        springeZuZiel();
      } else window.scrollTo(0, 0);
    });
    window.addEventListener('hashchange', navigiere);
    let zeitgeber = null;
    window.addEventListener('resize', () => {
      clearTimeout(zeitgeber);
      zeitgeber = setTimeout(() => {
        messeLeiste();
        zeichne();
      }, 120);
    });
    let rollt = false;
    window.addEventListener('scroll', () => {
      if (!tipEl.hidden) tipVerbergen();
      if (rollt) return;
      rollt = true;
      requestAnimationFrame(() => {
        rollt = false;
        markiereAbschnitt();
      });
    }, { passive: true });
    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') tipVerbergen();
    });
    navigiere();
  }

  start();
})();
