/* LesOpslag (content/modules/lesopslag.js): lessen per klas bewaren in de gedeelde map, en Lesregistraties dat
 * daarna alleen de laatste weken bijwerkt. De map is nagebootst; er is geen schijf of browser nodig. */
const { test } = require("node:test"), assert = require("node:assert");
const { laad, metRegister, kaal } = require("./hulp");

/* Een map zoals de File System Access API die geeft, in het geheugen. */
function nepMap(naam = "Gedeeld") {
  const mappen = {}, bestanden = {};
  const nietGevonden = () => Object.assign(new Error("niet gevonden"), { name: "NotFoundError" });
  return { name: naam, mappen, bestanden,
    async getDirectoryHandle(n, o = {}) { if (!mappen[n]) { if (!o.create) throw nietGevonden(); mappen[n] = nepMap(n); } return mappen[n]; },
    async getFileHandle(n, o = {}) {
      if (!(n in bestanden)) { if (!o.create) throw nietGevonden(); bestanden[n] = ""; }
      return { getFile: async () => ({ text: async () => bestanden[n] }), createWritable: async () => ({ write: async (t) => { bestanden[n] = t; }, close: async () => {} }) };
    } };
}

const api = { urls: [], faal: false };
const taken = [];
const { DT, modules } = metRegister({ isTop: true, module: (id) => (modules[id] ||= { id }), periodes: () => [], taak: (id, t) => { taken.push(t && { ...t }); }, apiRetry: async (url) => {
  api.urls.push(url);
  if (/\/zoeken\?/.test(url)) return { status: 200, json: { items: [{ id: 1, roepnaam: "Ada", achternaam: "Berg", code: "100" }, { id: 2, roepnaam: "Bo", achternaam: "Dijk", code: "101" }] } };
  if (api.faal) return { status: api.faal === true ? 500 : /verantwoordingen/.test(url) ? api.faal : 200, json: { items: [] } };
  const [, id] = /leerlingen\/(\d+)\//.exec(url), [, van] = /begin=([\d-]+)/.exec(url), [, tot] = /einde=([\d-]+)/.exec(url);
  if (/verantwoordingen/.test(url)) return { status: 200, json: { items: [] } };
  /* Elke werkdag in het bereik één les om 9 uur. */
  const items = [];
  for (let d = new Date(`${van}T09:00:00`); d <= new Date(`${tot}T23:00:00`); d.setDate(d.getDate() + 1)) if (d.getDay() % 6) items.push({ id: `${id}-${d.getTime() / 36e5}`, start: d.toISOString(), einde: new Date(d.getTime() + 36e5).toISOString(), vakken: [{ naam: "Engels" }], onderwijstijd: 1 });
  return { status: 200, json: { items } };
} });
const ctx = laad(["content/modules/aanwezig-kern.js", "content/modules/verzuiminzicht.js", "content/modules/aanwezig-lesmomenten.js", "content/modules/lesopslag.js", "content/modules/bron.js", "content/modules/lesreg.js", "content/modules/opleidingen-reken.js", "content/modules/opleidingen-gegevens.js"], { DT, window: {}, document: {}, location: { host: "school.magister.net" } }, ["LesOpslag", "DtBron", "OplReken"]);
const opl = modules.opleidingen;
const O = ctx.uit.LesOpslag, B = ctx.uit.DtBron, lesreg = modules.lesreg;

test("lessen inpakken en uitpakken: Magisters reden staat achteraan en een rij zonder reden blijft zoals ze was", () => {
  const m = { vakcode: "ENG", vaknaam: "Engels", docent: "JAN", docentnaam: "J. Jansen", lokaal: "1.01", lesuur: "2", type: "les", zonderCode: false };
  const les = (dag, cat, reden, metM) => ({ id: dag, begin: new Date(2026, 10, dag, 9), einde: new Date(2026, 10, dag, 9, 50), vak: "Engels", docent: "J. Jansen", cat, regs: "", reden, ...(metM ? { m } : {}) });
  const tekst = [], rijen = O.pak([les(2, "OK", ""), les(3, "ZK", "Dokter / Medisch specialist"), les(4, "TL", "Verslapen", true), les(5, "OK", "", true)], tekst);
  assert.deepStrictEqual(kaal(rijen.map((r) => r.length)), [7, 8, 16, 15]);
  const terug = O.uitpak(JSON.parse(JSON.stringify(rijen)), tekst);
  assert.deepStrictEqual(terug.map((l) => [l.cat, l.reden, !!l.m]), [["OK", "", false], ["ZK", "Dokter / Medisch specialist", false], ["TL", "Verslapen", true], ["OK", "", true]]);
});

