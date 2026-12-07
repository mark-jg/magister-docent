/* Aanwezigheidsdashboard: gegevens samenvoegen en bewaren.
 *
 *   DashOpslag  de optionele opslag op deze computer: IndexedDB van de extensie (nooit chrome.storage.sync), met
 *               een bewaartermijn. Het dashboard draait als pagina binnen Magister (een content-script); daar is
 *               indexedDB de opslag van magister.net. Daarom loopt alles via de achtergrond (background.js, bericht
 *               "dashOpslag"), die dit bestand ook laadt: zo blijft het de opslag van de extensie, en kan de
 *               achtergrond verlopen gegevens wissen als het dashboard dicht is.
 *   DashData    het samenvoegen van de opgehaalde klassen (content/modules/aanwezigdash.js haalt ze met de eigen
 *               sessie uit Magister) tot de rijen waar calc.js mee rekent.
 *
 * Dit bestand haalt zelf niets van het netwerk: er staat geen netwerkaanroep in. Geen DOM bij het laden: werkt ook
 * in de service worker en in Node (tests). */
var DashOpslag = (() => {
  "use strict";
  const DB = "dt-dashboard", STORE = "klassen", PLEK = "dashboard";   // IndexedDB; instellingen in chrome.storage.local
  const TERMIJNEN = [7, 30, 90], STANDAARD = { bewaren: false, dagen: 30 };
  const DAG = 864e5;
  const idb = () => globalThis.indexedDB;
  const klaar = (req) => new Promise((ok, fout) => { req.onsuccess = () => ok(req.result); req.onerror = () => fout(req.error); });

  function open() {
    return new Promise((ok, fout) => {
      const req = idb().open(DB, 1);
      req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: "klas" }); };
      req.onsuccess = () => ok(req.result); req.onerror = () => fout(req.error); req.onblocked = () => fout(new Error("de opslag is in gebruik"));
    });
  }
  async function met(modus, werk) {
    const db = await open();
    try {
      const tx = db.transaction(STORE, modus), uit = await werk(tx.objectStore(STORE));
      if (modus === "readwrite") await new Promise((ok, fout) => { tx.oncomplete = ok; tx.onerror = () => fout(tx.error); tx.onabort = () => fout(tx.error); });
      return uit;
    } finally { db.close(); }
  }

  /* De bewaarde klassen: [{ klas, pakket, bewaard }]. */
  const alle = () => met("readonly", (s) => klaar(s.getAll()));
  const zet = (klas, pakket, nu = Date.now()) => met("readwrite", (s) => klaar(s.put({ klas, pakket, bewaard: nu })));
  const weg = (klas) => met("readwrite", (s) => klaar(s.delete(klas)));
  /* Alles wissen: de hele database gaat weg. */
  const wis = () => new Promise((ok, fout) => { const req = idb().deleteDatabase(DB); req.onsuccess = () => ok(); req.onerror = () => fout(req.error); req.onblocked = () => ok(); });
  const verlooptOp = (rec, dagen) => rec.bewaard + dagen * DAG;
  /* Wist wat langer dan `dagen` bewaard is. Geeft het aantal gewiste klassen. */
  async function ruimOp(dagen, nu = Date.now()) {
    return met("readwrite", async (s) => {
      let n = 0;
      for (const rec of await klaar(s.getAll())) if (verlooptOp(rec, dagen) <= nu) { s.delete(rec.klas); n++; }
      return n;
    });
  }

  /* Instellingen van het dashboard (bewaren en termijn): alleen op deze computer. */
  async function instellingen() {
    const o = (await chrome.storage.local.get(PLEK))[PLEK] || {};
    return { bewaren: o.bewaren === true, dagen: TERMIJNEN.includes(o.dagen) ? o.dagen : STANDAARD.dagen };
  }
  async function bewaarInstellingen(patch) {
    const nu = await instellingen();
    await chrome.storage.local.set({ [PLEK]: { bewaren: "bewaren" in patch ? patch.bewaren === true : nu.bewaren, dagen: "dagen" in patch ? patch.dagen : nu.dagen } });
    return instellingen();   // nagelezen, zodat een ongeldige waarde (een andere termijn) niet blijft staan
  }
  /* Voor de achtergrond: staat bewaren uit, dan hoort er niets te staan; anders weg wat over de termijn is. */
  async function onderhoud(nu = Date.now()) {
    if (!idb()) return 0;
    const inst = await instellingen();
    if (!inst.bewaren) { const n = (await alle()).length; if (n) await wis(); return n; }
    return ruimOp(inst.dagen, nu);
  }

  /* In een pagina van Magister (content-script) doet de achtergrond het werk; in de achtergrond zelf en in de
   * tests gaat het rechtstreeks. */
  const DIRECT = { alle, zet, weg, wis, ruimOp, onderhoud };
  const OPS = Object.keys(DIRECT);
  const viaAchtergrond = typeof document !== "undefined" && typeof chrome !== "undefined" && !!chrome.runtime?.sendMessage;
  const stuur = (op) => async (...args) => {
    const r = await chrome.runtime.sendMessage({ type: "dashOpslag", op, args });
    if (!r || !r.ok) throw new Error((r && r.fout) || "de achtergrond van de extensie antwoordde niet");
    return r.r;
  };
  const api = viaAchtergrond ? Object.fromEntries(OPS.map((op) => [op, stuur(op)])) : DIRECT;
  /* Voor de achtergrond: voert een bericht "dashOpslag" uit. Alleen de bewerkingen hierboven. */
  async function voerUit(op, args = []) {
    if (!OPS.includes(op)) throw new Error("onbekende bewerking");
    return DIRECT[op](...args);
  }

  return { DB, TERMIJNEN, STANDAARD, OPS, ...api, verlooptOp, instellingen, bewaarInstellingen, voerUit };
})();

