/* Aanwezigheidsdashboard: de berekeningen (dashboard/calc.js), met verzonnen gegevens. */
const { test } = require("node:test"), assert = require("node:assert");
const { C, sr, student, soorten, lm } = require("./dashboard-hulp");
const bijna = (a, b, tekst) => assert.ok(Math.abs(a - b) < 1e-9, `${tekst || ""} verwacht ${b}, kreeg ${a}`);

/* Tien studenten, twee weken, per week ENG (ma) en NED (di). */
function klasje() {
  const rs = [], st = [...Array(10)].map((_, i) => "s" + i);
  st.forEach((sid, i) => {
    rs.push(sr(sid, 0, 0, "09:00", "10:30", "ENG", "aanwezig"));
    rs.push(sr(sid, 0, 1, "09:00", "10:30", "NED", i === 0 ? "ziek" : i === 1 ? "ongeoorloofd" : i === 2 ? "te_laat" : "aanwezig"));
    rs.push(sr(sid, 1, 0, "09:00", "10:30", "ENG", i < 5 ? "ongeoorloofd" : "aanwezig"));
    rs.push(sr(sid, 1, 1, "09:00", "10:30", "NED", i === 0 ? "vrijgesteld" : "aanwezig"));
    rs.push(sr(sid, 1, 2, "09:00", "10:30", "REK", "vervallen"));                                   // vervallen les
    rs.push(sr(sid, 1, 3, "15:00", "15:30", "SLBG", i < 8 ? "ongeoorloofd" : "aanwezig", { op_afspraak: "ja" }));   // op afspraak
    if (i < 3) rs.push(sr(sid, 0, 4, "09:00", "10:30", "MMP", "ongeoorloofd"));                     // drie studenten bij een andere groep
  });
  return { rs, st };
}

test("van student-rijen naar lesmomenten: tellingen, klasles, vervallen apart", () => {
  const { rs } = klasje(), { lesmomenten, vervallen } = C.lesmomentenVan(rs, [{ klas: "TST1A", studenten: 10 }]);
  assert.strictEqual(lesmomenten.length, 6); assert.strictEqual(vervallen.length, 1); assert.strictEqual(vervallen[0].vak, "Rekenen");
  const op = (vak, week) => lesmomenten.find((m) => m.vak === vak && m.week === week);
  const ned0 = op("Nederlands", 36);
  assert.deepStrictEqual([ned0.ingeroosterd, ned0.telt_mee, ned0.aanwezig, ned0.te_laat, ned0.ziek, ned0.ongeoorloofd, ned0.klasles], [10, 10, 8, 1, 1, 1, "ja"]);
  const ned1 = op("Nederlands", 37);
  assert.deepStrictEqual([ned1.ingeroosterd, ned1.vrijgesteld, ned1.telt_mee, ned1.aanwezig], [10, 1, 9, 9]);
  assert.strictEqual(op("Muziekmarketing", 36).klasles, "nee", "drie studenten is geen klasles");
  assert.strictEqual(op("SLB-gesprekken", 37).op_afspraak, "ja");
});

test("vanaf hoeveel studenten een les een klasles is", () => {
  assert.deepStrictEqual([30, 20, 12, 6, 4, 0].map(C.klaslesVanaf), [10, 10, 6, 5, 5, 5]);
});

