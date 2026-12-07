/* Aanwezigheidsdashboard: het ophalen in het Magister-tabblad (content/modules/aanwezigdash.js), het samenvoegen
 * (dashboard/data.js), de exports (dashboard/export.js) en het netwerk: er gaat niets naar buiten Magister.
 * Verzonnen gegevens: twaalf leerlingen in TST1A, twee weken, en een klasje van vier (TST1K). */
const { test } = require("node:test"), assert = require("node:assert"), fs = require("node:fs"), path = require("node:path");
const { laad, metRegister, kaal, ROOT, lees } = require("./hulp");

const N = 12;
const LLN = (klas, n, basis) => [...Array(n)].map((_, i) => ({ id: basis + i, roepnaam: `Zebedeus${basis + i}`, achternaam: `Kwakkelstein${basis + i}`, code: `77${basis + i}`, klas }));
const VAK = {
  M1ENG: { vakken: [{ code: "M1ENG", omschrijving: "Engels" }], docenten: [{ code: "JAN", naam: "J. Jansen" }], lokalen: [] },
  M1NED: { vakken: [{ code: "M1NED", omschrijving: "Nederlands" }], docenten: [{ code: "PIE", naam: "P. Pieters" }], lokalen: [] },
  M1REK: { vakken: [{ code: "M1REK", omschrijving: "Rekenen" }], docenten: [{ code: "KLE", naam: "K. de Klerk" }], lokalen: [] },
  SLBG: { vakken: [{ code: "SLBG", omschrijving: "Studieloopbaanbegeleiding" }], docenten: [{ code: "JAN", naam: "J. Jansen" }], lokalen: [] },
};
const iso = (dag, uur, min = 0) => new Date(2025, 10, dag, uur, min).toISOString();   // november 2025; maandag de 17e is week 47
const les = (id, dag, uur, vak, extra = {}) => ({ id, start: iso(dag, uur), einde: iso(dag, uur + 1, 30), lesuurVan: 1, lesuurTotMet: 2, onderwijstijd: 90, status: 1, ...VAK[vak], ...extra });
/* Week 47: ENG ma 9, NED ma 11, REK di 9, SLBG wo 15 (op afspraak). Week 48: ENG ma 9, NED ma 11 (vervallen), REK di 9. */
const ROOSTER = [les(1, 17, 9, "M1ENG"), les(2, 17, 11, "M1NED"), les(3, 18, 9, "M1REK"), les(4, 19, 15, "SLBG"), les(5, 24, 9, "M1ENG"), les(6, 24, 11, "M1NED", { status: 5 }), les(7, 25, 9, "M1REK")];
const reg = (a, type, ok) => ({ afspraak: { id: a.id, begin: a.start, einde: a.einde }, verantwoordingen: [{ reden: { verantwoordingType: type, isGeoorloofd: ok } }] });
/* Leerling 0 is na de eerste les ziek; leerling 1 is te laat en blijft ongeoorloofd weg; bij Rekenen in week 48
 * zijn er negen vrijgesteld, zodat er maar drie meetellen (een groepje onder de vijf). */
function regsVan(llId) {
  const i = llId % 100, uit = [];
  for (const a of ROOSTER) {
    if (a.status === 5) continue;
    let r = ["aanwezig", true];
    if (i === 0 && a.id === 2) r = ["ziek", true];
    if (i === 1 && a.id === 1) r = ["teLaat", false];
    if (i === 1 && (a.id === 3 || a.id === 5)) r = ["absent", false];
    if (i === 2 && a.id === 4) r = ["absent", false];
    if (a.id === 7 && i >= 3) r = ["vrijstelling", true];
    uit.push(reg(a, ...r));
  }
  return uit;
}

const dashboardBestanden = () => { const map = path.join(ROOT, "dashboard"); return [...fs.readdirSync(map), ...fs.readdirSync(path.join(map, "views")).map((f) => "views/" + f)].filter((f) => /\.(js|html|css)$/.test(f)); };

