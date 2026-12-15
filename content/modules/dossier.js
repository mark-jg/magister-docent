/* Dossier-export: logboek en verzuim van studenten naar een zip-bestand op je eigen computer (een offline back-up).
 *
 * Voor één student (knop "Dossier-export" in Begeleiding › Logboek, of de zijkolom terwijl een leerlingkaart open staat),
 * voor een hele klas (zijkolom › Acties › Dossier-export: kies de klas) of voor de aangevinkte leerlingen in het
 * leerlingenoverzicht (knop "Dossier-export" boven de lijst).
 *
 * Per student:
 *   logboek   alle logboekitems die jij mag zien, met wie het plaatste en wanneer, de inhoud, de formuliervelden,
 *             de geschiedenis (wie wat wanneer wijzigde) en desgewenst wie het mag zien. Opgehaald zoals Magisters
 *             eigen logboek dat doet: /api/leerlingen/{id} → links.lvs → links.logboeken?begin&einde (per
 *             schooljaar) → per item links.self, links.type (het formulier), links.geschiedenis, links.toegangen.
 *   verzuim   per schooljaar dezelfde telling als het tabblad Inzicht (vzBron en vzStats in aanwezig-kern.js), per
 *             vak en per maand, en alle lessen met hun registraties.
 * Het zip-bestand bevat een overzicht over alle studenten en per student een map met een leesbaar dossier (HTML),
 * een Excel-bestand en de ruwe gegevens (dossier-kern.js maakt de bestanden).
 *
 * Alles via je eigen Magister-sessie; er wordt alleen gelezen en er gaat niets naar buiten. */