test("week- en klastotalen: op afspraak, geen klasles, vervallen en vrijgesteld tellen niet mee", () => {
  const { rs } = klasje(), kl = [{ klas: "TST1A", studenten: 10, opleiding: "TST" }], { lesmomenten } = C.lesmomentenVan(rs, kl), p = C.leeg();
  const wk = C.weken(lesmomenten, p);
  assert.deepStrictEqual(wk.map((w) => [w.week, w.lesmomenten, w.telt_mee, w.aanwezig, w.ziek, w.ongeoorloofd]), [["wk 36", 2, 20, 18, 1, 1], ["wk 37", 2, 19, 14, 0, 5]]);
  bijna(wk[0].pct, 0.9); bijna(wk[1].pct, 14 / 19); bijna(wk[1].ongeo_pct, 5 / 19);
  const k = C.kpi(wk);
  bijna(k.totaal_pct, 32 / 39); assert.strictEqual(k.lesmomenten, 4); bijna(k.delta, 14 / 19 - 0.9);
  assert.deepStrictEqual([k.begin_weken, k.eind_weken], ["wk 36", "wk 37"]);
  assert.strictEqual(C.kpi([]), null);
  const kw = C.klasweek(lesmomenten, p), kt = C.klastotaal(kw, kl);
  assert.deepStrictEqual(kw.map((r) => [r.klas, r.week, r.telt_mee, r.aanwezig]), [["TST1A", "wk 36", 20, 18], ["TST1A", "wk 37", 19, 14]]);
  assert.strictEqual(kt.length, 1); bijna(kt[0].pct, 32 / 39); bijna(kt[0].ongeo_pct, 6 / 39); assert.strictEqual(kt[0].studenten, 10); assert.strictEqual(kt[0].trend, null, "twee weken is te weinig voor een trend");
  /* filters */
  assert.deepStrictEqual(C.weken(lesmomenten, { ...p, vak: "Engels" }).map((w) => [w.telt_mee, w.aanwezig]), [[10, 10], [10, 5]]);
  assert.deepStrictEqual(C.weken(lesmomenten, { ...p, docent: "P. Pieters" }).map((w) => w.telt_mee), [10, 9]);
  assert.deepStrictEqual(C.weken(lesmomenten, { ...p, klas: "ANDERS" }), []);
  /* vervallen lessen staan alleen in het weekrooster, zonder cijfers */
  const { vervallen } = C.lesmomentenVan(rs, kl), kl2 = C.klaslessen(lesmomenten, p, vervallen);
  assert.strictEqual(kl2.length, 5); const weg = kl2.find((l) => l.vervallen);
  assert.deepStrictEqual([weg.vak, weg.telt_mee, weg.pct], ["Rekenen", 0, null]);
});

test("lesweken: de n-de week met lessen van dit schooljaar naast de n-de van het vorige", () => {
  /* Dit schooljaar begint in week 36 (w = 0), met een herfstvakantie in w = 3 waarin één herkansing valt. */
  const jaar = (weken, klas = "TST1A") => weken.flatMap((w) => [0, 1, 2, 3, 4].map((d) => lm(klas, w, d, "09:00", "10:30", "ENG", 10, 9)));
  const nu = [...jaar([0, 1, 2, 4, 5]), lm("TST1A", 3, 2, "09:00", "10:30", "REK", 10, 9), lm("TST1A", 1, 4, "15:00", "15:30", "SLBG", 3, 3, { op_afspraak: "ja" }), lm("TST1A", 6, 0, "09:00", "10:30", "ENG", 2, 2, { klasles: "nee" })];
  const wNu = C.lesweken(nu);
  assert.deepStrictEqual(wNu, [0, 1, 2, 4, 5].map((w) => C.plusDagen("2026-08-31", 7 * w)), "de vakantieweek met één les, lessen op afspraak en losse lessen maken geen lesweek");
  assert.deepStrictEqual(C.lesweken(nu, ["AV1A"]), [], "alleen de klassen van het niveau tellen");
  /* Vorig schooljaar begon een week later (w = 1 van deze telling, een jaar eerder) en had de vakantie na vier lesweken. */
  const toen = jaar([1, 2, 3, 4, 6, 7]).map((r) => ({ ...r, datum: C.plusDagen(r.datum, -364), maandag: C.plusDagen(r.maandag, -364) }));
  const wToen = C.lesweken(toen);
  assert.strictEqual(wToen[0], "2025-09-08");
  /* Het hele schooljaar tot en met woensdag van de vijfde lesweek. */
  const paren = C.zelfdeLesweken(wNu, wToen, "2026-08-01", "2026-10-07");
  assert.deepStrictEqual(paren.map((x) => [x.nr, x.nu, x.toen]), [[1, "2026-08-31", "2025-09-08"], [2, "2026-09-07", "2025-09-15"], [3, "2026-09-14", "2025-09-22"], [4, "2026-09-28", "2025-09-29"], [5, "2026-10-05", "2025-10-13"]]);
  assert.deepStrictEqual([paren[4].van, paren[4].tot], ["2025-10-13", "2025-10-15"], "van de lopende week tellen toen dezelfde weekdagen mee: maandag t/m woensdag");
  assert.deepStrictEqual([paren[0].van, paren[0].tot], ["2025-09-08", "2025-09-14"]);
  /* De rijen van toen in die lesweken: vier lesweken van vijf lessen en drie dagen van de vijfde. */
  const rijen = C.inLesweken(toen, paren);
  assert.strictEqual(rijen.length, 4 * 5 + 3); assert.ok(rijen.every((r) => r.datum <= "2025-10-15"));
  /* Een deel van het jaar: alleen de lesweken die de periode raken, met hun eigen nummer. */
  assert.deepStrictEqual(C.zelfdeLesweken(wNu, wToen, "2026-09-16", "2026-09-30").map((x) => [x.nr, x.van, x.tot]), [[3, "2025-09-24", "2025-09-28"], [4, "2025-09-29", "2025-10-01"]]);
  /* Had het vorige schooljaar minder lesweken, dan valt de rest weg. */
  assert.deepStrictEqual(C.zelfdeLesweken(wNu, wToen.slice(0, 2), "2026-08-01", "2026-12-31").map((x) => x.nr), [1, 2]);
  assert.deepStrictEqual(C.zelfdeLesweken(wNu, [], "2026-08-01", "2026-12-31"), []);
});

