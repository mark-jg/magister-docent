/* Analytics: het niveau School › Opleiding › Leerjaar › Klas (content/modules/analytics.js) dat voor alle onderdelen
 * geldt, en het filter op de klassen van dat niveau in het dashboard (dashboard/calc.js). */
const { test } = require("node:test"), assert = require("node:assert");
const { laad, metRegister, kaal } = require("./hulp");

function omgeving(indeling = null) {
  const opslag = {}, sessie = {};
  const sj = (() => { const d = new Date(), y = d.getFullYear() - (d.getMonth() < 7 ? 1 : 0); return `${y}–${y + 1}`; })();
  if (indeling) opslag["dt-opl:school.magister.net:indeling2"] = { [sj]: indeling };
  const { DT } = metRegister({ isTop: true, actief: () => true, observe: () => () => {} });
  const ctx = laad(["content/modules/opleidingen-reken.js", "content/modules/analytics.js"], { DT, document: { querySelectorAll: () => [] }, location: { host: "school.magister.net" },
    chrome: { storage: { local: { get: async (k) => ({ [k]: opslag[k] }) } } }, sessionStorage: { getItem: (k) => sessie[k] ?? null, setItem: (k, v) => { sessie[k] = v; } },
    DtAanwezig: { klassen: async () => ({ klassen: [{ naam: "MIP1A", aantal: 30 }, { naam: "MIP1B", aantal: 28 }, { naam: "MIP2A", aantal: 20 }, { naam: "MR1A", aantal: 25 }], status: 200 }) } }, ["DtAnalytics"]);
  return { DT, A: ctx.uit.DtAnalytics, sessie };
}

test("niveau: zonder indeling van Opleidingen komt de boom uit de klasnamen", async () => {
  const { DT, A } = omgeving(), b = await A.boom(DT);
  assert.deepStrictEqual(kaal(b.boom.map((o) => [o.id, o.aantal, o.kinderen.map((j) => [j.id, j.klassen])])), [
    ["o:MIP", 78, [["o:MIP|j:1", ["MIP1A", "MIP1B"]], ["o:MIP|j:2", ["MIP2A"]]]], ["o:MR", 25, [["o:MR|j:1", ["MR1A"]]]]]);
  assert.strictEqual(await A.klassenVanNiveau(DT), null, "geen niveau: de hele school");
});

test("niveau: de indeling van Opleidingen (studiecodes) bepaalt opleiding en leerjaar", async () => {
  const { DT, A } = omgeving({ MIP1A: { studie: "MI-25881-26" }, MIP1B: { studie: "MI-25881-26" }, MIP2A: { studie: "MI-25881-25" }, MR1A: { studie: "MR-25882-26" } });
  const b = await A.boom(DT);
  assert.deepStrictEqual(kaal(b.boom.map((o) => o.id)), ["o:MI", "o:MR"]);
  assert.ok(b.knopen.some((k) => k.id === "k:MIP2A" && k.studie === "MI"));
});

test("niveau kiezen: onthouden, volgers horen het behalve wie het zelf koos, en de klassen volgen de knoop", async () => {
  const { DT, A, sessie } = omgeving(), gehoord = [];
  A.volg("dashboard", (id) => gehoord.push(["dashboard", id])); A.volg("opleidingen", (id) => gehoord.push(["opleidingen", id]));
  A.zetNiveau(DT, "o:MIP|j:1");
  assert.deepStrictEqual(gehoord, [["dashboard", "o:MIP|j:1"], ["opleidingen", "o:MIP|j:1"]]);
  assert.deepStrictEqual(kaal(await A.klassenVanNiveau(DT)), ["MIP1A", "MIP1B"]); assert.strictEqual(sessie["dt-an-niveau"], "o:MIP|j:1");
  A.zetNiveau(DT, "o:MIP|j:1"); assert.strictEqual(gehoord.length, 2, "hetzelfde niveau opnieuw: geen melding");
  A.zetNiveau(DT, "k:MR1A", "opleidingen");
  assert.deepStrictEqual(gehoord.at(-1), ["dashboard", "k:MR1A"]); assert.strictEqual(gehoord.length, 3);
  assert.deepStrictEqual(kaal(await A.klassenVanNiveau(DT)), ["MR1A"]);
  A.zetNiveau(DT, "k:BESTAATNIET"); assert.strictEqual(await A.klassenVanNiveau(DT), null, "een knoop die niet (meer) bestaat geldt als de hele school");
  A.zetNiveau(DT, ""); assert.strictEqual(await A.klassenVanNiveau(DT), null);
});

test("dashboard: het filter op de klassen van het niveau", () => {
  const { DashCalc: C } = laad(["content/modules/aanwezig-kern.js", "dashboard/calc.js"], { DT: { register() {} }, chrome: {}, module: undefined, Dash: {} }, ["DashCalc"]).uit;
  const rij = (klas) => ({ klas, opleiding: "MIP", vervallen: false, reg: "aanwezig", op_afspraak: "nee", periode: "P2", docent: "X", vak: "ENG" });
  const rijen = [rij("MIP1A"), rij("MIP1B"), rij("MIP2A")];
  assert.strictEqual(C.leeg().klassen, null); assert.deepStrictEqual(kaal(C.leeg({ klassen: ["MIP1A"] }).klassen), ["MIP1A"]);
  assert.strictEqual(C.studentAlles(rijen, C.leeg()).length, 3);
  assert.deepStrictEqual(C.studentAlles(rijen, C.leeg({ klassen: ["MIP1A", "MIP1B"] })).map((r) => r.klas), ["MIP1A", "MIP1B"]);
  assert.deepStrictEqual(C.studentAlles(rijen, C.leeg({ klassen: ["MIP1A", "MIP1B"], klas: "MIP1B" })).map((r) => r.klas), ["MIP1B"]);
});
