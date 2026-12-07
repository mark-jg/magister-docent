/* Analytics (content/modules/analytics.js): één ingang voor Dashboard, Lesregistraties en Opleidingen, de wisselaar
 * tussen de onderdelen en de bespreeklijst die in het dashboard is opgegaan. */
const { test } = require("node:test"), assert = require("node:assert");
const { laad, lees, kaal } = require("./hulp");

/* Een element dat onthoudt wat erin gaat, genoeg voor DT.el. */
function el(tag, attrs = {}, kinderen = []) {
  const e = { tag, attrs: { ...attrs }, kinderen: [].concat(kinderen || []), luisteraars: {},
    append(...k) { this.kinderen.push(...k); }, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(soort, f) { this.luisteraars[soort] = f; } };
  return e;
}

function omgeving({ aan = ["aanwezigdash", "lesreg", "opleidingen"], pad = "#/aanwezigheid", tegels = true, laatst = null, settings = {} } = {}) {
  const log = [], toasts = [], opslag = new Map(laatst ? [["dt-an-onderdeel", laatst]] : []);
  const mod = (id) => ({ open: (...a) => log.push(`open ${id}${a[1] === null ? " (van elders)" : ""}`), sluit: (stil) => log.push(`sluit ${id}${stil ? " stil" : ""}`) });
  const modules = { aanwezigdash: mod("aanwezigdash"), lesreg: mod("lesreg"), opleidingen: mod("opleidingen") };
  const DT = { isTop: true, settings, register: (m) => { modules[m.id] = m; }, el, actief: (id) => aan.includes(id), module: (id) => modules[id], toast: (m) => toasts.push(m),
    route: { pad: () => pad, zet: (p, extra) => log.push(`route ${p} ${JSON.stringify(extra)}`) } };
  const document = { querySelector: (s) => (s === "mg-att-tiles" && tegels ? {} : null), getElementById: () => ({}), head: { appendChild: () => {} } };
  const localStorage = { getItem: (k) => opslag.get(k) ?? null, setItem: (k, v) => opslag.set(k, v) };
  const Dash = { actief: "overzicht", toon(id) { this.actief = id; log.push(`tab ${id}`); } };
  const A = laad("content/modules/analytics.js", { DT, document, localStorage, Dash }, ["DtAnalytics"]).uit.DtAnalytics;
  return { A, DT, log, toasts, opslag, modules, Dash };
}

test("openen: het gevraagde onderdeel, anders het laatst gebruikte, anders het eerste dat aan staat", () => {
  let o = omgeving();
  assert.strictEqual(o.A.open(o.DT, "lesreg"), true);
  assert.deepStrictEqual(o.log, ["sluit aanwezigdash stil", "sluit opleidingen stil", 'route lesreg {}', "open lesreg (van elders)"]);
  assert.strictEqual(o.opslag.get("dt-an-onderdeel"), "lesreg", "het onderdeel wordt onthouden");

  o = omgeving({ laatst: "opleidingen" });
  o.A.open(o.DT);
  assert.strictEqual(o.log.at(-1), "open opleidingen");
  assert.ok(!o.log.some((x) => x.startsWith("route")), "Opleidingen zet zijn route zelf, meteen bij het openen");

  o = omgeving({ aan: ["lesreg", "opleidingen"], laatst: "dashboard" });
  o.A.open(o.DT);
  assert.strictEqual(o.log.at(-1), "open lesreg (van elders)", "het laatst gebruikte staat uit: het eerste dat aan staat");
  assert.ok(!o.log.includes("sluit aanwezigdash stil"), "een module die uit staat wordt niet aangeraakt");
});

test("openen: op Aanwezigheid wijst het adres meteen naar het nieuwe onderdeel, elders niet", () => {
  let o = omgeving();
  o.Dash.actief = "klassen";
  o.A.open(o.DT, "dashboard");
  assert.deepStrictEqual(o.log.slice(-2), ['route aanwezigdash {"tab":"klassen"}', "open aanwezigdash"]);

  o = omgeving({ pad: "#/vandaag", tegels: false });
  o.A.open(o.DT, "dashboard");
  assert.ok(!o.log.some((x) => x.startsWith("route")), "vanaf een andere pagina navigeert het onderdeel zelf eerst naar Aanwezigheid");
  assert.strictEqual(o.log.at(-1), "open aanwezigdash");
});

