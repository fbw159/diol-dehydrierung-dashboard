/*
 * Diol/Lacton-Paare als H2-Speicher – Stoff- und Reaktionsdaten
 * ==============================================================
 * Einzige Datenquelle des Dashboards (Rechenkern, Oberfläche und Tests lesen nur
 * aus dieser Datei). Jeder Zahlenwert ist ein Objekt
 *
 *   { w: Wert, u: Unsicherheit (optional), q: [Quellen-IDs], art: Datenart, anm: Hinweis,
 *     vgl: [Quellen-IDs von Vergleichswerten, die nur im Hinweis genannt werden] (optional) }
 *
 * Datenart (art):
 *   'mess'    – direkt gemessen (Kalorimetrie, Dampfdruckmessung, …)
 *   'ausw'    – ausgewertet: empfohlener Literaturwert, Kombination aus Messung und
 *               Quantenchemie (G3MP2) oder hier an Messdaten angepasst
 *   'schaetz' – Schätzung (Inkrement-/Korrelationsmethode), nur wo keine Daten vorliegen
 *
 * Einheiten: ΔH in kJ/mol, S und cp in J/(mol·K), T in K, p in Pa.
 * Alle Standardgrößen beziehen sich auf T = 298,15 K und p° = 0,1 MPa.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DATEN = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const stand = '2026-12-10';

  // ---------------------------------------------------------------------------
  // Quellen
  // ---------------------------------------------------------------------------
  // gruppe: 'ag' = Arbeiten der AG Müller/Verevkin (Universität Rostock),
  //         'lit' = weitere Literatur, 'db' = Datenbanken/Werkzeuge
  // genutzt: true = Zahlenwerte im Dashboard stammen (auch) aus dieser Quelle,
  //          false = nur Kontext/Methodik
  const quellen = {
    SiewertEF2026: {
      gruppe: 'ag', genutzt: true,
      autoren: 'R. Siewert, A. V. Elbakari, A. A. Samarov, S. V. Vostrikov, A. V. Eremin, K. Müller, S. P. Verevkin',
      titel: 'Reversible Hydrogen Storage with Diol/Lactone Pairs: Strain-Induced Improvement of Reaction Thermodynamics',
      ort: 'Energy & Fuels 40 (2026) 20833–20849',
      doi: '10.1021/acs.energyfuels.6c03050',
      kurz: 'Siewert et al., Energy Fuels 2026',
      verwendung: 'Reaktionsenthalpien, -entropien und Gleichgewichtstemperaturen R1–R11 (Tab. 7, 8); Bildungsenthalpien (Tab. 4, 5), Entropien und Gas-Wärmekapazitäten (Tab. 6), Verdampfungsenthalpien und -entropien (Tab. 2, 3) der R-1,5-Pentandiole und R-δ-Valerolactone; Verdampfungsdaten von γ-Butyrolacton und δ-Valerolacton (Tab. 3, zitiert aus Fuel 427).',
      pdf: 'literatur/Siewert_2026_EnergyFuels_40_20833_Diol-Lacton_Substituenten.pdf'
    },
    SiewertFuel2027: {
      gruppe: 'ag', genutzt: true,
      autoren: 'R. Siewert, A. A. Samarov, A. V. Elbakari, S. V. Vostrikov, M. Richter, K. Müller, P. Wasserscheid, S. P. Verevkin',
      titel: 'Thermodynamics of reversible hydrogen storage with LOHC: a real game changer with diol/lactone pairs',
      ort: 'Fuel 427 (2027) 139672',
      doi: '10.1016/j.fuel.2026.139672',
      kurz: 'Siewert et al., Fuel 2027 (427)',
      verwendung: 'Reaktionsenthalpie 1,4-Butandiol → γ-Butyrolacton (42,5 kJ/mol H₂, laut Kurzfassung und Siewert et al. 2026), 1,5-Pentandiol (46,4) und 1,6-Hexandiol (50,0); Verdampfungsdaten von GBL und δ-VL. Der Volltext lag für dieses Dashboard nicht vor – die Werte stammen aus der Kurzfassung bzw. aus den Zitaten in Siewert et al. 2026.',
      pdf: null
    },
    SiewertPCCP2026: {
      gruppe: 'ag', genutzt: true,
      autoren: 'R. Siewert, O. V. Dorofeeva, A. A. Samarov, A. V. Elbakari, K. Müller, P. Wasserscheid, S. P. Verevkin',
      titel: 'Top-down and bottom-up evaluation of thermochemistry of α,ω-alkanediols',
      ort: 'Physical Chemistry Chemical Physics 28 (2026) 12530–12550 (Open Access)',
      doi: '10.1039/d6cp00136j',
      kurz: 'Siewert et al., PCCP 2026',
      verwendung: 'Empfohlene Bildungs- und Verdampfungsenthalpien von 1,4-Butandiol und 1,5-Pentandiol (Tab. 3, 10); Flüssig-Wärmekapazitäten, Δ_{l}^{g}c_{p} (SI Tab. S7) und Gl. S5 zur Abschätzung von c_{p}(l); Dampfdruckgleichung 1,5-Pentandiol (SI Tab. S6); Schmelzdaten 1,4-Butandiol (SI Tab. S12).',
      pdf: null
    },
    SiewertLiquids2025: {
      gruppe: 'ag', genutzt: true,
      autoren: 'R. Siewert, V. V. Emelyanov, A. A. Samarov, M. Richter, K. Müller, S. P. Verevkin',
      titel: 'Empirical Rules in Thermochemistry: Overlooked Overestimations of the Liquid- and Crystal-Phase Heat Capacities of α,ω-Alkanediols and Their Consequences',
      ort: 'Liquids 5 (2025) 20 (Open Access)',
      doi: '10.3390/liquids5030020',
      kurz: 'Siewert et al., Liquids 2025',
      verwendung: 'Ursprung der Verdampfungsenthalpie von 1,4-Butandiol (79,0 ± 0,7 kJ/mol, in PCCP 2026 übernommen); Hinweis, dass die Chickos-Korrelation für Δ_{l}^{g}c_{p} bei Diolen versagt.',
      pdf: null
    },
    EmelyanenkoJCT2007: {
      gruppe: 'ag', genutzt: true,
      autoren: 'V. N. Emel’yanenko, S. A. Kozlova, S. P. Verevkin, G. N. Roganov',
      titel: 'Vapour pressures and enthalpies of vaporization of a series of δ-lactones',
      ort: 'Journal of Chemical Thermodynamics 39 (2007) 10–15',
      doi: '10.1016/j.jct.2006.06.010',
      kurz: 'Emel’yanenko et al., J. Chem. Thermodyn. 2007',
      verwendung: 'Gemessene Dampfdrücke (Transpiration) von δ-Valerolacton und 2-Methyl-δ-valerolacton zur Validierung des Dampfdruckmodells (Rohdaten über NIST TRC ThermoML).',
      pdf: null
    },
    MuellerFuel2027: {
      gruppe: 'ag', genutzt: false,
      autoren: 'K. Müller, P. Wasserscheid, S. P. Verevkin',
      titel: 'Hydrogen carrier with ring dehydrogenation and lactonization in the same molecule: A thermodynamic perspective',
      ort: 'Fuel 429 (2027) 140736 (Open Access)',
      doi: '10.1016/j.fuel.2026.140736',
      kurz: 'Müller et al., Fuel 2027 (429)',
      verwendung: 'Kontext: Phthalid/1,2-Bis(hydroxymethyl)cyclohexan-System; Gegenprüfung der Verdampfungsenthalpie von 1,4-Butandiol (79,1 ± 0,5 kJ/mol, Abb. 3).',
      pdf: 'literatur/Mueller_2027_Fuel_429_140736_Phthalid_Ringdehydrierung-Lactonisierung.pdf'
    },
    MevawalaEF2023: {
      gruppe: 'ag', genutzt: false,
      autoren: 'C. Mevawala, T. Autrey, K. Brooks, M. Bowden, B. L. Tran, K. Müller',
      titel: '1,4-Butanediol as a Hydrogen Carrier: Liquid- versus Gas-Phase Dehydrogenation',
      ort: 'Energy & Fuels 37 (2023) 560–566',
      doi: '10.1021/acs.energyfuels.2c03355',
      kurz: 'Mevawala et al., Energy Fuels 2023',
      verwendung: 'Methodischer Ausgangspunkt (PNNL/Rostock): Verdampfung des Trägers als zentraler Verlust bei Flüssig- und Gasphasen-Dehydrierung.',
      pdf: null
    },
    SiewertOxygen2025: {
      gruppe: 'ag', genutzt: false,
      autoren: 'R. Siewert, A. A. Samarov, S. V. Vostrikov, K. Müller, P. Wasserscheid, S. P. Verevkin',
      titel: 'Hydrogenation of Aromatic Ethers and Lactones: Does the Oxygen Functionality Really Improve the Thermodynamics of Reversible Hydrogen Storage in the Related LOHC Systems?',
      ort: 'Oxygen 5 (2025) 18 (Open Access)',
      doi: '10.3390/oxygen5030018',
      kurz: 'Siewert et al., Oxygen 2025',
      verwendung: 'Kontext: Definition und Bedeutung der Gleichgewichtstemperatur T_{eq} = Δ_{r}H°/Δ_{r}S° als Kennzahl für LOHC-Systeme.',
      pdf: null
    },
    Steele1989: {
      gruppe: 'lit', genutzt: true,
      autoren: 'W. V. Steele, R. D. Chirico, A. Nguyen, I. A. Hossenlopp, N. K. Smith',
      titel: 'Determination of Some Pure Compound Ideal-Gas Enthalpies of Formation',
      ort: 'Topical Report NIPER-319 (DE89000748), NIPER/IIT Research Institute für DOE und DIPPR, 1989',
      url: 'https://www.osti.gov/servlets/purl/6020818',
      kurz: 'Steele et al., NIPER-319 (1989)',
      verwendung: 'γ-Butyrolacton: Dampfdrücke (Ebulliometrie, 361–523 K, Tab. 18), Verdampfungsenthalpie bei 298 und 400 K (Tab. 20), Bildungsenthalpie (Tab. 17), Normalsiedepunkt.',
      pdf: null
    },
    YangJCED2016: {
      gruppe: 'lit', genutzt: true,
      autoren: 'Q. Yang, F. Jin, X. Feng, J. Zhi, C. Yang',
      titel: 'Isobaric Vapor–Liquid Equilibrium for Two Binary Systems (n-Butanol + 1,4-Butanediol and γ-Butyrolactone + 1,4-Butanediol) at p = (30.0, 50.0, and 70.0) kPa',
      ort: 'Journal of Chemical & Engineering Data 61 (2016) 3034–3040',
      doi: '10.1021/acs.jced.6b00088',
      kurz: 'Yang et al., J. Chem. Eng. Data 2016',
      verwendung: 'Reinstoff-Siedetemperaturen von 1,4-Butandiol und γ-Butyrolacton bei 30–101 kPa (Anpassung bzw. Validierung des Dampfdruckmodells; Rohdaten über NIST TRC ThermoML).',
      pdf: null
    },
    SunJCED2017: {
      gruppe: 'lit', genutzt: true,
      autoren: 'F. Sun, H. Du, C. Zhang, S. Ren, C. Yang',
      titel: 'Isobaric Vapor–Liquid Equilibrium for Tetrahydrofuran + 1,4-Butanediol and Tetrahydrofuran + γ-Butyrolactone at 50.0 and 70.0 kPa',
      ort: 'Journal of Chemical & Engineering Data 62 (2017) 3872–3877',
      doi: '10.1021/acs.jced.7b00584',
      kurz: 'Sun et al., J. Chem. Eng. Data 2017',
      verwendung: 'Reinstoff-Siedetemperaturen von 1,4-Butandiol und γ-Butyrolacton (Anpassung bzw. Validierung; Rohdaten über NIST TRC ThermoML).',
      pdf: null
    },
    YanJCED2017: {
      gruppe: 'lit', genutzt: true,
      autoren: 'C. Yan, N. Shi, Q. Yang, J. Zhi, F. Sun, C. Yang',
      titel: 'Isobaric Vapor Liquid Equilibrium for Binary System of γ-Butyrolactone + Succinic Anhydride at 20.0, 30.0, and 40.0 kPa',
      ort: 'Journal of Chemical & Engineering Data 62 (2017) 1514–1518',
      doi: '10.1021/acs.jced.7b00008',
      kurz: 'Yan et al., J. Chem. Eng. Data 2017',
      verwendung: 'Reinstoff-Siedetemperaturen von γ-Butyrolacton bei 20–40 kPa (Validierung).',
      pdf: null
    },
    LeitaoJCT1990: {
      gruppe: 'lit', genutzt: true,
      autoren: 'M. L. P. Leitão, G. Pilcher, et al.',
      titel: 'Enthalpies of combustion of γ-butyrolactone, γ-valerolactone, and δ-valerolactone',
      ort: 'Journal of Chemical Thermodynamics 22 (1990) 885–891',
      url: 'https://webbook.nist.gov/cgi/cbook.cgi?ID=C96480&Mask=2',
      kurz: 'Leitão et al., J. Chem. Thermodyn. 1990',
      verwendung: 'Vergleichswerte der Bildungsenthalpie (flüssig) von γ-Butyrolacton und δ-Valerolacton (zitiert nach NIST Chemistry WebBook).',
      pdf: null
    },
    NIST: {
      gruppe: 'db', genutzt: true,
      autoren: 'P. J. Linstrom, W. G. Mallard (Hrsg.)',
      titel: 'NIST Chemistry WebBook, NIST Standard Reference Database Number 69',
      ort: 'National Institute of Standards and Technology, Gaithersburg MD',
      url: 'https://webbook.nist.gov/chemistry/',
      kurz: 'NIST Chemistry WebBook',
      verwendung: 'Standardentropien und Flüssig-Wärmekapazitäten von 1,4-Butandiol (Nistratov et al. 1979), γ-Butyrolacton und δ-Valerolacton (Lebedev & Yevstropov 1983); Schmelz- und Tripelpunkte.',
      pdf: null
    },
    ThermoML: {
      gruppe: 'db', genutzt: true,
      autoren: 'NIST Thermodynamics Research Center',
      titel: 'ThermoML Archive – maschinenlesbare Messdaten aus J. Chem. Eng. Data, J. Chem. Thermodyn. u. a.',
      ort: 'NIST TRC, Boulder CO',
      url: 'https://trc.nist.gov/ThermoML/',
      kurz: 'NIST TRC ThermoML',
      verwendung: 'Bezug der Rohdaten (Dampfdrücke) aus Emel’yanenko et al. 2007, Yang et al. 2016, Sun et al. 2017 und Yan et al. 2017.',
      pdf: null
    },
    CODATA1989: {
      gruppe: 'db', genutzt: true,
      autoren: 'J. D. Cox, D. D. Wagman, V. A. Medvedev',
      titel: 'CODATA Key Values for Thermodynamics',
      ort: 'Hemisphere Publishing, New York 1989',
      url: 'https://www.codata.info/resources/databases/key1.html',
      kurz: 'CODATA Key Values (1989)',
      verwendung: 'Standardentropie von H₂ (130,680 J/(mol·K)); Bildungsenthalpie von H₂O(g) (−241,826 kJ/mol) als unterer Heizwert von H₂.',
      pdf: null
    },
    PubChem: {
      gruppe: 'db', genutzt: true,
      autoren: 'National Center for Biotechnology Information',
      titel: 'PubChem Compound Database',
      ort: 'NCBI, Bethesda MD',
      url: 'https://pubchem.ncbi.nlm.nih.gov/',
      kurz: 'PubChem',
      verwendung: 'Prüfung der Zuordnung CAS-Nummer → Struktur (SMILES, IUPAC-Name) für alle Verbindungen mit PubChem-Eintrag.',
      pdf: null
    },
    RDKit: {
      gruppe: 'db', genutzt: true,
      autoren: 'RDKit-Projekt',
      titel: 'RDKit: Open-Source Cheminformatics (RDKit.js)',
      ort: 'rdkit.org',
      url: 'https://www.rdkit.org/',
      kurz: 'RDKit',
      verwendung: 'Erzeugung der Strukturformeln (SVG) aus SMILES und der Summenformeln.',
      pdf: null
    }
  };

  // ---------------------------------------------------------------------------
  // Stoffdaten
  // ---------------------------------------------------------------------------
  // Hilfsfunktion für kompakte Einträge
  const v = (w, q, art, u, anm, vgl) =>
    ({ w, q, art, ...(u != null ? { u } : {}), ...(anm ? { anm } : {}), ...(vgl ? { vgl } : {}) });
  const EF = ['SiewertEF2026'];
  // Schätzung der Flüssig-Wärmekapazität von Diolen: Gl. S5 (Siewert et al. PCCP 2026, SI):
  // c_p(l) = 30,85·N_C + 80,0 J/(mol·K), abgeleitet für α,ω-Alkandiole
  const cpDiolGlS5 = (nC) => Math.round((30.85 * nC + 80.0) * 10) / 10;
  // Schätzung c_p(l) alkylsubstituierter δ-Valerolactone: c_p(l, δ-VL) + 30,85 J/(mol·K) je zusätzlichem C
  const cpLactonInkrement = (nC) => Math.round((171.6 + 30.85 * (nC - 5)) * 10) / 10;

  const stoffe = {
    // ===== Referenz =========================================================
    BDO: {
      typ: 'diol', name: '1,4-Butandiol', kurzname: 'BDO', iupac: 'Butan-1,4-diol',
      cas: '110-63-4', smiles: 'OCCCCO', formel: 'C4H10O2',
      dfH_l: v(-504.7, ['SiewertPCCP2026'], 'ausw', 1.7, 'empfohlener Wert (PCCP 2026, Tab. 10)'),
      S_l: v(223.4, ['NIST'], 'mess', null, 'adiabatische Kalorimetrie (Nistratov et al. 1979, nach NIST)'),
      cp_l: v(203.3, ['SiewertPCCP2026'], 'ausw', null, 'PCCP 2026, SI Tab. S7 (NIST: 200,1)'),
      dvapH: v(79.0, ['SiewertPCCP2026', 'SiewertLiquids2025'], 'ausw', 0.7, 'PCCP 2026, Tab. 3/10; Fuel 429 nennt 79,1 ± 0,5'),
      dvapS: v(167.1, ['YangJCED2016', 'SunJCED2017'], 'ausw', null, 'hier angepasst an 7 Siedepunkte (465–501 K) mit Δ_{vap}H(298) = 79,0 kJ/mol und Δ_{l}^{g}c_{p} = −83,3 J/(mol·K); Abweichung der Siededrücke −2,2 … +2,9 %'),
      dcp: v(-83.3, ['SiewertPCCP2026'], 'ausw', null, 'PCCP 2026, SI Tab. S7'),
      Tm: v(292.6, ['SiewertPCCP2026'], 'mess', null, 'Mittelwert aus SI Tab. S12'),
      dfusH: v(15.9, ['SiewertPCCP2026'], 'mess', 0.4, 'Mittelwert aus SI Tab. S12'),
      Tb: v(501.1, ['YangJCED2016', 'SunJCED2017'], 'mess', null, '501,05 K bzw. 501,15 K (Ebulliometrie)')
    },
    GBL: {
      typ: 'lacton', name: 'γ-Butyrolacton', kurzname: 'GBL', iupac: 'Oxolan-2-on',
      cas: '96-48-0', smiles: 'O=C1CCCO1', formel: 'C4H6O2',
      dfH_l: v(-419.07, ['Steele1989'], 'mess', 0.36, 'Verbrennungskalorimetrie; Leitão et al. 1990: −420,9 ± 0,7', ['LeitaoJCT1990']),
      S_l: v(197.4, ['NIST'], 'mess', null, 'adiabatische Kalorimetrie (Lebedev & Yevstropov 1983, nach NIST)'),
      cp_l: v(141.3, ['NIST'], 'mess', null, 'Lebedev & Yevstropov 1983, nach NIST'),
      dvapH: v(54.1, ['SiewertFuel2027', 'SiewertEF2026'], 'ausw', 0.2, 'Fuel 427, zitiert in Siewert et al. 2026, Tab. 3; Steele 1989: 53,46'),
      dvapS: v(118.0, ['Steele1989'], 'ausw', null, 'hier angepasst an 22 Dampfdrücke (361–523 K, Steele 1989) bei festem Δ_{vap}H(298) = 54,1; Fuel 427: 117,5 ± 0,2 (ergäbe 5–8 % zu niedrige Dampfdrücke)'),
      dcp: v(-48.6, ['Steele1989'], 'ausw', null, 'aus Δ_{vap}H(298 K) = 53,46 und Δ_{vap}H(400 K) = 48,51 kJ/mol (Steele 1989, Tab. 20)'),
      Tm: v(229.0, ['NIST'], 'mess', null),
      Tb: v(477.81, ['Steele1989'], 'mess', null, 'Ebulliometrie')
    },

    // ===== 1,5-Pentandiol / δ-Valerolacton (R1, Stammsystem) =================
    PDO15: {
      typ: 'diol', name: '1,5-Pentandiol', kurzname: '1,5-PDO', iupac: 'Pentan-1,5-diol',
      cas: '111-29-5', smiles: 'OCCCCCO', formel: 'C5H12O2',
      dfH_l: v(-530.2, ['SiewertPCCP2026'], 'ausw', 2.5, 'empfohlener Wert (PCCP 2026, Tab. 10)'),
      S_l: v(243.2, EF, 'ausw', null, 'Siewert et al. 2026, Tab. 6 (aus Fuel 427)'),
      cp_l: v(232.5, ['SiewertPCCP2026'], 'ausw', null, 'PCCP 2026, SI Tab. S7'),
      cp_g: v(146.0, EF, 'ausw', null, 'B3LYP (Tab. 6)'),
      dvapH: v(87.08, ['SiewertPCCP2026'], 'ausw', null, 'aus der Dampfdruckgleichung SI Tab. S6 (Transpiration 303–351 K); empfohlener Mittelwert 86,6 ± 0,6'),
      dvapS: v(182.78, ['SiewertPCCP2026'], 'ausw', null, 'aus der Dampfdruckgleichung SI Tab. S6'),
      dcp: v(-94.6, ['SiewertPCCP2026'], 'ausw', null, 'PCCP 2026, SI Tab. S6/S7'),
      Tm: v(254.4, ['NIST'], 'mess', null, 'Tripelpunkt (Knauth & Sabbah 1990, nach NIST)')
    },
    DVL: {
      typ: 'lacton', name: 'δ-Valerolacton', kurzname: 'δ-VL', iupac: 'Oxan-2-on',
      cas: '542-28-9', smiles: 'O=C1CCCCO1', formel: 'C5H8O2',
      dfH_l: v(-437.4, EF, 'mess', null, 'Fuel 427, zitiert in Siewert et al. 2026, Tab. 4; Leitão et al. 1990: −437,6 ± 0,8', ['LeitaoJCT1990']),
      S_l: v(219.0, ['NIST', 'SiewertEF2026'], 'mess', null, 'Lebedev & Yevstropov 1983; die Reaktionsentropie R1 (Tab. 8) entspricht 221,3'),
      cp_l: v(171.6, ['NIST'], 'mess', null, 'Lebedev & Yevstropov 1983, nach NIST'),
      cp_g: v(105.6, EF, 'ausw', null, 'B3LYP (Tab. 6)'),
      dvapH: v(58.1, ['SiewertFuel2027', 'SiewertEF2026'], 'ausw', 0.3, 'Fuel 427, zitiert in Siewert et al. 2026, Tab. 3'),
      dvapS: v(121.7, ['SiewertFuel2027', 'SiewertEF2026'], 'ausw', 0.6, 'Fuel 427, zitiert in Siewert et al. 2026, Tab. 3'),
      dcp: v(-66.0, ['SiewertEF2026', 'NIST'], 'schaetz', null, 'c_{p}(g, B3LYP) − c_{p}(l, NIST)'),
      Tm: v(262.8, ['NIST'], 'mess', null, 'Tripelpunkt')
    },

    // ===== R-substituierte 1,5-Pentandiole (Siewert et al. 2026) ==============
    HxDO15: {
      typ: 'diol', name: '1,5-Hexandiol', kurzname: '1,5-HxDO', iupac: 'Hexan-1,5-diol',
      cas: '928-40-5', smiles: 'CC(O)CCCCO', formel: 'C6H14O2',
      dfH_l: v(-564.5, EF, 'ausw', null, 'G3MP2 + Δ_{vap}H (Tab. 4); kalorimetrisch −565,6 ± 1,5 (Tab. 5)'),
      S_l: v(281.2, EF, 'ausw'), cp_g: v(164.2, EF, 'ausw', null, 'B3LYP'),
      cp_l: v(cpDiolGlS5(6), ['SiewertPCCP2026'], 'schaetz', null, 'Gl. S5 (N_{C} = 6)'),
      dvapH: v(87.0, EF, 'ausw', 0.7), dvapS: v(182.9, EF, 'ausw', 2.3),
      dcp: v(Math.round((164.2 - cpDiolGlS5(6)) * 10) / 10, EF, 'schaetz', null, 'c_{p}(g) − c_{p}(l)')
    },
    M3PDO15: {
      typ: 'diol', name: '3-Methyl-1,5-pentandiol', kurzname: '3-Me-1,5-PDO', iupac: '3-Methylpentan-1,5-diol',
      cas: '4457-71-0', smiles: 'CC(CCO)CCO', formel: 'C6H14O2',
      dfH_l: v(-555.6, EF, 'ausw'), S_l: v(276.2, EF, 'ausw'), cp_g: v(160.4, EF, 'ausw', null, 'B3LYP'),
      cp_l: v(cpDiolGlS5(6), ['SiewertPCCP2026'], 'schaetz', null, 'Gl. S5 (N_{C} = 6)'),
      dvapH: v(90.4, EF, 'ausw', 0.5), dvapS: v(184.5, EF, 'ausw', 0.9),
      dcp: v(Math.round((160.4 - cpDiolGlS5(6)) * 10) / 10, EF, 'schaetz', null, 'c_{p}(g) − c_{p}(l)')
    },
    M3HxDO15: {
      typ: 'diol', name: '3-Methyl-1,5-hexandiol', kurzname: '3-Me-1,5-HxDO', iupac: '3-Methylhexan-1,5-diol',
      cas: '1823966-48-8', smiles: 'CC(CCO)CC(C)O', formel: 'C7H16O2',
      dfH_l: v(-589.2, EF, 'ausw'), S_l: v(309.1, EF, 'ausw'), cp_g: v(183.5, EF, 'ausw', null, 'B3LYP'),
      cp_l: v(cpDiolGlS5(7), ['SiewertPCCP2026'], 'schaetz', null, 'Gl. S5 (N_{C} = 7)'),
      dvapH: v(88.3, EF, 'ausw', 1.3), dvapS: v(188.4, EF, 'ausw', 8.5),
      dcp: v(Math.round((183.5 - cpDiolGlS5(7)) * 10) / 10, EF, 'schaetz', null, 'c_{p}(g) − c_{p}(l)')
    },
    M2HxDO15: {
      typ: 'diol', name: '2-Methyl-1,5-hexandiol', kurzname: '2-Me-1,5-HxDO', iupac: '2-Methylhexan-1,5-diol',
      cas: '1600066-82-7', smiles: 'CC(CCC(C)O)CO', formel: 'C7H16O2',
      dfH_l: v(-599.4, EF, 'ausw'), S_l: v(315.5, EF, 'ausw'), cp_g: v(182.3, EF, 'ausw', null, 'B3LYP'),
      cp_l: v(cpDiolGlS5(7), ['SiewertPCCP2026'], 'schaetz', null, 'Gl. S5 (N_{C} = 7)'),
      dvapH: v(91.3, EF, 'ausw', 1.4), dvapS: v(187.5, EF, 'ausw', 4.9),
      dcp: v(Math.round((182.3 - cpDiolGlS5(7)) * 10) / 10, EF, 'schaetz', null, 'c_{p}(g) − c_{p}(l)')
    },
    DM22PDO15: {
      typ: 'diol', name: '2,2-Dimethyl-1,5-pentandiol', kurzname: '2,2-DiMe-1,5-PDO', iupac: '2,2-Dimethylpentan-1,5-diol',
      cas: '3121-82-2', smiles: 'CC(C)(CCCO)CO', formel: 'C7H16O2',
      dfH_l: v(-589.8, EF, 'ausw'), S_l: v(303.1, EF, 'ausw'), cp_g: v(186.4, EF, 'ausw', null, 'B3LYP'),
      cp_l: v(cpDiolGlS5(7), ['SiewertPCCP2026'], 'schaetz', null, 'Gl. S5 (N_{C} = 7)'),
      dvapH: v(90.9, EF, 'ausw', 1.4), dvapS: v(190.9, EF, 'ausw', 8.8),
      dcp: v(Math.round((186.4 - cpDiolGlS5(7)) * 10) / 10, EF, 'schaetz', null, 'c_{p}(g) − c_{p}(l)')
    },
    DM33PDO15: {
      typ: 'diol', name: '3,3-Dimethyl-1,5-pentandiol', kurzname: '3,3-DiMe-1,5-PDO', iupac: '3,3-Dimethylpentan-1,5-diol',
      cas: '53120-74-4', smiles: 'CC(C)(CCO)CCO', formel: 'C7H16O2',
      dfH_l: v(-591.8, EF, 'ausw'), S_l: v(292.1, EF, 'ausw'), cp_g: v(182.1, EF, 'ausw', null, 'B3LYP'),
      cp_l: v(cpDiolGlS5(7), ['SiewertPCCP2026'], 'schaetz', null, 'Gl. S5 (N_{C} = 7)'),
      dvapH: v(91.0, EF, 'ausw', 1.3), dvapS: v(189.9, EF, 'ausw', 6.1),
      dcp: v(Math.round((182.1 - cpDiolGlS5(7)) * 10) / 10, EF, 'schaetz', null, 'c_{p}(g) − c_{p}(l)')
    },
    HpDO15: {
      typ: 'diol', name: '1,5-Heptandiol', kurzname: '1,5-HpDO', iupac: 'Heptan-1,5-diol',
      cas: '60096-09-5', smiles: 'CCC(O)CCCCO', formel: 'C7H16O2',
      dfH_l: v(-586.0, EF, 'ausw'), S_l: v(310.4, EF, 'ausw'), cp_g: v(180.9, EF, 'ausw', null, 'B3LYP'),
      cp_l: v(cpDiolGlS5(7), ['SiewertPCCP2026'], 'schaetz', null, 'Gl. S5 (N_{C} = 7)'),
      dvapH: v(90.9, EF, 'ausw', 1.4), dvapS: v(193.7, EF, 'ausw', 8.4),
      dcp: v(Math.round((180.9 - cpDiolGlS5(7)) * 10) / 10, EF, 'schaetz', null, 'c_{p}(g) − c_{p}(l)')
    },
    M6HpDO15: {
      typ: 'diol', name: '6-Methyl-1,5-heptandiol', kurzname: '6-Me-1,5-HpDO', iupac: '6-Methylheptan-1,5-diol',
      cas: '57740-00-8', smiles: 'CC(C)C(O)CCCCO', formel: 'C8H18O2',
      dfH_l: v(-612.0, EF, 'ausw'), S_l: v(350.7, EF, 'ausw'), cp_g: v(203.7, EF, 'ausw', null, 'B3LYP'),
      cp_l: v(cpDiolGlS5(8), ['SiewertPCCP2026'], 'schaetz', null, 'Gl. S5 (N_{C} = 8)'),
      dvapH: v(92.0, EF, 'ausw', 1.4), dvapS: v(189.4, EF, 'ausw', 9.9),
      dcp: v(Math.round((203.7 - cpDiolGlS5(8)) * 10) / 10, EF, 'schaetz', null, 'c_{p}(g) − c_{p}(l)')
    },
    DM66HpDO15: {
      typ: 'diol', name: '6,6-Dimethyl-1,5-heptandiol', kurzname: '6,6-DiMe-1,5-HpDO', iupac: '6,6-Dimethylheptan-1,5-diol',
      cas: '117856-32-3', smiles: 'CC(C)(C)C(O)CCCCO', formel: 'C9H20O2',
      dfH_l: v(-641.9, EF, 'ausw'), S_l: v(373.0, EF, 'ausw'), cp_g: v(228.4, EF, 'ausw', null, 'B3LYP'),
      cp_l: v(cpDiolGlS5(9), ['SiewertPCCP2026'], 'schaetz', null, 'Gl. S5 (N_{C} = 9)'),
      dvapH: v(93.9, EF, 'ausw', 1.3), dvapS: v(198.9, EF, 'ausw', 8.1),
      dcp: v(Math.round((228.4 - cpDiolGlS5(9)) * 10) / 10, EF, 'schaetz', null, 'c_{p}(g) − c_{p}(l)')
    },
    Ph1PDO15: {
      typ: 'diol', name: '1-Phenyl-1,5-pentandiol', kurzname: '1-Ph-1,5-PDO', iupac: '1-Phenylpentan-1,5-diol',
      cas: '1011-61-6', smiles: 'OCCCCC(O)c1ccccc1', formel: 'C11H16O2',
      dfH_l: v(-469.0, EF, 'ausw'), S_l: v(326.5, EF, 'ausw'), cp_g: v(215.8, EF, 'ausw', null, 'B3LYP'),
      cp_l: v(343.6, ['SiewertEF2026', 'SiewertPCCP2026'], 'schaetz', null, 'grobe Schätzung: c_{p}(g) · c_{p}(l)/c_{p}(g) von 1,5-Pentandiol (Gl. S5 gilt nicht für Aromaten)'),
      dvapH: v(105.0, EF, 'ausw', 1.9), dvapS: v(198.1, EF, 'ausw', 9.3),
      dcp: v(-127.8, EF, 'schaetz', null, 'c_{p}(g) − c_{p}(l)')
    },

    // ===== R-substituierte δ-Valerolactone (Siewert et al. 2026) ===============
    // Namen wie im Paper: Position 2 = Ring-C neben dem Ring-O (IUPAC: C6)
    M2DVL: {
      typ: 'lacton', name: '2-Methyl-δ-valerolacton', kurzname: '2-Me-δ-VL', iupac: '6-Methyloxan-2-on (δ-Hexalacton)',
      cas: '823-22-3', smiles: 'CC1CCCC(=O)O1', formel: 'C6H10O2',
      dfH_l: v(-481.9, EF, 'ausw'), S_l: v(242.5, EF, 'ausw'), cp_g: v(129.6, EF, 'ausw', null, 'B3LYP'),
      cp_l: v(cpLactonInkrement(6), ['NIST', 'SiewertPCCP2026'], 'schaetz', null, 'δ-VL + 30,85 J/(mol·K) je C'),
      dvapH: v(60.5, EF, 'ausw', 0.3), dvapS: v(129.2, EF, 'ausw', 0.6),
      dcp: v(Math.round((129.6 - cpLactonInkrement(6)) * 10) / 10, EF, 'schaetz', null, 'c_{p}(g) − c_{p}(l)')
    },
    M4DVL: {
      typ: 'lacton', name: '4-Methyl-δ-valerolacton', kurzname: '4-Me-δ-VL', iupac: '4-Methyloxan-2-on',
      cas: '1121-84-2', smiles: 'CC1CCOC(=O)C1', formel: 'C6H10O2',
      dfH_l: v(-472.2, EF, 'ausw'), S_l: v(244.2, EF, 'ausw'), cp_g: v(129.3, EF, 'ausw', null, 'B3LYP'),
      cp_l: v(cpLactonInkrement(6), ['NIST', 'SiewertPCCP2026'], 'schaetz', null, 'δ-VL + 30,85 J/(mol·K) je C'),
      dvapH: v(60.5, EF, 'ausw', 1.0), dvapS: v(127.3, EF, 'ausw', 2.9),
      dcp: v(Math.round((129.3 - cpLactonInkrement(6)) * 10) / 10, EF, 'schaetz', null, 'c_{p}(g) − c_{p}(l)')
    },
    DM24DVL: {
      typ: 'lacton', name: '2,4-Dimethyl-δ-valerolacton', kurzname: '2,4-DiMe-δ-VL', iupac: '4,6-Dimethyloxan-2-on',
      cas: '3720-20-5', smiles: 'CC1CC(C)OC(=O)C1', formel: 'C7H12O2',
      dfH_l: v(-515.0, EF, 'ausw'), S_l: v(281.6, EF, 'ausw'), cp_g: v(153.4, EF, 'ausw', null, 'B3LYP'),
      cp_l: v(cpLactonInkrement(7), ['NIST', 'SiewertPCCP2026'], 'schaetz', null, 'δ-VL + 30,85 J/(mol·K) je C'),
      dvapH: v(61.7, EF, 'ausw', 1.1), dvapS: v(127.6, EF, 'ausw', 2.5),
      dcp: v(Math.round((153.4 - cpLactonInkrement(7)) * 10) / 10, EF, 'schaetz', null, 'c_{p}(g) − c_{p}(l)')
    },
    DM25DVL: {
      typ: 'lacton', name: '2,5-Dimethyl-δ-valerolacton', kurzname: '2,5-DiMe-δ-VL', iupac: '3,6-Dimethyloxan-2-on',
      cas: '3720-22-7', smiles: 'CC1CCC(C)OC1=O', formel: 'C7H12O2',
      dfH_l: v(-512.9, EF, 'ausw'), S_l: v(276.9, EF, 'ausw'), cp_g: v(153.0, EF, 'ausw', null, 'B3LYP'),
      cp_l: v(cpLactonInkrement(7), ['NIST', 'SiewertPCCP2026'], 'schaetz', null, 'δ-VL + 30,85 J/(mol·K) je C'),
      dvapH: v(62.9, EF, 'ausw', 1.2), dvapS: v(132.7, EF, 'ausw', 2.8),
      dcp: v(Math.round((153.0 - cpLactonInkrement(7)) * 10) / 10, EF, 'schaetz', null, 'c_{p}(g) − c_{p}(l)')
    },
    DM55DVL: {
      typ: 'lacton', name: '5,5-Dimethyl-δ-valerolacton', kurzname: '5,5-DiMe-δ-VL', iupac: '3,3-Dimethyloxan-2-on',
      cas: '4830-05-1', smiles: 'CC1(C)CCCOC1=O', formel: 'C7H12O2',
      dfH_l: v(-501.8, EF, 'ausw'), S_l: v(272.7, EF, 'ausw'), cp_g: v(152.0, EF, 'ausw', null, 'B3LYP'),
      cp_l: v(cpLactonInkrement(7), ['NIST', 'SiewertPCCP2026'], 'schaetz', null, 'δ-VL + 30,85 J/(mol·K) je C'),
      dvapH: v(62.8, EF, 'ausw', 1.4), dvapS: v(132.6, EF, 'ausw', 9.4),
      dcp: v(Math.round((152.0 - cpLactonInkrement(7)) * 10) / 10, EF, 'schaetz', null, 'c_{p}(g) − c_{p}(l)')
    },
    DM44DVL: {
      typ: 'lacton', name: '4,4-Dimethyl-δ-valerolacton', kurzname: '4,4-DiMe-δ-VL', iupac: '4,4-Dimethyloxan-2-on',
      cas: '22791-80-6', smiles: 'CC1(C)CCOC(=O)C1', formel: 'C7H12O2',
      dfH_l: v(-506.6, EF, 'ausw'), S_l: v(273.2, EF, 'ausw'), cp_g: v(151.2, EF, 'ausw', null, 'B3LYP'),
      cp_l: v(cpLactonInkrement(7), ['NIST', 'SiewertPCCP2026'], 'schaetz', null, 'δ-VL + 30,85 J/(mol·K) je C'),
      dvapH: v(62.6, EF, 'ausw', 1.2), dvapS: v(129.6, EF, 'ausw', 2.7),
      dcp: v(Math.round((151.2 - cpLactonInkrement(7)) * 10) / 10, EF, 'schaetz', null, 'c_{p}(g) − c_{p}(l)')
    },
    Et2DVL: {
      typ: 'lacton', name: '2-Ethyl-δ-valerolacton', kurzname: '2-Et-δ-VL', iupac: '6-Ethyloxan-2-on (δ-Heptalacton)',
      cas: '3301-90-4', smiles: 'CCC1CCCC(=O)O1', formel: 'C7H12O2',
      dfH_l: v(-508.9, EF, 'ausw', null, 'G3MP2 + Δ_{vap}H (Tab. 4); kalorimetrisch −509,5 ± 1,6 (Tab. 5)'),
      S_l: v(272.5, EF, 'ausw'), cp_g: v(150.2, EF, 'ausw', null, 'B3LYP'),
      cp_l: v(cpLactonInkrement(7), ['NIST', 'SiewertPCCP2026'], 'schaetz', null, 'δ-VL + 30,85 J/(mol·K) je C'),
      dvapH: v(65.9, EF, 'ausw', 1.1), dvapS: v(139.3, EF, 'ausw', 3.8),
      dcp: v(Math.round((150.2 - cpLactonInkrement(7)) * 10) / 10, EF, 'schaetz', null, 'c_{p}(g) − c_{p}(l)')
    },
    iPr2DVL: {
      typ: 'lacton', name: '2-iso-Propyl-δ-valerolacton', kurzname: '2-iPr-δ-VL', iupac: '6-(Propan-2-yl)oxan-2-on',
      cas: '28525-62-4', smiles: 'CC(C)C1CCCC(=O)O1', formel: 'C8H14O2',
      dfH_l: v(-534.5, EF, 'ausw'), S_l: v(310.1, EF, 'ausw'), cp_g: v(173.2, EF, 'ausw', null, 'B3LYP'),
      cp_l: v(cpLactonInkrement(8), ['NIST', 'SiewertPCCP2026'], 'schaetz', null, 'δ-VL + 30,85 J/(mol·K) je C'),
      dvapH: v(65.4, EF, 'ausw', 1.0), dvapS: v(137.6, EF, 'ausw', 6.8),
      dcp: v(Math.round((173.2 - cpLactonInkrement(8)) * 10) / 10, EF, 'schaetz', null, 'c_{p}(g) − c_{p}(l)')
    },
    tBu2DVL: {
      typ: 'lacton', name: '2-tert-Butyl-δ-valerolacton', kurzname: '2-tBu-δ-VL', iupac: '6-tert-Butyloxan-2-on',
      cas: '253869-19-1', smiles: 'CC(C)(C)C1CCCC(=O)O1', formel: 'C9H16O2',
      dfH_l: v(-568.3, EF, 'ausw'), S_l: v(334.8, EF, 'ausw', null, 'Tab. 6 (die Reaktionsentropie R10 beruht auf diesem Wert)'),
      cp_g: v(197.8, EF, 'ausw', null, 'B3LYP'),
      cp_l: v(cpLactonInkrement(9), ['NIST', 'SiewertPCCP2026'], 'schaetz', null, 'δ-VL + 30,85 J/(mol·K) je C'),
      dvapH: v(67.2, EF, 'ausw', 1.5),
      dvapS: v(143.7, EF, 'ausw', null, 'S°(g) − S°(l) = 478,5 − 334,8 (Tab. 6); die in Tab. 3/6 genannten 176,6 ± 9,9 passen nicht zu S°(l) und Δ_{r}S (siehe Datenhinweise)'),
      dcp: v(Math.round((197.8 - cpLactonInkrement(9)) * 10) / 10, EF, 'schaetz', null, 'c_{p}(g) − c_{p}(l)')
    },
    Ph2DVL: {
      typ: 'lacton', name: '2-Phenyl-δ-valerolacton', kurzname: '2-Ph-δ-VL', iupac: '6-Phenyloxan-2-on',
      cas: '10413-17-9', smiles: 'O=C1CCCC(O1)c1ccccc1', formel: 'C11H12O2',
      dfH_l: v(-371.0, EF, 'ausw'), S_l: v(294.8, EF, 'ausw'), cp_g: v(184.7, EF, 'ausw', null, 'B3LYP'),
      cp_l: v(300.1, ['SiewertEF2026', 'NIST'], 'schaetz', null, 'grobe Schätzung: c_{p}(g) · c_{p}(l)/c_{p}(g) von δ-VL'),
      dvapH: v(80.1, EF, 'ausw', 1.4), dvapS: v(151.9, EF, 'ausw', 4.7),
      dcp: v(-115.4, EF, 'schaetz', null, 'c_{p}(g) − c_{p}(l)')
    }
  };

  // ---------------------------------------------------------------------------
  // Reaktionssysteme Diol(l) ⇌ Lacton(l) + 2 H2(g)
  // ---------------------------------------------------------------------------
  // dRH_proH2: Reaktionsenthalpie (flüssig, 298 K) je mol H2 [kJ/mol H2] – wie publiziert
  // dRS:       Reaktionsentropie (flüssig, 298 K) für die Gesamtreaktion [J/(mol·K)]
  // gruppe:    'referenz' | 'shortlist' | 'vergleich' | 'weitere'
  //            Shortlist = alle R-Systeme mit Δ_rH(l) unter der Referenz BDO/GBL (42,5 kJ/mol H2)
  const systeme = [
    {
      id: 'REF', nr: 'Ref.', gruppe: 'referenz', ring: 5, R: 'H',
      diol: 'BDO', lacton: 'GBL', kurz: 'BDO / GBL',
      dRH_proH2: v(42.5, ['SiewertFuel2027', 'SiewertEF2026'], 'ausw', null, 'Fuel 427 (Kurzfassung) und Siewert et al. 2026, Einleitung'),
      dRS: v(235.36, ['NIST', 'CODATA1989'], 'ausw', null, 'aus S°(l, GBL) + 2·S°(H₂) − S°(l, BDO) = 197,4 + 261,36 − 223,4 (Fuel 427 lag nicht vor)'),
      bemerkungen: [
        'Referenzsystem; beide Partner großtechnisch verfügbar.',
        '1,4-Butandiol erstarrt bei 19,5 °C – bei kälterem Zulauf fällt Schmelzwärme an.'
      ]
    },
    {
      id: 'R1', nr: 'R1', gruppe: 'vergleich', ring: 6, R: 'H',
      diol: 'PDO15', lacton: 'DVL', kurz: '1,5-PDO / δ-VL',
      dRH_proH2: v(46.4, ['SiewertFuel2027', 'SiewertEF2026'], 'ausw', null, 'Tab. 7 (aus Fuel 427)'),
      dRS: v(239.5, EF, 'ausw', null, 'Tab. 8'),
      dRH_g_proH2: v(32.0, EF, 'ausw'), Teq_lit: v(388, EF, 'ausw'), Teq_g_lit: v(361, EF, 'ausw'),
      bemerkungen: ['Unsubstituiertes Stammsystem der δ-Valerolactone (6-Ring).']
    },
    {
      id: 'R2', nr: 'R2', gruppe: 'shortlist', ring: 6, R: '2-CH₃',
      diol: 'HxDO15', lacton: 'M2DVL', kurz: '1,5-HxDO / 2-Me-δ-VL',
      dRH_proH2: v(41.3, EF, 'ausw', null, 'Tab. 7'), dRS: v(222.7, EF, 'ausw', null, 'Tab. 8'),
      dRH_g_proH2: v(28.1, EF, 'ausw'), Teq_lit: v(371, EF, 'ausw'), Teq_g_lit: v(332, EF, 'ausw'),
      bemerkungen: [
        'Diol mit primärer und sekundärer OH-Gruppe – das Lacton entsteht über das primäre Ende; die sekundäre OH-Gruppe kann als Nebenreaktion zum Keton dehydriert werden.',
        'Bildungsenthalpie des Diols kalorimetrisch bestätigt (Tab. 5), Dampfdrücke beider Partner gemessen.'
      ]
    },
    {
      id: 'R3', nr: 'R3', gruppe: 'shortlist', ring: 6, R: '4-CH₃',
      diol: 'M3PDO15', lacton: 'M4DVL', kurz: '3-Me-1,5-PDO / 4-Me-δ-VL',
      dRH_proH2: v(41.7, EF, 'ausw', null, 'Tab. 7'), dRS: v(229.4, EF, 'ausw', null, 'Tab. 8'),
      dRH_g_proH2: v(26.8, EF, 'ausw'), Teq_lit: v(364, EF, 'ausw'), Teq_g_lit: v(311, EF, 'ausw'),
      bemerkungen: ['Symmetrisches Diol – nur ein Lacton möglich.', 'Dampfdruck des Diols gemessen (Transpiration und Ebulliometrie).']
    },
    {
      id: 'R4', nr: 'R4', gruppe: 'shortlist', ring: 6, R: '2,4-(CH₃)₂',
      diol: 'M3HxDO15', lacton: 'DM24DVL', kurz: '3-Me-1,5-HxDO / 2,4-DiMe-δ-VL',
      dRH_proH2: v(37.1, EF, 'ausw', null, 'Tab. 7'), dRS: v(233.9, EF, 'ausw', null, 'Tab. 8'),
      dRH_g_proH2: v(23.8, EF, 'ausw'), Teq_lit: v(318, EF, 'ausw'), Teq_g_lit: v(275, EF, 'ausw'),
      bemerkungen: ['Niedrigste Gleichgewichtstemperatur der Reihe (318 K).', 'Primäre + sekundäre OH-Gruppe (Nebenreaktion zum Keton möglich).']
    },
    {
      id: 'R5', nr: 'R5', gruppe: 'weitere', ring: 6, R: '2,5-(CH₃)₂',
      diol: 'M2HxDO15', lacton: 'DM25DVL', kurz: '2-Me-1,5-HxDO / 2,5-DiMe-δ-VL',
      dRH_proH2: v(43.3, EF, 'ausw', null, 'Tab. 7'), dRS: v(222.8, EF, 'ausw', null, 'Tab. 8'),
      dRH_g_proH2: v(29.1, EF, 'ausw'), Teq_lit: v(390, EF, 'ausw'), Teq_g_lit: v(343, EF, 'ausw'),
      bemerkungen: ['Δ_{r}H über der Referenz.']
    },
    {
      id: 'R6', nr: 'R6', gruppe: 'weitere', ring: 6, R: '5,5-(CH₃)₂',
      diol: 'DM22PDO15', lacton: 'DM55DVL', kurz: '2,2-DiMe-1,5-PDO / 5,5-DiMe-δ-VL',
      dRH_proH2: v(44.0, EF, 'ausw', null, 'Tab. 7'), dRS: v(231.0, EF, 'ausw', null, 'Tab. 8'),
      dRH_g_proH2: v(30.0, EF, 'ausw'), Teq_lit: v(381, EF, 'ausw'), Teq_g_lit: v(296, EF, 'ausw'),
      bemerkungen: ['Δ_{r}H über der Referenz.', 'Zwei primäre OH-Gruppen in verschiedener Umgebung – zwei Lactone möglich (3,3- oder 5,5-Dimethyl, IUPAC-Zählung).']
    },
    {
      id: 'R7', nr: 'R7', gruppe: 'weitere', ring: 6, R: '4,4-(CH₃)₂',
      diol: 'DM33PDO15', lacton: 'DM44DVL', kurz: '3,3-DiMe-1,5-PDO / 4,4-DiMe-δ-VL',
      dRH_proH2: v(42.6, EF, 'ausw', null, 'Tab. 7'), dRS: v(242.5, EF, 'ausw', null, 'Tab. 8'),
      dRH_g_proH2: v(28.4, EF, 'ausw'), Teq_lit: v(351, EF, 'ausw'), Teq_g_lit: v(312, EF, 'ausw'),
      bemerkungen: ['Δ_{r}H knapp über der Referenz (42,6 vs. 42,5), aber hohe Reaktionsentropie → niedriges T_{eq}.', 'Symmetrisches Diol – nur ein Lacton möglich.']
    },
    {
      id: 'R8', nr: 'R8', gruppe: 'shortlist', ring: 6, R: '2-C₂H₅',
      diol: 'HpDO15', lacton: 'Et2DVL', kurz: '1,5-HpDO / 2-Et-δ-VL',
      dRH_proH2: v(38.6, EF, 'ausw', null, 'Tab. 7'), dRS: v(223.5, EF, 'ausw', null, 'Tab. 8'),
      dRH_g_proH2: v(26.1, EF, 'ausw'),
      Teq_lit: v(349, EF, 'ausw', null, 'Tab. 7; aus Δ_{r}H/Δ_{r}S folgen 345 K (siehe Datenhinweise)'), Teq_g_lit: v(308, EF, 'ausw'),
      bemerkungen: ['Bildungsenthalpie des Lactons kalorimetrisch bestätigt (Tab. 5).', 'Primäre + sekundäre OH-Gruppe (Nebenreaktion zum Keton möglich).']
    },
    {
      id: 'R9', nr: 'R9', gruppe: 'shortlist', ring: 6, R: '2-CH(CH₃)₂',
      diol: 'M6HpDO15', lacton: 'iPr2DVL', kurz: '6-Me-1,5-HpDO / 2-iPr-δ-VL',
      dRH_proH2: v(38.8, EF, 'ausw', null, 'Tab. 7'), dRS: v(220.8, EF, 'ausw', null, 'Tab. 8'),
      dRH_g_proH2: v(25.5, EF, 'ausw'), Teq_lit: v(351, EF, 'ausw'), Teq_g_lit: v(301, EF, 'ausw'),
      bemerkungen: ['Primäre + sekundäre OH-Gruppe (Nebenreaktion zum Keton möglich).']
    },
    {
      id: 'R10', nr: 'R10', gruppe: 'shortlist', ring: 6, R: '2-C(CH₃)₃',
      diol: 'DM66HpDO15', lacton: 'tBu2DVL', kurz: '6,6-DiMe-1,5-HpDO / 2-tBu-δ-VL',
      dRH_proH2: v(36.8, EF, 'ausw', null, 'Tab. 7'), dRS: v(223.2, EF, 'ausw', null, 'Tab. 8'),
      dRH_g_proH2: v(23.5, EF, 'ausw'), Teq_lit: v(330, EF, 'ausw'), Teq_g_lit: v(279, EF, 'ausw'),
      bemerkungen: ['Niedrigste Reaktionsenthalpie der Reihe (36,8 kJ/mol H₂).', 'Hohe Molmasse → geringste H₂-Kapazität der Shortlist.']
    },
    {
      id: 'R11', nr: 'R11', gruppe: 'weitere', ring: 6, R: '2-C₆H₅',
      diol: 'Ph1PDO15', lacton: 'Ph2DVL', kurz: '1-Ph-1,5-PDO / 2-Ph-δ-VL',
      dRH_proH2: v(49.0, EF, 'ausw', null, 'Tab. 7'), dRS: v(229.7, EF, 'ausw', null, 'Tab. 8'),
      dRH_g_proH2: v(36.6, EF, 'ausw'), Teq_lit: v(427, EF, 'ausw'), Teq_g_lit: v(398, EF, 'ausw'),
      bemerkungen: ['Ausreißer: Konjugation des Phenylrings mit der Estergruppe erhöht Δ_{r}H (Siewert et al. 2026).', 'Wärmekapazitäten nur grob geschätzt.']
    }
  ];

  // ---------------------------------------------------------------------------
  // Datenhinweise (bei der Auswertung aufgefallen bzw. getroffene Annahmen)
  // ---------------------------------------------------------------------------
  const hinweise = [
    { titel: 'R8: Gleichgewichtstemperatur', q: EF,
      text: 'Tab. 7 nennt T_{eq} = 349 K; aus Δ_{r}H = 38,6 kJ/mol H₂ und Δ_{r}S = 223,5 J/(mol·K) folgen 345 K. Die Werte in Tab. 9 (Δ_{r}G, K) passen zu 349 K. Das Dashboard rechnet konsistent mit Δ_{r}H und Δ_{r}S.' },
    { titel: 'R10 / 2-tert-Butyl-δ-valerolacton: Verdampfungsentropie', q: EF,
      text: 'Tab. 3 und 6 nennen Δ_{vap}S = 176,6 ± 9,9 J/(mol·K) („abgeschätzt“). Daraus folgte S°(l) = 301,9 J/(mol·K); Tab. 6 nennt aber 334,8, und nur dieser Wert ergibt die publizierte Reaktionsentropie (223,2) und T_{eq} = 330 K. Verwendet wird daher Δ_{vap}S = S°(g) − S°(l) = 143,7 J/(mol·K); mit 176,6 läge der Dampfdruck des Lactons rund 50-fach zu hoch.' },
    { titel: 'R1: Entropie von δ-Valerolacton', q: EF,
      text: 'Die Reaktionsentropie R1 (239,5 J/(mol·K), Tab. 8) entspricht S°(l, δ-VL) = 221,3 J/(mol·K) = S°(g) − Δ_{vap}S; Tab. 6 und 8 führen 219,0 (Lebedev & Yevstropov). Verwendet wird die publizierte Reaktionsentropie.' },
    { titel: 'Referenz BDO/GBL: Reaktionsentropie', q: ['NIST', 'CODATA1989'],
      text: 'Fuel 427 lag nicht vor. Δ_{r}S wird aus den kalorimetrischen Standardentropien (NIST) berechnet: 235,4 J/(mol·K), T_{eq} = 361 K.' },
    { titel: 'γ-Butyrolacton: Dampfdruck', q: ['Steele1989', 'SiewertFuel2027'],
      text: 'Mit Δ_{vap}H = 54,1 kJ/mol und Δ_{vap}S = 117,5 J/(mol·K) (Fuel 427) liegen die berechneten Dampfdrücke im Prozessbereich 361–523 K um 5–8 % unter den Messwerten von Steele et al. (Siedepunkt 480,3 statt 477,8 K). Δ_{vap}S wurde deshalb auf 118,0 angepasst (Abweichung danach −2,2 … +0,9 %).' },
    { titel: '1,4-Butandiol: Dampfdruck', q: ['YangJCED2016', 'SunJCED2017', 'SiewertPCCP2026'],
      text: 'Für BDO lag keine Dampfdruckgleichung der AG vor. Δ_{vap}S wurde an die gemessenen Siedetemperaturen bei 30–101 kPa angepasst (Δ_{vap}H = 79,0 kJ/mol und Δ_{l}^{g}c_{p} = −83,3 J/(mol·K) aus PCCP 2026 fest).' },
    { titel: 'Dampfdrücke der substituierten Systeme bei Prozesstemperatur', q: EF,
      text: 'Δ_{vap}H und Δ_{vap}S der R-substituierten Diole und Lactone stammen aus Siewert et al. 2026 – teils aus Dampfdruckmessungen nahe Raumtemperatur, teils aus Korrelationen (Unsicherheit von Δ_{vap}S bis ±10 J/(mol·K)); Δ_{l}^{g}c_{p} ist geschätzt. Die Extrapolation auf 100–250 °C ist entsprechend unsicher: ±8 J/(mol·K) in Δ_{vap}S ändern den Dampfdruck etwa um den Faktor 2,6. Der Verdampfungsanteil ist für diese Systeme als Abschätzung zu lesen; bei den Voreinstellungen ist er für die Shortlist klein gegenüber Reaktion und Aufheizen.' },
    { titel: 'Wärmekapazitäten der substituierten Diole und Lactone', q: ['SiewertPCCP2026', 'SiewertEF2026'],
      text: 'Die SI von Siewert et al. 2026 (Tab. S7/S8) lag nicht vor. c_{p}(l) der Diole ist mit Gl. S5 aus PCCP 2026 geschätzt (gilt streng für α,ω-Diole), der Lactone über ein CH₂-Inkrement; Δ_{l}^{g}c_{p} = c_{p}(g, B3LYP) − c_{p}(l). Die Unsicherheit liegt bei etwa ±5 % (Phenylsysteme deutlich mehr).' },
    { titel: 'Schmelzpunkte', q: ['SiewertPCCP2026'],
      text: 'Schmelzdaten liegen nur für 1,4-Butandiol vollständig vor. Für alle anderen Diole wird ein flüssiger Zulauf angenommen.' },
    { titel: '1,6-Hexandiol / ε-Caprolacton nicht bilanziert', q: ['SiewertFuel2027', 'SiewertEF2026'],
      text: 'Für den 7-Ring ist nur Δ_{r}H = 50,0 kJ/mol H₂ bekannt (Fuel 427, zitiert in Siewert et al. 2026). Δ_{r}S und belastbare Dampfdruckdaten von ε-Caprolacton fehlen hier – das System wird ergänzt, sobald Fuel 427 vorliegt.' }
  ];

  // ---------------------------------------------------------------------------
  // Messdaten zur Validierung der Dampfdruckmodelle  [T in K, p in Pa]
  // ---------------------------------------------------------------------------
  const messdaten = [
    { stoff: 'GBL', q: ['Steele1989'], methode: 'Ebulliometrie', punkte: [
      [361.087, 1999.8], [367.393, 2666.4], [383.716, 5332.9], [394.084, 7999.3], [401.836, 10665.8], [408.109, 13332.2],
      [414.616, 16665.3], [420.021, 19933.0], [427.121, 25023.3], [434.288, 31177.4], [441.431, 38564.8], [448.637, 47374.8],
      [455.878, 57817.9], [463.155, 70120.9], [470.465, 84533.0], [477.810, 101325], [485.188, 120793], [492.586, 143246],
      [500.032, 169019], [507.517, 198488], [515.037, 232017], [522.601, 270022]] },
    { stoff: 'GBL', q: ['YangJCED2016'], methode: 'Ebulliometrie', punkte: [[432.99, 30000], [450.33, 50000], [462.61, 70000], [477.8, 101325]] },
    { stoff: 'GBL', q: ['SunJCED2017'], methode: 'Ebulliometrie', punkte: [[450.25, 50000], [462.65, 70000], [477.15, 101300]] },
    { stoff: 'GBL', q: ['YanJCED2017'], methode: 'Ebulliometrie', punkte: [[420.11, 20000], [432.89, 30000], [442.63, 40000]] },
    { stoff: 'BDO', q: ['YangJCED2016'], methode: 'Ebulliometrie', punkte: [[465.51, 30000], [479.79, 50000], [489.72, 70000], [501.05, 101325]] },
    { stoff: 'BDO', q: ['SunJCED2017'], methode: 'Ebulliometrie', punkte: [[479.1, 50000], [489.25, 70000], [501.15, 101300]] },
    { stoff: 'DVL', q: ['EmelyanenkoJCT2007'], methode: 'Transpiration', punkte: [
      [278.4, 2.83], [283.2, 4.19], [283.2, 4.03], [283.3, 4.41], [288.2, 6.85], [288.3, 6.80], [288.3, 6.56], [288.3, 6.54],
      [290.3, 7.83], [293.1, 9.87], [293.3, 10.24], [294.2, 11.21], [297.9, 14.94], [298.2, 15.82], [299.2, 16.30], [303.1, 23.07],
      [303.2, 21.60], [304.3, 23.84], [307.1, 30.58], [307.1, 30.66], [308.1, 32.48], [309.3, 35.04], [313.1, 45.90], [313.1, 46.50],
      [313.2, 49.93], [313.2, 49.28], [313.2, 49.98], [318.1, 64.82], [318.1, 61.41], [318.1, 70.06], [323.1, 99.81], [323.2, 91.00],
      [323.2, 87.53], [328.1, 119.6], [328.3, 136.7], [328.4, 123.3], [333.0, 156.8], [333.2, 175.1], [333.2, 184.7], [338.1, 230.9],
      [338.2, 222.3], [338.2, 241.3], [343.1, 323.3], [343.2, 304.4], [343.2, 296.1], [348.2, 412.2], [349.2, 436.8], [350.2, 463.3],
      [351.1, 463.5], [352.1, 487.5], [353.2, 512.9]] },
    { stoff: 'M2DVL', q: ['EmelyanenkoJCT2007'], methode: 'Transpiration', punkte: [
      [283.2, 3.80], [283.2, 3.58], [285.3, 4.49], [288.2, 5.52], [288.2, 5.81], [288.4, 5.57], [293.2, 8.61], [293.3, 8.93],
      [298.2, 12.82], [298.2, 13.46], [303.0, 20.45], [303.3, 19.83], [308.2, 29.55], [308.2, 29.37], [313.2, 42.00], [313.3, 42.31],
      [318.1, 58.13], [323.2, 86.44], [328.2, 121.9], [328.2, 122.7], [333.2, 167.9], [335.2, 193.7], [338.2, 242.9], [338.3, 227.8],
      [343.2, 311.7], [348.2, 418.7], [348.2, 416.1], [352.2, 530.0], [353.1, 561.5]] }
  ];

  // ---------------------------------------------------------------------------
  // Konstanten und Voreinstellungen
  // ---------------------------------------------------------------------------
  const konstanten = {
    R: 8.314462618,          // J/(mol·K)
    T0: 298.15,              // K
    p0: 1e5,                 // Pa (Standarddruck 0,1 MPa)
    S_H2: 130.68,            // J/(mol·K), CODATA 1989
    Hu_H2: 241.83,           // kJ/mol, unterer Heizwert (−Δ_fH°(H2O, g), CODATA 1989)
    atommassen: { C: 12.011, H: 1.008, O: 15.999 } // g/mol (IUPAC, konventionelle Werte)
  };

  const voreinstellungen = {
    modus: 'umsatz',   // 'umsatz' (Zielumsatz vorgegeben) | 'temperatur' (Reaktortemperatur vorgegeben)
    X: 0.95,           // Zielumsatz
    T_C: 130,          // Reaktortemperatur in °C (Modus 'temperatur')
    p_bar: 1.0,        // Gesamtdruck im Reaktor in bar
    T0_C: 25,          // Zulauftemperatur in °C
    eta: 0,            // Anteil der fühlbaren Wärme, der zurückgewonnen wird (0…1)
    auswahl: 'shortlist' // 'shortlist' (Referenz + Stammsystem + Shortlist) | 'alle'
  };

  return { stand, quellen, stoffe, systeme, hinweise, messdaten, konstanten, voreinstellungen };
});
