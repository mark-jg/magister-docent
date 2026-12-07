/* Analytics › Dashboard: de pagina zelf, als subpagina van Aanwezigheid binnen Magister (zoals Lesregistraties en
 * de Te laat-balie). De kop, het kruimelpad en de wisselaar naar de andere onderdelen komen uit analytics.js. De kop,
 * de tabbladen, de kaarten en de knoppen zijn Magisters eigen onderdelen (dna-page-header,
 * dna-tabs, dna-card, dna-button); de inhoud staat in een shadow root met de stijl uit stijl.js.
 * Dit bestand houdt bij welke klassen geladen zijn, welke filters en welk tabblad actief zijn, en tekent de kop, de
 * filterbalk en het gekozen tabblad. De tabbladen staan in views/*.js en melden zich aan met
 * Dash.view({ id, titel, teken(sectie, Dash) }); de berekeningen staan in calc.js, het samenvoegen en bewaren in
 * data.js. content/modules/aanwezigdash.js opent en sluit de pagina en haalt de gegevens uit Magister.
 *
 * De geladen klassen staan in het geheugen van dit Magister-tabblad: ze blijven staan als je naar een andere pagina
 * van Magister gaat en terugkomt, en zijn weg na herladen of sluiten (tenzij "Lokaal bewaren" aan staat). */