test("Analytics uit: geen dashboard en geen bespreeklijst, Lesregistraties en Opleidingen blijven los bereikbaar", () => {
  const o = omgeving({ settings: { analytics: { enabled: false } } });
  assert.strictEqual(o.A.aan(o.DT), false);
  assert.deepStrictEqual(kaal(o.A.beschikbaar(o.DT).map((x) => x.id)), ["lesreg", "opleidingen"]);
  assert.strictEqual(o.A.open(o.DT), false, "zonder onderdeel is het de ingang van Analytics zelf");
  assert.match(o.toasts[0], /Zet Analytics aan/);
  assert.strictEqual(o.A.bespreeklijst(o.DT), false);
  assert.strictEqual(o.A.open(o.DT, "dashboard"), true, "een dashboard dat uit staat: het eerste onderdeel dat wel kan");
  assert.strictEqual(o.log.at(-1), "open lesreg (van elders)");
  assert.strictEqual(o.A.open(o.DT, "opleidingen"), true);
  assert.strictEqual(o.log.at(-1), "open opleidingen");
  assert.strictEqual(o.A.oplLos(o.DT), true, "Opleidingen krijgt dan altijd een eigen menu-item");
  const p = omgeving();
  assert.strictEqual(p.A.oplLos(p.DT), false, "met Analytics aan alleen in de uitgave die dat zo houdt");
  assert.match(lees("content/modules/aanwezigdash.js"), /!\(DtAnalytics\.aan\(DT\) \|\| DT\.actief\("wizard"\)\)\) return;/, "het dashboard opent niet uit het adres");
  assert.match(lees("content/modules/opleidingen.js"), /DtAnalytics\.oplMenu\(DT, this\)/);
  /* Het eigen menu-item krijgt een echt icoon (was "undefined": het icoon stond niet meer in opleidingen.js). */
  const items = [];
  const ul = { querySelector: () => null, children: [] };
  const q = omgeving({ settings: { analytics: { enabled: false } } });
  q.DT.menuItem = (x) => { items.push(x); return {}; };
  const B = laad("content/modules/analytics.js", { DT: q.DT, document: { querySelector: (s) => (s === "ul.main-menu" ? ul : null) } }, ["DtAnalytics"]).uit.DtAnalytics;
  B.oplMenu(q.DT);
  assert.strictEqual(items.length, 1); assert.strictEqual(items[0].id, "dt-menu-opleidingen"); assert.match(String(items[0].icoon), /^<svg /);
  assert.match(lees("sidepanel/paneel.js"), /analytics\?\.enabled === false && DT\.settings\.lesreg[^\n]*pagina\("lesreg"\)/);
});

test("openen: staat er niets aan, dan een melding en geen pagina", () => {
  const o = omgeving({ aan: [] });
  assert.strictEqual(o.A.open(o.DT), false);
  assert.strictEqual(o.toasts.length, 1); assert.match(o.toasts[0], /Analytics staat uit/);
  assert.deepStrictEqual(o.log, []);
});

test("wisselaar: de onderdelen die aan staan, het huidige gemarkeerd; bij één onderdeel geen wisselaar", () => {
  let o = omgeving({ aan: ["aanwezigdash", "opleidingen"] });
  const nav = o.A.nav(o.DT, "opleidingen");
  assert.deepStrictEqual(nav.kinderen.map((k) => [k.attrs.text, k.attrs["aria-current"] || ""]), [["‹ Analytics", ""], ["Opleidingen", "page"]]);
  assert.ok(!nav.kinderen[1].luisteraars.click, "het huidige onderdeel is geen knop naar zichzelf");
  nav.kinderen[0].luisteraars.click();
  assert.strictEqual(o.log.at(-1), "open aanwezigdash");
  /* Op de nieuwe pagina zelf: geen wisselaar, alleen een verwijzing naar wat nog niet is verhuisd. */
  const rest = o.A.nav(o.DT, "dashboard");
  assert.match(rest.attrs.class, /is-rest/);
  assert.deepStrictEqual(rest.kinderen.slice(1).map((k) => k.attrs.text), ["Opleidingen"]);
  rest.kinderen[1].luisteraars.click();
  assert.strictEqual(o.log.at(-1), "open opleidingen");

  o = omgeving({ aan: ["lesreg"] });
  const leeg = o.A.nav(o.DT, "lesreg");
  assert.strictEqual(leeg.kinderen.length, 0); assert.strictEqual(leeg.attrs.hidden, "");
});

