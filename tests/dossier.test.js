/* Dossier-export (content/modules/dossier-kern.js en dossier.js): logboek en verzuim naar een zip-bestand.
 * Met een nagebootste Magister die antwoordt zoals Magisters eigen logboek (magister-lvs) het verwacht: de lijst
 * per schooljaar, per item de details, het formulier, de geschiedenis en de toegang. Alle gegevens zijn verzonnen. */
const { test } = require("node:test"), assert = require("node:assert");
const { laad, metRegister, kaal } = require("./hulp");

const B = require("../content/modules/dossier-kern.js");
const NU = new Date(2026, 11, 15, 10, 0);

/* ---------- de rekenkant ---------- */
test("tekst: HTML uit Magister wordt platte tekst met regeleinden, zonder scripts", () => {
  assert.strictEqual(B.tekst("<p>Zo&euml; was <b>drie keer</b> te laat.</p><p>Afspraak &amp; vervolg<br>op 1&nbsp;december</p>"), "Zoë was drie keer te laat.\n\nAfspraak & vervolg\nop 1 december");
  assert.strictEqual(B.tekst('<script>alert(1)</script>Hallo &lt;b&gt; &#233; &#x20AC;'), "Hallo <b> é €");
  assert.strictEqual(B.tekst("gewone tekst"), "gewone tekst");
  assert.strictEqual(B.tekst(null), "");
});

test("velden: in de volgorde van het formulier, per soort veld, en een waarde buiten het formulier valt niet weg", () => {
  const formulier = { layout: [{ properties: [
    { type: "Groep", caption: "Afspraken", properties: [{ type: "Memo", titel: "Afspraak", datafield: "a" }, { type: "Logisch", titel: "Ouders geïnformeerd", datafield: "o" }, { type: "Datum", titel: "Vervolg op", datafield: "d" }, { type: "Tekst", titel: "Leeg", datafield: "leeg" }] },
    { type: "Keuzelijst", titel: "Soort", datafield: "k" }, { type: "Lookup", titel: "Coach", datafield: "c" }, { type: "Bedrag", titel: "Kosten", datafield: "b" }, { type: "Bestand", titel: "Bijlage", datafield: "f" }] }] };
  const waarden = { a: "<p>Op tijd komen</p>", o: false, d: "2026-11-24T00:00:00", leeg: "", k: { omschrijving: "Verzuim" }, c: { persoon: { roepnaam: "Piet", achternaam: "Pieters" } }, b: 12.5, f: { links: { self: { href: "/b/55" } } }, extra: "los veld" };
  const uit = B.velden(formulier, waarden, { "/b/55": { naam: "plan.docx" } });
  assert.deepStrictEqual(uit.map((v) => [v.groep, v.titel, v.waarde]), [
    ["Afspraken", "Afspraak", "Op tijd komen"], ["Afspraken", "Ouders geïnformeerd", "nee"], ["Afspraken", "Vervolg op", "24-11-2026"],
    ["", "Soort", "Verzuim"], ["", "Coach", "Piet Pieters"], ["", "Kosten", "€ 12,50"], ["", "Bijlage", "plan.docx"], ["", "extra", "los veld"]]);
  assert.deepStrictEqual(B.velden(null, null), []);
});

test("schooljaren: vanaf de vroegste inschrijving, minstens vier jaar terug, of alleen dit schooljaar", () => {
  const j = B.schooljaren([{ begin: "2025-08-01" }, { begin: "2026-08-01" }], NU);
  assert.deepStrictEqual(j.map((x) => [x.naam, x.loopt, x.voorInschrijving]), [["2026–2027", true, false], ["2025–2026", false, false], ["2024–2025", false, true], ["2023–2024", false, true]]);
  assert.strictEqual(j[0].tot.getTime(), NU.getTime(), "het lopende jaar tot nu");
  assert.strictEqual(B.ymd(j[1].van), "2025-08-01"); assert.strictEqual(B.ymd(j[1].tot), "2026-07-31");
  assert.deepStrictEqual(B.schooljaren([{ begin: "2019-09-01" }], NU).map((x) => x.naam).length, 8, "een lange inschrijving: alle jaren");
  assert.deepStrictEqual(B.schooljaren([{ begin: "2010-09-01" }], NU).length, 10, "hooguit tien jaar");
  assert.deepStrictEqual(B.schooljaren([{ begin: "2019-09-01" }], NU, { alleenNu: true }).map((x) => x.naam), ["2026–2027"]);
  assert.deepStrictEqual(B.schooljaren([], NU).map((x) => x.voorInschrijving), [false, true, true, true], "zonder inschrijvingen: alleen dit jaar telt als zeker");
});

