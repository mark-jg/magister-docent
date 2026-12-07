/* Analyse maken: een wizard die met een paar meerkeuzevragen een analyse samenstelt en haar toont als rapport (alles
 * onder elkaar) of als dia's (schermvullend, één onderdeel per keer).
 *
 * Alles wordt in de vragen gekozen, ook de opleiding, de klassen, de periode en waarmee je vergelijkt: de pagina heeft
 * geen eigen balk met Niveau en Periode. Elke vraag toont alleen wat bij de eerdere antwoorden past: de klassen van de
 * gekozen opleidingen, de periodes waarin die klassen les hadden, de onderwerpen die bij die keuze iets te zeggen
 * hebben (geen "verschillen tussen klassen" bij één klas) en de soorten afwezigheid die er zijn geregistreerd. Een
 * vraag waar niets te kiezen valt, wordt overgeslagen.
 *
 * Er komt geen AI aan te pas en er gaat niets de browser uit: een dia is een kaart van een bestaande weergave van
 * Analytics, of een grafiek die alleen de wizard tekent (per opleiding of leerjaar, per dag en lesuur). Titels en
 * kernzinnen zijn aan te passen, dia's te verplaatsen en te verwijderen, en elke dia is te kopiëren (grafiek als
 * afbeelding, tabel als tabel). De antwoorden blijven staan zolang het Magister-tabblad open is.
 *
 * Het niveau en de periode zijn die van Analytics (DtAnalytics): de wizard zet ze, en neemt ze over als ze ergens
 * anders zijn veranderd. */
