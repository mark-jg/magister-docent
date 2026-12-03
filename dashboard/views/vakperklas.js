/* Tabblad Vak per klas: hetzelfde vak bij verschillende klassen naast elkaar. */
(() => {
  "use strict";
  const C = DashCalc, U = DashUI, h = U.h;

  Dash.view({ id: "vakperklas", titel: "Vak per klas", teken(sec, D) {
    const vk = D.calc.vakklas();
    if (!vk.length) return U.leegte(sec, "Geen gewone vakken in deze selectie.");
    const klassen = C.uniek(vk.map((r) => r.klas)).sort((a, b) => a.localeCompare(b, "nl", { numeric: true })), vakken = C.uniek(vk.map((r) => r.vak)).sort((a, b) => a.localeCompare(b, "nl"));
    sec.appendChild(h("p", { class: "muted", text: "Aanwezig % per vak en klas over de gekozen periode. Klik op een cel om op dat vak en die klas te filteren. De filters Klas en Vak beperken deze tabel niet; de gekozen cel is omlijnd." }));
    const wrap = h("div", { class: "heat-wrap" }), T = U.tip(wrap), t = h("table", { class: "heat" });
    const hr = t.createTHead().insertRow(); hr.appendChild(h("th", { class: "rh", scope: "col", text: "Vak" }));
    klassen.forEach((k) => hr.appendChild(h("th", { scope: "col", text: k })));
    const tb = t.createTBody();
    vakken.forEach((vak) => {
      const tr = tb.insertRow(); tr.appendChild(h("td", { class: "rh", text: vak }));
      klassen.forEach((klas) => {
        const r = vk.find((x) => x.vak === vak && x.klas === klas), td = U.cel(tr, r ? r.pct : null, "klik", !!r && C.klein(r));
        if (!r || C.klein(r)) { td.classList.remove("klik"); return; }
        if (D.p.vak === vak && D.p.klas === klas) td.style.outline = "2px solid var(--dt-fg)";
        td.tabIndex = 0; td.setAttribute("role", "button"); td.setAttribute("aria-label", `${vak}, ${klas}: ${C.pct(r.pct)} aanwezig. Filter hierop.`);
        const kies = () => D.zet(D.p.vak === vak && D.p.klas === klas ? { vak: "", klas: "" } : { vak, klas });
        td.addEventListener("click", kies); td.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); kies(); } });
        U.metTip(td, T, () => [[`${vak} · ${klas}`, ""], ["Aanwezig", C.pct(r.pct)], ["Ongeoorloofd", C.pct(r.ongeo_pct)], ["Docent", r.docent], ["Lesmomenten", r.lesmomenten]]);
      });
    });
    wrap.appendChild(t); sec.appendChild(wrap);
  } });
})();