test("mapNaam: bruikbaar als mapnaam en uniek", () => {
  const g = new Set();
  assert.strictEqual(B.mapNaam({ naam: "Zoë Çelik", stam: "900201" }, g), "Zoë Çelik (900201)");
  assert.strictEqual(B.mapNaam({ naam: "Zoë Çelik", stam: "900201" }, g), "Zoë Çelik (900201) 2");
  assert.strictEqual(B.mapNaam({ naam: 'A/B: "C"?', stam: "" }, g), "A-B- -C");
});

async function uitpakken(delen) {
  const u = laad("options/updater.js", { DecompressionStream: globalThis.DecompressionStream, Blob: globalThis.Blob });
  const files = await u.dtUnzip(await new Blob(delen).arrayBuffer());
  return new Map(files.map((f) => [f.name, Buffer.from(f.data)]));
}

test("zip: namen met accenten in UTF-8, inhoud klopt, en het systeem kan het bestand lezen", async () => {
  const lang = "regel met tekst die zich herhaalt\n".repeat(400);
  const delen = await B.zip([{ naam: "Lees mij.txt", data: "kort" }, { naam: "Zoë Çelik (900201)/Dossier.html", data: lang }, { naam: "Zoë Çelik (900201)/b.bin", data: new Uint8Array([1, 2, 3]) }], NU);
  const uit = await uitpakken(delen);
  assert.deepStrictEqual([...uit.keys()], ["Lees mij.txt", "Zoë Çelik (900201)/Dossier.html", "Zoë Çelik (900201)/b.bin"]);
  assert.strictEqual(uit.get("Zoë Çelik (900201)/Dossier.html").toString(), lang);
  assert.deepStrictEqual([...uit.get("Zoë Çelik (900201)/b.bin")], [1, 2, 3]);
  const totaal = Buffer.concat(delen.map((d) => Buffer.from(d)));
  assert.ok(totaal.length < lang.length / 4, "de lange tekst is gecomprimeerd");
  /* De vlag "naam in UTF-8" staat aan in de centrale map. */
  assert.strictEqual(totaal.readUInt16LE(totaal.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02])) + 8), 0x0800);
  assert.strictEqual(B.crc32(Buffer.from("123456789")), 0xCBF43926);
});

/* ---------- de hele export, met een nagebootste Magister ---------- */
const JAN = { roepnaam: "Jan", achternaam: "Jansen" }, PIET = { roepnaam: "Piet", tussenvoegsel: "van", achternaam: "Pieters" };
const FORMULIER = { id: 7, layout: [{ properties: [
  { type: "Groep", caption: "Afspraken", properties: [{ type: "Memo", titel: "Afspraak", datafield: "afspraak" }, { type: "Logisch", titel: "Ouders geïnformeerd", datafield: "ouders" }] },
  { type: "Bestand", titel: "Bijlage", datafield: "bijlage" }] }] };
