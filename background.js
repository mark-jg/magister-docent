importScripts("content/defaults.js", "dashboard/data.js", "content/bron-opslag.js");   // data.js: DashOpslag, de opslag van het aanwezigheidsdashboard

/* ---------- Updates via GitHub Releases ----------
 * Een uitgepakte extensie kan zichzelf niet vervangen. Wat wél kan: periodiek de nieuwste
 * release op GitHub opvragen (alleen het versienummer en de downloadlink, er gaat niets
 * over de gebruiker mee), een badge op het icoon zetten en in de zijkolom de knop Bijwerken tonen. Uit te zetten in de instellingen (updates.check).
 */
const REPO = "mark-jg/magister-docent";
const RELEASES_API = `https://api.github.com/repos/${REPO}/releases/latest`;
const RELEASES_PAGE = `https://github.com/${REPO}/releases`;
const REPO_API = `https://api.github.com/repos/${REPO}`;
const ALARM = "dt-update-check";
const CHECK_INTERVAL_MIN = 6 * 60;

/* De repo is openbaar: controleren en bijwerken werkt zonder token. Een fine-grained token
 * (alleen Contents: lezen) is optioneel, bijvoorbeeld tegen de limiet van GitHub voor anonieme
 * aanroepen; het staat in chrome.storage.local (dit apparaat) en gaat alleen naar api.github.com. */
async function getToken() {
  return ((await chrome.storage.local.get("ghToken")).ghToken || "").trim();
}

function ghHeaders(token, accept = "application/vnd.github+json") {
  const h = { Accept: accept, "X-GitHub-Api-Version": "2022-11-28" };
  if (token) h.Authorization = `Bearer ${token}`;
  return h;
}

function cmpVersion(a, b) {
  const pa = String(a).split(".").map((n) => parseInt(n, 10) || 0);
  const pb = String(b).split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d;
  }
  return 0;
}

async function updatesEnabled() {
  const { settings } = await chrome.storage.sync.get("settings");
  return settings?.updates?.check !== false;
}

function scheduleUpdateCheck() {
  chrome.alarms.create(ALARM, { delayInMinutes: 1, periodInMinutes: CHECK_INTERVAL_MIN });
}

/* Ontwikkelmap herkennen: package.json zit niet in de zip van een release, alleen in een map die uit git komt
 * (de dev-map, of een git clone). Zo'n map werk je bij met git; de updater blijft er dan af, er wordt niet op
 * updates gecontroleerd en het icoon krijgt het label DEV, zodat je ziet welke versie je voor je hebt. */
let devBelofte = null;
function isDev() {
  return devBelofte ||= fetch(chrome.runtime.getURL("package.json")).then((r) => r.ok, () => false);
}
async function devLabel() {
  const dev = await isDev();
  await chrome.storage.local.set({ dev });
  if (!dev) return false;
  await chrome.action.setBadgeText({ text: "DEV" });
  await chrome.action.setBadgeBackgroundColor({ color: "#AF52DE" });
  await chrome.action.setTitle({ title: `Docent Tools voor Magister ${chrome.runtime.getManifest().version} (ontwikkelversie)` });
  return true;
}

async function setBadge(on) {
  if (await isDev()) return;   // het label DEV blijft staan
  await chrome.action.setBadgeText({ text: on ? "1" : "" });
  if (on) await chrome.action.setBadgeBackgroundColor({ color: "#E8B84A" });
}