test("kruimelpad: Aanwezigheid (terug) › Analytics › onderdeel", () => {
  const o = omgeving(); let terug = 0;
  const k = o.A.kruimels(o.DT, "lesreg", () => terug++);
  assert.deepStrictEqual(kaal(k.map((x) => x.attrs.text || x.kinderen[0].attrs.text)), ["Aanwezigheid", "Analytics", "Lesregistraties"]);
  k[0].kinderen[0].luisteraars.click({ preventDefault() {} });
  assert.strictEqual(terug, 1);
});

test("bespreeklijst: opent het dashboard op het tabblad Studenten", () => {
  let o = omgeving();
  assert.strictEqual(o.A.bespreeklijst(o.DT), true);
  assert.deepStrictEqual(o.log.filter((x) => !x.startsWith("sluit")), ["tab studenten", 'route aanwezigdash {"tab":"studenten"}', "open aanwezigdash"]);

  o = omgeving({ aan: ["lesreg"] });
  assert.strictEqual(o.A.bespreeklijst(o.DT), false);
  assert.match(o.toasts[0], /Zet Dashboard aan/);
});

test("de onderdelen gebruiken dezelfde kop en hebben geen eigen tegel of menu-item meer", () => {
  const app = lees("dashboard/app.js"), lr = lees("content/modules/lesreg.js"), opl = lees("content/modules/opleidingen.js"), ad = lees("content/modules/aanwezigdash.js");
  for (const [naam, bron, id] of [["dashboard", app, "dashboard"], ["lesreg", lr, "lesreg"], ["opleidingen", opl, "opleidingen"]]) {
    assert.ok(bron.includes("heading: DtAnalytics.NAAM"), `${naam}: de kop heet Analytics`);
    assert.ok(bron.includes(`DtAnalytics.kruimels(DT, "${id}"`), `${naam}: kruimelpad van Analytics`);
    /* De pagina Analytics zelf (het dashboard) verwijst naar de oude pagina's vanuit het venster Instellingen. */
    assert.ok(bron.includes(id === "dashboard" ? "DtAnalytics.open(DT, o.id)" : `DtAnalytics.nav(DT, "${id}")`), `${naam}: de wisselaar staat onder de kop`);
  }
  assert.ok(!/navTegel|menuItem/.test(lr + opl + ad), "tegel en menu-item staan alleen nog in analytics.js");
  assert.ok(!lees("content/modules/aanwezigexport.js").includes("bespreeklijst(DT)"), "het losse venster van de Bespreeklijst is weg");
  /* Het Leaderboard hoort niet bij Analytics: eigen tegel, ook in de les. */
  const A = omgeving().A;
  assert.deepStrictEqual(kaal(A.ONDERDELEN.map((o) => o.module)), ["aanwezigdash", "lesreg", "opleidingen"]);
  assert.match(lees("content/modules/leaderboard.js"), /ld-hulpmiddelen \.hulpmiddelen-grid/);
});

test("Leaderboard vanuit een les: eerst naar Aanwezigheid, daar opent de pagina", () => {
  const modules = {}, opslag = new Map(), location = { hash: "#/agenda/afspraak/12/hulpmiddelen" };
  const DT = { register: (m) => { modules[m.id] = m; }, el, settings: {}, route: { pad: () => location.hash, nu: () => null }, deepQuery: () => null };
  laad(["content/modules/aanwezig-kern.js", "content/modules/leaderboard.js"], { DT, window: {}, document: { querySelector: () => null }, location,
    sessionStorage: { getItem: (k) => opslag.get(k) ?? null, setItem: (k, v) => opslag.set(k, v), removeItem: (k) => opslag.delete(k) } });
  const lb = modules.leaderboard;
  lb.open(DT);
  assert.strictEqual(location.hash, "#/aanwezigheid");
  assert.strictEqual(opslag.get("dt-lb-open"), "1", "mount() opent de pagina zodra Aanwezigheid er staat");
  assert.strictEqual(lb._view, null);
});

