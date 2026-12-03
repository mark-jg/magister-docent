/* Aanwezigheidsdashboard: de optionele opslag op deze computer (DashOpslag in dashboard/data.js). IndexedDB wordt
 * nagebootst met fake-indexeddb; chrome.storage.local met een Map. */
require("fake-indexeddb/auto");
const { test, beforeEach } = require("node:test"), assert = require("node:assert");
const { lees } = require("./hulp");

const lokaal = new Map(), sync = [];
globalThis.chrome = { storage: {
  local: { get: async (k) => (lokaal.has(k) ? { [k]: structuredClone(lokaal.get(k)) } : {}), set: async (o) => { for (const [k, v] of Object.entries(o)) lokaal.set(k, structuredClone(v)); } },
  sync: { get: async () => { sync.push("get"); return {}; }, set: async () => { sync.push("set"); } } } };
const { DashOpslag: O } = require("../dashboard/data.js");
const DAG = 864e5, T0 = Date.UTC(2026, 8, 1);
const pakket = (klas) => ({ v: 1, klas, studenten: [{ id: 1, naam: "Zebedeus Kwakkelstein", stam: "77100", totaal: null }], lessen: [], regs: [] });

beforeEach(async () => { await O.wis(); lokaal.clear(); sync.length = 0; });

test("standaard wordt er niets bewaard; de instellingen staan alleen in chrome.storage.local", async () => {
  assert.deepStrictEqual(await O.instellingen(), { bewaren: false, dagen: 30 });
  assert.deepStrictEqual(await O.bewaarInstellingen({ bewaren: true, dagen: 90 }), { bewaren: true, dagen: 90 });
  assert.deepStrictEqual([...lokaal.keys()], ["dashboard"]);
  assert.deepStrictEqual((await O.bewaarInstellingen({ dagen: 12 })).dagen, 30, "alleen 7, 30 of 90 dagen");
  assert.deepStrictEqual(sync, [], "chrome.storage.sync wordt niet aangeraakt");
  for (const f of ["dashboard/data.js", "dashboard/app.js", "dashboard/export.js", "content/modules/aanwezigdash.js"]) assert.ok(!/storage\.sync\s*\.\s*(set|get|remove)/.test(lees(f)), `${f} gebruikt chrome.storage.sync niet`);
});

test("bewaren, teruglezen en één klas verwijderen", async () => {
  await O.zet("TST1A", pakket("TST1A"), T0); await O.zet("TST1B", pakket("TST1B"), T0 + DAG);
  const alle = await O.alle();
  assert.deepStrictEqual(alle.map((r) => [r.klas, r.bewaard]), [["TST1A", T0], ["TST1B", T0 + DAG]]);
  assert.strictEqual(alle[0].pakket.studenten[0].naam, "Zebedeus Kwakkelstein");
  assert.strictEqual(O.verlooptOp(alle[0], 30), T0 + 30 * DAG);
  await O.weg("TST1A");
  assert.deepStrictEqual((await O.alle()).map((r) => r.klas), ["TST1B"]);
  await O.zet("TST1B", pakket("TST1B"), T0 + 5 * DAG);
  assert.deepStrictEqual((await O.alle()).map((r) => r.bewaard), [T0 + 5 * DAG], "verversen zet de termijn opnieuw");
});

test("na de bewaartermijn zijn de gegevens weg uit IndexedDB", async () => {
  await O.zet("OUD", pakket("OUD"), T0); await O.zet("NIEUW", pakket("NIEUW"), T0 + 20 * DAG);
  assert.strictEqual(await O.ruimOp(30, T0 + 29 * DAG), 0, "binnen de termijn blijft alles staan");
  assert.strictEqual((await O.alle()).length, 2);
  assert.strictEqual(await O.ruimOp(30, T0 + 30 * DAG), 1);
  assert.deepStrictEqual((await O.alle()).map((r) => r.klas), ["NIEUW"]);
  assert.strictEqual(await O.ruimOp(7, T0 + 28 * DAG), 1, "een kortere termijn wist eerder");
  assert.deepStrictEqual(await O.alle(), []);
});