var DashData = (() => {
  "use strict";
  const DAG = ["zo", "ma", "di", "wo", "do", "vr", "za"];
  const p2 = (n) => String(n).padStart(2, "0");
  const ymd = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
  const tijd = (d) => `${p2(d.getHours())}:${p2(d.getMinutes())}`;
  const isoWeek = (d) => { const x = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); const dag = x.getUTCDay() || 7; x.setUTCDate(x.getUTCDate() + 4 - dag); const y = x.getUTCFullYear(); return Math.ceil(((x - Date.UTC(y, 0, 1)) / 864e5 + 1) / 7); };
  const maandag = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));

  /* ---------- samenvoegen ---------- */
  /* Van de pakketten (één per klas, zoals het Magister-tabblad ze stuurt) naar de rijen voor calc.js.
   * Geeft { klassen, studenten, studentRijen, telRijen, lesmomenten, vervallen, controles }. Namen staan alleen in
   * `studenten`.
   *
   * Status per student (pakket.status: { [id]: "ziek" | "stopt" }): een student die langdurig ziek is of gaat
   * stoppen telt niet mee in de cijfers op klasniveau. Zijn rijen staan wel in studentRijen (het tabblad Studenten
   * en de export met namen laten hem zien), niet in telRijen, waar de lesmomenten en "samen gemist" uit komen. */
  const STATUS = { ziek: "Langdurig ziek", stopt: "Gaat stoppen" };
  const statusVan = (pk, id) => { const s = pk.status && pk.status[String(id)]; return Object.prototype.hasOwnProperty.call(STATUS, s) ? s : ""; };
  /* vorig: de pakketten zijn de lessen van de huidige studenten in het vorige schooljaar. Ze zaten toen niet per se bij
   * elkaar in de klas en niet iedereen was er al: een klasles is dan elke les met minstens GROEP_MIN van hen. Per
   * klas staat in `met_lessen` hoeveel studenten in de pakketten lessen hebben. */
  function bouw(pakketten, C = globalThis.DashCalc, { vorig = false } = {}) {
    const klassen = [], studenten = [], rijen = [], controles = [], uit = new Set();
    for (const pk of pakketten.slice().sort((a, b) => String(a.klas).localeCompare(String(b.klas), "nl", { numeric: true }))) {
      const klas = pk.klas, opleiding = C.opleidingVan(klas), sids = [];
      pk.studenten.forEach((s, i) => {
        const sid = `${klas}#${i + 1}`;   // een volgnummer: in de rijen staat zo geen stamnummer of Magister-id
        sids.push(sid);
        const status = statusVan(pk, s.id);
        if (status) uit.add(sid);
        studenten.push({ sid, klas, opleiding, naam: s.naam, stam: s.stam, id: s.id, opgehaald: !!s.totaal, status });
      });
      const les = pk.lessen.map(([sleutel, id, b, e, periode, vakcode, vaknaam, docentcode, docentnaam, opAfspraak]) => {
        const begin = new Date(b), einde = new Date(e), v = C.vakInfo(vakcode, vaknaam);
        return { sleutel, id, datum: ymd(begin), week: isoWeek(begin), maandag: ymd(maandag(begin)), dag: DAG[begin.getDay()], begin: tijd(begin), eind: tijd(einde), min: Math.max(0, Math.round((e - b) / 6e4)),
          periode, vakcode, vakbasis: v.vakbasis, vak: v.vak, soort: v.soort, docent: docentnaam || String(docentcode).split("|").join(", "), docentcode, op_afspraak: opAfspraak ? "ja" : "nee" };
      });
      for (const [si, li, reg, rd] of pk.regs) rijen.push({ sid: sids[si], klas, opleiding, ...les[li], vervallen: reg === "vervallen", reg, reden: rd ? (pk.redenen || [])[rd - 1] || "" : "", ziek_na: false });
      const [jaar] = /\d/.exec(klas) || [""];
      const niet = pk.studenten.filter((s) => statusVan(pk, s.id)).length;
      const met = new Set(pk.regs.filter((r) => r[2] !== "vervallen").map((r) => r[0])).size;
      klassen.push({ klas, opleiding, leerjaar: jaar, studenten: pk.studenten.length, met_lessen: met, tellen_niet_mee: niet, niet_opgehaald: pk.studenten.filter((s) => !s.totaal).length, opgehaald: pk.opgehaald, van: pk.van, tot_en_met: pk.tot, versie: pk.versie || "", info: pk.info || {} });
    }
    const studentRijen = C.metZiekNa(rijen);
    const telRijen = uit.size ? studentRijen.filter((r) => !uit.has(r.sid)) : studentRijen;
    /* Een klasles is een les met genoeg studenten van de klas die meetellen. */
    const { lesmomenten, vervallen } = C.lesmomentenVan(telRijen, klassen.map((k) => ({ klas: k.klas, studenten: k.studenten - k.tellen_niet_mee, ...(vorig ? { vanaf: C.GROEP_MIN } : {}) })));
    for (const pk of pakketten) {
      const c = C.controle(lesmomenten.filter((m) => m.klas === pk.klas), pk.studenten.filter((s) => !statusVan(pk, s.id)).map((s) => s.totaal).filter(Boolean));
      const m = pk.check || { ok: true, verschillen: [] };
      controles.push({ klas: pk.klas, ok: c.ok && m.ok, verschillen: c.verschillen, magister: m.verschillen || [] });
    }
    return { klassen, studenten, studentRijen, telRijen, lesmomenten, vervallen, controles };
  }

  return { bouw, ymd, STATUS, statusVan };
})();
if (typeof module !== "undefined") module.exports = { DashOpslag, DashData };
