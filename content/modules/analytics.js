/* Analytics: één plek voor de overzichten over aanwezigheid en inschrijvingen.
 *
 * Magister heeft zelf al een pagina Aanwezigheid; wat de plugin daaraan toevoegt voor wie klassen en opleidingen
 * volgt (mentoren, coördinatoren, ondersteunend personeel) heet daarom Analytics. Het bestaat uit drie onderdelen,
 * elk een eigen module die aan of uit kan:
 *   Dashboard         de aanwezigheid van klassen op tabbladen, met de bespreeklijst op het tabblad Studenten
 *                     (aanwezigdash.js en dashboard/);
 *   Lesregistraties   klassen en hele opleidingen over een periode, per student, les, week, vak of docent (lesreg.js);
 *   Opleidingen       inschrijvingen, verloop en aanwezigheid per opleiding › leerjaar › klas (opleidingen.js).
 * Dit bestand geeft ze één ingang en één gezicht:
 *   - één tegel "Analytics" op Magisters pagina Aanwezigheid en één item in het hoofdmenu;
 *   - dezelfde kop (Analytics) met het kruimelpad Aanwezigheid › Analytics › onderdeel;
 *   - een wisselaar onder de kop waarmee je van het ene onderdeel naar het andere gaat;
 *   - één niveau (School › Opleiding › Leerjaar › Klas) dat voor alle onderdelen geldt, in een balk onder de wisselaar.
 * De zijkolom (Acties) en het commandopalet openen Analytics ook via DtAnalytics.open. Het Leaderboard hoort hier
 * niet bij: dat is een hulpmiddel voor in de les. */
