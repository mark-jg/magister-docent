/* Tabblad Vakken en docenten: gewone vakken met één docent, per week. */
(() => {
  "use strict";
  const C = DashCalc, U = DashUI, h = U.h;
  let sorteer = "laag";

  Dash.view({ id: "vakken", titel: "Vakken en docenten", teken(sec, D) {
    const rw = D.calc.rijweek(), vg = D.calc.verg(), rijen = C.sorteerRijen(D.calc.rijen(), sorteer);
    if (!rijen.length) return U.leegte(sec, "Geen gewone vakken met één docent in deze selectie.");
    const sel = h("select", { "aria-label": "Sorteren" }, [new Option("Laagste aanwezigheid eerst", "laag"), new Option("Grootste daling eerst", "daling"), new Option("Alfabetisch", "alfa")]);
    sel.value = sorteer; sel.addEventListener("change", () => { sorteer = sel.value; D.tekenTab("vakken"); });
    D.keuzes(sec, [h("label", {}, ["Sorteren", sel])]);
    const wrap = h("div", { class: "heat-wrap" });
    U.blok(sec, { titel: "Aanwezigheid per vak en docent", uitleg: "Klik op een rij om op dat vak en die docent te filteren. Zonder projectweken, intro en excursies." }).appendChild(wrap);
    U.heat(wrap, rijen.map((r) => ({ naam: r.vak, sub: `${r.docent} · ${r.klassen}`, pct: r.pct, trend: r.trend, klein: C.klein(r), extra: [C.pct(r.ziek_pct), C.pct(r.ongeo_pct), String(r.lesmomenten), ...(vg ? [C.pct(vg.rijen.get(r.rij)?.pct), C.pt(vg.rijen.get(r.rij) ? r.pct - vg.rijen.get(r.rij).pct : null)] : [])],
      perWeek: new Map(rw.filter((x) => x.rij === r.rij).map((x) => [x.maandag, x])),
      kies: () => { const aan = D.p.vak === r.vak && D.p.docent === r.docent; D.zet(aan ? { vak: "", docent: "" } : { vak: r.vak, docent: r.docent }); } })),
    U.wekenVan(rw), { label: "Vak en docent", extra: ["Ziek", "Ongeoorloofd", "Lessen", ...(vg ? [vg.naam, "Verschil"] : [])], klikTip: "Filter op dit vak en deze docent" });
  } });
})();
