/* De instellingenpagina (options/options.js): bewaren schrijft alleen wat hier is gewijzigd, zodat een keuze die
 * intussen elders is gemaakt (op de pagina of in de zijkolom) blijft staan. */
const { test } = require("node:test"), assert = require("node:assert");
const { laad, tik, kaal } = require("./hulp");

function pagina(bewaard) {
  const element = (extra = {}) => ({ dataset: {}, style: {}, options: [], hidden: false, value: "", textContent: "", classList: { add() {}, remove() {}, contains: () => false },
    append() {}, replaceChildren() {}, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], setAttribute() {}, getAttribute: () => null, click() {}, focus() {}, ...extra });
  const opId = new Map(), luisteraars = {}, gewijzigd = [];
  const velden = [
    element({ dataset: { path: "jarig.dagen" }, type: "text" }),
    element({ dataset: { path: "theme.mode" }, type: "select-one" }),
    element({ dataset: { path: "tables.enabled" }, type: "checkbox", checked: false })
  ];
  const document = { documentElement: element(), body: element(), activeElement: null, visibilityState: "visible",
    getElementById: (id) => opId.get(id) || opId.set(id, element({ id })).get(id), createElement: () => element(),
    querySelector: () => null, querySelectorAll: (s) => (s === "[data-path]" ? velden : []), addEventListener: (naam, f) => { luisteraars[naam] = f; } };
  const chrome = { runtime: { getManifest: () => ({ version: "test" }), sendMessage: async () => null, onMessage: { addListener() {} } }, tabs: { query: async () => [] },
    storage: { local: { get: async () => ({}) }, onChanged: { addListener: (f) => gewijzigd.push(f) },
      sync: { get: async () => structuredClone(bewaard), set: async (wat) => { bewaard.settings = structuredClone(wat.settings); } } } };
  const DtPseudo = { laad: async () => null, vingerafdruk: async () => "" };
  laad(["content/defaults.js", "options/options.js"], { document, chrome, DtPseudo, URLSearchParams, location: { search: "", hash: "" }, addEventListener() {}, window: { addEventListener() {} }, confirm: () => true });
  return { velden, bewaard, typ: (veld, waarde) => { veld.value = waarde; luisteraars.input({ target: veld }); }, elders: (settings) => gewijzigd.forEach((f) => f({ settings: { newValue: settings } }, "sync")) };
}

test("bewaren: alleen het gewijzigde veld gaat over de nieuwste opslag heen", async () => {
  const bewaard = { settings: { jarig: { dagen: 14 }, hoofdmenu: { volgorde: [] } } };
  const p = pagina(bewaard);
  await tik();
  assert.strictEqual(p.velden[0].value, 14);
  /* Intussen zet de pagina het menu in een andere volgorde (de instellingenpagina heeft dat nog niet gezien). */
  bewaard.settings.hoofdmenu.volgorde = ["cijfers", "agenda"];
  p.typ(p.velden[0], "7");
  await tik(500);
  assert.strictEqual(bewaard.settings.jarig.dagen, "7");
  assert.deepStrictEqual(kaal(bewaard.settings.hoofdmenu.volgorde), ["cijfers", "agenda"], "de menuvolgorde van de pagina is niet teruggezet");
});

test("een wijziging van elders verschijnt in de velden, behalve in wat hier nog op bewaren wacht", async () => {
  const p = pagina({ settings: { jarig: { dagen: 14 }, theme: { mode: "light", versie: 2 } } });
  await tik();
  p.typ(p.velden[0], "30");   // nog niet bewaard (wacht 400 ms)
  p.elders({ jarig: { dagen: 14 }, theme: { mode: "dark", versie: 2 }, tables: { enabled: false } });
  assert.strictEqual(p.velden[1].value, "dark", "Alt+T op de pagina is hier te zien");
  assert.strictEqual(p.velden[2].checked, false);
  assert.strictEqual(p.velden[0].value, "30", "wat je net typte blijft staan");
  await tik(500);
  assert.strictEqual(p.bewaard.settings.jarig.dagen, "30");
  assert.strictEqual(p.bewaard.settings.theme.mode, "light", "een veld dat hier niet is aangeraakt wordt niet geschreven (de opslag zelf is in deze test niet door 'elders' gewijzigd)");
});
