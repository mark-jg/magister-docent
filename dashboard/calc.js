/* Aanwezigheidsdashboard: alle berekeningen, als pure functies.
 *
 * Invoer is steeds een lijst lesmoment-rijen (één rij per les van een klas, opgeteld over de studenten; dezelfde
 * velden als het tabblad "Per lesmoment (klas)") of een lijst student-lesmoment-rijen (één rij per student per
 * les). De rekenregels op klasniveau zijn die van het eerdere dashboard op de exports; wat daar `dash.calc` heette,
 * staat hier onder dezelfde naam. Geen DOM, geen d3, geen opslag: dit bestand werkt ook in Node (tests).
 *
 * Lesmoment-rij: klas, opleiding, id, datum (JJJJ-MM-DD), week, maandag, dag (ma..zo), begin, eind (UU:MM), min,
 *   periode, vakcode, vakbasis, vak, soort ('vak' | 'overig'), docent, docentcode, klasles ('ja' | 'nee'),
 *   op_afspraak ('ja' | 'nee'), ingeroosterd, telt_mee, aanwezig (inclusief te laat), te_laat, ziek, geoorloofd,
 *   ongeoorloofd, uitgestuurd.
 * Student-rij: sid, klas, opleiding, sleutel, id, datum, week, maandag, dag, begin, eind, min, periode, vakcode,
 *   vakbasis, vak, soort, docent, docentcode, op_afspraak, vervallen (true | false), reg ('aanwezig' | 'te_laat' |
 *   'ziek' | 'geoorloofd' | 'ongeoorloofd' | 'uitgestuurd' | 'vrijgesteld' | 'vervallen'), ziek_na.
 * Filter p: { opleiding, klas, periode, docent, vak }, elk leeg of één waarde, en klassen: de klassen van het gekozen
 * niveau van Analytics (een lijst), of null voor alles. */