test("klasles met een eigen ondergrens: voor de lessen van vorig schooljaar", () => {
  const rs = [...Array(6)].map((_, i) => sr("s" + i, 0, 0, "09:00", "10:30", "ENG", "aanwezig"));
  assert.strictEqual(C.lesmomentenVan(rs, [{ klas: "TST1A", studenten: 24 }]).lesmomenten[0].klasles, "nee", "zes van de 24: nu geen klasles");
  assert.strictEqual(C.lesmomentenVan(rs, [{ klas: "TST1A", studenten: 24, vanaf: 5 }]).lesmomenten[0].klasles, "ja");
});

test("trend: laatste drie weken min de eerste drie lesweken, zonder de introweek", () => {
  const w = (a, intro = false) => ({ telt_mee: 10, aanwezig: a, intro });
  bijna(C.trend([9, 9, 9, 6, 6, 6].map((a) => w(a))), -0.3);
  bijna(C.trend([w(2, true), ...[8, 8, 9, 9].map((a) => w(a))]), 0.1, "vier lesweken: twee tegen twee");
  assert.strictEqual(C.trend([9, 8, 7].map((a) => w(a))), null);
  assert.strictEqual(C.trend([w(1, true), w(9), w(9), w(9)]), null, "de introweek telt niet als lesweek");
});

test("eigen trend: helling van een vak ten opzichte van de klas in dezelfde week", () => {
  const L = [];
  for (let wk = 0; wk < 6; wk++) { L.push(lm("TST1A", wk, 0, "09:00", "10:30", "ENG", 10, 10 - wk)); L.push(lm("TST1A", wk, 1, "09:00", "10:30", "NED", 10, 10)); }
  const et = C.eigentrend(L, C.leeg());
  assert.deepStrictEqual(et.map((r) => r.vak), ["Engels", "Nederlands"], "sterkste daling eerst");
  bijna(et[0].helling_pt, -5); bijna(et[1].helling_pt, 5); bijna(et[0].niveau_pt, -12.5); assert.strictEqual(et[0].weken, 6);
  assert.deepStrictEqual(C.eigentrend(L.filter((r) => r.week < 39), C.leeg()), [], "minder dan vier weken: geen trend");
  /* signalering op vakniveau: zes weken en minstens één procentpunt per week */
  const sig = C.signalen(C.klasweek(L, C.leeg()), et, [], [], C.leeg());
  assert.ok(sig.some((s) => s.soort === "trend" && s.ernst === "hoog" && /Engels/.test(s.titel)));
  assert.ok(sig.some((s) => s.soort === "trend" && s.ernst === "positief" && /Nederlands/.test(s.titel)));
});

