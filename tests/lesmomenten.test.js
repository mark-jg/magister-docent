/* Aanwezigheid per lesmoment en per week (content/modules/aanwezig-lesmomenten.js) en de klas-export die ze
 * als tabbladen toevoegt (aanwezigexport.js). Alles met verzonnen gegevens: vijf leerlingen, twee weken, drie
 * vakken, één vervallen les, één vrijstelling, één les op afspraak en één registratie zonder roosterafspraak. */
const { test } = require("node:test"), assert = require("node:assert");
const { laad, metRegister, kaal } = require("./hulp");

const LLN = [1, 2, 3, 4, 5].map((n) => ({ id: 100 + n, naam: `Voornaam${n} Achternaam${n}`, achternaam: `Achternaam${n}`, stam: `90000${n}`, klas: "TST1A" }));
const VAK = {
  M1ENG: { vakken: [{ code: "M1ENG", omschrijving: "Engels" }], docenten: [{ code: "JAN", naam: "J. Jansen" }], lokalen: [{ naam: "A1.01" }] },
  M2MMP: { vakken: [{ code: "M2MMP", omschrijving: "Muziekmarketing en promotie" }], docenten: [{ code: "PIE", naam: "P. Pieters" }], lokalen: [{ naam: "A1.02" }] },
  PROJ: { vakken: [{ code: "PROJ", omschrijving: "Project" }], docenten: [{ code: "JAN", naam: "J. Jansen" }, { code: "PIE", naam: "P. Pieters" }], lokalen: [{ naam: "B2.10" }] },
  SLBG: { vakken: [{ code: "SLBG", omschrijving: "Studieloopbaanbegeleiding" }], docenten: [{ code: "JAN", naam: "J. Jansen" }], lokalen: [] },
};
const iso = (dag, uur) => new Date(2026, 10, dag, uur).toISOString();
const les = (id, dag, vak, extra = {}) => ({ id, start: iso(dag, 9), einde: iso(dag, 11), lesuurVan: 1, lesuurTotMet: 2, onderwijstijd: 120, status: 1, ...VAK[vak], ...extra });
/* Week 47: ENG (ma), MMP (di), PROJ (wo), SLBG (do, op afspraak). Week 48: ENG (ma), MMP (di, vervallen), PROJ (wo). */
const ROOSTER = [les(1, 16, "M1ENG"), les(2, 17, "M2MMP"), les(3, 18, "PROJ"), les(4, 19, "SLBG"), les(5, 23, "M1ENG"), les(6, 24, "M2MMP", { status: 5 }), les(7, 25, "PROJ")];
const AFWIJKEND = { "101|1": ["ziek", true], "102|1": ["teLaat", false], "103|2": ["vrijstelling", true], "104|3": ["absent", false], "105|5": null, "102|7": ["absent", true], "101|4": ["uitgestuurd", false] };
const reg = (id, begin, einde, type, ok) => ({ afspraak: { id, begin, einde }, verantwoordingen: [{ reden: { verantwoordingType: type, isGeoorloofd: ok } }] });
function regsVan(llId) {
  const uit = [];
  for (const a of ROOSTER) {
    if (a.status === 5) continue;
    const k = `${llId}|${a.id}`;
    if (k in AFWIJKEND) { if (AFWIJKEND[k]) uit.push(reg(a.id, a.start, a.einde, ...AFWIJKEND[k])); } else uit.push(reg(a.id, a.start, a.einde, "aanwezig", true));
  }
  if (llId === 103) uit.push(reg(99, iso(18, 13), iso(18, 14), "absent", false));   // les die niet in het rooster staat
  return uit;
}

function omgeving() {
  const toasts = [];
  const { DT, modules } = metRegister({ version: "test", periodes: () => [], settings: {}, toast: (m, soort) => toasts.push([m, soort]),
    apiRetry: async (url) => {
      const m = /\/leerlingen\/(\d+)\/(verantwoordingen|afspraken)(\/\d+)?/.exec(url);
      if (!m || m[3]) return { status: 404, json: null };
      return { status: 200, json: { items: m[2] === "afspraken" ? structuredClone(ROOSTER) : regsVan(+m[1]) } };
    } });
  const ctx = laad(["lib/xlsx.full.min.js", "content/defaults.js", "content/modules/aanwezig-kern.js", "content/modules/verzuiminzicht.js", "content/modules/aanwezig-lesmomenten.js", "content/modules/aanwezigexport.js"],
    { DT, window: {}, document: {}, location: { pathname: "/" }, ArrayBuffer, Uint16Array, Int32Array, Uint32Array, Float64Array, Buffer: undefined }, ["XLSX", "DtLesmomenten", "vzStats"]);
  return { DT, mod: modules.aanwezigexport, toasts, ...ctx.uit };
}

