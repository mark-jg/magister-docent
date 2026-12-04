/* De gedeelde kern van alles met aanwezigheid (content/modules/aanwezig-kern.js): één afronding en één norm,
 * dezelfde periodes, en de klassen en leerlingen uit Magister. */
const { test } = require("node:test"), assert = require("node:assert");
const { laad, kaal } = require("./hulp");

const kern = (DT = {}) => laad("content/modules/aanwezig-kern.js", { DT }, ["DtAanwezig", "vzStats"]).uit;
const A = kern().DtAanwezig;

test("pct: hele procenten, standaard afgerond; 100% alleen als er niets is gemist", () => {
  assert.strictEqual(A.pct(8, 10), 80);
  assert.strictEqual(A.pct(199, 250), 80, "79,6 wordt 80");
  assert.strictEqual(A.pct(197, 250), 79, "78,8 wordt 79");
  assert.strictEqual(A.pct(199, 200), 99, "99,5 zou 100 worden, maar er is een les gemist");
  assert.strictEqual(A.pct(200, 200), 100);
  assert.strictEqual(A.pct(0, 10), 0);
  assert.strictEqual(A.pct(0, 0), 100, "geen lessen: niets gemist");
  assert.strictEqual(A.pct(0, 0, null), null, "of wat de aanroeper als leeg kiest");
});

test("pct met AFRONDEN 'omlaag': 79,6 blijft 79, en hele uitkomsten kloppen ondanks rekenruis", () => {
  const B = kern().DtAanwezig; B.AFRONDEN = "omlaag";
  assert.strictEqual(B.pct(199, 250), 79);
  assert.strictEqual(B.pct(8, 10), 80);
  assert.strictEqual(B.pct(29, 100), 29);
  assert.strictEqual(B.pct(57, 100), 57);
  assert.strictEqual(B.pct(199, 200), 99);
});

test("onder de norm en de kleurband gaan uit van het getal dat je ziet", () => {
  assert.strictEqual(A.NORM, 80);
  assert.strictEqual(A.onderNorm(79), true);
  assert.strictEqual(A.onderNorm(80), false);
  assert.strictEqual(A.onderNorm(null), false, "zonder lessen zit niemand onder de norm");
  assert.strictEqual(A.onderNorm(84, 85), true);
  assert.deepStrictEqual([69, 70, 79, 80, 89, 90, 100].map((p) => A.band(p)), [0, 1, 1, 2, 2, 3, 3]);
  assert.deepStrictEqual([74, 75, 84, 85, 94, 95].map((p) => A.band(p, 85)), [0, 1, 1, 2, 2, 3]);
  assert.strictEqual(A.kleur(60), A.KLEUREN[0]);
  assert.strictEqual(A.kleur(95), A.KLEUREN[3]);
});

test("vzStats gebruikt dezelfde afronding: het percentage van een leerling is DtAanwezig.pct", () => {
  const { vzStats, DtAanwezig } = kern({ lijst: (r) => r });
  const les = (d, u) => ({ id: `${d}-${u}`, start: new Date(2026, 8, d, 8 + u).toISOString(), einde: new Date(2026, 8, d, 9 + u).toISOString(), lesuurVan: u + 1, vakken: [{ omschrijving: "Nederlands" }] });
  const rooster = []; for (let d = 1; d <= 25; d++) for (let u = 0; u < 8; u++) rooster.push(les(d, u));
  const T = vzStats([], rooster, new Date(2026, 8, 1), new Date(2026, 8, 30)).totaal;
  assert.strictEqual(T.pct, DtAanwezig.pct(T.telt - T.afwezig, T.telt));
  assert.strictEqual(T.pct, 100);
});