(() => {
  "use strict";
  const C = DashCalc, U = DashUI, h = U.h;

  const SOORTEN = [["te_laat", "Te laat"], ["ziek", "Ziek"], ["ongeoorloofd", "Ongeoorloofd afwezig"], ["geoorloofd", "Geoorloofd afwezig"], ["uitgestuurd", "Uitgestuurd"]];
  /* De onderwerpen. view + kies: de kaarten van een weergave van Analytics die een dia worden (op de titel van de
   * kaart, of ".kpis" voor de tegels); maak(vak, D): een eigen tekening van de wizard, geeft { titel, kern } of null.
   * als(c): leeg als het onderwerp bij de eerdere antwoorden past, anders waarom niet (c = context()). */
  const STENEN = [
    { id: "kern", naam: "De kerncijfers", uitleg: "Aanwezig over de hele periode, begin en eind, ongeoorloofd en ziek", view: "overzicht", kies: ".kpis", titel: "Kerncijfers" },
    { id: "week", naam: "Het verloop per week", uitleg: "Lijngrafiek van de aanwezigheid per week", view: "overzicht", kies: /^Aanwezigheid per week/ },
    { id: "vergelijk", naam: "De vergelijking met de andere periode", uitleg: "Beide periodes naast elkaar, met het verschil", view: "overzicht", kies: /^Vergelijking/,
      als: (c) => (c.verg ? "" : "je vergelijkt niet met een andere periode") },
    { id: "waarom", naam: "Waarom studenten er niet waren", uitleg: "Ziek, ongeoorloofd, geoorloofd, te laat en uitgestuurd per week", view: "overzicht", kies: /^(Waarom studenten|Verloop per soort)/ },
    { id: "groepen", naam: (c) => `Verschillen tussen ${c.opls.length > 1 ? "opleidingen" : "leerjaren"}`, uitleg: "Staafgrafiek: de aanwezigheid naast elkaar, van laag naar hoog", maak: groepen,
      als: (c) => (c.opls.length > 1 || c.jaren.length > 1 ? "" : "je koos één opleiding en één leerjaar") },
    { id: "klassen", naam: "Verschillen tussen klassen", uitleg: "Per klas en week, met de trend", view: "klassen", kies: /./, als: (c) => (c.nKlas > 1 ? "" : "je koos één klas") },
    { id: "vakken", naam: "Vakken en docenten", uitleg: "Aanwezigheid per vak en docent", view: "vakken", kies: /./ },
    { id: "momenten", naam: "Dagen en lesuren", uitleg: "Op welke dagen en uren de aanwezigheid laag is", maak: dagUur },
    { id: "rooster", naam: (c) => `Het weekrooster van ${c.nKlas === 1 ? c.klassen[0] : "één klas"}`, uitleg: "De laatste lesweek, met per les de aanwezigheid", view: "weekrooster", kies: /./,
      als: (c) => (c.nKlas === 1 ? "" : "je koos meer klassen") },
    { id: "signalen", naam: "Signaleringen", uitleg: "Wat opvalt op klas- en vakniveau, zonder namen", view: "signaleringen", kies: /./, heel: true, titel: "Signaleringen" },
    { id: "studenten", naam: "De bespreeklijst", uitleg: "Studenten van laag naar hoog, met namen", view: "studenten", kies: /./, als: (c) => (c.namen ? "" : "je koos een analyse zonder namen") },
  ];
  /* De rol vinkt alvast onderwerpen aan; wat niet bij de latere antwoorden past, valt vanzelf weg. */
  const ROLLEN = [
    { id: "verzuim", naam: "Verzuimcoördinator", uitleg: "Verzuim en de redenen ervan, per opleiding en klas", stenen: ["kern", "week", "waarom", "groepen", "klassen", "signalen"], redenen: ["ziek", "ongeoorloofd", "te_laat"] },
    { id: "manager", naam: "Opleidingsmanager", uitleg: "De grote lijn, vergelijken en verschillen tussen klassen en vakken", stenen: ["kern", "week", "vergelijk", "groepen", "klassen", "vakken"], redenen: [] },
    { id: "cb", naam: "Community builder", uitleg: "Te laat en afwezig: wanneer, hoe vaak en waarom", stenen: ["kern", "waarom", "momenten", "klassen"], redenen: ["te_laat", "ongeoorloofd"] },
    { id: "team", naam: "Docententeam of mentor", uitleg: "De eigen klassen en vakken, klaar voor het teamoverleg", stenen: ["kern", "week", "klassen", "vakken", "momenten", "signalen"], redenen: [] },
    { id: "zelf", naam: "Ik kies zelf", uitleg: "Begin leeg en vink aan wat je wilt laten zien", stenen: [], redenen: [] },
  ];
  /* De vragen, in volgorde. als(): de vraag wordt alleen gesteld als er na de eerdere antwoorden iets te kiezen is. */
  /* Vergelijken met dezelfde lesweken van vorig schooljaar (DtAnalytics.VORIGJAAR): kan bij elke periode, ook het
   * hele schooljaar. Een andere periode van dit schooljaar ernaast kan alleen bij een deel van het jaar. */
  const VORIGJAAR = "vorigjaar";
  const STAPPEN = [
    { id: "rol", naam: "Voor wie" },
    { id: "opl", naam: "Opleiding", als: () => !!B && B.boom.length > 1 },
    { id: "klas", naam: "Klassen", als: () => !S.opl.size || klassenVanOpl().length > 1 },
    { id: "per", naam: "Periode" },
    { id: "verg", naam: "Vergelijken" },
    { id: "namen", naam: "Namen" },
    { id: "wat", naam: "Onderwerpen" },
    { id: "reden", naam: "Redenen", als: () => stenenNu().some((s) => s.id === "waarom") },
    { id: "klaar", naam: "Analyse" },
  ];

  /* De antwoorden. opl: de gekozen opleidingen (ids uit de boom); kies: de gekozen klassen; per en verg: de periode en
   * waarmee vergeleken wordt ({ key, van, tot }, zoals DtAnalytics ze bewaart); niveau en perSig: wat Analytics had
   * toen de wizard het voor het laatst zette of overnam. klaar: de analyse is al eens gemaakt. */
  const S = { stap: "rol", klaar: false, rol: "", opl: new Set(), kies: new Set(), niveau: null, per: { key: "jaar", van: "", tot: "" }, verg: { key: "", van: "", tot: "" }, perSig: null,
    namen: false, stenen: new Set(), redenen: new Set(), volgorde: null, weg: new Set(), tekst: new Map(), dia: 0, toon: false };
  let B = null, boomFout = "", boomLaadt = false;   // de boom opleiding › leerjaar › klas (DtAnalytics.boom)

  const klassenVanOpl = () => (B ? B.boom.filter((o) => S.opl.has(o.id)).flatMap((o) => o.klassen) : []);
  /* Wat de eerdere antwoorden zeggen over de selectie; de latere vragen en de dia's richten zich hiernaar. */
  function context() {
    const opls = B ? B.boom.filter((o) => o.klassen.some((k) => S.kies.has(k))) : [];
    return { klassen: [...S.kies], nKlas: S.kies.size, opls, jaren: opls.flatMap((o) => o.kinderen.filter((j) => j.klassen.some((k) => S.kies.has(k)))), verg: !!S.verg.key && (S.per.key !== "jaar" || S.verg.key === VORIGJAAR), namen: S.namen };
  }
  const naamVan = (s, c) => (typeof s.naam === "function" ? s.naam(c) : s.naam);
  const stenenNu = () => { const c = context(); return STENEN.filter((s) => S.stenen.has(s.id) && !(s.als && s.als(c))); };
  const stappen = () => STAPPEN.filter((s) => !s.als || s.als());
  const perGoed = (x) => x.key !== "eigen" || (!!x.van && !!x.tot && x.van <= x.tot);
  const alGoed = () => !!S.rol && S.kies.size > 0 && perGoed(S.per) && stenenNu().length > 0;
  /* Alle gekozen klassen zijn opgehaald: dan is te zien in welke periodes ze les hadden en wat er is geregistreerd. */
  const compleet = (D) => S.kies.size > 0 && [...S.kies].every((k) => D.pakketten.has(k));
  const opNiveau = (D) => compleet(D) && !!D.p.klassen && D.p.klassen.length === S.kies.size && D.p.klassen.every((k) => S.kies.has(k));
  const kort = (d) => d.toLocaleDateString("nl-NL", { day: "numeric", month: "short" }), bereik = (x) => `${kort(x.van)} – ${kort(x.tot)}`;
  const meerv = (n, een, meer) => `${n} ${n === 1 ? een : meer}`;
  const klein1 = (t) => t.charAt(0).toLowerCase() + t.slice(1);

  /* ---------- niveau en periode: van en naar Analytics ---------- */
  function leesNiveau() {
    S.niveau = DtAnalytics.niveau();
    S.kies = new Set(DtAnalytics.niveauIds().flatMap((id) => B.knopen.find((k) => k.id === id)?.klassen || []));
    const alle = B.boom.flatMap((o) => o.klassen);
    if (!S.kies.size && alle.length === 1) S.kies.add(alle[0]);
    S.opl = new Set(B.boom.filter((o) => B.boom.length === 1 || o.klassen.some((k) => S.kies.has(k))).map((o) => o.id));
  }
  function leesPeriode() {
    const per = DtAnalytics.periode(DT), b = DtAnalytics.bewaardePeriode();
    S.per = { key: per.key, van: DashData.ymd(per.van), tot: DashData.ymd(per.tot) };
    S.verg = b.verg && b.verg.key ? { key: b.verg.key, van: b.verg.van || "", tot: b.verg.tot || "" } : { key: "", van: "", tot: "" };
    S.perSig = JSON.stringify(b);
  }
  /* Is het niveau of de periode ergens anders veranderd (in Analytics, of door een klik op een klas in een dia), dan
   * neemt de wizard dat over. Niet terwijl je er hier zelf over aan het kiezen bent. */
  function volg() {
    if (S.niveau == null || (!["opl", "klas"].includes(S.stap) && DtAnalytics.niveau() !== S.niveau)) leesNiveau();
    if (S.perSig == null || (!["per", "verg"].includes(S.stap) && JSON.stringify(DtAnalytics.bewaardePeriode()) !== S.perSig)) leesPeriode();
  }
  /* Zet de gekozen klassen en de periode in Analytics: het dashboard haalt dan op wat er nog niet is. Alle klassen
   * van de school gaan als lijst van opleidingen, niet als "hele school": wie ze hier aanvinkt, wil ze ook zien. */
  function pasToe() {
    if (B && S.kies.size) { const id = DtAnalytics.greep(B.boom, S.kies) || B.boom.map((o) => o.id).join(";"); S.niveau = id; DtAnalytics.zetNiveau(DT, id); }
    if (perGoed(S.per)) {
      DtAnalytics.zetPeriode(DT, S.per.key, S.per.van, S.per.tot, context().verg && perGoed(S.verg) ? S.verg : null);
      S.perSig = JSON.stringify(DtAnalytics.bewaardePeriode());
    }
  }
  function laadBoom(D) {
    if (boomLaadt) return;
    boomLaadt = true;
    const klaar = (fout, b) => { boomLaadt = false; boomFout = fout; const nieuw = !fout && b !== B; if (nieuw) B = b; if ((fout || nieuw) && D.pagina && D.actief === "wizard") D.tekenTab(); };
    DtAnalytics.boom(DT).then((b) => klaar("", b), (e) => klaar(String(e?.message || e) || "onbekende fout"));
  }
  /* De periodes die te kiezen zijn: de snelle (dit schooljaar, laatste weken) en de vaste (lesperiodes uit het rooster
   * van de opgehaalde klassen en je eigen periodes; bij dezelfde naam alleen je eigen periode). */
  function periodes(houd = "") {
    const nu = new Date(), alle = DtAnalytics.periodeKeuzes(DT, nu), eigen = alle.filter((x) => x.key.startsWith("p:"));
    return { nu, alle, snel: alle.filter((x) => !x.key.includes(":")), vast: [...alle.filter((x) => x.key.startsWith("les:") && (x.key === houd || !eigen.some((e) => e.naam === x.naam))), ...eigen] };
  }
  /* Hadden de gekozen klassen les in deze periode? null: nog niet te zeggen (er wordt nog opgehaald). */
  function lessenIn(D, x) {
    if (!compleet(D)) return null;
    const a = DashData.ymd(x.van), b = DashData.ymd(x.tot);
    return (D.Dvol?.lesmomenten || []).some((r) => S.kies.has(r.klas) && r.datum >= a && r.datum <= b);
  }
  /* De even lange periode direct ervoor, of null als die voor het begin van het schooljaar valt. */
  function ervoor(per, start) {
    const a = per.van, dag = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()), dagen = Math.round((dag(per.tot) - dag(a)) / 864e5) + 1;
    const tot = new Date(a.getFullYear(), a.getMonth(), a.getDate() - 1, 23, 59, 59), van = new Date(a.getFullYear(), a.getMonth(), a.getDate() - dagen);
    return tot < start ? null : { key: "voor", naam: "De periode ervoor", van: van < start ? start : van, tot };
  }

  /* ---------- de vragen ---------- */
  /* Een keuze: rondje (één antwoord) of vinkje (meer antwoorden). uit: niet te kiezen bij de eerdere antwoorden. */
  function optie(soort, naam, uitleg, aan, klik, { k = "", uit = false } = {}) {
    return h("button", { type: "button", class: "wz-optie" + (uit ? " is-uit" : ""), role: soort, "aria-checked": String(aan), "aria-disabled": uit ? "true" : null, "data-k": k || null, onclick: uit ? null : klik },
      [h("span", { class: soort === "radio" ? "wz-rond" : "wz-vink", "aria-hidden": "true" }), h("span", {}, [h("b", { text: naam }), uitleg ? h("small", { text: uitleg }) : null])]);
  }
  /* Een klas of leerjaar als knop die je aan- en uitzet. staat: "true", "false" of "mixed" (een deel). */
  const chip = (naam, staat, klik, k, sub = "") => h("button", { type: "button", class: "wz-chip", role: "checkbox", "aria-checked": staat, "data-k": k, onclick: klik }, [naam, sub ? h("small", { text: sub }) : null]);
  const staatVan = (klassen) => { const n = klassen.filter((k) => S.kies.has(k)).length; return !n ? "false" : n === klassen.length ? "true" : "mixed"; };
  const kopje = (tekst) => h("div", { class: "wz-kopje", text: tekst });
  function datums(staat, k, opWijzig) {
    const start = DtAnalytics.periodeKeuzes(DT)[0].van, nu = new Date();
    const veld = (label, sleutel) => h("label", { class: "wz-veld" }, [label, h("input", { type: "date", "data-k": `${k}-${sleutel}`, value: staat[sleutel], min: DashData.ymd(start), max: DashData.ymd(nu), oninput: (e) => { staat[sleutel] = e.target.value; opWijzig(); } })]);
    return h("div", { class: "wz-datums" }, [veld("Van", "van"), veld("Tot en met", "tot")]);
  }

  /* Naar de volgende of de vorige vraag. Vooruit gaan de antwoorden naar Analytics, behalve zolang je nog klassen
   * kiest: anders zou een hele opleiding worden opgehaald terwijl je er één klas van wilt. */
  function ga(D, richting) {
    const rij = stappen(), i = rij.findIndex((s) => s.id === S.stap), naar = rij[Math.max(0, Math.min(rij.length - 1, i + richting))];
    if (richting > 0 && !["opl", "klas"].includes(naar.id)) pasToe();
    naarStap(D, naar.id);
  }
  function naarStap(D, id) {
    if (id === "klaar") { S.klaar = true; S.dia = 0; }
    S.stap = id; D.tekenTab();
  }
  function vraag(sec, D, { titel, uitleg = "", inhoud, klaar = true }) {
    const rij = stappen(), i = rij.findIndex((s) => s.id === S.stap), laatste = rij[i + 1]?.id === "klaar";
    /* Een eerdere vraag is aan te klikken; is de analyse al eens gemaakt, dan elke vraag. */
    const spring = (s, j) => { if (j > i) { if (!klaar || !alGoed()) return; pasToe(); } naarStap(D, s.id); };
    const verder = U.knop(laatste ? "Maak de analyse" : "Volgende", () => ga(D, 1), { hoofd: !S.klaar || laatste, "data-k": "verder", disabled: klaar ? null : "" });
    const analyse = S.klaar && !laatste ? U.knop("Naar de analyse", () => { pasToe(); naarStap(D, "klaar"); }, { hoofd: true, "data-k": "analyse", disabled: klaar && alGoed() ? null : "" }) : null;
    sec.appendChild(h("div", { class: "kaart wz" }, [
      h("ol", { class: "wz-stappen", "aria-label": "Vragen" }, rij.map((s, j) => h("li", { class: j === i ? "nu" : j < i ? "af" : "", "aria-current": j === i ? "step" : null },
        j !== i && s.id !== "klaar" && (j < i || S.klaar) ? h("button", { type: "button", class: "wz-stap", text: s.naam, title: `Naar de vraag ${s.naam}`, onclick: () => spring(s, j) }) : s.naam))),
      h("h3", { text: titel }), uitleg ? h("p", { class: "muted", text: uitleg }) : null,
      ...[].concat(inhoud),
      h("div", { class: "wz-knoppen" }, [i ? U.knop("Vorige", () => ga(D, -1), { stil: true, "data-k": "vorige" }) : null, verder, analyse]),
    ]));
    /* Voor een vraag met datumvelden: de knoppen volgen het antwoord zonder dat de vraag opnieuw getekend wordt. */
    return (goed) => { verder.toggleAttribute("disabled", !goed); if (analyse) analyse.toggleAttribute("disabled", !(goed && alGoed())); D.componenten(); };
  }

  function vragen(sec, D) {
    const her = () => D.tekenTab();
    if (S.stap === "rol") return vraag(sec, D, { titel: "Voor wie maak je de analyse?", uitleg: "Dit bepaalt welke onderwerpen alvast zijn aangevinkt; dat pas je verderop aan.", klaar: !!S.rol,
      inhoud: h("div", { class: "wz-opties", role: "radiogroup", "aria-label": "Voor wie" }, ROLLEN.map((r) => optie("radio", r.naam, r.uitleg, S.rol === r.id, () => { S.rol = r.id; S.stenen = new Set(r.stenen); S.redenen = new Set(r.redenen); S.weg.clear(); her(); }, { k: "rol-" + r.id }))) });
    if (S.stap === "opl") return stapOpleiding(sec, D, her);
    if (S.stap === "klas") return stapKlassen(sec, D, her);
    if (S.stap === "per") return stapPeriode(sec, D, her);
    if (S.stap === "verg") return stapVergelijk(sec, D, her);
    if (S.stap === "namen") return vraag(sec, D, { titel: "Mag de analyse namen van studenten tonen?", uitleg: "Voor een presentatie aan een team of op een scherm is zonder namen meestal de juiste keuze.",
      inhoud: h("div", { class: "wz-opties", role: "radiogroup", "aria-label": "Namen" }, [
        optie("radio", "Nee, zonder namen", "Alleen cijfers op het niveau van klassen, vakken en weken", !S.namen, () => { S.namen = false; her(); }, { k: "namen-nee" }),
        optie("radio", "Ja, met namen", "De bespreeklijst is dan te kiezen: alleen voor wie de studenten mag inzien", S.namen, () => { S.namen = true; her(); }, { k: "namen-ja" })]) });
    if (S.stap === "wat") return stapOnderwerpen(sec, D, her);
    return stapRedenen(sec, D, her);
  }

  /* Wordt er veel opgehaald, dan staat dat bij de vraag: het duurt ongeveer een seconde per student. */
  function haalNoot(D) {
    const nieuw = [...S.kies].filter((k) => !D.pakketten.has(k)); if (nieuw.length < 6) return null;
    const st = B.knopen.filter((k) => k.soort === "klas" && nieuw.includes(k.naam)).reduce((n, k) => n + (k.aantal || 0), 0);
    return h("p", { class: "muted", text: `Ga je verder, dan worden ${nieuw.length} klassen opgehaald${st ? ` (${st} studenten)` : ""}. Wat nog niet eerder is opgehaald, duurt ongeveer een seconde per student; je beantwoordt intussen de volgende vragen.` });
  }
  function stapOpleiding(sec, D, her) {
    const wissel = (o) => { if (S.opl.has(o.id)) { S.opl.delete(o.id); for (const k of o.klassen) S.kies.delete(k); } else { S.opl.add(o.id); for (const k of o.klassen) S.kies.add(k); } her(); };
    vraag(sec, D, { titel: "Over welke opleiding gaat het?", uitleg: "Kies een of meer opleidingen. Daarna kies je de klassen.", klaar: S.opl.size > 0, inhoud: [
      h("div", { class: "wz-opties" + (B.boom.length > 5 ? " twee" : ""), role: "group", "aria-label": "Opleidingen" }, B.boom.map((o) => optie("checkbox", o.naam, `${meerv(o.klassen.length, "klas", "klassen")}${o.aantal ? ` · ${o.aantal} studenten` : ""}`, S.opl.has(o.id), () => wissel(o), { k: "opl-" + o.id }))),
      klassenVanOpl().length > 1 ? null : haalNoot(D)] });
  }
  function stapKlassen(sec, D, her) {
    const opls = B.boom.filter((o) => S.opl.has(o.id)), alle = opls.flatMap((o) => o.klassen), n = alle.filter((k) => S.kies.has(k)).length;
    const zet = (klassen, aan) => { for (const k of klassen) { if (aan) S.kies.add(k); else S.kies.delete(k); } her(); };
    const st = B.knopen.filter((k) => k.soort === "klas" && S.kies.has(k.naam) && alle.includes(k.naam)).reduce((t, k) => t + (k.aantal || 0), 0);
    vraag(sec, D, { titel: opls.length === 1 ? `Welke klassen van ${opls[0].naam}?` : "Welke klassen?", uitleg: "Klik op een leerjaar of een klas om die aan of uit te zetten.", klaar: n > 0, inhoud: [
      h("div", { class: "wz-kiesrij" }, [h("span", { class: "muted", role: "status", text: `${n} van ${meerv(alle.length, "klas", "klassen")} gekozen${st ? ` · ${st} studenten` : ""}` }),
        h("button", { type: "button", class: "tekstknop", text: "Alles", "data-k": "klas-alles", onclick: () => zet(alle, true) }), h("button", { type: "button", class: "tekstknop", text: "Niets", "data-k": "klas-niets", onclick: () => zet(alle, false) })]),
      ...opls.map((o) => h("div", { class: "wz-opl", role: "group", "aria-label": o.naam }, [opls.length > 1 ? kopje(o.naam) : null,
        ...o.kinderen.map((j) => h("div", { class: "wz-jaar" }, [
          chip(j.naam, staatVan(j.klassen), () => zet(j.klassen, staatVan(j.klassen) !== "true"), `jaar-${j.id}`, j.klassen.length > 1 ? `alle ${j.klassen.length}` : ""),
          h("div", { class: "wz-chips" }, j.kinderen.map((k) => chip(k.naam, String(S.kies.has(k.naam)), () => zet([k.naam], !S.kies.has(k.naam)), `klas-${k.naam}`, k.aantal ? String(k.aantal) : "")))]))])),
      haalNoot(D)] });
  }
  function stapPeriode(sec, D, her) {
    const { alle, snel, vast } = periodes(S.per.key), jaarLeeg = lessenIn(D, alle[0]) === false;
    const leeg = (x) => !jaarLeeg && lessenIn(D, x) === false;
    const op = (x) => optie("radio", x.naam, leeg(x) ? "Geen lessen van deze klassen" : x.key === "jaar" ? `Vanaf ${kort(x.van)}` : bereik(x), S.per.key === x.key, () => { S.per.key = x.key; her(); }, { k: "per-" + x.key, uit: leeg(x) });
    const gekozen = alle.find((x) => x.key === S.per.key), goed = () => perGoed(S.per) && !(gekozen && leeg(gekozen));
    const zetKnoppen = vraag(sec, D, { titel: "Over welke periode?", klaar: goed(),
      uitleg: compleet(D) ? "Alleen periodes waarin de gekozen klassen les hadden zijn te kiezen." : "De lesperiodes uit het rooster komen erbij zodra de klassen zijn opgehaald.",
      inhoud: [h("div", { class: "wz-opties twee", role: "radiogroup", "aria-label": "Periode" }, [...snel.map(op), ...(vast.length ? [kopje("Lesperiodes"), ...vast.map(op)] : []), kopje("Zelf kiezen"),
        optie("radio", "Eigen datums", "Binnen dit schooljaar", S.per.key === "eigen", () => { S.per.key = "eigen"; her(); }, { k: "per-eigen" })]),
        S.per.key === "eigen" ? datums(S.per, "per", () => zetKnoppen(goed())) : null] });
  }
  function stapVergelijk(sec, D, her) {
    const { nu, alle, vast } = periodes(S.verg.key), per = DtAnalytics.los(S.per, alle, nu) || alle[0], voor = ervoor(per, alle[0].van);
    const jaar = per.key === "jaar", andere = jaar ? [] : vast.filter((x) => x.key !== S.per.key && !(+x.van === +per.van && +x.tot === +per.tot));
    /* Een eerder antwoord dat bij deze periode niet meer kan (de periode zelf, of niets ervoor): dan niet vergelijken. */
    if (S.verg.key && S.verg.key !== VORIGJAAR && (jaar || (S.verg.key !== "eigen" && !(S.verg.key === "voor" ? voor : andere.some((x) => x.key === S.verg.key))))) S.verg.key = "";
    const kies = (key) => () => { S.verg.key = key; if (key) S.stenen.add("vergelijk"); her(); };
    const zetKnoppen = vraag(sec, D, { titel: `Waarmee vergelijk je ${per.key === "eigen" ? "deze periode" : klein1(per.naam)}?`, klaar: perGoed(S.verg),
      uitleg: jaar ? "Het hele schooljaar vergelijk je met dezelfde lesweken van vorig schooljaar. Beide komen dan naast elkaar te staan, ook per klas."
        : "Vergelijken kan met een andere periode van dit schooljaar, of met dezelfde lesweken van vorig schooljaar. Beide komen dan naast elkaar te staan, ook per klas en per vak.",
      inhoud: [h("div", { class: "wz-opties twee", role: "radiogroup", "aria-label": "Vergelijken met" }, [
        optie("radio", "Niet vergelijken", "", !S.verg.key, kies(""), { k: "verg-" }),
        voor && !jaar ? optie("radio", "De periode ervoor", `Even lang: ${bereik(voor)}`, S.verg.key === "voor", kies("voor"), { k: "verg-voor" }) : null,
        optie("radio", "Vorig schooljaar", "Dezelfde lesweken; de studenten van nu, een jaar eerder", S.verg.key === VORIGJAAR, kies(VORIGJAAR), { k: "verg-vorigjaar" }),
        ...andere.map((x) => optie("radio", x.naam, lessenIn(D, x) === false ? "Geen lessen van deze klassen" : bereik(x), S.verg.key === x.key, kies(x.key), { k: "verg-" + x.key, uit: lessenIn(D, x) === false })),
        jaar ? null : optie("radio", "Eigen datums", "Binnen dit schooljaar", S.verg.key === "eigen", kies("eigen"), { k: "verg-eigen" })]),
        S.verg.key === "eigen" ? datums(S.verg, "verg", () => zetKnoppen(perGoed(S.verg))) : null] });
  }
  /* Wat niet bij de eerdere antwoorden past staat er niet tussen; één regel eronder zegt wat en waarom. */
  const nietBij = (delen) => (delen.length ? h("p", { class: "muted wz-niet", text: `Past niet bij je eerdere antwoorden: ${delen.join("; ")}.` }) : null);
  function stapOnderwerpen(sec, D, her) {
    const c = context(), wissel = (s) => { if (S.stenen.has(s.id)) S.stenen.delete(s.id); else { S.stenen.add(s.id); for (const id of [...S.weg]) if (id === s.id || id.startsWith(s.id + ":")) S.weg.delete(id); } her(); };
    vraag(sec, D, { titel: "Wat wil je laten zien?", uitleg: "Kies een of meer onderwerpen. Elk onderwerp wordt een of meer dia's.", klaar: stenenNu().length > 0, inhoud: [
      h("div", { class: "wz-opties twee", role: "group", "aria-label": "Onderwerpen" }, STENEN.filter((s) => !(s.als && s.als(c))).map((s) => optie("checkbox", naamVan(s, c), s.uitleg, S.stenen.has(s.id), () => wissel(s), { k: "wat-" + s.id }))),
      nietBij(STENEN.filter((s) => s.als && s.als(c)).map((s) => `${klein1(naamVan(s, c))} (${s.als(c)})`))] });
  }
  /* Hoe vaak elke soort is geregistreerd in de gekozen klassen en periode; null zolang dat nog niet te zeggen is. */
  function geteld(D) {
    if (!opNiveau(D)) return null;
    const weken = D.calc.weken();
    return new Map(SOORTEN.map(([id]) => [id, C.som(weken, (w) => w[id])]));
  }
  function stapRedenen(sec, D, her) {
    const tel = geteld(D), kan = SOORTEN.filter(([id]) => !tel || tel.get(id) > 0);
    vraag(sec, D, { titel: "Op welke redenen wil je inzoomen?", uitleg: "Per soort komt er een dia met de redenen zoals ze in Magister zijn geregistreerd. Niets kiezen mag ook.", inhoud: [
      h("div", { class: "wz-opties twee", role: "group", "aria-label": "Soorten" }, kan.map(([id, naam]) => optie("checkbox", naam, tel ? meerv(tel.get(id), "registratie", "registraties") : "", S.redenen.has(id), () => { if (S.redenen.has(id)) S.redenen.delete(id); else S.redenen.add(id); her(); }, { k: "reden-" + id }))),
      nietBij(SOORTEN.filter(([id]) => tel && !tel.get(id)).map(([, naam]) => `${naam.toLowerCase()} (geen registraties in deze periode)`))] });
  }

  /* ---------- tekeningen van de wizard zelf ---------- */
  /* Per opleiding (of per leerjaar, bij één opleiding) één staaf, van laag naar hoog, met de lijn van 80%. */
  function groepen(sec, D) {
    const c = context(), opl = c.opls.length > 1, kw = D.calc.klasweek();
    const rijen = (opl ? c.opls : c.jaren).map((k) => {
      const rs = kw.filter((r) => k.klassen.includes(r.klas)), t = C.som(rs, (r) => r.telt_mee);
      return { naam: k.naam, pct: t ? C.som(rs, (r) => r.aanwezig) / t : null, ongeo: t ? C.som(rs, (r) => r.ongeoorloofd) / t : null, groep: rs.reduce((m, r) => Math.max(m, r.groep || 0), 0) };
    }).filter((r) => r.pct != null && !C.klein(r)).sort((a, b) => a.pct - b.pct);
    if (rijen.length < 2) return null;
    const soort = opl ? "opleiding" : "leerjaar", titel = `Aanwezigheid per ${soort}`;
    const { chart, legenda } = U.grafiek(sec, { titel, label: `Staafgrafiek van de aanwezigheid per ${soort}: ${rijen.map((r) => `${r.naam} ${C.pct(r.pct)}`).join(", ")}.`, uitleg: "Van laag naar hoog, met rechts het aandeel ongeoorloofd afwezig." });
    legenda.append(U.staal("var(--c0)", "Aanwezig"), U.staal("", "80%", "streep"));
    const W = Math.max(280, U.breedte(chart)), m = { l: Math.min(240, 16 + 7.5 * Math.max(...rijen.map((r) => r.naam.length))), r: 150, t: 20, b: 6 }, rh = 34, H = m.t + m.b + rh * rijen.length;
    const svg = d3.select(chart).append("svg").attr("width", W).attr("height", H).attr("viewBox", `0 0 ${W} ${H}`), x = d3.scaleLinear([0, 1], [m.l, W - m.r]);
    const tekst = (px, py, t, anker = "start") => svg.append("text").attr("x", px).attr("y", py).attr("dy", "0.35em").attr("text-anchor", anker).style("font-size", "13px").style("fill", "var(--dt-fg)").text(t);
    for (const v of [0, 0.2, 0.4, 0.6, 0.8, 1]) {
      svg.append("line").attr("x1", x(v)).attr("x2", x(v)).attr("y1", m.t - 4).attr("y2", H - m.b).style("stroke", v === 0.8 ? "var(--ref)" : "var(--raster)").attr("stroke-dasharray", v === 0.8 ? "4 3" : null);
      tekst(x(v), 8, `${Math.round(v * 100)}%`, "middle").style("font-size", "11px").style("fill", "var(--dt-muted)");
    }
    rijen.forEach((r, i) => {
      const y = m.t + i * rh;
      tekst(m.l - 10, y + rh / 2, r.naam, "end");
      svg.append("rect").attr("x", x(0)).attr("y", y + 6).attr("width", Math.max(1, x(r.pct) - x(0))).attr("height", rh - 12).attr("rx", 3).style("fill", "var(--c0)");
      tekst(x(r.pct) + 8, y + rh / 2, C.pct(r.pct)).style("font-weight", "600");
      tekst(W - 4, y + rh / 2, `${C.pct(r.ongeo)} ongeoorloofd`, "end").style("font-size", "12px").style("fill", "var(--dt-muted)");
    });
    return { titel, kern: `${rijen[0].naam} heeft de laagste aanwezigheid (${C.pct(rijen[0].pct)}), ${rijen.at(-1).naam} de hoogste (${C.pct(rijen.at(-1).pct)}).` };
  }
  /* Kleurentabel dag × lesuur: het percentage aanwezig van de lessen die in dat uur beginnen, over alle gekozen
   * klassen en de hele periode. Te kleine groepjes blijven leeg, zoals overal op klasniveau. */
  function dagUur(sec, D) {
    const rs = D.D.lesmomenten.filter((r) => C.match(r, D.p)), uur = (r) => String(r.begin).slice(0, 2);
    if (!rs.length) return null;
    const uren = C.uniek(rs.map(uur)).sort(), dagen = C.DAGEN.filter((d) => rs.some((r) => r.dag === d)), tel = (f) => { const g = rs.filter(f); return g.length ? C.tel(g) : null; };
    const wrap = h("div", { class: "heat-wrap" }), t = h("table", { class: "heat wz-heat" }), T = U.tip(wrap);
    U.blok(sec, { titel: "Aanwezigheid per dag en lesuur", uitleg: `Het percentage aanwezig van de lessen die in dat uur beginnen, over ${meerv(C.uniek(rs.map((r) => r.klas)).length, "klas", "klassen")} en de hele periode. Een leeg vak: geen lessen.` }).appendChild(wrap);
    const kop = t.createTHead().insertRow();
    kop.appendChild(h("th", { class: "rh", scope: "col", text: "Begin van de les" }));
    for (const d of dagen) kop.appendChild(h("th", { scope: "col", text: C.DAGNAAM[d] }));
    kop.appendChild(h("th", { scope: "col", text: "Alle dagen" }));
    const lijf = t.createTBody(), cellen = [];
    const vak = (tr, s, kopTekst, cls = "") => {
      const td = U.cel(tr, s ? s.pct : null, cls, !!s && C.klein(s));
      if (s && !C.klein(s)) U.metTip(td, T, () => [[kopTekst, ""], ["Aanwezig", C.pct(s.pct)], ["Ongeoorloofd", C.pct(s.ongeoorloofd / s.telt_mee)], ["Ziek", C.pct(s.ziek / s.telt_mee)], ["Lesmomenten", String(s.lesmomenten)]]);
      return td;
    };
    for (const u of uren) {
      const tr = lijf.insertRow(), naam = `${u}:00 – ${String(+u + 1).padStart(2, "0")}:00`;
      tr.appendChild(h("td", { class: "rh", text: naam }));
      for (const d of dagen) { const s = tel((r) => r.dag === d && uur(r) === u); vak(tr, s, `${C.DAGNAAM[d]} ${naam}`); if (s && !C.klein(s) && s.lesmomenten >= 3) cellen.push({ d, u, pct: s.pct }); }
      vak(tr, tel((r) => uur(r) === u), `Alle dagen ${naam}`, "sum");
    }
    const tr = lijf.insertRow();
    tr.appendChild(h("td", { class: "rh", text: "Hele dag" }));
    for (const d of dagen) vak(tr, tel((r) => r.dag === d), C.DAGNAAM[d], "sum");
    vak(tr, tel(() => true), "Alle dagen", "sum");
    wrap.appendChild(t);
    cellen.sort((a, b) => a.pct - b.pct);
    const zeg = (x) => `${C.DAGNAAM[x.d]} om ${+x.u} uur (${C.pct(x.pct)})`;
    return { titel: "Dagen en lesuren", kern: cellen.length > 1 ? `Het laagst op ${zeg(cellen[0])}, het hoogst op ${zeg(cellen.at(-1))}.` : "" };
  }

  /* ---------- de dia's ---------- */
  /* De kernzin bij de eerste dia van een onderwerp: wat de grafiek of tabel in één zin zegt. */
  function kernzin(D) {
    const k = D.calc.kpi(); if (!k) return "";
    const pt = k.delta == null ? 0 : Math.round(k.delta * 100), d = !pt ? "gelijk aan" : `${Math.abs(pt)} procentpunt ${pt > 0 ? "hoger" : "lager"} dan`;
    return `${C.pct(k.totaal_pct)} aanwezig over de hele periode; de laatste weken ${C.pct(k.eind_pct)}, ${d} de eerste lesweken.`;
  }
  const KERN = {
    kern: kernzin,
    week(D) {
      const ws = D.calc.weken().filter((w) => w.pct != null && w.soort === "lesweek" && !C.klein(w)); if (ws.length < 3) return "";
      const laag = ws.reduce((a, b) => (b.pct < a.pct ? b : a)), hoog = ws.reduce((a, b) => (b.pct > a.pct ? b : a)), wk = (w) => `${w.week.replace("wk", "week")} (${C.pct(w.pct)})`;
      return `De laagste lesweek was ${wk(laag)}, de hoogste ${wk(hoog)}.`;
    },
    vergelijk(D) {
      const v = D.calc.verg(); if (!v) return "";
      const deel = (ws) => { const t = C.som(ws, (w) => w.telt_mee); return t ? C.som(ws, (w) => w.aanwezig) / t : null; }, b = deel(v.weken);
      /* Vorig schooljaar: alleen de lesweken die er toen ook waren, net als in de tabel op de dia. */
      const a = deel(v.vorig ? D.calc.weken().filter((w) => v.vorig.paren.some((x) => x.nu === w.maandag)) : D.calc.weken());
      if (a == null || b == null) return "";
      const pt = Math.round((a - b) * 100);
      return `${C.pct(a)} aanwezig, tegen ${C.pct(b)} in ${klein1(v.naam)}: ${!pt ? "gelijk gebleven" : `${Math.abs(pt)} procentpunt ${pt > 0 ? "hoger" : "lager"}`}.`;
    },
    klassen(D) {
      const t = D.calc.klastotaal().filter((x) => x.pct != null && !C.klein(x)).sort((a, b) => a.pct - b.pct); if (t.length < 2) return "";
      return `${t[0].klas} heeft de laagste aanwezigheid (${C.pct(t[0].pct)}), ${t.at(-1).klas} de hoogste (${C.pct(t.at(-1).pct)}).`;
    },
  };
  /* Tekent de gekozen onderwerpen in een tijdelijk vak en maakt van elke kaart een dia: { id, titel, kern, el }. */
  function bouw(sec, D) {
    const dias = [], podium = h("div", { class: "wz-podium" }), c = context();
    sec.appendChild(podium);
    const kopVan = (el) => el.querySelector(".grafiek-kop h3, h3")?.textContent.trim() || "";
    for (const s of stenenNu()) {
      const vak = h("div", {}); podium.appendChild(vak);
      if (s.maak) {
        let r = null; try { r = s.maak(vak, D); } catch (e) { console.error("[Docent Tools] analyse", s.id, e); }
        const el = vak.querySelector(".kaart"); if (r && el) dias.push({ id: s.id, titel: r.titel, kern: r.kern || "", el });
        continue;
      }
      const v = D.views.find((x) => x.id === s.view); if (!v) continue;
      try { v.teken(vak, D); } catch (e) { console.error("[Docent Tools] analyse", s.id, e); continue; }
      if (s.heel) { if (vak.children.length) dias.push({ id: s.id, titel: s.titel, el: vak }); continue; }
      const kaarten = s.kies === ".kpis" ? [...vak.querySelectorAll(":scope > .kpis")] : [...vak.querySelectorAll(".kaart")].filter((k) => !k.parentElement.closest(".kaart") && s.kies.test(kopVan(k)));
      kaarten.forEach((el, i) => dias.push({ id: `${s.id}:${i}`, titel: s.titel || kopVan(el) || naamVan(s, c), kern: !i && KERN[s.id] ? KERN[s.id](D) : "", el }));
      if (s.id === "waarom") for (const [soort] of SOORTEN.filter(([id]) => S.redenen.has(id) && C.som(D.calc.weken(), (w) => w[id]) > 0)) {
        const hok = h("div", {}); podium.appendChild(hok);
        const r = D.redenKaart(hok, soort); if (!r) continue;
        dias.push({ id: "reden:" + soort, titel: r.titel, kern: r.kern, el: hok.querySelector(".kaart") || hok });
      }
    }
    return { dias, podium };
  }
  /* Kopieert een dia: een grafiek als afbeelding, een tabel als tabel (plakt als tabel in Word of PowerPoint), anders
   * de tekst. */
  async function kopieer(dia, knop) {
    const svg = dia.el.querySelector(".chart svg"), tabel = dia.el.querySelector("table");
    if (svg) return U.kopieer(svg.parentElement, knop);
    try {
      const tekst = (el) => el.textContent.replace(/\s+/g, " ").trim();
      if (tabel) {
        const rijen = [...tabel.rows].map((r) => [...r.cells].map(tekst));
        const html = `<table border="1" style="border-collapse:collapse">${rijen.map((r, i) => `<tr>${r.map((c) => `<${i ? "td" : "th"} style="padding:4px 8px">${c.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</${i ? "td" : "th"}>`).join("")}</tr>`).join("")}</table>`;
        await navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([html], { type: "text/html" }), "text/plain": new Blob([rijen.map((r) => r.join("\t")).join("\n")], { type: "text/plain" }) })]);
        DT.toast("Tabel gekopieerd: plak haar in je presentatie of document", "ok");
      } else {
        await navigator.clipboard.writeText([...dia.el.querySelectorAll(".kpi, .sig, p")].map(tekst).filter(Boolean).join("\n"));
        DT.toast("Tekst gekopieerd naar het klembord", "ok");
      }
    } catch (e) { DT.toast(`Kopiëren mislukt: ${e.message || e}`, "err", 5000); }
  }

  /* De regel boven de dia's: waarover de analyse gaat. Elk deel brengt je terug naar de vraag erover. */
  function samenvatting(D) {
    const c = context(), eerste = stappen().find((s) => s.id === "opl" || s.id === "klas");
    const wie = !c.nKlas ? "Geen klassen" : c.nKlas <= 4 ? c.klassen.join(", ") : c.opls.length === 1 ? `${c.opls[0].naam}: ${c.nKlas} klassen` : `${c.nKlas} klassen van ${c.opls.length} opleidingen`;
    const vg = D.vergPer, wanneer = `${D.perNaam || "Dit schooljaar"}${vg ? ` ↔ ${klein1(vg.naam)}` : ""}`;
    const naar = (tekst, stap, titel) => h("button", { type: "button", class: "tekstknop", text: tekst, title: titel, onclick: () => naarStap(D, stap) });
    return h("div", { class: "wz-over" }, [eerste ? naar(wie, eerste.id, "Andere klassen kiezen") : h("span", { text: wie }), naar(wanneer, "per", "Een andere periode kiezen"),
      naar(S.namen ? "Met namen" : "Zonder namen", "namen", "Met of zonder namen"), naar("Onderwerpen", "wat", "Andere onderwerpen kiezen"),
      /* Een klik op een vak in een dia filtert op dat vak; het filter van Analytics staat hier niet, vandaar. */
      D.p.vak || D.p.docent ? h("button", { type: "button", class: "chip", text: `Filter: ${[D.p.vak, D.p.docent].filter(Boolean).join(" · ")}  ✕`, "aria-label": "Filter op vak en docent weghalen", onclick: () => D.zet({ vak: "", docent: "" }) }) : null]);
  }
  function analyse(sec, D) {
    const her = () => D.tekenTab(), mist = [...S.kies].filter((k) => !D.pakketten.has(k));
    const { dias, podium } = D.pakketten.size ? bouw(sec, D) : { dias: [], podium: null };
    const bekend = new Map(dias.map((d) => [d.id, d]));
    /* De volgorde die de gebruiker maakte blijft staan; wat nieuw is komt achteraan. */
    S.volgorde = [...(S.volgorde || []).filter((id) => bekend.has(id)), ...dias.map((d) => d.id).filter((id) => !(S.volgorde || []).includes(id))];
    const rij = S.volgorde.filter((id) => !S.weg.has(id)).map((id) => bekend.get(id)), weg = S.volgorde.length - rij.length;
    S.dia = Math.max(0, Math.min(S.dia, rij.length - 1));
    const balk = h("div", { class: "kaart wz-balk geen-print" }, [
      h("div", {}, [h("b", { text: `Je analyse: ${meerv(rij.length, "dia", "dia's")}` }), samenvatting(D), h("p", { class: "muted", text: "Klik op een van deze keuzes om haar te wijzigen, en op een titel of kernzin om die aan te passen." })]),
      h("div", { class: "wz-knoppen" }, [weg ? U.knop(`${weg} verwijderde terugzetten`, () => { S.weg.clear(); her(); }, { stil: true }) : null,
        U.knop("Presenteren", () => presenteer(D, true), { hoofd: true, disabled: rij.length ? null : "" })]),
    ]);
    const lijst = h("div", { class: "wz-dias" });
    sec.append(balk, lijst);
    if (mist.length) lijst.appendChild(h("p", { class: "muted", role: "status", text: `${mist.length === S.kies.size ? "De klassen worden" : `Nog ${meerv(mist.length, "klas wordt", "klassen worden")}`} opgehaald; de dia's vullen zich vanzelf aan.` }));
    else if (!rij.length) lijst.appendChild(h("p", { class: "muted", text: "Er is niets om te tonen: voor deze keuzes zijn er geen gegevens. Kies andere klassen, een andere periode of andere onderwerpen." }));
    rij.forEach((d, i) => {
      const bewerk = (soort, standaard, leeg) => {
        const el = h(soort === "titel" ? "h2" : "p", { class: "wz-" + soort, contenteditable: "plaintext-only", spellcheck: "false", "data-leeg": leeg, "aria-label": soort === "titel" ? "Titel van de dia" : "Kernzin van de dia", text: S.tekst.get(`${d.id}|${soort}`) ?? standaard });
        /* Bij elke toets bewaard: de dia's worden opnieuw getekend zodra er een klas is opgehaald. */
        el.addEventListener("input", () => S.tekst.set(`${d.id}|${soort}`, el.textContent.trim()));
        el.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); el.blur(); } e.stopPropagation(); });
        return el;
      };
      const schuif = (naar) => { const a = S.volgorde.indexOf(d.id), b = S.volgorde.indexOf(rij[i + naar].id); [S.volgorde[a], S.volgorde[b]] = [S.volgorde[b], S.volgorde[a]]; S.dia = i + naar; her(); };
      const kn = U.knop("Kopiëren", () => kopieer(d, kn), { klein: true, stil: true, title: "Kopieert deze dia naar het klembord: een grafiek als afbeelding, een tabel als tabel" });
      lijst.appendChild(h("section", { class: "wz-dia" + (i === S.dia ? " nu" : ""), "data-i": String(i), "aria-label": `Dia ${i + 1} van ${rij.length}` }, [
        h("div", { class: "wz-kop" }, [h("span", { class: "wz-nr", text: `${i + 1} / ${rij.length}` }), bewerk("titel", d.titel, "Titel"),
          h("span", { class: "wz-acties geen-print" }, [kn,
            U.knop("↑", () => schuif(-1), { klein: true, stil: true, title: "Eerder tonen", "aria-label": "Dia eerder tonen", disabled: i ? null : "" }),
            U.knop("↓", () => schuif(1), { klein: true, stil: true, title: "Later tonen", "aria-label": "Dia later tonen", disabled: i < rij.length - 1 ? null : "" }),
            U.knop("Verwijderen", () => { S.weg.add(d.id); her(); }, { klein: true, stil: true })])]),
        bewerk("kern", d.kern || "", "Klik om een kernzin toe te voegen"),
        d.el,
      ]));
    });
    if (podium) podium.remove();
    if (S.toon) presenteer(D, false);
  }

  /* ---------- presenteren ---------- */
  /* Eén dia tegelijk, schermvullend als de browser dat toelaat. Pijltjes, spatie en Escape; de grafieken worden op
   * de nieuwe breedte opnieuw getekend (de pagina hertekent zichzelf als haar breedte verandert). */
  let toets = null, vol = null;
  function presenteer(D, start) {
    const ad = D.wortel && D.wortel.querySelector(".ad"); if (!ad) return;
    const dias = [...ad.querySelectorAll(".wz-dia")]; if (!dias.length) return stop(D);
    S.toon = true; ad.classList.add("presenteer");
    const zet = (n) => { S.dia = Math.max(0, Math.min(n, dias.length - 1)); dias.forEach((d, i) => d.classList.toggle("nu", i === S.dia)); teller.textContent = `${S.dia + 1} / ${dias.length}`; };
    ad.querySelector(".wz-bediening")?.remove();
    const teller = h("span", { class: "wz-teller", "aria-live": "polite" });
    ad.appendChild(h("div", { class: "wz-bediening" }, [U.knop("‹ Vorige", () => zet(S.dia - 1), { stil: true }), teller, U.knop("Volgende ›", () => zet(S.dia + 1), { stil: true }), U.knop("Sluiten", () => stop(D), { stil: true })]));
    zet(S.dia);
    if (toets) document.removeEventListener("keydown", toets, true);
    toets = (e) => {
      if (e.target?.isContentEditable || /^(INPUT|SELECT|TEXTAREA)$/.test(e.composedPath()[0]?.tagName || "")) return;
      if (["ArrowRight", "PageDown", " "].includes(e.key)) { e.preventDefault(); zet(S.dia + 1); }
      else if (["ArrowLeft", "PageUp"].includes(e.key)) { e.preventDefault(); zet(S.dia - 1); }
      else if (e.key === "Escape") { e.preventDefault(); stop(D); }
    };
    document.addEventListener("keydown", toets, true);
    if (start && D._host?.requestFullscreen) {
      D._host.requestFullscreen().catch(() => {});
      if (!vol) { vol = () => { if (!document.fullscreenElement && S.toon) stop(Dash); }; document.addEventListener("fullscreenchange", vol); }
    }
  }
  function stop(D) {
    S.toon = false;
    if (toets) { document.removeEventListener("keydown", toets, true); toets = null; }
    const ad = D.wortel && D.wortel.querySelector(".ad");
    if (ad) { ad.classList.remove("presenteer"); ad.querySelector(".wz-bediening")?.remove(); }
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }

  /* zonderKlassen: de vragen staan er ook als er nog niets is opgehaald (de klassen worden hier juist gekozen);
   * stand: de regel met de voortgang van het ophalen blijft staan. */
  Dash.view({ id: "wizard", titel: "Analyse maken", eigenFilter: true, zonderKlassen: true, stand: true, teken(sec, D) {
    if (!B) {
      if (S.toon) stop(D);
      if (!boomFout) { laadBoom(D); sec.appendChild(h("p", { class: "muted", role: "status", text: "De opleidingen en klassen worden opgehaald uit Magister…" })); }
      else sec.appendChild(h("div", { class: "kaart wz" }, [h("h3", { text: "De klassen zijn niet op te halen" }), h("p", { class: "muted", text: boomFout }), h("div", { class: "wz-knoppen" }, U.knop("Opnieuw proberen", () => { boomFout = ""; D.tekenTab(); }, { hoofd: true }))]));
      return;
    }
    volg();
    /* De boom verandert zelden; aan het begin van de vragen wordt gekeken of er een nieuwe is. */
    if (S.stap === "rol") laadBoom(D);
    if (!stappen().some((s) => s.id === S.stap)) { const i = STAPPEN.findIndex((s) => s.id === S.stap); S.stap = stappen().find((s) => STAPPEN.indexOf(s) > i).id; }
    if (S.stap === "klaar" && !alGoed()) S.stap = !S.rol ? "rol" : !S.kies.size ? stappen().find((s) => s.id !== "rol").id : "wat";
    if (S.stap !== "klaar") {
      if (S.toon) stop(D);
      /* De toets blijft waar ze was als de vraag opnieuw getekend wordt (na een keuze, of als er een klas binnen is). */
      const k = D.wortel?.activeElement?.dataset?.k;
      vragen(sec, D);
      if (k) [...sec.querySelectorAll("[data-k]")].find((el) => el.dataset.k === k)?.focus();
      return;
    }
    analyse(sec, D);
  } });
  Dash.wizard = { S, STENEN, ROLLEN, SOORTEN, STAPPEN, stenenNu, stappen, context, kernzin, ervoor, zetBoom(b) { B = b; } };
})();