const lk = (id) => ({ self: { href: `/api/leerlingen/lvs/logboekformulieren/${id}` }, type: { href: "/api/lvs/logboek/formuliertypen/7" }, geschiedenis: { href: `/api/leerlingen/lvs/logboekformulieren/${id}/geschiedenis` }, toegangen: { href: `/api/leerlingen/lvs/logboekformulieren/${id}/toegangen` } });
/* De lijst geeft alleen de kop; inhoud en waarden komen met de details. */
const LIJST = [
  { id: 1, formulierType: { id: 7, naam: "Gespreksnotitie" }, omschrijving: "Gesprek over verzuim", eigenaar: JAN, aangemaaktOp: "2026-11-10T09:15:00", isGelezen: true, heeftPrioriteit: true, isAfgerond: false, links: lk(1) },
  { id: 3, formulierType: { id: 7, naam: "Notitie" }, omschrijving: "Vervolg", eigenaar: PIET, aangemaaktOp: "2026-11-24T13:00:00", bovenliggendeId: 1, isGelezen: false, links: lk(3) },
  { id: 2, formulierType: { id: 7, naam: "Notitie" }, omschrijving: "Intake", eigenaar: PIET, aangemaaktOp: "2026-03-02T11:00:00", verlooptOp: "2027-03-02T00:00:00", links: lk(2) },
];
const DETAIL = {
  1: { inhoud: "<p>Zoë was <b>drie keer</b> te laat.</p><p>Afspraak gemaakt &amp; vastgelegd.</p>", waarden: { afspraak: "<p>Elke dag op tijd</p>", ouders: false, bijlage: { omschrijving: "bijlage", links: { self: { href: "/api/bestanden/55" } } } } },
  2: { inhoud: "Intakegesprek gevoerd.", waarden: {} },
  3: { inhoud: '<img src=x onerror="alert(1)"><script>alert(2)</script>Gaat beter.', waarden: { ouders: true } },
};
const GESCHIEDENIS = { 1: [{ uitgevoerdOp: "2026-11-12T14:00:00", persoon: PIET, actie: "Gewijzigd" }, { uitgevoerdOp: "2026-11-10T09:15:00", persoon: JAN, actie: "Aangemaakt" }] };
const ROOSTER = [
  { id: 11, start: "2026-11-09T08:30:00", einde: "2026-11-09T10:00:00", onderwijstijd: 90, status: 1, vakken: [{ omschrijving: "Engels" }], docenten: [{ naam: "J. Jansen" }] },
  { id: 12, start: "2026-11-10T08:30:00", einde: "2026-11-10T10:00:00", onderwijstijd: 90, status: 1, vakken: [{ omschrijving: "Project" }], docenten: [{ naam: "P. Pieters" }] },
  { id: 13, start: "2026-02-03T08:30:00", einde: "2026-02-03T10:00:00", onderwijstijd: 90, status: 1, vakken: [{ omschrijving: "Engels" }], docenten: [{ naam: "J. Jansen" }] },
];
const REGS = [
  { afspraak: { id: 12, begin: ROOSTER[1].start, einde: ROOSTER[1].einde }, verantwoordingen: [{ reden: { verantwoordingType: "absent", isGeoorloofd: false, omschrijving: "Ongeoorloofd afwezig" } }] },
  { afspraak: { id: 13, begin: ROOSTER[2].start, einde: ROOSTER[2].einde }, verantwoordingen: [{ reden: { verantwoordingType: "ziek", isGeoorloofd: true, omschrijving: "Ziek" } }] },
];