test("datums: schooljaar begint op 1 augustus, de week op maandag, weeknummers volgens ISO", () => {
  assert.strictEqual(A.ymd(A.schooljaar(new Date(2026, 11, 3))), "2026-08-01");
  assert.strictEqual(A.ymd(A.schooljaar(new Date(2027, 6, 31))), "2026-08-01");
  assert.strictEqual(A.ymd(A.schooljaar(new Date(2027, 7, 1))), "2027-08-01");
  assert.strictEqual(A.ymd(A.maandag(new Date(2026, 11, 3, 15, 30))), "2026-11-30");
  assert.strictEqual(A.ymd(A.maandag(new Date(2026, 11, 6))), "2026-11-30", "zondag hoort bij de week ervoor");
  assert.strictEqual(A.maandag(new Date(2026, 11, 3, 15, 30)).getHours(), 0);
  assert.deepStrictEqual(kaal(A.isoWeek(new Date(2027, 0, 1))), { y: 2026, w: 53 });
  assert.deepStrictEqual(kaal(A.isoWeek(new Date(2026, 11, 3))), { y: 2026, w: 49 });
});

test("periodes: vaste keuzes en daarna de eigen periodes, die niet voorbij vandaag lopen", () => {
  const nu = new Date(2026, 11, 3, 12);
  const DT = { periodes: () => [{ id: "a", naam: "Periode 2", begin: new Date(2026, 10, 9), einde: new Date(2027, 0, 29) }, { id: "b", naam: "Periode 1", begin: new Date(2026, 7, 24), einde: new Date(2026, 10, 6) }], periodeLabel: () => "9 nov – 29 jan" };
  const p = A.periodes(DT, nu);
  assert.deepStrictEqual(kaal(p.map((x) => x.key)), ["jaar", "vorig", "8w", "4w", "1w", "p:a", "p:b"]);
  assert.strictEqual(p[0].naam, "Dit schooljaar (2026–2027)");
  assert.strictEqual(A.ymd(p[1].van), "2025-08-01"); assert.strictEqual(A.ymd(p[1].tot), "2026-07-31");
  assert.strictEqual(A.ymd(p[3].van), "2026-11-05");
  assert.strictEqual(p[5].kort, "Periode 2"); assert.strictEqual(p[5].naam, "Periode 2 (9 nov – 29 jan)");
  assert.strictEqual(+p[5].tot, +nu, "een lopende periode stopt bij nu");
  assert.strictEqual(A.ymd(p[6].tot), "2026-11-06", "een afgelopen periode houdt haar einde");
  assert.deepStrictEqual(kaal(A.periodes({}, nu).map((x) => x.key)), ["jaar", "vorig", "8w", "4w", "1w"], "zonder eigen periodes");
});

test("klassen: de lijst van het leerlingenoverzicht, gesorteerd; leeg dan alleen je eigen klassen", async () => {
  const urls = [];
  const maak = (antwoorden) => ({ api: async (u) => { urls.push(u); return antwoorden.shift(); } });
  const vol = { status: 200, json: { klassen: [{ naam: "MV10A", aantal: 21 }, { naam: "MV2B", aantal: 18 }, { naam: "" }, null] } };

  let r = await A.klassen(maak([vol]), { peil: "2026-12-03" });
  assert.deepStrictEqual(kaal(r), { klassen: [{ naam: "MV2B", aantal: 18 }, { naam: "MV10A", aantal: 21 }], status: 200 });
  assert.deepStrictEqual(urls, ["/api/leerlingen/zoeken/filters?q=**&peildatum=2026-12-03"]);

  urls.length = 0;
  r = await A.klassen(maak([{ status: 200, json: { klassen: [] } }, vol]), { peil: "2026-12-03" });
  assert.strictEqual(r.klassen.length, 2);
  assert.ok(urls[1].includes("&rol=Docent"), "tweede poging met rol docent");

  urls.length = 0;
  r = await A.klassen(maak([vol]), { peil: "2026-12-03", eigen: true });
  assert.strictEqual(urls.length, 1); assert.ok(urls[0].includes("&rol=Docent"));

  r = await A.klassen(maak([{ status: 403, json: null }, { status: 403, json: null }]), { peil: "2026-12-03" });
  assert.deepStrictEqual(kaal(r), { klassen: [], status: 403 });
});