async function exporteer(inst) {
  const o = omgeving();
  let bladen = null;
  o.mod.schrijf = (_dt, naam, b) => { bladen = Object.fromEntries(b); o.naam = naam; };
  const periode = { key: "test", naam: "Testperiode", van: new Date(2026, 10, 16), tot: new Date(2026, 10, 27, 23, 59, 59) };
  o.uitkomst = await o.mod.klasBestand(o.DT, { lln: LLN, titel: "Selectie uit het leerlingenoverzicht" }, periode, false, () => {}, { ...o.mod.instellingen(o.DT), ...inst });
  const tabel = (naam) => (bladen[naam] ? kaal(o.XLSX.utils.sheet_to_json(bladen[naam], { header: 1, raw: true, defval: "" })) : null);
  const rijen = (naam) => { const t = tabel(naam); if (!t) return null; const [kop, ...rest] = t; return rest.map((r) => Object.fromEntries(kop.map((k, i) => [k, r[i]]))); };
  return { ...o, bladen, tabel, rijen };
}

test("de bestaande tabbladen blijven, de nieuwe komen ervoor de Toelichting; per leerling per lesmoment staat standaard uit", async () => {
  const x = await exporteer({});
  assert.deepStrictEqual(Object.keys(x.bladen), ["Per leerling", "Aanwezig per vak", "Gemist en ziek per vak", "Per lesmoment (klas)", "Per week en vak", "Toelichting"]);
  assert.deepStrictEqual(x.tabel("Per leerling")[0].slice(0, 14), ["Leerling", "Stamnummer", "Klas", "Lessen in rooster", "Lessen (tellen mee)", "Aanwezig", "waarvan te laat", "Gemist", "Ziek", "Absent geoorloofd", "Absent ongeoorloofd", "Uitgestuurd", "Vrijgesteld", "Aanwezig %"]);
  const uit = await exporteer({ bladLesmoment: false, bladWeek: false });
  assert.deepStrictEqual(Object.keys(uit.bladen), ["Per leerling", "Aanwezig per vak", "Gemist en ziek per vak", "Toelichting"]);
  assert.ok(uit.tabel("Toelichting").some((r) => r[1] === "Controle: lesmomenten sluiten aan op Per leerling"), "de controle loopt ook als de tabbladen uit staan");
});