function magister() {
  const aanvragen = [];
  const binnen = (url, veld, rijen, datum) => { const q = new URL(url, "https://x").searchParams, b = q.get("begin"), e = q.get("einde"); return rijen.filter((r) => { const d = String(datum(r)).slice(0, 10); return d >= b && d <= e; }); };
  const antwoord = (url) => {
    const pad = url.split("?")[0];
    if (pad === "/api/account") return { Persoon: { Roepnaam: "Mark", Achternaam: "Docent" } };
    if (pad === "/api/leerlingen/201") return { id: 201, roepnaam: "Zoë", achternaam: "Çelik", stamnummer: 900201, stamklas: { code: "TST1A" }, links: { lvs: { href: "/api/leerlingen/201/lvs" }, aanmeldingen: { href: "/api/leerlingen/201/aanmeldingen" } } };
    if (pad === "/api/leerlingen/202") return { id: 202, roepnaam: "Sam", achternaam: "Bakker", stamnummer: 900202, stamklas: { code: "TST1A" }, links: {} };   // geen logboek voor deze student
    if (/^\/api\/leerlingen\/20[12]\/aanmeldingen$/.test(pad)) return { items: [{ studie: "MI-25881-25", groep: "TST1A", lesperiode: "2526", begin: "2025-08-01", einde: "2026-07-31", isHoofdAanmelding: true }, { studie: "MI-25881-25", groep: "TST2A", lesperiode: "2627", begin: "2026-08-01", einde: "2027-07-31", isHoofdAanmelding: true }] };
    if (pad === "/api/leerlingen/201/lvs") return { links: { logboeken: { href: "/api/leerlingen/201/lvs/logboekformulieren" } } };
    if (pad === "/api/leerlingen/201/lvs/logboekformulieren") return { items: binnen(url, "aangemaaktOp", LIJST, (r) => r.aangemaaktOp).map((logboek) => ({ logboek })) };
    let m = /^\/api\/leerlingen\/lvs\/logboekformulieren\/(\d+)$/.exec(pad);
    if (m) return m[1] === "2" ? null : { ...LIJST.find((x) => x.id === +m[1]), ...DETAIL[m[1]] };   // van item 2 mislukken de details
    m = /^\/api\/leerlingen\/lvs\/logboekformulieren\/(\d+)\/(geschiedenis|toegangen)$/.exec(pad);
    if (m) return { items: m[2] === "geschiedenis" ? GESCHIEDENIS[m[1]] || [] : [{ rol: { id: 1, naam: "Mentor" } }, { rol: { id: 2, naam: "Begeleidingscoach" } }] };
    if (pad === "/api/lvs/logboek/formuliertypen/7") return FORMULIER;
    if (pad === "/api/bestanden/55") return { naam: "plan van aanpak.docx", grootte: 12345, contentType: "application/msword" };
    if (/^\/api\/m6\/leerlingen\/20[12]\/verantwoordingen$/.test(pad)) return { items: binnen(url, "", REGS, (r) => r.afspraak.begin) };
    if (/^\/api\/leerlingen\/20[12]\/afspraken$/.test(pad)) return { items: structuredClone(binnen(url, "", ROOSTER, (r) => r.start)) };
    if (/terugkommaatregelen$/.test(pad)) return { items: [] };
    return null;
  };
  const api = async (url) => { aanvragen.push(url); const json = antwoord(url); return json ? { status: 200, json } : { status: 404, json: null }; };
  return { api, aanvragen };
}

async function exporteer(lln, opties = {}) {
  const M = magister(), downloads = [];
  const { DT, modules } = metRegister({ version: "test", settings: {}, toast() {}, api: M.api, apiRetry: M.api, lijst: (r) => (r && r.status === 200 && r.json ? (Array.isArray(r.json) ? r.json : r.json.items || []) : null),
    download: (naam, blob) => downloads.push({ naam, blob }) });
  DT.module = (id) => modules[id];
  const ctx = laad(["lib/xlsx.full.min.js", "content/defaults.js", "content/modules/aanwezig-kern.js", "content/modules/aanwezigexport.js", "content/modules/dossier-kern.js", "content/modules/dossier.js"],
    { DT, window: {}, document: {}, location: { pathname: "/" }, ArrayBuffer, Uint16Array, Int32Array, Uint32Array, Float64Array, Buffer: undefined, Blob, Response, CompressionStream: globalThis.CompressionStream }, ["XLSX"]);
  const voortgang = [];
  const uit = await modules.dossier.maak(DT, { lln, titel: "klas TST1A" }, { periode: "alles", logboek: true, verzuim: true, geschiedenis: true, toegang: true, nu: NU, ...opties }, (i, n, t) => voortgang.push([i, n, t]));
  const zip = downloads[0];
  const bestanden = zip ? await uitpakken([new Uint8Array(await zip.blob.arrayBuffer())]) : new Map();
  const blad = (bestand, naam) => { const wb = ctx.uit.XLSX.read(bestanden.get(bestand), { type: "buffer" }); return kaal(ctx.uit.XLSX.utils.sheet_to_json(wb.Sheets[naam], { header: 1, raw: false })); };
  const bladen = (bestand) => kaal(ctx.uit.XLSX.read(bestanden.get(bestand), { type: "buffer" }).SheetNames);
  return { uit, zip, bestanden, blad, bladen, voortgang, aanvragen: M.aanvragen };
}
const ZOE = { id: 201, naam: "Zoë Çelik", achternaam: "Çelik", stam: "900201", klas: "TST1A" }, SAM = { id: 202, naam: "Sam Bakker", achternaam: "Bakker", stam: "900202", klas: "TST1A" };
const MAP = "Zoë Çelik (900201)";

