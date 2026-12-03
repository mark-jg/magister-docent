/* Tabblad Vakken en docenten: gewone vakken met één docent, per week. */
(() => {
  "use strict";
  const C = DashCalc, U = DashUI, h = U.h;
  let sorteer = "laag";

  Dash.view({ id: "vakken", titel: "Vakken en docenten", teken(sec, D) {
    const rw = D.calc.rijweek(), rijen = C.sorteerRijen(D.calc.rijen(), sorteer);
    if (!rijen.length) return U.leegte(sec, "Geen gewone vakken met één docent in deze selectie.");
    const sel = h("select", { "aria-label": "Sorteren" }, [new Option("Laagste aanwezigheid eerst", "laag"), new Option("Grootste daling eerst", "daling"), new Option("Alfabetisch", "alfa")]);
    sel.value = sorteer; sel.addEventListener("change", () => { sorteer = sel.value; D.tekenTab("vakken"); });
    sec.appendChild(h("div", { class: "controls geen-print" }, h("label", {}, ["Sorteren", sel])));
    sec.appendChild(h("p", { class: "muted", text: "Aanwezig % per vak en docent, per week. Klik op een rij om op dat vak en die docent te filteren. Projectweken, intro en excursies staan hier niet in." }));
    const wrap = h("div", { class: "heat-wrap" }); sec.appendChild(wrap);
    U.heat(wrap, rijen.map((r) => ({ naam: r.vak, sub: `${r.docent} · ${r.klassen}`, pct: r.pct, trend: r.trend, klein: C.klein(r), extra: [C.pct(r.ziek_pct), C.pct(r.ongeo_pct), String(r.lesmomenten)],
      perWeek: new Map(rw.filter((x) => x.rij === r.rij).map((x) => [x.maandag, x])),
      kies: () => { const aan = D.p.vak === r.vak && D.p.docent === r.docent; D.zet(aan ? { vak: "", docent: "" } : { vak: r.vak, docent: r.docent }); } })),
    U.wekenVan(rw), { label: "Vak en docent", extra: ["Ziek", "Ongeoorloofd", "Lessen"], klikTip: "Filter op dit vak en deze docent" });
  } });
})();