test("lessen inpakken en uitpakken: gelijke teksten staan één keer in het bestand", () => {
  const les = (dag, vak, cat) => ({ id: dag, begin: new Date(2026, 10, dag, 9), einde: new Date(2026, 10, dag, 9, 50), vak, docent: "J. Jansen", cat, regs: cat === "OK" ? "" : "te laat (ongeoorloofd)" });
  const tekst = [], rijen = O.pak([les(2, "Engels", "OK"), les(3, "Engels", "TL"), les(4, "Rekenen", "OK")], tekst);
  assert.deepStrictEqual(kaal(tekst), ["Engels", "J. Jansen", "OK", "", "TL", "te laat (ongeoorloofd)", "Rekenen"]);
  const terug = O.uitpak(JSON.parse(JSON.stringify(rijen)), tekst);
  assert.deepStrictEqual(terug.map((l) => [l.id, l.begin.getTime(), l.einde.getTime(), l.vak, l.docent, l.cat, l.regs]),
    [2, 3, 4].map((d, i) => [d, new Date(2026, 10, d, 9).getTime(), new Date(2026, 10, d, 9, 50).getTime(), i < 2 ? "Engels" : "Rekenen", "J. Jansen", i === 1 ? "TL" : "OK", i === 1 ? "te laat (ongeoorloofd)" : ""]));
});

test("bijwerkplan: alleen de laatste weken, niets als de opslag het dekt, alles als ze te laat begint", () => {
  const nu = new Date(2026, 10, 24, 12), st = { van: "2026-09-01", tot: "2026-11-17", op: nu - 864e5 };
  const p = (s, van, tot = nu) => { const r = O.plan(s, van, tot, nu); return [r.begin && O.ymd(r.begin), r.vol]; };
  assert.deepStrictEqual(p(null, new Date(2026, 9, 1)), ["2026-10-01", true], "nog niets bewaard");
  assert.deepStrictEqual(p(st, new Date(2026, 9, 1)), ["2026-11-02", false], "vanaf de maandag twee weken vóór de vorige keer");
  assert.deepStrictEqual(p(st, new Date(2026, 8, 1), new Date(2026, 9, 16)), [null, false], "een afgelopen periode: uit de map");
  assert.deepStrictEqual(p({ ...st, op: nu - 60e3 }, new Date(2026, 9, 1)), [null, false], "net bijgewerkt");
  const r = O.plan({ ...st, op: nu - 60e3 }, new Date(2026, 9, 1), nu, nu, true);
  assert.deepStrictEqual([O.ymd(r.begin), r.vol], ["2026-11-02", false], "Aanvullen: ook als dat net nog is gedaan");
  assert.deepStrictEqual(p(st, new Date(2026, 7, 20)), ["2026-08-20", true], "de periode begint vóór wat er bewaard is");
  assert.deepStrictEqual(p({ ...st, van: "2026-11-10" }, new Date(2026, 10, 12)), ["2026-11-10", true], "een korte opslag wordt in haar geheel vervangen");
});