test("zoekKlas en leerling: de leerlingen van een klas, met de velden die je vraagt", async () => {
  let url;
  const DT = { apiRetry: async (u) => { url = u; return { status: 200, json: { items: [{ id: 7, code: 123456, roepnaam: "Sam", tussenvoegsel: "de", achternaam: "Vries" }] } }; } };
  const r = await A.zoekKlas(DT, "MV 2B", { peil: "2026-12-03" });
  assert.strictEqual(url, "/api/leerlingen/zoeken?q=**&top=300&skip=0&peildatum=2026-12-03&klassen=MV%202B&velden=stamnummer&velden=naam");
  assert.deepStrictEqual(kaal(A.leerling(r.items[0], "MV 2B")), { id: 7, naam: "Sam de Vries", achternaam: "Vries", stam: "123456", klas: "MV 2B" });

  const eigen = await A.zoekKlas(DT, "X", { api: async (u) => { url = u; return { status: 429, json: null }; }, peil: "2026-12-03", velden: ["stamnummer", "emailadres"] });
  assert.ok(url.endsWith("&velden=stamnummer&velden=emailadres"));
  assert.deepStrictEqual(kaal(eigen), { items: null, status: 429 }, "mislukt is null, niet een lege klas");
});

test("samen: hooguit n tegelijk, alles komt aan de beurt, en door() stopt het werk", async () => {
  let bezig = 0, piek = 0; const gedaan = [];
  await A.samen([1, 2, 3, 4, 5], async (x) => { bezig++; piek = Math.max(piek, bezig); await new Promise((r) => setTimeout(r, 5)); gedaan.push(x); bezig--; });
  assert.strictEqual(piek, 2);
  assert.deepStrictEqual(gedaan.slice().sort(), [1, 2, 3, 4, 5]);

  const kort = [];
  await A.samen([1, 2, 3, 4, 5, 6], async (x) => { kort.push(x); }, { n: 1, door: () => kort.length < 2 });
  assert.deepStrictEqual(kort, [1, 2]);
});

test("plannen van aanpak: het aantal en de eerstvolgende evaluatie die nog open staat", async () => {
  const plan = (...ev) => ({ evaluaties: ev });
  assert.deepStrictEqual(kaal(A.pvaStand(undefined)), { aantal: 0, evaluatie: "", verlopen: false, tekst: "" });
  assert.deepStrictEqual(kaal(A.pvaStand([plan({ datum: "2026-11-01", op: "2026-11-02" })], "2026-12-03")), { aantal: 1, evaluatie: "", verlopen: false, tekst: "1 plan, afgerond" });
  assert.deepStrictEqual(kaal(A.pvaStand([plan({ datum: "2026-12-20" }), plan({ datum: "2026-11-25" })], "2026-12-03")),
    { aantal: 2, evaluatie: "2026-11-25", verlopen: true, tekst: "evaluatie verlopen 25-11-2026" });
  assert.strictEqual(A.pvaStand([plan({ datum: "2026-12-20" })], "2026-12-03").tekst, "evaluatie 20-12-2026");

  /* pvaVan leest alleen de sleutels van de gevraagde leerlingen. */
  let gevraagd;
  const chrome = { storage: { local: { get: async (k) => { gevraagd = k; return { "pva:7": [plan({ datum: "2026-12-20" })], "pva:8": [] }; } } } };
  const B = laad("content/modules/aanwezig-kern.js", { DT: {}, chrome }, ["DtAanwezig"]).uit.DtAanwezig;
  const m = await B.pvaVan([7, 8, 8, null, ""], "2026-12-03");
  assert.deepStrictEqual(kaal(gevraagd), ["pva:7", "pva:8"]);
  assert.deepStrictEqual([...m.keys()], ["7"], "alleen wie een plan heeft");
  assert.strictEqual(m.get("7").evaluatie, "2026-12-20");
  assert.strictEqual((await B.pvaVan([])).size, 0);
});