test("onderhoud (ook vanuit de achtergrond): volgt de gekozen termijn, en wist alles als bewaren uit staat", async () => {
  await O.bewaarInstellingen({ bewaren: true, dagen: 7 });
  await O.zet("TST1A", pakket("TST1A"), T0); await O.zet("TST1B", pakket("TST1B"), T0 + 6 * DAG);
  assert.strictEqual(await O.onderhoud(T0 + 8 * DAG), 1);
  assert.deepStrictEqual((await O.alle()).map((r) => r.klas), ["TST1B"]);
  await O.bewaarInstellingen({ bewaren: false });
  assert.strictEqual(await O.onderhoud(T0 + 8 * DAG), 1, "staat bewaren uit, dan hoort er niets te staan");
  assert.deepStrictEqual(await O.alle(), []);
  const bg = lees("background.js");
  assert.match(bg, /importScripts\("content\/defaults\.js", "dashboard\/data\.js"\)/); assert.match(bg, /DashOpslag\.onderhoud\(\)/);
});

test("Alle gegevens wissen maakt de opslag leeg", async () => {
  for (const k of ["A1", "B1", "C1"]) await O.zet(k, pakket(k), T0);
  assert.strictEqual((await O.alle()).length, 3);
  await O.wis();
  assert.deepStrictEqual(await O.alle(), []);
  const dbs = await globalThis.indexedDB.databases();
  assert.ok(!dbs.some((d) => d.name === O.DB) || (await O.alle()).length === 0);
  await O.wis();   // twee keer wissen mag
});

test("de pagina in Magister bewaart via de achtergrond: alleen de bekende bewerkingen, in de opslag van de extensie", async () => {
  /* In de achtergrond (en hier) gaat het rechtstreeks; voerUit is wat het bericht "dashOpslag" aanroept. */
  await O.voerUit("zet", ["TST1A", pakket("TST1A"), T0]);
  assert.deepStrictEqual((await O.voerUit("alle")).map((r) => r.klas), ["TST1A"]);
  await O.voerUit("weg", ["TST1A"]); assert.strictEqual((await O.alle()).length, 0);
  assert.deepStrictEqual(O.OPS, ["alle", "zet", "weg", "wis", "ruimOp", "onderhoud"]);
  for (const op of ["instellingen", "bewaarInstellingen", "voerUit", "constructor", "__proto__", "toString"]) await assert.rejects(() => O.voerUit(op, []), /onbekende bewerking/);
  /* Met een document (een content-script in Magister) gaat elke bewerking als bericht naar de achtergrond. */
  const vm = require("node:vm"), berichten = [];
  const ctx = vm.createContext({ document: {}, chrome: { runtime: { sendMessage: async (m) => { berichten.push(m); return m.op === "alle" ? { ok: true, r: [{ klas: "X" }] } : { ok: false, fout: "mislukt" }; } }, storage: globalThis.chrome.storage } });
  vm.runInContext(lees("dashboard/data.js") + "\n;globalThis.uit = DashOpslag;", ctx);
  assert.strictEqual((await ctx.uit.alle())[0].klas, "X");
  await assert.rejects(() => ctx.uit.zet("TST1A", { klas: "TST1A" }, 5), /mislukt/);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(berichten)), [{ type: "dashOpslag", op: "alle", args: [] }, { type: "dashOpslag", op: "zet", args: ["TST1A", { klas: "TST1A" }, 5] }]);
  assert.match(lees("background.js"), /case "dashOpslag":[\s\S]{0,200}DashOpslag\.voerUit\(msg\.op,[\s\S]{0,300}return true;/);
  assert.ok(!/indexedDB/.test(lees("dashboard/app.js") + lees("content/modules/aanwezigdash.js")), "de pagina zelf raakt IndexedDB (van magister.net) niet aan");
});
