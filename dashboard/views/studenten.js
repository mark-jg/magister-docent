/* Tabblad Studenten: het enige tabblad met namen. Een tabel met één rij
 * per student en, na een klik, een paneel met het weekverloop, dag × lesuur, de meest gemiste vakken en de
 * signaleringen van die student.
 * Dit is ook de bespreeklijst voor het teamoverleg (eerder een los venster): de lijst staat standaard van laag naar
 * hoog, je stelt de norm in, filtert op "onder de norm" en ziet per student de plannen van aanpak. Het percentage
 * en "onder de norm" komen uit DtAanwezig (aanwezig-kern.js), zoals op de andere pagina's. */
(() => {
  "use strict";
  const C = DashCalc, U = DashUI, h = U.h;
  const KOL = [["naam", "Student", 0], ["pct", "Aanwezig", 1], ["trend", "Trend", 1], ["ongeoorloofd", "Ongeoorloofd", 1], ["ziek", "Ziek", 1], ["te_laat", "Te laat", 1], ["ziek_na", "Ziek na eerdere aanwezigheid", 1]];
  let sorteer = "pct", richting = 1, zoek = "";

  function weekverloop(ouder, det, niveau = "h3") {
    const wk = det.weken;
    const { chart, legenda } = U.grafiek(ouder, { titel: "Weekverloop", niveau, label: `Staafdiagram per week: aandeel van de lessen waarbij de student aanwezig was, ${wk.length} weken. ${wk.map((w) => `${w.week.replace("wk", "week")} ${C.pct(w.pct)}`).join(", ")}.` });
    legenda.append(U.staal("var(--c0)", "Aanwezig"), U.staal("var(--bad)", "Waarvan ongeoorloofd gemist"), U.staal("", "80%", "streep"));
    chart.style.position = "relative";
    const H = 200, { svg, x, W, m } = U.kader(chart, wk, H), y = d3.scaleLinear([0, 1], [H - m.b, m.t]), T = U.tip(chart), bw = Math.max(4, Math.min(28, (W - m.l - m.r) / wk.length - 4));
    U.yAs(svg, y, m, W, 4);
    svg.append("line").attr("x1", m.l).attr("x2", W - m.r).attr("y1", y(0.8)).attr("y2", y(0.8)).style("stroke", "var(--ref)").attr("stroke-dasharray", "4 3");
    wk.forEach((w) => {
      const o = w.telt_mee ? w.ongeoorloofd / w.telt_mee : 0;
      svg.append("rect").attr("x", x(w.maandag) - bw / 2).attr("width", bw).attr("y", y(w.pct || 0)).attr("height", y(0) - y(w.pct || 0)).attr("rx", 2).style("fill", "var(--c0)");
      if (o) svg.append("rect").attr("x", x(w.maandag) - bw / 2).attr("width", bw).attr("y", y((w.pct || 0) + o)).attr("height", y(0) - y(o)).style("fill", "var(--bad)").attr("opacity", 0.75);
      svg.append("rect").attr("x", x(w.maandag) - bw / 2).attr("width", bw).attr("y", m.t).attr("height", H - m.b - m.t).attr("fill", "transparent")
        .on("mousemove", (e) => T.toon(e, [[w.week.replace("wk", "week"), ""], ["Aanwezig", `${C.pct(w.pct)} (${w.aanwezig} van ${w.telt_mee})`], ["Ongeoorloofd", w.ongeoorloofd], ["Ziek", w.ziek], ["Te laat", w.te_laat]])).on("mouseleave", () => T.weg());
    });
  }

  /* Per week het aantal lessen te laat, ziek en afwezig, elk als eigen lijn. */
  const SOORTEN = [["te_laat", "Te laat", "var(--c5)"], ["ziek", "Ziek", "var(--c1)"], ["ongeoorloofd", "Ongeoorloofd", "var(--bad)"], ["geoorloofd", "Geoorloofd", "var(--c4)"], ["uitgestuurd", "Uitgestuurd", "var(--c7)"]];
  function verloop(ouder, det) {
    U.verloop(ouder, det.weken, { id: "student", titel: "Verloop per soort: te laat, ziek en afwezig", procent: false, H: 200,
      label: `Lijngrafiek per week met het aantal lessen te laat, ziek, ongeoorloofd afwezig, geoorloofd afwezig en uitgestuurd. ${det.weken.map((w) => `${w.week.replace("wk", "week")}: ${SOORTEN.map(([v, n]) => `${w[v]} ${n.toLowerCase()}`).join(", ")}`).join("; ")}.`,
      uitleg: "Aantal lessen per week. Klik op een soort om die lijn aan of uit te zetten.",
      kop: (w) => `${w.week.replace("wk", "week")} (${w.telt_mee} lessen)`,
      reeksen: SOORTEN.map(([veld, naam, kleur]) => ({ id: veld, naam, kleur, waarde: (w) => w[veld], tekst: (w) => `${w[veld]} van ${w.telt_mee}` })) });
  }

  function dagUur(ouder, det) {
    ouder.appendChild(h("h3", { text: "Dag en lesuur: hoe vaak gemist" }));
    const wrap = h("div", { class: "heat-wrap" }), T = U.tip(wrap), t = h("table", { class: "heat" });
    const hr = t.createTHead().insertRow(); hr.appendChild(h("th", { class: "rh", scope: "col", text: "Begint om" }));
    det.dagen.forEach((d) => hr.appendChild(h("th", { scope: "col", text: d })));
    const tb = t.createTBody();
    det.tijden.forEach((tijd) => {
      const tr = tb.insertRow(); tr.appendChild(h("td", { class: "rh", style: "min-width:70px", text: tijd }));
      det.dagen.forEach((d) => {
        const c = det.heat.find((x) => x.dag === d && x.begin === tijd), td = tr.insertCell();
        if (!c) { td.className = "hx"; return; }
        td.className = c.gemist_pct === 0 ? "g0" : c.gemist_pct < 0.25 ? "g1" : c.gemist_pct < 0.5 ? "g2" : c.gemist_pct < 0.75 ? "g3" : "g4";
        td.textContent = `${c.gemist}/${c.lessen}`; td.setAttribute("aria-label", `${C.DAGNAAM[d]} ${tijd}: ${c.gemist} van ${c.lessen} lessen gemist`);
        U.metTip(td, T, () => [[`${C.DAGNAAM[d]} ${tijd}`, ""], ["Gemist", `${c.gemist} van ${c.lessen} (${C.pct(c.gemist_pct)})`], ["Vakken", c.vakken]]);
      });
    });
    wrap.appendChild(t); ouder.appendChild(wrap);
  }

  function vakken(ouder, det, n = 8) {
    ouder.appendChild(h("h3", { text: "Meest gemiste vakken" }));
    const rs = det.vakken.filter((v) => v.gemist > 0).slice(0, n);
    if (!rs.length) return U.leegte(ouder, "Geen lessen gemist in deze selectie.");
    U.lijst(ouder, [["Vak"], ["Gemist", 1], ["Van", 1], [""], ["Ziek", 1], ["Ongeoorloofd", 1], ["Te laat", 1]], rs, (tr, v) => {
      tr.insertCell().textContent = v.vak; U.num(tr, v.gemist); U.num(tr, v.lessen);
      tr.insertCell().append(h("span", { class: "balkje" }, h("i", { style: `width:${Math.round(v.gemist_pct * 100)}%` })), C.pct(v.gemist_pct));
      U.num(tr, v.ziek); U.num(tr, v.ongeoorloofd); U.num(tr, v.te_laat);
    });
  }

  /* Het detail komt meteen in `ouder` te staan: de grafiek erin meet zijn breedte bij het tekenen. */
  function paneel(D, sid, ouder) {
    const ps = D.calc.perStudent().get(sid), st = D.D.studenten.find((s) => s.sid === sid);
    if (!ps || !st) return null;
    const det = C.studentDetail(ps.rijen), t = det.totaal, u = C.ongeoorloofdUren(ps.alle).max;
    const sluit = U.knop("Sluiten", () => { D.student = null; D.tekenTab("studenten"); const r = D.wortel.querySelector(`tr[data-sid="${CSS.escape(sid)}"] button`); r && r.focus(); }, { klein: true, stil: true });
    const el = h("div", { class: "detail" }, [
      h("div", { class: "detail-kop" }, [h("h2", { text: `${D.naam(sid)} · ${st.klas}` }), h("span", { class: "kop-knoppen geen-print" }, [
        U.knop("Gespreksoverzicht (A4)", () => DashExport.gesprek(sid), { klein: true, title: "Eén A4 om bij een gesprek met de student te gebruiken; opent het afdrukvenster" }), sluit])]),
      h("div", { class: "cijfers" }, [["Aanwezig", `${C.pct(t.pct)} (${t.aanwezig} van ${t.lessen} lessen)`], ["Ongeoorloofd", t.ongeoorloofd], ["Ziek", t.ziek], ["Geoorloofd", t.geoorloofd], ["Te laat", t.te_laat], ["Ziek na eerdere aanwezigheid", t.ziek_na],
        ["Meeste uren ongeoorloofd in 4 weken", u ? `${String(Math.round(u.uren * 10) / 10).replace(".", ",")} uur` : "—"]].map(([k, v]) => h("span", {}, [k + ": ", h("b", { text: String(v) })]))),
    ]);
    const kaart = h("div", { class: "kaart", id: "student-detail", role: "region", "aria-label": `Details van ${D.naam(sid)}`, tabindex: "-1" }, el);
    ouder.appendChild(kaart);
    /* Status: langdurig ziek of gaat stoppen. Zo'n student telt niet mee in de cijfers van de klas. */
    const status = h("select", { id: "student-status", "aria-label": `Status van ${D.naam(sid)}`, onchange: () => D.zetStatus(sid, status.value) }, [new Option("Telt mee", ""), ...Object.entries(DashData.STATUS).map(([k, n]) => new Option(n, k))]);
    status.value = st.status || "";
    el.appendChild(h("div", { class: "status-rij geen-print" }, [h("label", {}, ["Status", status]),
      h("span", { class: "muted", text: st.status ? "Telt niet mee in de cijfers van de klas (Overzicht, Klassen, Vakken, Samenhang, Weekrooster en de export op klasniveau). De eigen cijfers hieronder blijven staan." : "Zet een student op langdurig ziek of gaat stoppen om hem niet mee te tellen in de cijfers van de klas." })]));
    if (!st.opgehaald) el.appendChild(h("p", { class: "melding fout", text: "Van deze student waren de gegevens niet op te halen." }));
    el.appendChild(h("h3", { text: "Signaleringen" }));
    if (ps.signalen.length) el.appendChild(h("div", { class: "signalen" }, ps.signalen.map((s) => U.signaal(s))));
    else U.leegte(el, "Geen signaleringen voor deze student in deze selectie.");
    weekverloop(el, det);
    verloop(el, det);
    const twee = h("div", { class: "detail-twee" }), a = h("div"), b = h("div");
    dagUur(a, det); vakken(b, det); twee.append(a, b); el.appendChild(twee);
    return kaart;
  }

  Dash.view({ id: "studenten", titel: "Studenten", weekverloop, teken(sec, D) {
    const alle = D.calc.studenten(), per = D.calc.perStudent();
    if (!alle.length) return U.leegte(sec, "Geen studenten met lessen in deze selectie.");
    const SOORT = D.views.find((v) => v.id === "signaleringen").SOORT, alleWeken = C.uniek(alle.flatMap((s) => s.weken.map((w) => w.maandag))).sort();
    sec.appendChild(h("p", { class: "muted", text: "De bespreeklijst: per student de aanwezigheid, van laag naar hoog, afgezet tegen de norm, met de plannen van aanpak. Per student tellen alle eigen lessen die doorgingen en niet op afspraak waren. Klik op een student voor het detail. Dit tabblad bevat namen en is voor begeleiding: let op bij scherm delen of presenteren." }));
    const norm = D.norm == null ? DtAanwezig.NORM : D.norm;
    /* Het hele percentage zoals de andere pagina's het tonen; daarmee wordt ook bepaald wie onder de norm zit. */
    const heel = (s) => DtAanwezig.pct(s.aanwezig, s.lessen, null), onder = (s) => DtAanwezig.onderNorm(heel(s), norm);

    const zoekIn = h("input", { type: "search", placeholder: "Zoek op naam of klas", "aria-label": "Studenten zoeken", value: zoek });
    const soortSel = h("select", { "aria-label": "Filter op signalering" }, [new Option("Alle studenten", ""), new Option(`Onder de norm (${norm}%)`, "norm"), new Option("Met een plan van aanpak", "pva"), new Option("Met een signalering (Let op of Opvallend)", "*"), new Option("Langdurig ziek of gaat stoppen", "status"), ...Object.entries(SOORT).map(([k, n]) => new Option(n, k))]);
    soortSel.value = D.studentSoort || "";
    const teller = h("span", { class: "muted", role: "status", "aria-live": "polite" });
    const normIn = h("input", { type: "number", min: "0", max: "100", step: "1", value: String(norm), "aria-label": "Norm voor de aanwezigheid, in procenten", style: "width:64px" });
    normIn.addEventListener("change", () => { D.zetNorm(normIn.value); D.tekenTab("studenten"); });
    sec.appendChild(h("div", { class: "controls geen-print" }, [h("label", {}, ["Zoeken", zoekIn]), h("label", {}, ["Toon", soortSel]), h("label", {}, ["Norm %", normIn]), teller]));

    const wrap = h("div", { class: "tabel-wrap" }), t = h("table", { class: "lijst" }), hr = t.createTHead().insertRow(), tb = t.createTBody();
    KOL.forEach(([k, n, num]) => {
      const th = h("th", { scope: "col", class: num ? "num" : "", "aria-sort": sorteer === k ? (richting > 0 ? "ascending" : "descending") : "none" },
        h("button", { type: "button", text: n + (sorteer === k ? (richting > 0 ? " ▲" : " ▼") : ""), title: "Sorteren op " + n.toLowerCase(), onclick: () => { if (sorteer === k) richting = -richting; else { sorteer = k; richting = k === "naam" || k === "pct" || k === "trend" ? 1 : -1; } D.tekenTab("studenten"); } }));
      hr.appendChild(th);
    });
    hr.appendChild(h("th", { scope: "col", text: "Per week" })); hr.appendChild(h("th", { scope: "col", text: "Signaleringen" })); hr.appendChild(h("th", { scope: "col", text: "Plan van aanpak" }));

    const statusVan = new Map(D.D.studenten.map((s) => [s.sid, s.status]));
    const vulTabel = () => {
      const q = zoek.trim().toLowerCase(), soort = soortSel.value;
      const rijen = alle.map((s) => ({ ...s, naam: D.naam(s.sid), status: statusVan.get(s.sid) || "", signalen: (per.get(s.sid) || { signalen: [] }).signalen }))
        .filter((s) => (!q || s.naam.toLowerCase().includes(q) || s.klas.toLowerCase().includes(q)) && (!soort || (soort === "norm" ? onder(s) : soort === "pva" ? D.pva.has(s.sid) : soort === "status" ? !!s.status : soort === "*" ? s.signalen.some((x) => x.ernst !== "positief") : s.signalen.some((x) => x.soort === soort))))
        .sort((a, b) => { const x = a[sorteer], y = b[sorteer]; return ((x == null) - (y == null)) || (sorteer === "naam" ? x.localeCompare(y, "nl") : (x - y)) * richting || a.naam.localeCompare(b.naam, "nl"); });
      const nOnder = rijen.filter(onder).length, nLaat = rijen.filter((s) => D.pva.get(s.sid)?.verlopen).length;
      teller.textContent = `${rijen.length} van ${alle.length} studenten · ${nOnder} onder ${norm}%${nLaat ? ` · ${nLaat} evaluatie${nLaat === 1 ? "" : "s"} verlopen` : ""}`;
      tb.replaceChildren();
      rijen.forEach((s) => {
        const tr = tb.insertRow(); tr.className = "klik" + (D.student === s.sid ? " sel" : ""); tr.dataset.sid = s.sid;
        const kies = () => { D.student = D.student === s.sid ? null : s.sid; D.tekenTab("studenten"); const d = D.wortel.getElementById("student-detail"); if (d) { d.scrollIntoView({ block: "nearest", behavior: "smooth" }); d.focus({ preventScroll: true }); } };
        const td = tr.insertCell(); td.appendChild(h("button", { type: "button", class: "rijknop", text: s.naam, "aria-expanded": String(D.student === s.sid), onclick: (e) => { e.stopPropagation(); kies(); } })); td.appendChild(h("span", { class: "sub", text: `${s.klas} · ${s.lessen} lessen` }));
        if (s.status) td.appendChild(h("span", { class: "merk status", title: "Telt niet mee in de cijfers van de klas", text: DashData.STATUS[s.status] }));
        if (onder(s)) td.appendChild(h("span", { class: "merk hoog", title: `Minder dan ${norm}% aanwezig in deze selectie`, text: "onder de norm" }));
        tr.addEventListener("click", kies);
        const pc = heel(s), p = U.num(tr, pc == null ? "—" : `${pc}%`); p.classList.add(C.toon(s.pct));
        U.num(tr, C.pt(s.trend), s.trend == null ? "" : s.trend < -0.05 ? "down" : s.trend > 0.05 ? "up" : "");
        U.num(tr, s.ongeoorloofd ? `${s.ongeoorloofd} (${C.pct(s.ongeo_pct)})` : "0"); U.num(tr, s.ziek ? `${s.ziek} (${C.pct(s.ziek_pct)})` : "0");
        U.num(tr, s.te_laat ? `${s.te_laat} (${C.pct(s.te_laat_pct)})` : "0"); U.num(tr, s.ziek_na);
        tr.insertCell().appendChild(U.sparkline(s.weken, alleWeken));
        tr.insertCell().append(...s.signalen.map((x) => h("span", { class: "merk " + x.ernst, title: x.tekst, text: SOORT[x.soort] || x.titel })));
        const plan = D.pva.get(s.sid), pc2 = tr.insertCell();
        if (plan) pc2.appendChild(h("span", { class: "merk" + (plan.verlopen ? " hoog" : ""), title: `${plan.aantal} plan${plan.aantal === 1 ? "" : "nen"} van aanpak in deze browser`, text: plan.tekst }));
      });
      if (!rijen.length) tb.insertRow().appendChild(h("td", { colspan: String(KOL.length + 3), class: "muted", text: "Geen studenten die aan deze zoekopdracht voldoen." }));
    };
    zoekIn.addEventListener("input", () => { zoek = zoekIn.value; vulTabel(); });
    soortSel.addEventListener("change", () => { D.studentSoort = soortSel.value; vulTabel(); });
    vulTabel();
    wrap.appendChild(t);
    if (D.student) paneel(D, D.student, sec);
    sec.appendChild(wrap);
  } });
})();