async function checkForUpdate(force = false) {
  const current = chrome.runtime.getManifest().version;
  if (await devLabel()) {
    const info = { current, latest: null, available: false, dev: true, checkedAt: Date.now(), error: null };
    await chrome.storage.local.set({ update: info });
    return info;
  }
  if (!force && !(await updatesEnabled())) {
    await setBadge(false);
    return { current, disabled: true };
  }
  const prev = (await chrome.storage.local.get("update")).update || {};
  const token = await getToken();
  let info;
  try {
    const res = await fetch(RELEASES_API, { headers: ghHeaders(token), cache: "no-store" });
    if (res.status === 401) {
      throw new Error("het GitHub-token is ongeldig of verlopen");
    } else if (res.status === 403 || res.status === 429) {
      throw new Error("GitHub-limiet bereikt, probeer het later opnieuw");
    } else if (res.status === 404) {
      // Óf er is nog geen release, óf we hebben geen toegang tot de (privé) repo.
      const repo = await fetch(REPO_API, { headers: ghHeaders(token), cache: "no-store" });
      if (!repo.ok) {
        throw new Error(token
          ? "het token geeft geen toegang tot deze repo (controleer repo en rechten)"
          : "GitHub gaf geen toegang tot de repo (tijdelijke limiet of de repo is niet bereikbaar); probeer later opnieuw of vul een GitHub-token in (zijkolom › Meer › Updates)");
      }
      info = { current, latest: null, available: false, page: RELEASES_PAGE, zip: null, zipApi: null, zipName: null, hasToken: Boolean(token), checkedAt: Date.now(), error: null };
    } else if (!res.ok) {
      throw new Error(`GitHub antwoordde met ${res.status}`);
    } else {
      const rel = await res.json();
      const latest = String(rel.tag_name || "").replace(/^v/i, "");
      const asset = (rel.assets || []).find((a) => /\.zip$/i.test(a.name));
      const som = asset && (rel.assets || []).find((a) => a.name === `${asset.name}.sha256`);   // controlegetal van de zip
      info = {
        current,
        latest,
        available: Boolean(latest) && cmpVersion(latest, current) > 0,
        page: rel.html_url || RELEASES_PAGE,
        zip: asset?.browser_download_url || null,
        zipApi: asset?.url || null,
        zipName: asset?.name || null,
        sha: som?.browser_download_url || null,
        shaApi: som?.url || null,
        hasToken: Boolean(token),
        notes: String(rel.body || "").slice(0, 1500),
        publishedAt: rel.published_at || null,
        checkedAt: Date.now(),
        error: null
      };
    }
  } catch (e) {
    info = { ...prev, current, available: Boolean(prev.latest) && cmpVersion(prev.latest, current) > 0, hasToken: Boolean(token), checkedAt: Date.now(), error: String(e?.message || e) };
  }
  await chrome.storage.local.set({ update: info });
  await setBadge(Boolean(info.available));
  return info;
}

/* Het aanwezigheidsdashboard mag gegevens op deze computer bewaren (IndexedDB van de extensie), met een
 * bewaartermijn. Het dashboard zelf staat binnen Magister en bewaart via het bericht "dashOpslag" hieronder. Wat over
 * de termijn is, gaat hier weg, ook als het dashboard dicht is: bij het starten van de browser en bij elke wekker. */
function dashboardOpruimen() {
  DashOpslag.onderhoud().catch((e) => console.warn("[Docent Tools] dashboardgegevens opruimen", e));
  BronOpslag.ruimOp().catch((e) => console.warn("[Docent Tools] bewaarde lessen opruimen", e));
}
chrome.alarms.onAlarm.addListener((alarm) => { if (alarm.name === ALARM) { checkForUpdate(); dashboardOpruimen(); } });
chrome.runtime.onStartup.addListener(() => { scheduleUpdateCheck(); checkForUpdate(); dashboardOpruimen(); });

/* ---------- Zijkolom ----------
 * Het paneel, de updates en de instellingen staan in de zijkolom van de browser (sidepanel/). Een klik op het
 * icoon opent hem. De kolom meldt zich hier per venster aan, zodat Alt+D hem ook weer kan sluiten en een ander
 * onderdeel hem een tabblad kan laten tonen. De browser opent de kolom alleen direct na een klik of toets:
 * daarom hier nergens eerst wachten (await) vóór chrome.sidePanel.open. */
chrome.sidePanel?.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
const kolommen = new Map();   // venster -> verbinding met de open kolom
const straks = new Map();     // venster -> { blad, anker } om te tonen zodra de kolom open is
chrome.runtime.onConnect.addListener((lijn) => {
  if (lijn.name !== "dt-kolom") return;
  let venster = null;
  lijn.onMessage.addListener((m) => {
    if (m?.windowId == null) return;
    venster = m.windowId; kolommen.set(venster, lijn);
    const wens = straks.get(venster);
    if (wens) { straks.delete(venster); lijn.postMessage({ type: "toon", ...wens }); }
  });
  lijn.onDisconnect.addListener(() => { if (venster != null && kolommen.get(venster) === lijn) kolommen.delete(venster); });
});
function zijkolom(windowId, { alleenOpenen = false, blad = null, anker = "" } = {}) {
  if (windowId == null || !chrome.sidePanel) return chrome.runtime.openOptionsPage();
  const open = kolommen.get(windowId);
  if (open) {
    try { open.postMessage(blad ? { type: "toon", blad, anker } : alleenOpenen ? { type: "toon", blad: "start" } : { type: "sluit" }); } catch {}
    return;
  }
  if (blad) straks.set(windowId, { blad, anker });
  chrome.sidePanel.open({ windowId }).catch(() => { straks.delete(windowId); if (blad === "instellingen") chrome.runtime.openOptionsPage(); });
}