test("Per lesmoment (klas): kolommen, tellingen en percentage", async () => {
  const x = await exporteer({ kleinWeg: false }), r = x.rijen("Per lesmoment (klas)");
  assert.deepStrictEqual(x.tabel("Per lesmoment (klas)")[0], ["Afspraak-ID", "Klas", "Datum", "Week", "Dag", "Begin", "Eind", "Lesuur", "Periode", "Vakcode", "Vaknaam", "Docent", "Docentnaam", "Lokaal", "Type", "Status les", "Op afspraak",
    "Ingeroosterd", "Vrijgesteld", "Telt mee", "Aanwezig", "Te laat", "Ziek", "Absent geoorloofd", "Absent ongeoorloofd", "Uitgestuurd", "Geen registratie", "Aanwezig %"]);
  assert.strictEqual(r.length, 8, "zeven afspraken uit het rooster en één registratie zonder roosterafspraak");
  const op = (id) => r.find((m) => m["Afspraak-ID"] === id);
  const tel = (m) => ["Ingeroosterd", "Vrijgesteld", "Telt mee", "Aanwezig", "Te laat", "Ziek", "Absent geoorloofd", "Absent ongeoorloofd", "Uitgestuurd", "Geen registratie", "Aanwezig %"].map((k) => m[k]);
  assert.deepStrictEqual(tel(op(1)), [5, 0, 5, 4, 1, 1, 0, 0, 0, 0, 0.8]);     // ziek, en te laat telt als aanwezig
  assert.deepStrictEqual(tel(op(2)), [5, 1, 4, 4, 0, 0, 0, 0, 0, 0, 1]);       // vrijstelling valt buiten het percentage
  assert.deepStrictEqual(tel(op(3)), [5, 0, 5, 4, 0, 0, 0, 1, 0, 0, 0.8]);
  assert.deepStrictEqual(tel(op(4)), [5, 0, 5, 4, 0, 0, 0, 0, 1, 0, 0.8]);
  assert.deepStrictEqual(tel(op(5)), [5, 0, 5, 4, 0, 0, 0, 0, 0, 1, 1]);       // geen registratie valt uit de noemer
  assert.deepStrictEqual(tel(op(6)), [5, 0, 5, 0, 0, 0, 0, 0, 0, 0, ""]);      // vervallen
  assert.deepStrictEqual(tel(op(7)), [5, 0, 5, 4, 0, 0, 1, 0, 0, 0, 0.8]);
  assert.deepStrictEqual(tel(op(99)), [1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0]);
  for (const m of r.filter((q) => q["Status les"] === "Gaat door")) assert.strictEqual(m["Telt mee"], m["Aanwezig"] + m["Ziek"] + m["Absent geoorloofd"] + m["Absent ongeoorloofd"] + m["Uitgestuurd"] + m["Geen registratie"], `som van lesmoment ${m["Afspraak-ID"]}`);
  const m1 = op(1);
  assert.deepStrictEqual([m1.Klas, m1.Week, m1.Dag, m1.Begin, m1.Eind, m1.Lesuur, m1.Periode, m1.Vakcode, m1.Vaknaam, m1.Docent, m1.Docentnaam, m1.Lokaal, m1.Type, m1["Status les"], m1["Op afspraak"]],
    ["TST1A", 47, "ma", "09:00", "11:00", "1-2", "P1", "M1ENG", "Engels", "JAN", "J. Jansen", "A1.01", "les", "Gaat door", "nee"]);
  assert.deepStrictEqual([op(2).Periode, op(3).Periode, op(3).Docent, op(3).Docentnaam], ["P2", "", "JAN|PIE", "J. Jansen, P. Pieters"]);
  assert.deepStrictEqual([op(4)["Op afspraak"], op(6)["Status les"], op(99).Vaknaam], ["ja", "Vervallen", "Onbekend (niet in rooster)"]);
});

test("Datum en Eerste lesdag zijn echte datums, percentages hebben de notatie 0%", async () => {
  const x = await exporteer({});
  const ws = x.bladen["Per lesmoment (klas)"], wk = x.bladen["Per week en vak"];
  assert.deepStrictEqual([ws.C2.t, ws.C2.z, ws.AB2.t, ws.AB2.z], ["n", "yyyy-mm-dd", "n", "0%"]);
  assert.deepStrictEqual([wk.B2.t, wk.B2.z, wk.Q2.z], ["n", "yyyy-mm-dd", "0%"]);
  /* Heen en terug door een echt .xlsx-bestand: Excel leest de cel als datum. */
  const wb = x.XLSX.utils.book_new(); x.XLSX.utils.book_append_sheet(wb, ws, "Per lesmoment (klas)"); x.XLSX.utils.book_append_sheet(wb, wk, "Per week en vak");
  const terug = x.XLSX.read(x.XLSX.write(wb, { type: "array", bookType: "xlsx" }), { type: "array", cellDates: true });
  const c = terug.Sheets["Per lesmoment (klas)"].C2, b = terug.Sheets["Per week en vak"].B2;
  assert.deepStrictEqual([c.t, c.w, b.t, b.w], ["d", "2026-11-16", "d", "2026-11-16"]);
});

test("Per week en vak: opgeteld per week, vak en docent; geen vervallen lessen en geen lessen op afspraak", async () => {
  const x = await exporteer({ kleinWeg: false }), r = x.rijen("Per week en vak");
  assert.deepStrictEqual(x.tabel("Per week en vak")[0], ["Week", "Eerste lesdag", "Periode", "Vakcode", "Vaknaam", "Docent", "Docentnaam", "Lesmomenten", "Telt mee", "Aanwezig", "Te laat", "Ziek", "Absent geoorloofd", "Absent ongeoorloofd", "Uitgestuurd", "Geen registratie", "Aanwezig %"]);
  assert.deepStrictEqual(r.map((g) => [g.Week, g.Vakcode, g.Docent, g.Lesmomenten, g["Telt mee"], g.Aanwezig, g["Geen registratie"], g["Aanwezig %"]]), [
    [47, "M1ENG", "JAN", 1, 5, 4, 0, 0.8], [47, "M2MMP", "PIE", 1, 4, 4, 0, 1], [47, "Onbekend (niet in rooster)", "", 1, 1, 0, 0, 0], [47, "PROJ", "JAN|PIE", 1, 5, 4, 0, 0.8],
    [48, "M1ENG", "JAN", 1, 5, 4, 1, 1], [48, "PROJ", "JAN|PIE", 1, 5, 4, 0, 0.8]]);
  assert.ok(!r.some((g) => /SLBG/.test(g.Vakcode)), "op afspraak staat niet in Per week en vak");
  /* Opgeteld uit tabblad 1 */
  const t1 = x.rijen("Per lesmoment (klas)").filter((m) => m["Status les"] === "Gaat door" && m["Op afspraak"] === "nee");
  for (const k of ["Telt mee", "Aanwezig", "Te laat", "Ziek", "Absent geoorloofd", "Absent ongeoorloofd", "Uitgestuurd", "Geen registratie"]) assert.strictEqual(r.reduce((s, g) => s + g[k], 0), t1.reduce((s, m) => s + m[k], 0), k);
});

