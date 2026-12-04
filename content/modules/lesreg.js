/* Lesregistraties: aanwezigheid van één of meer klassen, per vak of docent, over een instelbare periode.
 *
 * Een onderdeel van Analytics (analytics.js: tegel op Aanwezigheid, hoofdmenu, zijkolom en de wisselaar onder de kop).
 * Kies klassen (uit Magister) en een periode; per student worden het
 * rooster en de registraties opgehaald (dezelfde bron en berekening als Inzicht: vzStats in verzuiminzicht.js).
 * Daarna filter je direct op vak en/of docent en bekijk je:
 *  - Per student: lessen, aanwezig, te laat, gemist, ziek, ongeoorloofd, uitgestuurd en aanwezig %;
 *  - Per les: elk lesmoment (datum, tijd, vak, docent) met wie er te laat of afwezig was;
 *  - Per vak en per docent: de totalen.
 * Alles is naar Excel te exporteren (ook een blad met elke les per student en de registraties). Er wordt niets in
 * Magister gewijzigd; alles via je eigen Magister-sessie.
 *
 * Staan de resultaten er, dan maken de keuzes plaats voor een samenvatting (klassen, periode, filter, herkomst van
 * de gegevens) met de knop "Andere selectie". Is er een gedeelde map gekozen, dan worden de lessen per klas daar
 * bewaard (LesOpslag in lesopslag.js) en hoeft een volgende lijst alleen de laatste weken bij te werken. */