test("overgangen: verschil met de les ervoor, gecorrigeerd voor het tijdstip", () => {
  const L = [];
  for (let wk = 0; wk < 3; wk++) {
    L.push(lm("TST1A", wk, 0, "09:00", "10:30", "ENG", 10, 10), lm("TST1A", wk, 0, "10:45", "12:15", "NED", 10, 8));    // 100% -> 80%
    L.push(lm("TST1B", wk, 0, "09:00", "10:30", "REK", 10, 10), lm("TST1B", wk, 0, "10:45", "12:15", "BUR", 10, 10));   // 100% -> 100%
    L.push(lm("TST1A", wk, 0, "14:00", "15:30", "MMP", 10, 5));                                                          // te lang na de vorige les
    L.push(lm("TST1B", wk, 1, "09:00", "10:30", "REK", 10, 10), lm("TST1B", wk, 1, "10:45", "12:15", "REK", 10, 6));    // zelfde vak: geen overgang
  }
  const ov = C.overgangen(L, C.leeg());
  assert.strictEqual(ov.length, 2);
  const a = ov.find((r) => /Engels/.test(r.van)), b = ov.find((r) => /Rekenen/.test(r.van));
  assert.deepStrictEqual([a.keer, b.keer], [3, 3]);
  bijna(a.verschil_pt, -20); bijna(a.gecorrigeerd_pt, -10, "het gemiddelde verschil op dit tijdstip is −10");
  bijna(b.verschil_pt, 0); bijna(b.gecorrigeerd_pt, 10);
  assert.ok(/Nederlands/.test(a.naar) && a.tijd === "ma 09:00/10:45");
});

test("samenhang per student: wie vak A mist, mist op dezelfde dag ook vak B", () => {
  const maak = (n) => { const rs = []; for (let s = 0; s < 6; s++) for (let d = 0; d < 4; d++) { const weg = s < n && d < 2 ? "ongeoorloofd" : "aanwezig"; rs.push(sr("s" + s, d, 0, "09:00", "10:30", "ENG", weg), sr("s" + s, d, 0, "11:00", "12:30", "NED", weg)); } return rs; };
  const sg = C.samenGemist(maak(5), C.leeg());
  const ab = sg.find((r) => /^Engels/.test(r.a) && /^Nederlands/.test(r.b));
  assert.deepStrictEqual([ab.dagen, ab.samen, ab.studenten], [10, 10, 5]);
  bijna(ab.kans, 1); bijna(ab.verwacht, 0.5, "deze studenten missen Nederlands op de helft van de dagen"); bijna(ab.verschil_pt, 50);
  assert.deepStrictEqual(C.samenGemist(maak(4), C.leeg()), [], "minder dan vijf studenten: niet getoond");
  /* geen verband: Engels gemist, Nederlands niet vaker dan anders */
  const los = []; for (let s = 0; s < 6; s++) for (let d = 0; d < 4; d++) { los.push(sr("s" + s, d, 0, "09:00", "10:30", "ENG", d < 2 ? "ongeoorloofd" : "aanwezig"), sr("s" + s, d, 0, "11:00", "12:30", "NED", d % 2 ? "ongeoorloofd" : "aanwezig")); }
  bijna(C.samenGemist(los, C.leeg()).find((r) => /^Engels/.test(r.a)).verschil_pt, 0);
});

