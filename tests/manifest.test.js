/* Bewaakt de samenhang van de extensie als geheel: bestaat alles waar het manifest naar wijst, en zitten de
 * content-scripts elkaar niet in de weg in hun gedeelde scope. */
const { test } = require("node:test"), assert = require("node:assert"), fs = require("node:fs"), path = require("node:path");
const { ROOT, lees, laad } = require("./hulp");

const manifest = JSON.parse(lees("manifest.json"));
/* De content-scripts in de gewone (afgeschermde) scope staan in blokken: voor alle frames, of alleen het hoofdvenster.
 * Chrome laadt de blokken in de volgorde van het manifest; samen vormen ze één gedeelde scope. */
const blokken = manifest.content_scripts.filter((c) => c.world !== "MAIN");
const isolated = blokken.flatMap((c) => c.js);

test("alle bestanden uit het manifest bestaan", () => {
  const bestanden = [...manifest.content_scripts.flatMap((c) => [...c.js, ...(c.css || [])]), manifest.background.service_worker, manifest.side_panel.default_path, manifest.options_page, ...Object.values(manifest.icons)];
  for (const b of bestanden) assert.ok(fs.existsSync(path.join(ROOT, b)), `${b} ontbreekt`);
});

test("geen twee content-scripts met dezelfde functie- of constantenaam op het hoogste niveau", () => {
  /* Alle content-scripts delen één scope: een tweede `function isoWeek` overschrijft stil de eerste (zo toonde
   * het zijpaneel "week [object Object]"), en een tweede `const` met dezelfde naam laat het hele bestand
   * mislukken. */
  const gezien = new Map(), dubbel = [];
  for (const b of isolated.filter((f) => !f.startsWith("lib/"))) {
    for (const m of lees(b).matchAll(/^(?:async\s+)?(?:function\s+|const\s+|let\s+|var\s+|class\s+)([A-Za-z_$][\w$]*)/gm)) {
      if (gezien.has(m[1])) dubbel.push(`${m[1]} (${gezien.get(m[1])} en ${b})`); else gezien.set(m[1], b);
    }
  }
  assert.deepStrictEqual(dubbel, []);
});

test("alle content-scripts laden samen in manifestvolgorde en elke module meldt zich aan", () => {
  const noop = () => {};
  const el = () => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => "" : k === "length" ? 0 : el()), apply: () => el(), set: () => true });
  const document = { body: null, head: null, documentElement: el(), addEventListener: noop, removeEventListener: noop, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, createElement: () => el() };
  const win = { addEventListener: noop, removeEventListener: noop, postMessage: noop, matchMedia: () => ({ matches: false, addEventListener: noop }), location: { href: "https://school.magister.net/op/", host: "school.magister.net", origin: "https://school.magister.net", pathname: "/op/", hash: "" } };
  const chrome = { runtime: { getManifest: () => manifest, getURL: (u) => u, onMessage: { addListener: noop, removeListener: noop }, sendMessage: async () => ({}) }, storage: { sync: { get: async () => ({}), set: async () => {} }, local: { get: async () => ({}), set: async () => {}, remove: async () => {} }, onChanged: { addListener: noop } } };
  const opslag = { getItem: () => null, setItem: noop, removeItem: noop };
  const geregistreerd = [];
  /* Zonder XLSX en d3: die zijn er bij het laden niet meer (DT.lib haalt ze later op). */
  const omgeving = () => ({ ...win, window: "zelf", document, chrome, history: { pushState: noop, replaceState: noop }, navigator: { userAgent: "", clipboard: {} },
    localStorage: opslag, sessionStorage: opslag, indexedDB: {}, CSS: { escape: (s) => s }, MutationObserver: function () { this.observe = noop; this.disconnect = noop; }, requestAnimationFrame: noop, getComputedStyle: () => ({}), CustomEvent: function () {}, Event: function () {}, KeyboardEvent: function () {}, HTMLElement: function () {}, Node: function () {}, Blob: function () {}, File: function () {}, FileReader: function () {}, DataTransfer: function () {}, Image: function () {}, confirm: () => false, alert: noop, matchMedia: win.matchMedia });
  const ctx = laad(isolated.filter((f) => f !== "content/boot.js"), omgeving());
  const DT = ctx.window.DT;
  assert.ok(DT, "core.js zet window.DT");
  for (const [id] of ctx.DT_MODULES_LIST) { assert.ok(DT.module(id), `module ${id} uit DT_MODULES_LIST is niet aangemeld`); geregistreerd.push(id); }
  for (const id of geregistreerd) assert.ok(id in ctx.DT_DEFAULTS, `module ${id} heeft geen standaardinstellingen in defaults.js`);
  /* Een frame krijgt alleen de blokken voor alle frames: ook die laden zonder de rest, en de modules die in frames
   * werken (thema, tabellen, de Te laat-balie die een notitie invult) melden zich daar aan. */
  const frame = laad(blokken.filter((c) => c.all_frames === true).flatMap((c) => c.js).filter((f) => f !== "content/boot.js"), omgeving());
  /* panel: Alt+D in een frame geeft de opdracht door aan het hoofdvenster. */
  for (const id of ["theme", "panel", "tables", "quickinput", "leerlingdash", "aanwezigexport", "dossier", "melding", "pva", "cb"]) assert.ok(frame.window.DT.module(id), `module ${id} ontbreekt in een frame`);
  for (const id of ["analytics", "lesreg", "opleidingen", "leaderboard", "lestools"]) assert.ok(!frame.window.DT.module(id), `module ${id} hoort niet in een frame`);
});

