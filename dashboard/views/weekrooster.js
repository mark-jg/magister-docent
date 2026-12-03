/* Tabblad Weekrooster: het rooster van één klas, per week of als vast rooster (gemiddeld), met per les de
 * aanwezigheid. Vervallen lessen staan er grijs in en tellen niet mee. */
(() => {
  "use strict";
  const C = DashCalc, U = DashUI, h = U.h;
  const DAGEN = ["ma", "di", "wo", "do", "vr"];
  let modus = "week", week = null;   // week = maandag (JJJJ-MM-DD) of null voor de laatste

  /* blokken: [{ dag, begin, eind, vak, docent, pct, vervallen, klein, dim, tip: [[..]], kies() }] */
  function rooster(el, blokken, dagKop) {
    const T = U.tip(el);
    const blok = (b, stijl = "") => {
      const cls = "blk " + (b.vervallen ? "weg" : b.klein ? "hk" : C.toon(b.pct)) + (b.dim ? " dim" : "");
      const n = h("div", { class: cls, style: stijl, tabindex: b.kies ? "0" : null, role: b.kies ? "button" : null,
        "aria-label": `${C.DAGNAAM[b.dag]} ${b.begin} tot ${b.eind}, ${b.vak}, ${b.docent}: ${b.vervallen ? "vervallen" : b.klein ? "minder dan 5 studenten" : C.pct(b.pct) + " aanwezig"}` }, [
        h("b", { text: b.vak }), h("span", { class: "pct", text: b.vervallen ? "vervallen" : b.klein ? "" : C.pct(b.pct) }), h("div", { text: `${b.begin}–${b.eind} · ${b.docent}` })]);
      if (b.klein) n.title = U.KLEIN;
      if (b.kies) { n.style.cursor = "pointer"; n.addEventListener("click", b.kies); n.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); b.kies(); } }); }
      U.metTip(n, T, () => b.tip);
      return n;
    };
    if (el.clientWidth && el.clientWidth < 560) {   // smal scherm: dagen onder elkaar
      const lijst = h("div", { class: "day-list" });
      DAGEN.forEach((d) => { const bs = blokken.filter((b) => b.dag === d).sort((a, b) => C.oplopend(a.begin, b.begin)); if (!bs.length) return; lijst.appendChild(h("h3", { text: dagKop(d) })); bs.forEach((b) => lijst.appendChild(blok(b))); });
      el.appendChild(lijst); return;
    }
    const t0 = Math.min(510, ...blokken.map((b) => C.minuten(b.begin))), t1 = Math.max(960, ...blokken.map((b) => C.minuten(b.eind)));
    const van = Math.floor(t0 / 60) * 60, tot = Math.ceil(t1 / 60) * 60, px = 1.05, H = (tot - van) * px;
    const g = h("div", { class: "wk" });
    g.appendChild(h("div")); DAGEN.forEach((d) => g.appendChild(h("div", { class: "wk-head" }, dagKop(d, true))));
    const uren = h("div", { class: "wk-hours", style: `height:${H}px` });
    for (let t = van; t <= tot; t += 60) uren.appendChild(h("span", { style: `top:${(t - van) * px}px`, text: `${String(t / 60).padStart(2, "0")}:00` }));
    g.appendChild(uren);
    DAGEN.forEach((d) => {
      const kol = h("div", { class: "wk-col", style: `height:${H}px` });
      for (let t = van + 60; t < tot; t += 60) kol.appendChild(h("div", { class: "hline", style: `top:${(t - van) * px}px` }));
      /* Lessen die overlappen (bijvoorbeeld een vervallen les en zijn vervanger) komen naast elkaar. */
      const bs = blokken.filter((b) => b.dag === d).sort((a, b) => C.minuten(a.begin) - C.minuten(b.begin)), banen = [];
      bs.forEach((b) => { let i = banen.findIndex((e) => e <= C.minuten(b.begin)); if (i < 0) { i = banen.length; banen.push(0); } banen[i] = C.minuten(b.eind); b._baan = i; });
      bs.forEach((b) => { const n = banen.length, top = (C.minuten(b.begin) - van) * px, hg = Math.max(26, (C.minuten(b.eind) - C.minuten(b.begin)) * px - 2);
        kol.appendChild(blok(b, `top:${top}px;height:${hg}px;left:calc(${(100 / n) * b._baan}% + 2px);right:auto;width:calc(${100 / n}% - 4px)`)); });
      g.appendChild(kol);
    });
    el.appendChild(g);
  }

  Dash.view({ id: "weekrooster", titel: "Weekrooster", teken(sec, D) {
    const lessen = D.calc.klaslessen(), p = D.p;
    if (!lessen.length) return U.leegte(sec, "Geen klaslessen in deze selectie.");
    const klas = lessen[0].klas, meer = D.D.klassen.length > 1 && !p.klas;
    const dim = (vak, docent) => (p.vak && vak !== p.vak) || (p.docent && !String(docent).split(", ").includes(p.docent));
    const kiesVak = (vak) => () => D.zet({ vak: p.vak === vak ? "" : vak });

    const knopW = U.knop("Per week", () => { modus = "week"; D.tekenTab("weekrooster"); }, { klein: true, hoofd: modus === "week", "aria-pressed": String(modus === "week") });
    const knopV = U.knop("Vast rooster (gemiddeld)", () => { modus = "vast"; D.tekenTab("weekrooster"); }, { klein: true, hoofd: modus === "vast", "aria-pressed": String(modus === "vast") });
    const controls = h("div", { class: "controls geen-print" }, [knopW, knopV]);
    sec.appendChild(h("p", { class: "muted", text: `Rooster van ${klas}${meer ? " (kies een klas in het filter voor een andere klas)" : ""}. Klik op een les om op dat vak te filteren. Vervallen lessen zijn grijs en tellen niet mee.` }));
    sec.appendChild(controls);
    const wrap = h("div", { class: "grid-wrap" });

    if (modus === "vast") {
      const sl = D.calc.slots();
      sec.appendChild(h("p", { class: "muted", text: sl.length ? `Vaste lesmomenten van ${klas} in ${/^P\d$/.test(sl[0].periode) ? "periode " + sl[0].periode.slice(1) : sl[0].periode || "de laatste periode"}: per dag en begintijd het vak dat er het vaakst stond, met de gemiddelde aanwezigheid.` : "" }));
      sec.appendChild(wrap);
      if (!sl.length) return U.leegte(wrap, "Geen vaste lesmomenten gevonden (een vak moet minstens twee keer op hetzelfde moment staan).");
      return rooster(wrap, sl.map((s) => ({ dag: s.dag, begin: s.begin, eind: s.eind, vak: s.vak, docent: s.docent, pct: s.pct, klein: C.klein(s), dim: dim(s.vak, s.docent), kies: kiesVak(s.vak),
        tip: [[`${s.vak} · ${s.docent}`, ""], ["Aanwezig", C.pct(s.pct)], ["Ziek", C.pct(s.ziek_pct)], ["Ongeoorloofd", C.pct(s.ongeo_pct)], ["Lesmomenten", s.lesmomenten], ...(s.anders ? [["Ook op dit moment", s.anders]] : [])] })),
      (d, kop) => (kop ? C.DAGNAAM[d] : C.DAGNAAM[d]));
    }

    const weken = C.uniek(lessen.map((l) => l.maandag)).sort();
    if (!weken.includes(week)) week = weken[weken.length - 1];
    const i = weken.indexOf(week), ga = (j) => { week = weken[Math.max(0, Math.min(weken.length - 1, j))]; D.tekenTab("weekrooster"); const k = D.wortel.getElementById("wr-week"); k && k.focus(); };
    const sel = h("select", { id: "wr-week", "aria-label": "Week" }, weken.map((m) => new Option(`${lessen.find((l) => l.maandag === m).week.replace("wk", "week")} · ${C.dagDatum(m)}`, m)));
    sel.value = week; sel.addEventListener("change", () => ga(weken.indexOf(sel.value)));
    const nav = h("span", { class: "weeknav", role: "group", "aria-label": "Week kiezen (pijltjes links en rechts)" }, [
      U.knop("‹ Vorige", () => ga(i - 1), { klein: true, "aria-label": "Vorige week", disabled: i === 0 }), sel,
      U.knop("Volgende ›", () => ga(i + 1), { klein: true, "aria-label": "Volgende week", disabled: i === weken.length - 1 })]);
    nav.addEventListener("keydown", (e) => { if (e.target.tagName === "SELECT") return; if (e.key === "ArrowLeft") { e.preventDefault(); ga(i - 1); } else if (e.key === "ArrowRight") { e.preventDefault(); ga(i + 1); } });
    controls.appendChild(nav);
    const wl = lessen.filter((l) => l.maandag === week), door = wl.filter((l) => !l.vervallen), t = C.som(door, (l) => l.telt_mee);
    sec.appendChild(h("p", { class: "print-week", text: `${wl[0].week.replace("wk", "Week")} (vanaf ${C.dagDatum(week)}): ${door.length} lessen${t && Math.max(0, ...door.map((l) => l.groep || 0)) >= C.GROEP_MIN ? `, ${C.pct(C.som(door, (l) => l.aanwezig) / t)} aanwezig` : ""}${wl.length - door.length ? `, ${wl.length - door.length} vervallen` : ""}.` }));
    sec.appendChild(wrap);
    rooster(wrap, wl.map((l) => ({ dag: l.dag, begin: l.begin, eind: l.eind, vak: l.vak, docent: l.docent, pct: l.pct, vervallen: l.vervallen, klein: !l.vervallen && C.klein(l), dim: dim(l.vak, l.docent), kies: kiesVak(l.vak),
      tip: l.vervallen ? [[`${l.vak} · ${l.docent}`, ""], ["Vervallen", "telt niet mee"]] : [[`${l.vak} · ${l.docent}`, ""], ["Aanwezig", `${C.pct(l.pct)} (${l.aanwezig} van ${l.telt_mee})`], ["Ziek", l.ziek], ["Ongeoorloofd", l.ongeoorloofd]] })),
    (d, kop) => (kop ? [C.DAGNAAM[d], h("span", { class: "dt", text: C.dagDatum(C.plusDagen(week, DAGEN.indexOf(d))) })] : `${C.DAGNAAM[d]} ${C.dagDatum(C.plusDagen(week, DAGEN.indexOf(d)))}`));
  } });
})();