test("samen op en neer (klas): correlatie per paar vakken op dezelfde dag", () => {
  const L = [], reeks = [10, 6, 9, 5, 10, 7];
  reeks.forEach((a, wk) => { L.push(lm("TST1A", wk, 0, "09:00", "10:30", "ENG", 10, a), lm("TST1A", wk, 0, "10:45", "12:15", "NED", 10, a), lm("TST1A", wk, 2, "09:00", "10:30", "REK", 10, 8)); });
  const dp = C.dagparen(L, C.leeg());
  assert.strictEqual(dp.length, 1); bijna(dp[0].samenhang, 1); assert.deepStrictEqual([dp[0].dagen, dp[0].aansluitend], [6, "ja"]);
});

/* ---------- signaleringen per student: elk minstens één keer wel en één keer niet ---------- */
test("een student die er altijd is, heeft geen signaleringen", () => {
  assert.deepStrictEqual(soorten(student(8, () => "aanwezig")), []);
});

test("afglijden: laatste drie weken minstens 20 procentpunt lager dan de eerste drie", () => {
  const ja = student(8, (w, i) => (w >= 5 && i < 2 ? "geoorloofd" : "aanwezig"));          // 100% -> 50%
  const s = C.studentSignalen(ja).find((x) => x.soort === "afglijden");
  assert.ok(s, "afglijden gesignaleerd"); assert.strictEqual(s.ernst, "hoog");
  assert.match(s.tekst, /week 36 t\/m 38/); assert.match(s.tekst, /week 41 t\/m 43/); assert.match(s.tekst, /100%/); assert.match(s.tekst, /50%/);
  const nee = student(8, (w, i) => (w === 6 && i === 0 ? "geoorloofd" : "aanwezig"));        // 100% -> 92%
  assert.ok(!soorten(nee).includes("afglijden"));
  assert.ok(!soorten(student(5, (w) => (w >= 3 ? "geoorloofd" : "aanwezig"))).includes("afglijden"), "minder dan zes lesweken: geen uitspraak");
});

test("herstel: laatste drie weken minstens 15 procentpunt hoger dan de drie daarvoor", () => {
  const ja = student(8, (w, i) => (w >= 2 && w <= 4 && i < 2 ? "geoorloofd" : "aanwezig"));   // 50% -> 100%
  const s = C.studentSignalen(ja).find((x) => x.soort === "herstel");
  assert.ok(s); assert.strictEqual(s.ernst, "positief"); assert.match(s.tekst, /week 41 t\/m 43/); assert.match(s.tekst, /week 38 t\/m 40/);
  const nee = student(8, (w, i) => (w === 3 && i === 0 ? "geoorloofd" : "aanwezig"));         // 92% -> 100%
  assert.ok(!soorten(nee).includes("herstel"));
});

test("dagdeel overslaan: in minstens drie weken de ochtend wel en de middag niet (of andersom)", () => {
  const middag = student(8, (w, i) => ([1, 3, 6].includes(w) && i === 1 ? "ongeoorloofd" : "aanwezig"));
  const s = C.studentSignalen(middag).find((x) => x.soort === "dagdeel");
  assert.ok(s); assert.match(s.titel, /middag/); assert.match(s.tekst, /week 37, 39 en 42/); assert.match(s.tekst, /maandag/);
  const ochtend = student(8, (w, i) => ([0, 1, 2].includes(w) && i === 2 ? "geoorloofd" : "aanwezig"));
  assert.match(C.studentSignalen(ochtend).find((x) => x.soort === "dagdeel").titel, /ochtend/);
  assert.ok(!soorten(student(8, (w, i) => ([1, 3].includes(w) && i === 1 ? "ongeoorloofd" : "aanwezig"))).includes("dagdeel"), "twee weken is te weinig");
  assert.ok(!soorten(student(8, (w, i) => ([1, 3, 6].includes(w) && i < 2 ? "ongeoorloofd" : "aanwezig"))).includes("dagdeel"), "de hele dag weg is geen dagdeel overslaan");
});

