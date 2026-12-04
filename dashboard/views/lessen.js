/* Analytics: de weergaven van Lesregistraties op de pagina zelf. Per student, per les, per week, per vak en per
 * docent: dezelfde tabellen, hetzelfde filter op vak en docent en hetzelfde Excel-bestand als het onderdeel
 * Lesregistraties (content/modules/lesreg.js tekent ze), maar voor het niveau en de periode uit de balk. */
(() => {
  "use strict";
  const U = DashUI, h = U.h;
  const VIEWS = [["lr-student", "student", "Tabel per student"], ["lr-les", "les", "Per les"], ["lr-week", "week", "Per week"], ["lr-vak", "vak", "Per vak"], ["lr-docent", "docent", "Per docent"]];
  /* De klassen en het moment waarop ze zijn opgehaald: wat de pagina nu toont. */
  const selectie = (D) => {
    const kl = D.D.klassen.filter((k) => !D.p.klassen || D.p.klassen.includes(k.klas));
    const per = DtAnalytics.periode(DT);
    return { klassen: kl.map((k) => k.klas), stempel: `${kl.reduce((m, k) => Math.max(m, k.opgehaald || 0), 0)}|${per.key}|${DashData.ymd(per.van)}|${DashData.ymd(per.tot)}`, per };
  };
  for (const [id, weergave, titel] of VIEWS) {
    Dash.view({ id, titel, elders: true, eigenFilter: true, teken(sec, D) {
      const L = DT.module("lesreg");
      if (!L || !DT.actief("lesreg")) { sec.append(h("p", { class: "melding", text: "Deze weergave hoort bij Lesregistraties. Zet Lesregistraties aan bij Modules in de zijkolom (Alt+D)." })); return; }
      const s = selectie(D);
      if (!s.klassen.length) { sec.append(h("p", { class: "muted", text: "Van dit niveau zijn nog geen klassen opgehaald." })); return; }
      if (D._st.bezig) { sec.append(h("p", { class: "muted", text: "De klassen worden nog opgehaald; deze weergave volgt zodra dat klaar is." })); return; }
      const doel = h("div", { id: "dt-lrp", class: "is-in" });
      sec.append(h("style", { text: L.cssTekst() }), doel);
      L.inbed(DT, doel, { weergave, ...s });
    } });
  }
  Dash.lessenSelectie = selectie;
})();