test("Lesregistraties met een map: de eerste keer alles, daarna alleen de laatste weken, en bij een storing de vorige stand", async () => {
  const map = nepMap(), nu = new Date(), van = new Date(nu.getFullYear(), nu.getMonth(), nu.getDate() - 56), per = { key: "8w", naam: "Laatste 8 weken", van, tot: nu };
  /* Het schooljaar begint 1 augustus: in augustus en september valt 8 weken terug ervoor, dan is er niets te testen. */
  if (van < new Date(O.sjJaar(nu), 7, 1)) return;
  const begins = () => api.urls.filter((u) => /afspraken/.test(u)).map((u) => /begin=([\d-]+)/.exec(u)[1]);
  const eerste = await lesreg.ophalen(DT, ["MIP1A"], per, () => {}, { map });
  assert.deepStrictEqual(kaal(eerste.bron), { ...kaal(eerste.bron), map: "Gedeeld", uit: 0, deels: 0, geheel: 2, oud: 0, fout: null });
  assert.deepStrictEqual(begins(), [O.ymd(van), O.ymd(van)]);
  const naam = Object.keys(map.mappen.lesregistraties.bestanden)[0], bestand = JSON.parse(map.mappen.lesregistraties.bestanden[naam]);
  assert.strictEqual(naam, `school.magister.net-MIP1A-${O.sjJaar(nu)}.json`);
  assert.deepStrictEqual(Object.keys(bestand.studenten), ["1", "2"]); assert.strictEqual(bestand.studenten[1].van, O.ymd(van));
  const n = eerste.studenten[0].lessen.length; assert.ok(n > 30, "ongeveer veertig werkdagen");

  /* Meteen nog eens: alles is vers, er gaat alleen de klassenlijst naar Magister. */
  api.urls.length = 0;
  const meteen = await lesreg.ophalen(DT, ["MIP1A"], per, () => {}, { map });
  assert.strictEqual(meteen.bron.uit, 2); assert.strictEqual(api.urls.length, 1); assert.strictEqual(meteen.studenten[0].lessen.length, n);

  /* Een week later (de opslag is een week oud): alleen vanaf twee weken vóór de vorige keer. */
  for (const st of Object.values(bestand.studenten)) { st.op -= 7 * 864e5; st.tot = O.ymd(new Date(nu.getFullYear(), nu.getMonth(), nu.getDate() - 7)); }
  map.mappen.lesregistraties.bestanden[naam] = JSON.stringify(bestand); api.urls.length = 0;
  const later = await lesreg.ophalen(DT, ["MIP1A"], per, () => {}, { map });
  assert.strictEqual(later.bron.deels, 2);
  const grens = new Date(nu.getFullYear(), nu.getMonth(), nu.getDate() - 21); grens.setDate(grens.getDate() - ((grens.getDay() + 6) % 7));
  assert.deepStrictEqual(begins(), [O.ymd(grens), O.ymd(grens)]);
  assert.strictEqual(later.studenten[0].lessen.length, n, "samengevoegd zonder dubbele of ontbrekende lessen");
  assert.strictEqual(JSON.parse(map.mappen.lesregistraties.bestanden[naam]).studenten[1].tot, O.ymd(nu));

  /* De datums voor de samenvatting: net aangevuld, maar de volledige controle is die van de eerste keer. */
  assert.ok(Date.now() - later.bron.aangevuld < 5000); assert.strictEqual(later.bron.volledig, bestand.studenten[1].vol); assert.ok(bestand.studenten[1].vol > 0);

  /* Aanvullen (vers) haalt de laatste weken ook op als dat net is gedaan; volledig controleren haalt alles opnieuw. */
  api.urls.length = 0;
  const aangevuld = await lesreg.ophalen(DT, ["MIP1A"], per, () => {}, { map, vers: true });
  assert.strictEqual(aangevuld.bron.deels, 2); assert.strictEqual(aangevuld.bron.volledig, bestand.studenten[1].vol);
  api.urls.length = 0;
  const controle = await lesreg.ophalen(DT, ["MIP1A"], per, () => {}, { map, vol: true });
  assert.strictEqual(controle.bron.geheel, 2); assert.deepStrictEqual(begins(), [O.ymd(van), O.ymd(van)]);
  assert.ok(controle.bron.volledig > bestand.studenten[1].vol, "de datum van de volledige controle schuift op");
  assert.strictEqual(controle.studenten[0].lessen.length, n);

  /* Magister doet het niet: de vorige stand blijft staan, ook bij een volledige controle. */
  api.faal = true;
  for (const vol of [false, true]) {
    map.mappen.lesregistraties.bestanden[naam] = JSON.stringify(bestand);
    const storing = await lesreg.ophalen(DT, ["MIP1A"], per, () => {}, { map, vol });
    assert.strictEqual(storing.bron.oud, 2); assert.strictEqual(storing.studenten[0].lessen.length > 20, true); assert.strictEqual(storing.studenten[0].fout, null);
    assert.strictEqual(JSON.parse(map.mappen.lesregistraties.bestanden[naam]).studenten[1].tot, bestand.studenten[1].tot, "het bestand blijft zoals het was");
  }
  const leeg = await lesreg.ophalen(DT, ["MIP1A"], per, () => {}, { map: nepMap() });
  assert.strictEqual(leeg.studenten[0].fout, 500, "zonder vorige stand: een fout bij de student");
  api.faal = false;

  /* Zonder map werkt het zoals voorheen. */
  api.urls.length = 0;
  const zonder = await lesreg.ophalen(DT, ["MIP1A"], per, () => {});
  assert.strictEqual(zonder.bron.map, null); assert.deepStrictEqual(begins(), [O.ymd(van), O.ymd(van)]); assert.strictEqual(zonder.studenten[0].lessen.length, n);
});