test("in Per lesmoment (klas) en Per week en vak staat geen naam of stamnummer van een leerling", async () => {
  const x = await exporteer({});
  for (const blad of ["Per lesmoment (klas)", "Per week en vak"]) {
    const tekst = JSON.stringify(x.tabel(blad));
    for (const l of LLN) for (const s of [l.naam, l.achternaam, l.naam.split(" ")[0], l.stam, String(l.id)]) assert.ok(!tekst.includes(s), `${blad} bevat ${s}`);
  }
});

test("controle: de lesmomenten sluiten aan op Per leerling, en een afwijking wordt gemeld zonder namen", async () => {
  const x = await exporteer({});
  assert.deepStrictEqual(kaal(x.uitkomst.check), { ok: true, verschillen: [] });
  assert.strictEqual(x.toasts.length, 0);
  assert.ok(x.tabel("Toelichting").some((r) => r[1] === "Controle: lesmomenten sluiten aan op Per leerling"));
  assert.ok(x.tabel("Toelichting").some((r) => r[0] === "Op afspraak" && /SLBG, RECOVERY, Recovery/.test(r[1])), "de patronen staan in de Toelichting");
  /* Per leerling uit het tabblad zelf: L1 is één keer ziek en één keer uitgestuurd, L3 heeft een vrijstelling en een les buiten het rooster. */
  const pl = x.rijen("Per leerling");
  assert.deepStrictEqual([pl[0]["Lessen (tellen mee)"], pl[0].Aanwezig, pl[0].Gemist, pl[0].Ziek], [6, 4, 2, 1]);
  assert.deepStrictEqual([pl[2]["Lessen in rooster"], pl[2]["Lessen (tellen mee)"], pl[2].Vrijgesteld, pl[2].Gemist], [7, 6, 1, 1]);

  /* Een afwijking: een rij te veel voor de eerste leerling. */
  const L = x.DtLesmomenten, stats = x.vzStats;
  const van = new Date(2026, 10, 16), tot = new Date(2026, 10, 27, 23, 59, 59);
  const leerlingen = LLN.map((l) => ({ ...l, S: stats(regsVan(l.id), structuredClone(ROOSTER), van, tot), rooster: ROOSTER }));
  const lm = L.bouw(leerlingen, { van, tot, patronen: ["SLBG"] });
  lm.rijen.push({ ...lm.rijen[0], registratie: "Ziek" });
  const check = kaal(L.controle(lm.rijen, leerlingen, (t) => x.mod.cijfers(t)));
  assert.deepStrictEqual(check, { ok: false, verschillen: [{ kolom: "Lessen (tellen mee)", leerlingen: 1, totaal: 1 }, { kolom: "Gemist", leerlingen: 1, totaal: 1 }, { kolom: "Ziek", leerlingen: 1, totaal: 1 }] });
  const regels = kaal(L.toelichting({ info: lm.info, check, patronen: ["SLBG"], bladen: { lesmoment: true, week: true } }));
  assert.ok(regels.some((r) => r[0] === "Verschil Gemist" && r[1] === "1 leerling met een verschil; totaal verschil +1"));
  assert.ok(!JSON.stringify(regels).includes("Achternaam"));
});

