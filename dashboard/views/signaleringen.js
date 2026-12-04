/* Tabblad Signaleringen: wat opvalt op klas- en vakniveau (de regels van het eerdere dashboard), en hoeveel
 * studenten een eigen signalering hebben. Namen staan hier niet: die staan op het tabblad Studenten. */
(() => {
  "use strict";
  const C = DashCalc, U = DashUI, h = U.h;
  const SOORT = { ongeoorloofd: "Veel ongeoorloofd verzuim", afglijden: "Afglijden", dagdeel: "Dagdeel overslaan", ziekna: "Ziek na aanwezigheid", vak: "Vak vermijden", telaat: "Vaak te laat", herstel: "Herstel" };
  const ERNST = { ongeoorloofd: "hoog", afglijden: "midden", dagdeel: "midden", ziekna: "midden", vak: "midden", telaat: "midden", herstel: "positief" };

  /* Een kleine lijngrafiek bij een signalering: aanwezig % per week voor één of twee reeksen
   * ([{ naam, kleur, streep, pts: [{ maandag, pct }] }]), op de weken van de selectie. */
  function mini(reeksen, weken) {
    const W = 460, H = 112, m = { l: 34, r: 8, t: 6, b: 18 };
    const svg = d3.create("svg").attr("viewBox", `0 0 ${W} ${H}`).attr("class", "sig-graf").attr("role", "img")
      .attr("aria-label", `Aanwezig per week: ${reeksen.map((r) => r.naam).join(" en ")}`);
    const x = d3.scalePoint(weken.map((w) => w.maandag), [m.l, W - m.r]), y = d3.scaleLinear([0, 1], [H - m.b, m.t]);
    const tekst = (t, px, py, anker) => svg.append("text").attr("x", px).attr("y", py).attr("text-anchor", anker).style("font-size", "10px").style("fill", "var(--dt-muted)").text(t);
    for (const v of [0, 0.5, 1]) { svg.append("line").attr("x1", m.l).attr("x2", W - m.r).attr("y1", y(v)).attr("y2", y(v)).style("stroke", "var(--raster)"); tekst(`${v * 100}%`, m.l - 5, y(v) + 3, "end"); }
    svg.append("line").attr("x1", m.l).attr("x2", W - m.r).attr("y1", y(0.8)).attr("y2", y(0.8)).style("stroke", "var(--ref)").attr("stroke-dasharray", "3 3");
    if (weken.length) { tekst(weken[0].week, m.l, H - 4, "start"); if (weken.length > 1) tekst(weken[weken.length - 1].week, W - m.r, H - 4, "end"); }
    for (const r of reeksen) {
      const pts = r.pts.filter((w) => w.pct != null && x(w.maandag) != null);
      svg.append("path").datum(pts).attr("fill", "none").style("stroke", r.kleur).attr("stroke-width", r.streep ? 1.2 : 1.8).attr("stroke-dasharray", r.streep ? "4 3" : null).attr("d", d3.line((w) => x(w.maandag), (w) => y(w.pct)));
      if (!r.streep) svg.selectAll(null).data(pts).join("circle").attr("cx", (w) => x(w.maandag)).attr("cy", (w) => y(w.pct)).attr("r", 2).style("fill", r.kleur);
    }
    return h("figure", { class: "sig-fig" }, [svg.node(),
      h("figcaption", {}, [...reeksen.map((r) => h("span", { class: "sig-leg" }, [h("i", { style: `background:${r.kleur}` }), r.naam])), h("span", { class: "sig-leg" }, [h("i", { class: "norm" }), "80%"])])]);
  }
  /* Wat er bij een signalering te zien en te openen is: de reeksen voor de grafiek en het tabblad met de juiste
   * instellingen. De klas staat in de titel (vóór de dubbele punt); de vakken in `betrokken`. */
  function achter(r, D) {
    const weken = D.calc.weken(), alles = { naam: "alle lessen in de selectie", kleur: "var(--c3)", streep: true, pts: weken };
    if (r.soort === "klas") {
      const klas = r.titel.slice(0, r.titel.indexOf(":"));
      return { weken, reeksen: [{ naam: klas, kleur: "var(--c0)", pts: D.calc.klasweek().filter((w) => w.klas === klas) }, alles],
        links: [[`Open ${klas} in Overzicht`, () => { D.zet({ klas }); D.toon("overzicht"); }]] };
    }
    const rw = D.calc.rijweek(), [a, b] = r.betrokken.split("|"), reeks = (rij, kleur) => ({ naam: rij, kleur, pts: rw.filter((w) => w.rij === rij) });
    const kies = (rij) => { const [vak, docent] = C.splitRij(rij); return { vak, docent: docent && !docent.includes(", ") ? docent : "" }; };
    if (!b) return { weken, reeksen: [reeks(a, "var(--c0)"), alles],
      links: [["Open bij Vakken en docenten", () => { D.zet(kies(a)); D.toon("vakken"); }], [`Filter op ${kies(a).vak}`, () => D.zet(kies(a))]] };
    return { weken, reeksen: [reeks(a, "var(--c0)"), reeks(b, "var(--c5)")],
      links: [["Open bij Samenhang", () => { D.zet({ vak: kies(a).vak, docent: "" }); D.toon("samenhang"); }], [`Filter op ${kies(a).vak}`, () => D.zet({ vak: kies(a).vak, docent: "" })]] };
  }

  Dash.view({ id: "signaleringen", titel: "Signaleringen", SOORT, teken(sec, D) {
    const sig = C.signalenInSelectie(D.calc.signalen(), D.p);
    const links = h("div", { class: "sig-kol" }), rechts = h("div", { class: "sig-kol" });
    sec.appendChild(h("div", { class: "sig-grid" }, [links, rechts]));

    /* Links: klassen en vakken. Eén regel per signalering; de uitleg klapt open. Bovenaan kies je de ernst. */
    const kies = D._sigErnst && sig.some((r) => r.ernst === D._sigErnst) ? D._sigErnst : "", open = !!D._sigOpen || !!D._print;
    const toon = sig.filter((r) => !kies || r.ernst === kies);
    links.appendChild(h("div", { class: "sig-kop" }, [h("h3", { text: "Klassen en vakken" }),
      sig.length ? h("div", { class: "sig-kies geen-print", role: "group", "aria-label": "Ernst" }, [["", "Alles"], ["hoog"], ["midden"], ["positief"]].map(([e, naam]) => {
        const n = e ? sig.filter((r) => r.ernst === e).length : sig.length;
        return !n ? null : h("button", { type: "button", class: "sub klein " + e, text: `${naam || C.ERNST[e]} ${n}`, "aria-pressed": String(kies === e), onclick: () => { D._sigErnst = e; D.tekenTab(); } });
      })) : null,
      sig.length ? h("button", { type: "button", class: "tekstknop geen-print", text: open ? "Uitleg inklappen" : "Alle uitleg tonen", onclick: () => { D._sigOpen = !open; D.tekenTab(); } }) : null]));
    if (!sig.length) U.leegte(links, "Geen signaleringen op klas- of vakniveau in deze selectie. Daarvoor zijn minstens zes lesweken nodig.");
    const groepen = [["Klassen", toon.filter((r) => r.soort === "klas")], ["Vakken en lessen", toon.filter((r) => r.soort !== "klas")]].filter(([, rs]) => rs.length);
    for (const [naam, rs] of groepen) {
      if (groepen.length > 1) links.appendChild(h("p", { class: "sig-groep", text: `${naam} (${rs.length})` }));
      links.appendChild(h("div", { class: "signalen" }, rs.map((r) => {
        /* De grafiek en de knoppen worden pas getekend als de regel opengaat. */
        const meer = h("div", { class: "sig-meer" });
        const vul = () => {
          if (meer.childNodes.length) return;
          const x = achter(r, D);
          meer.append(mini(x.reeksen, x.weken), h("div", { class: "sig-acties geen-print" }, x.links.map(([tekst, fn], i) => U.knop(tekst, fn, { klein: true, stil: i > 0 }))));
          D.componenten();
        };
        const d = h("details", { class: "sig " + r.ernst, ...(open ? { open: "" } : {}), ontoggle: (e) => { if (e.target.open) vul(); } }, [
          h("summary", {}, [h("span", { class: "merk " + r.ernst, text: C.ERNST[r.ernst] }), h("b", { text: r.titel })]), h("p", { text: r.tekst }), meer]);
        if (open) vul();
        return d;
      })));
    }
    if (sig.length) links.appendChild(h("p", { class: "muted", text: "Klik op een regel voor de uitleg, het verloop per week en de link naar het tabblad erbij. Een signalering is een aanleiding om te kijken, geen oordeel: er kan een goede reden zijn." }));

    /* Rechts: hoeveel studenten een eigen signalering hebben. Wie langdurig ziek is of gaat stoppen telt niet mee. */
    const uit = new Set(D.D.studenten.filter((s) => s.status).map((s) => s.sid));
    rechts.appendChild(h("div", { class: "sig-kop" }, h("h3", { text: "Studenten" })));
    const n = new Map(), alle = [...D.calc.perStudent()].filter(([sid]) => !uit.has(sid)).map(([, v]) => v);
    for (const s of alle) for (const soort of new Set(s.signalen.map((x) => x.soort))) n.set(soort, (n.get(soort) || 0) + 1);
    const rijen = Object.keys(SOORT).filter((k) => n.get(k));
    if (!rijen.length) return U.leegte(rechts, "Geen signaleringen per student in deze selectie.");
    U.lijst(rechts, [["Signalering"], ["Studenten", 1], [""]], rijen, (tr, k) => {
      tr.insertCell().append(h("span", { class: "merk " + ERNST[k], text: C.ERNST[ERNST[k]] }), " " + SOORT[k]);
      U.num(tr, n.get(k) < C.GROEP_MIN ? `< ${C.GROEP_MIN}` : `${n.get(k)}`);
      tr.insertCell().appendChild(h("button", { type: "button", class: "tekstknop geen-print", text: "Bekijk", title: "Toont deze studenten op het tabblad Studenten", "aria-label": `${SOORT[k]}: bekijk bij Studenten`, onclick: () => { D.studentSoort = k; D.toon("studenten"); } }));
    });
    rechts.appendChild(h("p", { class: "muted", text: `Van ${alle.length} studenten in deze selectie. Wie het zijn, staat op het tabblad Studenten; aantallen onder de ${C.GROEP_MIN} worden niet precies genoemd.${uit.size ? " Studenten met de status langdurig ziek of gaat stoppen tellen niet mee." : ""}` }));
  } });
})();