test("export van een klas: één zip met een overzicht en per student een dossier, Excel en de ruwe gegevens", async () => {
  const r = await exporteer([ZOE, SAM]);
  assert.strictEqual(r.zip.naam, "Dossiers klas TST1A 2026-12-15.zip");
  assert.deepStrictEqual([...r.bestanden.keys()], ["Lees mij.txt", "Overzicht.xlsx", `${MAP}/Dossier.html`, `${MAP}/Gegevens.xlsx`, `${MAP}/Ruwe gegevens.json`,
    "Sam Bakker (900202)/Dossier.html", "Sam Bakker (900202)/Gegevens.xlsx", "Sam Bakker (900202)/Ruwe gegevens.json"]);
  assert.deepStrictEqual(kaal(r.uit), { aantal: 2, metFouten: 2 });
  assert.match(r.bestanden.get("Lees mij.txt").toString(), /2 studenten/);
  assert.match(r.bestanden.get("Lees mij.txt").toString(), /door Mark Docent/);
  assert.deepStrictEqual(r.voortgang.at(-1).slice(0, 2), [2, 2]);
});

test("logboek: wie het plaatste en wanneer, inhoud, velden, bijlage, toegang en geschiedenis", async () => {
  const r = await exporteer([ZOE]);
  assert.deepStrictEqual(r.bladen(`${MAP}/Gegevens.xlsx`), ["Samenvatting", "Logboek", "Logboek velden", "Logboek geschiedenis", "Inschrijvingen", "Verzuim per vak", "Verzuim per maand", "Lessen", "Toelichting"]);
  const [kop, ...rijen] = r.blad(`${MAP}/Gegevens.xlsx`, "Logboek");
  const rij = (n) => Object.fromEntries(kop.map((k, i) => [k, rijen[n][i]]));
  /* Nieuwste eerst: de reactie (24-11), het gesprek (10-11), de intake uit het vorige schooljaar (2-3). */
  assert.deepStrictEqual(rijen.map((x) => x[2]), ["Vervolg", "Gesprek over verzuim", "Intake"]);
  const gesprek = rij(1);
  assert.strictEqual(gesprek["Aangemaakt op"], "10-11-2026 09:15");
  assert.strictEqual(gesprek["Type"], "Gespreksnotitie");
  assert.strictEqual(gesprek["Geplaatst door"], "Jan Jansen");
  assert.strictEqual(gesprek["Prioriteit"], "ja");
  assert.strictEqual(gesprek["Afgerond"], "nee");
  assert.strictEqual(gesprek["Inhoud"], "Zoë was drie keer te laat.\n\nAfspraak gemaakt & vastgelegd.");
  assert.strictEqual(gesprek["Velden"], "Afspraken › Afspraak: Elke dag op tijd\nAfspraken › Ouders geïnformeerd: nee\nBijlage: plan van aanpak.docx");
  assert.strictEqual(gesprek["Bijlagen"], "plan van aanpak.docx");
  assert.strictEqual(gesprek["Toegang"], "Begeleidingscoach, Mentor");
  assert.strictEqual(gesprek["Laatst gewijzigd"], "12-11-2026 14:00");
  assert.strictEqual(gesprek["Gewijzigd door"], "Piet van Pieters");
  const vervolg = rij(0);
  assert.strictEqual(vervolg["Reactie op"], "Gespreksnotitie: Gesprek over verzuim (10-11-2026)");
  assert.strictEqual(vervolg["Gelezen"], "nee");
  assert.strictEqual(rij(2)["Verloopt op"], "02-03-2027");
  /* De geschiedenis staat ook los, oudste wijziging eerst. */
  assert.deepStrictEqual(r.blad(`${MAP}/Gegevens.xlsx`, "Logboek geschiedenis").slice(1).map((x) => x.slice(3, 6)), [["10-11-2026 09:15", "Jan Jansen", "Aangemaakt"], ["12-11-2026 14:00", "Piet van Pieters", "Gewijzigd"]]);
  /* Het overzicht heeft dezelfde items, met de student ervoor. */
  assert.deepStrictEqual(r.blad("Overzicht.xlsx", "Logboek").slice(1).map((x) => x.slice(0, 3).concat(x[5])), [["Zoë Çelik", "900201", "TST1A", "Vervolg"], ["Zoë Çelik", "900201", "TST1A", "Gesprek over verzuim"], ["Zoë Çelik", "900201", "TST1A", "Intake"]]);
});

