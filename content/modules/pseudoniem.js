/* Stabiele pseudoniemen voor studenten (aanwezigexport.js, het zijpaneel en de instellingenpagina).
 *
 * Het pseudoniem van een student is "S-" plus de eerste 6 tekens (hex, hoofdletters) van
 * HMAC-SHA256(sleutel, stamnummer). Dezelfde sleutel geeft over alle exports dezelfde code; zonder de sleutel is
 * een code niet naar een stamnummer terug te rekenen en zijn twee exports niet aan elkaar te koppelen.
 *
 * De sleutel (32 willekeurige bytes) staat alleen in chrome.storage.local van deze browser: niet in
 * chrome.storage.sync (reist dus niet mee met het Google-account), niet in een export, log of melding. Er wordt
 * geen lijst van pseudoniem naar naam bewaard: terugzoeken rekent de codes opnieuw uit (zoek).
 * Geen DOM: dit bestand werkt ook in Node (tests). */
var DtPseudo = (() => {
  "use strict";
  const PLEK = "pseudoSleutel";          // chrome.storage.local
  const SOORT = "docent-tools-sleutel";  // herkenning van het sleutelbestand
  const LENGTES = [6, 8, 12, 16];        // bij een botsing binnen één export: een stap langer
  const WAARSCHUWING = "Wie deze sleutel heeft, kan pseudoniemen terugrekenen naar studenten. Deel hem met niemand.";

  const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
  const bytesVan = (h) => (typeof h === "string" && /^[0-9a-f]{64}$/i.test(h) ? Uint8Array.from(h.match(/../g), (x) => parseInt(x, 16)) : null);
  const tekst = (s) => new TextEncoder().encode(String(s));

  /* De bewaarde sleutel, of null als er nog geen is. */
  async function laad() {
    const o = await chrome.storage.local.get(PLEK);
    return bytesVan(o[PLEK]);
  }
  async function bewaar(sleutel) {
    await chrome.storage.local.set({ [PLEK]: hex(sleutel) });
    return laad();   // wat er nu echt staat (een ander frame kan net eerder zijn geweest)
  }
  async function nieuw() { return bewaar(crypto.getRandomValues(new Uint8Array(32))); }
  /* De sleutel; bij het eerste gebruik wordt hij gemaakt. */
  async function sleutel() { return (await laad()) || nieuw(); }

  async function hmac(sleutelBytes, waarde) {
    const k = await crypto.subtle.importKey("raw", sleutelBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    return hex(await crypto.subtle.sign("HMAC", k, tekst(waarde)));
  }
  /* Eerste 8 tekens van SHA-256 van de sleutel: laat zien of twee exports dezelfde sleutel hadden. */
  async function vingerafdruk(sleutelBytes) { return hex(await crypto.subtle.digest("SHA-256", sleutelBytes)).slice(0, 8); }

  /* Waar het pseudoniem van wordt afgeleid: het stamnummer. Ontbreekt dat, dan het Magister-id (met een eigen
   * voorvoegsel, zodat het nooit met een stamnummer samenvalt); zo'n code is alleen stabiel zolang het
   * stamnummer blijft ontbreken. */
  const bron = (ll) => { const s = String(ll?.stam ?? "").trim(); return s ? s : ll?.id != null ? `id:${ll.id}` : ""; };

  /* codes(sleutel, leerlingen) -> { codes: ["S-7F3A9C", …] in dezelfde volgorde ("" zonder bron), lengte, zonderStam }
   * Botsen twee studenten op 6 tekens, dan krijgt de hele export 8 tekens (en zo nodig meer). */
  async function codes(sleutelBytes, leerlingen) {
    const bronnen = leerlingen.map(bron);
    const vol = await Promise.all(bronnen.map((b) => (b ? hmac(sleutelBytes, b) : "")));
    const uniek = new Set(bronnen.filter(Boolean)).size;
    let lengte = LENGTES.at(-1);
    for (const n of LENGTES) if (new Set(vol.filter(Boolean).map((h) => h.slice(0, n))).size === uniek) { lengte = n; break; }
    return { codes: vol.map((h) => (h ? `S-${h.slice(0, lengte)}` : "")), lengte, zonderStam: leerlingen.filter((ll) => !String(ll?.stam ?? "").trim()).length };
  }

  /* "s-7f3a9c", "S7F3A9C" of "7F3A9C" -> "7F3A9C"; null als het geen pseudoniem is. */
  function lees(invoer) {
    const m = /^S?-?([0-9A-F]{6,16})$/.exec(String(invoer || "").trim().toUpperCase().replace(/\s+/g, ""));
    return m ? m[1] : null;
  }
  /* Wie van deze leerlingen heeft dit pseudoniem? Rekent alleen; bewaart niets. */
  async function zoek(sleutelBytes, invoer, leerlingen) {
    const code = lees(invoer);
    if (!code) return [];
    const uit = [];
    for (const ll of leerlingen) { const b = bron(ll); if (b && (await hmac(sleutelBytes, b)).startsWith(code)) uit.push(ll); }
    return uit;
  }

  /* Het sleutelbestand (docent-tools-sleutel.json) maken en lezen. */
  async function bestand(sleutelBytes) {
    return JSON.stringify({ soort: SOORT, versie: 1, sleutel: hex(sleutelBytes).toLowerCase(), vingerafdruk: await vingerafdruk(sleutelBytes), gemaakt: new Date().toISOString().slice(0, 10), waarschuwing: WAARSCHUWING }, null, 2);
  }
  function uitBestand(inhoud) {
    let o; try { o = JSON.parse(inhoud); } catch { return null; }
    return o && o.soort === SOORT ? bytesVan(o.sleutel) : null;
  }

  return { laad, bewaar, nieuw, sleutel, hmac, vingerafdruk, codes, lees, zoek, bestand, uitBestand, bron, WAARSCHUWING, BESTANDSNAAM: "docent-tools-sleutel.json" };
})();
