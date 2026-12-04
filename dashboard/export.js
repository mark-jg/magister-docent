/* Aanwezigheidsdashboard: exporteren. De bouwers (klasniveau, perStudent) zijn pure functies die bladen teruggeven
 * als [[naam, rijen], …]; het venster, het Excel-bestand, afdrukken en het gespreksoverzicht staan eronder.
 *
 *   1  Excel klasniveau       geen studenten, geen groepjes onder de 5: bedoeld om te delen
 *   2  Excel met namen        alleen na bevestiging; bestandsnaam eindigt op _VERTROUWELIJK.xlsx
 *   3  PDF                    het afdrukvenster van de browser, huidig tabblad of alle tabbladen
 *   4  Gespreksoverzicht      één A4 per student, vanuit het detailpaneel */
var DashExport = (() => {
  "use strict";
  const C = DashCalc;
  const BEVESTIG = "Dit bestand bevat namen en ziekmeldingen van studenten (bijzondere persoonsgegevens). Alleen voor eigen gebruik binnen de school; niet mailen of uploaden naar externe diensten.";
  const KLEIN = `minder dan ${C.GROEP_MIN} studenten: niet getoond`;
  const P = (v) => (v == null || isNaN(v) ? "" : Math.round(v * 1000) / 10);        // 0,832 -> 83,2
  const PT = (v) => (v == null || isNaN(v) ? "" : Math.round(v * 1000) / 10);
  const R1 = (v) => (v == null || isNaN(v) ? "" : Math.round(v * 10) / 10);
  const periodeNaam = (v) => (/^P\d$/.test(v) ? "Periode " + v.slice(1) : v);
  const filterTekst = (p) => { const d = ["opleiding", "klas", "periode", "docent", "vak"].filter((k) => p[k]).map((k) => `${k === "periode" ? "lesperiode" : k}: ${k === "periode" ? periodeNaam(p[k]) : p[k]}`); if (p.tijdvak) d.unshift(`periode: ${p.tijdvak}`); return d.length ? d.join("; ") : "geen (alles)"; };
  const datum = (ms) => { const d = new Date(ms), p2 = (n) => String(n).padStart(2, "0"); return `${p2(d.getDate())}-${p2(d.getMonth() + 1)}-${d.getFullYear()}`; };
  const inKlas = (k, p) => (!p.klas || k.klas === p.klas) && (!p.opleiding || k.opleiding === p.opleiding) && (!p.klassen || p.klassen.includes(k.klas));
  /* Een rij met cijfers, of bij een te klein groepje alleen de kop van de rij met de reden. */
  const rij = (x, kop, cijfers) => (C.klein(x) ? [...kop, KLEIN] : [...kop, ...cijfers]);

  function kopBlad(D, p, titel, extra = [], nu = Date.now()) {
    return [[titel], [],
      ["Gemaakt op", datum(nu)], ["Bron", "Magister, opgehaald met Docent Tools voor Magister (aanwezigheidsdashboard)"], ["Filters", filterTekst(p)], [],
      ["Klas", "Opleiding", "Opgehaald op", "Van", "Tot en met"],
      ...D.klassen.filter((k) => inKlas(k, p)).map((k) => [k.klas, k.opleiding, datum(k.opgehaald), datum(k.van), datum(k.tot_en_met)]), [], ...extra];
  }

  /* 1. Klasniveau: één blad per tabblad, voor de huidige selectie. Geen namen en geen stamnummers. */
  function klasniveau(D, p, nu = Date.now()) {
    const L = D.lesmomenten, wk = C.weken(L, p), k = C.kpi(wk), kw = C.klasweek(L, p), kt = C.klastotaal(kw, D.klassen), rw = C.rijweek(L, p);
    const et = C.eigentrend(L, p), ov = C.overgangen(L, p), dp = C.dagparen(L, p), sg = C.samenGemist(D.telRijen || D.studentRijen, p);
    const sig = C.signalenInSelectie(C.signalen(kw, et, ov, dp, p), p), groot = (r) => r.gem_lln == null || r.gem_lln >= C.GROEP_MIN;
    const bladen = [];
    bladen.push(["Toelichting", kopBlad(D, p, "Aanwezigheid op klasniveau", [
      ["Dit bestand bevat alleen cijfers per klas, vak en lesmoment. Er staan geen namen of stamnummers van studenten in."],
      [`Groepjes van minder dan ${C.GROEP_MIN} studenten zijn weggelaten.`],
      ["Percentages zijn aanwezig (inclusief te laat) gedeeld door de lessen die meetellen. Lessen op afspraak, vrijgestelde studenten en vervallen lessen tellen niet mee."],
      ["Trend = laatste drie weken min de eerste drie lesweken, in procentpunt."],
      ...((n) => (n ? [[`${n} student${n === 1 ? " is" : "en zijn"} in het dashboard gemarkeerd als langdurig ziek of gaat stoppen en ${n === 1 ? "telt" : "tellen"} in dit bestand niet mee.`]] : []))(D.klassen.filter((k) => inKlas(k, p)).reduce((s, k) => s + (k.tellen_niet_mee || 0), 0))], nu)]);
    bladen.push(["Overzicht", [
      ["Kerncijfer", "Waarde", "Weken"],
      ...(k ? [["Aanwezig %, hele selectie", P(k.totaal_pct), ""], ["Aanwezig %, eerste lesweken", P(k.begin_pct), k.begin_weken], ["Aanwezig %, laatste weken", P(k.eind_pct), k.eind_weken], ["Verschil (procentpunt)", PT(k.delta), ""],
        ["Ongeoorloofd %, laatste weken", P(k.eind_ongeo), k.eind_weken], ["Ziek %, laatste weken", P(k.eind_ziek), k.eind_weken], ["Lesmomenten", k.lesmomenten, ""]] : []),
      [], ["Week", "Maandag", "Periode", "Soort", "Lesmomenten", "Aanwezig %", "Ziek %", "Ongeoorloofd %", "Overig afwezig %", "Te laat %", "Geoorloofd %", "Uitgestuurd %"],
      ...wk.map((w) => rij(w, [w.week, w.maandag, w.periode, w.soort, w.lesmomenten], [P(w.pct), P(w.ziek_pct), P(w.ongeo_pct), P(w.overig_pct), P(w.te_laat_pct), P(w.geo_pct), P(w.uit_pct)]))]]);
    bladen.push(["Signaleringen", [["Soort", "Signalering", "Toelichting"], ...sig.map((s) => [C.ERNST[s.ernst], s.titel, s.tekst])]]);
    bladen.push(["Klassen", [
      ["Klas", "Opleiding", "Aanwezig %", "Ongeoorloofd %", "Trend (procentpunt)"], ...kt.map((t) => rij(t, [t.klas, t.opleiding || ""], [P(t.pct), P(t.ongeo_pct), PT(t.trend)])),
      [], ["Klas", "Week", "Maandag", "Lesmomenten", "Aanwezig %", "Ongeoorloofd %"],
      ...kw.map((r) => rij(r, [r.klas, r.week, r.maandag, r.lesmomenten], [P(r.pct), P(r.telt_mee ? r.ongeoorloofd / r.telt_mee : null)]))]]);
    bladen.push(["Vakken en docenten", [
      ["Vak", "Docent", "Klassen", "Weken", "Lesmomenten", "Aanwezig %", "Ziek %", "Ongeoorloofd %", "Trend (procentpunt)"],
      ...C.sorteerRijen(C.rijen(rw), "laag").map((r) => rij(r, [r.vak, r.docent, r.klassen, r.weken, r.lesmomenten], [P(r.pct), P(r.ziek_pct), P(r.ongeo_pct), PT(r.trend)])),
      [], ["Vak", "Docent", "Week", "Maandag", "Lesmomenten", "Aanwezig %"],
      ...rw.map((r) => rij(r, [r.vak, r.docent, r.week, r.maandag, r.lesmomenten], [P(r.pct)]))]]);
    bladen.push(["Vak per klas", [["Vak", "Klas", "Docent", "Lesmomenten", "Aanwezig %", "Ongeoorloofd %"],
      ...C.vakklas(L, p).sort((a, b) => C.oplopend(a.vak, b.vak) || C.oplopend(a.klas, b.klas)).map((r) => rij(r, [r.vak, r.klas, r.docent, r.lesmomenten], [P(r.pct), P(r.ongeo_pct)]))]]);
    bladen.push(["Samenhang", [
      ["Eigen trend: daalt of stijgt de opkomst bij dit vak sneller dan bij de andere lessen van dezelfde klas?"],
      ["Vak", "Docent", "Klassen", "Weken", "Lessen", "Eigen trend (procentpunt per week)", "Gemiddeld t.o.v. de klas (procentpunt)"],
      ...et.filter(groot).map((r) => [r.vak, r.docent, r.klassen, r.weken, r.lessen, R1(r.helling_pt), R1(r.niveau_pt)]),
      [], ["Overgangen: verschil in aanwezigheid met de les ervoor; gecorrigeerd voor wat er op die tijdstippen altijd gebeurt."],
      ["Van", "Naar", "Wanneer", "Klassen", "Keer", "Verschil (procentpunt)", "Gecorrigeerd (procentpunt)"],
      ...ov.filter((r) => r.keer >= 3 && groot(r)).map((r) => [r.van, r.naar, r.tijd, r.klassen, r.keer, R1(r.verschil_pt), R1(r.gecorrigeerd_pt)]),
      [], ["Samen op en neer (klasbenadering): 1 = altijd samen, 0 = geen verband."],
      ["Vak", "Vak", "Dagen", "Direct na elkaar", "Samenhang"], ...dp.map((r) => [r.a, r.b, r.dagen, r.aansluitend, Math.round(r.samenhang * 100) / 100]),
      [], [`Samen gemist (per student geteld, zonder namen; alleen paren met minstens ${C.GROEP_MIN} studenten).`],
      ["Wie dit vak mist", "mist ook", "Keer", "Studenten", "Ook gemist %", "Gewoonlijk %", "Verschil (procentpunt)"],
      ...sg.map((r) => [r.a, r.b, r.dagen, r.studenten, P(r.kans), P(r.verwacht), R1(r.verschil_pt)])]]);
    const rooster = [["Klas", "Datum", "Week", "Dag", "Begin", "Eind", "Periode", "Vak", "Docent", "Vervallen", "Tellen mee", "Aanwezig", "Ziek", "Ongeoorloofd", "Aanwezig %"]];
    for (const kl of D.klassen.filter((x) => inKlas(x, p))) for (const l of C.klaslessen(L, { ...p, klas: kl.klas }, D.vervallen)) {
      const kop = [l.klas, l.datum, l.week, l.dag, l.begin, l.eind, l.periode, l.vak, l.docent];
      rooster.push(l.vervallen ? [...kop, "ja"] : C.klein(l) ? [...kop, "nee", KLEIN] : [...kop, "nee", l.telt_mee, l.aanwezig, l.ziek, l.ongeoorloofd, P(l.pct)]);
    }
    bladen.push(["Weekrooster", rooster]);
    return bladen;
  }

  const STATUS = { ziek: "Langdurig ziek", stopt: "Gaat stoppen" };   // zelfde namen als DashData.STATUS
  const REG = { aanwezig: "Aanwezig", te_laat: "Te laat", ziek: "Ziek", geoorloofd: "Absent geoorloofd", ongeoorloofd: "Absent ongeoorloofd", uitgestuurd: "Uitgestuurd", vrijgesteld: "Vrijgesteld", vervallen: "Vervallen" };
  /* 2. Per student, met namen en stamnummers: een samenvatting en alle lesmomenten. */
  /* lijst: { norm, pva } van het tabblad Studenten (de bespreeklijst); dan komen daar drie kolommen voor bij. */
  function perStudent(D, p, nu = Date.now(), lijst = typeof Dash !== "undefined" && Dash.norm != null ? { norm: Dash.norm, pva: Dash.pva } : null) {
    const st = new Map(D.studenten.map((s) => [s.sid, s]));
    const wie = (sid) => { const s = st.get(sid) || {}; return [s.naam || "", s.stam || "", s.status ? STATUS[s.status] + " (telt niet mee op klasniveau)" : ""]; };
    const wieKop = ["Naam", "Stamnummer", "Status"];
    const basis = new Map(C.groepen(C.studentBasis(D.studentRijen, p), (r) => r.sid)), alles = new Map(C.groepen(C.studentAlles(D.studentRijen, p), (r) => r.sid));
    const som = [[...wieKop, "Klas", "Lessen", "Aanwezig", "Aanwezig %", "Trend (procentpunt)", "Ongeoorloofd", "Ziek", "Geoorloofd", "Te laat", "Ziek na eerdere aanwezigheid", "Meeste uren ongeoorloofd in 4 weken", "Signaleringen",
      ...(lijst ? [`Onder de norm (${lijst.norm}%)`, "Plannen van aanpak", "Eerstvolgende evaluatie"] : [])]];
    for (const s of C.studenten(D.studentRijen, p)) {
      const rs = basis.get(s.sid) || [], al = alles.get(s.sid) || [], t = C.telStudent(rs), u = C.ongeoorloofdUren(al).max;
      som.push([...wie(s.sid), s.klas, s.lessen, s.aanwezig, P(s.pct), PT(s.trend), s.ongeoorloofd, s.ziek, t.geoorloofd, s.te_laat, s.ziek_na, u ? R1(u.uren) : 0,
        C.studentSignalen(rs, al).map((x) => `${C.ERNST[x.ernst]}: ${x.titel}. ${x.tekst}`).join(" | "),
        ...(lijst ? (() => { const plan = lijst.pva?.get(s.sid); return [DtAanwezig.onderNorm(DtAanwezig.pct(s.aanwezig, s.lessen, null), lijst.norm) ? "ja" : "", plan ? plan.aantal : "", plan?.evaluatie ? plan.evaluatie.split("-").reverse().join("-") : ""]; })() : [])]);
    }
    const les = [[...wieKop, "Klas", "Datum", "Week", "Dag", "Begin", "Eind", "Periode", "Vakcode", "Vak", "Docent", "Op afspraak", "Registratie", "Ziek na eerdere aanwezigheid"]];
    for (const r of D.studentRijen) {
      if ((p.opleiding && r.opleiding !== p.opleiding) || (p.klas && r.klas !== p.klas) || (p.klassen && !p.klassen.includes(r.klas)) || (p.periode && r.periode !== p.periode) || (p.vak && r.vak !== p.vak) || (p.docent && !String(r.docent).split(", ").includes(p.docent))) continue;
      les.push([...wie(r.sid), r.klas, r.datum, r.week, r.dag, r.begin, r.eind, r.periode, r.vakcode, r.vak, r.docent, r.op_afspraak, REG[r.reg] || r.reg, r.ziek_na ? "ja" : ""]);
    }
    const toel = kopBlad(D, p, "Aanwezigheid per student, met namen: VERTROUWELIJK", [[BEVESTIG]], nu);
    toel.push([], ["Samenvatting: alle eigen lessen die doorgingen, niet op afspraak waren en waarvoor de student niet was vrijgesteld. Per lesmoment: alle lessen, ook vervallen en op afspraak."]);
    return [["Toelichting", toel], ["Per student", som], ["Per lesmoment", les]];
  }

  /* ---------- Excel schrijven ---------- */
  function werkboek(bladen) {
    const wb = XLSX.utils.book_new();
    for (const [titel, rijen] of bladen) {
      const ws = XLSX.utils.aoa_to_sheet(rijen);
      ws["!cols"] = (rijen.reduce((m, r) => (r.length > m.length ? r : m), [])).map((_, c) => ({ wch: Math.max(8, Math.min(48, ...rijen.filter((r) => r.length > 1).map((r) => String(r[c] ?? "").length + 2))) }));
      XLSX.utils.book_append_sheet(wb, ws, titel.replace(/[\\/?*[\]:]/g, " ").slice(0, 31));
    }
    return wb;
  }
  function bestandsnaam(staart) {
    const D = Dash.D, p = Dash.p, kl = D.klassen.filter((k) => inKlas(k, p)).map((k) => k.klas);
    const wat = (kl.length <= 3 ? kl.join("-") : `${kl.length}-klassen`).replace(/[^\w-]+/g, "");
    const d = new Date(), p2 = (n) => String(n).padStart(2, "0");
    return `Analytics_${wat || "leeg"}_${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}_${staart}.xlsx`;
  }
  function schrijf(bladen, staart) {
    const naam = bestandsnaam(staart);
    XLSX.writeFile(werkboek(bladen), naam);
    DT.toast(`${naam} staat in je downloads`, "ok", 5000);
  }

  /* ---------- afdrukken (PDF via de browser) ---------- */
  /* Het dashboard staat binnen Magister. Voor de afdruk komt er een eigen vak direct onder <body> (met dezelfde
   * stijl, in een shadow root); de rest van Magister wordt dan niet afgedrukt (stijl.js, DashStijlPagina). Na het
   * afdrukken gaat het vak weer weg en wordt het tabblad opnieuw op schermbreedte getekend. */
  let vak = null;
  function printVak(inhoud) {
    naPrint();
    const h = DashUI.h, host = h("div", { id: "dt-ad-print", class: "print" }), root = DashUI.schaduw(host);
    root.appendChild(inhoud);
    document.body.appendChild(host);
    document.documentElement.setAttribute("data-dt-ad-print", "");
    Dash._print = true;
    vak = host;
    window.addEventListener("afterprint", naPrint, { once: true });
    return root;
  }
  function naPrint() {
    if (!vak) return;
    vak.remove(); vak = null;
    document.documentElement.removeAttribute("data-dt-ad-print");
    Dash._print = false;
  }
  function printKop() {
    const D = Dash.D, h = DashUI.h;
    return h("div", { class: "print-kop" }, [h("b", { text: "Analytics: dashboard" }),
      h("div", { text: `Filters: ${Dash.filterTekst()} · Klassen: ${D.klassen.map((k) => k.klas).join(", ")}` }),
      h("div", { text: `Afgedrukt op ${DashUI.nl(Date.now(), true)} · Bron: Magister (${D.klassen.map((k) => `${k.klas} opgehaald ${DashUI.nl(k.opgehaald)}`).join("; ")}), Docent Tools voor Magister ${chrome.runtime.getManifest().version}` })]);
  }
  /* wat: "huidig" of "alles". De tabbladen worden voor de afdruk apart getekend, op de breedte van een A4. */
  function print(wat) {
    const h = DashUI.h, bladen = h("div", { class: "ad" }, [printKop()]);
    printVak(bladen);   // eerst in het document: de grafieken meten hun breedte
    for (const v of Dash.views.filter((x) => (wat === "alles" && !x.elders) || (wat !== "alles" && x.id === Dash.actief))) {
      const sec = h("section", { class: "blad" });
      bladen.appendChild(sec);
      Dash.tekenTab(v.id, sec);
    }
    setTimeout(() => window.print(), 80);
  }

  /* 4. Gespreksoverzicht: één A4 over één student, met naam. */
  function gesprek(sid) {
    const h = DashUI.h, ps = Dash.calc.perStudent().get(sid), st = Dash.D.studenten.find((s) => s.sid === sid);
    if (!ps || !st) return DT.toast("Geen gegevens van deze student in deze selectie", "err");
    const det = C.studentDetail(ps.rijen), t = det.totaal, kl = Dash.D.klassen.find((k) => k.klas === st.klas), u = C.ongeoorloofdUren(ps.alle).max;
    const el = h("div", { class: "gesprek" });
    printVak(el);
    el.append(
      h("div", { class: "kopregel" }, [h("h1", { text: "Gespreksoverzicht aanwezigheid" }), h("span", { text: DashUI.nl(Date.now()) })]),
      h("p", {}, [h("b", { text: Dash.naam(sid) }), ` · ${st.klas}${kl ? ` · ${DashUI.nl(kl.van)} t/m ${DashUI.nl(kl.tot_en_met)}` : ""} · filters: ${Dash.filterTekst()}`]),
      h("table", {}, [h("tr", {}, ["Aanwezig", "Lessen", "Ongeoorloofd", "Ziek", "Geoorloofd", "Te laat", "Ziek na aanwezigheid", "Meeste uren ongeoorloofd in 4 weken"].map((k) => h("th", { class: "num", text: k }))),
        h("tr", {}, [C.pct(t.pct), `${t.aanwezig} van ${t.lessen}`, t.ongeoorloofd, t.ziek, t.geoorloofd, t.te_laat, t.ziek_na, u ? String(Math.round(u.uren * 10) / 10).replace(".", ",") : "0"].map((v) => h("td", { class: "num", text: String(v) })))]));
    const grafiek = h("div"); el.appendChild(grafiek);
    Dash.views.find((v) => v.id === "studenten").weekverloop(grafiek, det, "h2");
    el.appendChild(h("h2", { text: "Wat opvalt" }));
    if (ps.signalen.length) ps.signalen.slice(0, 5).forEach((s) => el.appendChild(DashUI.signaal(s))); else el.appendChild(h("p", { text: "Geen signaleringen in deze periode." }));
    const vk = det.vakken.filter((v) => v.gemist > 0).slice(0, 5);
    if (vk.length) {
      el.appendChild(h("h2", { text: "Meest gemiste vakken" }));
      el.appendChild(h("table", {}, [h("tr", {}, [h("th", { text: "Vak" }), ...["Gemist", "Van", "Ziek", "Ongeoorloofd", "Te laat"].map((k) => h("th", { class: "num", text: k }))]),
        ...vk.map((v) => h("tr", {}, [h("td", { text: v.vak }), ...[v.gemist, v.lessen, v.ziek, v.ongeoorloofd, v.te_laat].map((x) => h("td", { class: "num", text: String(x) }))]))]));
    }
    el.appendChild(h("h2", { text: "Afspraken" }));
    el.appendChild(h("div", { class: "lijnen" }, [1, 2, 3, 4].map(() => h("div"))));
    el.appendChild(h("p", { class: "voetnoot", text: `Vertrouwelijk: dit overzicht bevat gegevens over aanwezigheid en ziekmeldingen. Alleen voor het gesprek met de student; daarna veilig bewaren of vernietigen. Bron: Magister, opgehaald ${kl ? DashUI.nl(kl.opgehaald) : ""} met Docent Tools voor Magister.` }));
    setTimeout(() => window.print(), 80);
  }

  /* ---------- het venster ---------- */
  const KEUZES = [
    ["klas", "Excel op klasniveau (zonder namen)", `Eén blad per tabblad, voor de huidige selectie. Geen studenten en geen groepjes onder de ${C.GROEP_MIN}. Bedoeld om te delen.`],
    ["namen", "Excel per student, met namen", "Per student per lesmoment en een samenvatting. De bestandsnaam eindigt op _VERTROUWELIJK."],
    ["lessen", "Excel met alle lessen, met namen", "Het bestand van Lesregistraties: per student, per les, elke les per student, per vak, per docent en per week, met grafieken."],
    ["opleidingen", "Excel van de opleidingen en inschrijvingen", "Het bestand van Opleidingen: de boom met aantallen, de tellingen per peildatum, cohorten, studenten per week, mutaties (met namen) en aanwezigheid per week."],
    ["huidig", "PDF van dit tabblad", "Opent het afdrukvenster; kies daar \"Opslaan als pdf\". Met de periode, het filter, de datum en de bron bovenaan."],
    ["alles", "PDF van alle tabbladen", "Opent het afdrukvenster met alle tabbladen achter elkaar. Het tabblad Studenten bevat namen."],
  ];
  async function doe(keuze) {
    const D = Dash.D, p = Dash.p;
    if (!Dash.pakketten.size && keuze !== "opleidingen") return DT.toast("Van dit niveau zijn nog geen klassen opgehaald; er is nog niets om te exporteren.", "info", 6000);
    if ((keuze === "klas" || keuze === "namen") && !(await DT.lib("xlsx"))) return;
    if (keuze === "klas") return schrijf(klasniveau(D, p), "klasniveau");
    if (keuze === "namen") return schrijf(perStudent(D, p), "VERTROUWELIJK");
    if (keuze === "lessen") {
      const L = DT.module("lesreg");
      if (!L || !DT.actief("lesreg") || !Dash.lessenSelectie) return DT.toast("Dit bestand hoort bij Lesregistraties. Zet Lesregistraties aan bij Modules in de zijkolom (Alt+D).", "info", 6000);
      return L.inbedExcel(DT, Dash.lessenSelectie(Dash));
    }
    if (keuze === "opleidingen") {
      const O = DT.module("opleidingen");
      if (!O || !DT.actief("opleidingen")) return DT.toast("Dit bestand hoort bij Opleidingen. Zet Opleidingen aan bij Modules in de zijkolom (Alt+D).", "info", 6000);
      return O.excel(DT);
    }
    print(keuze);
  }
  /* Tabbladen waarop namen van studenten staan: een PDF daarvan is alleen voor eigen gebruik. */
  const NAMEN_TAB = new Set(["studenten", "lr-student", "lr-les", "opl-mutaties"]);
  /* Waarover een bestand gaat: de hele selectie (niveau, periode en filter), alleen niveau en periode, of de
   * opleidingen die bij Inschrijvingen zijn gekozen. */
  const BEREIK = { klas: "selectie", namen: "selectie", huidig: "selectie", alles: "selectie", lessen: "niveau", opleidingen: "opleidingen" };
  function bestanden() {
    const tab = Dash.views.find((v) => v.id === Dash.actief), tabNamen = NAMEN_TAB.has(Dash.actief);
    return KEUZES.map(([id, naam, uitleg]) => ({ id, uitleg, bereik: BEREIK[id], naam: id === "huidig" && tab ? `PDF van dit tabblad (${tab.titel})` : naam,
      namen: id === "namen" || id === "lessen" || id === "opleidingen" || id === "alles" || (id === "huidig" && tabNamen) }));
  }
  /* Het venster Exporteren, in drie stappen: waarvoor het is (delen of eigen gebruik), welk bestand, en een
   * controle van wat erin komt. Een bestand met namen gaat alleen weg na de bevestiging in stap 3. */
  function open(st = { stap: 1, doel: "delen", keuze: "" }) {
    const h = DashUI.h, knop = DashUI.knop, alle = bestanden(), fout = (e) => DT.toast(`Exporteren lukte niet: ${e.message || e}`, "err", 6000);
    const lijst = alle.filter((x) => x.namen === (st.doel === "eigen"));
    const gekozen = lijst.find((x) => x.id === st.keuze) || lijst[0];
    const radio = (naam, waarde, aan, titel, uitleg) => h("label", { class: "keuze" }, [h("input", { type: "radio", name: naam, value: waarde, checked: aan }), h("span", {}, [titel, h("small", { text: uitleg })])]);
    const stappen = h("ol", { class: "stappen", "aria-label": "Stappen" }, ["Doel", "Bestand", "Controle"].map((t, i) => h("li", { class: i + 1 === st.stap ? "nu" : i + 1 < st.stap ? "klaar" : "", ...(i + 1 === st.stap ? { "aria-current": "step" } : {}), text: `${i + 1}. ${t}` })));
    const toon = (titel, inhoud, knoppen) => { const v = Dash.venster("Exporteren", [stappen, h("h3", { class: "stap-titel", text: titel }), ...inhoud], knoppen); const eerste = v.host.shadowRoot && v.host.shadowRoot.querySelector("input:checked"); if (eerste) eerste.focus(); return v; };
    const annuleer = knop("Annuleren", () => Dash.sluitVenster(), { stil: true });
    if (st.stap === 1) {
      const veld = h("fieldset", {}, [h("legend", { text: "Waarvoor is het bestand?" }),
        radio("doel", "delen", st.doel === "delen", "Om te delen of te presenteren", `Zonder namen: cijfers per klas, vak en week. Groepjes onder de ${C.GROEP_MIN} studenten worden weggelaten. Geschikt voor het team, een overleg of een rapportage.`),
        radio("doel", "eigen", st.doel === "eigen", "Voor eigen gebruik, met namen", "Per student: voor begeleiding, een gesprek of zelf verder uitzoeken. Bevat namen en ziekmeldingen; niet mailen of uploaden naar externe diensten.")]);
      return toon("Stap 1 van 3: het doel", [veld], [annuleer, knop("Volgende", () => open({ stap: 2, doel: veld.querySelector("input:checked").value, keuze: "" }), { hoofd: true })]);
    }
    if (st.stap === 2) {
      const veld = h("fieldset", {}, [h("legend", { text: st.doel === "eigen" ? "Bestanden met namen" : "Bestanden zonder namen" }),
        ...lijst.map((x) => radio("exp", x.id, x === gekozen, x.naam, x.uitleg))]);
      return toon("Stap 2 van 3: het bestand", [veld, h("p", { class: "muted", text: "Een losse grafiek kopieer je met de knop \"Grafiek kopiëren\" bij die grafiek. Het gespreksoverzicht van één student staat in het detailpaneel op het tabblad Studenten." })],
        [annuleer, knop("Terug", () => open({ ...st, stap: 1 })), knop("Volgende", () => open({ ...st, stap: 3, keuze: veld.querySelector("input:checked").value }), { hoofd: true })]);
    }
    const x = gekozen, p = Dash.p, kl = Dash.D.klassen.filter((k) => !p.klassen || p.klassen.includes(k.klas)).map((k) => k.klas);
    const filters = ["periode", "docent", "vak"].filter((k) => p[k]).map((k) => `${k === "periode" ? "lesperiode" : k}: ${k === "periode" ? periodeNaam(p[k]) : p[k]}`).join("; ") || "geen";
    const rijen = [["Bestand", x.naam], ["Inhoud", x.uitleg]];
    if (x.bereik === "opleidingen") rijen.push(["Gaat over", "De opleidingen en klassen die je bij Inschrijvingen › Keuze en opslag hebt gekozen. Het niveau en het filter van deze pagina gelden hier niet."]);
    else {
      rijen.push(["Niveau", `${p.klassen ? "" : "Hele school: "}${kl.length ? `${kl.length} ${kl.length === 1 ? "klas" : "klassen"} (${kl.join(", ")})` : "nog geen klassen opgehaald"}`], ["Periode", p.tijdvak || "Dit schooljaar"]);
      rijen.push(["Filter", x.bereik === "selectie" ? filters : "Het filter op lesperiode, docent en vak geldt niet voor dit bestand; het eigen filter op vak of docent van de weergaven bij Lessen wel."]);
    }
    rijen.push(["Namen", x.namen ? "Ja: namen van studenten" : "Nee"]);
    const tabel = h("table", { class: "controle" }, h("tbody", {}, rijen.map(([k, v]) => h("tr", {}, [h("th", { scope: "row", text: k }), h("td", { text: v })]))));
    const ga = () => { const keuze = x.id; Dash.sluitVenster(); (keuze === "namen" ? doe("namen") : doe(keuze)).catch(fout); };
    return toon("Stap 3 van 3: controle", [tabel, x.namen ? h("p", { class: "waarschuw", role: "alert", text: BEVESTIG }) : null].filter(Boolean),
      [annuleer, knop("Terug", () => open({ ...st, stap: 2, keuze: x.id })), knop(x.namen ? "Ik begrijp het, exporteren" : "Exporteren", ga, { hoofd: true })]);
  }

  return { BEVESTIG, klasniveau, perStudent, werkboek, bestandsnaam, open, print, naPrint, gesprek };
})();
if (typeof module !== "undefined") module.exports = DashExport;
