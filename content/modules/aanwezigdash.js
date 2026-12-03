/* Aanwezigheidsdashboard: de kant van Magister.
 *
 * Het dashboard is een subpagina van Aanwezigheid, binnen Magister zelf (zoals Lesregistraties en de Te laat-balie):
 * Magisters tegels maken plaats voor de pagina, met Magisters eigen kop, kruimelpad en tabbladen. De pagina en het
 * gekozen tabblad staan in het adres (#/aanwezigheid?dt=aanwezigdash&dt.tab=…), dus Terug en Vooruit in de browser
 * werken, en na herladen staat het dashboard er weer. Dit bestand doet drie dingen:
 *   1. De ingangen: een item onder Aanwezigheid in het hoofdmenu en een tegel op de pagina Aanwezigheid (en via
 *      kolom.js en navigation.js de zijkolom en het commandopalet).
 *   2. Openen en sluiten van de pagina; de pagina zelf staat in dashboard/app.js (Dash).
 *   3. Het ophalen: de klassen en de gegevens van één klas, met dezelfde aanroepen als de aanwezigheidsexport en de
 *      Bespreeklijst (leerlingen zoeken, per leerling registraties en rooster via vzBron, tellen met vzStats, rijen
 *      per les met DtLesmomenten.bouw) en met dezelfde controle. Er komt geen nieuwe API-route bij.
 * Alles blijft in dit tabblad; alleen "Lokaal bewaren" zet gegevens (via de achtergrond) in de opslag van de extensie. */
var DtDashPak = (() => {
  "use strict";
  /* Wat een les voor een student was, zoals het dashboard het telt. Geen registratie en een registratie van een
   * onbekende soort tellen als aanwezig, net als op het tabblad "Per leerling". */
  const REG = { "Aanwezig": "aanwezig", "Te laat": "te_laat", "Ziek": "ziek", "Absent geoorloofd": "geoorloofd", "Absent ongeoorloofd": "ongeoorloofd", "Uitgestuurd": "uitgestuurd",
    "Vrijgesteld": "vrijgesteld", "Geen registratie": "aanwezig", "Onbekend": "aanwezig" };

  /* maak({ klas, van, tot, studenten, lm, check, versie })
   *   studenten: [{ id, naam, stam, totaal }] in de volgorde van DtLesmomenten.bouw; totaal is de rij van
   *   "Per leerling" (cijfers(S.totaal)) of null als de student niet op te halen was.
   *   lm: het antwoord van DtLesmomenten.bouw. Datums gaan als milliseconden mee (een bericht kent geen Date). */
  function maak({ klas, van, tot, studenten, lm, check, versie = "" }) {
    const lessen = [], plek = new Map(), regs = [];
    for (const r of lm.rijen) {
      let i = plek.get(r.sleutel);
      if (i == null) {
        i = lessen.length; plek.set(r.sleutel, i);
        lessen.push([r.sleutel, r.id ?? "", r.begin.getTime(), r.einde.getTime(), r.periode || "", r.vakcode || "", r.vaknaam || "", r.docent || "", r.docentnaam || "", r.opAfspraak ? 1 : 0]);
      }
      regs.push([r.ll, i, r.vervallen ? "vervallen" : (REG[r.registratie] || "aanwezig")]);
    }
    return { v: 1, klas, van: van.getTime(), tot: tot.getTime(), opgehaald: Date.now(), versie,
      studenten: studenten.map((s) => ({ id: s.id, naam: s.naam, stam: String(s.stam ?? ""),
        totaal: s.totaal ? { telt: +s.totaal[1] || 0, aanwezig: +s.totaal[2] || 0, gemist: +s.totaal[4] || 0, ziek: +s.totaal[5] || 0, vrij: +s.totaal[9] || 0 } : null })),
      lessen, regs, check: { ok: check.ok, verschillen: check.verschillen },
      info: { zonderAanwezig: !!lm.info.zonderAanwezig, geenRegistratie: lm.info.geenRegistratie || 0, nietInRooster: lm.info.nietInRooster || 0, vervallen: lm.info.vervallen || 0 } };
  }
  return { maak, REG };
})();

