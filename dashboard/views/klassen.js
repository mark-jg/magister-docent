/* Tabblad Klassen: per klas de aanwezigheid per week. */
(() => {
  "use strict";
  const C = DashCalc, U = DashUI, h = U.h;

  Dash.view({ id: "klassen", titel: "Klassen", teken(sec, D) {
    const kw = D.calc.klasweek(), tot = D.calc.klastotaal();
    if (!kw.length) return U.leegte(sec, "Geen klaslessen in deze selectie.");
    const weken = U.wekenVan(kw), vg = D.calc.verg();
    const wrap = h("div", { class: "heat-wrap" });
    U.blok(sec, { titel: "Aanwezigheid per klas en week", uitleg: "Klik op een klas om erop te filteren. Trend: laatste drie weken min de eerste drie lesweken." }).appendChild(wrap);
    U.heat(wrap, tot.map((t) => ({ naam: t.klas, sub: t.studenten ? `${t.studenten} studenten` : "", pct: t.pct, trend: t.trend, klein: C.klein(t), extra: [C.pct(t.ongeo_pct), ...(vg ? [C.pct(vg.klassen.get(t.klas)?.pct), C.pt(vg.klassen.get(t.klas)?.pct == null || t.pct == null ? null : t.pct - vg.klassen.get(t.klas).pct)] : [])],
      perWeek: new Map(kw.filter((r) => r.klas === t.klas).map((r) => [r.maandag, r])), kies: () => D.zet({ klas: D.p.klas === t.klas ? "" : t.klas }) })),
    weken, { label: "Klas", extra: ["Ongeoorloofd", ...(vg ? [vg.naam, "Verschil"] : [])], klikTip: "Filter op deze klas" });

    const toon = tot.filter((t) => !C.klein(t));
    if (!toon.length || weken.length < 2) return;
    const { chart, legenda } = U.grafiek(sec, { titel: "Verloop per klas", label: `Lijngrafiek van de aanwezigheid per week voor ${toon.length} klas${toon.length === 1 ? "" : "sen"}: ${toon.map((t) => `${t.klas} ${C.pct(t.pct)}`).join(", ")}.` });
    chart.style.position = "relative";
    const H = 260, { svg, x, W, m } = U.kader(chart, weken, H), y = d3.scaleLinear([0, 1], [H - m.b, m.t]), T = U.tip(chart);
    U.yAs(svg, y, m, W);
    toon.forEach((t, i) => {
      const kleur = `var(--c${i % 8})`, pts = kw.filter((r) => r.klas === t.klas && r.pct != null && !C.klein(r)), dim = D.p.klas && D.p.klas !== t.klas;
      legenda.append(U.staal(kleur, t.klas));
      svg.append("path").datum(pts).attr("fill", "none").style("stroke", kleur).attr("stroke-width", 2).attr("opacity", dim ? 0.25 : 1).attr("d", d3.line((r) => x(r.maandag), (r) => y(r.pct)));
      svg.selectAll(null).data(pts).join("circle").attr("cx", (r) => x(r.maandag)).attr("cy", (r) => y(r.pct)).attr("r", 3.5).style("fill", kleur).attr("opacity", dim ? 0.25 : 1).style("cursor", "pointer")
        .on("mousemove", (e, r) => T.toon(e, [[`${t.klas} · ${r.week}`, ""], ["Aanwezig", C.pct(r.pct)], ["Ongeoorloofd", C.pct(r.ongeoorloofd / r.telt_mee)], ["Lesmomenten", r.lesmomenten]]))
        .on("mouseleave", () => T.weg()).on("click", () => D.zet({ klas: t.klas }));
    });
  } });
})();