test("ziek na aanwezigheid: minstens drie keer in de laatste zes weken", () => {
  const ja = student(10, (w, i) => ([5, 7, 9].includes(w) && i === 1 ? "ziek" : "aanwezig"));
  assert.strictEqual(ja.filter((r) => r.ziek_na).length, 3);
  const s = C.studentSignalen(ja).find((x) => x.soort === "ziekna");
  assert.ok(s); assert.match(s.tekst, /^3 keer/); assert.match(s.tekst, /week 41, 43 en 45/);
  const heleDag = student(10, (w, i) => ([5, 7, 9].includes(w) && i < 2 ? "ziek" : "aanwezig"));
  assert.strictEqual(heleDag.filter((r) => r.ziek_na).length, 0, "de hele dag ziek is geen ziek na aanwezigheid");
  assert.ok(!soorten(heleDag).includes("ziekna"));
  assert.ok(!soorten(student(10, (w, i) => ([0, 1, 2].includes(w) && i === 1 ? "ziek" : "aanwezig"))).includes("ziekna"), "langer dan zes weken geleden telt niet");
  assert.ok(!soorten(student(10, (w, i) => ([7, 9].includes(w) && i === 1 ? "ziek" : "aanwezig"))).includes("ziekna"), "twee keer is te weinig");
});

test("vak vermijden: minstens 40 procentpunt vaker gemist dan de andere vakken, bij minstens vijf lessen", () => {
  const ja = student(8, (w, i) => (i === 0 && w < 5 ? "ongeoorloofd" : "aanwezig"));          // Engels 5 van 8 gemist, de rest niets
  const s = C.studentSignalen(ja).find((x) => x.soort === "vak");
  assert.ok(s); assert.match(s.titel, /Engels/); assert.match(s.tekst, /5 van de 8 lessen Engels/); assert.match(s.tekst, /week 36 t\/m 40/);
  assert.ok(!soorten(student(8, (w, i) => (i === 0 && w < 2 ? "ongeoorloofd" : "aanwezig"))).includes("vak"), "25% is geen 40 procentpunt verschil");
  assert.ok(!soorten(student(4, (w, i) => (i === 0 ? "ongeoorloofd" : "aanwezig"))).includes("vak"), "vier lessen is te weinig");
});

test("vaak te laat: bij minstens 20% van de bijgewoonde lessen in de laatste vier weken", () => {
  const ja = student(8, (w, i) => (w >= 4 && i === 0 ? "te_laat" : "aanwezig"));              // 4 van 16
  const s = C.studentSignalen(ja).find((x) => x.soort === "telaat");
  assert.ok(s); assert.match(s.tekst, /4 van de 16/); assert.match(s.tekst, /maandag om 09:00/); assert.match(s.tekst, /week 40 t\/m 43/);
  assert.ok(!soorten(student(8, (w, i) => (w >= 6 && i === 0 ? "te_laat" : "aanwezig"))).includes("telaat"), "2 van 16 is 12,5%");
  assert.ok(!soorten(student(8, (w, i) => (w < 4 && i === 0 ? "te_laat" : "aanwezig"))).includes("telaat"), "te laat van langer geleden telt niet");
});

test("veel ongeoorloofd verzuim: 16 uur of meer in vier aaneengesloten weken", () => {
  const n = (aantal, van = 2) => student(8, (w, i) => (w >= van && (w - van) * 4 + i < aantal ? "ongeoorloofd" : "aanwezig"));
  const ja = n(11), s = C.studentSignalen(ja).find((x) => x.soort === "ongeoorloofd");                 // 11 lessen van 90 minuten = 16,5 uur
  assert.ok(s); assert.strictEqual(s.ernst, "hoog"); assert.match(s.tekst, /16,5 uur/); assert.match(s.tekst, /week 38 t\/m 40 \(11 lessen, binnen 4 weken\)/);
  assert.match(s.tekst, /Mogelijk meldingsplichtig verzuim, controleer of de student kwalificatieplichtig is \(jonger dan 18 zonder startkwalificatie\)\./);
  assert.ok(!soorten(n(10)).includes("ongeoorloofd"), "10 lessen is 15 uur");
  const gespreid = student(8, (w, i) => ((w < 2 || w >= 6) && i < 3 ? "ongeoorloofd" : "aanwezig"));  // 12 lessen, maar nooit 16 uur in vier weken
  assert.ok(!soorten(gespreid).includes("ongeoorloofd"));
  /* geoorloofd en ziek tellen niet */
  assert.ok(!soorten(student(8, (w, i) => (w >= 2 && (w - 2) * 4 + i < 11 ? "ziek" : "aanwezig"))).includes("ongeoorloofd"));
});

