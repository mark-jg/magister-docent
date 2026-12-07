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
  /* Analytics als geheel (schakelaar "Analytics" bij Modules): het menu-item, de tegel en het dashboard. */
  aan(DT) { return DT.settings?.analytics?.enabled !== false; },
  /* Opleidingen met een eigen item in het hoofdmenu: in de uitgave die dat zo houdt, en altijd als Analytics uit staat. */
  oplLos(DT) { return !this.aan(DT) || (!!globalThis.DT_VARIANT?.opleidingenLos && DT.settings?.opleidingen?.menu !== false); },
  /* De onderdelen waarvan de module aan staat. Het dashboard is Analytics zelf en valt weg als Analytics uit staat. */
  beschikbaar(DT) { const aan = this.aan(DT); return this.ONDERDELEN.filter((o) => DT.actief(o.module) && (aan || o.id !== "dashboard")); },
  laatst() { try { return localStorage.getItem("dt-an-onderdeel") || ""; } catch { return ""; } },
  onthoud(id) { try { localStorage.setItem("dt-an-onderdeel", id); } catch {} },
  opAanwezigheid(DT) { return /^#\/aanwezigheid\/?$/.test(DT.route.pad()) && !!document.querySelector("mg-att-tiles"); },

  /* Opent Analytics: het gevraagde onderdeel, anders het laatst gebruikte, anders het eerste dat aan staat. Een
   * ander onderdeel dat open staat, sluit. Geeft false als er geen onderdeel aan staat. */
  open(DT, id = "") {
    const kan = this.beschikbaar(DT);
    if (!this.aan(DT) && !id) { DT.toast("Analytics staat uit. Zet Analytics aan bij Modules in de zijkolom (Alt+D).", "info", 6000); return false; }
    if (!kan.length) { DT.toast("Analytics staat uit. Zet Dashboard, Lesregistraties of Opleidingen aan bij Modules in de zijkolom (Alt+D).", "info", 6000); return false; }
    const o = kan.find((x) => x.id === id) || kan.find((x) => x.id === this.laatst()) || kan[0];
    for (const x of this.ONDERDELEN) if (x !== o) { const m = DT.module(x.module); if (m && DT.actief(x.module)) { try { x.sluit(m); } catch (e) { console.warn("[Docent Tools] analytics sluiten", e); } } }
    this.onthoud(o.id);
    /* Analytics zelf gevraagd terwijl de wizard open staat (of het laatst open stond): die sluit, en Analytics opent
     * op een gewoon tabblad. */
    if (o.id === "dashboard" && typeof Dash !== "undefined" && Dash.actief === "wizard") { try { o.sluit(DT.module(o.module)); } catch {} Dash.toon("overzicht"); }
    /* Het adres wijst meteen naar het nieuwe onderdeel. Zo opent het vorige niet opnieuw terwijl het nieuwe nog op
     * Magister wacht (elk onderdeel kijkt naar de route om na Terug of herladen weer te openen). */
    if (o.route && this.opAanwezigheid(DT)) { const [p, extra] = o.route(DT.module(o.module)); DT.route.zet(p, extra); }
    o.open(DT, DT.module(o.module));
    return true;
  },

  /* Analyse maken: de wizard is een tabblad van het dashboard; het menu-item opent de pagina daarop. */
  WIZARD_ICOON: `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M4 5h16v11H4zM9 20h6M12 16v4M8 12l2.5-3 2.5 2 3-3.5"/></svg>`,
  wizard(DT) {
    const m = DT.module("aanwezigdash");
    if (!m || !DT.actief("aanwezigdash")) { DT.toast("Analyse maken gebruikt het dashboard van Analytics. Zet \"Analytics: Dashboard\" aan bij Modules in de zijkolom (Alt+D).", "info", 6000); return false; }
    for (const x of this.ONDERDELEN) if (x.id !== "dashboard") { const o = DT.module(x.module); if (o && DT.actief(x.module)) { try { x.sluit(o); } catch {} } }
    /* Staat Analytics open, dan sluit die eerst: de wizard is een eigen pagina. */
    if (typeof Dash !== "undefined") { if (Dash.pagina && !Dash.solo) m.sluit(true); Dash.toon("wizard"); }
    if (this.opAanwezigheid(DT)) DT.route.zet("aanwezigdash", { tab: "wizard" });
    m.open(DT);
    return true;
  },
  /* Een klik op een ander item van het hoofdmenu sluit de eigen pagina op Aanwezigheid (Analytics, Analyse maken,
   * Lesregistraties), ook als Magister daarbij niet van adres wisselt: Magisters eigen Aanwezigheid toont dan weer
   * Magisters pagina. */
  menuSluit(DT) {
    const ul = document.querySelector("ul.main-menu"); if (!ul || ul._dtAnSluit) return;
    ul._dtAnSluit = true;
    ul.addEventListener("click", (e) => {
      if (!e.target.closest?.("a") || e.target.closest("#dt-menu-analytics, #dt-menu-wizard, #dt-menu-opleidingen, #dt-menu-meer, #dt-menu-pas")) return;
      for (const id of ["aanwezigdash", "lesreg"]) { const m = DT.module(id); if (m && DT.actief(id) && DT.route.nu(id)) { try { m.sluit(); } catch (err) { console.warn("[Docent Tools] sluiten na menuklik", err); } } }
    }, true);
  },
  wizardOpen() { return !!document.querySelector("#dt-adp") && typeof Dash !== "undefined" && Dash.actief === "wizard"; },

  /* De bespreeklijst voor het teamoverleg: het tabblad Studenten van het dashboard (norm, onder de norm, plannen
   * van aanpak). Was een los venster; de ingangen van toen komen hier uit. */
  bespreeklijst(DT) {
    if (!this.aan(DT)) { DT.toast("De bespreeklijst staat in Analytics, en dat staat uit. Zet Analytics aan bij Modules in de zijkolom (Alt+D).", "info", 6000); return false; }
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
  /* Het niveau kan ook een greep zijn: meerdere knopen, gescheiden door ";" ("o:MI;k:MR1A"). knoopId() geeft het id
   * als het precies één knoop is (waar Opleidingen op inzoomt), anders leeg. */
  niveauIds() { return this.niveau().split(";").filter(Boolean); },
  knoopId() { const ids = this.niveauIds(); return ids.length === 1 ? ids[0] : ""; },
  /* De kortste beschrijving van een greep klassen: een hele opleiding of een heel leerjaar als één knoop. */
  greep(boom, namen) {
    const alle = boom.flatMap((o) => o.klassen), heeft = (n) => n.klassen.every((k) => namen.has(k));
    if (!namen.size || alle.every((k) => namen.has(k))) return "";
    const ids = [];
    for (const o of boom) { if (heeft(o)) ids.push(o.id); else for (const j of o.kinderen) { if (heeft(j)) ids.push(j.id); else for (const k of j.kinderen) if (namen.has(k.naam)) ids.push(k.id); } }
    return ids.join(";");
  },
  /* ---------- de periode ----------
   * Eén periode voor alle weergaven op de pagina Analytics, gekozen in de balk naast het niveau. Altijd binnen dit
   * schooljaar: daarover gaan de opgehaalde gegevens. Elk { key, naam, van, tot }. */
  periodeKeuzes(DT, nu = new Date()) {
    const sj = DtAanwezig.schooljaar(nu), terug = (n) => new Date(nu.getFullYear(), nu.getMonth(), nu.getDate() - n);
    const uit = [{ key: "jaar", naam: "Dit schooljaar", van: sj, tot: nu }, { key: "8w", naam: "Laatste 8 weken", van: terug(56), tot: nu },
      { key: "4w", naam: "Laatste 4 weken", van: terug(28), tot: nu }, { key: "1w", naam: "Laatste week", van: terug(7), tot: nu }];
    for (const x of DT.periodes?.() || []) if (x.begin <= nu && x.einde >= sj) uit.push({ key: "p:" + x.id, naam: x.naam, van: x.begin < sj ? sj : x.begin, tot: x.einde < nu ? x.einde : nu });
    /* De lesperiodes uit het rooster (P1, P2, …), met de datums waarop ze in de opgehaalde lessen voorkomen. */
    for (const x of this._lesper || []) if (x.van <= nu) uit.push({ ...x, tot: x.tot < nu ? x.tot : nu });
    return uit;
  },
  /* De pagina Analytics geeft de lesperiodes uit het rooster door: [{ key: "les:P1", naam, van, tot }]. */
  zetLesperiodes(DT, lijst) {
    const sig = JSON.stringify(lijst.map((x) => [x.key, +x.van, +x.tot]));
    if (sig === this._lesSig) return;
    this._lesSig = sig; this._lesper = lijst;
    for (const el of document.querySelectorAll(".dt-an-niveau")) this.vulBalk(DT, el);
  },
  /* Kiest de lesperiode met deze code uit het rooster (P2); bestaat er een eigen periode met dezelfde naam, dan die. */
  kiesLesperiode(DT, code) {
    const alle = this.periodeKeuzes(DT), les = alle.find((x) => x.key === "les:" + code); if (!les) return;
    this.zetPeriode(DT, (alle.find((x) => x.key.startsWith("p:") && x.naam === les.naam) || les).key);
  },
  /* Van een bewaarde keuze ({ key, van, tot }) naar een periode, of null als ze niet (meer) bestaat. */
  los(k, alle, nu) {
    if (k.key === "eigen" && k.van && k.tot) {
      const van = new Date(k.van + "T00:00:00"), tot = new Date(k.tot + "T23:59:59");
      if (isNaN(van) || isNaN(tot) || van > tot || van > nu) return null;
      const v = van < alle[0].van ? alle[0].van : van, t = tot > nu ? nu : tot, kort = (d) => d.toLocaleDateString("nl-NL", { day: "numeric", month: "short" });
      return { key: "eigen", naam: `${kort(v)} t/m ${kort(t)}`, van: v, tot: t };
    }
    return alle.find((x) => x.key === k.key) || null;
  },
  bewaardePeriode() { if (this._per == null) { try { this._per = JSON.parse(sessionStorage.getItem("dt-an-periode") || "{}") || {}; } catch { this._per = {}; } } return this._per; },
  periode(DT, nu = new Date()) {
    const alle = this.periodeKeuzes(DT, nu);
    return this.los(this.bewaardePeriode(), alle, nu) || alle[0];
  },
  /* De periode waarmee vergeleken wordt, of null. "voor" is de even lange periode direct ervoor. "vorigjaar" zijn
   * dezelfde lesweken van het vorige schooljaar: welke weken dat zijn volgt uit de lessen (het schooljaar begint niet
   * elk jaar in dezelfde week), dus dat rekent de pagina Analytics zelf uit (DashCalc.zelfdeLesweken); van en tot zijn
   * hier de datums een jaar eerder. */
  VORIGJAAR: "vorigjaar",
  metVorigJaar() { return this.bewaardePeriode().verg?.key === this.VORIGJAAR; },
  vergelijk(DT, nu = new Date()) {
    const v = this.bewaardePeriode().verg; if (!v || !v.key) return null;
    const per = this.periode(DT, nu), alle = this.periodeKeuzes(DT, nu);
    if (v.key === this.VORIGJAAR) {
      const toen = (d) => new Date(d.getFullYear() - 1, d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds());
      return { key: this.VORIGJAAR, naam: "Vorig schooljaar", van: toen(per.van), tot: toen(per.tot) };
    }
    if (v.key === "voor") {
      const a = per.van, dagen = Math.round((new Date(per.tot.getFullYear(), per.tot.getMonth(), per.tot.getDate()) - new Date(a.getFullYear(), a.getMonth(), a.getDate())) / 864e5) + 1;
      const tot = new Date(a.getFullYear(), a.getMonth(), a.getDate() - 1, 23, 59, 59), van = new Date(a.getFullYear(), a.getMonth(), a.getDate() - dagen);
      return tot < alle[0].van ? null : { key: "voor", naam: "De periode ervoor", van: van < alle[0].van ? alle[0].van : van, tot };
    }
    const x = this.los(v, alle, nu);
    return x && !(+x.van === +per.van && +x.tot === +per.tot) ? x : null;
  },
  /* verg: { key, van, tot } om mee te vergelijken, null voor geen; weggelaten blijft de vergelijking staan. */
  zetPeriode(DT, key, van = "", tot = "", verg = undefined) {
    const nieuw = key === "eigen" ? { key, van, tot } : { key };
    const v = verg === undefined ? this.bewaardePeriode().verg : verg;
    if (v && v.key) nieuw.verg = v.key === "eigen" ? { key: v.key, van: v.van, tot: v.tot } : { key: v.key };
    if (JSON.stringify(nieuw) === JSON.stringify(this._per)) return;
    this._per = nieuw; try { sessionStorage.setItem("dt-an-periode", JSON.stringify(nieuw)); } catch {}
    for (const el of document.querySelectorAll(".dt-an-niveau")) this.vulBalk(DT, el);
    for (const fn of Object.values(this._perVolgers || {})) { try { fn(); } catch (e) { console.warn("[Docent Tools] analytics periode", e); } }
  },
  volgPeriode(wie, fn) { (this._perVolgers ||= {})[wie] = fn; },
  /* Welke opleidingen in het keuzemenu dichtgeklapt staan (een Set van ids), onthouden zolang het tabblad open is. Nog
   * niets gekozen: bij een grote school staat alles dicht, behalve waar al iets is aangevinkt. */
  dicht(boom, kies) {
    if (!this._dicht) {
      let bewaard = null; try { bewaard = JSON.parse(sessionStorage.getItem("dt-an-dicht") || "null"); } catch {}
      this._dicht = new Set(Array.isArray(bewaard) ? bewaard : boom.length > 4 ? boom.filter((o) => !o.klassen.some((k) => kies.has(k))).map((o) => o.id) : []);
    }
    return this._dicht;
  },
  klap(id, blok, klap, dicht) {
    const toe = !dicht.has(id); if (toe) dicht.add(id); else dicht.delete(id);
    blok.classList.toggle("is-dicht", toe); klap.setAttribute("aria-expanded", String(!toe));
    try { sessionStorage.setItem("dt-an-dicht", JSON.stringify([...dicht])); } catch {}
  },
  /* De kleur per klas in het keuzemenu: hoeveel van haar studenten met hun lessen in de extensie bewaard zijn. */
  stipSoort(bewaard, aantal) { return !bewaard ? "leeg" : bewaard >= (aantal || 1) ? "vol" : "deels"; },
  async stippen(vakjes, legenda) {
    if (typeof DtBron === "undefined" || typeof LesOpslag === "undefined") return;
    const sj = LesOpslag.sjJaar(), per = new Map((await DtBron.status()).filter((x) => x.sj === sj).map((x) => [x.klas, x]));
    for (const { knoop, label } of vakjes) {
      const el = label.querySelector(".dt-an-stip"); if (!el) continue;
      const x = per.get(knoop.naam), soort = this.stipSoort(x?.studenten || 0, knoop.aantal);
      el.className = `dt-an-stip is-${soort}`; el.removeAttribute("hidden");
      el.title = soort === "leeg" ? "Nog niet opgehaald" : `${x.studenten} van ${knoop.aantal} studenten bewaard, bijgewerkt op ${new Date(x.op).toLocaleDateString("nl-NL", { day: "numeric", month: "short" })}`;
    }
    legenda.removeAttribute("hidden");
  },
  /* De klassen van het gekozen niveau, of null voor de hele school (of een niveau dat niet meer bestaat). */
  async klassenVanNiveau(DT) {
    const ids = this.niveauIds(); if (!ids.length) return null;
    try {
      const knopen = (await this.boom(DT)).knopen, uit = [...new Set(ids.flatMap((id) => knopen.find((k) => k.id === id)?.klassen || []))];
      return uit.length ? uit : null;
    } catch { return null; }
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
    /* Eén knop met de huidige keuze; daaronder een menu met de boom, waarin je meerdere opleidingen, leerjaren en
     * klassen tegelijk aanvinkt. De keuze geldt pas na Toepassen, zodat er niet bij elk vinkje wordt opgehaald. */
    const ids = this.niveauIds(), knopen = ids.map((id) => b.knopen.find((x) => x.id === id)).filter(Boolean);
    const kies = new Set(knopen.flatMap((k) => k.klassen)), totaal = b.boom.reduce((n, o) => n + o.klassen.length, 0);
    const pad = (k) => (k.soort === "opleiding" ? k.naam : k.soort === "leerjaar" ? `${k.studie} › ${k.naam}` : `${k.studie} › ${k.naam}`);
    const label = !knopen.length ? "Hele school" : knopen.length === 1 ? pad(knopen[0]) : `${kies.size} klassen: ${knopen.slice(0, 3).map((k) => (k.soort === "leerjaar" ? `${k.studie} ${k.naam.toLowerCase()}` : k.naam)).join(", ")}${knopen.length > 3 ? "…" : ""}`;
    const knop = DT.el("button", { type: "button", class: "dt-an-kies dt-an-menuknop", "aria-haspopup": "true", "aria-expanded": "false", title: "Kies opleidingen, leerjaren en klassen" }, [DT.el("span", { text: label }), DT.el("span", { class: "dt-an-pijl", "aria-hidden": "true", text: "▾" })]);
    const menu = DT.el("div", { class: "dt-an-menu", role: "dialog", "aria-label": "Opleidingen, leerjaren en klassen kiezen", hidden: "" });
    const vakjes = [], groepen = [], dicht = this.dicht(b.boom, kies);   // vakjes: [{ knoop, vak, label }]; groepen: [{ o, blok, tel, jaren }]
    const stand = DT.el("span", { class: "dt-an-stand" });
    const sync = () => {
      for (const { knoop, vak, label } of vakjes) {
        const n = knoop.klassen.filter((k) => kies.has(k)).length; vak.checked = n === knoop.klassen.length && n > 0; vak.indeterminate = n > 0 && n < knoop.klassen.length;
        label.classList.toggle("is-aan", vak.checked); label.classList.toggle("is-deels", vak.indeterminate);
      }
      for (const g of groepen) { const n = g.o.klassen.filter((k) => kies.has(k)).length; g.tel.textContent = n && n < g.o.klassen.length ? `${n} van ${g.o.klassen.length} gekozen` : ""; }
      stand.textContent = !kies.size || kies.size === totaal ? "Hele school" : `${kies.size} van ${totaal} klassen gekozen`;
    };
    const vakje = (knoop, klas) => {
      const vak = DT.el("input", { type: "checkbox" });
      vak.addEventListener("change", () => { for (const k of knoop.klassen) { if (vak.checked) kies.add(k); else kies.delete(k); } sync(); });
      const label = DT.el("label", { class: klas }, [vak, DT.el("span", { class: "dt-an-vink", "aria-hidden": "true" }), DT.el("span", { class: "dt-an-naam", text: knoop.naam }), knoop.aantal ? DT.el("small", { text: `${knoop.aantal}` }) : null,
        knoop.soort === "klas" ? DT.el("span", { class: "dt-an-stip", hidden: "" }) : null]);
      vakjes.push({ knoop, vak, label });
      return label;
    };
    const opl = (o) => {
      const klap = DT.el("button", { type: "button", class: "dt-an-klap", "aria-expanded": String(!dicht.has(o.id)), "aria-label": `${o.naam} in- of uitklappen`, title: "In- of uitklappen" }, [DT.el("span", { class: "dt-an-chev", "aria-hidden": "true" })]);
      const tel = DT.el("span", { class: "dt-an-tel" });
      const jaren = o.kinderen.map((j) => ({ j, el: DT.el("div", { class: "dt-an-jaar" }, [vakje(j, "dt-an-j"), DT.el("div", { class: "dt-an-klassen" }, j.kinderen.map((k) => vakje(k, "dt-an-k")))]) }));
      const blok = DT.el("div", { class: "dt-an-opl" + (dicht.has(o.id) ? " is-dicht" : "") }, [DT.el("div", { class: "dt-an-oplkop" }, [klap, vakje(o, "dt-an-o"), tel]), DT.el("div", { class: "dt-an-lijf" }, jaren.map((x) => x.el))]);
      klap.addEventListener("click", () => this.klap(o.id, blok, klap, dicht));
      groepen.push({ o, blok, tel, klap, jaren });
      return blok;
    };
    /* Zoeken: een klas blijft staan als haar naam of die van haar opleiding de tekst bevat; wat leeg raakt verdwijnt. */
    const zoek = DT.el("input", { type: "search", class: "dt-an-zoek", placeholder: "Zoek een opleiding of klas", "aria-label": "Zoek een opleiding of klas" });
    const filter = () => {
      const q = zoek.value.trim().toLowerCase(); menu.classList.toggle("is-zoek", !!q);
      for (const g of groepen) {
        const heel = !q || g.o.naam.toLowerCase().includes(q); let nO = 0;
        for (const { j, el: rij } of g.jaren) {
          let nJ = 0;
          for (const k of j.kinderen) { const lab = vakjes.find((v) => v.knoop === k).label, toon = heel || k.naam.toLowerCase().includes(q); lab.toggleAttribute("hidden", !toon); if (toon) nJ++; }
          rij.toggleAttribute("hidden", !nJ); nO += nJ;
        }
        g.blok.toggleAttribute("hidden", !nO);
      }
    };
    zoek.addEventListener("input", filter);
    const alles = DT.el("button", { type: "button", class: "dt-an-link", text: "Alles in- of uitklappen" });
    alles.addEventListener("click", () => { const toe = groepen.some((g) => !dicht.has(g.o.id)); for (const g of groepen) if (dicht.has(g.o.id) !== toe) this.klap(g.o.id, g.blok, g.klap, dicht); });
    const sluit = () => { if (menu.hasAttribute("hidden")) return; menu.setAttribute("hidden", ""); knop.setAttribute("aria-expanded", "false"); document.removeEventListener("mousedown", buiten, true); document.removeEventListener("keydown", toets, true); };
    const buiten = (e) => { if (!menu.contains(e.target) && !knop.contains(e.target)) sluit(); };
    const toets = (e) => { if (e.key === "Escape") { e.stopPropagation(); sluit(); knop.focus(); } };
    const open = () => { menu.removeAttribute("hidden"); knop.setAttribute("aria-expanded", "true"); document.addEventListener("mousedown", buiten, true); document.addEventListener("keydown", toets, true); zoek.focus(); this.stippen(vakjes, legenda); };
    knop.addEventListener("click", () => (menu.hasAttribute("hidden") ? open() : sluit()));
    const pas = DT.el("button", { type: "button", class: "dt-an-doe", text: "Toepassen" }), wis = DT.el("button", { type: "button", class: "dt-an-link", text: "Hele school" }), weg = DT.el("button", { type: "button", class: "dt-an-link", text: "Annuleren" });
    pas.addEventListener("click", () => { const nieuw = this.greep(b.boom, kies); sluit(); this.zetNiveau(DT, nieuw); });
    wis.addEventListener("click", () => { kies.clear(); sync(); });
    weg.addEventListener("click", () => { sluit(); this.vulBalk(DT, el); });
    const stip = (soort, tekst) => DT.el("span", {}, [DT.el("span", { class: `dt-an-stip is-${soort}`, "aria-hidden": "true" }), DT.el("span", { text: tekst })]);
    const legenda = DT.el("div", { class: "dt-an-legenda", hidden: "" }, [DT.el("span", { text: "Lessen in deze browser:" }), stip("vol", "alle studenten bewaard"), stip("deels", "deels bewaard"), stip("leeg", "nog niet opgehaald")]);
    menu.append(
      DT.el("div", { class: "dt-an-top" }, [zoek, b.boom.length > 1 ? alles : null]),
      DT.el("div", { class: "dt-an-boom" }, b.boom.map(opl)),
      legenda,
      DT.el("div", { class: "dt-an-voet" }, [stand, wis, weg, pas]));
    sync();
    el.replaceChildren(DT.el("span", { class: "dt-an-school", text: "Niveau" }), DT.el("span", { class: "dt-an-anker" }, [knop, menu]));
    if (el._periode) el.append(...this.periodeKies(DT));
  },
  /* De periodekeuze in de balk: één knop met een menu. Links de periode (snel, lesperiodes, eigen periodes of eigen
   * datums), rechts waarmee je vergelijkt: een andere periode van dit schooljaar, of dezelfde lesweken van het vorige.
   * Geldt na Toepassen. */
  periodeKies(DT) {
    const nu = new Date(), per = this.periode(DT, nu), vg = this.vergelijk(DT, nu), keuzes = this.periodeKeuzes(DT, nu), ymd = (d) => DtAanwezig.ymd(d);
    const b = this.bewaardePeriode(), kort = (d) => d.toLocaleDateString("nl-NL", { day: "numeric", month: "short" });
    const kies = { key: per.key, van: ymd(per.van), tot: ymd(per.tot) }, verg = b.verg && b.verg.key ? { key: b.verg.key, van: b.verg.van || "", tot: b.verg.tot || "" } : { key: "", van: "", tot: "" };
    if (!verg.van) { verg.van = ymd(new Date(nu.getFullYear(), nu.getMonth(), nu.getDate() - 56)); verg.tot = ymd(new Date(nu.getFullYear(), nu.getMonth(), nu.getDate() - 29)); }
    const knop = DT.el("button", { type: "button", class: "dt-an-kies dt-an-menuknop", "aria-haspopup": "true", "aria-expanded": "false", title: "Kies de periode en waarmee je vergelijkt" },
      [DT.el("span", { text: per.naam + (vg ? `  ↔  ${vg.naam.charAt(0).toLowerCase() + vg.naam.slice(1)}` : "") }), DT.el("span", { class: "dt-an-pijl", "aria-hidden": "true", text: "▾" })]);
    const menu = DT.el("div", { class: "dt-an-menu dt-an-permenu", role: "dialog", "aria-label": "Periode kiezen en vergelijken", hidden: "" });
    const rondjes = [];   // [{ staat, key, label }]
    const sync = () => { for (const r of rondjes) { const aan = r.staat.key === r.key; r.label.classList.toggle("is-aan", aan); r.inp.checked = aan; } for (const d of menu.querySelectorAll(".dt-an-datums")) d.toggleAttribute("hidden", d._staat.key !== "eigen"); };
    const rond = (staat, groep, key, naam, sub = "") => {
      const inp = DT.el("input", { type: "radio", name: groep });
      const label = DT.el("label", { class: "dt-an-r" }, [inp, DT.el("span", { class: "dt-an-rond", "aria-hidden": "true" }), DT.el("span", { class: "dt-an-naam", text: naam }), sub ? DT.el("small", { text: sub }) : null]);
      inp.addEventListener("change", () => { staat.key = key; sync(); });
      rondjes.push({ staat, key, label, inp });
      return label;
    };
    const bereik = (x) => `${kort(x.van)} – ${kort(x.tot)}`;
    const datums = (staat) => {
      const veld = (label, k) => { const i = DT.el("input", { type: "date", class: "dt-an-kies", "aria-label": label, value: staat[k], min: ymd(keuzes[0].van), max: ymd(nu) }); i.addEventListener("change", () => { staat[k] = i.value; }); return i; };
      const el = DT.el("div", { class: "dt-an-datums" }, [veld("Van", "van"), DT.el("span", { text: "t/m" }), veld("Tot en met", "tot")]);
      el._staat = staat; return el;
    };
    const lijst = (staat, groep, snel) => {
      /* Heeft een lesperiode uit het rooster dezelfde naam als een eigen periode, dan staat alleen de eigen periode er. */
      const eigen = keuzes.filter((x) => x.key.startsWith("p:")), les = keuzes.filter((x) => x.key.startsWith("les:") && (x.key === staat.key || !eigen.some((e) => e.naam === x.naam))), kopje = (t) => DT.el("div", { class: "dt-an-kopje", text: t });
      return [...(snel ? keuzes.filter((x) => !x.key.includes(":")).map((x) => rond(staat, groep, x.key, x.naam, x.key === "jaar" ? "" : bereik(x))) : []),
        ...(les.length ? [kopje("Lesperiodes uit het rooster"), ...les.map((x) => rond(staat, groep, x.key, x.naam, bereik(x)))] : []),
        ...(eigen.length ? [kopje("Je eigen periodes"), ...eigen.map((x) => rond(staat, groep, x.key, x.naam, bereik(x)))] : []),
        kopje("Zelf kiezen"), rond(staat, groep, "eigen", "Eigen datums"), datums(staat)];
    };
    const sluit = () => { if (menu.hasAttribute("hidden")) return; menu.setAttribute("hidden", ""); knop.setAttribute("aria-expanded", "false"); document.removeEventListener("mousedown", buiten, true); document.removeEventListener("keydown", toets, true); };
    const buiten = (e) => { if (!menu.contains(e.target) && !knop.contains(e.target)) sluit(); };
    const toets = (e) => { if (e.key === "Escape") { e.stopPropagation(); sluit(); knop.focus(); } };
    knop.addEventListener("click", () => { if (!menu.hasAttribute("hidden")) return sluit(); menu.removeAttribute("hidden"); knop.setAttribute("aria-expanded", "true"); document.addEventListener("mousedown", buiten, true); document.addEventListener("keydown", toets, true); menu.querySelector("label.is-aan input")?.focus(); });
    const fout = DT.el("span", { class: "dt-an-stand", role: "status" });
    const pas = DT.el("button", { type: "button", class: "dt-an-doe", text: "Toepassen" }), weg = DT.el("button", { type: "button", class: "dt-an-link", text: "Annuleren" });
    const goed = (x) => x.key !== "eigen" || (x.van && x.tot && x.van <= x.tot);
    pas.addEventListener("click", () => {
      if (!goed(kies) || (verg.key && !goed(verg))) { fout.textContent = "Vul bij Eigen datums een begin- en einddatum in, in die volgorde."; return; }
      sluit(); this.zetPeriode(DT, kies.key, kies.van, kies.tot, verg.key ? verg : null);
    });
    weg.addEventListener("click", () => { sluit(); for (const el of document.querySelectorAll(".dt-an-niveau")) this.vulBalk(DT, el); });
    menu.append(
      DT.el("div", { class: "dt-an-perkols" }, [
        DT.el("div", { class: "dt-an-perkol", role: "radiogroup", "aria-label": "Periode" }, [DT.el("div", { class: "dt-an-perkop", text: "Periode" }), ...lijst(kies, "dt-an-per", true)]),
        DT.el("div", { class: "dt-an-perkol", role: "radiogroup", "aria-label": "Vergelijken met" }, [DT.el("div", { class: "dt-an-perkop", text: "Vergelijken met" }),
          rond(verg, "dt-an-verg", "", "Niet vergelijken"), rond(verg, "dt-an-verg", "voor", "De periode ervoor", "even lang"),
          rond(verg, "dt-an-verg", this.VORIGJAAR, "Vorig schooljaar", "dezelfde lesweken"), ...lijst(verg, "dt-an-verg", false)])]),
      DT.el("div", { class: "dt-an-voet" }, [fout, weg, pas]));
    sync();
    return [DT.el("span", { class: "dt-an-school dt-an-per", text: "Periode" }), DT.el("span", { class: "dt-an-anker" }, [knop, menu])];
  },

  /* Het hoofdmenu: staat een onderdeel open, dan is Analytics het actieve item en niet Magisters eigen item van de
   * pagina eronder (Aanwezigheid). Sluit het onderdeel terwijl Magister op dezelfde pagina blijft, dan krijgt dat
   * item zijn markering terug; wisselt Magister van pagina, dan zet Magister zelf het nieuwe actieve item. */
  PAGINAS: "#dt-adp, #dt-lrp, #dt-oplp",
  markeer() {
    const los = this.oplLos(DT), wiz = this.wizardOpen();
    if (los) this.oplMarkeer();
    const ul = document.querySelector("ul.main-menu"), li = ul && ul.querySelector(":scope > #dt-menu-analytics");
    if (!li) return;
    /* Staat de wizard open, dan is Analyse maken het actieve item (zie de module wizard), niet Analytics. */
    if (!wiz && document.querySelector(los ? "#dt-adp, #dt-lrp" : this.PAGINAS)) {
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
  /* Opleidingen met een eigen menu-item (oplLos): het item staat er zolang dat geldt en de module aan staat, en is
   * het actieve item zolang de losse pagina Opleidingen open staat. */
  OPL_ICOON: `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M12 3 1 9l11 6 9-4.9V17h2V9L12 3zM5 13.2V17c0 1.7 3.1 3 7 3s7-1.3 7-3v-3.8l-7 3.8-7-3.8z"/></svg>`,
  oplMenu(DT) {
    const ul = document.querySelector("ul.main-menu"); if (!ul) return;
    const li = ul.querySelector(":scope > #dt-menu-opleidingen");
    if (!this.oplLos(DT)) { if (li) li.remove(); return; }
    if (!li) DT.menuItem({ id: "dt-menu-opleidingen", titel: "Opleidingen", tip: "Opleidingen (Docent Tools)", icoon: this.OPL_ICOON, href: "#/opleidingen", klik: () => this.open(DT, "opleidingen") });
    this.oplMarkeer();
  },
  oplMarkeer() {
    const ul = document.querySelector("ul.main-menu"), li = ul && ul.querySelector(":scope > #dt-menu-opleidingen");
    if (!li) return;
    if (document.querySelector("#dt-oplp")) {
      const ander = ul.querySelector(":scope > li.active:not(#dt-menu-opleidingen)");
      if (ander) { this._oplWas = ander.id || ""; ander.classList.remove("active"); }
      li.classList.add("active");
    } else if (li.classList.contains("active")) {
      li.classList.remove("active");
      const terug = this._oplWas ? [...ul.children].find((x) => x.id === this._oplWas) : null;
      if (terug && !ul.querySelector(":scope > li.active")) terug.classList.add("active");
      this._oplWas = null;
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
      .dt-an-anker { position: relative; display: inline-flex; }
      .dt-an-menuknop { display: inline-flex; align-items: center; gap: 8px; cursor: pointer; max-width: 34rem; }
      .dt-an-menuknop > span:first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .dt-an-menu { position: absolute; top: calc(100% + 4px); left: 0; z-index: 1300; width: min(720px, calc(100vw - 6rem)); max-height: min(70vh, 640px); display: flex; flex-direction: column;
        background: var(--sl-color-card-background, #fff); color: var(--sl-color-tab-default-foreground, #233243); border: 1px solid var(--sl-color-card-border, #bcbcbc); border-radius: 8px; box-shadow: 0 12px 32px rgba(0,0,0,.2); }
      .dt-an-menu[hidden] { display: none; }
      .dt-an-top { display: flex; align-items: center; gap: 14px; padding: 10px 14px 0; }
      .dt-an-zoek { flex: 1; min-width: 0; font: inherit; padding: 6px 10px; border-radius: 8px; border: 1px solid color-mix(in srgb, currentColor 25%, transparent); background: transparent; color: inherit; }
      .dt-an-zoek:focus-visible { outline: 2px solid var(--dt-an-accent); outline-offset: 1px; }
      .dt-an-boom { overflow: auto; padding: 10px 14px; display: flex; flex-direction: column; gap: 4px; }
      .dt-an-menu { --dt-an-accent: var(--sl-color-button-primary-solid-idle-background, #056dc2); }
      .dt-an-menu [hidden] { display: none !important; }
      .dt-an-menu label { display: inline-flex; align-items: center; gap: 7px; cursor: pointer; white-space: nowrap; position: relative; }
      .dt-an-menu label small { opacity: .55; font-weight: 400; font-variant-numeric: tabular-nums; }
      /* Magisters eigen stijl haalt gewone vinkjes van het scherm. Daarom tekent het menu zijn eigen vakje; het echte
       * vinkje blijft erachter staan voor het toetsenbord en de schermlezer. */
      .dt-an-menu input[type=checkbox] { position: absolute !important; opacity: 0 !important; width: 1px !important; height: 1px !important; margin: 0 !important; pointer-events: none !important; }
      .dt-an-vink { flex: none; width: 16px; height: 16px; box-sizing: border-box; border: 1.5px solid color-mix(in srgb, currentColor 40%, transparent); border-radius: 5px; position: relative; transition: background .12s, border-color .12s, box-shadow .12s; }
      .dt-an-vink::after { content: ""; position: absolute; opacity: 0; transition: opacity .12s; }
      .dt-an-menu label.is-aan > .dt-an-vink, .dt-an-menu label.is-deels > .dt-an-vink { background: var(--dt-an-accent); border-color: var(--dt-an-accent); }
      .dt-an-menu label.is-aan > .dt-an-vink::after { opacity: 1; left: 4.5px; top: 1px; width: 4px; height: 8px; border: solid #fff; border-width: 0 2px 2px 0; transform: rotate(45deg); }
      .dt-an-menu label.is-deels > .dt-an-vink::after { opacity: 1; left: 3px; right: 3px; top: 5.5px; height: 2px; border-radius: 1px; background: #fff; }
      .dt-an-menu label:hover > .dt-an-vink { border-color: var(--dt-an-accent); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dt-an-accent) 18%, transparent); }
      .dt-an-menu input[type=checkbox]:focus-visible + .dt-an-vink { outline: 2px solid var(--dt-an-accent); outline-offset: 2px; }
      .dt-an-opl { border-radius: 8px; }
      .dt-an-oplkop { display: flex; align-items: center; gap: 6px; padding: 4px 6px 4px 2px; border-radius: 8px; }
      .dt-an-oplkop:hover { background: color-mix(in srgb, currentColor 6%, transparent); }
      .dt-an-klap { flex: none; width: 24px; height: 24px; padding: 0; border: 0; border-radius: 6px; background: transparent; color: inherit; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; }
      .dt-an-klap:hover { background: color-mix(in srgb, currentColor 10%, transparent); } .dt-an-klap:focus-visible { outline: 2px solid var(--dt-an-accent); }
      .dt-an-chev { width: 7px; height: 7px; border: solid currentColor; border-width: 0 1.5px 1.5px 0; transform: rotate(45deg) translate(-1px, -1px); transition: transform .15s; opacity: .7; }
      .dt-an-opl.is-dicht .dt-an-chev { transform: rotate(-45deg) translate(-1px, -1px); }
      .dt-an-menu:not(.is-zoek) .dt-an-opl.is-dicht > .dt-an-lijf { display: none; }
      .dt-an-tel { margin-left: auto; font-size: .85em; opacity: .65; }
      .dt-an-o { font-weight: 700; }
      .dt-an-lijf { padding: 2px 0 8px; }
      .dt-an-jaar { display: grid; grid-template-columns: 11rem minmax(0, 1fr); gap: 6px 10px; align-items: start; padding: 4px 0 0 32px; }
      .dt-an-j { font-weight: 600; padding-top: 4px; }
      .dt-an-klassen { display: flex; flex-wrap: wrap; gap: 6px; }
      /* Een klas is een knop die je aan- en uitzet. */
      .dt-an-menu label.dt-an-k { padding: 3px 10px 3px 6px; border-radius: 999px; border: 1px solid color-mix(in srgb, currentColor 20%, transparent); transition: background .12s, border-color .12s; }
      .dt-an-menu label.dt-an-k > .dt-an-vink { width: 14px; height: 14px; border-radius: 50%; }
      .dt-an-menu label.dt-an-k.is-aan > .dt-an-vink::after { left: 3.5px; top: .5px; width: 3.5px; height: 7px; }
      .dt-an-menu label.dt-an-k:hover { border-color: var(--dt-an-accent); }
      .dt-an-menu label.dt-an-k.is-aan { background: color-mix(in srgb, var(--dt-an-accent) 12%, transparent); border-color: var(--dt-an-accent); }
      .dt-an-menu label.dt-an-k.is-aan > .dt-an-naam { font-weight: 600; }
      .dt-an-stip { flex: none; width: 7px; height: 7px; border-radius: 50%; background: #b9c1c9; }
      .dt-an-stip.is-vol { background: #2e9e5b; } .dt-an-stip.is-deels { background: #e0a100; }
      .dt-an-stip.is-leeg { background: transparent; box-shadow: inset 0 0 0 1.5px #9aa5b0; }
      .dt-an-legenda { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 14px; padding: 8px 14px 0; font-size: .85em; opacity: .8; }
      .dt-an-legenda > span { display: inline-flex; align-items: center; gap: 5px; }
      .dt-an-voet { display: flex; flex-wrap: wrap; align-items: center; gap: 14px; padding: 10px 14px; margin-top: 10px; border-top: 1px solid var(--sl-color-card-border, #bcbcbc); }
      .dt-an-stand { margin-right: auto; opacity: .75; }
      .dt-an-doe { font: inherit; font-weight: 600; padding: 5px 16px; border-radius: 6px; border: 0; cursor: pointer; background: var(--sl-color-button-primary-solid-idle-background, #056dc2); color: #fff; }
      .dt-an-doe:focus-visible { outline: 2px solid var(--sl-color-border-focused, #1f97f9); outline-offset: 2px; }
      .dt-an-per { margin-left: 18px; }
      .dt-an-permenu { width: min(640px, calc(100vw - 6rem)); }
      .dt-an-perkols { display: grid; grid-template-columns: 1fr 1fr; gap: 0 22px; padding: 12px 14px 0; overflow: auto; }
      @media (max-width: 760px) { .dt-an-perkols { grid-template-columns: 1fr; } }
      .dt-an-perkol { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
      .dt-an-perkol + .dt-an-perkol { border-left: 1px solid color-mix(in srgb, currentColor 14%, transparent); padding-left: 22px; }
      .dt-an-perkop { font-weight: 700; margin-bottom: 4px; }
      .dt-an-kopje { font-size: .78em; text-transform: uppercase; letter-spacing: .04em; opacity: .6; margin: 10px 0 2px; }
      .dt-an-menu label.dt-an-r { display: flex; padding: 4px 6px; border-radius: 6px; }
      .dt-an-menu label.dt-an-r:hover { background: color-mix(in srgb, currentColor 6%, transparent); }
      .dt-an-menu label.dt-an-r small { margin-left: auto; padding-left: 10px; }
      .dt-an-menu label.dt-an-r.is-aan > .dt-an-naam { font-weight: 600; }
      .dt-an-menu input[type=radio] { position: absolute !important; opacity: 0 !important; width: 1px !important; height: 1px !important; margin: 0 !important; pointer-events: none !important; }
      .dt-an-rond { flex: none; width: 16px; height: 16px; box-sizing: border-box; border-radius: 50%; border: 1.5px solid color-mix(in srgb, currentColor 40%, transparent); transition: border-color .12s, border-width .12s, box-shadow .12s; }
      .dt-an-menu label.is-aan > .dt-an-rond { border: 5px solid var(--dt-an-accent); }
      .dt-an-menu label:hover > .dt-an-rond { border-color: var(--dt-an-accent); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dt-an-accent) 18%, transparent); }
      .dt-an-menu input[type=radio]:focus-visible + .dt-an-rond { outline: 2px solid var(--dt-an-accent); outline-offset: 2px; }
      .dt-an-datums { display: flex; align-items: center; gap: 6px; padding: 2px 6px 4px 29px; }
      .dt-an-datums input { max-width: 9.5rem; }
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

/* De ingangen: de tegel op Aanwezigheid en het item in het hoofdmenu. Ze staan er zolang Analytics aan staat (de
 * schakelaar van deze module) en minstens één onderdeel aan staat. */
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

/* Analyse maken (de wizard): een eigen item in het hoofdmenu, onder Analytics of Aanwezigheid. Standaard uit. */
DT.register({
  id: "wizard",
  init(DT) {
    if (!DT.isTop) return;
    this._stop = DT.observe(() => this.mount(DT), { debounce: 300, poll: 1500 });
  },
  destroy() { this._stop && this._stop(); document.querySelectorAll("#dt-menu-wizard").forEach((el) => el.remove()); },
  mount(DT) {
    const li = DT.menuItem({ id: "dt-menu-wizard", titel: "Analyse maken", tip: "Analyse maken (Docent Tools)", icoon: DtAnalytics.WIZARD_ICOON, href: "#/aanwezigheid", klik: () => DtAnalytics.wizard(DT) });
    if (!li) return;
    const ul = li.parentElement, tekst = (x) => { const a = [...x.children].find((c) => c.localName === "a"); return a ? (a.querySelector("span.caption") || a).textContent.replace(/\s+/g, " ").trim() : ""; };
    const voor = ul.querySelector(":scope > #dt-menu-analytics") || [...ul.querySelectorAll(":scope > li")].find((x) => /^aanwezigheid$/i.test(tekst(x)));
    if (voor && voor.nextElementSibling !== li) voor.after(li);
    /* Het actieve item zolang de wizard open staat; daarna krijgt Magisters eigen item zijn markering terug. */
    const open = DtAnalytics.wizardOpen();
    if (open) { for (const x of ul.querySelectorAll(":scope > li.active")) if (x !== li) { this._was = x.id || this._was || ""; x.classList.remove("active"); } li.classList.add("active"); }
    else if (li.classList.contains("active")) {
      li.classList.remove("active");
      const id = /^#\/aanwezigheid(\/|$)/.test(DT.route.pad()) ? "menu-attendance-tiles" : this._was, terug = id ? [...ul.children].find((x) => x.id === id) : null;
      if (terug && !ul.querySelector(":scope > li.active")) terug.classList.add("active");
      this._was = null; DtAnalytics.markeer();
    }
  },
});