test("een ronde loopt door zonder pagina: de stand staat in het hoofdmenu en het resultaat wacht tot je kijkt", async () => {
  const nu = new Date(), per = { key: "1w", naam: "Laatste week", van: new Date(nu.getFullYear(), nu.getMonth(), nu.getDate() - 7), tot: nu };
  taken.length = 0; lesreg._ui = null; lesreg._data = null;
  await lesreg.ronde(DT, ["MIP1A"], per, { klasTekst: "MIP1A" });
  assert.ok(taken.some((t) => t && !t.klaar && t.deel != null && /^student \d van 2$/.test(t.tekst)), "voortgang in het menu");
  assert.strictEqual(taken.at(-1).klaar, true); assert.strictEqual(lesreg._ongezien, true);
  assert.strictEqual(lesreg._data.studenten.length, 2); assert.strictEqual(lesreg._data.klasTekst, "MIP1A");

  /* Met de pagina open: de pagina krijgt het resultaat en de melding verdwijnt uit het menu. */
  let klaar = 0; taken.length = 0; lesreg._ui = { voortgang() {}, klaar: () => { klaar++; }, fout() {} };
  await lesreg.ronde(DT, ["MIP1A"], per, {});
  assert.strictEqual(klaar, 1); assert.strictEqual(taken.at(-1), null);

  /* Stoppen via het kruisje in het menu. */
  let fout = ""; taken.length = 0; lesreg._ui = { voortgang() { taken.find((t) => t?.stop)?.stop(); }, klaar() {}, fout: (t) => { fout = t; } };
  await lesreg.ronde(DT, ["MIP1A"], per, {});
  assert.match(fout, /^Gestopt/); assert.strictEqual(lesreg._ronde.bezig, false);
  lesreg._ui = null;
});

/* ---------- de gedeelde bron (content/modules/bron.js) met de opslag in de extensie (content/bron-opslag.js) ---------- */
require("fake-indexeddb/auto");
const { BronOpslag } = laad("content/bron-opslag.js", { indexedDB: globalThis.indexedDB }, ["BronOpslag"]).uit;
/* De plek zoals DtBron.plek() die geeft, maar rechtstreeks op de opslag in plaats van via een bericht. */
const HOST = "school.magister.net";
const plek = () => ({ naam: "extensie",
  lees: async (klas, sj = O.sjJaar()) => O.ontleed(await BronOpslag.voerUit("lees", [klas, sj], HOST), klas),
  schrijf: async (klas, st, sj = O.sjJaar()) => { await BronOpslag.voerUit("schrijf", [kaal(O.maak(klas, st, sj))], HOST); } });