var DtAnalytics = {
  NAAM: "Analytics",
  /* Lijngrafiek met punten: 24 bij 24 voor het hoofdmenu, en in Magisters tweekleurige stijl voor de tegel. */
  ICOON: `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M4 4v16h16M8 15l3.5-4 3 2.5L19 8"/></svg>`,
  TEGEL: `<path fill="var(--sl-icon-fill-accent)" d="M64 64h384v384H64z"></path><path fill="var(--sl-icon-fill-default)" d="M48 48h32v384h384v32H48zM150 370l-28-22 92-118 76 60 94-132 30 22-116 162-78-62z"></path>`,

  /* De onderdelen, in de volgorde van de wisselaar.
   *   open(DT, module)  opent het onderdeel (ook vanaf een andere pagina van Magister);
   *   sluit(module)     sluit het zonder een stap in de geschiedenis: het volgende onderdeel zet die;
   *   route(module)     [pagina, extra] voor DT.route, als het onderdeel pas na even wachten zelf zijn route zet. */
  ONDERDELEN: [
    { id: "dashboard", module: "aanwezigdash", titel: "Dashboard", tekst: "De aanwezigheid van klassen: overzicht, signaleringen, vakken en docenten, en de bespreeklijst per student",
      open: (DT, m) => m.open(DT), sluit: (m) => m.sluit(true), route: () => ["aanwezigdash", { tab: typeof Dash !== "undefined" ? Dash.actief : "" }] },
    { id: "lesreg", module: "lesreg", titel: "Lesregistraties", tekst: "Klassen of hele opleidingen over een periode: per student, les, week, vak of docent",
      open: (DT, m) => m.open(DT, null), sluit: (m) => m.sluit(true), route: () => ["lesreg", {}] },
    { id: "opleidingen", module: "opleidingen", titel: "Opleidingen", tekst: "Inschrijvingen, verloop en aanwezigheid per opleiding, leerjaar en klas",
      open: (DT, m) => m.open(DT), sluit: (m) => m.sluit(true) },
  ],
  /* De onderdelen waarvan de module aan staat. */
  beschikbaar(DT) { return this.ONDERDELEN.filter((o) => DT.actief(o.module)); },
  laatst() { try { return localStorage.getItem("dt-an-onderdeel") || ""; } catch { return ""; } },
  onthoud(id) { try { localStorage.setItem("dt-an-onderdeel", id); } catch {} },
  opAanwezigheid(DT) { return /^#\/aanwezigheid\/?$/.test(DT.route.pad()) && !!document.querySelector("mg-att-tiles"); },

  /* Opent Analytics: het gevraagde onderdeel, anders het laatst gebruikte, anders het eerste dat aan staat. Een
   * ander onderdeel dat open staat, sluit. Geeft false als er geen onderdeel aan staat. */
  open(DT, id = "") {
    const kan = this.beschikbaar(DT);
    if (!kan.length) { DT.toast("Analytics staat uit. Zet Dashboard, Lesregistraties of Opleidingen aan bij Modules in de zijkolom (Alt+D).", "info", 6000); return false; }
    const o = kan.find((x) => x.id === id) || kan.find((x) => x.id === this.laatst()) || kan[0];
    for (const x of this.ONDERDELEN) if (x !== o) { const m = DT.module(x.module); if (m && DT.actief(x.module)) { try { x.sluit(m); } catch (e) { console.warn("[Docent Tools] analytics sluiten", e); } } }
    this.onthoud(o.id);
    /* Het adres wijst meteen naar het nieuwe onderdeel. Zo opent het vorige niet opnieuw terwijl het nieuwe nog op
     * Magister wacht (elk onderdeel kijkt naar de route om na Terug of herladen weer te openen). */
    if (o.route && this.opAanwezigheid(DT)) { const [p, extra] = o.route(DT.module(o.module)); DT.route.zet(p, extra); }
    o.open(DT, DT.module(o.module));
    return true;
  },

  /* De bespreeklijst voor het teamoverleg: het tabblad Studenten van het dashboard (norm, onder de norm, plannen
   * van aanpak). Was een los venster; de ingangen van toen komen hier uit. */
  bespreeklijst(DT) {
    if (!DT.actief("aanwezigdash")) { DT.toast("De bespreeklijst staat in het dashboard van Analytics. Zet Dashboard aan bij Modules in de zijkolom (Alt+D).", "info", 6000); return false; }
    if (typeof Dash !== "undefined") Dash.toon("studenten");   // staat de pagina nog niet open, dan opent ze op dit tabblad
    return this.open(DT, "dashboard");
  },

  /* Het kruimelpad van een onderdeel: Aanwezigheid (terug) › Analytics › onderdeel. Voor in een dna-page-header. */
  kruimels(DT, id, terug) {
    const a = DT.el("a", { href: "#/aanwezigheid", text: "Aanwezigheid" });
    a.addEventListener("click", (e) => { e.preventDefault(); terug(); });
    const o = this.ONDERDELEN.find((x) => x.id === id);
    /* De pagina Analytics zelf (het vroegere Dashboard) heeft geen derde stap. */
    return [DT.el("dna-breadcrumb", { slot: "breadcrumb" }, a), DT.el("dna-breadcrumb", { slot: "breadcrumb", text: this.NAAM }), ...(id === "dashboard" ? [] : [DT.el("dna-breadcrumb", { slot: "breadcrumb", text: o ? o.titel : "" })])];
  },
  /* De wisselaar onder de kop: de onderdelen die aan staan, het huidige gemarkeerd. Staat er maar één aan, dan
   * is er niets te wisselen en blijft de balk leeg en onzichtbaar. */
  nav(DT, id) {
    this.css();
    const kan = this.beschikbaar(DT), nav = DT.el("nav", { class: id === "dashboard" ? "dt-an-nav is-rest" : "dt-an-nav", "aria-label": "Onderdelen van Analytics" });
    if (kan.length < 2) { nav.setAttribute("hidden", ""); return nav; }
    /* De nieuwe pagina (het vroegere Dashboard) is Analytics zelf. Wat nog niet is verhuisd, staat er als verwijzing
     * onder; op die oude onderdelen staat de wisselaar nog, om terug te kunnen. */
    if (id === "dashboard") {
      nav.append(DT.el("span", { text: "Nog niet verhuisd naar deze pagina:" }));
      for (const o of kan) if (o.id !== id) { const b = DT.el("button", { type: "button", class: "dt-an-link", text: o.titel, title: o.tekst }); b.addEventListener("click", () => this.open(DT, o.id)); nav.append(b); }
      return nav;
    }
    for (const o of kan) {
      const b = DT.el("button", { type: "button", class: "dt-an-tab", text: o.id === "dashboard" ? "‹ Analytics" : o.titel, title: o.tekst, ...(o.id === id ? { "aria-current": "page" } : {}) });
      if (o.id !== id) b.addEventListener("click", () => this.open(DT, o.id));
      nav.append(b);
    }
    return nav;
  },
  /* ---------- het niveau: School › Opleiding › Leerjaar › Klas ----------
   * Eén boom voor alle onderdelen. Het gekozen niveau (het id van een knoop: "o:MI", "o:MI|j:1" of "k:MIP1A"; leeg is
   * de hele school) geldt voor Dashboard, Lesregistraties en Opleidingen tegelijk en blijft staan als je wisselt.
   * De indeling in opleiding en leerjaar is die van Opleidingen (uit Magisters studiecodes, bewaard in deze
   * browser); is die er nog niet, dan het begin van de klasnaam en het eerste cijfer erin. */
  async boom(DT) {
    if (this._boom && Date.now() - this._boom.op < 5 * 60e3) return this._boom;
    const R = OplReken, nu = new Date(), sj = R.sjNaam(nu), sjJaar = R.sjStart(nu).getFullYear();
    const { klassen } = await DtAanwezig.klassen(DT);
    let ind = {};
    try { const k = `dt-opl:${location.host}:indeling2`; ind = ((await chrome.storage.local.get(k))[k] || {})[sj] || {}; } catch {}
    const boom = R.boom(klassen.map((k) => ({ naam: k.naam, aantal: k.aantal, ...(ind[k.naam] ? R.indeel(ind[k.naam], k.naam, sjJaar) : { studie: R.groep(k.naam), leerjaar: R.leerjaarUitKlas(k.naam) }) })));
    return (this._boom = { op: Date.now(), boom, knopen: R.plat(boom) });
  },
  niveau() { if (this._niveau == null) { try { this._niveau = sessionStorage.getItem("dt-an-niveau") || ""; } catch { this._niveau = ""; } } return this._niveau; },
  /* Kiest een niveau. De onderdelen die volgen krijgen het te horen, behalve `bron` (het onderdeel dat het zelf
   * koos, zoals Opleidingen bij een klik op Details). */
  zetNiveau(DT, id, bron = "") {
    id = id || "";
    if (id === this.niveau()) return;
    this._niveau = id; try { sessionStorage.setItem("dt-an-niveau", id); } catch {}
    for (const el of document.querySelectorAll(".dt-an-niveau")) this.vulBalk(DT, el);
    for (const [wie, fn] of Object.entries(this._volgers || {})) if (wie !== bron) { try { fn(id); } catch (e) { console.warn("[Docent Tools] analytics niveau", e); } }
  },
  volg(wie, fn) { (this._volgers ||= {})[wie] = fn; },
  /* ---------- de periode ----------
   * Eén periode voor alle weergaven op de pagina Analytics, gekozen in de balk naast het niveau. Altijd binnen dit
   * schooljaar: daarover gaan de opgehaalde gegevens. Elk { key, naam, van, tot }. */
  periodeKeuzes(DT, nu = new Date()) {
    const sj = DtAanwezig.schooljaar(nu), terug = (n) => new Date(nu.getFullYear(), nu.getMonth(), nu.getDate() - n);
    const uit = [{ key: "jaar", naam: "Dit schooljaar", van: sj, tot: nu }, { key: "8w", naam: "Laatste 8 weken", van: terug(56), tot: nu },
      { key: "4w", naam: "Laatste 4 weken", van: terug(28), tot: nu }, { key: "1w", naam: "Laatste week", van: terug(7), tot: nu }];
    for (const x of DT.periodes?.() || []) if (x.begin <= nu && x.einde >= sj) uit.push({ key: "p:" + x.id, naam: x.naam, van: x.begin < sj ? sj : x.begin, tot: x.einde < nu ? x.einde : nu });
    return uit;
  },
  periode(DT, nu = new Date()) {
    if (this._per == null) { try { this._per = JSON.parse(sessionStorage.getItem("dt-an-periode") || "{}") || {}; } catch { this._per = {}; } }
    const k = this._per, alle = this.periodeKeuzes(DT, nu);
    if (k.key === "eigen" && k.van && k.tot) {
      const van = new Date(k.van + "T00:00:00"), tot = new Date(k.tot + "T23:59:59");
      if (!isNaN(van) && !isNaN(tot) && van <= tot && van <= nu) {
        const v = van < alle[0].van ? alle[0].van : van, t = tot > nu ? nu : tot, kort = (d) => d.toLocaleDateString("nl-NL", { day: "numeric", month: "short" });
        return { key: "eigen", naam: `${kort(v)} t/m ${kort(t)}`, van: v, tot: t };
      }
    }
    return alle.find((x) => x.key === k.key) || alle[0];
  },
  zetPeriode(DT, key, van = "", tot = "") {
    const nieuw = key === "eigen" ? { key, van, tot } : { key };
    this.periode(DT);
    if (JSON.stringify(nieuw) === JSON.stringify(this._per)) return;
    this._per = nieuw; try { sessionStorage.setItem("dt-an-periode", JSON.stringify(nieuw)); } catch {}
    for (const el of document.querySelectorAll(".dt-an-niveau")) this.vulBalk(DT, el);
    for (const fn of Object.values(this._perVolgers || {})) { try { fn(); } catch (e) { console.warn("[Docent Tools] analytics periode", e); } }
  },
  volgPeriode(wie, fn) { (this._perVolgers ||= {})[wie] = fn; },
  /* De klassen van het gekozen niveau, of null voor de hele school (of een niveau dat niet meer bestaat). */
  async klassenVanNiveau(DT) {
    const id = this.niveau(); if (!id) return null;
    try { return (await this.boom(DT)).knopen.find((k) => k.id === id)?.klassen || null; } catch { return null; }
  },
  /* De balk onder de wisselaar: drie keuzelijsten die samen het pad vormen. */
  balk(DT, { periode = false } = {}) {
    this.css();
    const el = DT.el("div", { class: "dt-an-niveau", role: "group", "aria-label": periode ? "Niveau en periode" : "Niveau: opleiding, leerjaar en klas" });
    el._periode = periode;
    this.vulBalk(DT, el);
    return el;
  },
  async vulBalk(DT, el) {
    let b; try { b = await this.boom(DT); } catch { return; }
    if (!b.boom.length) return;
    const k = b.knopen.find((x) => x.id === this.niveau()) || null;
    const opl = k ? b.boom.find((o) => o.studie === k.studie) : null;
    const jaar = k && k.soort !== "opleiding" && opl ? opl.kinderen.find((j) => (j.leerjaar || null) === (k.leerjaar || null)) || null : null;
    const lijst = (titel, alles, knopen, waarde, kies, uit = false) => {
      const sel = DT.el("select", { class: "dt-an-kies", "aria-label": titel, ...(uit ? { disabled: "" } : {}) },
        [DT.el("option", { value: "", text: alles }), ...knopen.map((x) => DT.el("option", { value: x.id, text: x.aantal ? `${x.naam} (${x.aantal})` : x.naam }))]);
      sel.value = waarde; sel.addEventListener("change", () => this.zetNiveau(DT, kies(sel.value)));
      return sel;
    };
    const pijl = () => DT.el("span", { class: "dt-an-pijl", "aria-hidden": "true", text: "›" });
    const klassen = (jaar || opl) ? (jaar ? jaar.kinderen : opl.kinderen.flatMap((j) => j.kinderen)) : b.knopen.filter((x) => x.soort === "klas");
    el.replaceChildren(
      DT.el("span", { class: "dt-an-school", text: "School" }), pijl(),
      lijst("Opleiding", "Alle opleidingen", b.boom, opl ? opl.id : "", (v) => v),
      pijl(), lijst("Leerjaar", "Alle leerjaren", opl ? opl.kinderen : [], jaar ? jaar.id : "", (v) => v || opl.id, !opl),
      pijl(), lijst("Klas", "Alle klassen", klassen, k && k.soort === "klas" ? k.id : "", (v) => v || (jaar || opl)?.id || ""));
    if (el._periode) el.append(...this.periodeKies(DT));
  },
  /* De periodekeuze in de balk; bij "Eigen datums" staan er twee datumvelden achter. */
  periodeKies(DT) {
    const nu = new Date(), per = this.periode(DT, nu), ymd = (d) => DtAanwezig.ymd(d), keuzes = this.periodeKeuzes(DT, nu);
    const sel = DT.el("select", { class: "dt-an-kies", "aria-label": "Periode" }, [...keuzes.map((x) => DT.el("option", { value: x.key, text: x.naam })), DT.el("option", { value: "eigen", text: "Eigen datums…" })]);
    sel.value = per.key;
    sel.addEventListener("change", () => (sel.value === "eigen" ? this.zetPeriode(DT, "eigen", ymd(new Date(nu.getFullYear(), nu.getMonth(), nu.getDate() - 28)), ymd(nu)) : this.zetPeriode(DT, sel.value)));
    const uit = [DT.el("span", { class: "dt-an-school dt-an-per", text: "Periode" }), sel];
    if (per.key === "eigen") {
      const veld = (label, waarde) => DT.el("input", { type: "date", class: "dt-an-kies", "aria-label": label, value: waarde, min: ymd(keuzes[0].van), max: ymd(nu) });
      const van = veld("Van", ymd(per.van)), tot = veld("Tot en met", ymd(per.tot));
      const zet = () => { if (van.value && tot.value && van.value <= tot.value) this.zetPeriode(DT, "eigen", van.value, tot.value); };
      van.addEventListener("change", zet); tot.addEventListener("change", zet);
      uit.push(van, DT.el("span", { class: "dt-an-pijl", text: "t/m" }), tot);
    }
    return uit;
  },

  /* Het hoofdmenu: staat een onderdeel open, dan is Analytics het actieve item en niet Magisters eigen item van de
   * pagina eronder (Aanwezigheid). Sluit het onderdeel terwijl Magister op dezelfde pagina blijft, dan krijgt dat
   * item zijn markering terug; wisselt Magister van pagina, dan zet Magister zelf het nieuwe actieve item. */
  PAGINAS: "#dt-adp, #dt-lrp, #dt-oplp",
  markeer() {
    const ul = document.querySelector("ul.main-menu"), li = ul && ul.querySelector(":scope > #dt-menu-analytics");
    if (!li) return;
    if (document.querySelector(this.PAGINAS)) {
      const ander = ul.querySelector(":scope > li.active:not(#dt-menu-analytics)");
      if (ander) { this._wasActief = ander.id || ""; ander.classList.remove("active"); }
      li.classList.add("active");
    } else if (li.classList.contains("active") || this._wasActief != null) {
      li.classList.remove("active");
      /* Magister tekent zijn menu soms opnieuw: het item van toen is dan een ander element, vandaar het id. Op
       * Aanwezigheid zelf is het altijd Magisters eigen item van die pagina. */
      const id = /^#\/aanwezigheid(\/|$)/.test(DT.route.pad()) ? "menu-attendance-tiles" : this._wasActief;
      const terug = id ? [...ul.children].find((x) => x.id === id) : null;
      if (terug && !ul.querySelector(":scope > li.active")) terug.classList.add("active");
      this._wasActief = null;
    }
  },
  css() {
    if (document.getElementById("dt-an-stijl")) return;
    document.head.appendChild(DT.el("style", { id: "dt-an-stijl", text: `
      .dt-an-nav { display: flex; flex-wrap: wrap; gap: 6px; padding: 12px 2rem 4px; }
      .dt-an-nav[hidden] { display: none; }
      .dt-an-nav.is-rest { align-items: center; font: 13px/20px var(--sl-text-typeset-font-family-body, open-sans), sans-serif; opacity: .85; padding-top: 4px; }
      .dt-an-link { font: inherit; padding: 0; border: 0; background: none; color: inherit; text-decoration: underline; cursor: pointer; }
      .dt-an-link:focus-visible { outline: 2px solid var(--sl-color-border-focused, #1f97f9); outline-offset: 2px; }
      .dt-an-niveau { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 8px 2rem 4px; font: 14px/20px var(--sl-text-typeset-font-family-body, open-sans), sans-serif; }
      .dt-an-niveau:empty { display: none; }
      .dt-an-school { font-weight: 600; }
      .dt-an-per { margin-left: 18px; }
      .dt-an-pijl { opacity: .55; }
      .dt-an-kies { font: inherit; padding: 4px 8px; border-radius: 6px; border: 1px solid color-mix(in srgb, currentColor 28%, transparent); background: transparent; color: inherit; max-width: 16rem; }
      .dt-an-kies:disabled { opacity: .5; }
      .dt-an-kies:focus-visible { outline: 2px solid var(--sl-color-border-focused, #1f97f9); outline-offset: 2px; }
      .dt-an-tab { font: 600 14px/20px var(--sl-text-typeset-font-family-body, open-sans), sans-serif; padding: 5px 14px; border-radius: 999px; cursor: pointer;
        border: 1px solid color-mix(in srgb, currentColor 28%, transparent); background: transparent; color: inherit; }
      .dt-an-tab:hover { background: color-mix(in srgb, currentColor 8%, transparent); }
      .dt-an-tab:focus-visible { outline: 2px solid var(--sl-color-border-focused, #1f97f9); outline-offset: 2px; }
      .dt-an-tab[aria-current="page"] { background: var(--sl-color-background-accent-blue-bold, #1f6fd0); border-color: transparent; color: #fff; cursor: default; }
      @media print { .dt-an-nav, .dt-an-niveau { display: none; } }
    ` }));
  },
};

/* De ingangen: de tegel op Aanwezigheid en het item in het hoofdmenu. Ze staan er zolang minstens één onderdeel
 * aan staat. Deze module heeft zelf geen schakelaar. */
DT.register({
  id: "analytics",
  init(DT) {
    if (!DT.isTop) return;
    this._stop = DT.observe(() => this.mount(DT), { debounce: 300, poll: 1500 });
  },
  destroy() { this._stop && this._stop(); this.weg(); },
  weg() {
    document.querySelectorAll("#dt-menu-analytics").forEach((el) => el.remove());
    try { DT.deepQueryAll("#dt-an-tegel").forEach((el) => el.remove()); } catch {}
  },
  mount(DT) {
    if (!DtAnalytics.beschikbaar(DT).length) return this.weg();
    const wrap = DT.deepQuery("att-attendance-dashboard")?.shadowRoot?.querySelector(".wrapper");
    DT.navTegel(wrap, { id: "dt-an-tegel", titel: DtAnalytics.NAAM, tekst: "De aanwezigheid van de school, een opleiding, een leerjaar of een klas in één overzicht", icoon: DtAnalytics.TEGEL, open: () => DtAnalytics.open(DT) });
    /* Het menu-item staat direct onder Magisters eigen Aanwezigheid. */
    const li = DT.menuItem({ id: "dt-menu-analytics", titel: DtAnalytics.NAAM, tip: "Analytics (Docent Tools)", icoon: DtAnalytics.ICOON, href: "#/aanwezigheid", klik: () => DtAnalytics.open(DT) });
    if (!li) return;
    const tekst = (x) => { const a = [...x.children].find((c) => c.localName === "a"); return a ? (a.querySelector("span.caption") || a).textContent.replace(/\s+/g, " ").trim() : ""; };
    const hoofd = [...li.parentElement.querySelectorAll(":scope > li")].find((x) => /^aanwezigheid$/i.test(tekst(x)));
    if (hoofd && hoofd.nextElementSibling !== li) hoofd.after(li);
    DtAnalytics.markeer();
  },
});
