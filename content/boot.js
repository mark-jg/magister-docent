/* Opstarten: instellingen laden, modules starten, en live reageren op wijzigingen uit de instellingenpagina. */
(async () => {
  // Frames zonder body of head (zoals Magisters sessie-iframe) hebben niets te themen.
  if (!document.body || !document.head) return;
  /* Staan er twee versies tegelijk aan (bijvoorbeeld de gewone en de ontwikkelversie), dan zou alles dubbel
   * verschijnen. De tweede start niet en meldt het. */
  const eerste = document.documentElement.dataset.dtExt;
  if (eerste && eerste !== chrome.runtime.id) {
    if (DT.isTop) setTimeout(() => DT.toast(`Er staan twee versies van Docent Tools aan. Versie ${DT.version} is nu niet actief: zet op chrome://extensions één van de twee uit en herlaad dit tabblad.`, "err", 15000), 1500);
    return;
  }
  document.documentElement.dataset.dtExt = chrome.runtime.id;
  await DT.loadSettings();
  DT.startAll();

  /* Opdrachten van de sneltoetsen (via background.js) en van de knoppen in de zijkolom. Chrome stuurt een opdracht
   * naar álle frames van het tabblad. Zijkolom en thema horen bij het tabblad als geheel: alleen het hoofdvenster
   * reageert (anders wisselt het thema één keer per frame). Dit hoort bij geen enkele module: het stond in Sneller
   * invoeren en viel weg als die uit stond. */
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type !== "command") return;
    if ((msg.command === "toggle-panel" || msg.command === "toggle-theme") && !DT.isTop) return;
    DT.opdracht(msg.command, { stil: !DT.isTop });
  });
  /* Dezelfde opdrachten als toets op de pagina (uit te zetten met "Sneltoetsen op de pagina"); Esc sluit de Inspector. */
  document.addEventListener("keydown", (e) => {
    if (DT.settings.quickinput?.shortcuts === false) return;
    if (e.key === "Escape") { DT.module("inspector")?.stop(DT); return; }
    if (!e.altKey || e.ctrlKey || e.metaKey) return;
    const opdracht = { d: "toggle-panel", t: "toggle-theme", i: "inspector", e: "export" }[DT.keyOf(e)];
    if (opdracht) { e.preventDefault(); DT.opdracht(opdracht); }
  }, true);

  chrome.storage.onChanged.addListener(async (changes, area) => {
    if (area !== "sync" || !changes.settings) return;
    await DT.loadSettings();
    DT.startAll();
    DT.notify();
    document.dispatchEvent(new CustomEvent("dt:settings"));
  });
  if (DT.isTop) console.info(`[Docent Tools voor Magister] v${DT.version} actief`);
})();