test("hoofdmenu: Analytics is het actieve item zolang een onderdeel open staat", () => {
  const A = omgeving().A;
  const klas = (aan = false) => { const s = new Set(aan ? ["active"] : []); return { add: (c) => s.add(c), remove: (c) => s.delete(c), contains: (c) => s.has(c) }; };
  const an = { id: "dt-menu-analytics", classList: klas(), isConnected: true }, aanw = { id: "menu-attendance-tiles", classList: klas(true), isConnected: true }, vandaag = { id: "menu-vandaag", classList: klas(), isConnected: true };
  let open = true;
  let pad = "#/aanwezigheid";
  const ul = { get children() { return [aanw, vandaag, an]; }, querySelector: (s) => (s.includes("li.active") ? [aanw, vandaag, ...(s.includes(":not(") ? [] : [an])].find((x) => x.classList.contains("active")) || null : an) };
  const doc = { querySelector: (s) => (s === "ul.main-menu" ? ul : s === A.PAGINAS ? (open ? {} : null) : null) };
  const B = laad("content/modules/analytics.js", { DT: { register() {}, route: { pad: () => pad } }, document: doc }, ["DtAnalytics"]).uit.DtAnalytics;
  const stand = () => [an, aanw, vandaag].filter((x) => x.classList.contains("active")).map((x) => x.id);
  B.markeer();
  assert.deepStrictEqual(stand(), ["dt-menu-analytics"], "Magisters Aanwezigheid is niet meer het actieve item");
  open = false; B.markeer();
  assert.deepStrictEqual(stand(), ["menu-attendance-tiles"], "gesloten op dezelfde pagina: Magisters item krijgt zijn markering terug");
  /* Magister tekende het menu opnieuw en het item verloor zijn markering zonder ons: op Aanwezigheid komt ze toch terug. */
  open = true; B.markeer(); B._wasActief = null; open = false; B.markeer();
  assert.deepStrictEqual(stand(), ["menu-attendance-tiles"]);
  open = true; B.markeer(); open = false; pad = "#/vandaag"; aanw.classList.remove("active"); vandaag.classList.add("active"); B.markeer();
  assert.deepStrictEqual(stand(), ["menu-vandaag"], "Magister wisselde zelf van pagina: daar blijven we af");
  B.markeer();
  assert.deepStrictEqual(stand(), ["menu-vandaag"]);
});

test("Lesregistraties: na Terug meteen weer open, en een openen dat nog wacht bouwt niets na sluiten", async () => {
  const modules = {}; const route = { p: "lesreg" }, los = [];
  const tiles = { parentElement: null };
  const DT = { isTop: true, register: (m) => { modules[m.id] = m; }, el, toast: () => {}, route: { pad: () => "#/aanwezigheid", nu: (p) => (route && route.p === p ? route : null), zet: () => {} } };
  const document = { querySelector: (s) => (s === "mg-att-tiles" ? tiles : null), querySelectorAll: () => [], getElementById: () => ({}), head: { appendChild: () => {} } };
  let gevraagd = 0;
  const DtAanwezig = { klassen: () => { gevraagd++; return new Promise((r) => los.push(r)); }, ymd: () => "2026-12-03" };
  laad("content/modules/lesreg.js", { DT, document, DtAanwezig, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, localStorage: { getItem: () => null, setItem() {} }, window: {}, location: { hash: "#/aanwezigheid" } });
  const L = modules.lesreg;
  L.css = () => {}; L.ymd = () => "2026-12-03";
  L.mount(DT);
  assert.strictEqual(gevraagd, 1, "de route zegt Lesregistraties: het opent");
  L.mount(DT); L.open(DT, null);
  assert.strictEqual(gevraagd, 1, "zolang het openen loopt komt er geen tweede bij");
  L.sluit(true);   // een ander onderdeel van Analytics
  L.mount(DT);
  assert.strictEqual(gevraagd, 2, "na sluiten en Terug opent het meteen opnieuw, zonder wachttijd");
  los[0]({ klassen: [], status: 200 });
  await new Promise((r) => setTimeout(r, 0));
  assert.ok(!L._nietVoor && L._bezig, "het afgebroken openen meldt niets; het tweede loopt nog");
  los[1]({ klassen: [], status: 200 });
  await new Promise((r) => setTimeout(r, 0));
  assert.ok(L._nietVoor > Date.now() && !L._bezig, "geen klassen: pas na een wachttijd een nieuwe poging");
  L.mount(DT);
  assert.strictEqual(gevraagd, 2);
});