DT.register({
  id: "dossier",
  _dlg: null,
  _stop: null,
  _knop: null,

  init(DT) {
    if (/\/op-leerlingen\//.test(location.pathname)) this._stop = DT.observe(() => this.knopOverzicht(DT), { debounce: 400, poll: 1500 });
    else if (/^\/magister-lvs\//.test(location.pathname)) this._stop = DT.observe(() => this.knopLogboek(DT), { debounce: 300, poll: 1500 });
  },
  destroy() {
    this._stop && this._stop(); this._stop = null;
    this._dlg?.remove(); this._dlg = null;
    this._knop?.remove(); this._knop = null;
    document.getElementById("dt-ds-knop")?.remove();
  },

  ICOON: `<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M2.5 4.5h11v2.2h-11zM3.6 6.7v6.3h8.8V6.7M6.5 9.3h3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,

  css() {
    if (document.getElementById("dt-ds-style")) return;
    const st = document.createElement("style"); st.id = "dt-ds-style";
    st.textContent = `
      .dt-llx.dt-ds { background: #1B3A5C; }
      .dt-llx + .dt-llx { margin-left: 8px; }
      .dt-ds-knop { display: inline-flex; align-items: center; gap: 6px; margin-right: 8px; height: 32px; padding: 0 14px; border: 1px solid var(--sl-color-border-primary-plain, #056dc2);
        border-radius: var(--sl-size-borderRadius-default, 4px); background: #fff; color: var(--sl-color-text-primary-plain, #056dc2); font: 600 14px/1 "Open Sans", system-ui, sans-serif; cursor: pointer; }
      .dt-ds-knop:hover { background: var(--sl-color-palette-blue-100, #ddeffe); }
      .dt-ds-let { margin: 0; padding: 8px 10px; border-radius: 10px; background: color-mix(in srgb, #c2410c 12%, transparent); font: 12px/1.4 var(--dt-font); }
    `;
    document.head.append(st);
  },

  /* ---------- waar je de export start ---------- */
  /* Leerlingenoverzicht (frame /op-leerlingen/): knop boven de lijst, voor de aangevinkte leerlingen. */
  knopOverzicht(DT) {
    const top = document.querySelector("ll-top-bar");
    if (!top) { this._knop?.remove(); this._knop = null; return; }
    if (this._knop && this._knop.isConnected) return;
    const X = DT.module("aanwezigexport");
    X.cssOverzicht(); this.css();
    const b = DT.el("button", { class: "dt-llx dt-ds", type: "button", title: "Logboek en verzuim van de aangevinkte leerlingen als zip-bestand op je computer" });
    b.innerHTML = `${this.ICOON}<span>Dossier-export</span>`;
    b.addEventListener("click", async () => {
      const sel = await X.selectie(), lln = await X.aanvullen(DT, sel);
      if (!lln.length) return DT.toast(sel.zichtbaarAan ? `Er zijn ${sel.zichtbaarAan} leerlingen aangevinkt, maar ze konden niet worden opgezocht. Scroll door de lijst of vink ze opnieuw aan.` : "Vink eerst de leerlingen aan waarvan je het dossier wilt exporteren.", sel.zichtbaarAan ? "err" : "info", 6000);
      if (sel.verwacht > lln.length) DT.toast(`Van ${sel.verwacht - lln.length} aangevinkte leerlingen zijn de gegevens nog niet geladen; scroll door de lijst of vink ze opnieuw aan.`, "info", 6000);
      this.open(DT, { lln, titel: lln.length === 1 ? lln[0].naam : `${lln.length} leerlingen` });
    });
    /* Naast "Aanwezigheid naar Excel" als die er staat, anders vooraan. */
    const buur = top.querySelector(".dt-llx:not(.dt-ds)");
    if (buur) buur.after(b); else top.prepend(b);
    this._knop = b;
  },

  /* Begeleiding › Logboek van een student (frame magister-lvs): knop naast "+ Toevoegen". */
  knopLogboek(DT) {
    const id = (location.hash.match(/^#\/overview\/(\d+)/) || [])[1] || null;
    const bestaand = document.getElementById("dt-ds-knop");
    if (!id) { bestaand?.remove(); return; }
    if (bestaand && bestaand.dataset.id === id) return;
    const toevoegen = [...document.querySelectorAll("dna-button")].find((b) => /Toevoegen/.test(b.textContent));
    if (!toevoegen) return;
    bestaand?.remove();
    this.css();
    const b = DT.el("button", { type: "button", id: "dt-ds-knop", class: "dt-ds-knop", "data-id": id, title: "Logboek en verzuim van deze student als zip-bestand op je computer" });
    b.innerHTML = `${this.ICOON}<span>Dossier-export</span>`;
    b.addEventListener("click", async () => {
      const l = await this.leerling(DT, id);
      this.open(DT, { lln: [l], titel: l.naam });
    });
    (toevoegen.closest("dna-overlay-trigger") || toevoegen).before(b);   // Toevoegen zit in een menu-trigger met shadow root
  },

  /* Eén student op nummer: { id, naam, achternaam, stam, klas }. Lukt het opzoeken niet, dan zonder naam. */
  async leerling(DT, id) {
    const r = await DT.api(`/api/leerlingen/${encodeURIComponent(id)}`, { full: true, timeout: 10000 }), p = r.status === 200 && r.json ? r.json : {};
    return { id, naam: DtAanwezig.naam(p) || `Student ${id}`, achternaam: p.achternaam || "", stam: String(p.stamnummer ?? p.code ?? ""), klas: p.stamklas?.code ?? DtDossier.naamVan(p.stamklas) };
  },

  /* De student van de leerlingkaart die open staat, gezien vanuit dit venster en zijn frames; anders null. */
  studentInBeeld() {
    const adressen = [location.href];
    try { for (let i = 0; i < window.frames.length; i++) { try { adressen.push(window.frames[i].location.href); } catch {} } } catch {}
    for (let a of adressen) {
      /* Magister zet het adres van het binnenste scherm dubbel gecodeerd in het eigen adres (?innerUrl=…). */
      for (let i = 0; i < 2; i++) { try { a = decodeURIComponent(a); } catch { break; } }
      const m = /\/leerling(?:en)?\/(\d+)(?:[/?#]|$)/.exec(a) || /magister-lvs\/#\/overview\/(\d+)/.exec(a);
      if (m) return m[1];
    }
    return null;
  },

  /* ---------- het venster ---------- */
  instellingen(DT) {
    const s = DT.settings?.dossier || {}, d = (globalThis.DT_DEFAULTS || {}).dossier || {};
    const b = (k) => (typeof s[k] === "boolean" ? s[k] : d[k] !== false);
    return { periode: s.periode === "jaar" ? "jaar" : "alles", logboek: b("logboek"), verzuim: b("verzuim"), geschiedenis: b("geschiedenis"), toegang: typeof s.toegang === "boolean" ? s.toegang : false };
  },

  /* bron: { lln, titel } voor een vaste lijst (selectie of één student). Zonder bron kies je in het venster een
   * klas, of de student van de leerlingkaart die open staat. */
  async open(DT, bron = null) {
    if (this._dlg) return;
    this.css();
    const inst = this.instellingen(DT);
    const dlg = DT.el("div", { class: "dt-xk", role: "dialog", "aria-modal": "true", "aria-label": "Dossier-export" });
    const wie = DT.el("select", { class: "dt-input" }, [DT.el("option", { value: "", text: "Klassen ophalen…" })]);
    wie.disabled = true;
    const periode = DT.el("select", { class: "dt-input" }, [
      DT.el("option", { value: "alles", text: "Hele inschrijving (alle schooljaren)" }),
      DT.el("option", { value: "jaar", text: "Alleen dit schooljaar" }),
    ]);
    periode.value = inst.periode;
    const vink = (id, aan) => { const i = DT.el("input", { type: "checkbox", id }); i.checked = aan; return i; };
    const vLog = vink("dt-ds-log", inst.logboek), vVz = vink("dt-ds-vz", inst.verzuim), vGes = vink("dt-ds-ges", inst.geschiedenis), vToe = vink("dt-ds-toe", inst.toegang);
    const vakje = (i, tekst) => DT.el("label", { class: "dt-xk-check", for: i.id }, [i, DT.el("span", { text: tekst })]);
    const gekozen = () => ({ periode: periode.value === "jaar" ? "jaar" : "alles", logboek: vLog.checked, verzuim: vVz.checked, geschiedenis: vGes.checked, toegang: vToe.checked });
    const sub = DT.el("p", { class: "dt-xk-sub", text: bron ? `${bron.lln.length === 1 ? "1 student" : `${bron.lln.length} studenten`}${bron.titel && bron.lln.length === 1 ? ` · ${bron.titel}` : ""}` : "Kies een klas of de student die open staat." });
    const status = DT.el("div", { class: "dt-xk-status", "aria-live": "polite" });
    const balk = DT.el("div", { class: "dt-xk-bar" }, DT.el("i"));
    const start = DT.el("button", { class: "dt-btn dt-btn-primary", text: "Exporteren" });
    const stop = DT.el("button", { class: "dt-btn", text: "Annuleren" });
    const velden = [wie, periode, vLog, vVz, vGes, vToe];
    const bij = () => { vGes.disabled = vToe.disabled = !vLog.checked; start.disabled = (!vLog.checked && !vVz.checked) || (!bron && !wie.value); };
    for (const i of velden) i.addEventListener("change", () => { bij(); DT.saveSettings({ dossier: gekozen() }); });
    let afbreken = false, bezig = false;
    const sluit = () => { afbreken = true; dlg.remove(); this._dlg = null; document.removeEventListener("keydown", esc, true); };
    const esc = (e) => { if (e.key === "Escape") { e.stopPropagation(); sluit(); } };
    stop.addEventListener("click", sluit);
    dlg.addEventListener("click", (e) => { if (e.target === dlg && !bezig) sluit(); });
    document.addEventListener("keydown", esc, true);

    start.addEventListener("click", async () => {
      if (bezig) return;
      bezig = true; start.disabled = true; for (const i of velden) i.disabled = true;
      const opnieuw = () => { bezig = false; for (const i of velden) i.disabled = false; if (!bron && wie.options.length < 2) wie.disabled = true; bij(); };
      try {
        let res = bron;
        if (!res) {
          status.textContent = "Studenten ophalen…";
          res = await this.kies(DT, wie.value);
          if (res.fout) { status.textContent = res.fout; return opnieuw(); }
        }
        const uit = await this.maak(DT, res, gekozen(), (i, n, tekst) => {
          if (afbreken) throw new Error("afgebroken");
          balk.firstChild.style.width = `${Math.round(100 * i / n)}%`;
          status.textContent = tekst;
        }, () => !afbreken);
        sluit();
        if (uit) DT.toast(uit.metFouten ? `Dossier-export gedownload. Bij ${uit.metFouten} ${uit.metFouten === 1 ? "student" : "studenten"} kon niet alles worden opgehaald; zie Overzicht.xlsx, kolom "Niet opgehaald".` : `Dossiers van ${uit.aantal} ${uit.aantal === 1 ? "student" : "studenten"} gedownload`, uit.metFouten ? "err" : "ok", uit.metFouten ? 12000 : 5000);
      } catch (e) {
        if (String(e?.message) === "afgebroken") return;
        console.warn("[Docent Tools] dossier-export", e);
        status.textContent = `Er ging iets mis: ${e?.message || e}`;
        opnieuw();
      }
    });

    dlg.append(DT.el("div", { class: "dt-xk-card" }, [
      DT.el("h2", { text: "Dossier-export" }),
      sub,
      bron ? null : DT.el("label", { class: "dt-xk-field" }, [DT.el("span", { text: "Van wie" }), wie]),
      DT.el("label", { class: "dt-xk-field" }, [DT.el("span", { text: "Periode" }), periode]),
      vakje(vLog, "Logboek: alle items met inhoud, velden en wie het plaatste"),
      vakje(vGes, "Geschiedenis per logboekitem: wie wat wanneer wijzigde"),
      vakje(vToe, "Toegang per logboekitem: welke rollen het mogen zien"),
      vakje(vVz, "Verzuim: per schooljaar, per vak en alle lessen met registraties"),
      DT.el("p", { class: "dt-xk-hint", text: "Je krijgt één zip-bestand met een overzicht en per student een leesbaar dossier, een Excel-bestand en de ruwe gegevens. Per logboekitem worden de details apart opgehaald; reken op een halve tot een hele minuut per student." }),
      DT.el("p", { class: "dt-ds-let", text: "Het bestand bevat vertrouwelijke begeleidingsgegevens. Bewaar het op een plek die alleen jij kunt openen." }),
      balk, status,
      DT.el("div", { class: "dt-row dt-xk-knoppen" }, [stop, start]),
    ]));
    document.body.append(dlg); this._dlg = dlg; bij();
    (bron ? periode : wie).focus();
    if (!bron) this.vulKeuze(DT, wie).then(() => { if (this._dlg === dlg && !bezig) { bij(); wie.focus(); } });
  },

  /* De keuzelijst "Van wie": de student van de leerlingkaart die open staat, en daaronder je klassen. */
  async vulKeuze(DT, wie) {
    const id = this.studentInBeeld();
    const [l, kl] = await Promise.all([id ? this.leerling(DT, id).catch(() => null) : null, DtAanwezig.klassen(DT).catch(() => ({ klassen: [], status: 0 }))]);
    const opties = [];
    if (l) opties.push(DT.el("option", { value: `s:${l.id}`, text: `Deze student: ${l.naam}` }));
    for (const k of kl.klassen) opties.push(DT.el("option", { value: `k:${k.naam}`, text: `Klas ${k.naam}${k.aantal ? ` (${k.aantal})` : ""}` }));
    if (!opties.length) { wie.replaceChildren(DT.el("option", { value: "", text: kl.status && kl.status !== 200 ? `Klassen ophalen lukte niet (Magister antwoordde ${kl.status})` : "Geen klassen gevonden" })); return; }
    if (!l) opties.unshift(DT.el("option", { value: "", text: "Kies een klas…" }));
    wie.replaceChildren(...opties); wie.disabled = false;
  },

  /* De studenten bij een keuze uit de lijst: { lln, titel } of { fout }. */
  async kies(DT, keuze) {
    if (keuze.startsWith("s:")) { const l = await this.leerling(DT, keuze.slice(2)); return { lln: [l], titel: l.naam }; }
    const klas = keuze.slice(2), z = await DtAanwezig.zoekKlas(DT, klas);
    if (!z.items) return { fout: `De studenten van ${klas} ophalen lukte niet (Magister antwoordde ${z.status}).` };
    const lln = z.items.map((x) => DtAanwezig.leerling(x, klas)).filter((x) => x.id != null).sort((a, b) => a.achternaam.localeCompare(b.achternaam, "nl") || a.naam.localeCompare(b.naam, "nl"));
    return lln.length ? { lln, titel: `klas ${klas}` } : { fout: `In ${klas} zijn geen studenten gevonden.` };
  },

  /* ---------- ophalen ---------- */
  /* Eén logboekitem met alles erbij: { item, formulier, geschiedenis, toegangen, leerlingen, bestanden }.
   * vormen: de formulieren die al zijn opgehaald (per adres), gedeeld door alle studenten van deze export. */
  async item(DT, lijstItem, o, api, vormen, fout) {
    const goed = (r) => r && r.status === 200 && r.json && typeof r.json === "object";
    const link = (x, k) => (typeof x?.links?.[k]?.href === "string" ? x.links[k].href : null);
    let item = lijstItem;
    const zelf = link(lijstItem, "self");
    if (zelf) {
      const r = await api(zelf);
      if (goed(r) && !Array.isArray(r.json)) item = Object.assign({}, lijstItem, r.json);
      else fout(`Logboekitem "${lijstItem.omschrijving || lijstItem.id}": details`, r);
    }
    const uit = { item, formulier: null, geschiedenis: null, toegangen: null, leerlingen: null, bestanden: {} };
    const type = link(item, "type");
    if (type) {
      if (!vormen.has(type)) vormen.set(type, api(type).then((r) => (goed(r) ? r.json : null)));
      uit.formulier = await vormen.get(type);
    }
    const los = async (k, naar, wat) => {
      const href = link(item, k); if (!href) return;
      const r = await api(href), rijen = DT.lijst(r);
      if (rijen) uit[naar] = rijen; else fout(`Logboekitem "${item.omschrijving || item.id}": ${wat}`, r);
    };
    if (o.geschiedenis) await los("geschiedenis", "geschiedenis", "geschiedenis");
    if (o.toegang) await los("toegangen", "toegangen", "toegang");
    await los("leerlingen", "leerlingen", "andere studenten");
    /* Bijlagen: de waarde van een bestandsveld verwijst naar de gegevens van het bestand (naam, grootte). */
    for (const v of Object.values(item.waarden && typeof item.waarden === "object" ? item.waarden : {})) {
      const href = v?.links?.self?.href; if (typeof href !== "string") continue;
      const r = await api(href);
      uit.bestanden[href] = goed(r) ? r.json : { naam: v.omschrijving || v.naam || "bijlage" };
    }
    return uit;
  },

  /* Alles van één student: { d, ruw }. d is wat dossier-kern.js nodig heeft (leerling, items, jaren, aanmeldingen,
   * fouten); ruw is wat Magister teruggaf. leeft(): false als de gebruiker heeft afgebroken. */
  async student(DT, l, o, api, vormen, leeft = () => true) {
    const B = DtDossier, id = encodeURIComponent(l.id), fouten = [];
    const goed = (r) => r && r.status === 200 && r.json && typeof r.json === "object";
    const fout = (wat, r) => fouten.push(`${wat}: ${r && r.status ? (r.status === 403 || r.status === 401 ? "geen toegang" : r.status === 429 ? "Magister kreeg te veel aanvragen" : `Magister antwoordde ${r.status}`) : "geen antwoord"}`);
    const stopAls = () => { if (!leeft()) throw new Error("afgebroken"); };

    const pr = await api(`/api/leerlingen/${id}`), persoon = goed(pr) ? pr.json : null;
    if (!persoon) fout("Gegevens van de student", pr);
    /* Inschrijvingen over alle jaren, zoals Magisters logboek ze opvraagt; lukt dat niet, dan zonder bereik. */
    const amHref = persoon?.links?.aanmeldingen?.href || `/api/leerlingen/${id}/aanmeldingen`;
    let ar = await api(`${amHref}${amHref.includes("?") ? "&" : "?"}begin=1970-01-01T00:00:00.000Z&einde=9998-12-31T23:00:00.000Z`);
    if (!DT.lijst(ar)) ar = await api(amHref);
    const aanmeldingen = DT.lijst(ar) || [];
    const jaren = B.schooljaren(aanmeldingen, o.nu, { alleenNu: o.periode === "jaar" });
    stopAls();

    /* Logboek: de lijst per schooljaar, daarna per item de details. */
    const entries = [];
    if (o.logboek && persoon) {
      const lvs = persoon.links?.lvs?.href, ep = lvs ? await api(lvs) : null, href = ep?.json?.links?.logboeken?.href;
      if (!lvs) fouten.push("Logboek: geen toegang (Magister geeft voor deze student geen logboek)");
      else if (typeof href !== "string") fout("Logboek", ep);
      else {
        const gezien = new Map(), sep = href.includes("?") ? "&" : "?";
        for (const j of jaren) {
          /* Tot en met de eerste dag van het volgende schooljaar (of morgen): een item op de grens valt er niet tussenuit. */
          const einde = j.loopt ? new Date(o.nu.getFullYear(), o.nu.getMonth(), o.nu.getDate() + 1) : new Date(j.van.getFullYear() + 1, 7, 1);
          const r = await api(`${href}${sep}begin=${B.ymd(j.van)}&einde=${B.ymd(einde)}`), rijen = DT.lijst(r);
          stopAls();
          if (!rijen) { if (!j.voorInschrijving) fout(`Logboek ${j.naam}`, r); continue; }
          for (const x of rijen) { const it = x?.logboek || x; if (it && typeof it === "object") gezien.set(it.id != null ? `id:${it.id}` : `n:${gezien.size}`, it); }
        }
        await DtAanwezig.samen([...gezien.values()], async (it) => { entries.push(await this.item(DT, it, o, api, vormen, fout)); }, { n: 3, door: leeft });
        stopAls();
      }
    }

    /* Verzuim: per schooljaar, van nieuw naar oud. Vóór de vroegste inschrijving stopt het bij het eerste lege jaar. */
    const uitJaren = [];
    let terugkom = null;
    if (o.verzuim) {
      for (const j of jaren) {
        const b = await vzBron.haal(l.id, j.van, j.tot, { api, pauze: 150 });
        stopAls();
        if (!b.regs || !b.rooster) { if (j.voorInschrijving) break; fout(`Verzuim ${j.naam}`, { status: b.status.regs !== 200 ? b.status.regs : b.status.rooster }); continue; }
        if (!b.regs.length && !b.rooster.length) { if (j.voorInschrijving) break; continue; }
        uitJaren.push(Object.assign({}, j, { S: vzStats(b.regs, b.rooster, j.van, j.tot), regs: b.regs }));
      }
      const t = await api(`/api/leerlingen/${id}/verantwoordingen/terugkommaatregelen`);
      terugkom = DT.lijst(t);
    }

    const nu = B.ymd(o.nu), loopt = aanmeldingen.filter((a) => (!a.begin || String(a.begin).slice(0, 10) <= nu) && (!a.einde || String(a.einde).slice(0, 10) >= nu));
    const hoofd = loopt.find((a) => a.isHoofdAanmelding) || loopt[0] || aanmeldingen[aanmeldingen.length - 1];
    const leerling = { naam: l.naam || B.persoon(persoon) || `Student ${l.id}`, stam: String(l.stam || persoon?.stamnummer || ""), klas: String(l.klas || persoon?.stamklas?.code || B.naamVan(persoon?.stamklas) || ""), opleiding: B.naamVan(hoofd?.studie) };
    return {
      d: { leerling, items: B.logboek(entries), jaren: uitJaren, aanmeldingen, fouten },
      ruw: { leerling: persoon, aanmeldingen, logboek: entries, verzuim: uitJaren.map((j) => ({ schooljaar: j.naam, van: B.ymd(j.van), tot: B.ymd(j.tot), registraties: j.regs })), terugkommaatregelen: terugkom, nietOpgehaald: fouten },
    };
  },

  /* De hele export: ophalen, de bestanden maken en het zip-bestand downloaden. voortgang(i, n, tekst) gooit een
   * fout als de gebruiker afbreekt; leeft() is dan false, zodat het ophalen meteen stopt. Geeft { aantal, metFouten }. */
  async maak(DT, { lln, titel }, opties, voortgang, leeft = () => true) {
    if (!(await DT.lib("xlsx"))) return null;
    const B = DtDossier, X = DT.module("aanwezigexport"), nu = opties.nu instanceof Date ? opties.nu : new Date(), n = lln.length;
    const kol = { KOP: X.KOP, KB: X.KB, cijfers: (g) => X.cijfers(g) };
    const o = Object.assign({}, opties, { nu });
    let klaar = 0, gestopt = false;
    const door = () => !gestopt && leeft();
    const meld = (tekst) => { try { voortgang(klaar, n, tekst); } catch (e) { gestopt = true; throw e; } };
    const api = (url) => DT.apiRetry(url, { opWachten: () => meld("Even wachten: Magister vraagt om het rustiger aan te doen…") });
    meld("Beginnen…");
    const acc = await DT.api("/api/account", { full: true, timeout: 10000 }), P = acc.json?.Persoon || acc.json?.persoon || {};
    const gemaakt = { op: nu, versie: DT.version || "", door: [P.Roepnaam || P.roepnaam || P.Voorletters || P.voorletters, P.Tussenvoegsel || P.tussenvoegsel, P.Achternaam || P.achternaam].filter(Boolean).join(" ") };
    const werkboek = (bladen) => {
      const wb = XLSX.utils.book_new();
      for (const [naam, rijen, breedtes, filter] of bladen) XLSX.utils.book_append_sheet(wb, X.blad(rijen, breedtes, { filter }), naam.slice(0, 31));
      return new Uint8Array(XLSX.write(wb, { bookType: "xlsx", type: "array", compression: true }));
    };
    const vormen = new Map(), mappen = new Set(), bestanden = [], samen = [];
    await DtAanwezig.samen(lln, async (l) => {
      meld(`Student ${klaar + 1} van ${n}: ${l.naam}`);
      const { d, ruw } = await this.student(DT, l, o, api, vormen, door);
      d.gemaakt = gemaakt;
      const map = B.mapNaam(d.leerling, mappen);
      bestanden.push({ volg: lln.indexOf(l), lijst: [
        { naam: `${map}/Dossier.html`, data: B.html(d, kol) },
        { naam: `${map}/Gegevens.xlsx`, data: werkboek(B.bladenStudent(d, kol)) },
        { naam: `${map}/Ruwe gegevens.json`, data: JSON.stringify(Object.assign({ gemaaktOp: nu.toISOString(), gemaaktMet: `Docent Tools voor Magister ${DT.version || ""}` }, ruw), null, 1) },
      ] });
      samen.push({ volg: lln.indexOf(l), leerling: d.leerling, items: d.items, jaren: d.jaren, fouten: d.fouten });
      klaar++; meld(`Student ${klaar} van ${n}: ${l.naam}`);
    }, { n: 2, door });
    samen.sort((a, b) => a.volg - b.volg); bestanden.sort((a, b) => a.volg - b.volg);
    meld("Zip-bestand maken…");
    const delen = await B.zip([
      { naam: "Lees mij.txt", data: B.LEESMIJ(n, gemaakt) },
      { naam: "Overzicht.xlsx", data: werkboek(B.bladenOverzicht(samen, kol, gemaakt)) },
      ...bestanden.flatMap((b) => b.lijst),
    ], nu);
    meld("Zip-bestand maken…");   // nog één keer: is er intussen afgebroken, dan komt er geen bestand
    DT.download(`${B.bestandsnaam(`Dossiers ${titel || "studenten"} ${B.ymd(nu)}`)}.zip`, new Blob(delen, { type: "application/zip" }));
    return { aantal: n, metFouten: samen.filter((s) => s.fouten.length).length };
  },
});