var Dash = (() => {
  "use strict";
  const C = DashCalc, U = DashUI, h = U.h;
  const NAMEN = { opleiding: "Alle opleidingen", klas: "Alle klassen", periode: "Alle lesperiodes", docent: "Alle docenten", vak: "Alle vakken" };
  /* "periode" is de lesperiode uit het rooster (P1, P2, …); de periode in de balk (datums) is het tijdvak. */
  const LABEL = { periode: "Lesperiode", docent: "Docent", vak: "Vak" };
  /* Opleiding en klas kies je in de balk van Analytics (het niveau), niet meer als filter. */
  const FILTERS = ["docent", "vak"];
  const periodeNaam = (v) => (/^P\d$/.test(v) ? "Periode " + v.slice(1) : v);
  const $ = (id) => (Dash.wortel ? Dash.wortel.getElementById(id) : null);
  const ROUTE = "aanwezigdash";
  /* De acht tabbladen van Analytics, elk met een of meer weergaven (views/*.js). Heeft een tabblad er meer, dan
   * staan ze als keuze boven de inhoud. */
  const GROEPEN = [
    { id: "overzicht", titel: "Overzicht", views: ["overzicht"] },
    { id: "opleidingen", titel: "Opleidingen", views: ["opl-boom"] },
    { id: "klassen", titel: "Klassen", views: ["klassen"] },
    { id: "studenten", titel: "Studenten", views: ["studenten", "lr-student"] },
    { id: "vakken", titel: "Vakken en docenten", views: ["vakken", "vakperklas", "lr-vak", "lr-docent"] },
    { id: "lessen", titel: "Lessen", views: ["weekrooster", "lr-les", "lr-week"] },
    { id: "signaleringen", titel: "Signaleringen", views: ["signaleringen", "samenhang"] },
    { id: "inschrijvingen", titel: "Inschrijvingen", views: ["opl-verloop", "opl-mutaties", "opl-opslag"] },
    /* De wizard (views/wizard.js): geen tabblad van Analytics maar een eigen gedaante van de pagina (zie open). */
    { id: "analyse", titel: "Analyse maken", views: ["wizard"] },
  ];
  /* De naam op de weergaveknop, waar die anders moet zijn dan de titel van de weergave (die ook in de PDF staat). */
  const KNOP = { studenten: "Bespreeklijst" };
  const groepVan = (id) => GROEPEN.find((g) => g.views.includes(id)) || GROEPEN[0];

  const D0 = { klassen: [], studenten: [], studentRijen: [], telRijen: [], lesmomenten: [], vervallen: [], controles: [] };
  const Dash = {
    views: [], pakketten: new Map(), D: D0, p: C.leeg(), actief: "overzicht", inst: { ...DashOpslag.STANDAARD }, bewaard: new Map(), student: null, _memo: new Map(), norm: null, pva: new Map(),
    GROEPEN, _laatst: {}, _geen: new Map(), _st: { tekst: "", bezig: false },
    vorig: new Map(), _geenVorig: new Map(), Dvorig: null,   // vorig schooljaar: klas → pakket, wat niet lukte, en de rijen (zie bouwVorig)
    pagina: null, wortel: null,   // de pagina in Magister (section#dt-adp) en de shadow root met de inhoud
    view(def) { this.views.push(def); },

    /* Berekeningen, één keer per stand van gegevens en filters. */
    reken(naam, f) { if (!this._memo.has(naam)) this._memo.set(naam, f()); return this._memo.get(naam); },
    get calc() {
      const D = this.D, p = this.p, r = (n, f) => this.reken(n, f), me = this.calc_ || (this.calc_ = {});
      return Object.assign(me, {
        opties: () => r("opties", () => C.opties(D.lesmomenten)),
        weken: () => r("weken", () => C.weken(D.lesmomenten, p)),
        kpi: () => r("kpi", () => C.kpi(me.weken())),
        klasweek: () => r("klasweek", () => C.klasweek(D.lesmomenten, p)),
        klastotaal: () => r("klastotaal", () => C.klastotaal(me.klasweek(), D.klassen)),
        rijweek: () => r("rijweek", () => C.rijweek(D.lesmomenten, p)),
        rijen: () => r("rijen", () => C.rijen(me.rijweek())),
        vakklas: () => r("vakklas", () => C.vakklas(D.lesmomenten, p)),
        klaslessen: () => r("klaslessen", () => C.klaslessen(D.lesmomenten, p, D.vervallen)),
        slots: () => r("slots", () => C.slots(D.lesmomenten, p)),
        eigentrend: () => r("eigentrend", () => C.eigentrend(D.lesmomenten, p)),
        overgangen: () => r("overgangen", () => C.overgangen(D.lesmomenten, p)),
        dagparen: () => r("dagparen", () => C.dagparen(D.lesmomenten, p)),
        samenGemist: () => r("samenGemist", () => C.samenGemist(D.telRijen, p)),
        signalen: () => r("signalen", () => C.signalen(me.klasweek(), me.eigentrend(), me.overgangen(), me.dagparen(), p)),
        studenten: () => r("studenten", () => C.studenten(D.studentRijen, p)),
        /* Vergelijken met vorig schooljaar: de lesweken van de gekozen periode naast dezelfde lesweken van toen, geteld
         * over de klassen van het niveau (niet over de filters: de lesweken van een docent zijn die van de klassen).
         * { paren, lesmomenten, klassen, studenten, met } of null zolang er van toen niets is opgehaald; met: hoeveel
         * van de studenten toen lessen hadden. */
        vorig: () => r("vorig", () => { const T = this.Dvorig; if (!T || !this.per) return null;
          const paren = C.zelfdeLesweken(C.lesweken((this.Dvol || D0).lesmomenten, p.klassen), C.lesweken(T.lesmomenten, p.klassen), DashData.ymd(this.per.van), DashData.ymd(this.per.tot));
          const zicht = T.klassen.filter((k) => !p.klassen || p.klassen.includes(k.klas));
          return { paren, lesmomenten: C.inLesweken(T.lesmomenten, paren), klassen: zicht.length, studenten: C.som(zicht, (k) => k.studenten), met: C.som(zicht, (k) => k.met_lessen) }; }),
        /* De periode waarmee vergeleken wordt: { naam, weken, klassen: Map(klas → totaal), rijen: Map(vak en docent → totaal) } of null.
         * Bij vorig schooljaar ook `vorig` (zie hierboven). */
        verg: () => r("verg", () => { const vg = this.vergPer; if (!vg) return null;
          const jaar = vg.key === DtAnalytics.VORIGJAAR ? me.vorig() : null, V = jaar || this.Dverg; if (!V) return null;
          return { naam: vg.naam, vorig: jaar, weken: C.weken(V.lesmomenten, p), klassen: new Map(C.klastotaal(C.klasweek(V.lesmomenten, p), D.klassen).map((t) => [t.klas, t])), rijen: new Map(C.rijen(C.rijweek(V.lesmomenten, p)).map((x) => [x.rij, x])) }; }),
        /* Per student de rijen in het filter, alle rijen (voor de uren) en de signaleringen. */
        perStudent: () => r("perStudent", () => {
          const basis = new Map(C.groepen(C.studentBasis(D.studentRijen, p), (x) => x.sid)), alles = new Map(C.groepen(C.studentAlles(D.studentRijen, p), (x) => x.sid));
          return new Map([...basis.keys()].map((sid) => [sid, { rijen: basis.get(sid), alle: alles.get(sid) || [], signalen: C.studentSignalen(basis.get(sid), alles.get(sid) || []) }]));
        }),
      });
    },

    naam(sid) { const s = this.D.studenten.find((x) => x.sid === sid); return s ? s.naam : "Onbekend"; },

    /* ---------- bespreeklijst (tabblad Studenten): de norm en de plannen van aanpak ---------- */
    /* De norm waartegen het tabblad Studenten de aanwezigheid afzet; onthouden in deze browser. */
    leesNorm() {
      let v = null; try { v = localStorage.getItem("dt-an-norm"); } catch {}
      this.norm = v == null || v === "" || isNaN(+v) ? DtAanwezig.NORM : Math.max(0, Math.min(100, Math.round(+v)));
    },
    zetNorm(v) {
      this.norm = v === "" || v == null || isNaN(+v) ? DtAanwezig.NORM : Math.max(0, Math.min(100, Math.round(+v)));
      try { localStorage.setItem("dt-an-norm", String(this.norm)); } catch {}
    },
    /* De plannen van aanpak van de geladen studenten (module Plan van aanpak, in deze browser): alleen het aantal
     * en de eerstvolgende evaluatie komen in de lijst. Het lezen zelf staat in aanwezig-kern.js. */
    async laadPva() {
      const perId = await DtAanwezig.pvaVan(this.D.studenten.map((s) => s.id)), uit = new Map();
      for (const s of this.D.studenten) { const stand = perId.get(String(s.id)); if (stand) uit.set(s.sid, stand); }
      this.pva = uit;
    },

    /* ---------- gegevens ---------- */
    async herbouw() {
      this.Dvol = this.pakketten.size ? DashData.bouw([...this.pakketten.values()]) : D0;
      this.bouwVorig();
      this.D = this.snij();
      this._memo.clear();
      if (this.student && !this.D.studenten.some((s) => s.sid === this.student)) this.student = null;
      const o = this.calc.opties(), heeft = (soort, v) => o.some((x) => x.soort === soort && x.waarde === v);
      for (const k of Object.keys(NAMEN)) if (this.p[k] && !heeft(k, this.p[k])) this.p[k] = "";
      await this.laadPva();
      this.teken();
    },
    async zetKlas(pakket) {
      this.pakketten.set(pakket.klas, pakket);
      if (this.inst.bewaren) { try { await DashOpslag.zet(pakket.klas, pakket); this.bewaard.set(pakket.klas, Date.now()); } catch (e) { DT.toast(`Lokaal bewaren lukte niet: ${e.message || e}`, "err", 6000); } }
      await this.herbouw();
    },
    /* Status van een student: "" (telt mee), "ziek" (langdurig ziek) of "stopt" (gaat stoppen). Staat bij de klas
     * (pakket.status, op het Magister-id) en wordt alleen bewaard als "Lokaal bewaren" aan staat, met dezelfde
     * bewaartermijn als de klas. Het is een gezondheidsgegeven: het gaat nergens anders heen. */
    async zetStatus(sid, status) {
      const st = this.D.studenten.find((s) => s.sid === sid), pk = st && this.pakketten.get(st.klas);
      if (!pk || !(status === "" || status in DashData.STATUS)) return;
      const nieuw = { ...(pk.status || {}) };
      if (status) nieuw[String(st.id)] = status; else delete nieuw[String(st.id)];
      pk.status = nieuw;
      if (this.inst.bewaren) { try { await DashOpslag.zet(pk.klas, pk, this.bewaard.get(pk.klas) || Date.now()); } catch (e) { DT.toast(`Lokaal bewaren lukte niet: ${e.message || e}`, "err", 6000); } }
      await this.herbouw();
    },
    async verwijderKlas(klas) {
      this.pakketten.delete(klas); this.bewaard.delete(klas); this.vorig.delete(klas); this._geenVorig.delete(klas);
      try { await DashOpslag.weg(klas); } catch {}
      await this.herbouw();
    },
    async wisAlles() {
      this.pakketten.clear(); this.bewaard.clear(); this.vorig.clear(); this._geenVorig.clear(); this.student = null;
      try { await DashOpslag.wis(); } catch (e) { DT.toast(`Wissen van de lokale opslag lukte niet: ${e.message || e}`, "err", 6000); }
      await this.herbouw();
      DT.toast("Alle gegevens van het dashboard zijn gewist", "ok");
    },
    /* Bewaarde klassen laden (als bewaren aan staat) nadat verlopen gegevens zijn gewist. */
    async laadBewaard() {
      if (this._geladen) return;
      this._geladen = true;
      this.inst = await DashOpslag.instellingen();
      try {
        await DashOpslag.onderhoud();
        if (this.inst.bewaren) for (const rec of await DashOpslag.alle()) { this.pakketten.set(rec.klas, rec.pakket); this.bewaard.set(rec.klas, rec.bewaard); }
      } catch (e) { if (!/context invalidated/i.test(String(e?.message || e))) console.warn("[Docent Tools] lokale opslag", e); }
      if (this.pakketten.size) { this.Dvol = DashData.bouw([...this.pakketten.values()]); this.D = this.snij(); }
    },
    /* De periode uit de balk: alle weergaven en exports rekenen met de lessen daarbinnen. De klassen, de studenten
     * en de controle van het ophalen blijven die van de hele opgehaalde periode. */
    snij() {
      const V = this.Dvol || D0;
      /* De lesperiodes uit het rooster staan als keuze in het periodemenu, met de datums waarop ze voorkomen. */
      const les = new Map();
      for (const r of V.lesmomenten) { if (!r.periode) continue; const x = les.get(r.periode); if (!x) les.set(r.periode, { a: r.datum, b: r.datum }); else { if (r.datum < x.a) x.a = r.datum; if (r.datum > x.b) x.b = r.datum; } }
      DtAnalytics.zetLesperiodes(DT, [...les.entries()].sort((x, y) => x[1].a.localeCompare(y[1].a)).map(([k, x]) => ({ key: "les:" + k, naam: periodeNaam(k), van: new Date(x.a + "T00:00:00"), tot: new Date(x.b + "T23:59:59") })));
      const per = DtAnalytics.periode(DT), vg = this.vergPer = DtAnalytics.vergelijk(DT);
      const op = (x) => { if (x.key === "jaar") return V; const a = DashData.ymd(x.van), b = DashData.ymd(x.tot), in_ = (r) => r.datum >= a && r.datum <= b;
        return { ...V, studentRijen: V.studentRijen.filter(in_), telRijen: V.telRijen.filter(in_), lesmomenten: V.lesmomenten.filter(in_), vervallen: V.vervallen.filter(in_) }; };
      this.p.tijdvak = per.key === "jaar" ? "" : `${per.key === "eigen" ? "" : per.naam + ", "}${U.nl(per.van)} t/m ${U.nl(per.tot)}`;
      this.perNaam = per.naam; this.per = per;
      /* Vorig schooljaar staat niet in V: dat zijn eigen pakketten (this.vorig), per lesweek gekoppeld in calc.vorig(). */
      this.Dverg = vg && vg.key !== DtAnalytics.VORIGJAAR ? op(vg) : null;
      return op(per);
    },
    volgPeriode() {
      if (!this.pagina) return;
      this.D = this.snij(); this._memo.clear();
      const o = this.calc.opties();
      for (const k of FILTERS) if (this.p[k] && !o.some((x) => x.soort === k && x.waarde === this.p[k])) this.p[k] = "";
      this.teken();
      if (this._klaar && this.vorigStand().mist.length) this.vulAan();   // vergelijken met vorig schooljaar gekozen: ophalen wat er nog niet is
    },

    /* ---------- vorig schooljaar ----------
     * Voor de vergelijking "Vorig schooljaar" (periodemenu, Vergelijken met): per klas de lessen die de studenten van
     * nu in het vorige schooljaar hadden. Magister geeft van een eerder schooljaar niet meer wie er toen in een klas
     * zat, wel de lessen en registraties van een student die er nu nog is; het is dus dezelfde groep studenten, een
     * jaar eerder. Eerstejaars en wie later instroomde hebben toen geen lessen; wie de school verliet ontbreekt.
     * De pakketten staan in het geheugen van dit tabblad (this.vorig); de lessen eronder bewaart de gedeelde bron
     * (bron.js), zodat ze na herladen niet opnieuw uit Magister hoeven. */
    bouwVorig() {
      /* De status van nu (langdurig ziek, gaat stoppen) geldt ook hier: wie nu niet meetelt, telt toen niet mee. */
      const pk = [...this.vorig.values()].filter((v) => this.pakketten.has(v.klas)).map((v) => ({ ...v, status: this.pakketten.get(v.klas).status }));
      const sig = JSON.stringify(pk.map((v) => [v.klas, v.opgehaald, v.status || 0]));
      if (sig === this._vorigSig) return;
      this._vorigSig = sig; this.Dvorig = pk.length ? DashData.bouw(pk, C, { vorig: true }) : null;
    },
    /* Hoe het met vorig schooljaar staat voor de klassen in beeld, als ermee vergeleken wordt: { wil, mist, geen, vragen }.
     * mist: klassen die nog niet zijn opgehaald; geen: klassen waarbij dat mislukte; vragen: het gaat om de hele
     * school, en dan begint het ophalen pas als je erom vraagt (het is veel werk voor Magister). */
    vorigStand() {
      const wil = DtAnalytics.metVorigJaar(), zicht = wil ? [...this.pakketten.keys()].filter((k) => !this.p.klassen || this.p.klassen.includes(k)) : [];
      const geen = zicht.filter((k) => this._geenVorig.has(k)), mist = zicht.filter((k) => !this.vorig.has(k) && !this._geenVorig.has(k));
      return { wil, mist, geen, vragen: !this.p.klassen && !this._vorigMag && mist.length > 0 };
    },
    /* De knop "Vorig schooljaar ophalen": ook voor de hele school, en wat eerder mislukte nog een keer. */
    vorigOphalen() { this._vorigMag = true; this._stop = false; this._geenVorig.clear(); this.tekenTab(); this.vulAan(); },
    /* Haalt op wat er van vorig schooljaar nog mist, één klas tegelijk (de staart van vulAan). Per student is dat één
     * keer een heel schooljaar, ongeveer een seconde; daarna komt het uit de gedeelde opslag. */
    async vulVorig(run) {
      const st = this.vorigStand();
      if (!st.mist.length || st.vragen) return;
      const sj = DtAanwezig.schooljaar().getFullYear(), van = new Date(sj - 1, 7, 1), tot = new Date(sj, 6, 31, 23, 59, 59), werk = st.mist;
      for (let i = 0; i < werk.length; i++) {
        if (run !== this._aanvul || !this.pagina || this._stop) break;
        const klas = werk[i], deel = werk.length > 1 ? ` · klas ${i + 1} van ${werk.length}` : "";
        this._bezigKlas = klas;
        this.stand(`${klas}, vorig schooljaar ophalen…${deel}`, true);
        try {
          await this.haalKlas(klas, van, tot, (m) => this.stand(`${klas}, vorig schooljaar: ${m.tekst || `${m.i} van ${m.n} studenten`}${deel}`, true), (l) => { this._loopt = l; }, { stil: true, vers: false, vorig: true });
        } catch (e) { if (String(e?.message) === "afgebroken") break; this._geenVorig.set(klas, String(e?.message || e)); }
      }
      this._loopt = null; this._bezigKlas = null;
      /* Ook na stoppen of een fout tekent het tabblad opnieuw: het zegt dan wat er nog mist. */
      this.bouwVorig(); this._memo.clear();
      if (this.pagina) this.tekenTab();
    },
    async zetBewaren(aan) {
      this.inst = await DashOpslag.bewaarInstellingen({ bewaren: aan });
      try {
        if (!aan) { await DashOpslag.wis(); this.bewaard.clear(); }
        else for (const [klas, pk] of this.pakketten) { await DashOpslag.zet(klas, pk); this.bewaard.set(klas, Date.now()); }
      } catch (e) { DT.toast(`De lokale opslag bijwerken lukte niet: ${e.message || e}`, "err", 6000); }
      this.tekenKop();
    },
    async zetTermijn(dagen) {
      this.inst = await DashOpslag.bewaarInstellingen({ dagen });
      if (this.inst.bewaren) {
        try { await DashOpslag.ruimOp(dagen); const over = new Set((await DashOpslag.alle()).map((r) => r.klas)); for (const k of [...this.bewaard.keys()]) if (!over.has(k)) this.bewaard.delete(k); } catch {}
      }
      this.tekenKop();
    },

    /* ---------- de pagina in Magister ---------- */
    /* Bouwt de pagina op (na `na`, Magisters tegels op Aanwezigheid). opSluit(): de kruimel "Aanwezigheid". */
    async open(na, { tab = "", opSluit } = {}) {
      if (this.pagina) return this.pagina;
      if (!document.getElementById("dt-ad-stijl")) document.head.appendChild(h("style", { id: "dt-ad-stijl", text: DashStijlPagina }));
      if (tab && this.views.some((v) => v.id === tab)) this.actief = tab;
      /* Analyse maken is een eigen pagina: zonder de tabbladen, de balk met Niveau en Periode, de filters en de export
       * van Analytics (klassen en periode kies je er in de vragen). Ze gebruikt wel dezelfde gegevens, dus het is
       * dezelfde pagina in een andere gedaante (solo). */
      if (this.actief === "wizard" ? !DT.actief("wizard") : !DtAnalytics.aan(DT)) this.actief = this.actief === "wizard" ? "overzicht" : "wizard";
      const solo = this.solo = this.actief === "wizard";
      const kop = h("dna-page-header", { heading: DtAnalytics.NAAM });
      if (solo) kop.setAttribute("heading", "Analyse maken");
      const echt = DT.deepQuery("att-attendance-dashboard")?.shadowRoot?.querySelector("dna-page-header");
      if (!echt || echt.hasAttribute("invert")) kop.setAttribute("invert", "");   // zelfde ondergrond als Magisters eigen kop
      this._knopExport = U.knop("Exporteren", () => DashExport.open({ stap: 1, doel: "delen", keuze: "" }), { "aria-haspopup": "dialog" });
      const knopInstel = U.knop("Instellingen", () => this.instellingen(), { "aria-haspopup": "dialog", stil: true });
      const kruimels = DtAnalytics.kruimels(DT, "dashboard", () => opSluit && opSluit());
      if (solo) kruimels[1].textContent = "Analyse maken";
      kop.append(...kruimels, h("span", { slot: "actions", class: "dt-ad-acties" }, solo ? [knopInstel] : [knopInstel, this._knopExport]));
      /* De tabbladen: Magisters eigen tabbalk. De inhoud (één shadow root) staat steeds in het gekozen tabblad. */
      const tabs = h("dna-tabs", { orientation: "horizontal" }), bar = h("dna-tab-bar", { slot: "tab-bar", orientation: "horizontal" });
      tabs.append(bar);
      this._panelen = {};
      const groepen = GROEPEN.filter((g) => (g.id === "analyse") === solo);
      if (solo) bar.style.display = "none";
      for (const g of groepen) {
        bar.append(h("dna-tab-button", { "data-groep": g.id }, g.titel));
        tabs.append(this._panelen[g.id] = h("dna-tab", { slot: "tab", "data-groep": g.id }));
      }
      bar.addEventListener("click", (e) => {
        const b = e.target.closest("dna-tab-button"), g = b && GROEPEN.find((x) => x.id === b.dataset.groep);
        if (!g || g === groepVan(this.actief)) return;
        const id = this._wil && g.views.includes(this._wil) ? this._wil : this._laatst[g.id] || g.views[0];
        this._wil = null; this.toon(id, true);
      });
      this._bar = bar;
      this._host = h("div", { class: "dt-ad-in" });
      this.wortel = U.schaduw(this._host);
      this.wortel.appendChild(this.geraamte());
      this._panelen[groepVan(this.actief).id].append(this._host);
      this.pagina = h("section", { id: "dt-adp", class: solo ? "dt-ad-solo" : null, "aria-label": solo ? "Analyse maken" : "Analytics: dashboard" }, [kop, solo ? null : DtAnalytics.balk(DT, { periode: true }), tabs]);
      DtAnalytics.volg("dashboard", () => this.volgNiveau());
      DtAnalytics.volgPeriode("dashboard", () => this.volgPeriode());
      this.volgNiveau();
      na.after(this.pagina);
      this.componenten();
      /* Grafieken hertekenen als de breedte verandert (venster, zijkolom of hoofdmenu). */
      let breedte = 0, wacht;
      this._maat = new ResizeObserver(() => {
        const w = Math.round(this._host.clientWidth);
        if (!breedte) { breedte = w; return; }
        if (w === breedte || this._print) return;
        breedte = w; clearTimeout(wacht); wacht = setTimeout(() => { if (this.pagina && this.pakketten.size) this.tekenTab(); }, 200);
      });
      this._maat.observe(this._host);
      this.toelichting();
      this.leesNorm();
      await this.laadBewaard();
      await this.laadPva();
      if (!this.pagina) return null;   // intussen gesloten
      DT.route.zet(ROUTE, { tab: this.actief });
      this.teken();
      /* Magisters tabbalk kiest zelf het eerste tabblad; een ander tabblad kiezen we zodra de balk er staat. */
      if (groepVan(this.actief) !== groepen[0]) setTimeout(() => this.kiesTab(this.actief), 60);
      this._klaar = true; this.vulAan();
      return this.pagina;
    },
    sluit() {
      this.sluitVenster();
      this._maat && this._maat.disconnect(); this._maat = null;
      this.pagina && this.pagina.remove();
      this._klaar = false; this._aanvul = (this._aanvul || 0) + 1;
      this.pagina = null; this.wortel = null; this._host = null; this._bar = null; this._panelen = null; this._knopExport = null;
    },
    /* Het vaste deel van de inhoud; teken() vult het. */
    geraamte() {
      const bewaren = h("input", { type: "checkbox", id: "bewaren", onchange: (e) => this.zetBewaren(e.target.checked) });
      const termijn = h("select", { id: "termijn", "aria-label": "Bewaartermijn", onchange: (e) => this.zetTermijn(Number(e.target.value)) }, DashOpslag.TERMIJNEN.map((d) => new Option(`${d} dagen`, String(d))));
      return h("div", { class: "ad" }, [
        /* Bovenaan alleen wat je steeds nodig hebt: de weergaven van het tabblad en, rechts, de korte stand. */
        h("div", { class: "boven geen-print" }, [
          h("div", { class: "subs", id: "subs", role: "group", "aria-label": "Weergave" }),
          /* Wat er is opgehaald; valt er iets op te letten, dan staat dat er als een rustige verwijzing achter. */
          h("p", { class: "stand", id: "stand", role: "status", "aria-live": "polite" }),
        ]),
        h("dna-card", { class: "leeg", id: "leeg", hidden: true }, [
          h("h2", { text: "De gegevens worden opgehaald" }),
          h("p", { text: "De eerste keer duurt dat ongeveer een seconde per student; daarna worden alleen de laatste weken aangevuld." }),
        ]),
        h("div", { id: "inhoud", hidden: true }, [
          /* Magisters kaart heeft een eigen binnenkant: de indeling staat daarom op een eigen vak in de kaart. */
          h("div", { id: "filters", class: "filters geen-print", role: "group", "aria-label": "Filters" }, [
            h("span", { class: "muted", text: "Filter" }),
            ...FILTERS.map((f) => h("select", { id: "f-" + f, "aria-label": LABEL[f], onchange: (e) => this.zet({ [f]: e.target.value }) })),
            /* De keuzes van de weergave zelf (zoeken, sorteren, week): altijd hier, achter de filters. */
            h("span", { class: "keuzes", id: "keuzes" }),
          ]),
          h("div", { class: "chips", id: "chips", "aria-label": "Actieve filters" }),
          h("div", { class: "print-kop", id: "printKop", "aria-hidden": "true" }),
          h("div", { id: "bladen" }, h("section", { class: "blad", id: "blad" })),
        ]),
        /* Wat je zelden nodig hebt staat achter de knop Instellingen (in de kop): de opgehaalde klassen, de opslag,
         * de privacytekst, de toelichting en de oude pagina's. */
        h("dialog", { class: "instel", id: "instel", "aria-labelledby": "instelTitel", onclick: (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); } }, h("div", { class: "instel-in" }, [
          h("div", { class: "instel-kop" }, [h("h2", { id: "instelTitel", text: "Instellingen en opslag" }), U.knop("Sluiten", () => $("instel").close(), { stil: true })]),
          h("dna-card", { id: "klassenkaart", hidden: true }, h("details", { class: "klassen" }, [
            h("summary", { id: "klassenTitel", text: "Opgehaalde klassen" }),
            h("div", { class: "tabel-wrap" }, h("table", { class: "lijst" }, [
              h("thead", {}, h("tr", {}, [h("th", { scope: "col", text: "Klas" }), h("th", { scope: "col", class: "num", text: "Studenten" }), h("th", { scope: "col", text: "Periode" }), h("th", { scope: "col", text: "Opgehaald" }), h("th", { scope: "col", class: "geen-print" }, h("span", { class: "sr", text: "Acties" }))])),
              h("tbody", { id: "klassen" })])),
            h("p", { class: "muted geen-print" }, ["Klassen worden vanzelf opgehaald voor het niveau dat je bovenaan kiest, over dit schooljaar. Een klas over een andere periode: ",
              h("button", { type: "button", class: "tekstknop", text: "klas met eigen periode ophalen", onclick: () => this.klasToevoegen() }), "."]),
          ])),
          h("dna-card", { class: "opslag" }, [
            h("h2", { text: "Opslag op deze computer" }),
            h("div", { class: "opslag-rij" }, [
              h("label", { class: "schakel" }, [bewaren, h("span", { text: "Lokaal bewaren op deze computer" })]),
              h("label", { class: "inline" }, ["Automatisch wissen na", termijn]),
              this._knopWis = U.knop("Alle gegevens wissen", () => { if (confirm("Alle gegevens van het dashboard wissen, ook wat lokaal bewaard is? Dit kan niet ongedaan worden gemaakt.")) this.wisAlles(); }),
            ]),
            h("p", { class: "muted", id: "bewaardTot", hidden: true }),
            h("p", { class: "muted", id: "opslagUitleg" }),
          ]),
          h("section", { class: "avg" }, [
            h("h2", { text: "Privacy (AVG)" }),
            h("p", { text: "Dit dashboard is bedoeld voor studiebegeleiding en verzuimbeleid binnen de eigen opleidingen. De gegevens komen met je eigen sessie uit Magister en blijven in deze browser: er gaat niets naar een externe dienst, er is geen analytics en er worden geen lettertypen of scripts van buiten geladen. Namen staan alleen op het tabblad Studenten. Ziekmeldingen zijn gezondheidsgegevens: deel exports met namen niet, en bewaar ze niet langer dan nodig." }),
            h("p", { text: "Wissen: herlaad of sluit dit tabblad (gegevens die niet bewaard worden zijn dan weg), of kies \"Alle gegevens wissen\". Lokaal bewaarde gegevens worden na de gekozen termijn automatisch gewist." }),
          ]),
          h("details", { id: "toelichting" }, [h("summary", { text: "Hoe is dit berekend?" }), h("ul", { id: "toelichtingLijst" })]),
          h("p", { class: "muted", id: "oudePaginas" }),
        ])),
        h("footer", { class: "voet geen-print", id: "voet" }, h("p", { class: "muted" }, [`Docent Tools voor Magister ${chrome.runtime.getManifest().version} · gegevens uit Magister, opgehaald met je eigen sessie · `,
          h("button", { type: "button", class: "tekstknop", text: "Instellingen, opslag en privacy", onclick: () => this.instellingen() })])),
      ]);
    },
    /* Het venster Instellingen: opgehaalde klassen, opslag, privacy, toelichting en de oude pagina's. */
    instellingen() {
      const d = $("instel"); if (!d) return;
      const oud = DtAnalytics.beschikbaar(DT).filter((o) => o.id !== "dashboard");
      $("oudePaginas").replaceChildren(...(!oud.length ? [] : ["De oude losse pagina's: ",
        ...oud.flatMap((o, i) => [i ? " · " : "", h("button", { type: "button", class: "tekstknop", text: o.titel, title: o.tekst, onclick: () => DtAnalytics.open(DT, o.id) })])]));
      if (!d.open) d.showModal();
      this.componenten();
    },
    /* Magisters onderdelen negeren attributen die de extensie zet; het script in de pagina (netlog.js) zet ze
     * opnieuw: in de pagina zelf, en in de shadow roots van de inhoud en het venster. */
    componenten() {
      if (this._comp) return;
      this._comp = requestAnimationFrame(() => {
        this._comp = 0;
        const attr = ["heading", "invert", "orientation", "variant", "fill", "size", "disabled"];
        window.postMessage({ type: "dt:attr:opnieuw", diep: false, selector: "#dt-adp :is(dna-page-header, dna-tabs, dna-tab-bar, dna-button)", attr }, "*");
        window.postMessage({ type: "dt:attr:opnieuw", diep: true, selector: ":is(.ad, .modal) :is(dna-button, dna-card)", attr }, "*");
      });
    },

    /* Het niveau van Analytics (opleiding, leerjaar of klas): alleen de klassen daarvan tellen mee. */
    async volgNiveau() {
      if (!this.pagina) return;
      const kl = await DtAnalytics.klassenVanNiveau(DT);
      if (this.pagina && JSON.stringify(kl) !== JSON.stringify(this.p.klassen || null)) this.zet({ klassen: kl });
      /* Een klas die nog wordt opgehaald maar niet bij het nieuwe niveau hoort, breekt af (wat er al is blijft bewaard). */
      if (this._loopt && this._bezigKlas && kl && !kl.includes(this._bezigKlas)) this._loopt.stop();
      if (this._klaar) this.vulAan();   // bij het openen eerst de bewaarde klassen laden (open)
    },
    /* Haalt op wat het gekozen niveau nog mist: klassen die er nog niet zijn, en klassen die vandaag nog niet zijn
     * bijgewerkt. Eén klas tegelijk, uit de gedeelde opslag van Analytics (alleen de laatste weken komen uit
     * Magister). vers: alles van het niveau opnieuw aanvullen (de knop Verversen). */
    /* Alles van het niveau helemaal opnieuw ophalen (niet alleen de laatste weken): zo komen Magisters redenen er ook
     * bij voor lessen die vóór die uitbreiding zijn bewaard. */
    redenenOphalen() { this.vulAan(true, true, true); },
    vulAan(vers = false, alles = false, vol = false) {
      const run = this._aanvul = (this._aanvul || 0) + 1;
      this._rij = (this._rij || Promise.resolve()).then(async () => {
        if (run !== this._aanvul || !this.pagina) return;
        let namen = this.p.klassen;
        if (!namen) { try { namen = (await DtAnalytics.boom(DT)).knopen.filter((k) => k.soort === "klas").flatMap((k) => k.klassen); } catch { namen = []; } }
        const dag = new Date().setHours(0, 0, 0, 0);
        if (vers) for (const k of namen) this._geen.delete(k);
        const werk = namen.filter((k) => { const pk = this.pakketten.get(k); return !this._geen.has(k) && (!pk || (pk.lopend !== false && (vers || pk.opgehaald < dag))); });
        this._stop = false;
        /* De hele school ophalen is veel werk voor Magister: dat gebeurt alleen als je erom vraagt. */
        const wacht = this._wacht = !this.p.klassen && !alles ? werk.length : 0;
        for (let i = 0; !wacht && i < werk.length; i++) {
          if (run !== this._aanvul || !this.pagina || this._stop) break;
          const klas = werk[i], oud = this.pakketten.get(klas), deel = werk.length > 1 ? ` · klas ${i + 1} van ${werk.length}` : "";
          this._bezigKlas = klas;
          this.stand(`${klas} ophalen…${deel}`, true);
          try {
            await this.haalKlas(klas, oud ? new Date(oud.van) : new Date(DtAanwezig.schooljaar()), new Date(),
              (m) => this.stand(`${klas}: ${m.tekst || `${m.i} van ${m.n} studenten`}${deel}`, true), (l) => { this._loopt = l; }, { stil: true, vers, vol });
          } catch (e) { if (String(e?.message) === "afgebroken") break; this._geen.set(klas, String(e?.message || e)); }
        }
        this._loopt = null; this._bezigKlas = null;
        /* Wordt er met vorig schooljaar vergeleken, dan daarna de lessen van toen, voor de klassen die er nu zijn. */
        if (run === this._aanvul && this.pagina && !this._stop) await this.vulVorig(run);
        if (run === this._aanvul || this._stop) {
          this.stand("");
          /* Weergaven die op het ophalen wachtten (die van Lesregistraties) tekenen nu. */
          /* Gestopt vóór vorig schooljaar aan de beurt was: de vergelijking zegt dan dat het nog moet. */
          if (this.pagina && ((!wacht && this.views.find((v) => v.id === this.actief)?.eigenFilter) || (this._stop && this.vorigStand().mist.length))) this.tekenTab();
        }
      });
      return this._rij;
    },
    stop() { this._stop = true; this._loopt && this._loopt.stop(); },
    /* De regel onder de kop: wat er wordt opgehaald (met Stoppen), of wanneer er is bijgewerkt (met Verversen). */
    stand(tekst, bezig = false) { this._st = { tekst, bezig }; this.tekenStand(); },
    tekenStand() {
      const el = $("stand"); if (!el) return;
      const { tekst, bezig } = this._st, knop = (t, fn) => h("button", { type: "button", class: "tekstknop geen-print", text: t, onclick: fn });
      if (bezig) return el.replaceChildren(h("span", { class: "draai", "aria-hidden": "true" }), tekst, " ", knop("Stoppen", () => this.stop()));
      const zicht = this.D.klassen.filter((k) => !this.p.klassen || this.p.klassen.includes(k.klas)), geen = [...this._geen.keys()].filter((k) => !this.p.klassen || this.p.klassen.includes(k));
      const delen = [];
      if (zicht.length) delen.push(`${zicht.length} ${zicht.length === 1 ? "klas" : "klassen"} · ${zicht.reduce((n, k) => n + k.studenten, 0)} studenten · bijgewerkt ${U.nl(Math.min(...zicht.map((k) => k.opgehaald)), true)}`);
      if (geen.length) delen.push(`niet op te halen: ${geen.join(", ")}`);
      if (this._stop && !delen.length) delen.push("Het ophalen is gestopt.");
      const wacht = !this.p.klassen ? this._wacht || 0 : 0;
      if (wacht) delen.push(`${wacht} ${wacht === 1 ? "klas" : "klassen"} nog niet bijgewerkt`);
      const vj = this.vorigStand();
      if (vj.mist.length) delen.push(`vorig schooljaar: ${vj.mist.length} ${vj.mist.length === 1 ? "klas" : "klassen"} nog niet opgehaald`);
      if (vj.geen.length) delen.push(`vorig schooljaar niet op te halen: ${vj.geen.join(", ")}`);
      const toen = vj.mist.length || vj.geen.length ? knop("Vorig schooljaar ophalen", () => this.vorigOphalen()) : null;
      const school = wacht ? knop("Hele school ophalen", () => this.vulAan(false, true)) : null;
      if (school) school.title = "Dat duurt enkele minuten. Een opleiding kiezen in de balk gaat sneller: die wordt vanzelf opgehaald.";
      const lo = this._letop, n = lo ? lo.tekst.length : 0;
      const let_op = !n ? null : h("button", { type: "button", class: "letop geen-print", title: "Bekijk wat er aan de hand is",
        text: lo.geen && n === 1 ? `${lo.geen} ${lo.geen === 1 ? "klas" : "klassen"} zonder gegevens` : `${n} ${n === 1 ? "melding" : "meldingen"}`,
        onclick: () => this.venster("Meldingen", lo.tekst.map((t) => h("p", { text: t })), [U.knop("Sluiten", () => this.sluitVenster())]) });
      el.replaceChildren(delen.join(" · "), ...(let_op ? [delen.length ? " · " : "", let_op] : []), delen.length ? " " : "", school || knop(zicht.length ? "Verversen" : "Ophalen", () => this.vulAan(true, true)), ...(toen ? [" ", toen] : []));
    },

    /* ---------- filters en tabbladen ---------- */
    zet(patch) {
      /* Een weergave die op een klas inzoomt (een klik op een rij of lijn) kiest het niveau in de balk. */
      if (patch.klas) { const klas = patch.klas; patch = { ...patch }; delete patch.klas; DtAnalytics.zetNiveau(DT, "k:" + klas); if (!Object.keys(patch).length) return; }
      const p = { ...this.p, ...patch, opleiding: "", klas: "" };
      this.p = p; this._memo.clear(); this.teken();
    },
    /* Kiest een tabblad in Magisters tabbalk (alsof erop geklikt is), zodat de balk en het tabblad gelijk lopen. */
    kiesTab(id) { const b = this._bar && this._bar.querySelector(`dna-tab-button[data-groep="${groepVan(id).id}"]`); if (b) b.click(); },
    /* Toont een tabblad. vanBalk: er is op de tabbalk geklikt; anders (een knop in een ander tabblad, Terug of
     * Vooruit in de browser) gaat het via de balk. */
    toon(id, vanBalk = false) {
      if (!this.views.some((v) => v.id === id)) id = this.views[0].id;
      if (!this.pagina) { this.actief = id; return; }
      if (!this._panelen[groepVan(id).id]) return;   // dit tabblad staat er niet (Analytics of de wizard staat uit)
      if (id === this.actief) return this.tekenTab();
      const g = groepVan(id);
      /* Een ander tabblad gaat via Magisters tabbalk; een andere weergave binnen het tabblad wisselt meteen. */
      if (g !== groepVan(this.actief) && !vanBalk) { this._wil = id; return this.kiesTab(id); }
      this.actief = id; this._laatst[g.id] = id;
      this._panelen[g.id].append(this._host);
      DT.route.zet(ROUTE, { tab: id });
      this.tekenSubs();
      this.tekenTab();
    },
    /* De weergaven van het gekozen tabblad, als er meer dan één is. */
    tekenSubs() {
      const el = $("subs"); if (!el) return;
      const g = groepVan(this.actief);
      el.replaceChildren(...(g.views.length < 2 ? [] : g.views.map((id) => { const v = this.views.find((x) => x.id === id); return v ? h("button", { type: "button", class: "sub", text: KNOP[v.id] || v.titel, "aria-pressed": String(id === this.actief), onclick: () => this.toon(id) }) : null; }).filter(Boolean)));
    },
    sectie() { return $("blad"); },
    /* Zet de keuzes van een weergave in de balk bij de filters. Wordt de weergave ergens anders getekend (voor de
     * PDF), dan blijven ze weg. */
    keuzes(sec, delen) { if (sec === this.sectie()) $("keuzes")?.replaceChildren(...delen.filter(Boolean)); },
    tekenTab(id = this.actief, sec = this.sectie()) {
      const v = this.views.find((x) => x.id === id);
      if (!v || !sec) return;
      const y = window.scrollY;
      sec.replaceChildren(h("h2", { class: "print-titel", text: v.titel }));
      /* Een weergave met een eigen filter (die van Lesregistraties) laat het filter van de pagina weg. */
      if (sec === this.sectie()) {
        const f = $("filters"), c = $("chips"); if (f) f.hidden = !!v.eigenFilter; if (c) c.hidden = !!v.eigenFilter;
        $("keuzes")?.replaceChildren();
        /* De samenvattende zin hoort bij het overzicht; de stand en de meldingen gaan over de opgehaalde klassen. */
        $("stand").hidden = !!v.zonderKlassen && !v.stand;
        /* Een weergave die geen opgehaalde klassen nodig heeft (inschrijvingen) staat er ook zonder. */
        $("leeg").hidden = this.pakketten.size > 0 || !!v.zonderKlassen; $("inhoud").hidden = !this.pakketten.size && !v.zonderKlassen;
      }
      if (this.pakketten.size || v.zonderKlassen) { try { v.teken(sec, this); } catch (e) { console.error("[Docent Tools] dashboard", id, e); sec.appendChild(h("p", { class: "melding fout", text: `Dit tabblad kon niet worden getekend: ${e.message || e}` })); } }
      window.scrollTo(0, y);
      this.componenten();
    },

    tekenFilters() {
      const o = this.calc.opties(), p = this.p;
      for (const f of FILTERS) {
        const sel = $("f-" + f);
        let opts = o.filter((x) => x.soort === f);
        if (f === "klas" && p.opleiding) opts = opts.filter((x) => x.opleiding === p.opleiding);
        if (f === "klas" && p.klassen) opts = opts.filter((x) => p.klassen.includes(x.waarde));
        sel.replaceChildren(new Option(NAMEN[f], ""), ...opts.map((x) => new Option(f === "periode" ? periodeNaam(x.waarde) : x.waarde, x.waarde)));
        sel.value = p[f];
      }
      $("chips").replaceChildren(...Object.keys(NAMEN).filter((k) => p[k]).map((k) => h("button", { type: "button", class: "chip", "aria-label": `Filter ${k} (${p[k]}) weghalen`, text: (k === "periode" ? periodeNaam(p[k]) : p[k]) + "  ✕", onclick: () => this.zet({ [k]: "" }) })));
    },
    filterTekst() {
      const p = this.p, d = Object.keys(NAMEN).filter((k) => p[k]).map((k) => `${k === "periode" ? "lesperiode" : k}: ${k === "periode" ? periodeNaam(p[k]) : p[k]}`);
      if (p.tijdvak) d.unshift(`periode: ${p.tijdvak}`);
      return d.length ? d.join(" · ") : "geen (alles)";
    },

    tekenKop() {
      if (!this.pagina) return;
      const D = this.D, inst = this.inst;
      /* De klassen: één compacte tabel. Een klas waarvan studenten niet op te halen waren krijgt daar een merkje. */
      const mis = (kl) => (!kl.niet_opgehaald ? null : h("span", { class: "merk hoog", title: "Van deze studenten waren de gegevens niet op te halen; ze tellen niet mee. Ververs de klas om het opnieuw te proberen.",
        text: kl.niet_opgehaald === kl.studenten ? "niets opgehaald" : `${kl.niet_opgehaald} niet opgehaald` }));
      const tekstknop = (tekst, label, fn) => h("button", { type: "button", class: "tekstknop", text: tekst, "aria-label": label, onclick: fn });
      $("klassenkaart").hidden = !D.klassen.length;
      $("klassenTitel").textContent = `Opgehaalde klassen (${D.klassen.length})`;
      this.tekenStand();
      $("klassen").replaceChildren(...D.klassen.map((kl) => h("tr", {}, [
        h("td", {}, h("b", { text: kl.klas })),
        h("td", { class: "num" }, [String(kl.studenten), kl.tellen_niet_mee ? h("span", { class: "sub", title: "Langdurig ziek of gaat stoppen: tellen niet mee in de cijfers van de klas. In te stellen op het tabblad Studenten.", text: `${kl.tellen_niet_mee} ${kl.tellen_niet_mee === 1 ? "telt" : "tellen"} niet mee` }) : null, " ", mis(kl)]),
        h("td", { text: `${U.nl(kl.van)} t/m ${U.nl(kl.tot_en_met)}` }),
        h("td", { class: "muted", text: U.nl(kl.opgehaald, true) }),
        h("td", { class: "acties geen-print" }, [
          tekstknop("Verversen", `${kl.klas} verversen`, () => this.ververs(kl.klas)),
          tekstknop("Verwijderen", `${kl.klas} verwijderen`, () => { if (confirm(`${kl.klas} uit het dashboard verwijderen?`)) this.verwijderKlas(kl.klas); }),
        ]),
      ])));
      /* Waarschuwingen: de controle van de export, en klassen waarvan niets op te halen was. Een paar studenten die
       * niet op te halen waren staan als merkje bij de klas. */
      const w = [], kort = [];
      const inZicht = (klas) => !this.p.klassen || this.p.klassen.includes(klas);   // alleen wat bij het gekozen niveau hoort
      for (const c of D.controles) if (!c.ok && inZicht(c.klas)) {
        const d = (c.verschillen.length ? c.verschillen.map((v) => `${v.kolom}: ${v.verschil > 0 ? "+" : ""}${v.verschil}`) : c.magister.map((v) => `${v.kolom}: ${v.totaal > 0 ? "+" : ""}${v.totaal} bij ${v.leerlingen} leerling${v.leerlingen === 1 ? "" : "en"}`)).join(", ");
        kort.push(`${c.klas}: tellingen sluiten niet aan`);
        w.push(`Let op, ${c.klas}: de tellingen per lesmoment sluiten niet aan op de tellingen per leerling (${d}). De cijfers van deze klas kunnen daardoor iets afwijken; ververs de klas en meld het als het blijft.`);
      }
      const geen = D.klassen.filter((kl) => kl.studenten && kl.niet_opgehaald === kl.studenten && inZicht(kl.klas)).map((kl) => kl.klas);
      if (geen.length) kort.push(`geen gegevens van ${geen.join(", ")}`);
      if (geen.length) w.push(`Van ${geen.join(", ")} ${geen.length === 1 ? "was" : "waren"} geen gegevens op te halen; ${geen.length === 1 ? "die klas telt" : "die klassen tellen"} niet mee. Ververs de klas om het opnieuw te proberen; blijft het zo, dan mag je de aanwezigheid van deze studenten in Magister mogelijk niet inzien.`);
      /* Geen rode regel boven de cijfers: de stand krijgt er een verwijzing bij, de toelichting staat in een venster. */
      this._letop = { geen: geen.length, tekst: w };
      this.tekenStand();
      /* Opslag */
      const tot = inst.bewaren && this.bewaard.size ? Math.min(...[...this.bewaard.values()].map((b) => b + inst.dagen * 864e5)) : null;
      $("bewaardTot").hidden = !tot; if (tot) $("bewaardTot").textContent = `Lokaal bewaard tot ${U.nl(tot)} (daarna automatisch gewist).`;
      $("bewaren").checked = inst.bewaren; $("termijn").value = String(inst.dagen); $("termijn").disabled = !inst.bewaren;
      $("opslagUitleg").textContent = inst.bewaren
        ? `De klassen in dit dashboard staan in de opslag van de extensie op deze computer (IndexedDB), niet in je Google-account. Ze worden ${inst.dagen} dagen na het ophalen automatisch gewist.`
        : "Gegevens staan nu alleen in het geheugen van dit Magister-tabblad: herlaad of sluit je het, dan zijn ze weg.";
      $("leeg").hidden = this.pakketten.size > 0; $("inhoud").hidden = !this.pakketten.size;
      this._knopWis.toggleAttribute("disabled", !this.pakketten.size && !this.bewaard.size);
      this.componenten();
    },
    teken() {
      if (!this.pagina) return;
      this.tekenKop();
      if (this.pakketten.size) this.tekenFilters();
      this.tekenSubs();
      this.tekenTab();
    },

    /* ---------- venster ---------- */
    /* Een venster over de pagina, zoals bij de Te laat-balie: een kaart van Magister op een gedimde achtergrond.
     * opSluit(): Escape, een klik naast het venster. Geeft het venster; `open` zegt of het er nog staat. */
    venster(titel, inhoud, knoppen, opSluit = null) {
      this.sluitVenster();
      const host = h("div", { id: "dt-ad-venster" }), root = U.schaduw(host), v = { host, open: true };
      const weg = () => (opSluit ? opSluit() : this.sluitVenster());
      const kaart = h("dna-card", { class: "modalkaart", role: "dialog", "aria-modal": "true", "aria-label": titel, tabindex: "-1" }, h("div", { class: "modalin" }, [h("h2", { text: titel }), ...[].concat(inhoud), h("div", { class: "knoppen" }, knoppen)]));
      const laag = h("div", { class: "modal", onclick: (e) => { if (e.target === laag) weg(); } }, kaart);
      root.appendChild(laag);
      v.toets = (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); weg(); } };
      document.addEventListener("keydown", v.toets, true);
      document.body.append(host);
      this._venster = v;
      this.componenten();
      setTimeout(() => { if (v.open && !root.activeElement) kaart.focus(); }, 50);
      return v;
    },
    sluitVenster() {
      const v = this._venster; if (!v) return;
      v.open = false; document.removeEventListener("keydown", v.toets, true); v.host.remove(); this._venster = null;
    },

    /* ---------- klas toevoegen en verversen ---------- */
    async klasToevoegen() {
      const status = h("p", { class: "muted", role: "status", "aria-live": "polite", text: "Klassen ophalen uit Magister…" });
      let loopt = null;
      const sluit = () => { loopt && loopt.stop(); this.sluitVenster(); };
      const dlg = this.venster("Klas toevoegen", [status], [U.knop("Annuleren", sluit)], sluit);
      let info;
      try { info = await DT.module("aanwezigdash").klassen(DT); } catch (e) { status.textContent = e.message || String(e); status.className = "waarschuw"; return; }
      if (!dlg.open) return;
      const nu = new Date(), sj = new Date(info.schooljaar), y = sj.getFullYear();
      const keuzes = [{ key: "jaar", naam: `Dit schooljaar (${y}–${y + 1})`, van: sj, tot: nu },
        ...info.periodes.map((p) => ({ key: "p:" + p.id, naam: `${p.naam} (${U.nl(p.begin)} t/m ${U.nl(p.einde)})`, van: new Date(p.begin), tot: new Date(p.einde) })),
        { key: "eigen", naam: "Van … tot …" }];
      const klasSel = h("select", { id: "kt-klas" }, info.klassen.map((k) => new Option(`${k.naam}${k.aantal ? ` (${k.aantal})` : ""}${this.pakketten.has(k.naam) ? " · al toegevoegd" : ""}`, k.naam)));
      const eerste = info.klassen.find((k) => !this.pakketten.has(k.naam)); if (eerste) klasSel.value = eerste.naam;
      const perSel = h("select", { id: "kt-periode" }, keuzes.map((k) => new Option(k.naam, k.key)));
      const van = h("input", { type: "date", id: "kt-van", value: DashData.ymd(sj), min: DashData.ymd(sj), max: DashData.ymd(nu) }), tot = h("input", { type: "date", id: "kt-tot", value: DashData.ymd(nu), min: DashData.ymd(sj), max: DashData.ymd(nu) });
      const eigen = h("div", { class: "rij", hidden: true }, [h("label", { class: "veld" }, ["Van", van]), h("label", { class: "veld" }, ["Tot en met", tot])]);
      perSel.addEventListener("change", () => { eigen.hidden = perSel.value !== "eigen"; });
      const balk = h("div", { class: "balk", hidden: true }, h("i"));
      status.textContent = "Per leerling worden de registraties en het rooster opgehaald; dat duurt ongeveer een seconde per leerling. Je kunt intussen verder werken in Magister; herlaad dit tabblad niet.";
      const velden = [klasSel, perSel, van, tot];
      const start = U.knop("Ophalen", async () => {
        let k = keuzes.find((x) => x.key === perSel.value);
        if (k.key === "eigen") {
          if (!van.value || !tot.value || tot.value < van.value) { status.textContent = "Kies een begin- en einddatum; de einddatum mag niet voor de begindatum liggen."; return; }
          k = { key: "eigen", van: new Date(van.value + "T00:00:00"), tot: new Date(tot.value + "T23:59:59") };
        }
        if (k.van > nu) { status.textContent = "Deze periode is nog niet begonnen."; return; }
        for (const x of velden) x.disabled = true;
        start.setAttribute("disabled", ""); this.componenten();
        balk.hidden = false;
        try { await this.haalKlas(klasSel.value, k.van, k.tot, (m) => { balk.firstChild.style.width = `${m.n ? Math.round(100 * m.i / m.n) : 0}%`; status.textContent = m.tekst ? `${klasSel.value}: ${m.tekst}` : `${klasSel.value}: ${m.i} van ${m.n} leerlingen opgehaald`; }, (l) => { loopt = l; }); sluit(); }
        catch (e) {
          if (String(e.message) === "afgebroken") return;
          status.textContent = `Ophalen lukte niet: ${e.message || e}`; status.className = "waarschuw"; balk.hidden = true;
          for (const x of velden) x.disabled = false;
          start.removeAttribute("disabled"); this.componenten();
        }
      }, { hoofd: true });
      this.venster("Klas toevoegen", [
        h("label", { class: "veld" }, ["Klas", klasSel]), h("label", { class: "veld" }, ["Periode", perSel]), eigen, balk, status,
      ], [U.knop("Annuleren", sluit), start], sluit);
      klasSel.focus();
    },
    /* Haalt een klas op en zet hem in het dashboard. lopend: de periode loopt tot nu, dus verversen haalt tot vandaag. */
    /* vorig: de lessen van vorig schooljaar, voor de vergelijking; die komen naast de klas te staan (this.vorig). */
    async haalKlas(klas, van, tot, opVoortgang, opStart = null, { stil = false, vers = true, vol = false, vorig = false } = {}) {
      const lopend = tot.getTime() >= Date.now() - 36e5, wat = vorig ? `${klas}, vorig schooljaar` : klas;
      /* Het ophalen loopt in dit tabblad, met dezelfde aanroepen als Aanwezigheid naar Excel. Stoppen: de eerstvolgende
       * melding van voortgang breekt het af. Het lopende werk staat ook onderin Magisters hoofdmenu (DT.taak). */
      let gestopt = false;
      const l = { stop() { gestopt = true; } };
      opStart && opStart(l);
      const open = () => DT.module("aanwezigdash")?.open(DT);
      DT.taak("aanwezigdash", { titel: "Analytics", tekst: `${wat} ophalen…`, open, stop: l.stop });
      let pakket;
      try {
        pakket = await DT.module("aanwezigdash").haal(DT, { klas, van: van.getTime(), tot: tot.getTime() }, (i, n, tekst) => {
          if (gestopt) throw new Error("afgebroken");
          DT.taak("aanwezigdash", { titel: "Analytics", tekst: tekst ? `${wat}: ${tekst}` : `${wat}: ${i} van ${n} leerlingen opgehaald`, deel: n ? i / n : 0, open, stop: l.stop });
          try { opVoortgang && opVoortgang({ i, n, tekst }); } catch {}
        }, { vers, vol });
      } catch (e) {
        if (gestopt || String(e?.message) === "afgebroken") { DT.taak("aanwezigdash", null); throw new Error("afgebroken"); }
        DT.taak("aanwezigdash", { titel: "Analytics", tekst: `${wat} ophalen lukte niet: ${e?.message || e}`, fout: true, open });
        throw e;
      }
      DT.taak("aanwezigdash", null);
      if (vorig) { this.vorig.set(klas, pakket); return; }
      pakket.lopend = lopend; pakket.tot_gevraagd = tot.getTime();
      /* Bij verversen blijft de status van de studenten (langdurig ziek, gaat stoppen) staan. */
      const oud = this.pakketten.get(klas);
      if (oud && oud.status) pakket.status = Object.fromEntries(Object.entries(oud.status).filter(([id]) => pakket.studenten.some((s) => String(s.id) === id)));
      await this.zetKlas(pakket);
      if (!stil) DT.toast(`${klas}: ${pakket.studenten.length} leerlingen opgehaald`, "ok");
    },
    async ververs(klas) {
      const oud = this.pakketten.get(klas); if (!oud) return;
      const status = h("p", { role: "status", "aria-live": "polite", text: `${klas}: verbinden met Magister…` }), balk = h("div", { class: "balk" }, h("i"));
      let loopt = null;
      const sluit = () => { loopt && loopt.stop(); this.sluitVenster(); };
      this.venster(`${klas} verversen`, [balk, status], [U.knop("Annuleren", sluit)], sluit);
      try {
        await this.haalKlas(klas, new Date(oud.van), oud.lopend === false ? new Date(oud.tot_gevraagd || oud.tot) : new Date(),
          (m) => { balk.firstChild.style.width = `${m.n ? Math.round(100 * m.i / m.n) : 0}%`; status.textContent = m.tekst ? `${klas}: ${m.tekst}` : `${klas}: ${m.i} van ${m.n} leerlingen opgehaald`; }, (l) => { loopt = l; });
        sluit();
      } catch (e) { if (String(e.message) !== "afgebroken") { status.textContent = `Verversen lukte niet: ${e.message || e}`; status.className = "waarschuw"; } }
    },

    toelichting() {
      const D = C.DREMPELS;
      $("toelichtingLijst").replaceChildren(...[
        "De gegevens komen uit Magister met dezelfde aanroepen als Aanwezigheid naar Excel: per leerling de registraties en het rooster. Per klas wordt nagerekend dat de lesmomenten optellen tot het overzicht per leerling; klopt dat niet, dan staat er bovenaan een waarschuwing.",
        `Klaslessen zijn lesmomenten met minstens ${C.KLASLES_MIN} ingeroosterde studenten van die klas (in een kleine klas: minstens de helft, en nooit minder dan ${C.GROEP_MIN}). Losse lessen van een enkele student bij een andere groep tellen op klasniveau niet mee.`,
        "Lessen op afspraak (zoals SLB-gesprekken en Recovery; in te stellen in het venster van Aanwezigheid naar Excel) tellen niet mee. Vrijgestelde studenten tellen niet mee, ook niet als gemist. Vervallen lessen tellen niet mee; ze staan alleen als grijs blok in het Weekrooster.",
        "Aanwezig % = aanwezig (inclusief te laat) gedeeld door de lessen die meetellen, opgeteld over studenten en lessen. Bij meerdere klassen wegen grotere klassen dus zwaarder. Een les zonder registratie telt als aanwezig, net als in het overzicht per leerling.",
        "\"Vakken en docenten\" telt alleen gewone vakken met één docent; projectweken, intro en excursies staan wel in het overzicht per week.",
        "Eerste en laatste lesweken = de eerste en laatste drie weken van de selectie (na de introductieweek). Bij een korte selectie, zoals één periode, worden het er minder; de kaarten tonen welke weken.",
        `Op klasniveau worden groepjes van minder dan ${C.GROEP_MIN} studenten niet getoond: de cel blijft leeg (gearceerd).`,
        "Tabblad Studenten: per student tellen alle eigen lessen die doorgingen, niet op afspraak waren en waarvoor de student niet was vrijgesteld, ook lessen bij een andere groep. Het percentage van een student kan daardoor iets afwijken van zijn aandeel in het klascijfer.",
        `Signaleringen per student: afglijden (laatste ${D.trendWeken} weken minstens ${D.afglijdenPt} procentpunt lager dan de eerste ${D.trendWeken} lesweken), dagdeel overslaan (in minstens ${D.dagdeelWeken} weken; middag = lessen vanaf ${D.middagVanaf}), ziek na aanwezigheid (minstens ${D.ziekNaKeer} keer in de laatste ${D.ziekNaWeken} weken), vak vermijden (minstens ${D.vakPt} procentpunt vaker gemist dan de andere vakken, bij minstens ${D.vakLessen} lessen), vaak te laat (minstens ${Math.round(D.teLaatAandeel * 100)}% van de bijgewoonde lessen in de laatste ${D.teLaatWeken} weken), veel ongeoorloofd verzuim (${D.ongeoorloofdUren} uur of meer in ${D.ongeoorloofdWeken} aaneengesloten weken, geteld over alle lessen) en herstel (laatste ${D.trendWeken} weken minstens ${D.herstelPt} procentpunt hoger dan de ${D.trendWeken} weken daarvoor). De drempels staan bovenaan dashboard/calc.js.`,
        "Status per student (tabblad Studenten, in het detail): een student die je op langdurig ziek of gaat stoppen zet, telt niet mee in de cijfers op klasniveau (Overzicht, Signaleringen, Klassen, Vakken en docenten, Vak per klas, Samenhang, Weekrooster en de export op klasniveau). Op het tabblad Studenten blijft hij staan, met zijn eigen cijfers. De status geldt voor de hele periode, blijft staan bij verversen en wordt alleen bewaard als \"Lokaal bewaren\" aan staat.",
        `Vergelijken met vorig schooljaar: Magister geeft van een eerder schooljaar niet meer wie er toen in een klas zat, wel de lessen van een student die er nu nog is. "Vorig schooljaar" zijn daarom de lessen die de studenten van nu toen hadden: dezelfde groep, een jaar eerder. Eerstejaars en wie later instroomde hebben toen geen lessen, en wie de school verliet ontbreekt. Een les telt mee als minstens ${C.GROEP_MIN} van de studenten van de klas erbij waren. Vergeleken worden dezelfde lesweken (de eerste week met lessen naast de eerste, enzovoort), niet dezelfde kalenderweken: het schooljaar begint niet elk jaar in dezelfde week. Een week met minder dan een kwart van de lessen van een gewone week telt niet als lesweek.`,
        "De extensie kent de leeftijd van studenten niet: bij veel ongeoorloofd verzuim controleer je zelf of de student kwalificatieplichtig is.",
      ].map((t) => h("li", { text: t })));
    },
  };
  return Dash;
})();