test("gedeelde bron: bewaart in de extensie, werkt daarna alleen de laatste weken bij, en zet een kopie in de map", async () => {
  await BronOpslag.wis();
  const nu = new Date(), van = new Date(nu.getFullYear(), nu.getMonth(), nu.getDate() - 56), per = { key: "8w", naam: "Laatste 8 weken", van, tot: nu };
  if (van < new Date(O.sjJaar(nu), 7, 1)) return;   // rond de zomer valt de periode vóór het schooljaar: dan wordt er niets bewaard
  api.urls.length = 0;
  const begins = () => api.urls.filter((u) => /afspraken/.test(u)).map((u) => /begin=([\d-]+)/.exec(u)[1]);
  const eerste = await B.werkBij(DT, ["MIP1A"], per, () => {}, { opslag: plek() });
  assert.strictEqual(eerste.bron.bewaard, "extensie"); assert.strictEqual(eerste.bron.map, null); assert.strictEqual(eerste.bron.geheel, 2);
  assert.deepStrictEqual(kaal(await BronOpslag.lijst(HOST)), [{ klas: "MIP1A", sj: O.sjJaar(nu), op: (await BronOpslag.lijst(HOST))[0].op, studenten: 2 }]);
  /* Meteen daarna: alles komt uit de opslag, zonder aanvraag per student. */
  api.urls.length = 0;
  const meteen = await B.werkBij(DT, ["MIP1A"], per, () => {}, { opslag: plek() });
  assert.strictEqual(meteen.bron.uit, 2); assert.deepStrictEqual(begins(), []);
  assert.deepStrictEqual(kaal(meteen.studenten.map((s) => s.lessen.length)), kaal(eerste.studenten.map((s) => s.lessen.length)));
  /* Aanvullen met een map erbij: alleen de laatste weken, en de map krijgt een kopie. */
  const map = nepMap(); api.urls.length = 0;
  const aangevuld = await B.werkBij(DT, ["MIP1A"], per, () => {}, { opslag: plek(), map, vers: true });
  assert.strictEqual(aangevuld.bron.deels, 2); assert.strictEqual(aangevuld.bron.map, "Gedeeld"); assert.strictEqual(aangevuld.bron.mapFout, null);
  assert.ok(begins().every((b) => b > O.ymd(van)), "niet opnieuw vanaf het begin");
  assert.strictEqual(Object.keys(map.mappen.lesregistraties.bestanden).length, 1, "de kopie staat in de map");
  /* Een andere school krijgt niets te zien, en schrijven voor een andere school wordt geweigerd. */
  assert.strictEqual(await BronOpslag.voerUit("lees", ["MIP1A", O.sjJaar(nu)], "anders.magister.net"), null);
  await assert.rejects(BronOpslag.voerUit("schrijf", [kaal(O.maak("MIP1A", {}))], "anders.magister.net"), /andere school/);
  await assert.rejects(BronOpslag.voerUit("ruimOp", [], HOST), /onbekende bewerking/);
});

test("gedeelde bron: een klas die alleen in de map staat wordt één keer overgenomen; de kopie mag mislukken", async () => {
  await BronOpslag.wis();
  const nu = new Date(), van = new Date(nu.getFullYear(), nu.getMonth(), nu.getDate() - 56), per = { key: "8w", naam: "Laatste 8 weken", van, tot: nu };
  if (van < new Date(O.sjJaar(nu), 7, 1)) return;
  const map = nepMap();
  await B.werkBij(DT, ["MIP1A"], per, () => {}, { opslag: null, map });   // zoals vóór deze opslag: alleen de map
  assert.strictEqual((await BronOpslag.lijst(HOST)).length, 0);
  api.urls.length = 0;
  const over = await B.werkBij(DT, ["MIP1A"], per, () => {}, { opslag: plek(), map });
  assert.strictEqual(over.bron.overgenomen, 1); assert.strictEqual(over.bron.uit, 2, "niets opnieuw opgehaald");
  assert.strictEqual(api.urls.filter((u) => /afspraken/.test(u)).length, 0);
  assert.strictEqual((await BronOpslag.lijst(HOST))[0].studenten, 2, "de klas staat nu in de extensie");
  const weer = await B.werkBij(DT, ["MIP1A"], per, () => {}, { opslag: plek(), map });
  assert.strictEqual(weer.bron.overgenomen, 0);
  /* De map is onbereikbaar: de ronde slaagt en de extensie houdt de gegevens. */
  const stuk = { name: "Stuk", getDirectoryHandle: async () => { throw new Error("geen toegang"); } };
  const zonder = await B.werkBij(DT, ["MIP1A"], per, () => {}, { opslag: plek(), map: stuk, vers: true });
  assert.strictEqual(zonder.bron.fout, null); assert.match(zonder.bron.mapFout, /geen toegang/); assert.strictEqual(zonder.bron.deels, 2);
  /* Opruimen: alleen wat ruim een jaar niet is bijgewerkt. */
  assert.strictEqual(await BronOpslag.ruimOp(Date.now() + 30 * 864e5), 0);
  assert.strictEqual(await BronOpslag.ruimOp(Date.now() + BronOpslag.OUD + 864e5), 1);
});