test("dossier: leesbaar, met alle items, en zonder iets uitvoerbaars uit een notitie", async () => {
  const r = await exporteer([ZOE]);
  const html = r.bestanden.get(`${MAP}/Dossier.html`).toString();
  assert.match(html, /<h1>Zoë Çelik<\/h1>/);
  assert.match(html, /Stamnummer 900201 · Klas TST1A · MI-25881-25/);
  assert.match(html, /<b>Geplaatst door<\/b> Jan Jansen · <b>op<\/b> 10-11-2026 09:15/);
  assert.match(html, /Zoë was drie keer te laat\.\n\nAfspraak gemaakt &amp; vastgelegd\./);
  assert.match(html, /<dt>Ouders geïnformeerd<\/dt><dd>nee<\/dd>/);
  assert.match(html, /Geschiedenis \(2\)/);
  assert.match(html, /Gaat beter\./);
  assert.doesNotMatch(html, /<script|onerror|<img/i, "niets uit een notitie wordt als HTML uitgevoerd");
  assert.match(html, /Niet alles is opgehaald/);   // de details van item 2 mislukten
  assert.match(html, /Logboekitem &quot;Intake&quot;: details: Magister antwoordde 404/);
});

test("verzuim: per schooljaar dezelfde telling als Inzicht, en alle lessen met hun registraties", async () => {
  const r = await exporteer([ZOE]);
  const sam = r.blad(`${MAP}/Gegevens.xlsx`, "Samenvatting"), i = sam.findIndex((x) => x[0] === "Schooljaar");
  assert.deepStrictEqual(sam[i].slice(0, 4), ["Schooljaar", "Lessen in rooster", "Lessen (tellen mee)", "Aanwezig"]);
  /* 2026–2027: twee lessen, één ongeoorloofd gemist (50%). 2025–2026: één les, ziek (0%). */
  assert.deepStrictEqual(sam.slice(i + 1, i + 3).map((x) => [x[0], x[1], x[3], x[5], x[11]]), [["2026–2027", "2", "1", "1", "50%"], ["2025–2026", "1", "0", "1", "0%"]]);
  const lessen = r.blad(`${MAP}/Gegevens.xlsx`, "Lessen").slice(1);
  assert.deepStrictEqual(lessen.map((x) => [x[0], x[1], x[4], x[6], x[8]]), [["2026–2027", "09-11-2026", "Engels", "aanwezig", ""], ["2026–2027", "10-11-2026", "Project", "absent, ongeoorloofd", "Ongeoorloofd afwezig"], ["2025–2026", "03-02-2026", "Engels", "ziek", "Ziek"]]);
  assert.deepStrictEqual(r.blad("Overzicht.xlsx", "Verzuim per schooljaar").slice(1).map((x) => x.slice(0, 5)), [["Zoë Çelik", "900201", "TST1A", "2026–2027", "2"], ["Zoë Çelik", "900201", "TST1A", "2025–2026", "1"]]);
  /* Vóór de inschrijving stopt het bij het eerste lege jaar: 2023–2024 wordt niet meer opgevraagd. */
  const jaren = r.aanvragen.filter((u) => /\/m6\/leerlingen\/201\/verantwoordingen/.test(u)).map((u) => u.match(/begin=(\d{4})/)[1]);
  assert.deepStrictEqual(jaren, ["2026", "2025", "2024"]);
});