/* ---------- Sneltoetsen ---------- */
// Alt+D opent of sluit de zijkolom; de andere sneltoetsen gaan door naar het actieve Magister-tabblad.
chrome.commands.onCommand.addListener(async (command, actief) => {
  if (command === "toggle-panel") return zijkolom(actief?.windowId);
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.url || !tab.url.includes("magister.net")) return;
  chrome.tabs.sendMessage(tab.id, { type: "command", command }).catch(() => {});
});

/* ---------- Installatie en herladen ---------- */
chrome.runtime.onInstalled.addListener(async ({ reason, previousVersion }) => {
  scheduleUpdateCheck();
  checkForUpdate();
  // Na een (zelf)update: één keer "Bijgewerkt van X naar Y" in het menu tonen.
  const current = chrome.runtime.getManifest().version;
  if (reason === "update" && previousVersion && previousVersion !== current) {
    await chrome.storage.local.set({ justUpdated: { from: previousVersion, to: current, at: Date.now() } });
  }
  if (reason !== "install") return;
  const { settings } = await chrome.storage.sync.get("settings");
  if (settings) return;
  await chrome.storage.sync.set({ settings: structuredClone(globalThis.DT_DEFAULTS) });
});

/* ---------- Berichten van de zijkolom, de instellingen en de pagina ---------- */
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  switch (msg?.type) {
    case "zijkolom":   // het handvat of Alt+D op de pagina
      zijkolom(sender.tab?.windowId, { alleenOpenen: msg.alleenOpenen === true });
      return false;
    case "dashOpslag":   // het aanwezigheidsdashboard (een pagina binnen Magister) bewaart in de opslag van de extensie
      DashOpslag.voerUit(msg.op, Array.isArray(msg.args) ? msg.args : [])
        .then((r) => sendResponse({ ok: true, r }), (e) => sendResponse({ ok: false, fout: String(e?.message || e) }));
      return true;
    case "bron": {   // de gedeelde opslag van Analytics (DtBron in content/modules/bron.js); alleen de eigen school
      let host = ""; try { host = new URL(sender.url || sender.tab?.url || "").host; } catch {}
      if (!/(^|\.)magister\.net$/.test(host)) { sendResponse({ ok: false, fout: "onbekende school" }); return false; }
      BronOpslag.voerUit(msg.op, Array.isArray(msg.args) ? msg.args : [], host)
        .then((r) => sendResponse({ ok: true, r }), (e) => sendResponse({ ok: false, fout: String(e?.message || e) }));
      return true;
    }
    case "lib": {   // een grote bibliotheek, pas geladen als een functie hem nodig heeft (DT.lib in core.js)
      const bestand = { xlsx: "lib/xlsx.full.min.js", d3: "lib/d3.min.js" }[msg.naam];
      if (!bestand || sender.tab?.id == null) { sendResponse({ ok: false, fout: "onbekende bibliotheek" }); return false; }
      chrome.scripting.executeScript({ target: { tabId: sender.tab.id, frameIds: [sender.frameId ?? 0] }, files: [bestand] })
        .then(() => sendResponse({ ok: true }), (e) => sendResponse({ ok: false, fout: String(e?.message || e) }));
      return true;
    }
    case "openOptions":
      zijkolom(sender.tab?.windowId, { blad: "instellingen", anker: msg.anker || "" });
      return false;
    case "checkUpdate":
      checkForUpdate(true).then(sendResponse);
      return true; // asynchroon antwoord
    case "setToken":
      chrome.storage.local.set({ ghToken: String(msg.token || "").trim() }).then(() => checkForUpdate(true)).then(sendResponse);
      return true;
    case "getDownloadHeaders":
      // Voor de updater (options/updater.js): headers om de zip via de API op te halen.
      getToken().then((t) => sendResponse(ghHeaders(t, "application/octet-stream")));
      return true;
  }
  return false;
});