test("gedeelde bron: een vorig schooljaar wordt per student één keer in zijn geheel opgehaald en daarna uit de opslag gelezen", async () => {
  await BronOpslag.wis();
  const nu = new Date(), sj = O.sjJaar(nu), per = { van: new Date(sj - 1, 8, 1), tot: new Date(sj - 1, 10, 30, 23, 59, 59) };   // september t/m november van vorig schooljaar
  const begins = () => api.urls.filter((u) => /afspraken\?/.test(u)).map((u) => [/begin=([\d-]+)/.exec(u)[1], /einde=([\d-]+)/.exec(u)[1]]);
  api.urls.length = 0;
  const eerste = await B.werkBij(DT, ["MIP1A"], per, () => {}, { opslag: plek(), map: nepMap() });
  assert.strictEqual(eerste.bron.bewaard, "extensie"); assert.strictEqual(eerste.bron.geheel, 2); assert.strictEqual(eerste.bron.map, null, "geen kopie in de map");
  assert.deepStrictEqual(begins(), [[`${sj - 1}-08-01`, `${sj}-07-31`], [`${sj - 1}-08-01`, `${sj}-07-31`]], "het hele schooljaar, niet alleen de gevraagde maanden");
  assert.deepStrictEqual(kaal((await BronOpslag.lijst(HOST)).map((x) => [x.klas, x.sj, x.studenten])), [["MIP1A", sj - 1, 2]], "bewaard onder het vorige schooljaar");
  assert.ok(eerste.studenten[0].lessen.length > 40 && eerste.studenten[0].lessen.every((l) => l.begin >= per.van && l.einde <= per.tot), "alleen de lessen van de gevraagde periode komen terug");
  /* Daarna, ook voor een andere periode in dat schooljaar: niets meer uit Magister. */
  api.urls.length = 0;
  const weer = await B.werkBij(DT, ["MIP1A"], { van: new Date(sj - 1, 7, 1), tot: new Date(sj, 6, 31, 23, 59, 59) }, () => {}, { opslag: plek(), vers: true });
  assert.strictEqual(weer.bron.uit, 2); assert.deepStrictEqual(begins(), []);
  assert.ok(weer.studenten[0].lessen.length > eerste.studenten[0].lessen.length);
  /* Het lopende schooljaar staat er los van. */
  await B.werkBij(DT, ["MIP1A"], { van: new Date(sj, 7, 1), tot: nu }, () => {}, { opslag: plek() });
  assert.deepStrictEqual(kaal((await BronOpslag.lijst(HOST)).map((x) => [x.klas, x.sj])), [["MIP1A", sj], ["MIP1A", sj - 1]]);
  /* Een periode over twee schooljaren heen wordt niet bewaard. */
  await BronOpslag.wis();
  const over = await B.werkBij(DT, ["MIP1A"], { van: new Date(sj - 2, 10, 1), tot: new Date(sj - 1, 10, 30) }, () => {}, { opslag: plek() });
  assert.strictEqual(over.bron.bewaard, null); assert.strictEqual((await BronOpslag.lijst(HOST)).length, 0);
});

