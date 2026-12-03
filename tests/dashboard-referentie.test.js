/* Aanwezigheidsdashboard: op klasniveau geeft dashboard/calc.js dezelfde uitkomsten als het eerdere dashboard op de
 * exports. De rekencode van dat dashboard staat ongewijzigd in tests/fixtures/referentie-calc.js en draait hier met
 * d3 in een afgeschermde omgeving; beide krijgen hetzelfde verzonnen schooljaar en dezelfde filters. */
const { test } = require("node:test"), assert = require("node:assert");
const { laad, kaal } = require("./hulp");
const { C, schooljaar } = require("./dashboard-hulp");

function referentie(data) {
  const calcs = {}; let params = {};
  const dash = { calc: (naam, def) => { calcs[naam] = def; }, params: () => params, draw() {}, data() { return { status: "leeg" }; } };
  laad(["lib/d3.min.js", "tests/fixtures/referentie-calc.js"], { window: "zelf", dash, document: {}, navigator: {} });
  return (naam, p) => {
    params = p;
    const reken = (n) => (n in data ? data[n] : calcs[n].fn(...calcs[n].inputs.map(reken)));
    return reken(naam);
  };
}
const MIJN = {
  opties: (d) => C.opties(d.lesmomenten), weken: (d, p) => C.weken(d.lesmomenten, p), kpi: (d, p) => { const k = C.kpi(C.weken(d.lesmomenten, p)); return k ? [k] : []; },
  klasweek: (d, p) => C.klasweek(d.lesmomenten, p), klastotaal: (d, p) => C.klastotaal(C.klasweek(d.lesmomenten, p), d.klassen), rijweek: (d, p) => C.rijweek(d.lesmomenten, p),
  rijen: (d, p) => C.rijen(C.rijweek(d.lesmomenten, p)), vakklas: (d, p) => C.vakklas(d.lesmomenten, p), klaslessen: (d, p) => C.klaslessen(d.lesmomenten, p), slots: (d, p) => C.slots(d.lesmomenten, p),
  eigentrend: (d, p) => C.eigentrend(d.lesmomenten, p), overgangen: (d, p) => C.overgangen(d.lesmomenten, p), dagparen: (d, p) => C.dagparen(d.lesmomenten, p),
  signalen: (d, p) => C.signalen(C.klasweek(d.lesmomenten, p), C.eigentrend(d.lesmomenten, p), C.overgangen(d.lesmomenten, p), C.dagparen(d.lesmomenten, p), p),
};
/* Vergelijkt op de velden van het eerdere dashboard (calc.js voegt alleen `groep` en `vervallen` toe); getallen met
 * een kleine marge voor afronding. */
function gelijk(mijn, ref, pad) {
  if (typeof ref === "number" && typeof mijn === "number") return assert.ok(Math.abs(mijn - ref) < 1e-9, `${pad}: ${mijn} is niet ${ref}`);
  if (Array.isArray(ref)) { assert.ok(Array.isArray(mijn), `${pad}: geen lijst`); assert.strictEqual(mijn.length, ref.length, `${pad}: aantal rijen`); return ref.forEach((r, i) => gelijk(mijn[i], r, `${pad}[${i}]`)); }
  if (ref && typeof ref === "object") { assert.ok(mijn && typeof mijn === "object", `${pad}: geen object`); return Object.keys(ref).forEach((k) => gelijk(mijn[k], ref[k], `${pad}.${k}`)); }
  assert.strictEqual(mijn, ref, pad);
}

const data = schooljaar(), ref = referentie(data);
const FILTERS = [{}, { klas: "MIP1B" }, { opleiding: "MIP" }, { opleiding: "AV", periode: "P2" }, { periode: "P1" }, { vak: "Engels" }, { docent: "P. Pieters" }, { klas: "MIP1A", vak: "Rekenen" }, { klas: "AV1A", docent: "J. Jansen", periode: "P1" }, { klas: "BESTAATNIET" }];

test("het verzonnen schooljaar is groot genoeg om alle berekeningen te raken", () => {
  const p = C.leeg();
  assert.ok(data.lesmomenten.length > 400);
  for (const n of ["weken", "klasweek", "rijweek", "vakklas", "klaslessen", "slots", "eigentrend", "overgangen", "dagparen", "signalen"]) assert.ok(MIJN[n](data, p).length > 0, `${n} is leeg`);
  const soorten = new Set(MIJN.signalen(data, p).map((s) => s.soort));
  assert.ok(soorten.has("trend"), "er is minstens een signalering over een vak");
});

for (const naam of Object.keys(MIJN)) {
  test(`gelijk aan het eerdere dashboard: ${naam}`, () => {
    for (const f of FILTERS) {
      const p = C.leeg(f);
      gelijk(kaal(MIJN[naam](data, p)), kaal(ref(naam, p)), `${naam} ${JSON.stringify(f)}`);
    }
  });
}