test("periode: lesperiodes uit het rooster zijn een keuze, en vergelijken kan met de periode ervoor of een andere periode", () => {
  const { A, DT } = omgeving(), nu = new Date(2026, 11, 4, 12), sj = new Date(2026, 7, 1);
  A.periodeKeuzes = function (DT_, n) { const terug = (d) => new Date(n.getFullYear(), n.getMonth(), n.getDate() - d); return [{ key: "jaar", naam: "Dit schooljaar", van: sj, tot: n }, { key: "4w", naam: "Laatste 4 weken", van: terug(28), tot: n }, ...(this._lesper || [])]; };
  A.vulBalk = () => {};
  A._lesper = [{ key: "les:P1", naam: "Periode 1", van: new Date(2026, 8, 1), tot: new Date(2026, 10, 13, 23, 59, 59) }];
  A._per = { key: "les:P1" };
  assert.strictEqual(A.periode(DT, nu).naam, "Periode 1");
  assert.strictEqual(A.vergelijk(DT, nu), null, "zonder keuze geen vergelijking");
  A._per = { key: "4w", verg: { key: "voor" } };
  const v = A.vergelijk(DT, nu);
  assert.deepStrictEqual([v.van.getMonth(), v.van.getDate(), v.tot.getMonth(), v.tot.getDate()], [9, 8, 10, 5], "even lang, direct ervoor");
  A._per = { key: "jaar", verg: { key: "voor" } };
  assert.strictEqual(A.vergelijk(DT, nu), null, "voor het schooljaar is er niets opgehaald");
  A._per = { key: "4w", verg: { key: "les:P1" } };
  assert.strictEqual(A.vergelijk(DT, nu).naam, "Periode 1");
  A._per = { key: "les:P1", verg: { key: "les:P1" } };
  assert.strictEqual(A.vergelijk(DT, nu), null, "een periode met zichzelf vergelijken doet niets");
  A._per = { key: "4w", verg: { key: "eigen", van: "2026-09-01", tot: "2026-09-30" } };
  assert.strictEqual(A.vergelijk(DT, nu).key, "eigen");
  /* Vorig schooljaar: kan bij elke periode, ook bij het hele schooljaar; de lesweken rekent het dashboard uit. */
  assert.strictEqual(A.metVorigJaar(), false);
  A._per = { key: "jaar", verg: { key: "vorigjaar" } };
  const j = A.vergelijk(DT, nu);
  assert.deepStrictEqual([j.key, j.naam, j.van.getFullYear(), j.van.getMonth(), j.tot.getFullYear(), j.tot.getDate()], ["vorigjaar", "Vorig schooljaar", 2025, 7, 2025, 4]);
  assert.strictEqual(A.metVorigJaar(), true);
  assert.match(lees("content/modules/analytics.js"), /rond\(verg, "dt-an-verg", this\.VORIGJAAR, "Vorig schooljaar", "dezelfde lesweken"\)/);
});

test("Opleidingen: het eigen menu-item is los uit te zetten, behalve als Analytics uit staat", () => {
  const met = (settings, los) => { const o = omgeving({ settings }); return laad("content/modules/analytics.js", { DT: o.DT, document: {}, DT_VARIANT: { opleidingenLos: los } }, ["DtAnalytics"]).uit.DtAnalytics.oplLos(o.DT); };
  assert.strictEqual(met({}, true), true, "main: eigen menu-item");
  assert.strictEqual(met({ opleidingen: { menu: false } }, true), false, "uitgezet: Opleidingen blijft een tabblad van Analytics");
  assert.strictEqual(met({ opleidingen: { menu: false }, analytics: { enabled: false } }, true), true, "zonder Analytics is het menu-item de enige ingang");
  assert.strictEqual(met({}, false), false);
  assert.match(lees("options/options.html"), /data-path="opleidingen\.menu"/);
});