test("de pagina's van de extensie verwijzen alleen naar bestaande scripts en stijlbladen", () => {
  for (const pagina of [manifest.side_panel.default_path, manifest.options_page]) {
    for (const m of lees(pagina).matchAll(/(?:src|href)="([^"#:]+\.(?:js|css))"/g)) {
      const doel = path.join(ROOT, path.dirname(pagina), m[1]);
      assert.ok(fs.existsSync(doel), `${pagina} verwijst naar ${m[1]}, dat ontbreekt`);
    }
  }
});

test("instellingen: elke module heeft één schakelaar, en elk onderdeel hoort bij een tabblad van de kolom", () => {
  const html = lees(manifest.options_page), ctx = laad("content/defaults.js", {});
  for (const [id] of ctx.DT_MODULES_LIST) {
    const n = html.split(`data-path="${id}.enabled"`).length - 1;
    assert.strictEqual(n, 1, `module ${id}: ${n} schakelaars op de instellingenpagina`);
  }
  const secties = [...html.matchAll(/<section([^>]*)>/g)].map((x) => x[1]);
  for (const a of secties) assert.match(a, /data-blad="(uiterlijk|modules|meer)"/, `sectie zonder tabblad: ${a}`);
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((x) => x[1]);
  assert.deepStrictEqual(ids.filter((x, i) => ids.indexOf(x) !== i), [], "geen dubbele id's");
  /* Elk instelbaar veld verwijst naar een bestaande standaardinstelling. */
  for (const [, pad] of html.matchAll(/data-path="([^"]+)"/g)) {
    const waarde = pad.split(".").reduce((o, k) => (o == null ? undefined : o[k]), ctx.DT_DEFAULTS);
    assert.notStrictEqual(waarde, undefined, `${pad} staat niet in defaults.js`);
  }
  const tabs = [...lees(manifest.side_panel.default_path).matchAll(/role="tab"[^>]*data-blad="([^"]+)"/g)].map((x) => x[1]);
  assert.deepStrictEqual(tabs, ["start", "uiterlijk", "modules", "meer"]);
});

test("het icoon opent de zijkolom: er is geen los menu meer, en de kolom mag van het manifest", () => {
  assert.strictEqual(manifest.action.default_popup, undefined);
  assert.ok(manifest.permissions.includes("sidePanel"));
  assert.ok(!fs.existsSync(path.join(ROOT, "popup")), "de map popup is verwijderd");
});

