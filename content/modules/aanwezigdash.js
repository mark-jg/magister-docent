/* Analytics › Dashboard (het aanwezigheidsdashboard): de kant van Magister.
 *
 * Het dashboard is een subpagina van Aanwezigheid, binnen Magister zelf (zoals Lesregistraties en de Te laat-balie):
 * Magisters tegels maken plaats voor de pagina, met Magisters eigen kop, kruimelpad en tabbladen. De pagina en het
 * gekozen tabblad staan in het adres (#/aanwezigheid?dt=aanwezigdash&dt.tab=…), dus Terug en Vooruit in de browser
 * werken, en na herladen staat het dashboard er weer. Dit bestand doet drie dingen:
 *   1. De ingangen staan in analytics.js (tegel, hoofdmenu, zijkolom en commandopalet): die roepen open() aan.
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
    if (typeof Dash === "undefined") return DT.toast("Het dashboard van Analytics is niet geladen; herlaad dit tabblad.", "err", 6000);
    this._bezig = true;
    const run = this._run = (this._run || 0) + 1;
    try {
      /* De grafieken laden pas als het dashboard opent. Lukt dat niet, dan probeert mount() het niet meteen opnieuw;
       * is de pagina intussen gesloten (een ander onderdeel van Analytics, Terug), dan opent ze niet alsnog. */
      if (!(await DT.lib("d3"))) { this._nietVoor = Date.now() + 15000; return; }
      if (run !== this._run) return;
      tiles.parentElement?.classList.add("dt-ad-open");
      this._pagina = await Dash.open(tiles, { tab: DT.route.nu("aanwezigdash")?.tab || "", opSluit: () => this.sluit() });
    } catch (e) {
      console.error("[Docent Tools] aanwezigheidsdashboard", e);
      this.sluit(true);
      DT.toast(`Het dashboard van Analytics openen lukte niet: ${e?.message || e}`, "err", 6000);
    } finally { this._bezig = false; }
  },
  /* stil: niets aan de geschiedenis doen (de pagina verdween of het adres wisselde). */
  sluit(stil = false) {
    this._run = (this._run || 0) + 1;
    if (!stil && this._pagina && DT.route.nu("aanwezigdash")) DT.route.zet(null);
    if (typeof Dash !== "undefined") Dash.sluit();
    this._pagina = null;
    document.querySelectorAll(".dt-ad-open").forEach((el) => el.classList.remove("dt-ad-open"));
  },

  mount(DT) {
    const tiles = document.querySelector("mg-att-tiles"), opPlek = this.OP_AANWEZIGHEID.test(DT.route.pad()) && !!tiles;
    /* Ook als het adres stil is aangepast en niet meer naar deze pagina wijst. */
    if (this._pagina && (!this._pagina.isConnected || !tiles || !DT.route.nu("aanwezigdash"))) this.sluit(true);
    /* Na Terug, Vooruit of herladen: het adres zegt dat het dashboard open staat. */
    if (!this._pagina && !this._bezig && Date.now() > (this._nietVoor || 0) && DT.route.nu("aanwezigdash") && opPlek) this.open(DT);
    let wil = false; try { wil = sessionStorage.getItem("dt-ad-open") === "1"; } catch {}
    if (wil && opPlek && !this._pagina) { try { sessionStorage.removeItem("dt-ad-open"); } catch {} this.open(DT); }
  },


  /* ---------- ophalen voor het dashboard ---------- */


  /* De klassen die je in Magister kunt zien (de lijst van het leerlingenoverzicht), en je eigen periodes. */
  async klassen(DT) {
    const { klassen, status } = await DtAanwezig.klassen(DT);
    if (!klassen.length) throw new Error(status === 200 ? "Geen klassen gevonden in Magister." : `De klassen ophalen lukte niet (Magister antwoordde ${status || "niet"}). Log opnieuw in bij Magister en probeer het nog eens.`);
    return { klassen, schooljaar: DtAanwezig.schooljaar().getTime(),
      periodes: (DT.periodes?.() || []).map((p) => ({ id: p.id, naam: p.naam, begin: p.begin.getTime(), einde: p.einde.getTime() })) };
  },

  /* Eén klas over een periode. voortgang(i, n, tekst) wordt na elke leerling aangeroepen; gooit die een fout
   * (Annuleren), dan stopt het ophalen. */
  async haal(DT, { klas, van, tot }, voortgang) {
    const X = DT.module("aanwezigexport");
    if (!X || typeof vzBron === "undefined" || typeof DtLesmomenten === "undefined") throw new Error("De aanwezigheidsexport is niet geladen; herlaad het Magister-tabblad.");
    const periode = { van: new Date(van), tot: new Date(Math.min(tot, Date.now())) };
    let i = 0, n = 0;
    const api = (url) => DT.apiRetry(url, { opWachten: () => voortgang(i, n, "even wachten, Magister vraagt om rustiger aan te doen…") });
    const { items, status } = await DtAanwezig.zoekKlas(DT, klas, { api });
    if (!items) throw new Error(`De leerlingen van ${klas} ophalen lukte niet (Magister antwoordde ${status || "niet"}).`);
    const lln = items.map((x) => DtAanwezig.leerling(x, klas))
      .filter((x) => x.id != null).sort((a, b) => a.achternaam.localeCompare(b.achternaam, "nl") || a.naam.localeCompare(b.naam, "nl"));
    if (!lln.length) throw new Error(`Geen leerlingen gevonden in ${klas}.`);
    n = lln.length; voortgang(0, n, "");
    /* Zoals de klas-export: twee tegelijk, met een korte pauze, en de periode altijd vers. */
    const uit = [];
    await DtAanwezig.samen(lln, async (l) => {
      const b = await vzBron.haal(l.id, periode.van, periode.tot, { api, pauze: 150, vers: true });
      const S = b.regs && b.rooster ? vzStats(b.regs, b.rooster, periode.van, periode.tot) : null;
      uit.push({ l, S, rooster: b.rooster });
      i++; voortgang(i, n, "");
    });
    uit.sort((a, b) => lln.indexOf(a.l) - lln.indexOf(b.l));
    const leerlingen = uit.map(({ l, S, rooster }) => ({ naam: l.naam, stam: l.stam, klas, S, rooster }));
    const lm = DtLesmomenten.bouw(leerlingen, { van: periode.van, tot: periode.tot, patronen: X.instellingen(DT).opAfspraak, periodes: DT.periodes?.() || [] });
    const check = DtLesmomenten.controle(lm.rijen, leerlingen, (t) => X.cijfers(t));
    return DtDashPak.maak({ klas, van: periode.van, tot: periode.tot, lm, check, versie: DT.version || "",
      studenten: uit.map(({ l, S }) => ({ id: l.id, naam: l.naam, stam: l.stam, totaal: S ? X.cijfers(S.totaal) : null })) });
  },
});