test("Analyse maken: de wizard staat standaard uit, opent het dashboard op zijn tabblad en verwijst naar bestaande weergaven of tekent zelf", () => {
  const def = laad("content/defaults.js", {}, ["DT_DEFAULTS", "DT_MODULES_LIST"]).uit;
  assert.strictEqual(def.DT_DEFAULTS.wizard.enabled, false);
  const js = JSON.parse(lees("manifest.json")).content_scripts.flatMap((c) => c.js || []);
  assert.ok(js.indexOf("dashboard/views/wizard.js") > js.indexOf("dashboard/views/overzicht.js"), "na het Overzicht: de wizard gebruikt Dash.redenKaart");
  /* De wizard zelf, met een nagemaakt dashboard. */
  const views = [], Dash = { view: (v) => views.push(v) };
  laad("dashboard/views/wizard.js", { Dash, DashCalc: {}, DashUI: { h: () => ({}) }, DT: {}, document: {} }, []);
  const W = Dash.wizard;
  assert.strictEqual(views[0].id, "wizard");
  const bestaat = new Set(["overzicht", "klassen", "vakken", "weekrooster", "signaleringen", "studenten"].filter((id) => new RegExp(`Dash\\.view\\(\\{ id: "${id}"`).test(lees(`dashboard/views/${id}.js`))));
  for (const s of W.STENEN) assert.ok(s.view ? bestaat.has(s.view) : typeof s.maak === "function", `${s.id}: de weergave ${s.view} bestaat, of de wizard tekent het onderwerp zelf`);
  for (const r of W.ROLLEN) { for (const id of r.stenen) assert.ok(W.STENEN.some((s) => s.id === id), `${r.id}: ${id}`); for (const id of r.redenen) assert.ok(W.SOORTEN.some((s) => s[0] === id), `${r.id}: ${id}`); }
  /* Zonder namen valt de bespreeklijst weg, ook als ze was aangevinkt. */
  W.S.stenen = new Set(["kern", "studenten"]); W.S.namen = false;
  assert.deepStrictEqual(W.stenenNu().map((s) => s.id).join(), "kern");
  W.S.namen = true; assert.deepStrictEqual(W.stenenNu().map((s) => s.id).join(), "kern,studenten");
  /* Het menu-item opent het dashboard op het tabblad van de wizard; zonder dashboard een melding. */
  const o = omgeving({ aan: ["aanwezigdash", "lesreg", "wizard"] });
  assert.strictEqual(o.A.wizard(o.DT), true);
  assert.deepStrictEqual(o.log, ["sluit lesreg stil", "tab wizard", 'route aanwezigdash {"tab":"wizard"}', "open aanwezigdash"]);
  const p = omgeving({ aan: ["wizard"] });
  assert.strictEqual(p.A.wizard(p.DT), false); assert.match(p.toasts[0], /Analytics: Dashboard/);
  assert.match(lees("dashboard/app.js"), /GROEPEN\.filter\(\(g\) => \(g\.id === "analyse"\) === solo\)/, "een eigen pagina, geen tabblad van Analytics");
  /* Analytics gevraagd terwijl de wizard het laatst open stond: Analytics opent op een gewoon tabblad. */
  const q = omgeving(); q.Dash.actief = "wizard"; q.A.open(q.DT, "dashboard");
  assert.strictEqual(q.Dash.actief, "overzicht");
});