test("de zijkolom laadt: alle scripts samen, het paneel meldt zich aan en tekent zonder fouten", async () => {
  const pagina = lees(manifest.side_panel.default_path);
  const scripts = [...pagina.matchAll(/<script src="([^"]+)"/g)].map((m) => path.normalize(path.join(path.dirname(manifest.side_panel.default_path), m[1])));
  assert.ok(scripts.includes("sidepanel/paneel.js") && scripts.at(-1) === "sidepanel/start.js");
  const noop = () => {};
  const el = () => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => "" : k === "then" ? undefined : k === "length" ? 0 : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : el()), apply: () => el(), set: () => true });
  const gebeurtenis = { addListener: noop, removeListener: noop };
  const chrome = { runtime: { getManifest: () => manifest, getURL: (u) => u, connect: () => ({ postMessage: noop, onMessage: gebeurtenis, onDisconnect: gebeurtenis }) },
    storage: { sync: { get: async () => ({ settings: { theme: { preset: "paper", mode: "dark" } } }), set: async () => {} }, local: { get: async () => ({}), set: async () => {}, remove: async () => {} }, onChanged: gebeurtenis },
    tabs: { query: async () => [], sendMessage: async () => null, onActivated: gebeurtenis, onUpdated: gebeurtenis, reload: noop }, windows: { getCurrent: async () => ({ id: 7 }) } };
  const fouten = [];
  const document = { hidden: false, body: el(), head: el(), documentElement: el(), addEventListener: noop, querySelector: () => el(), querySelectorAll: () => [], getElementById: () => el(), createElement: () => el(), createTextNode: () => el() };
  const ctx = laad(scripts.slice(0, -1), { window: "zelf", document, chrome, location: { host: "x", origin: "chrome-extension://x", search: "" }, matchMedia: () => ({ matches: true, addEventListener: noop }), navigator: { clipboard: {} }, addEventListener: noop, removeEventListener: noop, postMessage: noop,
    requestAnimationFrame: noop, MutationObserver: function () { this.observe = noop; this.disconnect = noop; }, console: { warn: (...a) => fouten.push(a.join(" ")), info: noop, log: noop, error: (...a) => fouten.push(a.join(" ")) }, confirm: () => false, setInterval: () => 0, clearInterval: noop }, ["DtKolom"]);
  const DT = ctx.DT;
  await DT.loadSettings();
  assert.strictEqual(DT.settings.theme.preset, "paper");
  ctx.uit.DtKolom.thema();
  DT.module("panel").init(DT);
  assert.strictEqual(await ctx.uit.DtKolom.vraag({ vraag: "tabellen" }), null, "zonder Magister-tabblad komt er geen antwoord, en geen fout");
  assert.deepStrictEqual(fouten, []);
});

test("de versie in manifest.json en de kop van README.md zijn gelijk", () => {
  const kop = /\(v([0-9.]+)\)/.exec(lees("README.md").split("\n")[0]);
  assert.strictEqual(kop && kop[1], manifest.version);
});

test("CHANGELOG.md: de huidige versie staat erin, elke versie één keer en de nieuwste bovenaan", () => {
  const versies = [...lees("CHANGELOG.md").matchAll(/^- (\d+)\.(\d+)\.(\d+): /gm)].map((m) => m.slice(1).map(Number));
  const tekst = versies.map((v) => v.join("."));
  assert.ok(tekst.includes(manifest.version), `geen regel "- ${manifest.version}: …" in CHANGELOG.md`);
  assert.strictEqual(new Set(tekst).size, tekst.length, "een versie staat er dubbel in");
  const waarde = (v) => v[0] * 1e6 + v[1] * 1e3 + v[2];
  for (let i = 1; i < versies.length; i++) assert.ok(waarde(versies[i - 1]) > waarde(versies[i]), `${tekst[i - 1]} hoort boven ${tekst[i]}`);
  /* De wijzigingenlijst staat niet meer in de README; het release-script en de workflow lezen CHANGELOG.md. */
  assert.ok(!/^- \d+\.\d+\.\d+: /m.test(lees("README.md")));
  assert.match(lees("scripts/release.sh"), /CHANGELOG\.md/); assert.match(lees(".github/workflows/release.yml"), /CHANGELOG\.md/);
});

