/* Dossier-export: de rekenkant (dossier.js haalt op en tekent).
 *
 * Maakt van wat Magister teruggeeft de bestanden van de export: per student een leesbaar dossier (HTML), een
 * Excel-bestand en de ruwe gegevens, plus één overzicht over alle studenten. Alles in één zip-bestand.
 *
 * Een logboekitem zoals Magisters eigen logboek (magister-lvs) het gebruikt:
 *   formulierType.naam, omschrijving, eigenaar (wie het plaatste), aangemaaktOp, verlooptOp, inhoud (HTML),
 *   waarden (de formuliervelden, per datafield), bovenliggendeId (reactie op), isGelezen, heeftPrioriteit,
 *   isAfgerond, links.self / type / leerlingen / toegangen / geschiedenis.
 *   links.type geeft het formulier: layout[].properties[] met type (Groep, Tekst, Memo, Datum, Logisch, Keuzelijst,
 *   Lookup, Bestand, Bedrag, Getal, Tijd), titel, caption, datafield en (bij een groep) properties.
 *   links.geschiedenis geeft per wijziging uitgevoerdOp, persoon en actie; links.toegangen de rollen (rol.naam).
 *
 * Geen DOM en geen Magister: dit bestand werkt ook in Node (tests). */
var DtDossier = (() => {
  "use strict";
  const MAX_CEL = 32000;   // Excel kan 32.767 tekens in een cel hebben
  const CAT = { OK: "aanwezig", TL: "te laat", ZK: "ziek", AB_OK: "absent, geoorloofd", AB_NO: "absent, ongeoorloofd", UI: "uitgestuurd", VR: "vrijgesteld" };
  const TEKENS = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", euro: "€", hellip: "…", ndash: "–", mdash: "—", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”",
    eacute: "é", egrave: "è", euml: "ë", ecirc: "ê", iuml: "ï", ouml: "ö", uuml: "ü", aacute: "á", agrave: "à", auml: "ä", ccedil: "ç", oacute: "ó", iacute: "í", uacute: "ú" };

  const p2 = (n) => String(n).padStart(2, "0");
  /* Een datum uit Magister als Date, of null. */
  function datum(v) { if (v == null || v === "") return null; const d = v instanceof Date ? v : new Date(v); return isNaN(d) ? null : d; }
  function dmj(v) { const d = datum(v); return d ? `${p2(d.getDate())}-${p2(d.getMonth() + 1)}-${d.getFullYear()}` : ""; }
  function dmjt(v) { const d = datum(v); return d ? `${dmj(d)} ${p2(d.getHours())}:${p2(d.getMinutes())}` : ""; }
  function uur(v) { const d = datum(v); return d ? `${p2(d.getHours())}:${p2(d.getMinutes())}` : ""; }
  function ymd(d) { return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; }
  /* Een datum met tijd als Excel-cel (een getal met opmaak), zodat sorteren en filteren op datum werkt. */
  function cel(v, tijd = true) {
    const d = datum(v); if (!d) return "";
    const dagen = (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), tijd ? d.getHours() : 0, tijd ? d.getMinutes() : 0) - Date.UTC(1899, 11, 30)) / 864e5;
    return { t: "n", v: dagen, z: tijd ? "dd-mm-yyyy hh:mm" : "dd-mm-yyyy" };
  }
  function kort(s) { s = String(s ?? ""); return s.length > MAX_CEL ? `${s.slice(0, MAX_CEL)} … (ingekort: de volledige tekst staat in Dossier.html)` : s; }
  function jaNee(v) { return v === true ? "ja" : v === false ? "nee" : ""; }

  /* HTML uit Magister (de inhoud van een logboekitem, een memoveld) als platte tekst, zoals Magisters eigen
   * afdruk doet: regeleinden blijven, opmaak vervalt. De ruwe HTML staat in "Ruwe gegevens.json". */
  function tekst(html) {
    let t = String(html ?? "");
    if (!/[<&]/.test(t)) return t.trim();
    t = t.replace(/\r/g, "").replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, "")
      .replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>/gi, "\n\n").replace(/<\/(div|li|tr|h[1-6])>/gi, "\n").replace(/<li[^>]*>/gi, "• ").replace(/<[^>]+>/g, "");
    t = t.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (heel, k) => {
      if (k[0] === "#") { const n = /^#x/i.test(k) ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : heel; }
      return TEKENS[k.toLowerCase()] ?? heel;
    });
    return t.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  }

  /* De naam van een persoon (leerling of medewerker) uit Magister. */
  function persoon(p) {
    if (p == null) return "";
    if (typeof p !== "object") return String(p).trim();
    const q = p.persoon || p.medewerker || p;
    const naam = [q.roepnaam || q.voornaam || q.voorletters, q.tussenvoegsel, q.achternaam].filter(Boolean).join(" ");
    return String(naam || q.volledigeNaam || q.weergavenaam || q.naam || q.omschrijving || q.code || "").trim();
  }
  /* Een naam of omschrijving uit iets dat een tekst of een object kan zijn (studie, groep, lesperiode, rol). */
  function naamVan(x) {
    if (x == null) return "";
    if (typeof x !== "object") return String(x);
    if (Array.isArray(x)) return x.map(naamVan).filter(Boolean).join(", ");
    return String(x.omschrijving ?? x.naam ?? x.code ?? x.afkorting ?? "");
  }
  function lijst(x) { return Array.isArray(x) ? x : Array.isArray(x?.items) ? x.items : []; }

  /* De waarde van één formulierveld als tekst, per soort veld zoals Magisters eigen afdruk. */
  function waarde(type, v, bestand = null) {
    if (type === "Logisch") return v ? "ja" : "nee";
    if (v == null || v === "") return "";
    switch (type) {
      case "Bedrag": return typeof v === "number" ? `€ ${v.toFixed(2).replace(".", ",")}` : String(v);
      case "Bestand": return String(bestand?.naam || v.omschrijving || v.naam || "bijlage");
      case "Datum": return dmj(v) || String(v);
      case "Memo": return tekst(v);
      case "Lookup": return v?.persoon ? persoon(v.persoon) : naamVan(v);
    }
    if (typeof v !== "object") return typeof v === "string" && /<[a-z][^>]*>/i.test(v) ? tekst(v) : String(v);
    return naamVan(v) || persoon(v) || JSON.stringify(v);
  }

  /* De ingevulde formuliervelden van een logboekitem: [{ groep, titel, type, waarde }], in de volgorde van het
   * formulier. Een waarde die niet in het formulier staat komt achteraan, zodat er niets wegvalt.
   * bestanden: de gegevens van bijlagen, per adres (links.self.href van de waarde). */
  function velden(formulier, waarden, bestanden = {}) {
    const uit = [], gezien = new Set(), w = waarden && typeof waarden === "object" ? waarden : {};
    const doe = (p, groep) => {
      if (!p || typeof p !== "object") return;
      if (p.type === "Groep" || Array.isArray(p.properties)) { for (const q of p.properties || []) doe(q, p.caption || p.titel || groep); return; }
      const k = p.datafield; if (k == null) return;
      gezien.add(k);
      const v = w[k];
      if (v == null || v === "") return;
      uit.push({ groep: groep || "", titel: String(p.titel || p.caption || k), type: String(p.type || ""), waarde: waarde(p.type, v, bestanden[v?.links?.self?.href]) });
    };
    for (const blok of lijst(formulier?.layout)) for (const p of blok?.properties || []) doe(p, "");
    for (const [k, v] of Object.entries(w)) {
      if (gezien.has(k) || v == null || v === "") continue;
      uit.push({ groep: "", titel: k, type: "", waarde: waarde(v?.links?.self ? "Bestand" : "", v, bestanden[v?.links?.self?.href]) });
    }
    return uit;
  }

  /* Eén logboekitem, klaar om te tonen. e = { item, formulier, geschiedenis, toegangen, leerlingen, bestanden }:
   * het item zoals Magister het geeft (lijst en detail samengevoegd) en wat er los bij is opgehaald. */
  function logboekItem(e) {
    const x = e?.item || {};
    const bestanden = e?.bestanden || {};
    return {
      id: x.id ?? null,
      type: String(x.formulierType?.naam || x.formuliertype?.naam || x.formulierTypeNaam || "Logboek"),
      omschrijving: String(x.omschrijving ?? x.titel ?? ""),
      eigenaar: persoon(x.eigenaar ?? x.auteur ?? x.aangemaaktDoor),
      op: datum(x.aangemaaktOp ?? x.datum),
      verloopt: datum(x.verlooptOp),
      prioriteit: x.heeftPrioriteit === true,
      afgerond: typeof x.isAfgerond === "boolean" ? x.isAfgerond : null,
      gelezen: typeof x.isGelezen === "boolean" ? x.isGelezen : null,
      ouder: x.bovenliggendeId ?? null,
      inhoud: tekst(x.inhoud),
      velden: velden(e?.formulier, x.waarden, bestanden),
      bijlagen: Object.values(bestanden).filter(Boolean).map((b) => ({ naam: String(b.naam || "bijlage"), grootte: b.grootte ?? null, type: String(b.contentType || "") })),
      historie: lijst(e?.geschiedenis).map((h) => ({ op: datum(h.uitgevoerdOp), wie: persoon(h.persoon), actie: String(h.actie ?? "") })).sort((a, b) => (a.op || 0) - (b.op || 0)),
      toegang: lijst(e?.toegangen).map((t) => naamVan(t.rol ?? t)).filter(Boolean).sort((a, b) => a.localeCompare(b, "nl")),
      leerlingen: lijst(e?.leerlingen).map(persoon).filter(Boolean),
    };
  }
  /* Alle items van een student, nieuwste eerst; `reactieOp` is de omschrijving van het bovenliggende item. */
  function logboek(entries) {
    const items = (entries || []).map(logboekItem).sort((a, b) => (b.op || 0) - (a.op || 0));
    const opId = new Map(items.filter((i) => i.id != null).map((i) => [String(i.id), i]));
    for (const i of items) { const o = i.ouder != null ? opId.get(String(i.ouder)) : null; i.reactieOp = o ? `${o.type}: ${o.omschrijving} (${dmj(o.op)})` : i.ouder != null ? `item ${i.ouder}` : ""; }
    return items;
  }

  /* De schooljaren die worden geëxporteerd, nieuwste eerst: vanaf het jaar van de vroegste inschrijving,
   * en minstens `minimaal` jaren (Magister geeft niet altijd alle inschrijvingen terug), hooguit `maximaal`.
   * alleenNu: alleen het lopende schooljaar. Elk { naam, van, tot, loopt, voorInschrijving }; voorInschrijving:
   * een jaar van vóór de vroegste bekende inschrijving, waarin dus niets hoeft te staan. */
  function schooljaren(aanmeldingen, nu = new Date(), { alleenNu = false, minimaal = 4, maximaal = 10 } = {}) {
    const sj = (d) => d.getFullYear() - (d.getMonth() < 7 ? 1 : 0), dit = sj(nu);
    const begin = lijst(aanmeldingen).map((a) => datum(a?.begin ?? a?.start)).filter(Boolean).map(sj).filter((y) => y <= dit).sort((a, b) => a - b)[0];
    const eerste = alleenNu ? dit : Math.max(dit - maximaal + 1, Math.min(begin ?? dit, dit - minimaal + 1));
    const uit = [];
    for (let y = dit; y >= eerste; y--) {
      const einde = new Date(y + 1, 6, 31, 23, 59, 59);
      uit.push({ naam: `${y}–${y + 1}`, van: new Date(y, 7, 1), tot: y === dit && nu < einde ? nu : einde, loopt: y === dit, voorInschrijving: y < (begin ?? dit) });
    }
    return uit;
  }

  /* ---------- Excel ---------- */
  /* kol: de kolommen van de aanwezigheidsexport, zodat de cijfers overal dezelfde zijn:
   *   { KOP: [...], KB: [...breedtes], cijfers: (groep uit vzStats) => [...] } (aanwezigexport.js). */
  const KOP_LOGBOEK = ["Aangemaakt op", "Type", "Omschrijving", "Geplaatst door", "Verloopt op", "Prioriteit", "Afgerond", "Gelezen", "Reactie op", "Ook bij", "Inhoud", "Velden", "Bijlagen", "Toegang", "Laatst gewijzigd", "Gewijzigd door", "Aantal wijzigingen", "Id"];
  const BREED_LOGBOEK = [17, 24, 34, 24, 12, 9, 9, 8, 30, 24, 70, 50, 24, 24, 17, 24, 10, 10];
  function rijLogboek(i) {
    const laatste = i.historie[i.historie.length - 1];
    return [cel(i.op), i.type, i.omschrijving, i.eigenaar, cel(i.verloopt, false), i.prioriteit ? "ja" : "", jaNee(i.afgerond), jaNee(i.gelezen), i.reactieOp || "", i.leerlingen.join(", "),
      kort(i.inhoud), kort(i.velden.map((v) => `${v.groep ? `${v.groep} › ` : ""}${v.titel}: ${v.waarde}`).join("\n")), i.bijlagen.map((b) => b.naam).join(", "), i.toegang.join(", "),
      laatste ? cel(laatste.op) : "", laatste ? laatste.wie : "", i.historie.length || "", i.id ?? ""];
  }

  /* De tabbladen van het Excel-bestand van één student: [[titel, rijen, breedtes, filter], …].
   * d = { leerling: { naam, stam, klas, opleiding }, items (logboek()), jaren: [{ naam, van, tot, S }],
   *       aanmeldingen, fouten: [...], gemaakt: { op, door, versie } }. S is het antwoord van vzStats, of null. */
  function bladenStudent(d, kol) {
    const L = d.leerling, items = d.items || [], jaren = (d.jaren || []).filter((j) => j.S);
    const sam = [["Student", L.naam], ["Stamnummer", L.stam], ["Klas", L.klas], ["Opleiding", L.opleiding || ""], ["Gemaakt op", dmjt(d.gemaakt?.op)], ["Gemaakt door", d.gemaakt?.door || ""], [""],
      ["Logboekitems", items.length], ["Eerste logboekitem", items.length ? cel(items[items.length - 1].op) : ""], ["Laatste logboekitem", items.length ? cel(items[0].op) : ""], [""],
      ["Schooljaar", ...kol.KOP], ...jaren.map((j) => [j.naam, ...kol.cijfers(j.S.totaal)])];
    if (d.fouten?.length) sam.push([""], ["Niet opgehaald"], ...d.fouten.map((f) => [f]));
    const uit = [["Samenvatting", sam, [20, 26, ...kol.KB.slice(1)], false]];
    uit.push(["Logboek", [KOP_LOGBOEK, ...items.map(rijLogboek)], BREED_LOGBOEK, true]);
    const kopItem = ["Aangemaakt op", "Type", "Omschrijving"], item = (i) => [cel(i.op), i.type, i.omschrijving];
    uit.push(["Logboek velden", [[...kopItem, "Groep", "Veld", "Waarde", "Id"], ...items.flatMap((i) => i.velden.map((v) => [...item(i), v.groep, v.titel, kort(v.waarde), i.id ?? ""]))], [17, 24, 34, 22, 30, 70, 10], true]);
    uit.push(["Logboek geschiedenis", [[...kopItem, "Uitgevoerd op", "Gebruiker", "Actie", "Id"], ...items.flatMap((i) => i.historie.map((h) => [...item(i), cel(h.op), h.wie, h.actie, i.id ?? ""]))], [17, 24, 34, 17, 26, 40, 10], true]);
    const am = lijst(d.aanmeldingen);
    if (am.length) uit.push(["Inschrijvingen", [["Opleiding", "Groep", "Lesperiode", "Begin", "Einde", "Hoofdaanmelding"],
      ...am.map((a) => [naamVan(a.studie), naamVan(a.groep), naamVan(a.lesperiode), cel(a.begin ?? a.start, false), cel(a.einde ?? a.eind, false), jaNee(a.isHoofdAanmelding)])], [34, 14, 16, 12, 12, 16], true]);
    uit.push(["Verzuim per vak", [["Schooljaar", "Vak", "Docent", ...kol.KOP], ...jaren.flatMap((j) => j.S.vakken.map((g) => [j.naam, g.label, g.sub || "", ...kol.cijfers(g)]))], [12, 32, 26, ...kol.KB], true]);
    uit.push(["Verzuim per maand", [["Schooljaar", "Jaar", "Maand", ...kol.KOP], ...jaren.flatMap((j) => j.S.maanden.map((m) => [j.naam, m.y, m.label, ...kol.cijfers(m)]))], [12, 8, 8, ...kol.KB], true]);
    uit.push(["Lessen", [["Schooljaar", "Datum", "Begin", "Einde", "Vak", "Docent", "Telt als", "Registraties", "Reden"],
      ...jaren.flatMap((j) => (j.S.lessen || []).map((l) => [j.naam, cel(l.begin, false), uur(l.begin), uur(l.einde), l.vak, l.docent || "", CAT[l.cat] || l.cat, l.regs || "", l.reden || ""]))], [12, 11, 7, 7, 30, 26, 20, 40, 30], true]);
    uit.push(["Toelichting", toelichting(d.gemaakt), [26, 100], false]);
    return uit;
  }

  /* Het overzicht over alle studenten: één regel per student, alle logboekitems onder elkaar en het verzuim per
   * schooljaar. studenten: [{ leerling, items, jaren, fouten }]. */
  function bladenOverzicht(studenten, kol, gemaakt) {
    const wie = (s) => [s.leerling.naam, s.leerling.stam, s.leerling.klas];
    const nu = (s) => (s.jaren || []).find((j) => j.loopt && j.S);
    const kopS = ["Student", "Stamnummer", "Klas", "Logboekitems", "Laatste logboekitem", ...kol.KOP.map((k) => `${k} (dit schooljaar)`), "Niet opgehaald"];
    return [
      ["Studenten", [kopS, ...studenten.map((s) => [...wie(s), s.items.length, s.items.length ? cel(s.items[0].op) : "", ...kol.cijfers(nu(s)?.S.totaal), (s.fouten || []).join("; ")])], [28, 11, 9, 12, 17, ...kol.KB.map((b) => b + 8), 50], true],
      ["Logboek", [["Student", "Stamnummer", "Klas", ...KOP_LOGBOEK], ...studenten.flatMap((s) => s.items.map((i) => [...wie(s), ...rijLogboek(i)]))], [28, 11, 9, ...BREED_LOGBOEK], true],
      ["Verzuim per schooljaar", [["Student", "Stamnummer", "Klas", "Schooljaar", ...kol.KOP], ...studenten.flatMap((s) => (s.jaren || []).filter((j) => j.S).map((j) => [...wie(s), j.naam, ...kol.cijfers(j.S.totaal)]))], [28, 11, 9, 12, ...kol.KB], true],
      ["Toelichting", toelichting(gemaakt), [26, 100], false],
    ];
  }

  function toelichting(gemaakt) {
    return [["Toelichting"], [""],
      ["Bron", "Logboek, registraties en rooster uit Magister, opgehaald met je eigen sessie. Je ziet alleen wat jij in Magister mag zien."],
      ["Vertrouwelijk", "Dit bestand bevat begeleidingsgegevens van studenten. Bewaar het op een plek die alleen jij kunt openen en deel het niet."],
      ["Geplaatst door", "De eigenaar van het logboekitem in Magister: wie het heeft aangemaakt."],
      ["Geschiedenis", "Per wijziging van een logboekitem: wanneer, door wie en wat (tabblad Logboek geschiedenis)."],
      ["Velden", "De ingevulde velden van het formulier bij het logboekitem. Lege velden staan er niet bij."],
      ["Bijlagen", "Alleen de naam van een bijlage staat in de export; het bestand zelf blijft in Magister."],
      ["Verzuim", "Dezelfde telling als het tabblad Inzicht: gemist = ziek + absent + uitgestuurd; te laat telt als aanwezig; vrijgesteld telt niet mee."],
      ["Schooljaar", "Van 1 augustus tot en met 31 juli; het lopende schooljaar tot vandaag."],
      ["Ruwe gegevens", "In de map van de student staat ook Ruwe gegevens.json: alles wat Magister teruggaf, ongewijzigd."],
      ["Gemaakt op", dmjt(gemaakt?.op)], ["Gemaakt door", gemaakt?.door || ""], ["Gemaakt met", `Docent Tools voor Magister ${gemaakt?.versie || ""}`]];
  }

  /* ---------- het dossier (HTML) ---------- */
  const esc = (s) => String(s ?? "").replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c]));
  const STIJL = `
    :root { color-scheme: light; }
    * { box-sizing: border-box; }
    body { margin: 0; padding: 32px 20px 60px; background: #f4f5f7; color: #1c1f24; font: 15px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif; }
    main { max-width: 920px; margin: 0 auto; }
    h1 { margin: 0 0 4px; font-size: 28px; line-height: 1.2; }
    h2 { margin: 40px 0 12px; font-size: 20px; border-bottom: 2px solid #1c1f24; padding-bottom: 6px; }
    h3 { margin: 24px 0 8px; font-size: 16px; }
    .kop p { margin: 0; color: #5a616b; }
    .let { margin: 16px 0 0; padding: 10px 14px; border-left: 4px solid #c2410c; background: #fff7ed; }
    .let ul { margin: 6px 0 0; padding-left: 20px; }
    nav { margin: 16px 0 0; font-size: 14px; }
    nav a { margin-right: 14px; }
    a { color: #0b5cad; }
    table { width: 100%; border-collapse: collapse; background: #fff; font-size: 13px; font-variant-numeric: tabular-nums; }
    th, td { padding: 6px 8px; border: 1px solid #d9dce1; text-align: left; vertical-align: top; }
    th { background: #eceef1; font-weight: 600; }
    td.g, th.g { text-align: right; }
    td.g { white-space: nowrap; }
    .scroll { overflow-x: auto; }
    details { margin: 8px 0; }
    summary { cursor: pointer; font-weight: 600; padding: 4px 0; }
    article { margin: 0 0 14px; padding: 16px 18px; background: #fff; border: 1px solid #d9dce1; border-radius: 8px; break-inside: avoid; }
    article header { display: flex; flex-wrap: wrap; gap: 4px 16px; justify-content: space-between; align-items: baseline; }
    article h3 { margin: 0; }
    .type { display: block; font-size: 12px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: #5a616b; }
    .meta { margin: 6px 0 0; color: #5a616b; font-size: 13px; }
    .meta b { color: #1c1f24; font-weight: 600; }
    .merk { display: inline-block; margin-right: 6px; padding: 0 7px; border-radius: 999px; background: #eceef1; font-size: 12px; }
    .merk.hoog { background: #fee2e2; color: #991b1b; }
    .inhoud { margin: 12px 0 0; white-space: pre-wrap; overflow-wrap: anywhere; }
    dl { margin: 12px 0 0; display: grid; grid-template-columns: minmax(140px, 220px) 1fr; gap: 4px 14px; font-size: 14px; }
    dt { color: #5a616b; }
    dd { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
    dl .groep { grid-column: 1 / -1; margin-top: 8px; font-weight: 600; color: #1c1f24; }
    article details { margin: 10px 0 0; font-size: 13px; }
    .leeg { color: #5a616b; }
    footer { margin-top: 40px; color: #5a616b; font-size: 12px; }
    @media print { body { background: #fff; padding: 0; } article { border-color: #999; } nav { display: none; } }
  `;
  /* Een cel uit kol.cijfers als tekst: een percentage staat daar als { v: 0,87, z: "0%" }. */
  const getal = (c) => (c && typeof c === "object" ? `${Math.round(c.v * 100)}%` : String(c ?? ""));
  function tabel(kop, rijen, getallenVanaf = 1) {
    const k = (i) => (i >= getallenVanaf ? ' class="g"' : "");
    return `<div class="scroll"><table><thead><tr>${kop.map((c, i) => `<th${k(i)}>${esc(c)}</th>`).join("")}</tr></thead><tbody>${rijen.map((r) => `<tr>${r.map((c, i) => `<td${k(i)}>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  function itemHtml(i) {
    const merken = [i.prioriteit ? '<span class="merk hoog">prioriteit</span>' : "", i.afgerond === true ? '<span class="merk">afgerond</span>' : "", i.gelezen === false ? '<span class="merk">ongelezen</span>' : ""].join("");
    let groep = null;
    const dl = i.velden.map((v) => { const g = v.groep !== groep && v.groep ? `<div class="groep">${esc(v.groep)}</div>` : ""; groep = v.groep; return `${g}<dt>${esc(v.titel)}</dt><dd>${esc(v.waarde)}</dd>`; }).join("");
    const meta = [`<b>Geplaatst door</b> ${esc(i.eigenaar || "onbekend")}`, `<b>op</b> ${esc(dmjt(i.op) || "onbekend")}`, i.verloopt ? `<b>verloopt</b> ${esc(dmj(i.verloopt))}` : "",
      i.reactieOp ? `<b>reactie op</b> ${esc(i.reactieOp)}` : "", i.leerlingen.length > 1 ? `<b>ook bij</b> ${esc(i.leerlingen.join(", "))}` : ""].filter(Boolean).join(" · ");
    return `<article><header><h3><span class="type">${esc(i.type)}</span>${esc(i.omschrijving || "(zonder omschrijving)")}</h3><span>${merken}</span></header>
      <p class="meta">${meta}</p>
      ${i.inhoud ? `<div class="inhoud">${esc(i.inhoud)}</div>` : ""}
      ${dl ? `<dl>${dl}</dl>` : ""}
      ${i.bijlagen.length ? `<p class="meta"><b>Bijlagen</b> (alleen de naam; het bestand staat in Magister): ${esc(i.bijlagen.map((b) => b.naam).join(", "))}</p>` : ""}
      ${i.toegang.length ? `<p class="meta"><b>Toegang</b> ${esc(i.toegang.join(", "))}</p>` : ""}
      ${i.historie.length ? `<details><summary>Geschiedenis (${i.historie.length})</summary>${tabel(["Wanneer", "Wie", "Wat"], i.historie.map((h) => [dmjt(h.op), h.wie, h.actie]), 9)}</details>` : ""}
    </article>`;
  }
  /* Het dossier van één student als los HTML-bestand: zonder scripts en zonder iets van buiten, dus ook zonder
   * internet te openen en af te drukken. d: zie bladenStudent. */
  function html(d, kol) {
    const L = d.leerling, items = d.items || [], jaren = (d.jaren || []).filter((j) => j.S);
    const verzuim = jaren.length ? tabel(["Schooljaar", ...kol.KOP], jaren.map((j) => [j.naam, ...kol.cijfers(j.S.totaal).map(getal)])) + jaren.map((j) => {
      const reg = (j.S.lessen || []).filter((l) => l.cat !== "OK");
      return `<h3>${esc(j.naam)}</h3>
        <details><summary>Per vak</summary>${tabel(["Vak", ...kol.KOP], j.S.vakken.map((g) => [g.sub ? `${g.label} (${g.sub})` : g.label, ...kol.cijfers(g).map(getal)]))}</details>
        <details><summary>Per maand</summary>${tabel(["Maand", ...kol.KOP], j.S.maanden.map((m) => [`${m.label} ${m.y}`, ...kol.cijfers(m).map(getal)]))}</details>
        <details><summary>Registraties (${reg.length})</summary>${reg.length ? tabel(["Datum", "Tijd", "Vak", "Docent", "Telt als", "Registraties", "Reden"], reg.map((l) => [dmj(l.begin), `${uur(l.begin)}–${uur(l.einde)}`, l.vak, l.docent || "", CAT[l.cat] || l.cat, l.regs || "", l.reden || ""]), 9) : '<p class="leeg">Geen registraties.</p>'}</details>`;
    }).join("") : '<p class="leeg">Geen verzuimgegevens opgehaald.</p>';
    return `<!DOCTYPE html>
<html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(`Dossier ${L.naam}`)}</title><style>${STIJL}</style></head>
<body><main>
<div class="kop"><h1>${esc(L.naam)}</h1>
<p>${esc([L.stam ? `Stamnummer ${L.stam}` : "", L.klas ? `Klas ${L.klas}` : "", L.opleiding].filter(Boolean).join(" · "))}</p>
<p>Export uit Magister van ${esc(dmjt(d.gemaakt?.op))}${d.gemaakt?.door ? `, gemaakt door ${esc(d.gemaakt.door)}` : ""}. Vertrouwelijk.</p></div>
${d.fouten?.length ? `<div class="let"><strong>Niet alles is opgehaald.</strong><ul>${d.fouten.map((f) => `<li>${esc(f)}</li>`).join("")}</ul></div>` : ""}
<nav><a href="#verzuim">Verzuim</a><a href="#logboek">Logboek (${items.length})</a></nav>
<h2 id="verzuim">Verzuim</h2>
${verzuim}
<h2 id="logboek">Logboek (${items.length})</h2>
${items.length ? items.map(itemHtml).join("\n") : '<p class="leeg">Geen logboekitems opgehaald.</p>'}
<footer>Gemaakt met Docent Tools voor Magister ${esc(d.gemaakt?.versie || "")}. Dezelfde gegevens staan als tabellen in Gegevens.xlsx; alles wat Magister teruggaf staat ongewijzigd in Ruwe gegevens.json.</footer>
</main></body></html>`;
  }

  /* ---------- zip ---------- */
  /* Een naam voor een bestand of map: zonder tekens die Windows of macOS weigeren. */
  function bestandsnaam(s) { return String(s ?? "").replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "-").replace(/\s+/g, " ").replace(/^[ .-]+|[ .-]+$/g, "").slice(0, 100) || "naamloos"; }
  /* De map van een student in de zip: "Naam (stamnummer)", uniek binnen `gebruikt` (een Set). */
  function mapNaam(l, gebruikt) {
    const basis = bestandsnaam(`${l.naam || "Student"}${l.stam ? ` (${l.stam})` : ""}`);
    let naam = basis, n = 2;
    while (gebruikt.has(naam.toLowerCase())) naam = `${basis} ${n++}`;
    gebruikt.add(naam.toLowerCase());
    return naam;
  }
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  async function krimp(b) {
    if (typeof CompressionStream === "undefined" || b.length < 128) return null;
    try { return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer()); } catch { return null; }
  }
  /* Een zip-bestand uit [{ naam: "map/bestand.txt", data: Uint8Array of tekst }]: de delen, in volgorde, voor een
   * Blob. Zelf geschreven omdat de zip van SheetJS namen met accenten verminkt en geen datum meegeeft. Namen staan
   * in UTF-8; inhoud wordt gecomprimeerd als de browser dat kan. "Gemaakt op Unix" (0x0314, rechten 644) omdat
   * unzip op de Mac namen met accenten anders als DOS-tekens leest en de map niet kan aanmaken. */
  async function zip(bestanden, nu = new Date()) {
    const enc = new TextEncoder(), delen = [], centraal = [];
    const tijd = (nu.getHours() << 11) | (nu.getMinutes() << 5) | (nu.getSeconds() >> 1), dag = ((Math.max(1980, nu.getFullYear()) - 1980) << 9) | ((nu.getMonth() + 1) << 5) | nu.getDate();
    let plek = 0;
    for (const f of bestanden) {
      const naam = enc.encode(String(f.naam).replace(/^\/+/, "")), data = typeof f.data === "string" ? enc.encode(f.data) : f.data;
      const klein = await krimp(data), inhoud = klein && klein.length < data.length ? klein : data, methode = inhoud === data ? 0 : 8;
      const vast = [20, 0x0800, methode, tijd, dag], crc = crc32(data);
      const kop = new DataView(new ArrayBuffer(30));
      kop.setUint32(0, 0x04034b50, true); vast.forEach((v, i) => kop.setUint16(4 + 2 * i, v, true));
      kop.setUint32(14, crc, true); kop.setUint32(18, inhoud.length, true); kop.setUint32(22, data.length, true); kop.setUint16(26, naam.length, true);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 0x0314, true); c.setUint32(38, 0x81a40000, true); vast.forEach((v, i) => c.setUint16(6 + 2 * i, v, true));
      c.setUint32(16, crc, true); c.setUint32(20, inhoud.length, true); c.setUint32(24, data.length, true); c.setUint16(28, naam.length, true); c.setUint32(42, plek, true);
      delen.push(new Uint8Array(kop.buffer), naam, inhoud);
      centraal.push(new Uint8Array(c.buffer), naam);
      plek += 30 + naam.length + inhoud.length;
    }
    const lengte = centraal.reduce((n, b) => n + b.length, 0), eind = new DataView(new ArrayBuffer(22));
    eind.setUint32(0, 0x06054b50, true); eind.setUint16(8, bestanden.length, true); eind.setUint16(10, bestanden.length, true); eind.setUint32(12, lengte, true); eind.setUint32(16, plek, true);
    return [...delen, ...centraal, new Uint8Array(eind.buffer)];
  }

  const LEESMIJ = (n, gemaakt) => `Dossier-export uit Magister
Gemaakt op ${dmjt(gemaakt?.op)}${gemaakt?.door ? ` door ${gemaakt.door}` : ""} met Docent Tools voor Magister ${gemaakt?.versie || ""}.
${n} ${n === 1 ? "student" : "studenten"}.

VERTROUWELIJK
Deze map bevat begeleidingsgegevens van studenten (logboek en verzuim). Bewaar hem op een plek die alleen jij kunt
openen, deel hem niet en gooi hem weg als je hem niet meer nodig hebt.

WAT STAAT WAAR
Overzicht.xlsx          alle studenten: één regel per student, alle logboekitems en het verzuim per schooljaar
<Naam (stamnummer)>/
  Dossier.html          het dossier om te lezen of af te drukken (open het in je browser; werkt zonder internet)
  Gegevens.xlsx         dezelfde gegevens als tabellen: logboek, velden, geschiedenis, verzuim en alle lessen
  Ruwe gegevens.json    alles wat Magister teruggaf, ongewijzigd

Per logboekitem staat wie het plaatste en wanneer, de inhoud, de ingevulde velden en de geschiedenis (wie wat
wanneer wijzigde). Van bijlagen staat alleen de naam erin; de bestanden zelf blijven in Magister.
`;

  return { tekst, persoon, naamVan, datum, dmj, dmjt, ymd, cel, waarde, velden, logboekItem, logboek, schooljaren, bladenStudent, bladenOverzicht, toelichting, html, bestandsnaam, mapNaam, crc32, zip, LEESMIJ, CAT };
})();
if (typeof module !== "undefined" && module.exports) module.exports = DtDossier;