var DashCalc = (() => {
  "use strict";

  /* ---------- instelbare drempels ---------- */
  const DREMPELS = {
    afglijdenPt: 20,        // Afglijden: laatste 3 weken minstens zoveel procentpunt lager dan de eerste 3 lesweken
    afglijdenHoogPt: 30,    // vanaf hier "Let op" in plaats van "Opvallend"
    herstelPt: 15,          // Herstel: laatste 3 weken minstens zoveel procentpunt hoger dan de 3 weken daarvoor
    trendWeken: 3,          // zoveel weken aan elk uiteinde
    dagdeelWeken: 3,        // Dagdeel overslaan: in minstens zoveel verschillende weken
    middagVanaf: "12:15",   // lessen die hier of later beginnen zijn "middag"
    ziekNaKeer: 3,          // Ziek na aanwezigheid: minstens zoveel keer…
    ziekNaWeken: 6,         // …in de laatste zoveel weken
    vakPt: 40,              // Vak vermijden: zoveel procentpunt vaker gemist dan de andere vakken…
    vakLessen: 5,           // …bij minstens zoveel lessen van dat vak
    teLaatAandeel: 0.20,    // Vaak te laat: bij minstens dit aandeel van de bijgewoonde lessen…
    teLaatWeken: 4,         // …in de laatste zoveel weken
    teLaatLessen: 5,        // …en minstens zoveel bijgewoonde lessen in die weken
    ongeoorloofdUren: 16,   // Veel ongeoorloofd verzuim: zoveel uur of meer…
    ongeoorloofdWeken: 4,   // …in zoveel aaneengesloten weken
    samenDagen: 8,          // Samen gemist per student: minstens zoveel keer vak A gemist op een dag met vak B
  };
  const GROEP_MIN = 5;          // kleinere groepjes worden op klasniveau niet getoond
  const KLASLES_MIN = 10;       // klasles: minstens zoveel studenten van de klas ingeroosterd…
  const KLASLES_AANDEEL = 0.5;  // …of, in een kleine klas, minstens dit deel van de klas (nooit minder dan GROEP_MIN)
  const LESWEEK_AANDEEL = 0.25; // lesweek: een week met minstens dit deel van de klaslessen van een gewone week (de mediaan)

  /* Vakcodes naar leesbare namen (uit build3.py van het eerdere dashboard). De code zonder periodevoorvoegsel
   * (M1ENG -> ENG) wordt opgezocht; staat hij er niet in, dan geldt de vaknaam uit Magister. */
  const LAB = { BIB: "Branche in Beeld", BUR: "Burgerschap", CREA: "Creatie", DT: "Digitale Tools", ENG: "Engels", INTR: "Intro branche", MMP: "Muziekmarketing", NED: "Nederlands",
    PITC: "Pitchen", PRM: "Project Management", PS: "Professional Skills", REK: "Rekenen", SLB: "SLB", SLBG: "SLB-gesprekken", REC: "Recovery", MVID: "Music video",
    "M&C": "Marketing en communicatie", PROJ: "Projectweek", Intro: "Introductieweek", opdracht: "Opdracht", Excursie: "Excursie", Onbekend: "Onbekend" };
  const OVERIG = new Set(["PROJ", "Intro", "opdracht", "Excursie", "Onbekend"]);
  function vakInfo(vakcode, vaknaam = "") {
    const code = String(vakcode || ""), vakbasis = code.replace(/^M\d+/, "");
    const naam = String(vaknaam || "").trim();
    const vak = LAB[vakbasis] || LAB[code] || (naam && naam !== code ? naam : vakbasis || code);
    const soort = OVERIG.has(vakbasis) || OVERIG.has(code) || /^Onbekend/.test(code) ? "overig" : "vak";
    return { vakbasis, vak, soort };
  }
  const opleidingVan = (klas) => (/[A-Za-z]+/.exec(String(klas || "")) || [""])[0].toUpperCase();
  /* Vanaf hoeveel ingeroosterde studenten een les een klasles is, bij een klas van `studenten` studenten. */
  const klaslesVanaf = (studenten) => Math.max(GROEP_MIN, Math.min(KLASLES_MIN, Math.ceil(KLASLES_AANDEEL * (studenten || 0))));

  /* ---------- kleine hulpjes (wat d3 in het eerdere dashboard deed) ---------- */
  const oplopend = (a, b) => (a == null || b == null ? NaN : a < b ? -1 : a > b ? 1 : a >= b ? 0 : NaN);
  const som = (a, f = (x) => x) => { let s = 0; for (let i = 0; i < a.length; i++) { const v = +f(a[i], i); if (v) s += v; } return s; };
  const gem = (a, f = (x) => x) => { let s = 0, n = 0; for (let i = 0; i < a.length; i++) { const v = f(a[i], i); if (v != null && !isNaN(+v)) { s += +v; n++; } } return n ? s / n : undefined; };
  /* Zoals d3.groups: [[sleutel, rijen], …] in de volgorde waarin de sleutels voorkomen. */
  function groepen(a, f) {
    const m = new Map();
    for (const x of a) { const k = f(x); let g = m.get(k); if (!g) m.set(k, g = []); g.push(x); }
    return [...m.entries()];
  }
  const uniek = (a) => [...new Set(a)];
  const minuten = (t) => { const [h, m] = String(t).split(":").map(Number); return h * 60 + m; };
  const pct = (v) => (v == null || isNaN(v) ? "—" : (v * 100).toFixed(0) + "%");
  const pt = (d) => (d == null || isNaN(d) ? "—" : (d >= 0 ? "+" : "−") + Math.abs(Math.round(d * 100)) + " pt");
  const fmtPt = (v) => (v >= 0 ? "+" : "−") + Math.abs(v).toFixed(1).replace(".", ",") + " pt";
  const toon = (v) => (v == null || isNaN(v) ? "hx" : v < 0.5 ? "h0" : v < 0.65 ? "h1" : v < 0.8 ? "h2" : "h3");
  const MND = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];
  const DAGEN = ["ma", "di", "wo", "do", "vr", "za", "zo"];
  const DAGNAAM = { ma: "maandag", di: "dinsdag", wo: "woensdag", do: "donderdag", vr: "vrijdag", za: "zaterdag", zo: "zondag" };
  const plusDagen = (iso, n) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const dagDatum = (iso) => { const d = new Date(iso + "T12:00:00Z"); return `${d.getUTCDate()} ${MND[d.getUTCMonth()]}`; };
  const opsomming = (a) => (a.length <= 1 ? a.join("") : a.slice(0, -1).join(", ") + " en " + a[a.length - 1]);
  /* "week 47", "week 47 t/m 49" (aaneengesloten) of "week 40, 42 en 45". */
  function wekenTekst(nrs) {
    const w = uniek(nrs.map((x) => String(x).replace("wk ", "")));
    if (!w.length) return "";
    const rij = w.every((x, i) => i === 0 || +x === +w[i - 1] + 1 || (+x === 1 && +w[i - 1] >= 52));
    return "week " + (w.length > 2 && rij ? `${w[0]} t/m ${w[w.length - 1]}` : opsomming(w));
  }

  /* ---------- filter en optellen ---------- */
  const leeg = (p) => ({ opleiding: (p && p.opleiding) || "", klas: (p && p.klas) || "", periode: (p && p.periode) || "", docent: (p && p.docent) || "", vak: (p && p.vak) || "", klassen: (p && p.klassen) || null });
  function match(r, p, skip) {
    const s = skip || [];
    if (!(r.klasles === "ja" && r.op_afspraak !== "ja")) return false;
    if (p.opleiding && !s.includes("opleiding") && r.opleiding !== p.opleiding) return false;
    if (p.klas && !s.includes("klas") && r.klas !== p.klas) return false;
    if (p.klassen && !p.klassen.includes(r.klas)) return false;   // het niveau van Analytics
    if (p.periode && !s.includes("periode") && r.periode !== p.periode) return false;
    if (p.docent && !s.includes("docent") && !String(r.docent).split(", ").includes(p.docent)) return false;
    if (p.vak && !s.includes("vak") && r.vak !== p.vak) return false;
    return true;
  }
  /* groep: het grootste aantal studenten dat bij één van de lessen meetelde (voor de ondergrens van 5). */
  function tel(rs) {
    const s = { lesmomenten: rs.length, telt_mee: 0, aanwezig: 0, te_laat: 0, ziek: 0, ongeoorloofd: 0, geoorloofd: 0, uitgestuurd: 0, overig: 0, groep: 0, redenen: {} };
    for (const r of rs) { if (r.redenen) for (const k in r.redenen) s.redenen[k] = (s.redenen[k] || 0) + r.redenen[k]; s.telt_mee += +r.telt_mee; s.aanwezig += +r.aanwezig; s.te_laat += +r.te_laat || 0; s.ziek += +r.ziek; s.ongeoorloofd += +r.ongeoorloofd; s.geoorloofd += +r.geoorloofd; s.uitgestuurd += +r.uitgestuurd; s.overig += (+r.geoorloofd) + (+r.uitgestuurd); if (+r.telt_mee > s.groep) s.groep = +r.telt_mee; }
    s.pct = s.telt_mee ? s.aanwezig / s.telt_mee : null;
    return s;
  }
  const klein = (x) => x != null && x.groep != null && x.groep < GROEP_MIN;
  /* Trend: laatste drie weken min eerste drie lesweken (na de intro), over rijen met telt_mee en aanwezig. */
  function trend(weeks) {
    const ws = weeks.filter((w) => !w.intro && w.telt_mee > 0);
    if (ws.length < 4) return null;
    const n = Math.min(3, Math.floor(ws.length / 2));
    const f = (a) => som(a, (w) => w.aanwezig) / som(a, (w) => w.telt_mee);
    return f(ws.slice(-n)) - f(ws.slice(0, n));
  }
  const perWeek = (rows) => groepen(rows, (r) => r.maandag).sort((a, b) => oplopend(a[0], b[0]));
  const isIntro = (g) => g.filter((r) => r.vakbasis === "Intro").length > g.length / 2;

  /* ---------- lesweken: dit schooljaar naast het vorige ----------
   * Het schooljaar begint niet elk jaar in dezelfde kalenderweek, en vakanties verschuiven mee. Twee schooljaren
   * vergelijk je daarom per lesweek: de n-de week met lessen naast de n-de week met lessen.
   *
   * lesweken(): de maandagen (JJJJ-MM-DD) van de lesweken, op volgorde. Een lesweek is een week waarin de klassen
   * (allemaal, of alleen `klassen`) klaslessen hadden; een week met maar een enkele les (een herkansing in een
   * vakantie) telt niet. Geef de lesmomenten van het hele schooljaar: lesweek 1 is de eerste week met lessen. */
  function lesweken(lesmomenten, klassen = null) {
    const n = new Map();
    for (const r of lesmomenten) if (r.klasles === "ja" && r.op_afspraak !== "ja" && (!klassen || klassen.includes(r.klas))) n.set(r.maandag, (n.get(r.maandag) || 0) + 1);
    if (!n.size) return [];
    const tel = [...n.values()].sort((a, b) => a - b), drempel = LESWEEK_AANDEEL * tel[Math.floor(tel.length / 2)];
    return [...n.entries()].filter(([, v]) => v >= drempel).map(([maandag]) => maandag).sort();
  }
  const dagenTussen = (a, b) => Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 864e5);
  /* Koppelt de lesweken van dit schooljaar (`nu`) die in van..tot vallen aan dezelfde lesweken van het vorige (`toen`).
   * Geeft [{ nr, nu, toen, van, tot }]: het nummer van de lesweek, de maandag in beide jaren, en de dagen van de week
   * van toen die meetellen. Begint of eindigt de periode midden in een week, dan tellen van de week van toen dezelfde
   * weekdagen mee. Een lesweek die het vorige schooljaar niet had, valt weg. */
  function zelfdeLesweken(nu, toen, van, tot) {
    const uit = [];
    nu.forEach((m, i) => {
      if (!toen[i] || m > tot || plusDagen(m, 6) < van) return;
      uit.push({ nr: i + 1, nu: m, toen: toen[i], van: plusDagen(toen[i], Math.max(0, dagenTussen(m, van))), tot: plusDagen(toen[i], Math.min(6, dagenTussen(m, tot))) });
    });
    return uit;
  }
  /* De rijen (lesmomenten of student-rijen) van toen die in de gekoppelde lesweken vallen. */
  function inLesweken(rijen, paren) {
    const op = new Map(paren.map((x) => [x.toen, x]));
    return rijen.filter((r) => { const x = op.get(r.maandag); return !!x && r.datum >= x.van && r.datum <= x.tot; });
  }

  /* ---------- klasniveau (rekenregels van het eerdere dashboard) ---------- */
  function opties(lesmomenten) {
    const rs = lesmomenten.filter((r) => r.klasles === "ja" && r.op_afspraak !== "ja");
    const out = [];
    const add = (soort, vals) => uniek(vals).filter(Boolean).sort().forEach((waarde) => out.push({ soort, waarde }));
    add("opleiding", rs.map((r) => r.opleiding));
    groepen(rs, (r) => r.klas).sort((a, b) => oplopend(a[0], b[0])).forEach(([klas, g]) => out.push({ soort: "klas", waarde: klas, opleiding: g[0].opleiding }));
    add("periode", rs.map((r) => r.periode));
    add("docent", rs.filter((r) => r.soort === "vak" && !String(r.docentcode).includes("|")).map((r) => r.docent));
    add("vak", rs.filter((r) => r.soort === "vak").map((r) => r.vak));
    return out;
  }

  function weken(lesmomenten, p) {
    const rs = lesmomenten.filter((r) => match(r, p));
    return perWeek(rs).map(([maandag, g]) => {
      const s = tel(g);
      const intro = isIntro(g);
      const proj = g.filter((r) => r.vakbasis === "PROJ").length > g.length / 2;
      const per = groepen(g, (r) => r.periode).sort((a, b) => b[1].length - a[1].length)[0][0];
      return { week: "wk " + g[0].week, maandag, periode: per, intro, soort: intro ? "introweek" : proj ? "projectweek" : "lesweek", ...s,
        ziek_pct: s.ziek / s.telt_mee, ongeo_pct: s.ongeoorloofd / s.telt_mee, overig_pct: s.overig / s.telt_mee,
        te_laat_pct: s.te_laat / s.telt_mee, geo_pct: s.geoorloofd / s.telt_mee, uit_pct: s.uitgestuurd / s.telt_mee };
    });
  }

  /* Kerncijfers: hele periode, eerste lesweken na de intro en laatste weken (elk hooguit drie). null zonder weken. */
  function kpi(wk) {
    if (!wk || !wk.length) return null;
    const ws = wk.filter((w) => !w.intro);
    const agg = (a) => { const t = som(a, (w) => w.telt_mee); return t ? { p: som(a, (w) => w.aanwezig) / t, o: som(a, (w) => w.ongeoorloofd) / t, z: som(a, (w) => w.ziek) / t } : { p: null, o: null, z: null }; };
    const n = Math.min(3, Math.max(1, Math.floor(ws.length / 2)));
    const b = ws.slice(0, n), e = ws.slice(-n), tot = agg(wk), ab = agg(b), ae = agg(e);
    return { totaal_pct: tot.p, lesmomenten: som(wk, (w) => w.lesmomenten), begin_pct: ab.p, eind_pct: ae.p,
      delta: ab.p != null && ae.p != null ? ae.p - ab.p : null, begin_ongeo: ab.o, eind_ongeo: ae.o, begin_ziek: ab.z, eind_ziek: ae.z,
      begin_weken: b.map((w) => w.week).join(", "), eind_weken: e.map((w) => w.week).join(", ") };
  }

  function klasweek(lesmomenten, p) {
    const rs = lesmomenten.filter((r) => match(r, p, ["klas"]));
    const out = [];
    groepen(rs, (r) => r.klas).forEach(([klas, g]) => perWeek(g).forEach(([maandag, w]) => {
      const s = tel(w);
      out.push({ klas, maandag, week: "wk " + w[0].week, intro: isIntro(w), telt_mee: s.telt_mee, aanwezig: s.aanwezig, ongeoorloofd: s.ongeoorloofd, pct: s.pct, lesmomenten: w.length, groep: s.groep });
    }));
    return out.sort((a, b) => oplopend(a.klas, b.klas) || oplopend(a.maandag, b.maandag));
  }

  function klastotaal(kw, klassen) {
    return groepen(kw || [], (r) => r.klas).map(([klas, ws]) => {
      const t = som(ws, (w) => w.telt_mee);
      const k = (klassen || []).find((x) => x.klas === klas) || {};
      return { klas, studenten: k.studenten, opleiding: k.opleiding, telt_mee: t, pct: t ? som(ws, (w) => w.aanwezig) / t : null, ongeo_pct: t ? som(ws, (w) => w.ongeoorloofd) / t : null, trend: trend(ws),
        groep: Math.max(0, ...ws.map((w) => w.groep || 0)) };
    }).sort((a, b) => oplopend(a.klas, b.klas));
  }

  /* Gewone vakken met één docent, per week. */
  function rijweek(lesmomenten, p) {
    const rs = lesmomenten.filter((r) => match(r, p) && r.soort === "vak" && !String(r.docentcode).includes("|"));
    const out = [];
    groepen(rs, (r) => r.vak + " · " + r.docent).forEach(([rij, g]) => perWeek(g).forEach(([maandag, w]) => {
      const s = tel(w);
      out.push({ rij, vak: w[0].vak, docent: w[0].docent, maandag, week: "wk " + w[0].week, telt_mee: s.telt_mee, aanwezig: s.aanwezig, ziek: s.ziek, ongeoorloofd: s.ongeoorloofd, pct: s.pct, lesmomenten: w.length,
        klassen: uniek(w.map((r) => r.klas)).join(", "), groep: s.groep });
    }));
    return out;
  }

  function rijen(rw) {
    return groepen(rw || [], (r) => r.rij).map(([rij, ws]) => {
      const t = som(ws, (w) => w.telt_mee);
      return { rij, vak: ws[0].vak, docent: ws[0].docent, weken: ws.length, lesmomenten: som(ws, (w) => w.lesmomenten), telt_mee: t,
        pct: som(ws, (w) => w.aanwezig) / t, ziek_pct: som(ws, (w) => w.ziek) / t, ongeo_pct: som(ws, (w) => w.ongeoorloofd) / t,
        trend: trend(ws), klassen: uniek(ws.flatMap((w) => w.klassen.split(", "))).sort().join(", "), groep: Math.max(0, ...ws.map((w) => w.groep || 0)) };
    });
  }
  const sorteerRijen = (rs, hoe) => rs.slice().sort(hoe === "alfa" ? (a, b) => oplopend(a.vak, b.vak) || oplopend(a.docent, b.docent)
    : hoe === "daling" ? (a, b) => (a.trend == null) - (b.trend == null) || a.trend - b.trend : (a, b) => a.pct - b.pct);

  function vakklas(lesmomenten, p) {
    const rs = lesmomenten.filter((r) => match(r, p, ["klas", "vak"]) && r.soort === "vak");
    const out = [];
    groepen(rs, (r) => r.vak).forEach(([vak, vg]) => groepen(vg, (r) => r.klas).forEach(([klas, g]) => {
      const s = tel(g);
      out.push({ vak, klas, pct: s.pct, telt_mee: s.telt_mee, lesmomenten: g.length, ongeo_pct: s.ongeoorloofd / s.telt_mee, docent: uniek(g.map((r) => r.docent)).join(" / "), groep: s.groep });
    }));
    return out;
  }

  /* Alle klaslessen van de gekozen klas (of de eerste), per les. `vervallen`: lesmoment-rijen van vervallen lessen;
   * die komen er als eigen rij bij (vervallen: true, zonder cijfers) en tellen nergens in mee. */
  function klaslessen(lesmomenten, p, vervallen = []) {
    const all = lesmomenten.filter((r) => match(r, p, ["klas", "periode", "docent", "vak"]));
    const klas = p.klas || (all[0] && all[0].klas) || "";
    const kies = (r) => r.klas === klas && (!p.periode || r.periode === p.periode);
    const rij = (r, weg) => ({ klas, id: r.id, datum: r.datum, maandag: r.maandag, week: "wk " + r.week, periode: r.periode, dag: r.dag, begin: r.begin, eind: r.eind,
      vak: r.vak, docent: r.docent, telt_mee: weg ? 0 : r.telt_mee, aanwezig: weg ? 0 : r.aanwezig, ziek: weg ? 0 : r.ziek, ongeoorloofd: weg ? 0 : r.ongeoorloofd,
      pct: !weg && r.telt_mee ? r.aanwezig / r.telt_mee : null, vervallen: !!weg, groep: weg ? null : +r.telt_mee });
    const weg = vervallen.filter((r) => match(r, p, ["klas", "periode", "docent", "vak"]) && kies(r)).map((r) => rij(r, true));
    return all.filter(kies).map((r) => rij(r, false)).concat(weg).sort((a, b) => oplopend(a.datum, b.datum) || oplopend(a.begin, b.begin));
  }

  /* Vaste lesmomenten van één klas in één periode: per dag en begintijd het vak dat er het vaakst stond. */
  function slots(lesmomenten, p) {
    const all = lesmomenten.filter((r) => match(r, p, ["klas", "periode", "docent", "vak"]) && r.soort === "vak");
    const klas = p.klas || (all[0] && all[0].klas) || "";
    const kr = all.filter((r) => r.klas === klas);
    const laatste = kr.reduce((m, r) => (m == null || oplopend(r.datum, m.datum) > 0 ? r : m), null);
    const periode = p.periode || (laatste ? laatste.periode : "");
    const rs = kr.filter((r) => r.periode === periode);
    const out = [];
    groepen(rs, (r) => r.dag).forEach(([dag, dg]) => groepen(dg, (r) => r.begin).forEach(([begin, g]) => {
      const byVak = groepen(g, (r) => r.vakcode + "|" + r.eind).sort((a, b) => b[1].length - a[1].length);
      const top = byVak[0][1];
      if (top.length < 2) return;
      const s = tel(top);
      out.push({ klas, periode, dag, begin, eind: top[0].eind, vak: top[0].vak, docent: groepen(top, (r) => r.docent).sort((a, b) => b[1].length - a[1].length)[0][0],
        lesmomenten: top.length, pct: s.pct, ziek_pct: s.ziek / s.telt_mee, ongeo_pct: s.ongeoorloofd / s.telt_mee,
        anders: byVak.slice(1).map(([, gg]) => gg[0].vak + " (" + gg.length + "x)").join(", "), groep: s.groep });
    }));
    return out;
  }

  /* ---------- samenhang ---------- */
  const corr = (xs, ys) => { const mx = gem(xs), my = gem(ys); let a = 0, b = 0, c = 0; xs.forEach((x, i) => { a += (x - mx) * (ys[i] - my); b += (x - mx) ** 2; c += (ys[i] - my) ** 2; }); return b && c ? a / Math.sqrt(b * c) : null; };
  /* Elke les met zijn afwijking van dezelfde klas in dezelfde week (rel); filters opleiding, klas en periode. */
  function basis(lesmomenten, p) {
    const rs = lesmomenten.filter((r) => match(r, p, ["vak", "docent"]));
    const wk = new Map(groepen(rs, (r) => r.klas + "|" + r.maandag).map(([k, g]) => [k, som(g, (r) => r.aanwezig) / som(g, (r) => r.telt_mee)]));
    return rs.filter((r) => r.telt_mee > 0).map((r) => { const pc = r.aanwezig / r.telt_mee; return { ...r, pct: pc, rel: pc - wk.get(r.klas + "|" + r.maandag), rij: r.vak + " · " + r.docent, b: minuten(r.begin), e: minuten(r.eind) }; });
  }
  function inSel(rij, p) { const [vak, docent] = rij.split(" · "); return (!p.vak || vak === p.vak) && (!p.docent || String(docent).split(", ").includes(p.docent)); }
  const splitRij = (rij) => { const i = rij.indexOf(" · "); return [rij.slice(0, i), rij.slice(i + 3)]; };

  /* Helling (procentpunt per week) van een vak bij een docent ten opzichte van de klas. Minstens 4 weken. */
  function eigentrend(lesmomenten, p) {
    const rs = basis(lesmomenten, p).filter((r) => r.soort === "vak" && !String(r.docentcode).includes("|"));
    return groepen(rs, (r) => r.rij).map(([rij, g]) => {
      const xs = g.map((r) => new Date(r.maandag + "T00:00:00Z").getTime() / 6048e5), ys = g.map((r) => r.rel);
      const wk = new Set(g.map((r) => r.maandag)).size;
      if (wk < 4) return null;
      const mx = gem(xs), my = gem(ys);
      const helling = som(xs, (x, i) => (x - mx) * (ys[i] - my)) / som(xs, (x) => (x - mx) ** 2);
      return { rij, vak: g[0].vak, docent: g[0].docent, lessen: g.length, weken: wk, gem_lln: gem(g, (r) => r.telt_mee), helling_pt: helling * 100, niveau_pt: my * 100, klassen: uniek(g.map((r) => r.klas)).sort().join(", ") };
    }).filter(Boolean).sort((a, b) => a.helling_pt - b.helling_pt);
  }

  /* Aansluitende lessen op dezelfde dag (hooguit 45 minuten ertussen): verschil in aanwezigheid, en dat verschil
   * min wat er gemiddeld op die twee tijdstippen gebeurt (gecorrigeerd). */
  function overgangen(lesmomenten, p) {
    const rs = basis(lesmomenten, p).filter((r) => r.soort === "vak");
    const pairs = [];
    groepen(rs, (r) => r.klas + "|" + r.datum).forEach(([, g]) => {
      g.sort((a, b) => a.b - b.b);
      for (let i = 1; i < g.length; i++) { const a = g[i - 1], b = g[i]; if (b.b - a.e >= 0 && b.b - a.e <= 45 && a.vak !== b.vak) pairs.push({ a, b, slot: a.begin + ">" + b.begin, d: b.pct - a.pct }); }
    });
    const slotGem = new Map(groepen(pairs, (x) => x.slot).map(([k, g]) => [k, gem(g, (x) => x.d)]));
    return groepen(pairs, (x) => x.a.rij + " → " + x.b.rij).map(([paar, g]) => ({
      paar, van: g[0].a.rij, naar: g[0].b.rij, keer: g.length, gem_lln: gem(g, (x) => x.b.telt_mee), tijd: uniek(g.map((x) => x.a.dag + " " + x.a.begin + "/" + x.b.begin)).join(", "),
      klassen: uniek(g.map((x) => x.a.klas)).sort().join(", "),
      verschil_pt: gem(g, (x) => x.d) * 100, gecorrigeerd_pt: gem(g, (x) => x.d - slotGem.get(x.slot)) * 100 })).sort((a, b) => a.gecorrigeerd_pt - b.gecorrigeerd_pt);
  }

  /* Klasbenadering: per paar vakken op dezelfde dag de correlatie van hun afwijking van het eigen gemiddelde. */
  function dagparen(lesmomenten, p) {
    const rs = basis(lesmomenten, p).filter((r) => r.soort === "vak");
    const g0 = new Map(groepen(rs, (r) => r.rij).map(([k, g]) => [k, gem(g, (r) => r.rel)]));
    const dag = new Map();
    rs.forEach((r) => { const k = r.klas + "|" + r.datum; if (!dag.has(k)) dag.set(k, new Map()); const m = dag.get(k); const dev = r.rel - g0.get(r.rij); if (!m.has(r.rij)) m.set(r.rij, { s: 0, n: 0, b: [] }); const o = m.get(r.rij); o.s += dev; o.n++; o.b.push([r.b, r.e]); });
    const P = new Map();
    dag.forEach((m) => { const keys = [...m.keys()].sort(); for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) {
      const A = m.get(keys[i]), B = m.get(keys[j]), k = keys[i] + " + " + keys[j];
      if (!P.has(k)) P.set(k, { a: keys[i], b: keys[j], xs: [], ys: [], aansl: false });
      const q = P.get(k); q.xs.push(A.s / A.n); q.ys.push(B.s / B.n);
      if (A.b.some(([b1, e1]) => B.b.some(([b2, e2]) => (b2 - e1 >= 0 && b2 - e1 <= 45) || (b1 - e2 >= 0 && b1 - e2 <= 45)))) q.aansl = true;
    } });
    return [...P.entries()].filter(([, q]) => q.xs.length >= 5).map(([paar, q]) => ({ paar, a: q.a, b: q.b, dagen: q.xs.length, aansluitend: q.aansl ? "ja" : "nee", samenhang: corr(q.xs, q.ys) }))
      .filter((x) => x.samenhang != null).sort((x, y) => y.samenhang - x.samenhang);
  }

  /* Per student: mist wie vak A mist op dezelfde dag ook vak B, vaker dan die student B gewoonlijk mist?
   * Een vak telt op een dag als gemist als de student alle lessen van dat vak die dag miste. Per paar (A, B):
   *   dagen     student-dagen waarop A gemist is en B ook op het rooster stond
   *   kans      aandeel daarvan waarop B ook gemist is
   *   verwacht  hoe vaak dezelfde studenten B gemiddeld missen (gewogen naar hun aandeel in `dagen`)
   * Alleen paren met minstens DREMPELS.samenDagen dagen en minstens GROEP_MIN verschillende studenten. */
  function samenGemist(studentRijen, p, drempels = DREMPELS) {
    const rs = studentBasis(studentRijen, p, ["vak", "docent"]).filter((r) => r.soort === "vak");
    const dag = new Map();    // student|datum -> Map(rij -> { n, gemist })
    for (const r of rs) {
      const k = r.sid + "|" + r.datum, rij = r.vak + " · " + r.docent;
      if (!dag.has(k)) dag.set(k, { sid: r.sid, vakken: new Map() });
      const m = dag.get(k).vakken; if (!m.has(rij)) m.set(rij, { n: 0, gemist: 0 });
      const o = m.get(rij); o.n++; if (GEMIST.has(r.reg)) o.gemist++;
    }
    const kans = new Map();   // student|rij -> { dagen, gemist }
    dag.forEach(({ sid, vakken }) => vakken.forEach((o, rij) => { const k = sid + "|" + rij; if (!kans.has(k)) kans.set(k, { dagen: 0, gemist: 0 }); const q = kans.get(k); q.dagen++; if (o.gemist === o.n) q.gemist++; }));
    const P = new Map();
    dag.forEach(({ sid, vakken }) => {
      for (const [a, A] of vakken) {
        if (A.gemist !== A.n) continue;
        for (const [b, B] of vakken) {
          if (a === b) continue;
          const k = a + " → " + b;
          if (!P.has(k)) P.set(k, { a, b, dagen: 0, samen: 0, verwacht: 0, studenten: new Set() });
          const q = P.get(k), kb = kans.get(sid + "|" + b);
          q.dagen++; if (B.gemist === B.n) q.samen++; q.verwacht += kb.gemist / kb.dagen; q.studenten.add(sid);
        }
      }
    });
    return [...P.values()].filter((q) => q.dagen >= drempels.samenDagen && q.studenten.size >= GROEP_MIN)
      .map((q) => ({ paar: q.a + " → " + q.b, a: q.a, b: q.b, dagen: q.dagen, samen: q.samen, studenten: q.studenten.size, kans: q.samen / q.dagen, verwacht: q.verwacht / q.dagen, verschil_pt: (q.samen - q.verwacht) / q.dagen * 100 }))
      .sort((x, y) => y.verschil_pt - x.verschil_pt);
  }

  /* ---------- signaleringen op klas- en vakniveau (regels en drempels van het eerdere dashboard) ---------- */
  function signalen(kw, et, ov, dp, p) {
    const out = [], P = pct;
    const nm = (rij) => { const i = rij.indexOf(" · "); return `${rij.slice(0, i)} (${rij.slice(i + 3)})`; };
    const lln = (ptn, n) => Math.max(1, Math.round(Math.abs(ptn) / 100 * n));
    const wk = (a, b) => `week ${a.replace("wk ", "")} t/m ${b.replace("wk ", "")}`;
    const pk = p && p.klas;
    groepen(kw || [], (r) => r.klas).forEach(([klas, ws]) => {
      if (pk && klas !== pk) return;
      const w = ws.filter((x) => !x.intro && x.telt_mee > 0);
      if (w.length < 6) return;
      const f = (a) => som(a, (x) => x.aanwezig) / som(a, (x) => x.telt_mee), g = (a) => som(a, (x) => x.ongeoorloofd) / som(a, (x) => x.telt_mee);
      const b = w.slice(0, 3), e = w.slice(-3), d = f(e) - f(b);
      if (d <= -0.1) out.push({ ernst: d <= -0.2 ? "hoog" : "midden", soort: "klas", betrokken: "", gewicht: -d * 100,
        titel: `${klas}: steeds minder studenten in de les`,
        tekst: `In ${wk(b[0].week, b[2].week)} was ${P(f(b))} van de studenten in de les, in ${wk(e[0].week, e[2].week)} nog ${P(f(e))}. Ongeoorloofd wegblijven ging van ${P(g(b))} naar ${P(g(e))} van de lessen.` });
    });
    (et || []).filter((r) => r.weken >= 6).forEach((r) => {
      const tot = r.helling_pt * r.weken, n = lln(tot, r.gem_lln);
      if (r.helling_pt <= -1) out.push({ ernst: tot <= -15 ? "hoog" : "midden", soort: "trend", betrokken: r.rij, gewicht: -tot,
        titel: `${nm(r.rij)} loopt sneller leeg dan de rest`,
        tekst: `Over ${r.weken} weken is de opkomst bij dit vak ongeveer ${Math.round(-tot)} procentpunt harder gedaald dan bij de andere lessen van dezelfde klas. In een les van zo'n ${Math.round(r.gem_lln)} studenten zijn dat er nu ongeveer ${n} minder dan je zou verwachten (${r.klassen}).` });
      else if (r.helling_pt >= 1) out.push({ ernst: "positief", soort: "trend", betrokken: r.rij, gewicht: tot,
        titel: `${nm(r.rij)} houdt studenten beter vast`,
        tekst: `Over ${r.weken} weken is de opkomst bij dit vak ongeveer ${Math.round(tot)} procentpunt minder gedaald dan bij de andere lessen van dezelfde klas (${r.klassen}).` });
    });
    (ov || []).filter((r) => r.keer >= 3).forEach((r) => {
      const n = lln(r.gecorrigeerd_pt, r.gem_lln);
      if (n < 2) return;
      const zeker = r.keer < 5 ? ` Gemeten over maar ${r.keer} keer, dus voorzichtig mee omgaan.` : ` Gemeten over ${r.keer} keer.`;
      if (r.gecorrigeerd_pt <= -5) out.push({ ernst: r.gecorrigeerd_pt <= -10 ? "hoog" : "midden", soort: "overgang", betrokken: r.van + "|" + r.naar, gewicht: -r.gecorrigeerd_pt,
        titel: `Na ${nm(r.van)} haken studenten af`,
        tekst: `Als ${nm(r.naar)} direct daarna komt (${r.tijd}, ${r.klassen}), zitten daar gemiddeld ongeveer ${n} studenten minder dan je op dat tijdstip zou verwachten.` + zeker });
      else if (r.gecorrigeerd_pt >= 8) out.push({ ernst: "positief", soort: "overgang", betrokken: r.van + "|" + r.naar, gewicht: r.gecorrigeerd_pt,
        titel: `${nm(r.naar)} trekt extra studenten`,
        tekst: `Na ${nm(r.van)} (${r.tijd}, ${r.klassen}) zitten er bij ${nm(r.naar)} gemiddeld ongeveer ${n} studenten meer dan je op dat tijdstip zou verwachten.` + zeker });
    });
    (dp || []).filter((r) => r.samenhang >= 0.75 && r.dagen >= 6).forEach((r) => out.push({ ernst: "midden", soort: "dag", betrokken: r.a + "|" + r.b, gewicht: r.samenhang * 10,
      titel: `${nm(r.a)} en ${nm(r.b)} gaan samen op en neer`,
      tekst: `Op dagen dat het ene vak slechter bezocht wordt dan normaal, geldt dat bijna altijd ook voor het andere (${r.dagen} dagen bekeken). ` + (r.aansluitend === "ja" ? "Ze staan direct na elkaar: studenten lijken het hele dagdeel over te slaan." : "Ze staan op dezelfde dag: studenten lijken de hele dag weg te blijven.") }));
    const rang = { hoog: 0, midden: 1, positief: 2 };
    return out.sort((a, b) => (a.soort === "klas" ? 0 : 1) - (b.soort === "klas" ? 0 : 1) || rang[a.ernst] - rang[b.ernst] || b.gewicht - a.gewicht);
  }
  /* Met een gekozen vak of docent alleen de signaleringen waar die bij betrokken is. */
  function signalenInSelectie(sig, p) {
    return p.vak || p.docent ? sig.filter((r) => r.betrokken && r.betrokken.split("|").some((x) => inSel(x, p))) : sig;
  }
  const ERNST = { hoog: "Let op", midden: "Opvallend", positief: "Positief" };

  /* ---------- per student ---------- */
  const GEMIST = new Set(["ziek", "geoorloofd", "ongeoorloofd", "uitgestuurd"]);
  const ERBIJ = new Set(["aanwezig", "te_laat"]);

  /* De lessen van studenten die meetellen: gaat door, niet vrijgesteld, niet op afspraak, binnen het filter.
   * Anders dan op klasniveau tellen ook lessen bij een andere groep mee: het gaat om de eigen lessen van de student. */
  function studentBasis(studentRijen, p, skip) {
    const s = skip || [];
    return studentRijen.filter((r) => !r.vervallen && r.reg !== "vrijgesteld" && r.reg !== "vervallen" && r.op_afspraak !== "ja"
      && (!p.opleiding || s.includes("opleiding") || r.opleiding === p.opleiding) && (!p.klas || s.includes("klas") || r.klas === p.klas) && (!p.klassen || p.klassen.includes(r.klas))
      && (!p.periode || s.includes("periode") || r.periode === p.periode)
      && (!p.docent || s.includes("docent") || String(r.docent).split(", ").includes(p.docent)) && (!p.vak || s.includes("vak") || r.vak === p.vak));
  }
  /* Alle lessen van studenten die doorgingen (ook op afspraak), alleen gefilterd op opleiding en klas: de basis voor
   * de uren ongeoorloofd verzuim. */
  function studentAlles(studentRijen, p) {
    return studentRijen.filter((r) => !r.vervallen && r.reg !== "vrijgesteld" && r.reg !== "vervallen" && (!p.opleiding || r.opleiding === p.opleiding) && (!p.klas || r.klas === p.klas) && (!p.klassen || p.klassen.includes(r.klas)));
  }

  /* Ziek gemeld na eerdere aanwezigheid: dezelfde student was die dag in een eerdere les aanwezig of te laat.
   * Geeft nieuwe rijen terug met ziek_na gezet. */
  function metZiekNa(studentRijen) {
    const op = studentRijen.map((r, i) => [r, i]).sort((a, b) => oplopend(a[0].sid, b[0].sid) || oplopend(a[0].datum, b[0].datum) || minuten(a[0].begin) - minuten(b[0].begin) || a[1] - b[1]);
    const gezien = new Set(), uit = new Array(studentRijen.length);
    for (const [r, i] of op) {
      const k = r.sid + "|" + r.datum;
      uit[i] = { ...r, ziek_na: !r.vervallen && r.reg === "ziek" && gezien.has(k) };
      if (!r.vervallen && ERBIJ.has(r.reg)) gezien.add(k);
    }
    return uit;
  }

  function telStudent(rs) {
    const s = { lessen: rs.length, aanwezig: 0, te_laat: 0, ziek: 0, geoorloofd: 0, ongeoorloofd: 0, uitgestuurd: 0, ziek_na: 0 };
    for (const r of rs) { if (ERBIJ.has(r.reg)) s.aanwezig++; if (r.reg === "te_laat") s.te_laat++; else if (GEMIST.has(r.reg)) s[r.reg]++; if (r.ziek_na) s.ziek_na++; }
    s.gemist = s.lessen - s.aanwezig;
    s.pct = s.lessen ? s.aanwezig / s.lessen : null;
    return s;
  }
  /* Weken van één student, in de vorm die trend() verwacht. */
  function studentWeken(rs) {
    return perWeek(rs).map(([maandag, g]) => { const s = telStudent(g); return { maandag, week: "wk " + g[0].week, intro: isIntro(g), telt_mee: s.lessen, aanwezig: s.aanwezig, gemist: s.gemist, ongeoorloofd: s.ongeoorloofd, ziek: s.ziek, geoorloofd: s.geoorloofd, uitgestuurd: s.uitgestuurd, te_laat: s.te_laat, pct: s.pct }; });
  }

  /* Eén rij per student: aanwezig %, trend, ongeoorloofd, ziek, te laat, ziek na aanwezigheid en het weekverloop. */
  function studenten(studentRijen, p) {
    return groepen(studentBasis(studentRijen, p), (r) => r.sid).map(([sid, g]) => {
      const s = telStudent(g), wk = studentWeken(g);
      return { sid, klas: g[0].klas, lessen: s.lessen, aanwezig: s.aanwezig, gemist: s.gemist, pct: s.pct, trend: trend(wk), ongeoorloofd: s.ongeoorloofd, ongeo_pct: s.lessen ? s.ongeoorloofd / s.lessen : null,
        ziek: s.ziek, ziek_pct: s.lessen ? s.ziek / s.lessen : null, te_laat: s.te_laat, te_laat_pct: s.aanwezig ? s.te_laat / s.aanwezig : null, ziek_na: s.ziek_na, weken: wk };
    });
  }

  /* Uren ongeoorloofd verzuim (duur van de lessen) per venster van `weken` aaneengesloten kalenderweken.
   * Geeft { vensters: [{ van, tot, weken: [nrs], verzuimWeken: [nrs met verzuim], uren, lessen }], max } met max het venster met de meeste uren. */
  function ongeoorloofdUren(rs, weken = DREMPELS.ongeoorloofdWeken) {
    const perMa = new Map(), nr = new Map();
    for (const r of rs) {
      if (r.vervallen) continue;
      nr.set(r.maandag, r.week);
      if (r.reg !== "ongeoorloofd") continue;
      const o = perMa.get(r.maandag) || { min: 0, lessen: 0 };
      o.min += r.min != null ? +r.min : minuten(r.eind) - minuten(r.begin); o.lessen++; perMa.set(r.maandag, o);
    }
    const ma = [...nr.keys()].sort();
    if (!ma.length) return { vensters: [], max: null };
    const alle = [];
    for (let d = ma[0]; d <= ma[ma.length - 1]; d = plusDagen(d, 7)) alle.push(d);
    const isoWeek = (iso) => { const x = new Date(iso + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + 3); const y = x.getUTCFullYear(); return Math.ceil(((x - Date.UTC(y, 0, 1)) / 864e5 + 1) / 7); };
    const vensters = [];
    for (let i = 0; i + weken <= Math.max(weken, alle.length); i++) {
      const w = alle.slice(i, i + weken);
      if (!w.length) break;
      vensters.push({ van: w[0], tot: w[w.length - 1], weken: w.map((m) => nr.get(m) ?? isoWeek(m)), verzuimWeken: w.filter((m) => perMa.has(m)).map((m) => nr.get(m) ?? isoWeek(m)), uren: som(w, (m) => (perMa.get(m) || {}).min || 0) / 60, lessen: som(w, (m) => (perMa.get(m) || {}).lessen || 0) });
    }
    return { vensters, max: vensters.reduce((m, v) => (m == null || v.uren > m.uren ? v : m), null) };
  }

  /* Signaleringen voor één student, in gewone taal en zonder naam.
   *   rs    de lessen van de student die meetellen (studentBasis), in het filter
   *   alle  alle lessen van de student die doorgingen (studentAlles), voor de uren ongeoorloofd verzuim */
  function studentSignalen(rs, alle = rs, drempels = DREMPELS) {
    const D = drempels, out = [], P = pct;
    const wk = studentWeken(rs).filter((w) => !w.intro && w.telt_mee > 0), n = D.trendWeken;
    const f = (a) => som(a, (w) => w.aanwezig) / som(a, (w) => w.telt_mee);
    const nrs = (a) => wekenTekst(a.map((w) => w.week));
    /* Afglijden en herstel */
    if (wk.length >= 2 * n) {
      const b = wk.slice(0, n), e = wk.slice(-n), v = wk.slice(-2 * n, -n), d = f(e) - f(b), h = f(e) - f(v);
      if (d <= -D.afglijdenPt / 100) out.push({ ernst: d <= -D.afglijdenHoogPt / 100 ? "hoog" : "midden", soort: "afglijden", gewicht: -d * 100,
        titel: "Afglijden: steeds minder vaak in de les",
        tekst: `In ${nrs(b)} bij ${P(f(b))} van de lessen aanwezig, in ${nrs(e)} nog bij ${P(f(e))} (${pt(d)}).` });
      if (h >= D.herstelPt / 100) out.push({ ernst: "positief", soort: "herstel", gewicht: h * 100,
        titel: "Herstel: weer vaker in de les",
        tekst: `In ${nrs(e)} bij ${P(f(e))} van de lessen aanwezig, tegen ${P(f(v))} in ${nrs(v)} (${pt(h)}).` });
    }
    /* Dagdeel overslaan */
    const grens = minuten(D.middagVanaf), delen = { middag: [], ochtend: [] };
    groepen(rs, (r) => r.datum).forEach(([, g]) => {
      const och = g.filter((r) => minuten(r.begin) < grens), mid = g.filter((r) => minuten(r.begin) >= grens);
      if (!och.length || !mid.length) return;
      const erbij = (a) => a.some((r) => ERBIJ.has(r.reg)), weg = (a) => a.every((r) => GEMIST.has(r.reg));
      if (erbij(och) && weg(mid)) delen.middag.push(g[0]);
      else if (weg(och) && erbij(mid)) delen.ochtend.push(g[0]);
    });
    for (const [deel, dagen] of Object.entries(delen)) {
      const weken = uniek(dagen.map((r) => r.maandag));
      if (weken.length < D.dagdeelWeken) continue;
      const [dag, keer] = groepen(dagen, (r) => r.dag).map(([d, g]) => [d, g.length]).sort((a, b) => b[1] - a[1])[0];
      out.push({ ernst: "midden", soort: "dagdeel", gewicht: weken.length * 5,
        titel: deel === "middag" ? "Slaat de middag over" : "Slaat de ochtend over",
        tekst: `In ${weken.length} weken (${wekenTekst(dagen.map((r) => r.week))}) ` + (deel === "middag" ? `'s ochtends aanwezig en na ${D.middagVanaf} alle lessen gemist` : `alle lessen vóór ${D.middagVanaf} gemist en daarna wel aanwezig`)
          + `, het vaakst op ${DAGNAAM[dag] || dag} ${deel === "middag" ? "na" : "vóór"} ${D.middagVanaf} (${keer} keer).` });
    }
    /* Ziek na aanwezigheid */
    const alleWk = perWeek(rs).map(([m]) => m), laatste = (k) => new Set(alleWk.slice(-k));
    const zw = laatste(D.ziekNaWeken), zn = groepen(rs.filter((r) => r.ziek_na && zw.has(r.maandag)), (r) => r.datum);
    if (zn.length >= D.ziekNaKeer) out.push({ ernst: "midden", soort: "ziekna", gewicht: zn.length * 6,
      titel: "Vaak ziek gemeld na eerdere aanwezigheid",
      tekst: `${zn.length} keer in ${wekenTekst(zn.map(([, g]) => g[0].week))}: eerst in de les, later die dag ziek gemeld (${zn.map(([d, g]) => `${g[0].dag} ${dagDatum(d)}`).join(", ")}).` });
    /* Vak vermijden */
    const vakRijen = rs.filter((r) => r.soort === "vak");
    groepen(vakRijen, (r) => r.vak).forEach(([vak, g]) => {
      const rest = rs.filter((r) => r.vak !== vak);
      if (g.length < D.vakLessen || !rest.length) return;
      const a = g.filter((r) => GEMIST.has(r.reg)), ka = a.length / g.length, kr = rest.filter((r) => GEMIST.has(r.reg)).length / rest.length, d = ka - kr;
      if (d < D.vakPt / 100) return;
      out.push({ ernst: "midden", soort: "vak", vak, gewicht: d * 100,
        titel: `Mist ${vak} veel vaker dan de andere vakken`,
        tekst: `${a.length} van de ${g.length} lessen ${vak} gemist (${P(ka)}), tegen ${P(kr)} bij de andere vakken. Gemist in ${wekenTekst(a.map((r) => r.week))}.` });
    });
    /* Vaak te laat */
    const tw = laatste(D.teLaatWeken), bij = rs.filter((r) => tw.has(r.maandag) && ERBIJ.has(r.reg)), laat = bij.filter((r) => r.reg === "te_laat");
    if (bij.length >= D.teLaatLessen && laat.length / bij.length >= D.teLaatAandeel) {
      const [moment, keer] = groepen(laat, (r) => r.dag + "|" + r.begin).map(([k, g]) => [k, g.length]).sort((a, b) => b[1] - a[1])[0];
      const [dag, begin] = moment.split("|");
      out.push({ ernst: "midden", soort: "telaat", gewicht: laat.length / bij.length * 50,
        titel: "Vaak te laat",
        tekst: `Bij ${laat.length} van de ${bij.length} bijgewoonde lessen te laat (${P(laat.length / bij.length)}) in ${wekenTekst(bij.map((r) => r.week))}, het vaakst op ${DAGNAAM[dag] || dag} om ${begin} (${keer} keer).` });
    }
    /* Veel ongeoorloofd verzuim */
    const u = ongeoorloofdUren(alle, D.ongeoorloofdWeken).max;
    if (u && u.uren >= D.ongeoorloofdUren) out.push({ ernst: "hoog", soort: "ongeoorloofd", gewicht: 100 + u.uren,
      titel: "Veel ongeoorloofd verzuim",
      tekst: `${String(Math.round(u.uren * 10) / 10).replace(".", ",")} uur ongeoorloofd afwezig in ${wekenTekst(u.verzuimWeken)} (${u.lessen} lessen, binnen ${D.ongeoorloofdWeken} weken). Mogelijk meldingsplichtig verzuim, controleer of de student kwalificatieplichtig is (jonger dan 18 zonder startkwalificatie).` });
    const rang = { hoog: 0, midden: 1, positief: 2 };
    return out.sort((a, b) => rang[a.ernst] - rang[b.ernst] || b.gewicht - a.gewicht);
  }

  /* Detail van één student: weekverloop, dag × begintijd (hoe vaak gemist) en de vakken die het meest gemist worden. */
  function studentDetail(rs) {
    const heat = [];
    groepen(rs, (r) => r.dag + "|" + r.begin).forEach(([k, g]) => { const [dag, begin] = k.split("|"); const gm = g.filter((r) => GEMIST.has(r.reg)).length; heat.push({ dag, begin, lessen: g.length, gemist: gm, gemist_pct: gm / g.length, vakken: uniek(g.map((r) => r.vak)).join(", ") }); });
    const vakken = groepen(rs, (r) => r.vak).map(([vak, g]) => { const s = telStudent(g); return { vak, lessen: s.lessen, gemist: s.gemist, gemist_pct: s.lessen ? s.gemist / s.lessen : null, ziek: s.ziek, ongeoorloofd: s.ongeoorloofd, te_laat: s.te_laat }; })
      .sort((a, b) => b.gemist - a.gemist || b.gemist_pct - a.gemist_pct || oplopend(a.vak, b.vak));
    return { totaal: telStudent(rs), weken: studentWeken(rs), heat, tijden: uniek(heat.map((h) => h.begin)).sort(), dagen: DAGEN.filter((d) => heat.some((h) => h.dag === d)), vakken };
  }

  /* ---------- van student-rijen naar lesmoment-rijen, en de controle ---------- */
  /* Telt de student-rijen per klas en les op tot lesmoment-rijen. klassen: [{ klas, studenten }] voor de grens van
   * een klasles. Geeft { lesmomenten, vervallen }: alle lessen die doorgingen (ook geen klasles of op afspraak; de
   * berekeningen filteren zelf) en apart de vervallen lessen. */
  /* klassen: [{ klas, studenten }]; met `vanaf` geldt die ondergrens voor een klasles in plaats van klaslesVanaf(). */
  function lesmomentenVan(studentRijen, klassen = []) {
    const n = new Map(klassen.map((k) => [k.klas, k.vanaf || klaslesVanaf(k.studenten)])), m = new Map();
    for (const r of studentRijen) {
      const k = r.klas + "|" + r.sleutel;
      let g = m.get(k);
      if (!g) { g = { klas: r.klas, opleiding: r.opleiding, id: r.id, datum: r.datum, week: r.week, maandag: r.maandag, dag: r.dag, begin: r.begin, eind: r.eind, min: r.min, periode: r.periode,
        vakcode: r.vakcode, vakbasis: r.vakbasis, vak: r.vak, soort: r.soort, docent: r.docent, docentcode: r.docentcode, klasles: "nee", op_afspraak: r.op_afspraak, vervallen: !!r.vervallen,
        ingeroosterd: 0, vrijgesteld: 0, telt_mee: 0, aanwezig: 0, te_laat: 0, ziek: 0, geoorloofd: 0, ongeoorloofd: 0, uitgestuurd: 0 }; m.set(k, g); }
      g.ingeroosterd++;
      if (r.vervallen) continue;
      if (r.reg === "vrijgesteld") { g.vrijgesteld++; continue; }
      g.telt_mee++;
      if (r.reg === "te_laat") { g.aanwezig++; g.te_laat++; } else if (r.reg === "aanwezig") g.aanwezig++; else if (GEMIST.has(r.reg)) g[r.reg]++;
      /* Magisters reden per soort ("ziek|Dokter / Medisch specialist"); zonder reden (nog niet opgehaald) "ziek|". */
      if (r.reg === "te_laat" || GEMIST.has(r.reg)) { const k = r.reg + "|" + (r.reden || ""); (g.redenen ||= {})[k] = (g.redenen[k] || 0) + 1; }
    }
    const alle = [...m.values()];
    for (const g of alle) g.klasles = g.ingeroosterd >= (n.get(g.klas) || klaslesVanaf(0)) ? "ja" : "nee";
    const op = (a, b) => oplopend(a.klas, b.klas) || oplopend(a.datum, b.datum) || oplopend(a.begin, b.begin);
    return { lesmomenten: alle.filter((g) => !g.vervallen).sort(op), vervallen: alle.filter((g) => g.vervallen).sort(op) };
  }

  /* Zelfde controle als de export: de tellingen per lesmoment moeten optellen tot de tellingen per leerling.
   * totalen: per student wat Magisters overzicht per leerling telt, { telt, aanwezig, gemist, ziek, vrij }.
   * Geeft { ok, verschillen: [{ kolom, lesmomenten, leerlingen, verschil }] }. */
  function controle(lesmomenten, totalen) {
    const K = [["Lessen (tellen mee)", (m) => m.telt_mee, "telt"], ["Aanwezig", (m) => m.aanwezig, "aanwezig"], ["Gemist", (m) => m.ziek + m.geoorloofd + m.ongeoorloofd + m.uitgestuurd, "gemist"],
      ["Ziek", (m) => m.ziek, "ziek"], ["Vrijgesteld", (m) => m.vrijgesteld || 0, "vrij"]];
    const verschillen = [];
    for (const [kolom, f, veld] of K) {
      const a = som(lesmomenten, f), b = som(totalen, (t) => t[veld]);
      if (a !== b) verschillen.push({ kolom, lesmomenten: a, leerlingen: b, verschil: a - b });
    }
    return { ok: !verschillen.length, verschillen };
  }

  return { DREMPELS, GROEP_MIN, KLASLES_MIN, KLASLES_AANDEEL, LESWEEK_AANDEEL, LAB, OVERIG, ERNST, DAGEN, DAGNAAM, GEMIST, ERBIJ,
    vakInfo, opleidingVan, klaslesVanaf, groepen, som, gem, oplopend, uniek, minuten, pct, pt, fmtPt, toon, plusDagen, dagDatum, wekenTekst,
    leeg, match, tel, klein, trend, lesweken, zelfdeLesweken, inLesweken, opties, weken, kpi, klasweek, klastotaal, rijweek, rijen, sorteerRijen, vakklas, klaslessen, slots,
    basis, inSel, splitRij, eigentrend, overgangen, dagparen, samenGemist, signalen, signalenInSelectie,
    studentBasis, studentAlles, metZiekNa, telStudent, studentWeken, studenten, ongeoorloofdUren, studentSignalen, studentDetail, lesmomentenVan, controle };
})();
if (typeof module !== "undefined") module.exports = DashCalc;