test("laadkosten: frames krijgen alleen wat daar werkt, en de grote bibliotheken laden pas op verzoek", () => {
  /* Elk frame van Magister (ook de onzichtbare) laadt de blokken voor alle frames. Wat alleen in het hoofdvenster
   * iets doet staat in een eigen blok; boot.js sluit af in elk frame. */
  assert.ok(blokken.length >= 3 && blokken[0].all_frames === true && blokken.at(-1).all_frames === true, "het eerste en laatste blok gelden voor alle frames");
  assert.strictEqual(isolated.at(-1), "content/boot.js", "boot.js start de modules als alles geladen is");
  assert.deepStrictEqual(isolated.slice(0, 2), ["content/defaults.js", "content/core.js"]);
  assert.ok(new Set(isolated).size === isolated.length, "geen bestand staat twee keer in het manifest");
  const top = blokken.filter((c) => c.all_frames !== true).flatMap((c) => c.js), frames = blokken.filter((c) => c.all_frames === true).flatMap((c) => c.js);
  assert.ok(top.length > 20 && top.includes("content/modules/analytics.js") && top.includes("dashboard/app.js") && top.includes("content/kolom.js"));
  const kb = (lijst) => Math.round(lijst.reduce((s, f) => s + fs.statSync(path.join(ROOT, f)).size, 0) / 1024);
  assert.ok(kb(frames) < 1000, `een frame laadt ${kb(frames)} kB; dat was 2,7 MB en blijft onder 1 MB`);
  assert.ok(!isolated.some((f) => f.startsWith("lib/")), "de bibliotheken staan niet in het manifest");
  assert.ok(manifest.permissions.includes("scripting"), "background.js zet een bibliotheek in het frame dat erom vraagt");
  for (const lib of ["lib/xlsx.full.min.js", "lib/d3.min.js"]) assert.ok(lees("background.js").includes(`"${lib}"`) && fs.existsSync(path.join(ROOT, lib)));

  /* Een module voor het hoofdvenster stopt in een frame meteen; een bestand voor alle frames mag dus niet leunen
   * op iets wat alleen in het hoofdvenster bestaat (een naam op het hoogste niveau of een module). */
  const namen = new Map(), ids = new Map();
  for (const b of top) {
    const bron = lees(b);
    for (const m of bron.matchAll(/^(?:async\s+)?(?:function\s+|const\s+|let\s+|var\s+|class\s+)([A-Za-z_$][\w$]*)/gm)) namen.set(m[1], b);
    for (const m of bron.matchAll(/DT\.register\(\{\s*id:\s*"([^"]+)"/g)) ids.set(m[1], b);
    if (b.startsWith("content/modules/") && /DT\.register\(\{/.test(bron)) assert.match(bron, /init\(DT\) \{\s*if \(!DT\.isTop\) return/, `${b} staat in het blok voor het hoofdvenster, maar init() stopt niet meteen in een frame`);
  }
  const lokaal = { "content/modules/melding.js": ["klasOf"] };   // een eigen naam binnen een functie, niet die van jarig.js
  const fout = [];
  for (const b of frames) {
    const bron = lees(b).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    for (const [naam, van] of namen) {
      if (naam.length < 3 || (lokaal[b] || []).includes(naam)) continue;
      const re = new RegExp(`(?<![\\w$.'"\`-])${naam.replace(/\$/g, "\\$")}(?![\\w$'"\`-])`, "g");
      for (const m of bron.matchAll(re)) if (!/typeof\s+$/.test(bron.slice(Math.max(0, m.index - 12), m.index))) { fout.push(`${b} gebruikt ${naam} uit ${van}`); break; }
    }
    for (const [id, van] of ids) if (new RegExp(`DT\\.module\\("${id}"\\)`).test(bron)) fout.push(`${b} gebruikt module ${id} uit ${van}`);
  }
  assert.deepStrictEqual(fout, []);
});

test("DT.lib: laadt een bibliotheek één keer via de achtergrond, en meldt het als dat niet lukt", async () => {
  const berichten = [], toasts = []; let antwoord = { ok: true }, zet = true;
  const env = { document: { documentElement: {}, addEventListener() {}, querySelector: () => null }, location: { href: "https://school.magister.net/op/", host: "school.magister.net", origin: "https://school.magister.net", hash: "", pathname: "/op/" },
    addEventListener() {}, removeEventListener() {}, history: {}, sessionStorage: { getItem: () => null, setItem() {} }, localStorage: { getItem: () => null, setItem() {} },
    chrome: { runtime: { getManifest: () => manifest, getURL: (u) => u, onMessage: { addListener() {} }, sendMessage: async (m) => { berichten.push(m); if (zet && antwoord.ok) ctx[m.naam === "xlsx" ? "XLSX" : "d3"] = {}; return antwoord; } }, storage: { sync: { get: async () => ({}) }, local: { get: async () => ({}) }, onChanged: { addListener() {} } } } };
  const ctx = laad(["content/defaults.js", "content/core.js"], { ...env, window: "zelf" });
  const DT = ctx.window.DT; DT.toast = (m) => toasts.push(m);
  const eerst = DT.lib("xlsx"), tegelijk = DT.lib("xlsx");
  assert.strictEqual(await eerst, true); assert.strictEqual(await tegelijk, true);
  assert.strictEqual(await DT.lib("xlsx"), true);
  assert.strictEqual(berichten.length, 1, "één bericht, ook bij twee aanvragen tegelijk en daarna");
  assert.strictEqual(berichten[0].type, "lib"); assert.strictEqual(berichten[0].naam, "xlsx");
  antwoord = { ok: false, fout: "Cannot access contents of the page" };
  assert.strictEqual(await DT.lib("d3"), false);
  assert.match(toasts[0], /grafieken laden lukte niet/);
  antwoord = { ok: true };
  assert.strictEqual(await DT.lib("d3"), true, "na een mislukte poging mag het opnieuw");
  assert.strictEqual(await DT.lib("iets-anders"), false);
});
