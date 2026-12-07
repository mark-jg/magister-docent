/* Tabblad Overzicht: kerncijfers, aanwezigheid per week en de redenen van afwezigheid. */
(() => {
  "use strict";
  const C = DashCalc, U = DashUI, h = U.h;

  function kaart(titel, groot, onder, cls = "") {
    return h("dna-card", { class: "kpi" }, [h("div", { class: "muted", text: titel }), h("div", { class: "big " + cls, text: groot }), h("div", { class: "muted", text: onder })]);
  }

  function lijnen(sec, weken, D) {
    const { chart, legenda } = U.grafiek(sec, { titel: "Aanwezigheid per week", label: `Lijngrafiek van de aanwezigheid per week, ${weken.length} weken, van ${C.pct(weken[0].pct)} in ${weken[0].week} tot ${C.pct(weken[weken.length - 1].pct)} in ${weken[weken.length - 1].week}.`,
      uitleg: "Klik op een week om de lesperiode van die week te kiezen. Open rondjes zijn de introductieweek of een projectweek." });
    legenda.append(U.staal("var(--c0)", "Aanwezig"), U.staal("", "80%", "streep"));
    chart.style.position = "relative";
    const H = 260, { svg, x, W, m } = U.kader(chart, weken, H), y = d3.scaleLinear([0, 1], [H - m.b, m.t]), T = U.tip(chart);
    U.yAs(svg, y, m, W);
    svg.append("line").attr("x1", m.l).attr("x2", W - m.r).attr("y1", y(0.8)).attr("y2", y(0.8)).style("stroke", "var(--ref)").attr("stroke-dasharray", "4 3");
    const ok = weken.filter((w) => w.pct != null && !C.klein(w));
    svg.append("path").datum(ok).attr("fill", "none").style("stroke", "var(--c0)").attr("stroke-width", 2).attr("d", d3.line((w) => x(w.maandag), (w) => y(w.pct)));
    svg.selectAll("circle.p").data(ok).join("circle").attr("class", "p").attr("cx", (w) => x(w.maandag)).attr("cy", (w) => y(w.pct)).attr("r", 4)
      .style("fill", (w) => (w.soort === "lesweek" ? "var(--c0)" : "var(--kaart)")).style("stroke", "var(--c0)").attr("stroke-width", 1.5).style("cursor", "pointer")
      .on("mousemove", (e, w) => T.toon(e, [[`${w.week} (${C.dagDatum(w.maandag)})`, ""], ["Aanwezig", C.pct(w.pct)], ["Ziek", C.pct(w.ziek_pct)], ["Ongeoorloofd", C.pct(w.ongeo_pct)], ["Lesmomenten", w.lesmomenten], ["Soort", w.soort]]))
      .on("mouseleave", () => T.weg()).on("click", (e, w) => { if (w.periode) DtAnalytics.kiesLesperiode(DT, w.periode); });
  }

  function redenen(sec, weken) {
    const R = [["ziek_pct", "Ziek", "var(--c1)"], ["ongeo_pct", "Ongeoorloofd", "var(--bad)"], ["overig_pct", "Geoorloofd of uitgestuurd", "var(--c3)"]];
    const { chart, legenda } = U.grafiek(sec, { titel: "Waarom studenten er niet waren", label: "Gestapeld staafdiagram per week: aandeel ziek, ongeoorloofd afwezig en geoorloofd afwezig of uitgestuurd.",
      uitleg: "Aandeel van de lessen dat gemist is, per reden." });
    R.forEach(([, n, k]) => legenda.append(U.staal(k, n)));
    chart.style.position = "relative";
    const ok = weken.filter((w) => w.telt_mee > 0 && !C.klein(w));
    const H = 220, { svg, x, W, m } = U.kader(chart, weken, H), top = Math.max(0.1, d3.max(ok, (w) => w.ziek_pct + w.ongeo_pct + w.overig_pct) || 0);
    const y = d3.scaleLinear([0, top], [H - m.b, m.t]).nice(), T = U.tip(chart), bw = Math.max(4, Math.min(26, (W - m.l - m.r) / weken.length - 4));
    U.yAs(svg, y, m, W, 4);
    ok.forEach((w) => {
      let basis = 0;
      R.forEach(([veld, , kleur]) => { const v = w[veld] || 0; svg.append("rect").attr("x", x(w.maandag) - bw / 2).attr("width", bw).attr("y", y(basis + v)).attr("height", Math.max(0, y(basis) - y(basis + v))).style("fill", kleur); basis += v; });
      svg.append("rect").attr("x", x(w.maandag) - bw / 2).attr("width", bw).attr("y", m.t).attr("height", H - m.b - m.t).attr("fill", "transparent")
        .on("mousemove", (e) => T.toon(e, [[w.week, ""], ...R.map(([veld, n]) => [n, C.pct(w[veld])])])).on("mouseleave", () => T.weg());
    });
  }

  /* Te laat, ziek en de soorten afwezigheid elk als eigen lijn: zo zie je per soort of het oploopt of afneemt. */
  const SOORTEN = [["te_laat", "te_laat_pct", "Te laat", "var(--c5)"], ["ziek", "ziek_pct", "Ziek", "var(--c1)"], ["ongeoorloofd", "ongeo_pct", "Ongeoorloofd", "var(--bad)"],
    ["geoorloofd", "geo_pct", "Geoorloofd", "var(--c4)"], ["uitgestuurd", "uit_pct", "Uitgestuurd", "var(--c7)"]];
  const pct1 = (v) => (v * 100).toFixed(1).replace(".", ",") + "%";
  /* Het verschil tussen twee aandelen die met één decimaal getoond worden, in tienden van een procentpunt: precies het
   * verschil van de getallen die er staan. */
  const tienden = (a, b) => Math.round(a * 1000) - Math.round(b * 1000), pt1 = (a, b) => (tienden(a, b) ? C.fmtPt(tienden(a, b) / 10) : "0 pt");
  /* Inzoomen op één soort: Magisters eigen redenen (de omschrijving van de code) elk als eigen lijn, met de aantallen
   * in een tabel eronder. De zeven grootste krijgen een lijn, de rest samen één. */
  const KLEUREN = ["var(--c1)", "var(--c5)", "var(--c4)", "var(--c7)", "var(--c6)", "var(--bad)", "var(--c0)"];
  let zoom = "";
  function redenenVan(weken, soort) {
    const tot = new Map();
    for (const w of weken) for (const k in w.redenen || {}) if (k.startsWith(soort + "|")) tot.set(k, (tot.get(k) || 0) + w.redenen[k]);
    return [...tot].map(([k, n]) => ({ k, n, naam: k.slice(soort.length + 1) })).sort((a, b) => b.n - a.n || a.naam.localeCompare(b.naam, "nl"));
  }
  function verloop(sec, weken, D) {
    const hok = h("div", {}); sec.append(hok);
    const teken = () => { hok.replaceChildren(); if (zoom) verloopReden(hok, weken, D, zoom); else verloopSoort(hok, weken); kies(hok, teken); };
    teken();
  }
  /* De knoppen boven de grafiek: alle soorten naast elkaar, of één soort uitgesplitst naar reden. */
  function kies(hok, teken) {
    const rij = h("div", { class: "keuze-groep zoom", role: "group", "aria-label": "Uitsplitsen naar reden" }, [h("span", { class: "muted", text: "Uitsplitsen naar reden:" }),
      ...[["", "Alle soorten"], ...SOORTEN.map(([id, , naam]) => [id, naam])].map(([id, naam]) => {
        const b = h("button", { type: "button", class: "sub", "aria-pressed": String(zoom === id), text: naam });
        b.addEventListener("click", () => { if (zoom !== id) { zoom = id; teken(); } });
        return b;
      })]);
    hok.querySelector(".legend")?.before(rij);
  }
  function verloopReden(hok, weken, D, zoom) {
    const [, , soortNaam] = SOORTEN.find((s) => s[0] === zoom), telt = (w) => w.telt_mee > 0 && !C.klein(w);
    const alle = redenenVan(weken, zoom), top = alle.slice(0, KLEUREN.length), rest = alle.slice(KLEUREN.length);
    const som = C.som(alle, (r) => r.n), lessen = C.som(weken, (w) => w.telt_mee), naam = (r) => r.naam || "Reden niet opgehaald";
    const n = (w, ks) => C.som(ks, (k) => (w.redenen && w.redenen[k]) || 0);
    const reeks = (id, titel, kleur, ks) => ({ id, naam: titel, kleur, waarde: (w) => (telt(w) ? n(w, ks) / w.telt_mee : null), tekst: (w) => `${pct1(n(w, ks) / w.telt_mee)} (${n(w, ks)} van ${w.telt_mee})` });
    const reeksen = [...top.map((r, i) => reeks(r.k, naam(r), KLEUREN[i], [r.k])), ...(rest.length ? [reeks("rest", `Overige redenen (${rest.length})`, "var(--c3)", rest.map((r) => r.k))] : [])];
    if (!reeksen.length) reeksen.push(reeks("geen", soortNaam, "var(--c3)", []));
    U.verloop(hok, weken, { id: "overzicht-" + zoom, titel: `Verloop per reden: ${soortNaam.toLowerCase()}`,
      label: `Lijngrafiek per week met een lijn per reden van ${soortNaam.toLowerCase()} zoals die in Magister is geregistreerd, als aandeel van de lessen. De aantallen staan in de tabel eronder.`,
      uitleg: "De redenen zoals ze in Magister zijn geregistreerd, als aandeel van de lessen per week. Klik op een reden om die lijn aan of uit te zetten.",
      kop: (w) => `${w.week} (${C.dagDatum(w.maandag)})`, reeksen });
    const kaart = hok.querySelector(".kaart");
    if (!alle.length) { kaart.append(h("p", { class: "muted", text: `Geen registraties ${soortNaam.toLowerCase()} in deze periode.` })); return null; }
    const tabel = h("div", { class: "redenen" });
    kaart.append(tabel);
    U.lijst(tabel, [["Reden"], ["Aantal", 1], [`Deel van ${soortNaam.toLowerCase()}`, 1], ["Deel van de lessen", 1]], alle, (tr, r) => {
      tr.insertCell().textContent = naam(r); U.num(tr, r.n); U.num(tr, som ? pct1(r.n / som) : ""); U.num(tr, lessen ? pct1(r.n / lessen) : "");
    });
    /* Lessen die vóór deze uitbreiding zijn bewaard hebben nog geen reden; de laatste weken vullen zich vanzelf. */
    const zonder = alle.find((r) => !r.naam);
    if (zonder) {
      const b = h("button", { type: "button", class: "sub", text: "Redenen ophalen" });
      b.addEventListener("click", () => { b.disabled = true; D.redenenOphalen(); });
      kaart.append(h("p", { class: "muted geen-print" }, [`Van ${zonder.n} registratie${zonder.n === 1 ? "" : "s"} is de reden nog niet opgehaald (lessen die eerder zijn bewaard). De laatste weken vullen zich vanzelf aan; voor de hele periode haal je de klassen van dit niveau één keer opnieuw op. `, b]));
    }
    const eerste = alle.find((r) => r.naam);
    return eerste ? { naam: eerste.naam, deel: eerste.n / som } : null;
  }
  /* Voor Analyse maken: de kaart van één soort, met een titel en een kernzin over de grootste reden. */
  Dash.redenKaart = (hok, soort) => {
    const weken = Dash.calc.weken(); if (!weken.length) return null;
    const top = verloopReden(hok, weken, Dash, soort), naam = SOORTEN.find((s) => s[0] === soort)[2].toLowerCase();
    return { titel: `Redenen: ${naam}`, kern: top && top.naam && top.deel < 0.995 ? `"${top.naam}" is de meest geregistreerde reden van ${naam}: ${pct1(top.deel)} van die registraties.` : "" };
  };
  function verloopSoort(sec, weken) {
    const telt = (w) => w.telt_mee > 0 && !C.klein(w);
    U.verloop(sec, weken, { id: "overzicht", titel: "Verloop per soort: te laat, ziek en afwezig",
      label: "Lijngrafiek per week met een lijn voor te laat, ziek, ongeoorloofd afwezig, geoorloofd afwezig en uitgestuurd, als aandeel van de lessen. De cijfers staan ook in de tabel onderaan.",
      uitleg: "Aandeel van de lessen per week. Klik op een soort om die lijn aan of uit te zetten; de schaal past zich aan. Te laat telt als aanwezig.",
      kop: (w) => `${w.week} (${C.dagDatum(w.maandag)})`,
      reeksen: SOORTEN.map(([veld, p, naam, kleur]) => ({ id: veld, naam, kleur, waarde: (w) => (telt(w) ? w[p] : null), tekst: (w) => `${pct1(w[p])} (${w[veld]} van ${w.telt_mee})` })) });
  }

  /* Twee periodes naast elkaar: de gekozen periode, de periode waarmee vergeleken wordt en het verschil. Bij vorig
   * schooljaar zijn het dezelfde lesweken (D.calc.vorig), en komt er een grafiek per lesweek bij. */
  const klein1 = (t) => t.charAt(0).toLowerCase() + t.slice(1), meerv = (n, een, meer) => `${n} ${n === 1 ? een : meer}`;
  const wk = (maandag) => "week " + DtAanwezig.isoWeek(new Date(maandag + "T12:00:00")).w;
  const totaal = (ws) => { const t = C.som(ws, (w) => w.telt_mee), d = (f) => (t ? C.som(ws, (w) => w[f] || 0) / t : null); return { t, aanwezig: d("aanwezig"), ongeoorloofd: d("ongeoorloofd"), ziek: d("ziek"), te_laat: d("te_laat"), lesmomenten: C.som(ws, (w) => w.lesmomenten) }; };
  function vergelijk(sec, weken, D) {
    const vp = D.vergPer; if (!vp) return;
    const v = D.calc.verg(), jaar = vp.key === DtAnalytics.VORIGJAAR, lj = v ? v.vorig : null;
    if (!v && !jaar) return;
    /* Vorig schooljaar: alleen de lesweken die er toen ook waren, zodat beide kolommen over dezelfde lesweken gaan. */
    const nu = lj ? weken.filter((w) => lj.paren.some((x) => x.nu === w.maandag)) : weken;
    const a = totaal(nu), b = v ? totaal(v.weken) : { t: 0 };
    const lijf = U.blok(sec, { titel: `Vergelijking: ${D.perNaam} en ${klein1(vp.naam)}`, uitleg: jaar || b.t ? "" : "In de periode waarmee je vergelijkt zijn geen lessen opgehaald." });
    if (jaar) lijf.append(...vorigTekst(D, lj, b));
    if (!b.t) return;
    U.lijst(lijf, [[""], [D.perNaam, 1], [vp.naam, 1], ["Verschil", 1]], [["Aanwezig", "aanwezig", 1], ["Ongeoorloofd afwezig", "ongeoorloofd", -1], ["Ziek", "ziek", -1], ["Te laat", "te_laat", -1]], (tr, [naam, f, goed]) => {
      /* Vorig schooljaar: te laat is een klein getal, dus één decimaal; het verschil is dat van de getallen die er staan. */
      const fijn = lj ? pct1 : C.pct, d = a[f] == null || b[f] == null ? null : a[f] - b[f];
      tr.insertCell().textContent = naam; U.num(tr, a[f] == null ? "—" : fijn(a[f])); U.num(tr, b[f] == null ? "—" : fijn(b[f]));
      U.num(tr, lj && d != null ? pt1(a[f], b[f]) : d != null && Math.abs(d) < 0.005 ? "0 pt" : C.pt(d), d == null || Math.abs(d) < 0.005 ? "" : d * goed > 0 ? "up" : "down");
    }).createTFoot().appendChild(h("tr", {}, [h("td", { class: "muted", text: "Lesmomenten" }), h("td", { class: "num muted", text: String(a.lesmomenten) }), h("td", { class: "num muted", text: String(b.lesmomenten) }), h("td")]));
    if (lj && lj.paren.length > 1) perLesweek(sec, weken, v);
  }
  /* De regels boven de vergelijking met vorig schooljaar: welke weken naast elkaar staan, over wie het gaat, en wat er
   * nog niet is opgehaald. */
  function vorigTekst(D, lj, b) {
    const st = D.vorigStand(), uit = [], p = (...k) => uit.push(h("p", { class: "muted" }, k));
    const knop = (t) => h("button", { type: "button", class: "tekstknop geen-print", text: t, onclick: () => D.vorigOphalen() });
    if (lj && b.t) {
      const e = lj.paren[0], l = lj.paren[lj.paren.length - 1], een = e === l;
      p(`Dezelfde lesweken naast elkaar: ${een ? `lesweek ${e.nr} (${wk(e.nu)})` : `lesweek ${e.nr} t/m ${l.nr} (${wk(e.nu)} t/m ${wk(l.nu).replace("week ", "")})`} naast ${een ? wk(e.toen) : `${wk(e.toen)} t/m ${wk(l.toen).replace("week ", "")}`} van vorig schooljaar. `
        + `Vorig schooljaar zijn de lessen die de studenten van nu toen hadden: ${lj.met} van de ${meerv(lj.studenten, "student", "studenten")} had${lj.met === 1 ? "" : "den"} toen lessen in Magister.`);
    } else if (lj) {
      p(lj.met ? "De studenten van nu hadden in deze lesweken van vorig schooljaar geen klaslessen in Magister."
        : `Geen van de ${meerv(lj.studenten, "student", "studenten")} had vorig schooljaar lessen in Magister. Eerstejaars hebben geen vorig schooljaar om mee te vergelijken.`);
    }
    if (st.mist.length) {
      const n = meerv(st.mist.length, "klas", "klassen");
      if (st.vragen || D._stop) p(`Van ${n} zijn de lessen van vorig schooljaar nog niet opgehaald. `, knop("Vorig schooljaar ophalen"));
      else p(`De lessen van vorig schooljaar worden opgehaald voor ${n}. De eerste keer duurt dat ongeveer een seconde per student; daarna staan ze in de opslag van de extensie.`);
    }
    if (st.geen.length) p(`Vorig schooljaar ophalen lukte niet voor ${st.geen.join(", ")}. `, knop("Opnieuw proberen"));
    return uit;
  }
  /* Per lesweek twee lijnen: dit schooljaar en dezelfde lesweek van vorig schooljaar. Je kiest wat je vergelijkt. */
  const MATEN = [...SOORTEN.map(([id, veld, naam]) => [id, veld, naam]), ["aanwezig", "pct", "Aanwezig"]];
  let maat = "te_laat";
  function perLesweek(sec, weken, v) {
    const hok = h("div", {}); sec.append(hok);
    const nu = new Map(weken.map((w) => [w.maandag, w])), toen = new Map(v.weken.map((w) => [w.maandag, w]));
    const rijen = v.vorig.paren.map((x) => ({ maandag: String(x.nr), week: "wk " + x.nr, nr: x.nr, paar: x, a: nu.get(x.nu), b: toen.get(x.toen) }));
    const teken = () => {
      hok.replaceChildren();
      const [id, veld, naam] = MATEN.find((m) => m[0] === maat) || MATEN[0], laag = naam.toLowerCase();
      const waarde = (w) => (w && w.telt_mee > 0 && !C.klein(w) ? w[veld] : null), tekst = (w) => (waarde(w) == null ? "—" : `${pct1(w[veld])} (${id === "aanwezig" ? w.aanwezig : w[id]} van ${w.telt_mee})`);
      const { chart, legenda } = U.grafiek(hok, { titel: `Vergelijking per lesweek: ${laag}`,
        label: `Lijngrafiek per lesweek met twee lijnen: ${laag} in dit schooljaar en in dezelfde lesweek van vorig schooljaar, als aandeel van de lessen.`,
        uitleg: "Lesweek 1 is de eerste week met lessen van het schooljaar. Het aandeel van de lessen, per lesweek; te laat telt als aanwezig." });
      legenda.before(h("div", { class: "keuze-groep zoom geen-print", role: "group", "aria-label": "Wat vergelijk je" }, [h("span", { class: "muted", text: "Vergelijk:" }),
        ...MATEN.map(([m, , n]) => { const k = h("button", { type: "button", class: "sub", "aria-pressed": String(m === id), text: n }); k.addEventListener("click", () => { if (maat !== m) { maat = m; teken(); } }); return k; })]));
      legenda.append(U.staal("var(--c0)", "Dit schooljaar", "lijn"), U.staal("var(--ref)", "Vorig schooljaar", "lijn"));
      chart.style.position = "relative";
      const H = 240, { svg, x, W, m } = U.kader(chart, rijen, H), T = U.tip(chart);
      const hoogste = d3.max(rijen, (r) => Math.max(waarde(r.a) ?? 0, waarde(r.b) ?? 0)) || 0;
      const y = id === "aanwezig" ? d3.scaleLinear([0, 1], [H - m.b, m.t]) : d3.scaleLinear([0, Math.max(0.05, hoogste)], [H - m.b, m.t]).nice();
      U.yAs(svg, y, m, W, 4);
      const lijn = (kant, kleur, streep) => {
        const pts = rijen.filter((r) => waarde(r[kant]) != null);
        svg.append("path").datum(pts).attr("fill", "none").style("stroke", kleur).attr("stroke-width", 2).attr("stroke-linejoin", "round").attr("stroke-dasharray", streep).attr("d", d3.line((r) => x(r.maandag), (r) => y(waarde(r[kant]))));
        svg.append("g").selectAll("circle").data(pts).join("circle").attr("cx", (r) => x(r.maandag)).attr("cy", (r) => y(waarde(r[kant]))).attr("r", 3).style("fill", kleur);
      };
      lijn("b", "var(--ref)", "5 3"); lijn("a", "var(--c0)", null);
      const bw = (W - m.l - m.r) / Math.max(1, rijen.length);
      rijen.forEach((r) => svg.append("rect").attr("x", x(r.maandag) - bw / 2).attr("width", bw).attr("y", m.t).attr("height", H - m.b - m.t).attr("fill", "transparent")
        .on("mousemove", (e) => T.toon(e, [[`Lesweek ${r.nr}`, ""], [`Dit schooljaar, ${wk(r.paar.nu)}`, tekst(r.a)], [`Vorig schooljaar, ${wk(r.paar.toen)}`, tekst(r.b)]])).on("mouseleave", () => T.weg()));
      /* Dezelfde cijfers als tabel, voor wie de grafiek niet kan lezen of de getallen wil overnemen. */
      const det = h("details", {}, h("summary", { text: "Cijfers per lesweek als tabel" }));
      U.lijst(det, [["Lesweek"], ["Dit schooljaar"], [naam, 1], ["Vorig schooljaar"], [naam, 1], ["Verschil", 1]], rijen, (tr, r) => {
        const va = waarde(r.a), vb = waarde(r.b);
        tr.insertCell().textContent = String(r.nr); tr.insertCell().textContent = `${wk(r.paar.nu)} (${C.dagDatum(r.paar.nu)})`; U.num(tr, va == null ? "—" : pct1(va));
        tr.insertCell().textContent = `${wk(r.paar.toen)} (${C.dagDatum(r.paar.toen)})`; U.num(tr, vb == null ? "—" : pct1(vb)); U.num(tr, va == null || vb == null ? "—" : pt1(va, vb));
      });
      hok.querySelector(".kaart").append(det);
    };
    teken();
  }

  Dash.view({ id: "overzicht", titel: "Overzicht", teken(sec, D) {
    const weken = D.calc.weken(), k = D.calc.kpi();
    if (!k) return U.leegte(sec, "Geen klaslessen in deze selectie. Kies een ruimere selectie of voeg een klas toe.");
    sec.appendChild(h("div", { class: "kpis" }, [
      kaart("Aanwezig, hele selectie", C.pct(k.totaal_pct), `${k.lesmomenten} lesmomenten`),
      kaart("Eerste lesweken", C.pct(k.begin_pct), k.begin_weken || "—"),
      kaart("Laatste weken", C.pct(k.eind_pct), k.eind_weken || "—"),
      kaart("Verschil", C.pt(k.delta), "laatste weken t.o.v. eerste lesweken", k.delta == null ? "" : k.delta < -0.05 ? "down" : k.delta > 0.05 ? "up" : ""),
      kaart("Ongeoorloofd afwezig", C.pct(k.eind_ongeo), `laatste weken; eerst ${C.pct(k.begin_ongeo)}`),
      kaart("Ziek", C.pct(k.eind_ziek), `laatste weken; eerst ${C.pct(k.begin_ziek)}`),
    ]));
    vergelijk(sec, weken, D);
    lijnen(sec, weken, D);
    redenen(sec, weken);
    verloop(sec, weken, D);
    const det = h("details", {}, h("summary", { text: "Cijfers per week als tabel" }));
    U.lijst(det, [["Week"], ["Periode"], ["Soort"], ["Aanwezig", 1], ["Te laat", 1], ["Ziek", 1], ["Ongeoorloofd", 1], ["Geoorloofd", 1], ["Uitgestuurd", 1], ["Lesmomenten", 1]], weken, (tr, w) => {
      const kl = C.klein(w);
      tr.insertCell().textContent = `${w.week} (${C.dagDatum(w.maandag)})`; tr.insertCell().textContent = w.periode; tr.insertCell().textContent = w.soort;
      U.num(tr, kl ? "" : C.pct(w.pct)).title = kl ? U.KLEIN : ""; ["te_laat_pct", "ziek_pct", "ongeo_pct", "geo_pct", "uit_pct"].forEach((v) => U.num(tr, kl ? "" : pct1(w[v]))); U.num(tr, w.lesmomenten);
    });
    sec.appendChild(det);
  } });
})();