test("uren ongeoorloofd verzuim per vier weken: duur van de lessen, ook op afspraak, zonder vervallen lessen", () => {
  const rs = student(6, (w, i) => (w === 1 || (w === 2 && i < 2) ? "ongeoorloofd" : "aanwezig"));    // week 1: 4 lessen, week 2: 2 lessen
  rs.push(sr("s1", 2, 3, "15:00", "15:30", "SLBG", "ongeoorloofd", { op_afspraak: "ja" }));          // een half uur, op afspraak
  rs.push(sr("s1", 2, 4, "09:00", "12:00", "MMP", "vervallen"));                                     // vervallen: telt niet
  const u = C.ongeoorloofdUren(rs, 4);
  assert.strictEqual(u.vensters.length, 3, "zes weken geeft drie vensters van vier");
  bijna(u.max.uren, 9.5); assert.strictEqual(u.max.lessen, 7); assert.deepStrictEqual(u.max.weken, [36, 37, 38, 39]);
  bijna(u.vensters[2].uren, 3.5, "weken 38 t/m 41: alleen week 38");
  assert.deepStrictEqual(C.ongeoorloofdUren([], 4), { vensters: [], max: null });
  /* een week zonder lessen (vakantie) blijft een kalenderweek in het venster */
  const gat = student(8, (w, i) => ((w === 0 || w === 5) && i < 4 ? "ongeoorloofd" : "aanwezig")).filter((r) => r.week !== 38);
  bijna(C.ongeoorloofdUren(gat, 4).max.uren, 6, "weken 36 en 41 vallen nooit in hetzelfde venster");
});

test("tabel met studenten: per student de eigen lessen, ook bij een andere groep; niet op afspraak, vervallen of vrijgesteld", () => {
  const { rs } = klasje(), st = C.studenten(C.metZiekNa(rs), C.leeg()), s0 = st.find((s) => s.sid === "s0"), s9 = st.find((s) => s.sid === "s9");
  assert.deepStrictEqual([s0.lessen, s0.aanwezig, s0.ziek, s0.ongeoorloofd], [4, 1, 1, 2], "ENG, NED (ziek), ENG (ongeoorloofd), MMP (ongeoorloofd); NED week 37 vrijgesteld");
  assert.deepStrictEqual([s9.lessen, s9.aanwezig, s9.pct], [4, 4, 1]);
  assert.strictEqual(st.find((s) => s.sid === "s2").te_laat, 1);
  const alles = C.studentAlles(rs, C.leeg()).filter((r) => r.sid === "s0");
  assert.strictEqual(alles.length, 5, "voor de uren telt de les op afspraak wel mee");
});

test("de controle van de export: lesmomenten tellen op tot het overzicht per leerling", () => {
  const { rs, st } = klasje(), { lesmomenten } = C.lesmomentenVan(rs, [{ klas: "TST1A", studenten: 10 }]);
  const totalen = st.map((sid) => { const g = rs.filter((r) => r.sid === sid && !r.vervallen), t = g.filter((r) => r.reg !== "vrijgesteld");
    return { telt: t.length, aanwezig: t.filter((r) => C.ERBIJ.has(r.reg)).length, gemist: t.filter((r) => C.GEMIST.has(r.reg)).length, ziek: t.filter((r) => r.reg === "ziek").length, vrij: g.length - t.length }; });
  assert.deepStrictEqual(C.controle(lesmomenten, totalen), { ok: true, verschillen: [] });
  totalen[3].aanwezig -= 2;
  const fout = C.controle(lesmomenten, totalen);
  assert.strictEqual(fout.ok, false); assert.deepStrictEqual(fout.verschillen.map((v) => [v.kolom, v.verschil]), [["Aanwezig", 2]]);
});

