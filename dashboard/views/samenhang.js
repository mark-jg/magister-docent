/* Tabblad Samenhang: hoe vakken zich tot elkaar verhouden. Vier blikken: de eigen trend van een vak, wat er
 * gebeurt bij de overgang naar de volgende les, vakken die op klasniveau samen op en neer gaan, en (per student)
 * vakken die op dezelfde dag samen gemist worden. */
(() => {
  "use strict";
  const C = DashCalc, U = DashUI, h = U.h;
  const pt1 = (v) => C.fmtPt(v);
  const kleur = (td, v, grens) => { td.className += v <= -grens ? " down" : v >= grens ? " up" : ""; return td; };
  const naam = (rij) => { const [vak, docent] = C.splitRij(rij); return [vak, docent]; };

  function trendGrafiek(sec, et, D) {
    const rijen = et.slice(0, 8).concat(et.length > 16 ? et.slice(-8) : et.slice(8));
    const { chart } = U.grafiek(sec, { titel: "Eigen trend per vak", label: `Staafdiagram van de eigen trend van ${rijen.length} vakken, in procentpunt per week ten opzichte van de klas. Sterkste daling: ${rijen[0].rij}, ${pt1(rijen[0].helling_pt)} per week.`,
      uitleg: "Stijgt of daalt de opkomst bij dit vak sneller dan bij de andere lessen van dezelfde klas? In procentpunt per week; links is sneller leeglopen." });
    chart.style.position = "relative";
    const W = Math.max(280, chart.clientWidth), rh = 22, m = { l: Math.min(230, W * 0.45), r: 44, t: 6, b: 22 }, H = m.t + m.b + rijen.length * rh, T = U.tip(chart);
    const svg = d3.select(chart).append("svg").attr("width", W).attr("height", H).attr("viewBox", `0 0 ${W} ${H}`);
    const top = Math.max(1, d3.max(rijen, (r) => Math.abs(r.helling_pt))), x = d3.scaleLinear([-top, top], [m.l, W - m.r]).nice();
    svg.append("g").attr("transform", `translate(0,${H - m.b})`).call(d3.axisBottom(x).ticks(5)).call((g) => g.select(".domain").remove()).call((g) => g.selectAll("line").attr("y2", -(H - m.b - m.t)).style("stroke", "var(--raster)"));
    svg.append("line").attr("x1", x(0)).attr("x2", x(0)).attr("y1", m.t).attr("y2", H - m.b).style("stroke", "var(--as)");
    rijen.forEach((r, i) => {
      const y = m.t + i * rh, dim = !C.inSel(r.rij, D.p);
      const g = svg.append("g").attr("opacity", dim ? 0.3 : 1).style("cursor", "pointer").on("click", () => D.zet({ vak: r.vak, docent: r.docent.includes(", ") ? "" : r.docent }))
        .on("mousemove", (e) => T.toon(e, [[r.rij, ""], ["Eigen trend", pt1(r.helling_pt) + " per week"], ["Gemiddeld t.o.v. de klas", pt1(r.niveau_pt)], ["Weken", r.weken], ["Lessen", r.lessen], ["Klassen", r.klassen]])).on("mouseleave", () => T.weg());
      g.append("rect").attr("x", 0).attr("y", y).attr("width", W).attr("height", rh).attr("fill", "transparent");
      g.append("text").attr("x", m.l - 8).attr("y", y + rh / 2).attr("dy", "0.35em").attr("text-anchor", "end").attr("font-size", 11).style("fill", "var(--dt-fg)").text(r.rij.length > 34 ? r.rij.slice(0, 33) + "…" : r.rij);
      g.append("rect").attr("x", Math.min(x(0), x(r.helling_pt))).attr("width", Math.abs(x(r.helling_pt) - x(0))).attr("y", y + 4).attr("height", rh - 8).attr("rx", 2).style("fill", r.helling_pt < 0 ? "var(--bad)" : "var(--ok)");
      g.append("text").attr("x", r.helling_pt < 0 ? x(r.helling_pt) - 4 : x(r.helling_pt) + 4).attr("y", y + rh / 2).attr("dy", "0.35em").attr("text-anchor", r.helling_pt < 0 ? "end" : "start").attr("font-size", 10).style("fill", "var(--dt-muted)").text(pt1(r.helling_pt));
    });
  }

  Dash.view({ id: "samenhang", titel: "Samenhang", teken(sec, D) {
    const groot = (r) => r.gem_lln == null || r.gem_lln >= C.GROEP_MIN;
    const et = D.calc.eigentrend().filter(groot), ov = D.calc.overgangen().filter((r) => r.keer >= 3 && groot(r)), dp = D.calc.dagparen(), sg = D.calc.samenGemist();
    sec.appendChild(h("p", { class: "muted", text: "Deze blikken kijken naar de hele klas en vergelijken elk vak met de andere lessen van dezelfde klas in dezelfde week. De filters Vak en Docent lichten rijen uit, maar halen niets weg: anders valt er niets te vergelijken." }));
    if (!et.length && !ov.length && !dp.length && !sg.length) return U.leegte(sec, "Te weinig lessen in deze selectie om samenhang te berekenen (minstens vier weken nodig).");

    if (et.length) trendGrafiek(sec, et, D);

    sec.appendChild(h("h3", { text: "Overgangen: van de ene les naar de volgende" }));
    sec.appendChild(h("p", { class: "muted", text: "Zitten er bij de volgende les meer of minder studenten dan bij de les ervoor? \"Gecorrigeerd\" haalt eraf wat er op die tijdstippen altijd gebeurt (later op de dag is het vaak leger), zodat het verschil bij dit vak overblijft." }));
    if (!ov.length) U.leegte(sec, "Geen aansluitende lessen die minstens drie keer voorkwamen.");
    else U.lijst(sec, [["Van"], ["Naar"], ["Wanneer"], ["Keer", 1], ["Verschil", 1], ["Gecorrigeerd", 1]], ov, (tr, r) => {
      if (!(C.inSel(r.van, D.p) || C.inSel(r.naar, D.p))) tr.style.opacity = 0.4;
      U.twee(tr.insertCell(), ...naam(r.van)); U.twee(tr.insertCell(), ...naam(r.naar)); U.twee(tr.insertCell(), r.tijd, r.klassen);
      U.num(tr, r.keer); U.num(tr, pt1(r.verschil_pt)); kleur(U.num(tr, pt1(r.gecorrigeerd_pt)), r.gecorrigeerd_pt, 5);
    });

    sec.appendChild(h("h3", { text: "Samen op en neer (klas)" }));
    sec.appendChild(h("p", { class: "muted", text: "Klasbenadering: is op dagen dat het ene vak slechter bezocht wordt dan normaal, het andere dat ook? 1 = altijd samen, 0 = geen verband. Dit zegt iets over de klas als geheel, niet over wie er wegblijft." }));
    if (!dp.length) U.leegte(sec, "Geen paren van vakken die minstens vijf dagen samen op het rooster stonden.");
    else U.lijst(sec, [["Vak"], ["Vak"], ["Dagen", 1], ["Direct na elkaar"], ["Samenhang", 1]], dp.slice(0, 25), (tr, r) => {
      if (!(C.inSel(r.a, D.p) || C.inSel(r.b, D.p))) tr.style.opacity = 0.4;
      U.twee(tr.insertCell(), ...naam(r.a)); U.twee(tr.insertCell(), ...naam(r.b)); U.num(tr, r.dagen); tr.insertCell().textContent = r.aansluitend;
      U.num(tr, r.samenhang.toFixed(2).replace(".", ","), r.samenhang >= 0.75 ? "down" : "");
    });

    sec.appendChild(h("h3", { text: "Samen gemist (per student)" }));
    sec.appendChild(h("p", { class: "muted", text: `Per student geteld: wie het eerste vak mist, mist die op dezelfde dag ook het tweede, en vaker dan diezelfde studenten dat tweede vak gewoonlijk missen? Dit kijkt naar dezelfde personen en is daarmee scherper dan de klasbenadering hierboven. Alleen paren met minstens ${C.DREMPELS.samenDagen} keer en minstens ${C.GROEP_MIN} studenten; er staan geen namen in.` }));
    if (!sg.length) U.leegte(sec, "Geen paren van vakken die vaak genoeg samen gemist zijn.");
    else U.lijst(sec, [["Wie dit vak mist…"], ["…mist ook"], ["Keer", 1], ["Studenten", 1], ["Ook gemist", 1], ["Gewoonlijk", 1], ["Verschil", 1]], sg.slice(0, 25), (tr, r) => {
      if (!(C.inSel(r.a, D.p) || C.inSel(r.b, D.p))) tr.style.opacity = 0.4;
      U.twee(tr.insertCell(), ...naam(r.a)); U.twee(tr.insertCell(), ...naam(r.b)); U.num(tr, r.dagen); U.num(tr, r.studenten); U.num(tr, C.pct(r.kans)); U.num(tr, C.pct(r.verwacht));
      U.num(tr, pt1(r.verschil_pt), r.verschil_pt >= 20 ? "down" : "");
    });
  } });
})();