test("Analyse maken: elke vraag biedt alleen wat bij de eerdere antwoorden past", () => {
  const Dash = { view: () => {} };
  laad("dashboard/views/wizard.js", { Dash, DashCalc: {}, DashUI: { h: () => ({}) }, DT: {}, document: {} }, []);
  const W = Dash.wizard, S = W.S, ids = () => W.stappen().map((s) => s.id).join(" "), stenen = () => W.stenenNu().map((s) => s.id).join(" ");
  const jaar = (opl, j, klassen) => ({ id: `o:${opl}|j:${j}`, klassen });
  const opl = (naam, jaren) => ({ id: `o:${naam}`, klassen: jaren.flatMap((j) => j.klassen), kinderen: jaren });
  const mip = opl("MIP", [jaar("MIP", 1, ["MIP1A", "MIP1B"]), jaar("MIP", 2, ["MIP2A"])]), gd = opl("GD", [jaar("GD", 1, ["GD1A"])]);
  const kies = (o, k) => { S.opl = new Set(o); S.kies = new Set(k); };

  /* De vragen. Eén opleiding op school: de vraag naar de opleiding vervalt. */
  W.zetBoom({ boom: [mip], knopen: [] }); kies(["o:MIP"], ["MIP1A"]);
  assert.strictEqual(ids(), "rol klas per verg namen wat klaar", "ook bij dit schooljaar de vraag naar vergelijken (met vorig schooljaar); geen redenen zonder het onderwerp waarom");
  W.zetBoom({ boom: [mip, gd], knopen: [] });
  assert.match(ids(), /^rol opl klas per /);
  /* Een opleiding met één klas: er valt geen klas te kiezen. */
  kies(["o:GD"], ["GD1A"]);
  assert.ok(!ids().includes("klas "), "één klas in de gekozen opleiding: de vraag naar klassen vervalt");
  kies(["o:GD", "o:MIP"], ["GD1A"]);
  assert.ok(ids().includes("klas "));
  S.per = { key: "4w", van: "", tot: "" };
  assert.ok(ids().includes("per verg namen"));
  /* De vraag naar redenen hoort bij het onderwerp "waarom". */
  S.stenen = new Set(["kern", "waarom"]);
  assert.ok(ids().endsWith("wat reden klaar"));

  /* De onderwerpen. Eén klas: niets te vergelijken tussen klassen, leerjaren of opleidingen; wel haar weekrooster. */
  const alles = new Set(W.STENEN.map((s) => s.id));
  S.stenen = alles; S.namen = false; S.verg = { key: "", van: "", tot: "" }; kies(["o:MIP"], ["MIP1A"]);
  assert.strictEqual(stenen(), "kern week waarom vakken momenten rooster signalen");
  let c = W.context();
  assert.strictEqual(W.STENEN.find((s) => s.id === "rooster").naam(c), "Het weekrooster van MIP1A");
  /* Twee klassen van één leerjaar: wel verschillen tussen klassen, geen weekrooster meer. */
  kies(["o:MIP"], ["MIP1A", "MIP1B"]);
  assert.strictEqual(stenen(), "kern week waarom klassen vakken momenten signalen");
  /* Twee leerjaren, daarna twee opleidingen: de staafgrafiek krijgt de naam van wat er te vergelijken is. */
  kies(["o:MIP"], ["MIP1A", "MIP2A"]); c = W.context();
  assert.ok(stenen().includes("groepen"));
  assert.strictEqual(W.STENEN.find((s) => s.id === "groepen").naam(c), "Verschillen tussen leerjaren");
  kies(["o:MIP", "o:GD"], ["MIP1A", "GD1A"]); c = W.context();
  assert.strictEqual(c.opls.length, 2); assert.strictEqual(c.nKlas, 2);
  assert.strictEqual(W.STENEN.find((s) => s.id === "groepen").naam(c), "Verschillen tussen opleidingen");
  /* De vergelijking alleen als er een vergelijkperiode is gekozen, en niet bij het hele schooljaar. */
  S.verg = { key: "voor", van: "", tot: "" };
  assert.ok(stenen().includes("vergelijk"));
  S.per = { key: "jaar", van: "", tot: "" };
  assert.ok(!stenen().includes("vergelijk"), "het hele schooljaar heeft geen periode van dit jaar ernaast");
  assert.strictEqual(W.context().verg, false);
  /* Vorig schooljaar kan er wel naast, ook bij het hele schooljaar. */
  S.verg = { key: "vorigjaar", van: "", tot: "" };
  assert.ok(stenen().includes("vergelijk")); assert.strictEqual(W.context().verg, true);
  S.verg = { key: "voor", van: "", tot: "" };
  /* Wat wegviel staat er weer zodra het eerdere antwoord verandert: het vinkje zelf blijft bewaard. */
  S.per = { key: "4w", van: "", tot: "" }; S.namen = true;
  assert.strictEqual(stenen(), [...alles].filter((id) => id !== "rooster").join(" "));
  /* Elke rol houdt bij elke keuze iets over. */
  for (const r of W.ROLLEN.filter((x) => x.stenen.length)) {
    S.stenen = new Set(r.stenen); S.namen = false; S.verg = { key: "", van: "", tot: "" }; kies(["o:GD"], ["GD1A"]);
    assert.ok(W.stenenNu().length > 0, `${r.id}: ook bij één klas blijft er een onderwerp over`);
  }

  /* De periode ervoor: even lang en aansluitend, afgekapt op het begin van het schooljaar, en anders niet te kiezen. */
  const start = new Date(2026, 7, 1), d = (m, dag) => new Date(2026, m, dag);
  let v = W.ervoor({ van: d(9, 5), tot: d(9, 30) }, start);
  assert.strictEqual(v.key, "voor");
  assert.deepStrictEqual([v.van.getMonth(), v.van.getDate(), v.tot.getMonth(), v.tot.getDate()], [8, 9, 9, 4], "26 dagen, tot en met de dag ervoor");
  v = W.ervoor({ van: d(7, 10), tot: d(8, 20) }, start);
  assert.deepStrictEqual([v.van.getMonth(), v.van.getDate()], [7, 1], "niet vóór het begin van het schooljaar");
  assert.strictEqual(W.ervoor({ van: start, tot: d(8, 20) }, start), null);
});