DT.register({
  id: "lesreg",
  init(DT) {
    if (!DT.isTop) return;
    this._stop = DT.observe(() => this.mount(DT), { debounce: 300, poll: 1500 });
    this._hash = () => { if (this._dlg && !/^#\/aanwezigheid\/?$/.test(DT.route.pad())) this.sluit(true); };
    window.addEventListener("hashchange", this._hash);
    /* Terug en Vooruit in de browser: de pagina en het gekozen tabblad zijn stappen in de geschiedenis (DT.route). */
    this._routeStop = DT.route.luister("lesreg", (r) => {
      if (!r) return this.sluit(true);
      if (!this._dlg) return this.mount(DT);
      if (r.weergave && this._filter && r.weergave !== this._filter.weergave) this._bar?.querySelector(`dna-tab-button[data-view="${r.weergave}"]`)?.click();
    });
  },
  destroy() {
    this._stop && this._stop(); window.removeEventListener("hashchange", this._hash); this._routeStop && this._routeStop();
    this.sluit();
  },
  /* stil: niets aan de geschiedenis doen (de pagina verdween of het adres wisselde). */
  sluit(stil = false) {
    this._run = (this._run || 0) + 1; this._bezig = false;   // een openen dat nog op Magister wacht, gaat niet door
    if (!stil && this._dlg && DT.route.nu("lesreg")) DT.route.zet(null); this._bar = null; this._ui = null; this._dlg?.remove(); this._dlg = null; document.querySelectorAll(".dt-lr-open").forEach((el) => el.classList.remove("dt-lr-open"));
  },

  /* ---------- openen na Terug, Vooruit, herladen of vanaf een andere pagina (de tegel staat in analytics.js) ---------- */
  mount(DT) {
    if (typeof DtAnalytics !== "undefined") DtAnalytics.menuSluit?.(DT);
    /* Ook als het adres stil is aangepast en niet meer naar deze pagina wijst. */
    if (this._dlg && (!this._dlg.isConnected || !document.querySelector("mg-att-tiles") || !DT.route.nu("lesreg"))) this.sluit(true);
    /* Na Terug, Vooruit of herladen: de geschiedenis zegt dat Lesregistraties open staat. */
    if (!this._dlg && !this._bezig && Date.now() > (this._nietVoor || 0) && DT.route.nu("lesreg") && /^#\/aanwezigheid\/?$/.test(DT.route.pad()) && document.querySelector("mg-att-tiles")) this.open(DT, true);
    let wil = false; try { wil = sessionStorage.getItem("dt-lr-open") === "1"; } catch {}
    if (wil && document.querySelector("mg-att-tiles") && !this._dlg) { try { sessionStorage.removeItem("dt-lr-open"); } catch {} this.open(DT, true); }
  },

  ymd(d) { return DtAanwezig.ymd(d); },
  tijd(d) { return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; },
  /* Een moment (ms) als "vandaag om 14:02", "gisteren om 09:15" of "20-11-2026 om 14:02". */
  moment(ms) {
    if (!ms || !isFinite(ms)) return "nog niet";
    const d = new Date(ms), nu = new Date(), dag = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(), n = Math.round((dag(nu) - dag(d)) / 864e5);
    return `${n === 0 ? "vandaag" : n === 1 ? "gisteren" : this.datum(d)} om ${this.tijd(d)}`;
  },
  datum(d) { return `${String(d.getDate()).padStart(2, "0")}-${String(d.getMonth() + 1).padStart(2, "0")}-${d.getFullYear()}`; },
  CAT: { OK: "aanwezig", TL: "te laat", AB_OK: "absent geoorloofd", AB_NO: "absent ongeoorloofd", ZK: "ziek", UI: "uitgestuurd", VR: "vrijgesteld" },

  /* De gedeelde periodes (zonder vorig schooljaar: Magister geeft daarvan geen klassen meer), plus eigen datums.
   * Een eigen periode heet hier alleen naar haar naam: de datums staan er in de samenvatting al achter. */
  periodes(DT) {
    return [...DtAanwezig.periodes(DT).filter((k) => k.key !== "vorig").map((k) => (k.kort ? { ...k, naam: k.kort } : k)), { key: "eigen", naam: "Eigen datums…" }];
  },

  /* ---------- venster ---------- */
  async open(DT, pagina = null) {
    if (this._dlg || this._bezig) return;
    /* Vanuit de zijkolom: naar Aanwezigheid en daar de subpagina openen. */
    if (pagina === null) {
      if (!/^#\/aanwezigheid\/?$/.test(DT.route.pad()) || !document.querySelector("mg-att-tiles")) {
        try { sessionStorage.setItem("dt-lr-open", "1"); } catch {}
        if (!/^#\/aanwezigheid\/?$/.test(DT.route.pad())) location.hash = "#/aanwezigheid";
        return;
      }
    }
    /* Het openen wacht op Magister. Zolang het loopt probeert mount() het niet opnieuw; sluit de pagina intussen
     * (een ander onderdeel van Analytics, Terug), dan bouwt dit openen niets meer. */
    const run = this._run = (this._run || 0) + 1;
    this._bezig = true;
    try { await this.bouw(DT, run); }
    finally { if (run === this._run) this._bezig = false; }
  },
  async bouw(DT, run) {
    this.css();
    const peil = this.ymd(new Date());
    const { klassen, status: klasStatus } = await DtAanwezig.klassen(DT, { peil });
    if (run !== this._run) return;
    /* Zonder klassen blijft de route staan: pas na een kwartminuut een nieuwe poging, niet bij elke ronde van mount(). */
    if (!klassen.length) this._nietVoor = Date.now() + 15000;
    if (!klassen.length) return DT.toast(klasStatus === 200 ? "Geen klassen gevonden in Magister." : `De klassen ophalen lukte niet (Magister antwoordde ${klasStatus || "niet"}).`, "err", 5000);
    let bewaard = []; try { bewaard = JSON.parse(localStorage.getItem("dt-lesreg-klassen") || "[]"); } catch {}
    const gekozen = new Set(bewaard.filter((k) => klassen.some((x) => x.naam === k)));
    /* Het niveau van Analytics (opleiding, leerjaar of klas) bepaalt de selectie; zonder niveau de vorige keuze. */
    const bijAlle = [], vanNiveau = (namen) => { if (!namen) return; gekozen.clear(); for (const k of namen) if (klassen.some((x) => x.naam === k)) gekozen.add(k); for (const f of bijAlle) f(); };
    vanNiveau(await DtAnalytics.klassenVanNiveau(DT));
    if (run !== this._run) return;
    DtAnalytics.volg("lesreg", async () => { if (!this._ronde?.bezig && document.getElementById("dt-lrp")) { vanNiveau(await DtAnalytics.klassenVanNiveau(DT)); if (this._data) this._andere?.(); } });
    /* De klassen per opleiding (het begin van de klasnaam, zoals op de pagina Opleidingen): het vakje kiest de hele
     * opleiding, openklappen toont de losse klassen. Met maar één opleiding staan de klassen er gewoon. */
    const groepen = OplReken.groepen(Object.fromEntries(klassen.map((k) => [k.naam, k.aantal ?? null])));
    const kiezer = DT.el("div", { class: groepen.length > 1 ? "dt-lr-groepen" : "" }, groepen.map((g) => {
      const vak = DT.el("input", { type: "checkbox", "aria-label": `Alle klassen van ${g.groep}` }), tel = DT.el("small", { class: "dt-lr-zacht" });
      const knoppen = g.leden.map((k) => DT.el("button", { type: "button", class: "dt-lr-chip", "data-klas": k.naam, text: `${k.naam}${k.aantal ? ` (${k.aantal})` : ""}` }));
      const bij = () => {
        const n = g.leden.filter((k) => gekozen.has(k.naam)).length;
        for (const b of knoppen) b.setAttribute("aria-pressed", String(gekozen.has(b.dataset.klas)));
        vak.checked = n === g.leden.length; vak.indeterminate = n > 0 && n < g.leden.length;
        tel.textContent = vak.indeterminate ? `${n} van ${g.leden.length} klassen gekozen` : `${n ? "✓ " : ""}${g.leden.length} ${g.leden.length === 1 ? "klas" : "klassen"}${g.studenten ? ` · ${g.studenten}` : ""}${n ? " · gekozen" : ""}`;
        tel.dataset.staat = !n ? "geen" : vak.indeterminate ? "deels" : "alle";   // ook dichtgeklapt te zien (zie de opmaak)
      };
      for (const b of knoppen) b.addEventListener("click", () => { const k = b.dataset.klas; gekozen.has(k) ? gekozen.delete(k) : gekozen.add(k); bij(); });
      vak.addEventListener("change", () => { for (const k of g.leden) vak.checked ? gekozen.add(k.naam) : gekozen.delete(k.naam); bij(); });
      bij(); bijAlle.push(bij);
      const chips = DT.el("div", { class: "dt-lr-chips" }, knoppen);
      if (groepen.length < 2) return chips;
      return DT.el("details", { class: "dt-lr-groep", ...(vak.indeterminate ? { open: "" } : {}) }, [DT.el("summary", {}, [DT.el("label", {}, [vak, DT.el("b", { text: g.groep })]), tel]), chips]);
    }));
    const keuzes = this.periodes(DT);
    const per = DT.el("select", { class: "dt-lr-veld dt-lr-periode" }, keuzes.map((k) => DT.el("option", { value: k.key, text: k.naam })));
    const nu = (DT.periodes?.() || []).find((p) => new Date() >= p.begin && new Date() <= p.einde); per.value = nu ? `p:${nu.id}` : "4w";
    const van = DT.el("input", { type: "date", class: "dt-lr-veld" }), tot = DT.el("input", { type: "date", class: "dt-lr-veld", value: peil });
    van.value = this.ymd(new Date(Date.now() - 28 * 864e5));
    const eigen = DT.el("span", { class: "dt-lr-eigen" }, [van, DT.el("span", { text: "t/m" }), tot]);
    const toonEigen = () => { eigen.style.display = per.value === "eigen" ? "" : "none"; };
    per.addEventListener("change", toonEigen); toonEigen();
    const status = DT.el("p", { class: "dt-lr-zacht dt-lr-status", "aria-live": "polite" });
    const balk = DT.el("div", { class: "dt-lr-balk" }, DT.el("i"));
    const resultaat = DT.el("div", { class: "dt-lr-resultaat" });
    const start = this.knop(DT, "Ophalen", null, true);
    let kaart;
    /* Weggaan breekt niets af: het ophalen loopt door en de stand staat onderin het hoofdmenu (zie ronde). */
    const weg = () => this.sluit();
    const stop = DT.el("button", { type: "button", class: "dt-lr-link dt-lr-stop", text: "Stoppen" });
    stop.addEventListener("click", () => { if (this._ronde?.bezig) this._ronde.stop = true; });
    /* De gedeelde map (dezelfde als de back-up van Opleidingen): daar blijven de lijsten per klas bewaard. */
    const O = LesOpslag;
    let map = window.showDirectoryPicker ? await O.map() : null;
    if (run !== this._run) return;
    const mapRegel = DT.el("p", { class: "dt-lr-zacht dt-lr-mapregel" });
    const toonMap = () => {
      /* De lijsten staan in de extensie; de map is een kopie voor wie een back-up wil of op twee computers werkt. */
      const basis = "Lijsten worden op deze computer bewaard (in de extensie); een volgende keer worden alleen de laatste weken bijgewerkt.";
      if (!map) return mapRegel.replaceChildren(basis);
      if (map.h) return mapRegel.replaceChildren(`${basis} Een kopie gaat naar de map "${map.h.name}" (submap ${O.SUB}).${map.mag ? "" : map.wacht ? ` ${O.WACHT}` : " Chrome vraagt bij Ophalen om toegang tot de map."}`);
      mapRegel.replaceChildren(`${basis} Wil je ook een kopie in een map (op de computer of in OneDrive)? `, instellen);
    };
    /* De map kies je in de zijkolom (Meer › Back-up en opslag); hier alleen de stand en een knop daarheen. */
    const instellen = DT.el("button", { type: "button", class: "dt-lr-link", text: "Map instellen" });
    instellen.addEventListener("click", () => chrome.runtime.sendMessage({ type: "openOptions", anker: "backup" }).catch(() => {}));
    toonMap();
    const opMap = async () => {
      if (!mapRegel.isConnected) return document.removeEventListener("dt:map", opMap);   // pagina gesloten
      map = await O.map(); toonMap();
    };
    document.addEventListener("dt:map", opMap);
    const toonBezig = (aan) => { if (aan) start.setAttribute("disabled", ""); else start.removeAttribute("disabled"); balk.classList.toggle("is-bezig", aan); stop.style.display = aan ? "" : "none"; };
    /* wijze: "" gewoon ophalen, "aanvullen" ook als dat net nog is gedaan, "vol" alles opnieuw (volledige controle). */
    const draai = async (klasNamen, p, wijze, klasTekst) => {
      if (this._ronde?.bezig) return;
      /* Toegang tot de map vraagt een klik; dit is er een. */
      if (map?.h && !map.mag) {
        status.textContent = "Toegang tot de map vragen…";
        map.mag = await O.toegang(map.h); toonMap();
        if (!map.mag) DT.toast(`Geen toegang tot de map: er gaat nu geen kopie heen. De lijst wordt wel in de extensie bewaard. ${map.wacht ? O.WACHT : ""}`.trim(), "info", 7000);
      }
      resultaat.replaceChildren(); kaart.style.display = ""; toonBezig(true);
      this.ronde(DT, klasNamen, p, { map: map?.mag ? map.h : null, vol: wijze === "vol", vers: wijze === "aanvullen", klasTekst });
    };
    start.addEventListener("click", () => {
      if (!gekozen.size) return DT.toast("Kies eerst één of meer klassen.", "err");
      try { localStorage.setItem("dt-lesreg-klassen", JSON.stringify([...gekozen])); } catch {}
      let p = keuzes.find((k) => k.key === per.value);
      if (p.key === "eigen") {
        const x = new Date(`${van.value}T00:00:00`), y = new Date(`${tot.value}T23:59:59`);
        if (isNaN(x) || isNaN(y) || y < x) return DT.toast("Kies een geldige begin- en einddatum.", "err");
        p = { key: "eigen", naam: `${this.datum(x)} t/m ${this.datum(y)}`, van: x, tot: y > new Date() ? new Date() : y };
      }
      /* Voor de samenvatting: een hele opleiding bij naam, de rest als losse klassen. lopend: de periode loopt tot nu. */
      const klasTekst = groepen.flatMap((g) => {
        const aan = g.leden.filter((k) => gekozen.has(k.naam)).map((k) => k.naam);
        return aan.length > 1 && aan.length === g.leden.length ? [`${g.groep} (alle ${aan.length} klassen)`] : aan;
      }).join(", ");
      draai([...gekozen], { ...p, lopend: Date.now() - p.tot < 60e3 }, "", klasTekst);
    });
    /* Wat de lopende ronde aan deze pagina meldt. */
    this._ui = {
      voortgang: (r) => { balk.firstChild.style.width = `${Math.round(100 * r.i / Math.max(1, r.n))}%`; status.textContent = r.tekst; },
      /* De resultaten staan er: de keuzes maken plaats voor een samenvatting met "Andere selectie". */
      klaar: () => { toonBezig(false); this._ongezien = false; kaart.style.display = "none"; this.teken(DT, resultaat, status); },
      fout: (tekst) => { toonBezig(false); status.textContent = tekst; },
    };
    this._andere = () => { resultaat.replaceChildren(); kaart.style.display = ""; status.textContent = ""; balk.firstChild.style.width = "0"; pagina_.scrollIntoView?.({ block: "start" }); };
    /* Dezelfde lijst nog eens, vanuit de samenvatting: aanvullen of volledig controleren. */
    this._opnieuw = (wijze) => { const d = this._data; if (d) draai(d.klassen, d.per.lopend ? { ...d.per, tot: new Date() } : d.per, wijze, d.klasTekst); };
    /* Magisters eigen paginakop met kruimelpad, zoals Meldingen en Registraties (invert als de echte kop dat ook is). */
    const kop = DT.el("dna-page-header", { heading: DtAnalytics.NAAM });
    const echt = DT.deepQuery("att-attendance-dashboard")?.shadowRoot?.querySelector("dna-page-header");
    if (!echt || echt.hasAttribute("invert")) kop.setAttribute("invert", "");
    kop.append(...DtAnalytics.kruimels(DT, "lesreg", weg));
    const pagina_ = DT.el("section", { id: "dt-lrp", class: "dt-lr", "aria-label": "Analytics: lesregistraties" }, [kop, DtAnalytics.nav(DT, "lesreg"), DtAnalytics.balk(DT),
      DT.el("div", { class: "dt-lr-inhoud" }, [
        (kaart = DT.el("dna-card", { class: "dt-lr-kaart" }, [
          DT.el("h2", { text: "Selectie" }),
          DT.el("p", { class: "dt-lr-zacht", text: groepen.length > 1 ? "Vink een hele opleiding aan, of klap haar open om losse klassen te kiezen. Kies daarna een periode; filteren op vak of docent kan in de resultaten." : "Kies één of meer klassen en een periode. Daarna filter je op vak of docent." }),
          DT.el("div", { class: "dt-lr-veldgroep" }, [DT.el("span", { class: "dt-lr-label", text: groepen.length > 1 ? "Opleidingen en klassen" : "Klassen" }), kiezer]),
          DT.el("div", { class: "dt-lr-rij" }, [DT.el("label", { class: "dt-lr-veldgroep" }, [DT.el("span", { class: "dt-lr-label", text: "Periode" }), per]), eigen, start]),
          mapRegel, balk, DT.el("div", { class: "dt-lr-voortgang" }, [status, stop]),
        ])),
        resultaat,
      ])]);
    const tiles = document.querySelector("mg-att-tiles"), uv = tiles?.parentElement;
    if (!uv) return;
    uv.classList.add("dt-lr-open"); tiles.after(pagina_);
    this._dlg = pagina_;
    if (!DT.route.nu("lesreg")) DT.route.zet("lesreg", {});
    this.componenten();
    /* Loopt er nog een ronde, of is er een klaar terwijl je ergens anders was? Dan gaat de pagina daar verder. */
    toonBezig(!!this._ronde?.bezig);
    if (this._ronde?.bezig) this._ui.voortgang(this._ronde);
    else if (this._ongezien && this._data) { DT.taak("lesreg", null); this._ui.klaar(); }
    else if (this._ronde?.fout) { DT.taak("lesreg", null); status.textContent = this._ronde.fout; this._ronde.fout = ""; }
  },
  /* Eén ronde ophalen. Die hangt niet aan de pagina: ga je in Magister ergens anders heen, dan loopt ze door, staat
   * de stand onderin het hoofdmenu (DT.taak) en gaat alles wat is opgehaald naar de map. Is de pagina open, dan
   * krijgt die de voortgang en het resultaat (this._ui); anders blijft de melding in het menu staan tot je klikt. */
  async ronde(DT, klassen, per, opties) {
    const r = this._ronde = { bezig: true, stop: false, i: 0, n: 1, tekst: "", fout: "" }, open = () => this.open(DT);
    try {
      const d = await this.ophalen(DT, klassen, per, (i, n, tekst) => {
        if (r.stop) throw new Error("afgebroken");
        Object.assign(r, { i, n, tekst }); this._ui?.voortgang(r);
        DT.taak("lesreg", { titel: "Lesregistraties", tekst: tekst.replace(/^Student (\d+ van \d+):.*/, "student $1") || "bezig…", deel: i / Math.max(1, n), open, stop: () => { r.stop = true; } });
      }, opties);
      d.klasTekst = opties.klasTekst || "";
      this._data = d; this._filter = { vakken: new Set(), docenten: new Set(), weergave: this._filter?.weergave || "student" };
      r.bezig = false;
      if (this._ui) { DT.taak("lesreg", null); this._ui.klaar(); }
      else { this._ongezien = true; DT.taak("lesreg", { titel: "Lesregistraties", tekst: "De lijst is klaar: klik om te bekijken", klaar: true, open }); }
    } catch (e) {
      r.bezig = false;
      const gestopt = String(e?.message) === "afgebroken";
      r.fout = gestopt ? "Gestopt. Wat al was opgehaald is bewaard." : `Er ging iets mis: ${e?.message || e}`;
      if (this._ui) { DT.taak("lesreg", null); this._ui.fout(r.fout); r.fout = ""; }
      else if (gestopt) { DT.taak("lesreg", null); r.fout = ""; }
      else DT.taak("lesreg", { titel: "Lesregistraties", tekst: r.fout, fout: true, open });
    }
  },
  /* Magisters onderdelen negeren attributen die de extensie zet; het netwerk-script in de pagina zet ze opnieuw. */
  componenten() {
    window.postMessage({ type: "dt:attr:opnieuw", diep: false, selector: "#dt-lrp :is(dna-page-header, dna-tabs, dna-tab-bar, dna-button, dna-card)", attr: ["heading", "invert", "orientation", "variant", "fill", "size"] }, "*");
  },
  knop(DT, tekst, fn, hoofd = false, extra = "") {
    const b = DT.el("dna-button", { class: "dt-lr-knop", text: tekst, ...(hoofd ? { variant: "primary" } : {}), ...(/stil/.test(extra) ? { fill: "clear" } : {}), ...(/klein/.test(extra) ? { size: "sm" } : {}) });
    if (fn) b.addEventListener("click", fn);
    return b;
  },

  /* ---------- ophalen ---------- */
  /* Met een map (LesOpslag): per student alleen ophalen wat de bewaarde lijst nog niet dekt, meestal de laatste
   * weken, en het resultaat weer bewaren. De opslag geldt voor het lopende schooljaar; een periode die eerder
   * begint wordt gewoon in haar geheel opgehaald. bron: waar de gegevens van deze lijst vandaan kwamen. */
  ophalen(DT, klassen, per, voortgang, opties = {}) { return DtBron.werkBij(DT, klassen, per, voortgang, opties); },

  /* ---------- op de pagina Analytics ----------
   * Tekent één weergave (student, les, week, vak of docent) in doel, voor de klassen van het gekozen niveau over dit
   * schooljaar. De lessen komen uit de gedeelde opslag; alleen wat die nog niet dekt komt uit Magister. stempel:
   * verandert als de klassen opnieuw zijn opgehaald, zodat de lijst dan opnieuw wordt gelezen. */
  inbed(DT, doel, { weergave, klassen, stempel = 0, klasTekst = "", per = null }) {
    this.css();
    const sleutel = `${klassen.join("|")}#${stempel}`, I = this._in || (this._in = { sleutel: "", bezig: false, tekst: "", fout: "", doel: null });
    I.doel = doel; I.weergave = weergave; I.arg = { sleutel, klassen, klasTekst, per };
    const toon = () => {
      const el = I.doel; if (!el || !el.isConnected) return;
      if (I.bezig) return el.replaceChildren(DT.el("p", { class: "dt-lr-zacht", role: "status", text: I.tekst || "Lessen lezen…" }));
      if (I.fout) { const k = DT.el("button", { type: "button", class: "dt-lr-link", text: "Opnieuw proberen" }); k.addEventListener("click", () => laad({})); return el.replaceChildren(DT.el("p", { class: "dt-lr-melding", role: "alert" }, [I.fout, " ", k])); }
      if (!this._data) return;
      this.teken(DT, el, DT.el("span"));
    };
    const laad = async (opties) => {
      if (I.bezig) return;
      const a = I.arg;
      Object.assign(I, { bezig: true, fout: "", tekst: "", sleutel: a.sleutel });
      toon();
      const nu = new Date(), per = a.per ? { ...a.per, lopend: nu - a.per.tot < 864e5 } : { key: "jaar", naam: "Dit schooljaar", van: new Date(DtAanwezig.schooljaar()), tot: nu, lopend: true };
      try {
        const d = await this.ophalen(DT, a.klassen, per, (i, n, tekst, soort) => { I.tekst = soort === "student" ? `Lessen lezen: student ${Math.min(i + 1, n)} van ${n}…` : tekst || I.tekst; if (I.doel?.isConnected) I.doel.firstChild && (I.doel.firstChild.textContent = I.tekst); }, { kort: true, lees: true, ...opties });
        d.klasTekst = a.klasTekst;
        this._data = d; this._filter = { vakken: this._filter?.vakken || new Set(), docenten: this._filter?.docenten || new Set(), weergave: "student" };
      } catch (e) { I.fout = `De lessen lezen lukte niet: ${e?.message || e}`; I.sleutel = ""; }
      I.bezig = false;
      /* Koos je intussen een ander niveau, dan volgt dat meteen. */
      if (!I.fout && I.arg.sleutel !== I.sleutel) return laad({});
      toon();
    };
    this._opnieuw = (wijze) => laad(wijze === "vol" ? { vol: true } : { vers: true });
    if (I.bezig || (I.sleutel === sleutel && (this._data || I.fout))) return toon();
    laad({});
  },
  /* Het Excel-bestand met alle bladen, voor de knop Exporteren van Analytics: de lijst die er staat, of eerst lezen. */
  async inbedExcel(DT, opties) {
    const I = this._in, sleutel = `${opties.klassen.join("|")}#${opties.stempel || 0}`;
    if (!this._data || !I || I.sleutel !== sleutel) {
      const doel = DT.el("div");
      this.inbed(DT, doel, { weergave: "student", ...opties });
      for (let i = 0; i < 600 && this._in.bezig; i++) await new Promise((ok) => setTimeout(ok, 500));
    }
    if (!this._data || this._in.fout) return DT.toast(this._in.fout || "Er zijn nog geen lessen om te exporteren.", "err", 6000);
    return this.excel(DT);
  },

  /* ---------- berekenen ---------- */
  past(l) { const f = this._filter; return (!f.vakken.size || f.vakken.has(l.vak)) && (!f.docenten.size || (l.docent || "").split(", ").some((d) => f.docenten.has(d))); },
  telling(lessen) {
    const g = { lessen: 0, telt: 0, aanwezig: 0, teLaat: 0, afwezig: 0, ziek: 0, abOk: 0, abNo: 0, ui: 0, vrij: 0, pct: null };
    for (const l of lessen) {
      g.lessen++;
      if (l.cat === "VR") { g.vrij++; continue; }
      g.telt++;
      if (l.cat === "OK" || l.cat === "TL") { g.aanwezig++; if (l.cat === "TL") g.teLaat++; } else { g.afwezig++; if (l.cat === "ZK") g.ziek++; if (l.cat === "AB_OK") g.abOk++; if (l.cat === "AB_NO") g.abNo++; if (l.cat === "UI") g.ui++; }
    }
    g.pct = DtAanwezig.pct(g.aanwezig, g.telt, null);
    return g;
  },
  /* Lesmomenten over studenten heen: zelfde begin, vak en docent. */
  momenten(studenten) {
    const per = new Map();
    for (const s of studenten) for (const l of s.lessen) {
      if (!this.past(l)) continue;
      const k = `${l.begin.getTime()}|${l.vak}|${l.docent}`;
      if (!per.has(k)) per.set(k, { begin: l.begin, einde: l.einde, vak: l.vak, docent: l.docent, klassen: new Set(), rijen: [] });
      const m = per.get(k); m.klassen.add(s.l.klas); m.rijen.push({ s: s.l, l });
    }
    return [...per.values()].sort((a, b) => a.begin - b.begin);
  },
  groepen(studenten, sleutel) {
    const per = new Map();
    for (const s of studenten) for (const l of s.lessen) {
      if (!this.past(l)) continue;
      const ks = sleutel === "docent" ? (l.docent || "—").split(", ") : [l.vak];
      for (const k of ks) { if (!per.has(k)) per.set(k, []); per.get(k).push(l); }
    }
    return [...per.entries()].map(([k, ls]) => ({ naam: k, ...this.telling(ls) })).sort((a, b) => (a.pct ?? 101) - (b.pct ?? 101));
  },

  weken(studenten) {
    const per = new Map();
    for (const s of studenten) for (const l of s.lessen) {
      if (!this.past(l)) continue;
      const w = isoWeek(l.begin), k = `${w.y}-${String(w.w).padStart(2, "0")}`;
      if (!per.has(k)) { const ma = new Date(l.begin); ma.setDate(ma.getDate() - ((ma.getDay() + 6) % 7)); per.set(k, { k, week: w.w, jaar: w.y, ma, lessen: [] }); }
      per.get(k).lessen.push(l);
    }
    return [...per.values()].sort((a, b) => a.k.localeCompare(b.k)).map((w) => ({ ...w, ...this.telling(w.lessen) }));
  },
  /* Kleur bij een percentage: zelfde grenzen als de kleurschaal in Excel. */
  kleur(p) { return p == null ? "var(--lr-lijn)" : DtAanwezig.kleur(p); },

  /* ---------- tonen ---------- */
  teken(DT, doel, status) {
    const d = this._data, f = this._filter;
    const alleLessen = d.studenten.flatMap((s) => s.lessen);
    const vakken = [...new Set(alleLessen.map((l) => l.vak))].sort((a, b) => a.localeCompare(b, "nl"));
    const docenten = [...new Set(alleLessen.flatMap((l) => (l.docent || "").split(", ").filter(Boolean)))].sort((a, b) => a.localeCompare(b, "nl"));
    const filterLijst = (titel, opties, set) => {
      const sel = DT.el("select", { class: "dt-lr-veld", multiple: "", size: String(Math.min(8, Math.max(3, opties.length))) }, opties.map((o) => { const x = DT.el("option", { value: o, text: o }); x.selected = set.has(o); return x; }));
      sel.addEventListener("change", () => { set.clear(); [...sel.selectedOptions].forEach((o) => set.add(o.value)); this.teken(DT, doel, status); });
      const wis = set.size ? DT.el("button", { type: "button", class: "dt-lr-link", text: "wis keuze" }) : null; wis?.addEventListener("click", (e) => { e.preventDefault(); set.clear(); this.teken(DT, doel, status); });
      return DT.el("label", { class: "dt-lr-label" }, [DT.el("span", {}, [titel, DT.el("small", { class: "dt-lr-zacht", text: set.size ? `${set.size} van ${opties.length} gekozen` : `alle ${opties.length}` }), wis]), sel]);
    };
    const excel = this.knop(DT, "Naar Excel", () => this.excel(DT), false, "klein");
    const kop = (namen) => DT.el("thead", {}, DT.el("tr", {}, namen.map((n) => DT.el("th", { text: n }))));
    const td = (t, c = "") => DT.el("td", { class: c, text: t == null ? "" : String(t) });
    const pct = (p) => td(p == null ? "—" : `${p}%`, `getal${DtAanwezig.onderNorm(p) ? " is-laag" : ""}`);
    /* Balk met percentage (per vak, docent, les) en verdeling per student (aanwezig, te laat, ziek, absent, uitgestuurd). */
    const pctBalk = (p) => { const c = DT.el("td", { class: "dt-lr-balkcel" }); if (p != null) c.append(DT.el("span", { class: "dt-lr-pbalk" }, DT.el("i", { style: `width:${p}%;background:${this.kleur(p)}` })), DT.el("b", { text: `${p}%`, class: p < 80 ? "is-laag" : "" })); else c.textContent = "—"; return c; };
    const SEG = [["aanwezig", "#2fa36b", "aanwezig"], ["teLaat", "#f5a524", "te laat"], ["ziek", "#7b8ea6", "ziek"], ["abOk", "#8fb8e8", "absent geoorloofd"], ["abNo", "#e5484d", "absent ongeoorloofd"], ["ui", "#7b33ff", "uitgestuurd"]];
    const verdeling = (g) => {
      const c = DT.el("td", { class: "dt-lr-verdcel" });
      if (!g.telt) return c;
      const bar = DT.el("span", { class: "dt-lr-verd", title: SEG.map(([k, , n]) => `${n}: ${k === "aanwezig" ? g.aanwezig - g.teLaat : g[k]}`).join("\n") });
      for (const [k, kl] of SEG) { const n = k === "aanwezig" ? g.aanwezig - g.teLaat : g[k]; if (n > 0) bar.append(DT.el("i", { style: `width:${(100 * n) / g.telt}%;background:${kl}` })); }
      c.append(bar); return c;
    };
    const legenda = DT.el("div", { class: "dt-lr-legenda" }, SEG.map(([, kl, n]) => DT.el("span", {}, [DT.el("i", { style: `background:${kl}` }), n])));
    const studenten = d.studenten.map((s) => ({ s, g: this.telling(s.lessen.filter((l) => this.past(l))) }));
    const totaal = this.telling(alleLessen.filter((l) => this.past(l)));
    const tabel = {};
    {
      tabel.student = DT.el("table", { class: "dt-lr-tabel" }, [kop(["Student", "Klas", "Lessen", "Aanwezig", "Te laat", "Gemist", "Ziek", "Absent geoorl.", "Absent ongeoorl.", "Uitgestuurd", "Aanwezig %", "Verdeling"]),
        DT.el("tbody", {}, studenten.filter((x) => x.g.lessen || x.s.fout).map(({ s, g }) => DT.el("tr", {}, [td(s.l.naam), td(s.l.klas), ...(s.fout ? [td(s.fout === 403 ? "geen toegang in Magister" : `niet op te halen (${s.fout})`)] :
          [td(g.telt, "getal"), td(g.aanwezig, "getal"), td(g.teLaat, "getal"), td(g.afwezig, "getal"), td(g.ziek, "getal"), td(g.abOk, "getal"), td(g.abNo, "getal"), td(g.ui, "getal"), pctBalk(g.pct), verdeling(g)])])))]);
    }
    {
      const ms = this.momenten(d.studenten);
      tabel.les = DT.el("table", { class: "dt-lr-tabel" }, [kop(["Datum", "Tijd", "Vak", "Docent", "Klas", "Studenten", "Aanwezig", "Te laat", "Afwezig"]),
        DT.el("tbody", {}, ms.map((m) => {
          const g = this.telling(m.rijen.map((r) => r.l));
          const wie = (cats) => m.rijen.filter((r) => cats.includes(r.l.cat)).map((r) => `${r.s.naam}${r.l.cat === "TL" ? "" : ` (${this.CAT[r.l.cat]})`}`).join(", ");
          return DT.el("tr", {}, [td(this.datum(m.begin)), td(`${this.tijd(m.begin)}–${this.tijd(m.einde)}`), td(m.vak), td(m.docent), td([...m.klassen].join(", ")), td(g.telt, "getal"), pctBalk(g.pct),
            td(wie(["TL"]), "lijst"), td(wie(["AB_OK", "AB_NO", "ZK", "UI"]), "lijst")]);
        }))]);
    }
    {
      const ws = this.weken(d.studenten);
      tabel.week = DT.el("table", { class: "dt-lr-tabel" }, [kop(["Week", "Vanaf", "Lessen", "Aanwezig", "Te laat", "Gemist", "Ziek", "Absent ongeoorl.", "Aanwezig %", "Verdeling"]),
        DT.el("tbody", {}, ws.map((w) => DT.el("tr", {}, [td(`week ${w.week}`), td(this.datum(w.ma)), td(w.telt, "getal"), td(w.aanwezig, "getal"), td(w.teLaat, "getal"), td(w.afwezig, "getal"), td(w.ziek, "getal"), td(w.abNo, "getal"), pctBalk(w.pct), verdeling(w)])))]);
    }
    for (const soort of ["vak", "docent"]) {
      const gs = this.groepen(d.studenten, soort);
      tabel[soort] = DT.el("table", { class: "dt-lr-tabel" }, [kop([soort === "vak" ? "Vak" : "Docent", "Lessen (student × les)", "Aanwezig", "Te laat", "Gemist", "Ziek", "Absent ongeoorl.", "Aanwezig %", "Verdeling"]),
        DT.el("tbody", {}, gs.map((g) => DT.el("tr", {}, [td(g.naam), td(g.telt, "getal"), td(g.aanwezig, "getal"), td(g.teLaat, "getal"), td(g.afwezig, "getal"), td(g.ziek, "getal"), td(g.abNo, "getal"), pctBalk(g.pct), verdeling(g)])))]);
    }
    status.textContent = `${d.studenten.length} studenten · ${d.klassen.join(", ")} · ${d.per.naam} · ${totaal.telt} lessen in selectie · ${totaal.pct ?? "—"}% aanwezig`;
    const kpi = (label, waarde, sub = "", kl = "") => DT.el("dna-card", { class: "dt-lr-kpi" }, DT.el("div", { class: "dt-lr-kpi-in" }, [DT.el("small", { text: label }), DT.el("b", { text: waarde, class: kl }), sub ? DT.el("span", { text: sub }) : null].filter(Boolean)));
    const onder = studenten.filter((x) => x.g.telt && DtAanwezig.onderNorm(x.g.pct)).length;
    const kl = (p) => p == null ? "" : ["is-rood", "is-oranje", "is-geel", "is-groen"][DtAanwezig.band(p)];
    const kpis = DT.el("div", { class: "dt-lr-kpis" }, [
      kpi("Aanwezig", totaal.pct == null ? "—" : `${totaal.pct}%`, `${totaal.aanwezig} van ${totaal.telt} lessen`, kl(totaal.pct)),
      kpi("Te laat", String(totaal.teLaat), totaal.telt ? `${Math.round(100 * totaal.teLaat / totaal.telt)}% van de lessen` : ""),
      kpi("Gemist", String(totaal.afwezig), `waarvan ${totaal.ziek} ziek`),
      kpi("Ongeoorloofd", String(totaal.abNo), "absent zonder geldige reden", totaal.abNo ? "is-rood" : ""),
      kpi(`Onder ${DtAanwezig.NORM}%`, `${onder} van ${studenten.filter((x) => x.g.telt).length}`, "studenten", onder ? "is-rood" : ""),
    ]);
    /* Weergaven als Magister-tabbladen (dna-tabs); het gekozen tabblad blijft staan als je een filter wijzigt. */
    const VIEWS = [["student", "Per student"], ["les", "Per les"], ["week", "Per week"], ["vak", "Per vak"], ["docent", "Per docent"]];
    const tabs = DT.el("dna-tabs", { orientation: "horizontal" });
    const bar = DT.el("dna-tab-bar", { slot: "tab-bar", orientation: "horizontal" });
    tabs.append(bar);
    for (const [id, naam] of VIEWS) {
      bar.append(DT.el("dna-tab-button", { "data-view": id }, naam));
      tabs.append(DT.el("dna-tab", { slot: "tab", "data-view": id }, DT.el("div", { class: "dt-lr-scroll" }, tabel[id])));
    }
    bar.addEventListener("click", (e) => { const b = e.target.closest("dna-tab-button"); if (b) { f.weergave = b.dataset.view; DT.route.zet("lesreg", { weergave: f.weergave }); } });
    this._bar = bar;
    const kaartkop = (titel, sub, ...rechts) => DT.el("div", { class: "dt-lr-kaartkop" }, [DT.el("div", { class: "dt-lr-wie" }, [DT.el("h2", { text: titel }), sub ? DT.el("small", { text: sub }) : null].filter(Boolean)), ...rechts]);
    const grafiek = this.weekGrafiek(DT);
    /* Wat er gekozen is, in één oogopslag; de keuzes zelf komen terug met "Andere selectie". */
    const b = d.bron || {}, n = d.studenten.length, O = LesOpslag;
    const dagen = b.volledig ? Math.floor((Date.now() - b.volledig) / 864e5) : null, teOud = !!b.bewaard && (dagen == null || dagen >= O.CONTROLE);
    const bron = !b.bewaard ? `Uit Magister opgehaald om ${this.tijd(new Date(b.op || Date.now()))}. Niet bewaard: de periode begint vóór dit schooljaar.`
      : [b.bewaard === "map" ? `Bewaard in de map "${b.map}".` : `Bewaard op deze computer${b.map ? `, met een kopie in de map "${b.map}"` : ""}.`, b.overgenomen ? `${b.overgenomen} ${b.overgenomen === 1 ? "klas is" : "klassen zijn"} uit de map overgenomen.` : "",
        b.uit === n ? "Er is nu niets opnieuw opgehaald." : b.uit ? `${b.uit} van ${n} studenten waren al bewaard.` : "", b.deels ? `Van ${b.deels} zijn de laatste weken aangevuld.` : "", b.geheel ? `${b.geheel} ${b.geheel === 1 ? "is" : "zijn"} helemaal opgehaald.` : "",
        b.oud ? `Bij ${b.oud} lukte het ophalen niet: daar staat de vorige stand.` : "", b.fout ? `Bewaren lukte niet (${b.fout}).` : "", b.mapFout ? `De kopie naar de map lukte niet (${b.mapFout}).` : ""].filter(Boolean).join(" ");
    const rij = (label, ...waarde) => DT.el("div", {}, [DT.el("dt", { text: label }), DT.el("dd", {}, waarde)]);
    /* Na een tijd zonder volledige controle: wijzigingen in oudere lessen kunnen gemist zijn. */
    const controleer = DT.el("button", { type: "button", class: "dt-lr-link", text: "Nu volledig controleren" }); controleer.addEventListener("click", () => this._opnieuw?.("vol"));
    const melding = teOud ? DT.el("p", { class: "dt-lr-melding", role: "note" }, [dagen == null ? "Deze lijst is nog niet volledig gecontroleerd. " : `De laatste volledige controle is ${dagen} dagen geleden. Wijzigingen in lessen van langer dan twee weken terug zijn sindsdien niet meegenomen. `, controleer]) : null;
    /* Studenten zonder gegevens: bovenaan, want de cijfers eronder gaan dan over minder studenten dan de selectie. */
    const mis = this._data.studenten.filter((x) => x.fout).length, geen = this._data.studenten.filter((x) => x.fout === 403).length, alle = this._data.studenten.length;
    const zonder = !mis ? null : DT.el("p", { class: "dt-lr-melding", role: "note", text: [
      geen ? `Van ${geen === alle ? `alle ${alle}` : `${geen} van de ${alle}`} studenten heb je in Magister geen toegang tot de registraties.` : "",
      mis > geen ? `Van ${mis - geen} ${mis - geen === 1 ? "student" : "studenten"} lukte het ophalen niet; probeer Aanvullen.` : "",
      mis === alle ? "Er is daardoor niets te tonen." : "Zij tellen niet mee in de cijfers hieronder."].filter(Boolean).join(" ") });
    const keuze = DT.el("dna-card", { class: "dt-lr-kaart dt-lr-keuze" }, [
      kaartkop("Selectie", "", ...(b.bewaard ? [this.knop(DT, "Aanvullen", () => this._opnieuw?.("aanvullen"), false, "klein"), this.knop(DT, "Volledig controleren", () => this._opnieuw?.("vol"), false, "klein")] : [this.knop(DT, "Opnieuw ophalen", () => this._opnieuw?.(""), false, "klein")]),
        this.knop(DT, "Andere selectie", () => this._andere?.(), false, "klein")),
      zonder, mis === alle ? null : melding,
      DT.el("dl", { class: "dt-lr-keuzes" }, [
        rij("Klassen", d.klasTekst || d.klassen.join(", ")),
        rij("Periode", d.per.key === "eigen" ? d.per.naam : `${d.per.naam} · ${this.datum(d.per.van)} t/m ${this.datum(d.per.tot)}`),
        rij("Vak", f.vakken.size ? [...f.vakken].join(", ") : `alle ${vakken.length} vakken`),
        rij("Docent", f.docenten.size ? [...f.docenten].join(", ") : `alle ${docenten.length} docenten`),
        rij("In deze lijst", `${n} ${n === 1 ? "student" : "studenten"} · ${totaal.telt} lessen · ${totaal.pct ?? "—"}% aanwezig`),
        b.bewaard ? rij("Laatst aangevuld", this.moment(b.aangevuld)) : null,
        b.bewaard ? rij("Volledig gecontroleerd", `${this.moment(b.volledig)}${dagen > 1 ? ` (${dagen} dagen geleden)` : ""}`) : null,
        rij("Gegevens", bron),
      ])]);
    /* Op de pagina Analytics: één weergave per keer, zonder eigen selectie (het niveau staat in de balk). */
    const inbed = doel.classList?.contains("is-in") ? { weergave: this._in?.weergave } : null;
    if (inbed) {
      const [, naam] = VIEWS.find(([id]) => id === inbed.weergave) || VIEWS[0], id = VIEWS.some(([x]) => x === inbed.weergave) ? inbed.weergave : "student";
      const herkomst = DT.el("p", { class: "dt-lr-zacht" }, [`${d.per.naam} · ${this.datum(d.per.van)} t/m ${this.datum(d.per.tot)} · ${n} ${n === 1 ? "student" : "studenten"} · ${totaal.telt} lessen · ${totaal.pct ?? "—"}% aanwezig. `,
        b.bewaard ? `Laatst aangevuld ${this.moment(b.aangevuld)}, volledig gecontroleerd ${this.moment(b.volledig)}. ` : "", b.bewaard ? (() => { const k = DT.el("button", { type: "button", class: "dt-lr-link", text: "Volledig controleren" }); k.addEventListener("click", () => this._opnieuw?.("vol")); return k; })() : null].filter(Boolean));
      doel.replaceChildren(...[
        zonder, mis === alle ? null : melding,
        DT.el("dna-card", { class: "dt-lr-kaart" }, DT.el("details", { class: "dt-lr-filterklap", ...(f.vakken.size || f.docenten.size ? { open: "" } : {}) }, [
          DT.el("summary", { text: `Filter op vak of docent${f.vakken.size || f.docenten.size ? ` (${f.vakken.size + f.docenten.size} gekozen)` : ""}` }),
          DT.el("p", { class: "dt-lr-zacht", text: "Ctrl/Cmd-klik om meerdere vakken of docenten te kiezen. Dit filter geldt voor de weergaven per student, les, week, vak en docent." }),
          DT.el("div", { class: "dt-lr-filters" }, [filterLijst("Vak", vakken, f.vakken), filterLijst("Docent", docenten, f.docenten)])])),
        id === "student" ? kpis : null,
        id === "week" && grafiek ? DT.el("dna-card", { class: "dt-lr-kaart" }, [kaartkop("Aanwezig per week", `Stippellijn = ${DtAanwezig.NORM}%. Beweeg over een staaf voor de details.`), grafiek]) : null,
        DT.el("dna-card", { class: "dt-lr-kaart" }, [kaartkop(naam, d.klasTekst || d.klassen.join(", ")), legenda, DT.el("div", { class: "dt-lr-scroll" }, tabel[id]), herkomst,
          DT.el("p", { class: "dt-lr-zacht dt-lr-voetnoot", text: "Aanwezig % = (lessen − gemist) / lessen; te laat telt als aanwezig, vrijstelling telt niet mee (zoals Inzicht)." })]),
      ].filter(Boolean));
      return;
    }
    doel.replaceChildren(...[
      keuze,
      DT.el("dna-card", { class: "dt-lr-kaart" }, [kaartkop("Filter", "Ctrl/Cmd-klik om meerdere vakken of docenten te kiezen."),
        DT.el("div", { class: "dt-lr-filters" }, [filterLijst("Vak", vakken, f.vakken), filterLijst("Docent", docenten, f.docenten)])]),
      kpis,
      grafiek ? DT.el("dna-card", { class: "dt-lr-kaart" }, [kaartkop("Aanwezig per week", `Stippellijn = ${DtAanwezig.NORM}%. Beweeg over een staaf voor de details.`), grafiek, legenda]) : null,
      DT.el("dna-card", { class: "dt-lr-kaart" }, [kaartkop("Resultaten", `${d.klassen.join(", ")} · ${d.per.naam}`, excel), grafiek ? null : legenda, tabs,
        DT.el("p", { class: "dt-lr-zacht dt-lr-voetnoot", text: "Aanwezig % = (lessen − gemist) / lessen; te laat telt als aanwezig, vrijstelling telt niet mee (zoals Inzicht)." })]),
    ].filter(Boolean));
    this.componenten();
    /* Gekozen tabblad opnieuw selecteren nadat het onderdeel is opgebouwd. */
    if (f.weergave !== "student") setTimeout(() => bar.querySelector(`dna-tab-button[data-view="${f.weergave}"]`)?.click(), 60);
  },

  /* Staafjes per week (aanwezig %), met de 80%-lijn; klik op een staaf voor de details in Per week. */
  weekGrafiek(DT) {
    const ws = this.weken(this._data.studenten);
    if (ws.length < 2) return null;
    const B = 760, H = 150, l = 34, r = 8, t = 14, o = 28, bw = (B - l - r) / ws.length, y = (p) => t + (H - t - o) * (1 - p / 100);
    const ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", `0 0 ${B} ${H}`); svg.setAttribute("class", "dt-lr-week"); svg.setAttribute("role", "img"); svg.setAttribute("aria-label", "Aanwezig per week");
    const el = (tag, a, tekst) => { const e = document.createElementNS(ns, tag); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); if (tekst != null) e.textContent = tekst; svg.append(e); return e; };
    for (const p of [0, 50, DtAanwezig.NORM, 100]) { el("line", { x1: l, x2: B - r, y1: y(p), y2: y(p), class: p === DtAanwezig.NORM ? "norm" : "lijn" }); el("text", { x: l - 6, y: y(p) + 4, "text-anchor": "end", class: "as" }, `${p}%`); }
    ws.forEach((w, i) => {
      const br = Math.min(bw * 0.64, 56), x = l + i * bw + (bw - br) / 2, p = w.pct ?? 0;
      const rect = el("rect", { x, y: y(p), width: br, height: Math.max(0, y(0) - y(p)), rx: 3, fill: this.kleur(w.pct) });
      const titel = document.createElementNS(ns, "title"); titel.textContent = `Week ${w.week} (vanaf ${this.datum(w.ma)}): ${w.pct ?? "—"}% aanwezig, ${w.teLaat}× te laat, ${w.afwezig} gemist, ${w.telt} lessen`; rect.append(titel);
      if (bw > 26) el("text", { x: x + br / 2, y: y(p) - 4, "text-anchor": "middle", class: "waarde" }, w.pct == null ? "" : `${w.pct}`);
      if (bw > 18 || i % 2 === 0) el("text", { x: x + br / 2, y: H - 10, "text-anchor": "middle", class: "as" }, `wk ${w.week}`);
    });
    return DT.el("div", { class: "dt-lr-grafiek" }, svg);
  },

  /* ---------- Excel ---------- */
  async excel(DT) {
    if (!(await DT.lib("xlsx"))) return;
    const d = this._data, f = this._filter, pct = (p) => (p == null ? "" : { t: "n", v: p / 100, z: "0%" });
    const blad = (rijen, breedtes) => { const ws = XLSX.utils.aoa_to_sheet(rijen); ws["!cols"] = breedtes.map((w) => ({ wch: w })); if (rijen.length > 1) ws["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: rijen.length - 1, c: rijen[0].length - 1 } }) }; return ws; };
    const wb = XLSX.utils.book_new();
    const sel = `${f.vakken.size ? `vak: ${[...f.vakken].join(", ")}` : "alle vakken"}; ${f.docenten.size ? `docent: ${[...f.docenten].join(", ")}` : "alle docenten"}`;
    XLSX.utils.book_append_sheet(wb, blad([["Lesregistraties"], ["Klassen", d.klassen.join(", ")], ["Periode", `${d.per.naam} (${this.datum(d.per.van)} t/m ${this.datum(d.per.tot)})`], ["Selectie", sel], ["Gemaakt", new Date().toLocaleString("nl-NL")],
      [], ["Aanwezig % = (lessen − gemist) / lessen; te laat telt als aanwezig, vrijstelling telt niet mee (zoals Inzicht)."]], [18, 80]), "Toelichting");
    XLSX.utils.book_append_sheet(wb, blad([["Student", "Stamnummer", "Klas", "Lessen", "Aanwezig", "Te laat", "Gemist", "Ziek", "Absent geoorloofd", "Absent ongeoorloofd", "Uitgestuurd", "Vrijgesteld", "Aanwezig %"],
      ...d.studenten.map((s) => { const g = this.telling(s.lessen.filter((l) => this.past(l))); return [s.l.naam, s.l.stam, s.l.klas, g.telt, g.aanwezig, g.teLaat, g.afwezig, g.ziek, g.abOk, g.abNo, g.ui, g.vrij, pct(g.pct)]; })],
      [28, 11, 9, 8, 9, 8, 8, 7, 10, 11, 10, 10, 11]), "Per student");
    XLSX.utils.book_append_sheet(wb, blad([["Datum", "Begin", "Einde", "Vak", "Docent", "Klas", "Studenten", "Aanwezig", "Te laat", "Afwezig", "Aanwezig %", "Te laat (namen)", "Afwezig (namen en reden)"],
      ...this.momenten(d.studenten).map((m) => { const g = this.telling(m.rijen.map((r) => r.l)), wie = (c) => m.rijen.filter((r) => c.includes(r.l.cat)).map((r) => `${r.s.naam}${r.l.cat === "TL" ? "" : ` (${this.CAT[r.l.cat]})`}`).join(", ");
        return [this.datum(m.begin), this.tijd(m.begin), this.tijd(m.einde), m.vak, m.docent, [...m.klassen].join(", "), g.telt, g.aanwezig, g.teLaat, g.afwezig, pct(g.pct), wie(["TL"]), wie(["AB_OK", "AB_NO", "ZK", "UI"])]; })],
      [11, 7, 7, 24, 18, 10, 9, 9, 8, 8, 10, 40, 60]), "Per les");
    XLSX.utils.book_append_sheet(wb, blad([["Student", "Stamnummer", "Klas", "Datum", "Begin", "Einde", "Vak", "Docent", "Status", "Registraties"],
      ...d.studenten.flatMap((s) => s.lessen.filter((l) => this.past(l)).map((l) => [s.l.naam, s.l.stam, s.l.klas, this.datum(l.begin), this.tijd(l.begin), this.tijd(l.einde), l.vak, l.docent, this.CAT[l.cat] || l.cat, l.regs || ""]))],
      [28, 11, 9, 11, 7, 7, 24, 18, 18, 40]), "Alle lessen");
    for (const [k, naam] of [["vak", "Per vak"], ["docent", "Per docent"]]) {
      XLSX.utils.book_append_sheet(wb, blad([[k === "vak" ? "Vak" : "Docent", "Lessen (student × les)", "Aanwezig", "Te laat", "Gemist", "Ziek", "Absent ongeoorloofd", "Aanwezig %"],
        ...this.groepen(d.studenten, k).map((g) => [g.naam, g.telt, g.aanwezig, g.teLaat, g.afwezig, g.ziek, g.abNo, pct(g.pct)])], [28, 12, 10, 9, 9, 8, 12, 11]), naam);
    }
    const ws = this.weken(d.studenten);
    XLSX.utils.book_append_sheet(wb, blad([["Week", "Vanaf", "Lessen", "Aanwezig", "Te laat", "Gemist", "Ziek", "Absent ongeoorloofd", "Aanwezig %"],
      ...ws.map((w) => [`week ${w.week}`, this.datum(w.ma), w.telt, w.aanwezig, w.teLaat, w.afwezig, w.ziek, w.abNo, pct(w.pct)])], [10, 11, 9, 10, 9, 9, 8, 12, 11]), "Per week");
    /* Grafieken en kleuren (echte Excel-opmaak, zie xlsx-visueel.js). */
    const n = d.studenten.length + 1, nm = this.momenten(d.studenten).length + 1, nv = this.groepen(d.studenten, "vak").length + 1, nd = this.groepen(d.studenten, "docent").length + 1, nw = ws.length + 1;
    const hoog = (k) => Math.max(18, Math.min(60, k + 4));
    const specs = {
      "Per student": { kleurschaal: [`M2:M${n}`], balken: [`G2:G${n}`, `J2:J${n}`], balkenBlauw: [`F2:F${n}`],
        grafieken: [{ type: "bar", titel: "Aanwezig % per student", cat: `A2:A${n}`, reeksen: [{ naam: "Aanwezig %", val: `M2:M${n}` }], pct: true, van: [14, 0], tot: [23, hoog(n)] }] },
      "Per les": { kleurschaal: [`K2:K${nm}`], balken: [`J2:J${nm}`], balkenBlauw: [`I2:I${nm}`] },
      "Per week": { kleurschaal: [`I2:I${nw}`], balken: [`F2:F${nw}`], balkenBlauw: [`E2:E${nw}`],
        grafieken: [{ type: "line", titel: "Aanwezig % per week", cat: `A2:A${nw}`, reeksen: [{ naam: "Aanwezig %", val: `I2:I${nw}` }], pct: true, van: [10, 0], tot: [19, 17] },
          { type: "col", gestapeld: true, titel: "Lessen per week", cat: `A2:A${nw}`, reeksen: [{ naam: "Aanwezig", val: `D2:D${nw}`, kleur: "2FA36B" }, { naam: "Gemist", val: `F2:F${nw}`, kleur: "E5484D" }], van: [10, 18], tot: [19, 35] }] },
      "Per vak": { kleurschaal: [`H2:H${nv}`], balken: [`E2:E${nv}`], grafieken: [{ type: "bar", titel: "Aanwezig % per vak", cat: `A2:A${nv}`, reeksen: [{ naam: "Aanwezig %", val: `H2:H${nv}` }], pct: true, van: [9, 0], tot: [18, hoog(nv)] }] },
      "Per docent": { kleurschaal: [`H2:H${nd}`], balken: [`E2:E${nd}`], grafieken: [{ type: "bar", titel: "Aanwezig % per docent", cat: `A2:A${nd}`, reeksen: [{ naam: "Aanwezig %", val: `H2:H${nd}` }], pct: true, van: [9, 0], tot: [18, hoog(nd)] }] },
    };
    const naam = `Lesregistraties ${d.klassen.join(" ")} ${d.per.naam}${f.vakken.size === 1 ? ` ${[...f.vakken][0]}` : ""}`.replace(/[\\/:*?"<>|]+/g, "-").slice(0, 120);
    try { XlsxVisueel.download(XlsxVisueel.maak(wb, specs), `${naam}.xlsx`); }
    catch (e) { console.warn("[Docent Tools] Excel-opmaak mislukt, gewone export", e); XLSX.writeFile(wb, `${naam}.xlsx`); }
    DT.toast("Excel-bestand gedownload", "ok");
  },

  css() {
    if (document.getElementById("dt-lr-style")) return;
    const st = document.createElement("style"); st.id = "dt-lr-style";
    st.textContent = this.cssTekst();
    document.head.append(st);
  },
  /* De opmaak als tekst: ook voor de weergaven op de pagina Analytics, die in een shadow root staan. */
  cssTekst() {
    /* Alles op Magisters eigen ontwerptokens (--sl-…), net als de Te laat-balie: zo kleurt de pagina mee met Magister
     * én met elk thema (ook eigen thema's, donker en Apple Glass, die dna-card en de tokens overschrijven). */
    return `
      ui-view.dt-lr-open > mg-att-tiles { display: none !important; }
      #dt-lrp.is-in { min-height: 0; background: none; display: flex; flex-direction: column; gap: 16px; }
      #dt-lrp {
        --lr-fg: var(--sl-color-tab-default-foreground, #233243); --lr-zacht: color-mix(in srgb, var(--lr-fg) 62%, transparent);
        --lr-lijn: var(--sl-color-card-border, #bcbcbc); --lr-lijnzacht: color-mix(in srgb, var(--lr-lijn) 45%, transparent);
        --lr-kaart: var(--sl-color-card-background, #fefefe); --lr-vlak: var(--sl-elevation-surface-raised-sunken, #f6f8fa);
        --lr-acc: var(--sl-color-button-primary-solid-idle-background, var(--dt-accent, #056dc2));
        --lr-hover: var(--sl-color-tab-hover-background, #ddeffe); --lr-actief: var(--sl-color-tab-active-background, #b7defd);
        --lr-rood: var(--sl-color-border-accent-red-bold, #d7263d);
        --lr-r: var(--sl-size-borderRadius-default, 4px); --lr-rl: var(--sl-size-borderRadius-lg, 8px);
        display: block; min-width: 0; --dna-page-layout-max-width: min(100%, calc(100% - 2 * 2rem));
        background: var(--sl-elevation-surface-base-default, transparent); min-height: 100vh;
        color: var(--lr-fg); font-family: var(--sl-text-typeset-font-family-body, open-sans), sans-serif; font-size: 14px; line-height: 20px; }
      #dt-lrp * { box-sizing: border-box; }
      #dt-lrp input, #dt-lrp select, #dt-lrp button { font-family: inherit; }
      .dt-lr-inhoud { width: min(1200px, calc(100% - 4rem)); margin: 0 auto; padding: 16px 0 32px; display: flex; flex-direction: column; gap: 16px; min-width: 0; }
      .dt-lr-resultaat { display: flex; flex-direction: column; gap: 16px; min-width: 0; } .dt-lr-resultaat:empty { display: none; }
      dna-card.dt-lr-kaart { display: block; min-width: 0; }
      .dt-lr-kaart h2 { margin: 0; font-family: var(--sl-text-typeset-font-family-heading, open-sans), sans-serif; font-size: 16px; line-height: 24px; font-weight: 700; color: var(--lr-fg); }
      .dt-lr-kaart > h2 + p { margin: 4px 0 16px; }
      .dt-lr-kaartkop { display: flex; align-items: center; gap: 8px; margin-bottom: 12px; flex-wrap: wrap; }
      .dt-lr-wie { flex: 1; min-width: 200px; } .dt-lr-wie small { display: block; color: var(--lr-zacht); font-size: 13px; }
      .dt-lr-zacht { color: var(--lr-zacht); font-size: 13px; margin: 0; }
      .dt-lr-voetnoot { margin-top: 12px; }
      .dt-lr-filterklap summary { cursor: pointer; font-weight: 600; } .dt-lr-filterklap[open] summary { margin-bottom: 8px; } .dt-lr-filterklap .dt-lr-filters { margin-top: 12px; }
      .dt-lr-rij { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 8px 12px; margin-top: 12px; }
      .dt-lr-veldgroep { display: flex; flex-direction: column; gap: 6px; }
      .dt-lr-label { display: flex; flex-direction: column; gap: 6px; font-size: 13px; font-weight: 600; color: var(--lr-fg); }
      .dt-lr-label > span { display: flex; align-items: baseline; gap: 8px; } .dt-lr-label small { font-weight: 400; }
      .dt-lr-veld { height: 36px; padding: 0 10px; border: 1px solid var(--lr-lijn); border-radius: var(--lr-r); background: var(--lr-kaart); color: var(--lr-fg); font-size: 14px; min-width: 220px; }
      .dt-lr-veld:focus-visible, .dt-lr-chip:focus-visible { outline: 2px solid var(--lr-acc); outline-offset: 1px; }
      input[type=date].dt-lr-veld { min-width: 0; color-scheme: light dark; }
      select[multiple].dt-lr-veld { height: auto; min-width: 280px; padding: 4px; }
      select[multiple].dt-lr-veld option { padding: 4px 8px; border-radius: var(--lr-r); }
      select[multiple].dt-lr-veld option:checked { background: var(--lr-actief); color: var(--lr-fg); }
      .dt-lr-eigen { display: inline-flex; align-items: center; gap: 6px; }
      .dt-lr-chips { display: flex; flex-wrap: wrap; gap: 6px; }
      .dt-lr-chip { appearance: none; height: 30px; padding: 0 12px; border: 1px solid var(--lr-lijn); border-radius: 999px; background: var(--lr-kaart); color: inherit; font-size: 13px; cursor: pointer; }
      .dt-lr-chip:hover { background: var(--lr-hover); }
      .dt-lr-mapregel { margin-top: 12px; } .dt-lr-mapregel .dt-lr-link, .dt-lr-keuzes .dt-lr-link { font-size: inherit; }
      .dt-lr-keuze .dt-lr-kaartkop { margin-bottom: 8px; }
      .dt-lr-voortgang { display: flex; align-items: baseline; gap: 12px; margin-top: 8px; } .dt-lr-voortgang .dt-lr-status { flex: 1; min-width: 0; } .dt-lr-stop { font-size: 13px; }
      .dt-lr-melding { margin: 0 0 12px; padding: 8px 12px; border-radius: var(--lr-r); border: 1px solid color-mix(in srgb, #f5a524 60%, transparent); background: color-mix(in srgb, #f5a524 14%, transparent); font-size: 13px; }
      .dt-lr-melding .dt-lr-link { font-size: inherit; }
      .dt-lr-keuzes { margin: 0; display: grid; gap: 6px; } .dt-lr-keuzes > div { display: grid; grid-template-columns: 170px minmax(0, 1fr); gap: 12px; }
      .dt-lr-keuzes dt { color: var(--lr-zacht); font-size: 13px; } .dt-lr-keuzes dd { margin: 0; overflow-wrap: anywhere; }
      @media (max-width: 560px) { .dt-lr-keuzes > div { grid-template-columns: 1fr; gap: 0; } }
      .dt-lr-groepen { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 6px 16px; align-items: start; }
      .dt-lr-groep { border: 1px solid var(--lr-lijn); border-radius: var(--lr-r); } .dt-lr-groep[open] { grid-column: 1 / -1; }
      .dt-lr-groep:has(> summary small[data-staat="alle"]) { border-color: var(--lr-acc); background: color-mix(in srgb, var(--lr-acc) 12%, transparent); }
      .dt-lr-groep:has(> summary small[data-staat="deels"]) { border-color: var(--lr-acc); }
      .dt-lr-groep small[data-staat="alle"], .dt-lr-groep small[data-staat="deels"] { color: inherit; font-weight: 600; }
      .dt-lr-groep summary { display: flex; align-items: center; gap: 10px; padding: 6px 10px; border-radius: var(--lr-r); cursor: pointer; list-style: none; font-size: 14px; } .dt-lr-groep summary:hover { background: var(--lr-hover); }
      .dt-lr-groep summary::-webkit-details-marker { display: none; } .dt-lr-groep summary:focus-visible { outline: 2px solid var(--lr-acc); outline-offset: 1px; }
      .dt-lr-groep summary::before { content: ""; width: 6px; height: 6px; margin: 0 2px; border: solid var(--lr-zacht); border-width: 0 2px 2px 0; transform: rotate(-45deg); transition: transform .15s; } .dt-lr-groep[open] > summary::before { transform: rotate(45deg); }
      .dt-lr-groep label { display: inline-flex; align-items: center; gap: 8px; cursor: pointer; } .dt-lr-groep input { accent-color: var(--lr-acc); }
      .dt-lr-groep summary small { margin-left: auto; white-space: nowrap; } .dt-lr-groep .dt-lr-chips { padding: 4px 10px 10px 34px; }
      @media (prefers-reduced-motion: reduce) { .dt-lr-groep summary::before { transition: none; } }
      .dt-lr-chip[aria-pressed="true"] { background: var(--lr-actief); border-color: var(--lr-acc); font-weight: 700; }
      .dt-lr-link { appearance: none; border: 0; background: none; padding: 0; color: var(--lr-acc); font-size: 12px; font-weight: 600; cursor: pointer; }
      .dt-lr-link:hover { text-decoration: underline; }
      .dt-lr-balk { height: 4px; margin-top: 16px; border-radius: 2px; background: var(--lr-lijnzacht); overflow: hidden; display: none; }
      .dt-lr-balk.is-bezig { display: block; } .dt-lr-balk i { display: block; height: 100%; width: 0; background: var(--lr-acc); transition: width .2s; }
      .dt-lr-status { margin-top: 8px; } .dt-lr-status:empty { display: none; }
      .dt-lr-filters { display: flex; flex-wrap: wrap; gap: 16px 24px; }
      .dt-lr-kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 16px; }
      dna-card.dt-lr-kpi { display: block; min-width: 0; } .dt-lr-kpi-in { display: flex; flex-direction: column; gap: 2px; }
      .dt-lr-kpi small { font-size: 13px; font-weight: 600; color: var(--lr-zacht); }
      .dt-lr-kpi b { font-family: var(--sl-text-typeset-font-family-heading, open-sans), sans-serif; font-size: 28px; line-height: 36px; font-weight: 700; font-variant-numeric: tabular-nums; }
      .dt-lr-kpi span { font-size: 13px; color: var(--lr-zacht); }
      .dt-lr-kpi b.is-rood { color: var(--lr-rood); } .dt-lr-kpi b.is-oranje { color: #d27d00; } .dt-lr-kpi b.is-geel { color: #6e9a1f; } .dt-lr-kpi b.is-groen { color: #1e8a4c; }
      .dt-lr-grafiek { margin: 0 -4px 8px; }
      .dt-lr-week { width: 100%; height: auto; max-height: 190px; display: block; }
      .dt-lr-week .lijn { stroke: var(--lr-lijnzacht); stroke-width: 1; } .dt-lr-week .norm { stroke: var(--lr-rood); stroke-width: 1; stroke-dasharray: 4 3; opacity: .8; }
      .dt-lr-week .as { font-size: 10px; fill: var(--lr-zacht); } .dt-lr-week .waarde { font-size: 10px; font-weight: 700; fill: var(--lr-fg); }
      .dt-lr-week rect { transition: opacity .12s; } .dt-lr-week rect:hover { opacity: .8; }
      .dt-lr-legenda { margin-bottom: 4px; display: flex; flex-wrap: wrap; gap: 4px 16px; font-size: 13px; color: var(--lr-zacht); }
      .dt-lr-legenda i { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 6px; vertical-align: -1px; }
      #dt-lrp dna-page-header { --_padding-block: .5rem 1rem; --padding-block: .5rem 1rem; }   /* even hoog als Magisters kop, zie cb-css.js */
      #dt-lrp dna-tabs { display: block; } #dt-lrp dna-tab { width: 100%; justify-self: stretch; } #dt-lrp dna-tab:not([selected]) { display: none; }
      .dt-lr-scroll { max-height: 62vh; overflow: auto; margin-top: 12px; border: 1px solid var(--lr-lijnzacht); border-radius: var(--lr-r); }
      .dt-lr-tabel { width: 100%; border-collapse: collapse; }
      .dt-lr-tabel th { position: sticky; top: 0; z-index: 1; background: var(--lr-kaart); text-align: left; font-size: 12px; font-weight: 700; color: var(--lr-zacht); padding: 8px; border-bottom: 1px solid var(--lr-lijn); white-space: nowrap; }
      .dt-lr-tabel td { padding: 6px 8px; border-bottom: 1px solid var(--lr-lijnzacht); vertical-align: middle; font-size: 14px; }
      .dt-lr-tabel tbody tr:last-child td { border-bottom: 0; }
      .dt-lr-tabel tr:hover td { background: color-mix(in srgb, var(--lr-hover) 50%, transparent); }
      .dt-lr-tabel td.getal { text-align: right; font-variant-numeric: tabular-nums; }
      .dt-lr-tabel td.is-laag, .dt-lr-balkcel b.is-laag { color: var(--lr-rood); font-weight: 700; }
      .dt-lr-tabel td.lijst { font-size: 13px; max-width: 360px; }
      .dt-lr-balkcel { min-width: 130px; white-space: nowrap; } .dt-lr-balkcel b { font-size: 13px; margin-left: 8px; font-variant-numeric: tabular-nums; }
      .dt-lr-pbalk { display: inline-block; width: 72px; height: 8px; border-radius: 4px; background: var(--lr-lijnzacht); overflow: hidden; vertical-align: middle; } .dt-lr-pbalk i { display: block; height: 100%; }
      .dt-lr-verdcel { min-width: 150px; } .dt-lr-verd { display: flex; width: 140px; height: 10px; border-radius: 5px; overflow: hidden; background: var(--lr-lijnzacht); } .dt-lr-verd i { display: block; height: 100%; }
      @media (max-width: 720px) { .dt-lr-inhoud { width: calc(100% - 2rem); } .dt-lr-veld, select[multiple].dt-lr-veld { min-width: 0; width: 100%; } .dt-lr-filters > * { flex: 1 1 100%; } }
    `;
  },
});
