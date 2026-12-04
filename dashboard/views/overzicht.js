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
  function verloop(sec, weken) {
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
    verloop(sec, weken);
    const det = h("details", {}, h("summary", { text: "Cijfers per week als tabel" }));
    U.lijst(det, [["Week"], ["Periode"], ["Soort"], ["Aanwezig", 1], ["Te laat", 1], ["Ziek", 1], ["Ongeoorloofd", 1], ["Geoorloofd", 1], ["Uitgestuurd", 1], ["Lesmomenten", 1]], weken, (tr, w) => {
      const kl = C.klein(w);
      tr.insertCell().textContent = `${w.week} (${C.dagDatum(w.maandag)})`; tr.insertCell().textContent = w.periode; tr.insertCell().textContent = w.soort;
      U.num(tr, kl ? "" : C.pct(w.pct)).title = kl ? U.KLEIN : ""; ["te_laat_pct", "ziek_pct", "ongeo_pct", "geo_pct", "uit_pct"].forEach((v) => U.num(tr, kl ? "" : pct1(w[v]))); U.num(tr, w.lesmomenten);
    });
    sec.appendChild(det);
  } });
})();