DT.register({
  id: "aanwezigdash",
  /* Lijngrafiek met punten, 24 bij 24 (hoofdmenu) en in Magisters tweekleurige stijl (tegel). */
  ICOON: `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M4 4v16h16M8 15l3.5-4 3 2.5L19 8"/></svg>`,
  TEGEL: `<path fill="var(--sl-icon-fill-accent)" d="M64 64h384v384H64z"></path><path fill="var(--sl-icon-fill-default)" d="M48 48h32v384h384v32H48zM150 370l-28-22 92-118 76 60 94-132 30 22-116 162-78-62z"></path>`,

  OP_AANWEZIGHEID: /^#\/aanwezigheid\/?$/,
  init(DT) {
    if (!DT.isTop) return;
    this._stop = DT.observe(() => this.mount(DT), { debounce: 300, poll: 1500 });
    /* Een andere pagina van Magister: het dashboard sluit. De geladen klassen blijven in het geheugen staan. */
    this._hash = () => { if (this._pagina && !this.OP_AANWEZIGHEID.test(DT.route.pad())) this.sluit(true); };
    window.addEventListener("hashchange", this._hash);
    /* Terug en Vooruit in de browser: het dashboard en zijn tabbladen zijn stappen in de geschiedenis (DT.route). */
    this._routeStop = DT.route.luister("aanwezigdash", (r) => {
      if (!r) return this.sluit(true);
      if (!this._pagina) return this.mount(DT);
      if (r.tab && r.tab !== Dash.actief) Dash.toon(r.tab);
    });
  },
  destroy() {
    this._stop && this._stop(); window.removeEventListener("hashchange", this._hash); this._routeStop && this._routeStop();
    this.sluit();
    document.querySelectorAll("#dt-menu-aanwezigdash").forEach((x) => x.remove());
    try { DT.deepQueryAll("#dt-ad-tegel").forEach((el) => el.remove()); } catch {}
  },

  /* Opent het dashboard. Vanaf een andere pagina (hoofdmenu, zijkolom, commandopalet): eerst naar Aanwezigheid, en
   * daar opent mount() de pagina. */
  async open(DT) {
    if (this._pagina || this._bezig) return;
    const tiles = document.querySelector("mg-att-tiles");
    if (!this.OP_AANWEZIGHEID.test(DT.route.pad()) || !tiles) {
      try { sessionStorage.setItem("dt-ad-open", "1"); } catch {}
      if (!this.OP_AANWEZIGHEID.test(DT.route.pad())) location.hash = "#/aanwezigheid";
      return;
    }
    if (typeof Dash === "undefined") return DT.toast("Het Aanwezigheidsdashboard is niet geladen; herlaad dit tabblad.", "err", 6000);
    this._bezig = true;
    try {
      tiles.parentElement?.classList.add("dt-ad-open");
      this._pagina = await Dash.open(tiles, { tab: DT.route.nu("aanwezigdash")?.tab || "", opSluit: () => this.sluit() });
    } catch (e) {
      console.error("[Docent Tools] aanwezigheidsdashboard", e);
      this.sluit(true);
      DT.toast(`Het Aanwezigheidsdashboard openen lukte niet: ${e?.message || e}`, "err", 6000);
    } finally { this._bezig = false; }
  },
  /* stil: niets aan de geschiedenis doen (de pagina verdween of het adres wisselde). */
  sluit(stil = false) {
    if (!stil && this._pagina && DT.route.nu("aanwezigdash")) DT.route.zet(null);
    if (typeof Dash !== "undefined") Dash.sluit();
    this._pagina = null;
    document.querySelectorAll(".dt-ad-open").forEach((el) => el.classList.remove("dt-ad-open"));
  },

  mount(DT) {
    this.menu(DT);
    const tiles = document.querySelector("mg-att-tiles"), opPlek = this.OP_AANWEZIGHEID.test(DT.route.pad()) && !!tiles;
    if (this._pagina && (!this._pagina.isConnected || !tiles)) this.sluit(true);
    /* Na Terug, Vooruit of herladen: het adres zegt dat het dashboard open staat. */
    if (!this._pagina && !this._bezig && DT.route.nu("aanwezigdash") && opPlek) this.open(DT);
    let wil = false; try { wil = sessionStorage.getItem("dt-ad-open") === "1"; } catch {}
    if (wil && opPlek && !this._pagina) { try { sessionStorage.removeItem("dt-ad-open"); } catch {} this.open(DT); }
    const wrap = DT.deepQuery("att-attendance-dashboard")?.shadowRoot?.querySelector(".wrapper");
    DT.navTegel(wrap, { id: "dt-ad-tegel", titel: "Aanwezigheidsdashboard", tekst: "Klassen, vakken, docenten en studenten in één overzicht", icoon: this.TEGEL, open: () => this.open(DT) });
  },

  /* Het menu-item. Heeft Aanwezigheid in het hoofdmenu een eigen lijst met onderdelen, dan komt het daarin (een kopie
   * van een bestaand onderdeel, zodat de opmaak klopt). Anders komt het als eigen item direct onder Aanwezigheid. */
  menu(DT) {
    const ul = document.querySelector("ul.main-menu");
    if (!ul || ul.querySelector("#dt-menu-aanwezigdash")) return;
    const tekst = (li) => { const a = [...li.children].find((c) => c.localName === "a"); return a ? (a.querySelector("span.caption") || a).textContent.replace(/\s+/g, " ").trim() : ""; };
    const hoofd = [...ul.querySelectorAll(":scope > li")].find((li) => /^aanwezigheid$/i.test(tekst(li)));
    const sub = hoofd && hoofd.querySelector(":scope > ul, :scope > div > ul");
    const bron = sub && [...sub.querySelectorAll(":scope > li")].filter((li) => [...li.children].some((c) => c.localName === "a")).pop();
    if (bron) {
      const li = bron.cloneNode(true);
      for (const n of [li, ...li.querySelectorAll("*")]) for (const a of [...n.attributes]) if (/^(id|ng-|data-ng-|ui-|data-ui-|target|title|aria-current)/.test(a.name)) n.removeAttribute(a.name);
      li.id = "dt-menu-aanwezigdash"; li.classList.remove("active", "selected");
      const a = [...li.children].find((c) => c.localName === "a");
      a.setAttribute("href", "#/aanwezigheid"); a.setAttribute("title", "Aanwezigheidsdashboard (Docent Tools)"); a.classList.remove("active", "selected");
      const kop = a.querySelector("span.caption") || [...a.children].find((c) => c.localName === "span");
      if (kop) kop.textContent = "Aanwezigheidsdashboard"; else a.textContent = "Aanwezigheidsdashboard";
      a.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); this.open(DT); }, true);
      sub.append(li);
      return;
    }
    const li = DT.menuItem({ id: "dt-menu-aanwezigdash", titel: "Aanwezigheidsdashboard", tip: "Aanwezigheidsdashboard (Docent Tools)", icoon: this.ICOON, href: "#/aanwezigheid", klik: () => this.open(DT) });
    if (li && hoofd && hoofd.nextElementSibling !== li) hoofd.after(li);
  },

  /* ---------- ophalen voor het dashboard ---------- */
  ymd(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; },

  /* De klassen die je in Magister kunt zien (de lijst van het leerlingenoverzicht), en je eigen periodes. */
  async klassen(DT) {
    const peil = this.ymd(new Date());
    let r = await DT.api(`/api/leerlingen/zoeken/filters?q=**&peildatum=${peil}`, { full: true, timeout: 12000 });
    let klassen = r.status === 200 ? (r.json?.klassen || []) : [];
    if (!klassen.length) { r = await DT.api(`/api/leerlingen/zoeken/filters?q=**&rol=Docent&peildatum=${peil}`, { full: true, timeout: 12000 }); klassen = r.status === 200 ? (r.json?.klassen || []) : []; }
    if (!klassen.length) throw new Error(r.status === 200 ? "Geen klassen gevonden in Magister." : `De klassen ophalen lukte niet (Magister antwoordde ${r.status || "niet"}). Log opnieuw in bij Magister en probeer het nog eens.`);
    klassen.sort((a, b) => String(a.naam).localeCompare(String(b.naam), "nl", { numeric: true }));
    const nu = new Date(), sj = new Date(nu.getFullYear() - (nu.getMonth() < 7 ? 1 : 0), 7, 1);
    return { klassen: klassen.map((k) => ({ naam: String(k.naam), aantal: k.aantal || 0 })), schooljaar: sj.getTime(),
      periodes: (DT.periodes?.() || []).map((p) => ({ id: p.id, naam: p.naam, begin: p.begin.getTime(), einde: p.einde.getTime() })) };
  },

  /* Eén klas over een periode. voortgang(i, n, tekst) wordt na elke leerling aangeroepen; gooit die een fout
   * (Annuleren), dan stopt het ophalen. */
  async haal(DT, { klas, van, tot }, voortgang) {
    const X = DT.module("aanwezigexport");
    if (!X || typeof vzBron === "undefined" || typeof DtLesmomenten === "undefined") throw new Error("De aanwezigheidsexport is niet geladen; herlaad het Magister-tabblad.");
    const periode = { van: new Date(van), tot: new Date(Math.min(tot, Date.now())) };
    const peil = this.ymd(new Date());
    let i = 0, n = 0;
    const api = (url) => DT.apiRetry(url, { opWachten: () => voortgang(i, n, "even wachten, Magister vraagt om rustiger aan te doen…") });
    const z = await api(`/api/leerlingen/zoeken?q=**&top=300&skip=0&peildatum=${peil}&klassen=${encodeURIComponent(klas)}&velden=stamnummer&velden=naam`);
    const items = DT.lijst(z);
    if (!items) throw new Error(`De leerlingen van ${klas} ophalen lukte niet (Magister antwoordde ${z?.status || "niet"}).`);
    const lln = items.map((x) => ({ id: x.id, naam: X.naam(x), achternaam: x.achternaam || "", stam: String(x.code ?? x.stamnummer ?? ""), klas }))
      .filter((x) => x.id != null).sort((a, b) => a.achternaam.localeCompare(b.achternaam, "nl") || a.naam.localeCompare(b.naam, "nl"));
    if (!lln.length) throw new Error(`Geen leerlingen gevonden in ${klas}.`);
    n = lln.length; voortgang(0, n, "");
    /* Zoals de klas-export: twee tegelijk, met een korte pauze, en de periode altijd vers. */
    const uit = [], werk = lln.slice();
    const doe = async () => {
      while (werk.length) {
        const l = werk.shift();
        const b = await vzBron.haal(l.id, periode.van, periode.tot, { api, pauze: 150, vers: true });
        const S = b.regs && b.rooster ? vzStats(b.regs, b.rooster, periode.van, periode.tot) : null;
        uit.push({ l, S, rooster: b.rooster });
        i++; voortgang(i, n, "");
      }
    };
    await Promise.all([doe(), doe()]);
    uit.sort((a, b) => lln.indexOf(a.l) - lln.indexOf(b.l));
    const leerlingen = uit.map(({ l, S, rooster }) => ({ naam: l.naam, stam: l.stam, klas, S, rooster }));
    const lm = DtLesmomenten.bouw(leerlingen, { van: periode.van, tot: periode.tot, patronen: X.instellingen(DT).opAfspraak, periodes: DT.periodes?.() || [] });
    const check = DtLesmomenten.controle(lm.rijen, leerlingen, (t) => X.cijfers(t));
    return DtDashPak.maak({ klas, van: periode.van, tot: periode.tot, lm, check, versie: DT.version || "",
      studenten: uit.map(({ l, S }) => ({ id: l.id, naam: l.naam, stam: l.stam, totaal: S ? X.cijfers(S.totaal) : null })) });
  },
});