test("Per leerling per lesmoment: pseudoniemen L01, L02, … zonder stamnummer; zonder pseudoniem de naam", async () => {
  const x = await exporteer({ bladLeerling: true, pseudoniem: true }), r = x.rijen("Per leerling per lesmoment");
  assert.deepStrictEqual(x.tabel("Per leerling per lesmoment")[0], ["Leerling", "Stamnummer", "Klas", "Afspraak-ID", "Datum", "Week", "Dag", "Begin", "Eind", "Periode", "Vakcode", "Vaknaam", "Docent", "Status les", "Op afspraak", "Registratie"]);
  assert.strictEqual(r.length, 5 * 7 + 1);
  assert.deepStrictEqual([...new Set(r.map((q) => q.Leerling))], ["L01", "L02", "L03", "L04", "L05"]);
  assert.ok(r.every((q) => q.Stamnummer === ""));
  assert.ok(!JSON.stringify(r).includes("Achternaam"));
  const van = (ll, id) => r.find((q) => q.Leerling === ll && q["Afspraak-ID"] === id).Registratie;
  assert.deepStrictEqual([van("L01", 1), van("L02", 1), van("L03", 2), van("L04", 3), van("L05", 5), van("L02", 7), van("L01", 4), van("L03", 99), van("L01", 2), van("L01", 6)],
    ["Ziek", "Te laat", "Vrijgesteld", "Absent ongeoorloofd", "Geen registratie", "Absent geoorloofd", "Uitgestuurd", "Absent ongeoorloofd", "Aanwezig", ""]);
  const open = await exporteer({ bladLeerling: true, pseudoniem: false });
  assert.deepStrictEqual([open.rijen("Per leerling per lesmoment")[0].Leerling, open.rijen("Per leerling per lesmoment")[0].Stamnummer], ["Voornaam1 Achternaam1", "900001"]);
});

test("velden van een afspraak: andere vormen van Magister, periode uit de vakcode of uit de eigen periodes", () => {
  const { DtLesmomenten: L } = omgeving();
  const v = kaal(L.velden({ omschrijving: "M2CREA - ABC - TST1A", vakken: [], docenten: ["ABC"], lokaal: "C3", lesuur: 5, onderwijstijd: 60 }));
  assert.deepStrictEqual([v.vakcode, v.vaknaam, v.docent, v.docentnaam, v.lokaal, v.lesuur], ["M2CREA", "M2CREA - ABC - TST1A", "ABC", "ABC", "C3", "5"]);
  const w = kaal(L.velden({ vakken: [{ naam: "BO Branche in Beeld" }], deelnames: [{ type: "docent", persoon: { voorletters: "A.", achternaam: "Bakker" } }, { type: "leerling", persoon: { achternaam: "Leerling" } }] }));
  assert.deepStrictEqual([w.vakcode, w.vaknaam, w.docent, w.docentnaam, w.zonderCode], ["BO Branche in Beeld", "BO Branche in Beeld", "A. Bakker", "A. Bakker", true]);
  const p = [{ naam: "Periode 2", begin: new Date(2026, 10, 9), einde: new Date(2027, 0, 29) }];
  assert.deepStrictEqual([L.periodeVan("M1ENG", new Date(2026, 10, 16), p), L.periodeVan("M3X", new Date(), []), L.periodeVan("PROJ", new Date(2026, 10, 16), p), L.periodeVan("PROJ", new Date(2026, 8, 1), p)], ["P1", "P3", "P2", ""]);
});

test("levert Magister geen aanwezig-registraties, dan telt een les zonder registratie als aanwezig en zegt de Toelichting dat", () => {
  const { DtLesmomenten: L, vzStats: stats } = omgeving();
  const van = new Date(2026, 10, 16), tot = new Date(2026, 10, 27, 23, 59, 59);
  const leerlingen = LLN.map((l) => ({ ...l, S: stats(regsVan(l.id).filter((r) => r.verantwoordingen[0].reden.verantwoordingType !== "aanwezig"), structuredClone(ROOSTER), van, tot), rooster: ROOSTER }));
  const lm = L.bouw(leerlingen, { van, tot, patronen: [] });
  assert.strictEqual(lm.info.zonderAanwezig, true);
  assert.strictEqual(lm.lesmomenten.reduce((s, m) => s + m.tel["Geen registratie"], 0), 0);
  assert.strictEqual(lm.lesmomenten.find((m) => m.id === 1).tel.Aanwezig, 4);
  assert.ok(L.toelichting({ info: lm.info, check: { ok: true, verschillen: [] }, patronen: [], bladen: {} }).some((r) => r[0] === "Geen registratie" && /Niet te bepalen/.test(r[1])));
});
