/* BronOpslag: de gedeelde opslag van Analytics, in de extensie zelf.
 *
 * Per klas per schooljaar staat hier één record met de lessen per student en de registratie erbij, in het formaat
 * van LesOpslag (content/modules/lesopslag.js): { versie, host, klas, sj, op, tekst, studenten }. Alle onderdelen
 * van Analytics lezen hieruit (via DtBron in content/modules/bron.js), zodat een klas maar één keer hoeft te
 * worden opgehaald.
 *
 * Waarom in de extensie en niet in de gekozen map: de map vraagt per sessie om toestemming en kan ontbreken of
 * onbereikbaar zijn. Deze opslag (IndexedDB van de extensie, nooit chrome.storage.sync) is er altijd. De map blijft
 * een optionele kopie voor wie een back-up wil of op twee computers werkt.
 *
 * Alleen de achtergrond (background.js) laadt dit bestand: een pagina van Magister heeft als content-script de
 * IndexedDB van magister.net, niet die van de extensie. Geen netwerk en geen DOM; werkt ook in Node (tests).
 * Let op: de records bevatten namen van studenten met hun lessen en registraties. */
var BronOpslag = (() => {
  "use strict";
  const DB = "dt-bron", STORE = "klassen";
  const OUD = 400 * 864e5;   // een record dat zo lang niet is bijgewerkt hoort bij een vorig schooljaar en gaat weg
  const idb = () => globalThis.indexedDB;
  const klaar = (req) => new Promise((ok, fout) => { req.onsuccess = () => ok(req.result); req.onerror = () => fout(req.error); });
  const sleutel = (host, klas, sj) => `${host}|${klas}|${sj}`;

  function open() {
    return new Promise((ok, fout) => {
      const req = idb().open(DB, 1);
      req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: "sleutel" }); };
      req.onsuccess = () => ok(req.result); req.onerror = () => fout(req.error); req.onblocked = () => fout(new Error("de opslag is in gebruik"));
    });
  }
  async function met(modus, werk) {
    const db = await open();
    try { return await werk(db.transaction(STORE, modus).objectStore(STORE)); }
    finally { db.close(); }
  }

  /* Het record van een klas, of null. */
  async function lees(host, klas, sj) {
    const r = await met("readonly", (st) => klaar(st.get(sleutel(host, klas, sj))));
    return r || null;
  }
  /* Bewaart het record van een klas (vervangt wat er stond). */
  async function schrijf(rec) {
    if (!rec || typeof rec.host !== "string" || typeof rec.klas !== "string" || !rec.klas || !Number.isFinite(rec.sj) || !rec.studenten || typeof rec.studenten !== "object") throw new Error("ongeldig record");
    await met("readwrite", (st) => klaar(st.put({ ...rec, sleutel: sleutel(rec.host, rec.klas, rec.sj), op: rec.op || Date.now() })));
    return true;
  }
  /* Wat er van een school bewaard is, zonder de lessen: [{ klas, sj, op, studenten }]. */
  async function lijst(host) {
    const alle = await met("readonly", (st) => klaar(st.getAll()));
    return alle.filter((r) => r.host === host).map((r) => ({ klas: r.klas, sj: r.sj, op: r.op || 0, studenten: Object.keys(r.studenten || {}).length }))
      .sort((a, b) => b.sj - a.sj || a.klas.localeCompare(b.klas, "nl", { numeric: true }));
  }
  /* Eén klas weg, of (zonder klas) alles van een school; zonder host alles. Geeft het aantal verwijderde records. */
  async function wis(host = null, klas = null, sj = null) {
    return met("readwrite", async (st) => {
      const alle = await klaar(st.getAll());
      const weg = alle.filter((r) => (host == null || r.host === host) && (klas == null || r.klas === klas) && (sj == null || r.sj === sj));
      for (const r of weg) await klaar(st.delete(r.sleutel));
      return weg.length;
    });
  }
  /* Voor de achtergrond: records van een vorig schooljaar die niemand meer bijwerkt gaan weg. */
  async function ruimOp(nu = Date.now()) {
    if (!idb()) return 0;
    return met("readwrite", async (st) => {
      const oud = (await klaar(st.getAll())).filter((r) => nu - (r.op || 0) > OUD);
      for (const r of oud) await klaar(st.delete(r.sleutel));
      return oud.length;
    });
  }

  const OPS = { lees, schrijf, lijst, wis };
  /* Voor de achtergrond: voert een bericht "bron" uit. host: de school van het tabblad dat het vraagt; een pagina
   * kan alleen bij de gegevens van haar eigen school. */
  async function voerUit(op, args = [], host = "") {
    if (!Object.hasOwn(OPS, op)) throw new Error("onbekende bewerking");
    if (!host) throw new Error("onbekende school");
    if (op === "schrijf") { if (args[0]?.host !== host) throw new Error("dit record hoort bij een andere school"); return schrijf(args[0]); }
    return OPS[op](host, ...args);
  }

  return { DB, OUD, lees, schrijf, lijst, wis, ruimOp, voerUit };
})();
