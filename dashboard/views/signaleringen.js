/* Tabblad Signaleringen: wat opvalt op klas- en vakniveau (de regels van het eerdere dashboard), en hoeveel
 * studenten een eigen signalering hebben. Namen staan hier niet: die staan op het tabblad Studenten. */
(() => {
  "use strict";
  const C = DashCalc, U = DashUI, h = U.h;
  const SOORT = { ongeoorloofd: "Veel ongeoorloofd verzuim", afglijden: "Afglijden", dagdeel: "Dagdeel overslaan", ziekna: "Ziek na aanwezigheid", vak: "Vak vermijden", telaat: "Vaak te laat", herstel: "Herstel" };
  const ERNST = { ongeoorloofd: "hoog", afglijden: "midden", dagdeel: "midden", ziekna: "midden", vak: "midden", telaat: "midden", herstel: "positief" };

  Dash.view({ id: "signaleringen", titel: "Signaleringen", SOORT, teken(sec, D) {
    const sig = C.signalenInSelectie(D.calc.signalen(), D.p);
    sec.appendChild(h("h3", { text: "Klassen en vakken" }));
    sec.appendChild(h("p", { class: "muted", text: "Wat in de cijfers opvalt, in gewone taal. Een signalering is een aanleiding om te kijken, geen oordeel: er kan een goede reden zijn." }));
    if (!sig.length) U.leegte(sec, "Geen signaleringen op klas- of vakniveau in deze selectie. Daarvoor zijn minstens zes lesweken nodig.");
    else sec.appendChild(h("div", { class: "signalen" }, sig.map((r) => {
      const [a, b] = (r.betrokken || "").split("|"), [vak, docent] = a ? C.splitRij(a) : [];
      const knop = r.soort === "klas" ? null : U.knop(`Filter op ${vak}`, () => D.zet({ vak, docent: docent && !docent.includes(", ") && !b ? docent : "" }), { klein: true, class: "geen-print" });
      return U.signaal(r, knop);
    })));

    sec.appendChild(h("h3", { text: "Studenten" }));
    sec.appendChild(h("p", { class: "muted", text: `Hoeveel studenten in deze selectie een eigen signalering hebben. Wie het zijn, staat op het tabblad Studenten. Aantallen onder de ${C.GROEP_MIN} worden hier niet precies genoemd.${uit.size ? " Studenten met de status langdurig ziek of gaat stoppen tellen niet mee." : ""}` }));
    /* Studenten die langdurig ziek zijn of gaan stoppen tellen hier niet mee. */
    const uit = new Set(D.D.studenten.filter((s) => s.status).map((s) => s.sid));
    const n = new Map(), alle = [...D.calc.perStudent()].filter(([sid]) => !uit.has(sid)).map(([, v]) => v);
    for (const s of alle) for (const soort of new Set(s.signalen.map((x) => x.soort))) n.set(soort, (n.get(soort) || 0) + 1);
    const rijen = Object.keys(SOORT).filter((k) => n.get(k));
    if (!rijen.length) return U.leegte(sec, "Geen signaleringen per student in deze selectie.");
    U.lijst(sec, [["Signalering"], [""], ["Studenten", 1], [""]], rijen, (tr, k) => {
      tr.insertCell().textContent = SOORT[k];
      tr.insertCell().appendChild(h("span", { class: "merk " + ERNST[k], text: C.ERNST[ERNST[k]] }));
      U.num(tr, n.get(k) < C.GROEP_MIN ? `minder dan ${C.GROEP_MIN}` : `${n.get(k)} van ${alle.length}`);
      tr.insertCell().appendChild(U.knop("Bekijk bij Studenten", () => { D.studentSoort = k; D.toon("studenten"); }, { klein: true, stil: true, class: "geen-print" }));
    });
  } });
})();