function magister() {
  const urls = [];
  const { DT, modules } = metRegister({ version: "test", periodes: () => [], settings: {}, toast() {}, isTop: true, module: (id) => modules[id],
    lijst: (r) => (r && r.status === 200 && r.json ? r.json.items || [] : null),
    apiRetry: async (url) => {
      urls.push(url);
      const z = /\/api\/leerlingen\/zoeken\?.*klassen=([^&]+)/.exec(url);
      if (z) return { status: 200, json: { items: z[1] === "TST1A" ? LLN("TST1A", N, 100) : LLN("TST1K", 4, 200) } };
      const m = /\/leerlingen\/(\d+)\/(verantwoordingen|afspraken)(\/\d+)?/.exec(url);
      if (!m || m[3]) return { status: 404, json: null };
      return { status: 200, json: { items: m[2] === "afspraken" ? structuredClone(ROOSTER) : regsVan(+m[1]) } };
    } });
  const ctx = laad(["lib/xlsx.full.min.js", "content/defaults.js", "content/modules/aanwezig-kern.js", "content/modules/verzuiminzicht.js", "content/modules/aanwezig-lesmomenten.js", "content/modules/aanwezigexport.js", "content/modules/aanwezigdash.js", "content/modules/lesopslag.js", "content/modules/bron.js"],
    { DT, window: {}, document: {}, chrome: {}, location: { pathname: "/" }, ArrayBuffer, Uint16Array, Int32Array, Uint32Array, Float64Array, Buffer: undefined }, ["DtBron", "LesOpslag"]);
  return { DT, mod: modules.aanwezigdash, urls, bron: ctx.uit };
}
/* De dashboardpagina zonder scherm: de berekeningen, het samenvoegen en de bouwers van de export, met fetch en
 * XMLHttpRequest die elke aanroep onthouden. */
function dashboard() {
  const netwerk = [];
  const ctx = laad(["lib/xlsx.full.min.js", "content/modules/aanwezig-kern.js", "dashboard/calc.js", "dashboard/data.js", "dashboard/export.js"],
    { chrome: {}, module: undefined, ArrayBuffer, Uint16Array, Int32Array, Uint32Array, Float64Array, Buffer: undefined, Dash: {},
      fetch: (...a) => { netwerk.push(["fetch", String(a[0])]); return Promise.reject(new Error("geen netwerk in de test")); },
      XMLHttpRequest: function () { this.open = (m, u) => netwerk.push(["xhr", String(u)]); this.send = () => {}; },
      WebSocket: function (u) { netwerk.push(["ws", String(u)]); }, navigator: { sendBeacon: (u) => netwerk.push(["beacon", String(u)]) } },
    ["DashCalc", "DashData", "DashExport", "XLSX"]);
  return { ...ctx.uit, netwerk, ctx };
}
const VAN = new Date(2025, 10, 17), TOT = new Date(2025, 10, 28, 23, 59, 59);
let klaar = null;
async function alles() {
  if (klaar) return klaar;
  const m = magister(), voortgang = [];
  const pa = await m.mod.haal(m.DT, { klas: "TST1A", van: VAN.getTime(), tot: TOT.getTime() }, (i, n) => voortgang.push([i, n]));
  const pk = await m.mod.haal(m.DT, { klas: "TST1K", van: VAN.getTime(), tot: TOT.getTime() }, () => {});
  const d = dashboard(), pakketten = kaal([pa, pk]);                     // kaal: zoals een bericht van chrome.runtime het aflevert
  const D = d.DashData.bouw(pakketten, d.DashCalc);
  return (klaar = { ...m, ...d, voortgang, pakketten, D });
}
const cellen = (bladen) => bladen.flatMap(([, rijen]) => rijen.flat()).map(String);
const GEHEIM = /Zebedeus|Kwakkelstein|\b77\d{3}\b|S-[0-9A-F]{6}/;   // \b: een tijdstip in milliseconden is geen stamnummer