test("kleine groepjes: tel() onthoudt de grootste groep, klein() is waar onder de vijf", () => {
  assert.strictEqual(C.klein(C.tel([lm("TST1A", 0, 0, "09:00", "10:30", "ENG", 4, 3)])), true);
  assert.strictEqual(C.klein(C.tel([lm("TST1A", 0, 0, "09:00", "10:30", "ENG", 4, 3), lm("TST1A", 1, 0, "09:00", "10:30", "ENG", 5, 3)])), false);
  assert.strictEqual(C.klein({ pct: 1 }), false, "zonder groepsgrootte geen oordeel");
});

test("vakcodes: leesbare naam, basis zonder periodevoorvoegsel, en overig", () => {
  assert.deepStrictEqual(C.vakInfo("M1ENG", "Engels 1"), { vakbasis: "ENG", vak: "Engels", soort: "vak" });
  assert.deepStrictEqual(C.vakInfo("PROJ"), { vakbasis: "PROJ", vak: "Projectweek", soort: "overig" });
  assert.deepStrictEqual(C.vakInfo("M2XYZ", "Nieuw vak"), { vakbasis: "XYZ", vak: "Nieuw vak", soort: "vak" });
  assert.strictEqual(C.opleidingVan("mip1b"), "MIP");
});

test("weken: te laat, geoorloofd en uitgestuurd per week als aandeel van de lessen", () => {
  const L = [lm("TST1A", 0, 0, "09:00", "10:30", "ENG", 10, 8, { te_laat: 2, ziek: 0, geoorloofd: 1, ongeoorloofd: 0, uitgestuurd: 1 }), lm("TST1A", 0, 1, "09:00", "10:30", "NED", 10, 10, { te_laat: 1 })];
  const [w] = C.weken(L, C.leeg());
  assert.deepStrictEqual([w.te_laat, w.geoorloofd, w.uitgestuurd, w.overig], [3, 1, 1, 2]);
  bijna(w.te_laat_pct, 0.15); bijna(w.geo_pct, 0.05); bijna(w.uit_pct, 0.05);
  const sw = C.studentWeken(student(1, (w0, i) => ["te_laat", "geoorloofd", "uitgestuurd", "ziek"][i]));
  assert.deepStrictEqual([sw[0].te_laat, sw[0].geoorloofd, sw[0].uitgestuurd, sw[0].ziek, sw[0].ongeoorloofd], [1, 1, 1, 1, 0]);
});

test("Magisters redenen: per lesmoment geteld per soort en opgeteld per week", () => {
  const rs = [], kl = [{ klas: "TST1A", studenten: 6, opleiding: "TST" }];
  ["Dokter", "Dokter", "Ziek", "", null, null].forEach((reden, i) => rs.push({ ...sr("s" + i, 0, 0, "09:00", "10:30", "ENG", reden == null ? "aanwezig" : "ziek"), reden: reden || "" }));
  ["Verslapen", null, null, null, null, null].forEach((reden, i) => rs.push({ ...sr("s" + i, 0, 1, "09:00", "10:30", "NED", reden ? "te_laat" : "aanwezig"), reden: reden || "" }));
  const { lesmomenten } = C.lesmomentenVan(rs, kl), wk = C.weken(lesmomenten, C.leeg());
  assert.deepStrictEqual({ ...lesmomenten.find((m) => m.vak === "Engels").redenen }, { "ziek|Dokter": 2, "ziek|Ziek": 1, "ziek|": 1 }, "zonder reden (nog niet opgehaald) onder een lege naam");
  assert.deepStrictEqual({ ...wk[0].redenen }, { "ziek|Dokter": 2, "ziek|Ziek": 1, "ziek|": 1, "te_laat|Verslapen": 1 });
  assert.strictEqual(wk[0].ziek, 4); assert.strictEqual(wk[0].te_laat, 1);
});