test("ruwe gegevens: alles wat Magister teruggaf, ook de HTML van een notitie", async () => {
  const r = await exporteer([ZOE]);
  const ruw = JSON.parse(r.bestanden.get(`${MAP}/Ruwe gegevens.json`).toString());
  assert.strictEqual(ruw.leerling.stamnummer, 900201);
  assert.strictEqual(ruw.logboek.length, 3);
  const gesprek = ruw.logboek.find((e) => e.item.id === 1);
  assert.strictEqual(gesprek.item.inhoud, DETAIL[1].inhoud);
  assert.strictEqual(gesprek.formulier.id, 7);
  assert.strictEqual(gesprek.geschiedenis.length, 2);
  assert.deepStrictEqual(ruw.verzuim.map((v) => [v.schooljaar, v.registraties.length]), [["2026–2027", 1], ["2025–2026", 1]]);
  assert.strictEqual(ruw.nietOpgehaald.length, 1);
});

test("geen toegang tot het logboek: de student staat er wel in, met de reden", async () => {
  const r = await exporteer([SAM]);
  const [kop, rij] = r.blad("Overzicht.xlsx", "Studenten");
  assert.strictEqual(rij[kop.indexOf("Logboekitems")], "0");
  assert.match(rij[kop.indexOf("Niet opgehaald")], /Logboek: geen toegang/);
  assert.deepStrictEqual(kaal(r.uit), { aantal: 1, metFouten: 1 });
});

test("keuzes: alleen dit schooljaar, en zonder geschiedenis en toegang worden die niet opgevraagd", async () => {
  const r = await exporteer([ZOE], { periode: "jaar", geschiedenis: false, toegang: false });
  assert.deepStrictEqual(r.blad(`${MAP}/Gegevens.xlsx`, "Logboek").slice(1).map((x) => x[2]), ["Vervolg", "Gesprek over verzuim"]);
  assert.ok(!r.aanvragen.some((u) => /geschiedenis|toegangen/.test(u)));
  assert.strictEqual(r.aanvragen.filter((u) => /logboekformulieren\?/.test(u)).length, 1);
  /* Het formulier wordt één keer opgehaald, ook al gebruiken twee items het. */
  assert.strictEqual(r.aanvragen.filter((u) => /formuliertypen\/7$/.test(u)).length, 1);
  const zonder = await exporteer([ZOE], { logboek: false });
  assert.ok(!zonder.aanvragen.some((u) => /lvs/.test(u)), "zonder logboek wordt het logboek niet opgevraagd");
});

test("afbreken: er komt geen bestand", async () => {
  const M = magister(), downloads = [];
  const { DT, modules } = metRegister({ version: "test", settings: {}, toast() {}, api: M.api, apiRetry: M.api, lijst: (r) => (r && r.status === 200 && r.json ? r.json.items || [] : null), download: (n, b) => downloads.push(n, b) });
  DT.module = (id) => modules[id];
  laad(["lib/xlsx.full.min.js", "content/defaults.js", "content/modules/aanwezig-kern.js", "content/modules/aanwezigexport.js", "content/modules/dossier-kern.js", "content/modules/dossier.js"],
    { DT, window: {}, document: {}, location: { pathname: "/" }, ArrayBuffer, Uint16Array, Int32Array, Uint32Array, Float64Array, Buffer: undefined, Blob, Response, CompressionStream: globalThis.CompressionStream });
  let n = 0;
  await assert.rejects(() => modules.dossier.maak(DT, { lln: [ZOE, SAM], titel: "x" }, { periode: "alles", logboek: true, verzuim: true, geschiedenis: true, toegang: false, nu: NU }, () => { if (++n > 2) throw new Error("afgebroken"); }), /afgebroken/);
  assert.deepStrictEqual(downloads, []);
});