test("ophalen: alleen aanroepen naar Magister zelf, dezelfde routes als de export, met voortgang per leerling", async () => {
  const x = await alles();
  assert.ok(x.urls.length >= 2 * N + 1);
  for (const u of x.urls) assert.match(u, /^\/api\/(leerlingen\/zoeken\?|(m6\/)?leerlingen\/\d+\/(verantwoordingen|afspraken)\?)/, `onverwachte aanroep: ${u}`);
  assert.ok(!x.urls.some((u) => /^https?:|^\/\//.test(u)), "geen aanroep naar een andere host");
  assert.deepStrictEqual(x.voortgang[0], [0, N]); assert.deepStrictEqual(x.voortgang.at(-1), [N, N]); assert.strictEqual(x.voortgang.length, N + 1, "MIP1B: 14 van 30 leerlingen opgehaald");
});

test("het pakket: namen alleen in de lijst studenten, de controle van de export klopt", async () => {
  const { pakketten: [pa], D } = await alles();
  assert.strictEqual(pa.studenten.length, N); assert.strictEqual(pa.check.ok, true);
  assert.ok(!GEHEIM.test(JSON.stringify([pa.lessen, pa.regs])), "in lessen en registraties staat geen naam of stamnummer");
  assert.deepStrictEqual(kaal(D.controles.map((c) => [c.klas, c.ok])), [["TST1A", true], ["TST1K", true]]);
  assert.ok(!GEHEIM.test(JSON.stringify([D.lesmomenten, D.vervallen, D.klassen, D.studentRijen])), "namen staan alleen in D.studenten");
  assert.strictEqual(D.studenten.filter((s) => /Zebedeus/.test(s.naam)).length, N + 4);
});

test("samenvoegen: lesmomenten per klas, op afspraak en vervallen gemarkeerd, ziek na aanwezigheid herkend", async () => {
  const { D, DashCalc: C } = await alles(), A = D.lesmomenten.filter((m) => m.klas === "TST1A"), p = C.leeg({ klas: "TST1A" });
  assert.deepStrictEqual(kaal(A.map((m) => [m.datum, m.begin, m.vak, m.klasles, m.op_afspraak, m.telt_mee, m.aanwezig])), [
    ["2025-11-17", "09:00", "Engels", "ja", "nee", 12, 12], ["2025-11-17", "11:00", "Nederlands", "ja", "nee", 12, 11], ["2025-11-18", "09:00", "Rekenen", "ja", "nee", 12, 11],
    ["2025-11-19", "15:00", "SLB-gesprekken", "ja", "ja", 12, 11], ["2025-11-24", "09:00", "Engels", "ja", "nee", 12, 11], ["2025-11-25", "09:00", "Rekenen", "ja", "nee", 3, 3]]);
  assert.deepStrictEqual(kaal(D.vervallen.filter((m) => m.klas === "TST1A").map((m) => [m.datum, m.vak])), [["2025-11-24", "Nederlands"]]);
  assert.deepStrictEqual(kaal(C.weken(D.lesmomenten, p).map((w) => [w.week, w.telt_mee, w.aanwezig])), [["wk 47", 36, 34], ["wk 48", 15, 14]]);
  assert.strictEqual(D.studentRijen.filter((r) => r.ziek_na && r.klas === "TST1A").length, 1, "leerling 0: eerst Engels, daarna ziek bij Nederlands");
  assert.deepStrictEqual(kaal(D.klassen.map((k) => [k.klas, k.opleiding, k.studenten, k.niet_opgehaald])), [["TST1A", "TST", 12, 0], ["TST1K", "TST", 4, 0]]);
  assert.ok(D.lesmomenten.filter((m) => m.klas === "TST1K").every((m) => m.klasles === "nee"), "een klasje van vier heeft geen klaslessen: nergens op klasniveau");
});

test("export op klasniveau: geen naam of stamnummer, en geen groepjes onder de vijf", async () => {
  const { D, DashExport: E, DashCalc: C } = await alles(), bladen = kaal(E.klasniveau(D, C.leeg()));
  assert.deepStrictEqual(bladen.map(([n]) => n), ["Toelichting", "Overzicht", "Signaleringen", "Klassen", "Vakken en docenten", "Vak per klas", "Samenhang", "Weekrooster"]);
  const tekst = cellen(bladen);
  assert.ok(!tekst.some((c) => GEHEIM.test(c)), "geen naam of stamnummer");
  for (const s of D.studenten) assert.ok(!tekst.some((c) => c.includes(s.naam) || c === s.stam || c.includes(s.sid)), "geen student in de export");
  assert.ok(!tekst.includes("TST1K") || !bladen.slice(1).some(([, r]) => r.some((x) => x.includes("TST1K") && x.some((c) => typeof c === "number"))), "van het klasje van vier staan geen cijfers in het bestand");
  /* De les met drie studenten: wel de les, niet de cijfers. */
  const rooster = bladen.find(([n]) => n === "Weekrooster")[1], klein = rooster.find((r) => r[1] === "2025-11-25");
  assert.deepStrictEqual(klein.slice(7), ["Rekenen", "K. de Klerk", "nee", "minder dan 5 studenten: niet getoond"]);
  const gewoon = rooster.find((r) => r[1] === "2025-11-18");
  assert.deepStrictEqual(gewoon.slice(9), ["nee", 12, 11, 0, 1, 91.7]);
  assert.deepStrictEqual(rooster.find((r) => r[1] === "2025-11-24" && r[7] === "Nederlands").slice(9), ["ja"], "een vervallen les staat erin zonder cijfers");
  /* Met een filter waarin alleen het groepje overblijft, staat er nergens een percentage. */
  const smal = kaal(E.klasniveau(D, C.leeg({ klas: "TST1A", vak: "Rekenen", periode: "" })));
  const wk = smal.find(([n]) => n === "Overzicht")[1].filter((r) => /^wk /.test(r[0]));
  assert.deepStrictEqual(wk.map((r) => r.slice(0, 1).concat(r.slice(5))), [["wk 47", 91.7, 0, 8.3, 0, 0, 0, 0], ["wk 48", "minder dan 5 studenten: niet getoond"]]);
});

test("export per student als bespreeklijst: onder de norm en de plannen van aanpak komen erbij", async () => {
  const { D, DashExport: E, DashCalc: C } = await alles();
  const p = C.leeg({ klas: "TST1A" }), rijen = C.studenten(D.studentRijen, p), eerste = rijen[0];
  const pva = new Map([[eerste.sid, { aantal: 2, evaluatie: "2026-12-10", verlopen: false, tekst: "evaluatie 10-12-2026" }]]);
  const som = kaal(E.perStudent(D, p, Date.now(), { norm: 100, pva }))[1][1], kop = som[0];
  assert.deepStrictEqual(kop.slice(-3), ["Onder de norm (100%)", "Plannen van aanpak", "Eerstvolgende evaluatie"]);
  assert.deepStrictEqual(som[1].slice(-2), [2, "10-12-2026"]);
  /* Bij een norm van 100% zit iedereen die een les miste onder de norm, en niemand anders. */
  som.slice(1).forEach((r, i) => assert.strictEqual(r[kop.length - 3], rijen[i].aanwezig < rijen[i].lessen ? "ja" : "", r[0]));
  assert.ok(som.slice(1).some((r) => r[kop.length - 3] === "ja"));
  /* Zonder lijst (de pure bouwer, zoals in de andere tests) blijven de kolommen zoals ze waren. */
  assert.strictEqual(kaal(E.perStudent(D, p))[1][1][0].at(-1), "Signaleringen");
});

test("export per student: met namen en de waarschuwing; pseudoniemen kent het dashboard niet", async () => {
  const { D, DashExport: E, DashCalc: C } = await alles();
  const nm = kaal(E.perStudent(D, C.leeg({ klas: "TST1A" }))), tn = cellen(nm);
  assert.deepStrictEqual(nm.map(([n]) => n), ["Toelichting", "Per student", "Per lesmoment"]);
  const som = nm[1][1], kop = som[0];
  assert.deepStrictEqual(kop.slice(0, 2), ["Naam", "Stamnummer"]); assert.ok(tn.includes("Zebedeus100 Kwakkelstein100") && tn.includes("77100"));
  assert.strictEqual(som.length, N + 1);
  const s1 = som.find((r) => r[0] === D.studenten[1].naam);
  assert.deepStrictEqual([s1[kop.indexOf("Lessen")], s1[kop.indexOf("Aanwezig")], s1[kop.indexOf("Ongeoorloofd")], s1[kop.indexOf("Te laat")]], [5, 3, 2, 1]);
  assert.strictEqual(nm[2][1].length, N * 7 + 1, "per student per lesmoment: alle zeven lessen, ook vervallen en op afspraak");
  assert.ok(tn.includes(E.BEVESTIG));
  assert.strictEqual(E.BEVESTIG, "Dit bestand bevat namen en ziekmeldingen van studenten (bijzondere persoonsgegevens). Alleen voor eigen gebruik binnen de school; niet mailen of uploaden naar externe diensten.");
  /* Het dashboard heeft geen pseudoniemen: geen schakelaar "Namen verbergen", geen gepseudonimiseerde export. */
  for (const f of dashboardBestanden()) assert.ok(!/pseudo|DtPseudo|verberg/i.test(fs.readFileSync(path.join(ROOT, "dashboard", f), "utf8")), `dashboard/${f} noemt geen pseudoniemen`);
  assert.ok(!/pseudo|DtPseudo/i.test(lees("content/modules/aanwezigdash.js")));
});

test("bestandsnamen: de export met namen eindigt op _VERTROUWELIJK.xlsx", async () => {
  const x = await alles();
  x.ctx.Dash.D = x.D; x.ctx.Dash.p = x.DashCalc.leeg({ klas: "TST1A" });
  assert.match(x.DashExport.bestandsnaam("VERTROUWELIJK"), /^Analytics_TST1A_\d{4}-\d\d-\d\d_VERTROUWELIJK\.xlsx$/);
  assert.match(lees("dashboard/export.js"), /schrijf\(perStudent\(D, p\), "VERTROUWELIJK"\)/);
  /* Met namen exporteren kan alleen via het venster met de bevestiging. */
  assert.strictEqual(lees("dashboard/export.js").match(/doe\("namen"\)/g).length, 1);
  const wb = x.DashExport.werkboek(x.DashExport.klasniveau(x.D, x.DashCalc.leeg()));
  assert.strictEqual(wb.SheetNames.length, 8); assert.ok(wb.SheetNames.every((n) => n.length <= 31));
});

test("netwerk: het dashboard doet zelf geen enkele aanroep", async () => {
  const x = await alles();
  x.DashExport.klasniveau(x.D, x.DashCalc.leeg()); x.DashCalc.studenten(x.D.studentRijen, x.DashCalc.leeg());
  assert.deepStrictEqual(x.netwerk, [], "fetch, XMLHttpRequest, WebSocket en sendBeacon zijn niet aangeroepen");
});

test("netwerk: in de bestanden van het dashboard staat geen aanroep en geen adres buiten de extensie", () => {
  const map = path.join(ROOT, "dashboard"), bestanden = dashboardBestanden();
  assert.ok(bestanden.length >= 14);
  for (const f of bestanden) {
    const bron = fs.readFileSync(path.join(map, f), "utf8").replace(/http:\/\/www\.w3\.org\/2000\/svg/g, "");   // de naamruimte van svg is geen adres dat wordt opgevraagd
    for (const [wat, re] of [["fetch", /\bfetch\s*\(/], ["XMLHttpRequest", /XMLHttpRequest/], ["WebSocket", /WebSocket|EventSource|sendBeacon/], ["een extern adres", /https?:\/\/|["'(]\/\/[a-z]/i], ["@import", /@import/], ["chrome.storage.sync.set", /storage\.sync\.set/], ["url(", /url\(/]])
      assert.ok(!re.test(bron), `dashboard/${f} bevat ${wat}`);
  }
  /* Het ophalen in Magister vraagt alleen relatieve /api/-adressen op (dus bij Magister zelf). */
  const kant = lees("content/modules/aanwezigdash.js");
  assert.ok(!/https?:\/\//.test(kant)); for (const m of kant.matchAll(/`(\/[^`$]*)/g)) assert.match(m[1], /^\/api\//);
  /* d3 staat lokaal in lib/ en het manifest geeft geen toegang tot andere hosts dan Magister en (voor updates) GitHub. */
  assert.ok(fs.existsSync(path.join(ROOT, "lib/d3.min.js")) && fs.existsSync(path.join(ROOT, "lib/d3.LICENSE.txt")));
});

test("het dashboard is een pagina binnen Magister: geen eigen extensiepagina, wel in het manifest en in de navigatie", () => {
  const manifest = JSON.parse(lees("manifest.json")), js = manifest.content_scripts.filter((c) => c.world !== "MAIN").flatMap((c) => c.js);
  assert.ok(!fs.existsSync(path.join(ROOT, "dashboard/aanwezigheid.html")), "er is geen losse pagina meer");
  assert.ok(!/openDashboard|aanwezigheid\.html/.test(lees("background.js") + lees("sidepanel/paneel.js") + lees("content/modules/navigation.js") + lees("content/modules/aanwezigdash.js")));
  /* Alle bestanden van het dashboard worden in Magister geladen, in volgorde: rekenen, gegevens, stijl, bouwstenen, pagina, tabbladen, export.
   * d3 en de Excel-bibliotheek staan niet meer in het manifest: die laden pas als het dashboard opent of je exporteert (DT.lib). */
  const volgorde = ["content/core.js", "dashboard/calc.js", "dashboard/data.js", "dashboard/stijl.js", "dashboard/ui.js", "dashboard/app.js", "dashboard/views/overzicht.js", "dashboard/views/studenten.js", "dashboard/export.js", "content/boot.js"];
  const plek = volgorde.map((f) => js.indexOf(f));
  assert.ok(plek.every((i) => i >= 0), "alles staat in het manifest"); assert.deepStrictEqual(plek, plek.slice().sort((a, b) => a - b));
  for (const f of dashboardBestanden()) assert.ok(js.includes("dashboard/" + f), `dashboard/${f} staat in het manifest`);
  assert.ok(!js.some((f) => f.startsWith("lib/")) && js.indexOf("content/modules/aanwezigexport.js") < js.indexOf("content/modules/aanwezigdash.js"));
  assert.match(lees("content/modules/aanwezigdash.js"), /await DT\.lib\("d3"\)/, "het dashboard laadt d3 bij het openen");
  assert.match(lees("dashboard/export.js"), /await DT\.lib\("xlsx"\)/, "de export laadt de Excel-bibliotheek zelf");
  /* De ingangen lopen via Analytics (analytics.js): zijkolom (via kolom.js), commandopalet, menu en tegel. */
  assert.ok(js.indexOf("content/modules/analytics.js") >= 0 && js.indexOf("content/modules/analytics.js") < js.indexOf("content/boot.js"));
  assert.match(lees("sidepanel/paneel.js"), /pagina\("analytics"\)/);
  assert.match(lees("content/kolom.js"), /analytics: \(\) => DtAnalytics\.open\(DT\)/);
  assert.match(lees("content/modules/navigation.js"), /DtAnalytics\.open\(DT, o\.id\)/);
  assert.match(lees("content/modules/analytics.js"), /module: "aanwezigdash"[\s\S]{0,300}?open: \(DT, m\) => m\.open\(DT\)/);
  /* Magisters eigen onderdelen en de route in het adres. */
  const app = lees("dashboard/app.js"), kant = lees("content/modules/aanwezigdash.js");
  for (const tag of ["dna-page-header", "dna-tabs", "dna-tab-bar", "dna-tab-button", "dna-card"]) assert.ok(app.includes(`"${tag}"`), `de pagina gebruikt ${tag}`);
  /* Het kruimelpad en de wisselaar naar de andere onderdelen komen uit analytics.js. */
  assert.ok(lees("content/modules/analytics.js").includes('"dna-breadcrumb"')); assert.match(app, /DtAnalytics\.kruimels\(DT, "dashboard"/); assert.match(app, /DtAnalytics\.open\(DT, o\.id\)/, "de oude pagina's staan in het venster Instellingen");
  assert.match(lees("dashboard/ui.js"), /h\("dna-button"/);
  assert.match(kant, /DT\.route\.luister\("aanwezigdash"/); assert.match(app, /DT\.route\.zet\(ROUTE, \{ tab: /);
  /* De opmaak gebruikt Magisters tokens en geen vaste themakleuren van de extensie. */
  const stijl = lees("dashboard/stijl.js");
  assert.ok((stijl.match(/--sl-/g) || []).length >= 12); assert.ok(!/dt-dark|dtThemaPalet/.test(stijl + app));
});

test("het ophalen: de module haalt de klas zelf op in het Magister-tabblad, zonder verbinding met een andere pagina", () => {
  const kant = lees("content/modules/aanwezigdash.js"), app = lees("dashboard/app.js");
  assert.ok(!/onConnect|tabs\.connect|tabs\.sendMessage|tabs\.query/.test(kant + app + lees("dashboard/data.js")));
  assert.match(app, /DT\.module\("aanwezigdash"\)\.haal\(DT, \{ klas, van: van\.getTime\(\), tot: tot\.getTime\(\) \}/);
  assert.match(app, /\$\{wat\}: \$\{i\} van \$\{n\} leerlingen opgehaald/);
});

test("vorig schooljaar: dezelfde pakketten, maar een klasles is elke les met minstens vijf van de studenten van nu", async () => {
  const x = await alles(), C = x.DashCalc, [pa, pk] = x.pakketten;
  /* Alleen de eerste vijf studenten van TST1A hadden toen lessen: de andere zeven zijn later ingestroomd. */
  const toen = { ...pa, regs: pa.regs.filter((r) => r[0] < 5) };
  const gewoon = x.DashData.bouw([toen, pk], C), vorig = x.DashData.bouw([toen, pk], C, { vorig: true });
  const kl = (D) => D.klassen.find((k) => k.klas === "TST1A");
  assert.deepStrictEqual([kl(vorig).studenten, kl(vorig).met_lessen], [12, 5], "vijf van de twaalf hadden toen lessen");
  const klas = (D) => D.lesmomenten.filter((m) => m.klas === "TST1A" && m.klasles === "ja").length;
  assert.ok(klas(vorig) > klas(gewoon), "vijf van de twaalf bij elkaar is toen een klasles; in dit schooljaar pas vanaf de helft van de klas");
  assert.ok(vorig.lesmomenten.filter((m) => m.klas === "TST1A" && m.klasles === "ja").every((m) => m.ingeroosterd >= C.GROEP_MIN));
  assert.strictEqual(x.D.klassen.find((k) => k.klas === "TST1A").met_lessen, 12);
});

test("status per student: langdurig ziek of gaat stoppen telt niet mee op klasniveau, wel op het tabblad Studenten", async () => {
  const x = await alles(), C = x.DashCalc, [pa, pk] = x.pakketten;
  /* Leerling 1 (te laat en ongeoorloofd weg) gaat stoppen; leerling 0 (ziek na de eerste les) is langdurig ziek. */
  const met = { ...pa, status: { [pa.studenten[1].id]: "stopt", [pa.studenten[0].id]: "ziek", [pa.studenten[2].id]: "onzin", 999999: "ziek" } };
  const D0 = x.D, D = x.DashData.bouw([met, pk], C);
  assert.deepStrictEqual(kaal(D.studenten.filter((s) => s.status).map((s) => [s.sid, s.status])), [["TST1A#1", "ziek"], ["TST1A#2", "stopt"]], "alleen de twee bekende statussen, op het Magister-id");
  assert.deepStrictEqual(kaal(D.klassen.map((k) => [k.klas, k.studenten, k.tellen_niet_mee])), [["TST1A", 12, 2], ["TST1K", 4, 0]]);
  /* De rijen van de student blijven (Studenten, export met namen); in de tellingen van de klas staan ze niet. */
  assert.strictEqual(D.studentRijen.length, D0.studentRijen.length); assert.strictEqual(D.telRijen.length, D0.studentRijen.length - 2 * 7);
  assert.ok(!D.telRijen.some((r) => r.sid === "TST1A#1" || r.sid === "TST1A#2"));
  const eng = (d) => d.lesmomenten.find((m) => m.klas === "TST1A" && m.datum === "2025-11-17" && m.vak === "Engels");
  assert.deepStrictEqual([eng(D0).telt_mee, eng(D0).te_laat, eng(D).telt_mee, eng(D).te_laat, eng(D).klasles], [12, 1, 10, 0, "ja"]);
  const rek = (d) => d.lesmomenten.find((m) => m.klas === "TST1A" && m.datum === "2025-11-18");
  assert.deepStrictEqual([rek(D0).ongeoorloofd, rek(D).ongeoorloofd, rek(D).aanwezig], [1, 0, 10]);
  assert.ok(C.kpi(C.weken(D.lesmomenten, C.leeg({ klas: "TST1A" }))).totaal_pct > C.kpi(C.weken(D0.lesmomenten, C.leeg({ klas: "TST1A" }))).totaal_pct, "zonder de twee stijgt het klascijfer");
  assert.deepStrictEqual(kaal(D.controles.map((c) => [c.klas, c.ok])), [["TST1A", true], ["TST1K", true]], "de controle rekent met dezelfde studenten");
  /* Het tabblad Studenten rekent met alle rijen: de student staat er nog, met zijn eigen cijfers. */
  assert.strictEqual(C.studenten(D.studentRijen, C.leeg({ klas: "TST1A" })).length, N);
  /* Export: op klasniveau alleen het aantal, zonder naam; per student een kolom Status. */
  const kl = cellen(kaal(x.DashExport.klasniveau(D, C.leeg())));
  assert.ok(kl.some((c) => /^2 studenten zijn in het dashboard gemarkeerd als langdurig ziek of gaat stoppen/.test(c))); assert.ok(!kl.some((c) => GEHEIM.test(c)));
  const som = kaal(x.DashExport.perStudent(D, C.leeg({ klas: "TST1A" })))[1][1];
  assert.deepStrictEqual(som[0].slice(0, 3), ["Naam", "Stamnummer", "Status"]);
  assert.deepStrictEqual(som.slice(1).map((r) => r[2]).filter(Boolean).sort(), ["Gaat stoppen (telt niet mee op klasniveau)", "Langdurig ziek (telt niet mee op klasniveau)"]);
  /* De status wordt alleen bewaard met de klas (Lokaal bewaren), en blijft staan bij verversen. */
  const app = lees("dashboard/app.js");
  assert.match(app, /if \(this\.inst\.bewaren\) \{ try \{ await DashOpslag\.zet\(pk\.klas, pk,/); assert.match(app, /if \(oud && oud\.status\) pakket\.status = /);
  assert.ok(!/storage\.(sync|local)/.test(app), "de status staat niet in chrome.storage");
});

test("gedeelde bron: bewaarde lessen geven precies hetzelfde pakket als vers opgehaalde", async () => {
  const { pakketten: [pa] } = await alles(), m = magister(), { DtBron, LesOpslag: O } = m.bron;
  const per = { van: VAN, tot: TOT };
  const r = await DtBron.werkBij(m.DT, ["TST1A"], per, () => {}, { opslag: null });
  /* Heen en terug door het bewaarformaat, zoals het via de achtergrond (JSON) gaat. */
  const st = Object.fromEntries(r.studenten.map((x) => [x.l.id, { naam: x.l.naam, van: "2025-11-17", tot: "2025-11-28", op: 1, vol: 1, lessen: x.lessen, vervallen: x.vervallen }]));
  const terug = O.ontleed(JSON.parse(JSON.stringify(O.maak("TST1A", st, 2025))), "TST1A");
  assert.ok(Object.values(terug.studenten).some((s) => s.vervallen.length), "de vervallen les is bewaard");
  const uit = r.studenten.map((x) => ({ l: x.l, fout: null, lessen: terug.studenten[x.l.id].lessen, vervallen: terug.studenten[x.l.id].vervallen }));
  const pb = kaal(m.mod.pakket(m.DT, "TST1A", per, uit));
  for (const k of Object.keys(pa)) if (k !== "op" && k !== "opgehaald") assert.deepStrictEqual(pb[k], pa[k], `veld ${k}`);
  /* Een record van de vorige versie (zonder roostervelden) telt niet: de klas wordt dan opnieuw opgehaald. */
  assert.strictEqual(O.ontleed({ ...O.maak("TST1A", st, 2025), versie: 1 }, "TST1A"), null);
});
