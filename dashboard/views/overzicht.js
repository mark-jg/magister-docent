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

  /* Twee periodes naast elkaar: de gekozen periode, de periode waarmee vergeleken wordt en het verschil. */
  function vergelijk(sec, weken, D) {
    const v = D.calc.verg(); if (!v) return;
    const tot = (ws) => { const t = C.som(ws, (w) => w.telt_mee), d = (f) => (t ? C.som(ws, (w) => w[f] || 0) / t : null); return { t, aanwezig: d("aanwezig"), ongeoorloofd: d("ongeoorloofd"), ziek: d("ziek"), te_laat: d("te_laat"), lesmomenten: C.som(ws, (w) => w.lesmomenten) }; };
    const a = tot(weken), b = tot(v.weken);
    const lijf = U.blok(sec, { titel: `Vergelijking: ${D.perNaam} en ${v.naam.charAt(0).toLowerCase() + v.naam.slice(1)}`, uitleg: b.t ? "" : "In de periode waarmee je vergelijkt zijn geen lessen opgehaald." });
    if (!b.t) return;
    U.lijst(lijf, [[""], [D.perNaam, 1], [v.naam, 1], ["Verschil", 1]], [["Aanwezig", "aanwezig", 1], ["Ongeoorloofd afwezig", "ongeoorloofd", -1], ["Ziek", "ziek", -1], ["Te laat", "te_laat", -1]], (tr, [naam, f, goed]) => {
      const d = a[f] == null || b[f] == null ? null : a[f] - b[f];
      tr.insertCell().textContent = naam; U.num(tr, C.pct(a[f])); U.num(tr, C.pct(b[f]));
      U.num(tr, d != null && Math.abs(d) < 0.005 ? "0 pt" : C.pt(d), d == null || Math.abs(d) < 0.005 ? "" : d * goed > 0 ? "up" : "down");
    }).createTFoot().appendChild(h("tr", {}, [h("td", { class: "muted", text: "Lesmomenten" }), h("td", { class: "num muted", text: String(a.lesmomenten) }), h("td", { class: "num muted", text: String(b.lesmomenten) }), h("td")]));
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
