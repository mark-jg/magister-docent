/* Aanwezigheid per lesmoment: de rekenkant van de tabbladen per lesmoment in de klas-export (aanwezigexport.js).
 *
 *   Per lesmoment (klas)        één rij per afspraak, opgeteld over de leerlingen (geen namen of stamnummers)
 *   Per week en vak             daaruit opgeteld per week + vakcode + docent
 *   Per leerling per lesmoment  één rij per leerling per afspraak (alleen voor eigen gebruik)
 *   Per student per lesmoment (gepseudonimiseerd)  hetzelfde met een stabiel pseudoniem (pseudoniem.js) in plaats
 *                               van naam en stamnummer; komt in een eigen bestand
 *
 * Er wordt niets extra opgehaald: de rijen komen uit de lessen die vzStats al telde (S.lessen) en uit het rooster
 * dat vzBron al ophaalde. Daardoor sluiten de tellingen aan op het tabblad "Per leerling"; controle() rekent dat
 * na. Alles blijft in het geheugen tijdens de export. Geen DOM: dit bestand werkt ook in Node (tests). */
var DtLesmomenten = (() => {
  "use strict";
  const DAG = ["zo", "ma", "di", "wo", "do", "vr", "za"];
  const LABEL = { TL: "Te laat", ZK: "Ziek", AB_OK: "Absent geoorloofd", AB_NO: "Absent ongeoorloofd", UI: "Uitgestuurd", VR: "Vrijgesteld" };
  const GEMIST = ["Ziek", "Absent geoorloofd", "Absent ongeoorloofd", "Uitgestuurd"];
  const TELLERS = ["Aanwezig", "Te laat", "Ziek", "Absent geoorloofd", "Absent ongeoorloofd", "Uitgestuurd", "Geen registratie"];
  /* Onder dit aandeel uitdrukkelijke aanwezig-registraties gaan we ervan uit dat Magister aanwezigheid niet als
   * registratie levert; "geen registratie" is dan niet van "aanwezig" te onderscheiden (zie bouw). */
  const MIN_AANWEZIG = 0.1;

  const lijst = (v) => (Array.isArray(v) ? v : v == null || v === "" ? [] : [v]);
  const veld = (x, sleutels) => {
    if (x == null) return "";
    if (typeof x !== "object") return String(x).trim();
    for (const k of sleutels) { const v = x[k]; if (v != null && typeof v !== "object" && String(v).trim()) return String(v).trim(); }
    return "";
  };
  const uniek = (a) => [...new Set(a.filter(Boolean))];
  /* Ziet eruit als een roostercode: hoofdletters en cijfers aan elkaar (M1ENG, PROJ, SLBG). */
  const isCode = (s) => /^[A-Z0-9][A-Z0-9_.-]{1,11}$/.test(s) && /[A-Z]/.test(s);
  const tijd = (d) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  /* Echte Excel-datum (dagnummer), los van de tijdzone van de computer. */
  const datum = (d) => ({ t: "n", v: Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(1899, 11, 30)) / 864e5), z: "yyyy-mm-dd" });
  const pct = (teller, noemer) => (noemer > 0 ? { t: "n", v: teller / noemer, z: "0%" } : "");
  const week = (d) => {   // ISO 8601, zoals isoWeek in verzuiminzicht.js
    const x = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const dag = x.getUTCDay() || 7; x.setUTCDate(x.getUTCDate() + 4 - dag);
    const y = x.getUTCFullYear();
    return { y, w: Math.ceil(((x - Date.UTC(y, 0, 1)) / 864e5 + 1) / 7) };
  };
  const maandag = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));

  /* De velden van een afspraak uit Magisters rooster. Magister levert namen op meer dan één manier (tekst, lijst
   * of object); de eerste gevulde bron wint, net als in docentenVan. */
  function velden(a) {
    const codes = [], namen = [];
    for (const v of lijst(a.vakken ?? a.vak)) {
      let code = typeof v === "object" ? veld(v, ["code", "afkorting", "roostercode"]) : "";
      const naam = typeof v === "object" ? veld(v, ["omschrijving", "naam", "volledigeNaam"]) : String(v).trim();
      if (!code && isCode(naam)) code = naam;
      codes.push(code); namen.push(naam || code);
    }
    let vakcode = uniek(codes).join("|");
    if (!vakcode) {   // geen code bij het vak: de lesgroep ("MIP1A.M1ENG") of het begin van de omschrijving ("M1ENG - JAN - MIP1A")
      const groep = lijst(a.lesgroepen ?? a.groepen ?? a.lesgroep).map((g) => veld(g, ["naam", "code", "omschrijving"])).map((g) => (g.includes(".") ? g.split(".").pop() : "")).filter(isCode);
      const kop = String(a.omschrijving || "").split(/\s+[-–]\s+/)[0].trim();
      vakcode = uniek(groep).join("|") || (isCode(kop) ? kop : "");
    }
    const vaknaam = uniek(namen).join(", ") || String(a.omschrijving || "").trim() || vakcode || "Onbekend";

    const afk = [], vol = [];
    const isDocent = (x) => { const t = String(x?.type ?? x?.rol ?? x?.soort ?? "").toLowerCase(); return !t || /docent|medewerker|leraar|personeel|staff|teacher/.test(t) || t === "2"; };
    for (const bron of [a.docenten, a.medewerkers, a.leraren, lijst(a.deelnames || a.deelnemers).filter(isDocent)]) {
      for (const x of lijst(bron)) {
        if (!x) continue;
        if (typeof x === "string") { const s = x.trim(); if (/\s/.test(s) || s.length > 8) { vol.push(s); afk.push(""); } else { afk.push(s); vol.push(""); } continue; }
        const p = x.persoon || x.medewerker || x.docent || x;
        const naam = veld(p, ["volledigeNaam", "weergavenaam", "naam", "displayName"]) || [p.voorletters || p.roepnaam, p.tussenvoegsel, p.achternaam].filter(Boolean).join(" ");
        afk.push(veld(p, ["code", "afkorting", "docentcode", "roostercode"]) || veld(x, ["code", "afkorting"])); vol.push(naam);
      }
      if (afk.some(Boolean) || vol.some(Boolean)) break;
    }
    /* Ontbreekt de afkorting of de naam, dan vult de ander het gat: de kolom Docent moet te groeperen blijven. */
    const docent = uniek(afk.map((c, i) => c || vol[i])).join("|"), docentnaam = uniek(vol.map((n, i) => n || afk[i])).join(", ");

    const lokaal = uniek(lijst(a.lokalen ?? a.lokaal ?? a.locaties ?? a.locatie ?? a.lokatie).map((x) => veld(x, ["naam", "code", "omschrijving", "afkorting"]))).join("|");
    const u = a.lesuur, u1 = a.lesuurVan ?? a.beginLesuur ?? a.lesuurBegin ?? u?.begin ?? u?.van, u2 = a.lesuurTotMet ?? a.lesuurTotEnMet ?? a.lesuurTM ?? a.eindLesuur ?? a.lesuurEind ?? u?.eind ?? u?.totMet;
    const lesuur = u != null && typeof u !== "object" ? String(u) : u1 != null ? (u2 != null && String(u2) !== String(u1) ? `${u1}-${u2}` : String(u1)) : "";
    const soort = [a.type, a.soort, a.afspraakType, a.infoType].filter((x) => typeof x === "string").join(" ").toLowerCase();
    const type = /activiteit|excursie|evenement/.test(soort) ? "activiteit" : (a.onderwijstijd != null || codes.length ? "les" : "afspraak");
    return { vakcode: vakcode || vaknaam, vaknaam, docent, docentnaam, lokaal, lesuur, type, zonderCode: !vakcode };
  }

  /* P1..P4 uit het voorvoegsel van de vakcode (M1ENG = P1); anders de eigen periode waarin de datum valt. */
  function periodeVan(vakcode, dag, periodes) {
    const m = /^M([1-4])/i.exec(vakcode || "");
    if (m) return "P" + m[1];
    const p = (periodes || []).find((x) => dag >= x.begin && dag <= x.einde);
    if (!p) return "";
    const n = /(?:^|\D)([1-4])(?:\D|$)/.exec(p.naam || "");
    return n ? "P" + n[1] : String(p.naam || "");
  }

  /* Per week en vak: alleen lessen die doorgaan en niet op afspraak zijn. */
  function wekenVan(lesmomenten) {
    const wk = new Map();
    for (const m of lesmomenten) {
      if (m.vervallen || m.opAfspraak) continue;
      const k = `${m.jaar}-${m.week}|${m.vakcode}|${m.docent}`;
      let g = wk.get(k);
      if (!g) { g = { jaar: m.jaar, week: m.week, maandag: maandag(m.begin), periode: m.periode, vakcode: m.vakcode, vaknaam: m.vaknaam, docent: m.docent, docentnaam: m.docentnaam, lesmomenten: 0, telt: 0, tel: Object.fromEntries(TELLERS.map((t) => [t, 0])) }; wk.set(k, g); }
      g.lesmomenten++; g.telt += m.telt; if (!g.periode) g.periode = m.periode;
      for (const t of TELLERS) g.tel[t] += m.tel[t];
    }
    return [...wk.values()].sort((a, b) => a.maandag - b.maandag || a.vakcode.localeCompare(b.vakcode, "nl") || a.docent.localeCompare(b.docent, "nl"));
  }
  /* Lesmomenten met minder dan `min` ingeroosterde studenten: bij delen zijn die tot personen te herleiden. */
  const MIN_GROEP = 5;
  const isKlein = (m, min = MIN_GROEP) => m.n < min;

  /* Zet bij elke les die vzStats telde de velden uit het rooster (l.m) en of ze buiten het rooster viel (l.los), en
   * geeft de vervallen lessen in van..tot: [{ id, begin, einde, m }]. Daarna is het rooster niet meer nodig; zo
   * kunnen de lessen bewaard worden (LesOpslag) en later zonder rooster tot dezelfde rijen leiden. */
  function verrijk(lessen, rooster, van, tot) {
    rooster = rooster || [];
    const opId = new Map(), opStart = new Map();
    for (const a of rooster) { const b = new Date(a.start || a.begin); if (a.id != null) opId.set(String(a.id), a); if (!isNaN(b)) opStart.set(b.getTime(), a); }
    for (const l of lessen || []) {
      const a = (l.id != null && opId.get(String(l.id))) || opStart.get(l.begin.getTime());
      l.m = a ? velden(a) : zonderRooster(l); l.los = !a;
    }
    /* Vervallen lessen staan niet bij de getelde lessen (ze tellen nergens mee); ze komen uit hetzelfde rooster. */
    const vervallen = [], metOnderwijstijd = rooster.some((a) => a && a.onderwijstijd != null);
    for (const a of rooster) {
      if (a._metRegistratie || !(a.status === 5 || a.isVervallen === true)) continue;
      const b = new Date(a.start || a.begin), e = new Date(a.einde || a.eind);
      if (isNaN(b) || isNaN(e) || (tot && e > tot) || (van && b < van)) continue;
      if (metOnderwijstijd && a.onderwijstijd == null && !lijst(a.vakken ?? a.vak).length) continue;   // een vervallen gesprek of activiteit is geen les
      vervallen.push({ id: a.id, begin: b, einde: e, m: velden(a) });
    }
    return vervallen;
  }
  const zonderRooster = (l) => ({ vakcode: l.vak, vaknaam: l.vak, docent: "", docentnaam: l.docent || "", lokaal: "", lesuur: "", type: "les", zonderCode: true });

  /* bouw(leerlingen, { van, tot, patronen, periodes })
   * leerlingen: [{ naam, stam, klas, S, rooster }] in de volgorde van de export; S = vzStats(...) of null.
   * In plaats van rooster mag ook vervallen: de lessen in S zijn dan al verrijkt (zie verrijk).
   * Geeft { rijen, lesmomenten, weken, info }. */
  function bouw(leerlingen, { van, tot, patronen = [], periodes = [] } = {}) {
    const pat = patronen.map((p) => String(p).trim().toLowerCase()).filter(Boolean);
    const opAfspraak = (v) => pat.some((p) => v.vakcode.toLowerCase().includes(p) || v.vaknaam.toLowerCase().includes(p));
    const rijen = [];
    leerlingen.forEach((ll, i) => {
      if (!ll.S) return;
      const vervallen = ll.rooster ? verrijk(ll.S.lessen, ll.rooster, van, tot) : ll.vervallen || [];
      const rij = (id, begin, einde, v, extra) => {
        const wk = week(begin);
        rijen.push({ ll: i, id: id ?? "", sleutel: id != null ? `#${id}` : `${begin.getTime()}|${v.vakcode}`, begin, einde, jaar: wk.y, week: wk.w, dag: DAG[begin.getDay()],
          periode: periodeVan(v.vakcode, begin, periodes), ...v, opAfspraak: opAfspraak(v), vervallen: false, los: false, ...extra });
      };
      /* De lessen die vzStats telde: precies deze rijen vormen de cijfers op "Per leerling". */
      for (const l of ll.S.lessen || []) {
        const reg = l.cat === "OK" ? (!l.regs ? "Geen registratie" : /^onbekend(, onbekend)*$/.test(l.regs) ? "Onbekend" : "Aanwezig") : (LABEL[l.cat] || "Onbekend");
        rij(l.id, l.begin, l.einde, l.m || zonderRooster(l), { registratie: reg, reden: l.reden || "", los: l.m ? !!l.los : true });
      }
      for (const x of vervallen) rij(x.id, x.begin, x.einde, x.m, { registratie: "", vervallen: true });
    });

    /* Levert Magister aanwezigheid niet als registratie, dan is vrijwel elke aanwezige les "geen registratie".
     * Dat is dan geen signaal dat er niet verantwoord is: die lessen tellen als aanwezig, en de Toelichting zegt het. */
    const actief = rijen.filter((r) => !r.vervallen);
    const nAanwezig = actief.filter((r) => r.registratie === "Aanwezig").length, nGeen = actief.filter((r) => r.registratie === "Geen registratie").length;
    const zonderAanwezig = nGeen > 0 && nAanwezig < MIN_AANWEZIG * (nAanwezig + nGeen);
    if (zonderAanwezig) for (const r of actief) if (r.registratie === "Geen registratie") { r.registratie = "Aanwezig"; r.aangenomen = true; }

    /* Per lesmoment */
    const groepen = new Map();
    for (const r of rijen) {
      let g = groepen.get(r.sleutel);
      if (!g) { g = { ...r, klassen: new Set(), n: 0, vrij: 0, tel: Object.fromEntries(TELLERS.map((t) => [t, 0])) }; delete g.ll; delete g.registratie; groepen.set(r.sleutel, g); }
      for (const k of String(leerlingen[r.ll].klas || "").split(/\s*[,|]\s*/)) if (k) g.klassen.add(k);
      g.n++;
      if (r.vervallen) continue;
      if (r.registratie === "Vrijgesteld") g.vrij++;
      else if (r.registratie === "Te laat") { g.tel["Aanwezig"]++; g.tel["Te laat"]++; }
      else if (r.registratie === "Onbekend") g.tel["Aanwezig"]++;   // telt in "Per leerling" ook als aanwezig
      else g.tel[r.registratie]++;
    }
    const lesmomenten = [...groepen.values()].map((g) => ({ ...g, klas: [...g.klassen].sort((a, b) => a.localeCompare(b, "nl", { numeric: true })).join("|"), telt: g.n - g.vrij }))
      .sort((a, b) => a.begin - b.begin || a.vakcode.localeCompare(b.vakcode, "nl") || String(a.id).localeCompare(String(b.id)));

    const weken = wekenVan(lesmomenten);

    const door = lesmomenten.filter((m) => !m.vervallen);
    const info = {
      lesmomenten: lesmomenten.length, vervallen: lesmomenten.length - door.length, opAfspraak: door.filter((m) => m.opAfspraak).length,
      perLesmoment: door.length ? Math.round(10 * door.reduce((s, m) => s + m.n, 0) / door.length) / 10 : 0,
      zonderAanwezig, geenRegistratie: zonderAanwezig ? 0 : nGeen, nietInRooster: actief.filter((r) => r.los).length,
      zonderCode: door.filter((m) => m.zonderCode).length, zonderDocent: door.filter((m) => !m.docent).length, zonderLokaal: door.filter((m) => !m.lokaal).length, zonderLesuur: door.filter((m) => !m.lesuur).length,
      opAfspraakVakken: uniek(door.filter((m) => m.opAfspraak).map((m) => m.vakcode)).sort(),
    };
    return { rijen, lesmomenten, weken, info };
  }

  /* Controle: tel de lesmomentrijen per leerling op en vergelijk ze met de cijfers van "Per leerling".
   * cijfers(S.totaal) is de rij zoals die in dat tabblad staat: [lessen in rooster, tellen mee, aanwezig,
   * te laat, gemist, ziek, absent geoorloofd, absent ongeoorloofd, uitgestuurd, vrijgesteld, %].
   * Geeft { ok, verschillen: [{ kolom, leerlingen, totaal }] }, zonder namen. */
  function controle(rijen, leerlingen, cijfers) {
    const KOLOMMEN = [["Lessen (tellen mee)", 1], ["Aanwezig", 2], ["Gemist", 4], ["Ziek", 5], ["Vrijgesteld", 9]];
    const som = leerlingen.map(() => ({ "Lessen (tellen mee)": 0, Aanwezig: 0, Gemist: 0, Ziek: 0, Vrijgesteld: 0 }));
    for (const r of rijen) {
      if (r.vervallen) continue;
      const s = som[r.ll];
      if (r.registratie === "Vrijgesteld") { s.Vrijgesteld++; continue; }
      s["Lessen (tellen mee)"]++;
      if (GEMIST.includes(r.registratie)) { s.Gemist++; if (r.registratie === "Ziek") s.Ziek++; } else s.Aanwezig++;
    }
    const verschillen = [];
    for (const [kolom, i] of KOLOMMEN) {
      let n = 0, totaal = 0;
      leerlingen.forEach((ll, j) => {
        if (!ll.S) return;
        const d = som[j][kolom] - (Number(cijfers(ll.S.totaal)[i]) || 0);
        if (d) { n++; totaal += d; }
      });
      if (n) verschillen.push({ kolom, leerlingen: n, totaal });
    }
    return { ok: !verschillen.length, verschillen };
  }

  /* ---------- tabbladen: rijen voor XLSX.utils.aoa_to_sheet, met de kolombreedtes ---------- */
  const KOP_LESMOMENT = ["Afspraak-ID", "Klas", "Datum", "Week", "Dag", "Begin", "Eind", "Lesuur", "Periode", "Vakcode", "Vaknaam", "Docent", "Docentnaam", "Lokaal", "Type", "Status les", "Op afspraak",
    "Ingeroosterd", "Vrijgesteld", "Telt mee", "Aanwezig", "Te laat", "Ziek", "Absent geoorloofd", "Absent ongeoorloofd", "Uitgestuurd", "Geen registratie", "Aanwezig %"];
  const KOP_WEEK = ["Week", "Eerste lesdag", "Periode", "Vakcode", "Vaknaam", "Docent", "Docentnaam", "Lesmomenten", "Telt mee", "Aanwezig", "Te laat", "Ziek", "Absent geoorloofd", "Absent ongeoorloofd", "Uitgestuurd", "Geen registratie", "Aanwezig %"];
  const KOP_LEERLING = ["Leerling", "Stamnummer", "Klas", "Afspraak-ID", "Datum", "Week", "Dag", "Begin", "Eind", "Periode", "Vakcode", "Vaknaam", "Docent", "Status les", "Op afspraak", "Registratie"];
  const status = (r) => (r.vervallen ? "Vervallen" : "Gaat door"), janee = (b) => (b ? "ja" : "nee");

  function bladLesmoment(lesmomenten) {
    return { breedtes: [12, 12, 11, 6, 5, 7, 7, 7, 8, 11, 28, 10, 26, 10, 10, 11, 11, 12, 11, 9, 9, 8, 6, 11, 12, 11, 11, 11],
      rijen: [KOP_LESMOMENT, ...lesmomenten.map((m) => [m.id, m.klas, datum(m.begin), m.week, m.dag, tijd(m.begin), tijd(m.einde), m.lesuur, m.periode, m.vakcode, m.vaknaam, m.docent, m.docentnaam, m.lokaal, m.type, status(m), janee(m.opAfspraak),
        m.n, m.vrij, m.telt, ...TELLERS.map((t) => m.tel[t]), m.vervallen ? "" : pct(m.tel["Aanwezig"], m.telt - m.tel["Geen registratie"])])] };
  }
  function bladWeek(weken) {
    return { breedtes: [6, 13, 8, 11, 28, 10, 26, 12, 9, 9, 8, 6, 11, 12, 11, 11, 11],
      rijen: [KOP_WEEK, ...weken.map((g) => [g.week, datum(g.maandag), g.periode, g.vakcode, g.vaknaam, g.docent, g.docentnaam, g.lesmomenten, g.telt, ...TELLERS.map((t) => g.tel[t]), pct(g.tel["Aanwezig"], g.telt - g.tel["Geen registratie"])])] };
  }
  /* pseudoniem: naam wordt L01, L02, … in de volgorde van de export (alfabetisch); het stamnummer blijft leeg. */
  function bladLeerling(rijen, leerlingen, pseudoniem) {
    const cijfers = Math.max(2, String(leerlingen.length).length);
    const wie = (i) => (pseudoniem ? ["L" + String(i + 1).padStart(cijfers, "0"), ""] : [leerlingen[i].naam, leerlingen[i].stam ?? ""]);
    const op = rijen.slice().sort((a, b) => a.ll - b.ll || a.begin - b.begin);
    return { breedtes: [pseudoniem ? 10 : 28, 11, 9, 12, 11, 6, 5, 7, 7, 8, 11, 28, 10, 11, 11, 20],
      rijen: [KOP_LEERLING, ...op.map((r) => [...wie(r.ll), leerlingen[r.ll].klas || "", r.id, datum(r.begin), r.week, r.dag, tijd(r.begin), tijd(r.einde), r.periode, r.vakcode, r.vaknaam, r.docent, status(r), janee(r.opAfspraak), r.vervallen ? "" : r.registratie])] };
  }

  /* ---------- Per student per lesmoment (gepseudonimiseerd) ----------
   * codes[i] is het pseudoniem van leerlingen[i] (DtPseudo.codes). Het tabblad bevat geen naam, stamnummer of vrije
   * tekst; de rijen staan op pseudoniem (niet op naam: de volgorde zou anders iets over de naam verraden). */
  const KOP_STUDENT = ["Student", "Klas", "Afspraak-ID", "Datum", "Week", "Dag", "Begin", "Eind", "Periode", "Vakcode", "Vaknaam", "Docent", "Status les", "Op afspraak", "Registratie", "Ziek gemeld na eerdere aanwezigheid"];
  const REGISTRATIES = ["Aanwezig", "Te laat", "Ziek", "Absent geoorloofd", "Absent ongeoorloofd", "Uitgestuurd", "Vrijgesteld", "Geen registratie"];
  /* Precies één van REGISTRATIES. "Onbekend" (een registratie van een soort die Magister niet benoemt) telt in
   * "Per leerling" als aanwezig en staat hier dus als Aanwezig; een vervallen les heeft geen registratie. */
  const registratieVan = (r) => (r.vervallen ? "Geen registratie" : r.registratie === "Onbekend" ? "Aanwezig" : REGISTRATIES.includes(r.registratie) ? r.registratie : "Geen registratie");
  const dagSleutel = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

  function bladStudent(rijen, leerlingen, codes) {
    const op = rijen.filter((r) => codes[r.ll]).sort((a, b) => codes[a.ll].localeCompare(codes[b.ll]) || a.begin - b.begin || String(a.id).localeCompare(String(b.id)));
    /* Ziek gemeld na eerdere aanwezigheid: dezelfde student was die dag eerder in een les Aanwezig of Te laat. */
    const gezien = new Set();   // student + dag met een eerdere aanwezige les
    const uit = [], studenten = new Set(), afspraken = new Set();
    let ziekNa = 0;
    for (const r of op) {
      const reg = registratieVan(r), k = `${r.ll}|${dagSleutel(r.begin)}`;
      const na = !r.vervallen && reg === "Ziek" && gezien.has(k);
      if (na) ziekNa++;
      if (!r.vervallen && (r.registratie === "Aanwezig" || r.registratie === "Te laat")) gezien.add(k);
      studenten.add(r.ll); afspraken.add(r.sleutel);
      uit.push([codes[r.ll], leerlingen[r.ll].klas || "", r.id, datum(r.begin), r.week, r.dag, tijd(r.begin), tijd(r.einde), r.periode, r.vakcode, r.vaknaam, r.docent, status(r), janee(r.opAfspraak), reg, janee(na)]);
    }
    return { breedtes: [12, 9, 12, 11, 6, 5, 7, 7, 8, 11, 28, 10, 11, 11, 20, 18], rijen: [KOP_STUDENT, ...uit],
      info: { studenten: studenten.size, lesmomenten: afspraken.size, rijen: uit.length, ziekNa } };
  }

  /* Controle op het tabblad zelf: tel de rijen per pseudoniem op en vergelijk ze met de cijfers van "Per leerling"
   * (in het geheugen; er komt geen naam in het bestand). Zelfde uitkomst als controle(). */
  function controleStudent(bladRijen, leerlingen, codes, cijfers) {
    const KOLOMMEN = [["Lessen (tellen mee)", 1], ["Aanwezig", 2], ["Gemist", 4], ["Ziek", 5], ["Vrijgesteld", 9]];
    const [kop, ...rest] = bladRijen, iStudent = kop.indexOf("Student"), iStatus = kop.indexOf("Status les"), iReg = kop.indexOf("Registratie");
    const som = new Map();
    for (const r of rest) {
      if (r[iStatus] !== "Gaat door") continue;
      let s = som.get(r[iStudent]);
      if (!s) { s = { "Lessen (tellen mee)": 0, Aanwezig: 0, Gemist: 0, Ziek: 0, Vrijgesteld: 0 }; som.set(r[iStudent], s); }
      if (r[iReg] === "Vrijgesteld") { s.Vrijgesteld++; continue; }
      s["Lessen (tellen mee)"]++;
      if (GEMIST.includes(r[iReg])) { s.Gemist++; if (r[iReg] === "Ziek") s.Ziek++; } else s.Aanwezig++;
    }
    const verschillen = [];
    for (const [kolom, i] of KOLOMMEN) {
      let n = 0, totaal = 0;
      leerlingen.forEach((ll, j) => {
        if (!ll.S) return;
        const d = ((som.get(codes[j]) || {})[kolom] || 0) - (Number(cijfers(ll.S.totaal)[i]) || 0);
        if (d) { n++; totaal += d; }
      });
      if (n) verschillen.push({ kolom, leerlingen: n, totaal });
    }
    return { ok: !verschillen.length, verschillen };
  }

  /* Regels voor het tabblad Toelichting. */
  function toelichting({ info, check, patronen, bladen, klein = null, los = false }) {
    /* los: voor het pseudoniembestand, dat de tabbladen met namen en hun controle niet heeft. */
    const uit = los ? [[""]] : [[""], ["Nieuwe tabbladen", "Per lesmoment: dezelfde lessen en registraties als de tabbladen hierboven, niet opnieuw opgehaald."]];
    if (bladen.lesmoment) uit.push(["Per lesmoment (klas)", "Eén rij per afspraak uit het rooster van de geselecteerde leerlingen, opgeteld over die leerlingen. Bevat geen namen of stamnummers van leerlingen."]);
    if (bladen.week) uit.push(["Per week en vak", "Opgeteld uit Per lesmoment (klas) per week, vakcode en docent. Alleen lessen met Status les = Gaat door en Op afspraak = nee."]);
    if (bladen.leerling) uit.push(["Per leerling per lesmoment", `Eén rij per leerling per afspraak. Alleen voor eigen gebruik, niet om te delen.${bladen.pseudoniem ? " Namen zijn vervangen door L01, L02, … (alfabetisch binnen deze export; de nummering wordt nergens bewaard)." : " Bevat namen en stamnummers."}`]);
    uit.push(
      ["Ingeroosterd", "Aantal geselecteerde leerlingen met deze afspraak in hun rooster."],
      ["Telt mee", "Ingeroosterd min Vrijgesteld. Telt mee = Aanwezig + Ziek + Absent geoorloofd + Absent ongeoorloofd + Uitgestuurd + Geen registratie."],
      ["Aanwezig / Te laat", "Aanwezig is inclusief te laat; Te laat is een deel van Aanwezig."],
      ["Geen registratie", info.zonderAanwezig
        ? "Niet te bepalen: Magister leverde (vrijwel) geen aanwezig-registraties, dus een les zonder registratie is niet te onderscheiden van aanwezig. Die lessen tellen als Aanwezig en deze kolom is 0."
        : "Leerlingen zonder registratie bij de les (aanwezigheid niet verantwoord). In 'Per leerling' tellen deze lessen als aanwezig; hier staan ze apart."],
      ["Aanwezig %", "Aanwezig / (Telt mee − Geen registratie); leeg als de noemer 0 is en bij vervallen lessen."],
      ["Periode", "P1 t/m P4 uit het voorvoegsel van de vakcode (M1 = P1, M2 = P2, …). Zonder voorvoegsel: de eigen periode (zijkolom › Meer › Periodes) waarin de datum valt, anders leeg."],
      ["Vakcode / Vaknaam", "Roostercode en omschrijving uit Magister. Geeft Magister bij een les geen code, dan staat de vaknaam ook in Vakcode."],
      ["Status les", "Gaat door of Vervallen. Een vervallen les telt nergens mee: alleen Ingeroosterd is gevuld. Vervallen lessen staan er alleen in als Magister ze in het rooster meelevert."],
      ["Op afspraak", `ja als de vakcode of vaknaam een van deze patronen bevat (hoofdletters maken niet uit): ${patronen.length ? patronen.join(", ") : "(geen patronen ingesteld)"}. In te stellen in het venster van de export.`],
      ["Op afspraak gemarkeerd", info.opAfspraakVakken.length ? `${info.opAfspraak} lesmomenten, vakken: ${info.opAfspraakVakken.join(", ")}` : "geen lesmomenten"],
      ["Lesmomenten", `${info.lesmomenten} in totaal, waarvan ${info.vervallen} vervallen; gemiddeld ${String(info.perLesmoment).replace(".", ",")} leerlingen per lesmoment.`],
    );
    if (klein && klein.aantal) {
      const n = `${klein.aantal} lesmoment${klein.aantal === 1 ? "" : "en"}`, min = klein.min || MIN_GROEP;
      uit.push(["Kleine aantallen", klein.weg
        ? `${n} met minder dan ${min} ingeroosterde studenten ${klein.aantal === 1 ? "is" : "zijn"} weggelaten uit Per lesmoment (klas) en Per week en vak: zulke rijen zijn bij delen tot personen te herleiden. Uit te zetten in het venster van de export.`
        : `LET OP: ${n} ${klein.aantal === 1 ? "heeft" : "hebben"} minder dan ${min} ingeroosterde studenten. Die rijen zijn bij delen tot personen te herleiden. Zet in het venster van de export "Lesmomenten met minder dan ${min} studenten weglaten uit het klasbestand" aan voordat je dit bestand deelt.`]);
    }
    if (!los) uit.push(["Delen", "De tabbladen Per leerling, Aanwezig per vak en Gemist en ziek per vak bevatten namen en stamnummers. Zonder namen zijn alleen Per lesmoment (klas) en Per week en vak; deel of koppel alleen die tabbladen."]);
    const leeg = [["vakcode", info.zonderCode], ["docent", info.zonderDocent], ["lokaal", info.zonderLokaal], ["lesuur", info.zonderLesuur]].filter((x) => x[1]);
    if (leeg.length) uit.push(["Niet door Magister geleverd", leeg.map(([n, a]) => `${n} bij ${a} lesmomenten`).join("; ") + "."]);
    if (info.nietInRooster) uit.push(["Niet in rooster", `${info.nietInRooster} registraties bij een les die niet (meer) in het rooster van de leerling staat; die staan er als eigen lesmoment in.`]);
    if (los) return uit;
    if (check.ok) uit.push(["Controle", "Controle: lesmomenten sluiten aan op Per leerling"]);
    else {
      uit.push(["Controle", "LET OP: de lesmomenten sluiten niet aan op Per leerling. Verschil per kolom (lesmomenten min Per leerling):"]);
      for (const v of check.verschillen) uit.push([`Verschil ${v.kolom}`, `${v.leerlingen} leerling${v.leerlingen === 1 ? "" : "en"} met een verschil; totaal verschil ${v.totaal > 0 ? "+" : ""}${v.totaal}`]);
    }
    return uit;
  }

  /* Het tabblad Toelichting van het pseudoniembestand: bovenaan waar het bestand voor is en hoe het gemaakt is.
   * De sleutel zelf staat er niet in, alleen zijn vingerafdruk. */
  const AVG = "Gepseudonimiseerde persoonsgegevens (AVG). Bevat gezondheidsgegevens (ziekmeldingen). Alleen voor studiebegeleiding en verzuimbeleid binnen de eigen opleidingen. Niet delen, niet langer bewaren dan nodig.";
  function toelichtingPseudo({ student, info, check, patronen, periode, vingerafdruk, lengte = 6, zonderStam = 0, nietOpgehaald = 0, versie = "" }) {
    const nl = (d) => d.toLocaleDateString("nl-NL");
    const uit = [["Toelichting"], [""],
      ["Let op", AVG],
      ["Studenten", student.studenten],
      ["Lesmomenten", `${student.lesmomenten} afspraken, ${student.rijen} rijen (één per student per afspraak)`],
      ["Periode", `${periode.naam}: ${nl(periode.van)} t/m ${nl(periode.tot)}`],
      ["Vingerafdruk sleutel", `${vingerafdruk} (de eerste 8 tekens van SHA-256 van de sleutel; de sleutel zelf staat niet in dit bestand). Twee exports met dezelfde vingerafdruk gebruiken dezelfde pseudoniemen.`],
    ];
    if (check.ok) uit.push(["Controle", "Controle: de tellingen per student in Per student per lesmoment sluiten aan op Per leerling (nagerekend in het geheugen; dat tabblad met namen staat niet in dit bestand)."]);
    else {
      uit.push(["Controle", "LET OP: de tellingen per student sluiten niet aan op Per leerling. Verschil per kolom (dit tabblad min Per leerling):"]);
      for (const v of check.verschillen) uit.push([`Verschil ${v.kolom}`, `${v.leerlingen} student${v.leerlingen === 1 ? "" : "en"} met een verschil; totaal verschil ${v.totaal > 0 ? "+" : ""}${v.totaal}`]);
    }
    uit.push([""],
      ["Student", `Pseudoniem: S- plus de eerste ${lengte} tekens van HMAC-SHA256(sleutel, stamnummer). Dezelfde student houdt dezelfde code zolang de sleutel dezelfde is. Terugzoeken kan alleen met de sleutel, in de zijkolom van Docent Tools (Pseudoniem opzoeken); er bestaat geen lijst van pseudoniem naar naam.`]);
    if (lengte > 6) uit.push(["Langere pseudoniemen", `In deze export kwamen twee studenten op dezelfde 6 tekens uit. Daarom hebben alle pseudoniemen in dit bestand ${lengte} tekens; de eerste 6 zijn gelijk aan die in andere exports.`]);
    if (zonderStam) uit.push(["Zonder stamnummer", `Bij ${zonderStam} student${zonderStam === 1 ? "" : "en"} leverde Magister geen stamnummer; hun pseudoniem is afgeleid van het Magister-nummer en is alleen te vergelijken met exports waarin het stamnummer ook ontbrak.`]);
    if (nietOpgehaald) uit.push(["Niet opgehaald", `Van ${nietOpgehaald} student${nietOpgehaald === 1 ? "" : "en"} waren de gegevens niet op te halen; die ${nietOpgehaald === 1 ? "staat" : "staan"} niet in dit bestand.`]);
    uit.push(
      ["Niet in dit bestand", "Naam, stamnummer, geboortedatum, e-mail, opmerkingen of vrije tekst bij registraties, reden van ziekte, wie de ziekmelding deed, zorg- of begeleidingsinformatie en foto's."],
      ["Registratie", `Precies één van: ${REGISTRATIES.join(", ")}. Te laat telt als aanwezig. Een vervallen les (Status les = Vervallen) heeft Geen registratie en telt nergens mee.`],
      ["Geen registratie", info.zonderAanwezig
        ? "Niet te bepalen: Magister leverde (vrijwel) geen aanwezig-registraties, dus een les zonder registratie is niet te onderscheiden van aanwezig. Die lessen staan als Aanwezig."
        : "De aanwezigheid is bij deze les niet verantwoord. In de tellingen per student telt zo'n les als aanwezig."],
      ["Ziek gemeld na eerdere aanwezigheid", `ja als de student dezelfde dag eerder in een les Aanwezig of Te laat was en bij deze les Ziek is; anders nee. In deze export: ${student.ziekNa} keer.${info.zonderAanwezig ? " Let op: aanwezigheid is hier aangenomen bij lessen zonder registratie (zie Geen registratie)." : ""}`],
      ["Klas", "De stamklas van de student."],
      ["Per lesmoment (klas) en Per week en vak", "Dezelfde lessen, opgeteld over de studenten. In dit bestand staan alle lesmomenten, ook die met minder dan 5 studenten."],
      ...toelichting({ info, check, patronen, bladen: { lesmoment: true, week: true }, los: true }).slice(1),
      ["Gemaakt op", new Date().toLocaleString("nl-NL")], ["Gemaakt met", `Docent Tools voor Magister ${versie}`]);
    return uit;
  }

  return { velden, verrijk, periodeVan, bouw, wekenVan, isKlein, MIN_GROEP, controle, controleStudent, bladLesmoment, bladWeek, bladLeerling, bladStudent, toelichting, toelichtingPseudo, KOP_LESMOMENT, KOP_WEEK, KOP_LEERLING, KOP_STUDENT, REGISTRATIES, AVG };
})();