test("Opleidingen leest de lessen uit de gedeelde bron: zelfde weektelling, en een bekende student alleen vanaf de grens", async () => {
  await BronOpslag.wis();
  const R = ctx.uit.OplReken, nu = new Date(), sjVan = R.sjStart(nu);
  if (nu - sjVan < 30 * 864e5) return;   // vlak na de zomer is er te weinig schooljaar om een grens in te leggen
  const ids = new Map([["1", { naam: "Ada Berg", nu: true }], ["2", { naam: "Bo Dijk", nu: true }]]);
  /* Eerste keer: het hele schooljaar, voor iedereen. */
  const eerst = { studenten: {} }, lessen1 = [];
  assert.strictEqual(await opl.lessenVanKlas(DT, "MIP1A", ids, null, "", eerst, lessen1, { sjVan, nu, opslag: plek() }), 0);
  const recht = await B.werkBij(DT, ["MIP1A"], { van: sjVan, tot: nu }, () => {}, { opslag: null });   // zonder opslag: rechtstreeks uit Magister
  assert.deepStrictEqual(kaal(eerst.studenten["1"].w), kaal(R.studentWeken(recht.studenten[0].lessen)));
  assert.strictEqual(eerst.studenten["1"].vanaf, ""); assert.strictEqual(lessen1.length, 2);
  /* Daarna: student 1 staat al in de jaaropslag en krijgt alleen de weken vanaf de grens; student 2 is nieuw. */
  const vanaf = R.maandag(new Date(nu.getTime() - 14 * 864e5)), oud = { studenten: { 1: { naam: "Ada Berg", nu: true, w: eerst.studenten["1"].w } } };
  const later = { studenten: {} }, lessen2 = [], stappen = [];
  api.urls.length = 0;
  assert.strictEqual(await opl.lessenVanKlas(DT, "MIP1A", ids, oud, vanaf, later, lessen2, { sjVan, nu, opslag: plek(), voortgang: (i, soort) => stappen.push(soort) }), 0);
  assert.strictEqual(api.urls.filter((u) => /afspraken/.test(u)).length, 0, "net bewaard: niets opnieuw opgehaald");
  assert.ok(Object.keys(later.studenten["1"].w).every((w) => w >= vanaf)); assert.strictEqual(later.studenten["1"].vanaf, vanaf);
  assert.deepStrictEqual(kaal(later.studenten["2"].w), kaal(eerst.studenten["2"].w)); assert.strictEqual(later.studenten["2"].vanaf, "");
  assert.deepStrictEqual(kaal(R.voegSamen(oud, later, vanaf).studenten["1"].w), kaal(eerst.studenten["1"].w), "samengevoegd is het weer het hele jaar");
  assert.ok(stappen.includes("student"));
  /* Magister weigert: de student blijft staan zonder nieuwe weken en telt als mislukt. */
  await BronOpslag.wis(); api.faal = true;
  const mis = { studenten: {} };
  try { assert.strictEqual(await opl.lessenVanKlas(DT, "MIP1A", ids, oud, vanaf, mis, [], { sjVan, nu, opslag: plek() }), 2); } finally { api.faal = false; }
  assert.deepStrictEqual(kaal(mis.studenten["1"]), { naam: "Ada Berg", nu: true }); assert.strictEqual(mis.geenToegang, 0, "een storing (500) is geen ontbrekend recht");
  /* Magister weigert de registraties (403): dat telt apart, als geen toegang. */
  api.faal = 403;
  try { const r = await B.werkBij(DT, ["MIP1A"], { van: sjVan, tot: nu }, () => {}, { opslag: plek() }); assert.strictEqual(r.bron.geenToegang, 2); assert.strictEqual(r.bron.mislukt, 2); assert.strictEqual(r.studenten[0].fout, 403); } finally { api.faal = false; }
  assert.strictEqual((await BronOpslag.lijst(HOST)).length, 0, "er is niets leegs bewaard");
});
