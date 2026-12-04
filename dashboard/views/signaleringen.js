/* Tabblad Signaleringen: wat opvalt op klas- en vakniveau (de regels van het eerdere dashboard), en hoeveel
 * studenten een eigen signalering hebben. Namen staan hier niet: die staan op het tabblad Studenten. */
(() => {
  "use strict";
  const C = DashCalc, U = DashUI, h = U.h;
  const SOORT = { ongeoorloofd: "Veel ongeoorloofd verzuim", afglijden: "Afglijden", dagdeel: "Dagdeel overslaan", ziekna: "Ziek na aanwezigheid", vak: "Vak vermijden", telaat: "Vaak te laat", herstel: "Herstel" };
  const ERNST = { ongeoorloofd: "hoog", afglijden: "midden", dagdeel: "midden", ziekna: "midden", vak: "midden", telaat: "midden", herstel: "positief" };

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
        const [a, b] = (r.betrokken || "").split("|"), [vak, docent] = a ? C.splitRij(a) : [];
        const knop = r.soort === "klas" ? null : U.knop(`Filter op ${vak}`, () => D.zet({ vak, docent: docent && !docent.includes(", ") && !b ? docent : "" }), { klein: true, class: "geen-print" });
        return h("details", { class: "sig " + r.ernst, ...(open ? { open: "" } : {}) }, [
          h("summary", {}, [h("span", { class: "merk " + r.ernst, text: C.ERNST[r.ernst] }), h("b", { text: r.titel })]), h("p", { text: r.tekst }), knop]);
      })));
    }
    if (sig.length) links.appendChild(h("p", { class: "muted", text: "Klik op een regel voor de uitleg. Een signalering is een aanleiding om te kijken, geen oordeel: er kan een goede reden zijn." }));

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
