/* Hulp voor de tests van het aanwezigheidsdashboard: verzonnen lesmomenten en student-rijen. */
const C = require("../dashboard/calc.js");

const MA = "2026-08-31";   // maandag van week 36
const DOCENT = { ENG: "J. Jansen", NED: "P. Pieters", REK: "K. de Klerk", BUR: "B. Bakker", MMP: "M. Meijer", SLBG: "J. Jansen" };

/* Eén les van één student. w = weeknummer vanaf 0, d = dag (0 = maandag). */
function sr(sid, w, d, begin, eind, vakcode, reg, extra = {}) {
  const datum = C.plusDagen(MA, 7 * w + d), v = C.vakInfo(vakcode);
  return { sid, klas: "TST1A", opleiding: "TST", sleutel: `${datum}|${begin}|${vakcode}`, id: `${w}${d}${begin}`, datum, week: 36 + w, maandag: C.plusDagen(MA, 7 * w), dag: C.DAGEN[d], begin, eind,
    min: C.minuten(eind) - C.minuten(begin), periode: "P1", vakcode, vakbasis: v.vakbasis, vak: v.vak, soort: v.soort, docent: DOCENT[vakcode] || "D. Docent", docentcode: (DOCENT[vakcode] || "DOC").slice(0, 3).toUpperCase(),
    op_afspraak: "nee", vervallen: reg === "vervallen", reg, ziek_na: false, ...extra };
}
/* Het vaste weekje van de signaaltests: ma 09:00 ENG, ma 13:00 NED, wo 09:00 REK, wo 13:00 BUR (elk 90 minuten).
 * reg(w, i) geeft de registratie van les i (0..3) in week w. */
const WEEK = [[0, "09:00", "10:30", "ENG"], [0, "13:00", "14:30", "NED"], [2, "09:00", "10:30", "REK"], [2, "13:00", "14:30", "BUR"]];
function student(weken, reg, sid = "s1") {
  const uit = [];
  for (let w = 0; w < weken; w++) WEEK.forEach(([d, b, e, vak], i) => uit.push(sr(sid, w, d, b, e, vak, reg(w, i) || "aanwezig")));
  return C.metZiekNa(uit);
}
const soorten = (rs, alle = rs) => C.studentSignalen(rs, alle).map((s) => s.soort);

/* Eén lesmoment-rij (klasniveau). */
function lm(klas, w, d, begin, eind, vakcode, telt, aanwezig, extra = {}) {
  const datum = C.plusDagen(MA, 7 * w + d), v = C.vakInfo(vakcode), weg = telt - aanwezig;
  return { klas, opleiding: C.opleidingVan(klas), id: `${klas}${w}${d}${begin}`, datum, week: 36 + w, maandag: C.plusDagen(MA, 7 * w), dag: C.DAGEN[d], begin, eind, min: C.minuten(eind) - C.minuten(begin), periode: w < 6 ? "P1" : "P2",
    vakcode, vakbasis: v.vakbasis, vak: v.vak, soort: v.soort, docent: DOCENT[vakcode] || "D. Docent", docentcode: (DOCENT[vakcode] || "DOC").slice(0, 3).toUpperCase(), klasles: "ja", op_afspraak: "nee",
    ingeroosterd: telt, telt_mee: telt, aanwezig, te_laat: 0, ziek: Math.floor(weg / 2), geoorloofd: 0, ongeoorloofd: weg - Math.floor(weg / 2), uitgestuurd: 0, ...extra };
}

/* Verzonnen schooljaar voor de vergelijking met het eerdere dashboard: drie klassen, twaalf weken, een introweek,
 * een projectweek, een les met twee docenten, lessen op afspraak en lessen die geen klasles zijn. */
function schooljaar() {
  let zaad = 12345;
  const rnd = () => { zaad = (zaad * 1103515245 + 12345) % 2147483648; return zaad / 2147483648; };
  const klassen = [{ klas: "MIP1A", opleiding: "MIP", leerjaar: "1", studenten: 24 }, { klas: "MIP1B", opleiding: "MIP", leerjaar: "1", studenten: 22 }, { klas: "AV1A", opleiding: "AV", leerjaar: "1", studenten: 18 }];
  const SLOTS = [["09:00", "10:30"], ["10:45", "12:15"], ["13:00", "14:30"]], VAKKEN = ["M1ENG", "M1NED", "M1REK", "M1BUR", "M1MMP", "M1PS", "M1DT"];
  const doc = { M1ENG: ["JAN", "J. Jansen"], M1NED: ["PIE", "P. Pieters"], M1REK: ["KLE", "K. de Klerk"], M1BUR: ["BAK", "B. Bakker"], M1MMP: ["MEI", "M. Meijer"], M1PS: ["JAN|PIE", "J. Jansen, P. Pieters"], M1DT: ["VIS", "V. Visser"] };
  const daling = { M1ENG: 0.03, M1NED: 0.005, M1REK: 0.012, M1BUR: 0, M1MMP: 0.02, M1PS: 0.01, M1DT: -0.005 };
  const rijen = []; let id = 1000;
  klassen.forEach((k, ki) => {
    for (let w = 0; w < 12; w++) for (let d = 0; d < 5; d++) SLOTS.forEach(([b, e], si) => {
      if ((d + si + ki) % 4 === 3) return;                     // niet elk blok is gevuld
      let code = VAKKEN[(d * 3 + si + ki * 2) % VAKKEN.length];
      if (w === 0) code = "Intro"; else if (w === 7) code = "PROJ";
      const v = C.vakInfo(code), [dc, dn] = doc[code] || ["JAN|BAK", "J. Jansen, B. Bakker"];
      const telt = k.studenten - (rnd() < 0.2 ? 1 : 0), kans = Math.max(0.2, Math.min(1, 0.93 - (daling[code] || 0.01) * w - si * 0.04 - (d === 4 ? 0.05 : 0) + (rnd() - 0.5) * 0.12));
      const aanwezig = Math.round(telt * kans), weg = telt - aanwezig, ziek = Math.round(weg * 0.3), ongeo = Math.round((weg - ziek) * 0.7);
      const datum = C.plusDagen(MA, 7 * w + d);
      rijen.push({ klas: k.klas, opleiding: k.opleiding, id: id++, datum, week: 36 + w, maandag: C.plusDagen(MA, 7 * w), dag: C.DAGEN[d], begin: b, eind: e, periode: w < 6 ? "P1" : "P2",
        vakcode: code, vakbasis: v.vakbasis, vak: v.vak, soort: v.soort, docent: dn, docentcode: dc, klasles: "ja", op_afspraak: "nee",
        ingeroosterd: k.studenten, telt_mee: telt, aanwezig, te_laat: Math.round(aanwezig * 0.05), ziek, geoorloofd: weg - ziek - ongeo, ongeoorloofd: ongeo, uitgestuurd: 0 });
    });
    for (let w = 1; w < 12; w++) {   // op afspraak, en een les van een enkeling bij een andere groep
      rijen.push(lm(k.klas, w, 1, "15:00", "15:30", "SLBG", 3, 2, { op_afspraak: "ja", klasles: "nee" }));
      rijen.push(lm(k.klas, w, 3, "15:00", "16:30", "M1ENG", 2, 1, { klasles: "nee" }));
    }
  });
  return { klassen, lesmomenten: rijen };
}

module.exports = { C, MA, sr, student, soorten, lm, schooljaar, WEEK };
