/* Aanwezigheid: de gedeelde kern.
 *
 * Alles wat met aanwezigheid rekent (Inzicht, het leerlingoverzicht, Aanwezigheid naar Excel, de Bespreeklijst,
 * Lesregistraties, het Aanwezigheidsdashboard, Opleidingen, het Leaderboard, Plan van aanpak en de Te laat-balie)
 * haalt hier zijn gegevens op en gebruikt dezelfde afspraken:
 *   DtAanwezig  de norm, de afronding, datums, de klassen die je mag zien en de leerlingen van een klas;
 *   vzBron      registraties en rooster van één leerling, met een gedeeld geheugen (tien minuten);
 *   vzStats     de telling: per les één categorie, en daaruit het percentage aanwezig.
 * Dit bestand tekent niets en heeft geen instellingen; het staat in het manifest vóór alle onderdelen die het
 * gebruiken. */
var DtAanwezig = {
  /* De norm: een student hoort minstens dit percentage aanwezig te zijn. */
  NORM: 80,
  /* Hoe een percentage een heel getal wordt: "rond" (79,5 wordt 80) of "omlaag" (79,9 blijft 79). Eén plek, zodat
   * elke pagina hetzelfde getal toont. Of iemand onder de norm zit, wordt bepaald met het getal dat je ziet. */
  AFRONDEN: "rond",

  /* Aanwezig in hele procenten. Zonder lessen die meetellen: `leeg` (standaard 100, er is niets gemist).
   * 100% betekent echt alles: wie één les miste, staat op 99%, ook als dat afgerond 100 zou zijn. */
  pct(aanwezig, telt, leeg = 100) {
    if (!(telt > 0)) return leeg;
    const p = 100 * aanwezig / telt;
    const r = this.AFRONDEN === "omlaag" ? Math.floor(p + 1e-9) : Math.round(p);
    return r >= 100 && aanwezig < telt ? 99 : r;
  },
  onderNorm(pct, norm = this.NORM) { return pct != null && pct < norm; },
  /* Kleurband bij een percentage: 0 = meer dan tien punten onder de norm, 1 = onder de norm, 2 = tot tien punten
   * erboven, 3 = ruim erboven. */
  band(pct, norm = this.NORM) { return pct < norm - 10 ? 0 : pct < norm ? 1 : pct < norm + 10 ? 2 : 3; },
  KLEUREN: ["#e5484d", "#f5a524", "#9bc53d", "#2fa36b"],   // rood, oranje, lichtgroen, groen: één per band
  kleur(pct, norm = this.NORM) { return this.KLEUREN[this.band(pct, norm)]; },

  /* De plannen van aanpak van één student (uit chrome.storage.local, sleutel pva:<id>) samengevat voor een lijst:
   * { aantal, evaluatie, verlopen, tekst }. evaluatie is de eerstvolgende evaluatie die nog open staat
   * ("jjjj-mm-dd", of "" als er geen is); verlopen als die datum vóór `peil` ligt. */
  pvaStand(plannen, peil = this.ymd(new Date())) {
    const lijst = Array.isArray(plannen) ? plannen : [];
    const evaluatie = lijst.map((p) => (p?.evaluaties || []).find((x) => x.datum && !x.op && !x.doelen)).filter(Boolean).map((e) => e.datum).sort()[0] || "";
    const verlopen = !!evaluatie && evaluatie < peil;
    const tekst = evaluatie ? `evaluatie ${verlopen ? "verlopen " : ""}${evaluatie.split("-").reverse().join("-")}` : lijst.length ? `${lijst.length} plan${lijst.length === 1 ? "" : "nen"}, afgerond` : "";
    return { aantal: lijst.length, evaluatie, verlopen, tekst };
  },
  /* De standen (pvaStand) van een lijst leerlingen, uit de opslag van deze browser: een Map van leerling-id naar
   * stand, alleen voor wie een plan heeft. De plannen zelf blijven waar ze staan. */
  async pvaVan(ids, peil = this.ymd(new Date())) {
    const uit = new Map(), lijst = [...new Set((ids || []).filter((id) => id != null && id !== "").map(String))];
    if (!lijst.length) return uit;
    try {
      const opslag = await chrome.storage.local.get(lijst.map((id) => `pva:${id}`));
      for (const id of lijst) { const stand = this.pvaStand(opslag[`pva:${id}`], peil); if (stand.aantal) uit.set(id, stand); }
    } catch (e) { console.warn("[Docent Tools] plannen van aanpak lezen", e); }
    return uit;
  },

  /* ---------- datums ---------- */
  ymd(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; },
  /* Dezelfde dag om middernacht. */
  dag(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); },
  /* 1 augustus van het schooljaar waarin `nu` valt. */
  schooljaar(nu = new Date()) { return new Date(nu.getFullYear() - (nu.getMonth() < 7 ? 1 : 0), 7, 1); },
  maandag(d) { const m = this.dag(d); m.setDate(m.getDate() - ((m.getDay() + 6) % 7)); return m; },
  /* Weeknummer volgens ISO 8601: { y, w } (1 januari 2027 valt in week 53 van 2026). */
  isoWeek(d) {
    const x = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const dag = x.getUTCDay() || 7; x.setUTCDate(x.getUTCDate() + 4 - dag);
    const y = x.getUTCFullYear(), w = Math.ceil(((x - Date.UTC(y, 0, 1)) / 864e5 + 1) / 7);
    return { y, w };
  },
  /* De periodes waaruit je kiest: dit en vorig schooljaar, de laatste weken en je eigen periodes (zijkolom › Meer).
   * Elk { key, naam, van, tot }; een eigen periode heeft ook `kort` (alleen de naam) en loopt hooguit tot nu. */
  periodes(DT, nu = new Date()) {
    const sj = this.schooljaar(nu), y = sj.getFullYear(), terug = (n) => new Date(nu.getFullYear(), nu.getMonth(), nu.getDate() - n);
    const uit = [
      { key: "jaar", naam: `Dit schooljaar (${y}–${y + 1})`, van: sj, tot: nu },
      { key: "vorig", naam: `Vorig schooljaar (${y - 1}–${y})`, van: new Date(y - 1, 7, 1), tot: new Date(y, 6, 31, 23, 59, 59) },
      { key: "8w", naam: "Laatste 8 weken", van: terug(56), tot: nu },
      { key: "4w", naam: "Laatste 4 weken", van: terug(28), tot: nu },
      { key: "1w", naam: "Laatste week", van: terug(7), tot: nu },
    ];
    for (const p of DT.periodes?.() || []) uit.push({ key: "p:" + p.id, naam: `${p.naam} (${DT.periodeLabel(p, true)})`, kort: p.naam, van: p.begin, tot: p.einde < nu ? p.einde : nu });
    return uit;
  },

  /* ---------- Magister ---------- */
  /* De rijen uit een API-antwoord (een lijst, of { items: [...] }); null als de aanvraag mislukte. */
  lijst(r) { return (r && r.status === 200 && r.json) ? (Array.isArray(r.json) ? r.json : r.json.items || []) : null; },
  /* Roepnaam, tussenvoegsel en achternaam van een leerling uit een zoekresultaat. */
  naam(p) { return [p?.roepnaam || p?.voornaam || p?.voorletters, p?.tussenvoegsel, p?.achternaam].filter(Boolean).join(" ") || p?.volledigeNaam || p?.naam || ""; },
  /* De klassen die je in Magister mag zien (de lijst van het leerlingenoverzicht): { klassen: [{ naam, aantal }],
   * status }. Geeft Magister niets terug, dan alleen je eigen klassen (rol docent); met eigen: true meteen die. */
  async klassen(DT, { peil = this.ymd(new Date()), eigen = false } = {}) {
    const haal = (rol) => DT.api(`/api/leerlingen/zoeken/filters?q=**${rol ? "&rol=Docent" : ""}&peildatum=${peil}`, { full: true, timeout: 12000 });
    const uit = (r) => (r && r.status === 200 && r.json?.klassen || []).filter((k) => k && k.naam);
    let r = await haal(eigen), kl = uit(r);
    if (!eigen && !kl.length) { r = await haal(true); kl = uit(r); }
    kl = kl.map((k) => ({ naam: String(k.naam), aantal: k.aantal || 0 })).sort((a, b) => a.naam.localeCompare(b.naam, "nl", { numeric: true }));
    return { klassen: kl, status: r ? r.status : 0 };
  },
  /* De leerlingen van een klas zoals Magister ze teruggeeft: { items, status }; items is null als het mislukte.
   * api: DT.apiRetry of een variant die de voortgang meldt; velden: wat Magister per leerling meegeeft. */
  async zoekKlas(DT, klas, { api = (u) => DT.apiRetry(u), peil = this.ymd(new Date()), velden = ["stamnummer", "naam"] } = {}) {
    const r = await api(`/api/leerlingen/zoeken?q=**&top=300&skip=0&peildatum=${peil}&klassen=${encodeURIComponent(klas)}${velden.map((v) => `&velden=${v}`).join("")}`);
    return { items: this.lijst(r), status: r ? r.status : 0 };
  },
  /* Eén zoekresultaat als leerling: { id, naam, achternaam, stam, klas }. */
  leerling(x, klas) { return { id: x.id, naam: this.naam(x), achternaam: x.achternaam || "", stam: String(x.code ?? x.stamnummer ?? ""), klas }; },
  /* Een lijst afwerken met `n` tegelijk (standaard twee: half zo lang wachten, zonder Magister te overvragen).
   * doe(item) mag wachten; door() geeft false om te stoppen. */
  async samen(lijst, doe, { n = 2, door = () => true } = {}) {
    const werk = lijst.slice();
    const loop = async () => { while (werk.length && door()) await doe(werk.shift()); };
    await Promise.all(Array.from({ length: n }, loop));
  },
};

/* Registraties bij lessen die niet in het rooster van de leerling staan (bijv. na een wissel van
 * lesgroep, of een les die later is vervallen) los ophalen, zodat vak en docent bekend zijn in plaats
 * van "Onbekend". Hooguit 80 per keer; api is DT.api of een variant die opnieuw probeert. */
async function vzLosseLessen(id, regs, rooster, api, max = 80) {
  const bekend = new Set((rooster || []).map((a) => String(a.id)));
  const mis = [...new Set((regs || []).map((it) => (it.afspraak || it.appointment || it).id).filter((x) => x != null && !bekend.has(String(x))))].slice(0, max);
  const uit = [], werk = mis.slice();
  /* Twee tegelijk: half zo lang wachten, zonder Magister te overvragen. */
  const doe = async () => {
    while (werk.length) {
      const aid = werk.shift(), r = await api(`/api/leerlingen/${id}/afspraken/${aid}`);
      const a = r && r.status === 200 && r.json ? (r.json.items ? r.json.items[0] : r.json) : null;
      if (a && (a.start || a.begin)) uit.push({ ...a, id: a.id ?? aid, _metRegistratie: true });
    }
  };
  await Promise.all([doe(), doe()]);
  return uit;
}

/* Eén bron voor de registraties en het rooster van een leerling. Inzicht, de ranglijst, Lesregistraties, de
 * Excel-exports, het Plan van aanpak, Opleidingen en de Te laat-balie halen ze hier op, zodat ze dezelfde
 * aanvragen doen en elkaars antwoord kunnen hergebruiken.
 *   vzBron.haal(id, van, tot, { api, pauze, vers, los }) -> { regs, rooster, status: { regs, rooster }, at }
 * regs of rooster is null als het ophalen mislukte. Een antwoord blijft tien minuten bruikbaar voor elk bereik
 * dat erin valt; een bereik dat helemaal in een vorig schooljaar ligt verandert niet meer en blijft bruikbaar
 * tot de pagina wordt herladen. Met vers: true wordt altijd opnieuw opgehaald (voor een knop Ophalen of
 * Vernieuwen). Loopt er al een aanvraag die het bereik dekt, dan wordt daarop gewacht. Is er een antwoord
 * zonder nagezochte lessen (los: 0) en wil iemand ze wel, dan worden alleen die lessen erbij gehaald.
 * pauze (ms): voor wie veel leerlingen achter elkaar ophaalt. Normaal gaan de twee aanvragen van een leerling
 * tegelijk, met daarna een halve pauze. Heeft Magister in de laatste tien minuten om rust gevraagd (429 of 503,
 * DT.druk), dan gaan ze na elkaar met na elk de hele pauze.
 * los: hoeveel lessen buiten het rooster hooguit worden nagezocht (vak en docent); 0 als alleen de totalen
 * nodig zijn, want die veranderen er niet door. */
const vzBron = {
  TTL: 10 * 60e3,
  MAX: 60000,          // regels (registraties plus roosteritems) die hooguit in het geheugen blijven
  _cache: new Map(),   // "id|van|tot" -> antwoord
  _loopt: new Map(),   // zelfde sleutel -> lopende aanvraag
  ymd(d) { return DtAanwezig.ymd(d); },
  dag(d) { return DtAanwezig.dag(d).getTime(); },
  haal(id, van, tot, { api = (u) => DT.apiRetry(u), pauze = 0, vers = false, los = 80 } = {}) {
    id = String(id);
    const v0 = this.dag(van), t0 = this.dag(tot);
    if (!vers) {
      const nu = new Date(), sj = DtAanwezig.schooljaar(nu).getTime();
      let kaal = null;
      for (const e of this._cache.values()) {
        if (e.id !== id || e.van > v0 || e.tot < t0 || (e.tot >= sj && nu - e.at >= this.TTL)) continue;
        if (e.los >= los) return Promise.resolve(e);
        kaal = e;
      }
      if (kaal) return this._bij(kaal, los, api);
      for (const l of this._loopt.values()) if (l.id === id && l.van <= v0 && l.tot >= t0 && l.los >= los) return l.p;
    }
    const sleutel = `${id}|${v0}|${t0}|${los}|${vers ? "vers" : ""}`;
    if (this._loopt.has(sleutel)) return this._loopt.get(sleutel).p;
    const p = this._haal(id, van, tot, v0, t0, api, pauze, los).finally(() => this._loopt.delete(sleutel));
    this._loopt.set(sleutel, { p, id, van: v0, tot: t0, los });
    return p;
  },
  /* Een bewaard antwoord aanvullen met de lessen buiten het rooster, zonder alles opnieuw op te halen. */
  _bij(e, los, api) {
    if (!e._bij) e._bij = (async () => {
      try { if (e.rooster.length) e.rooster.push(...await vzLosseLessen(e.id, e.regs, e.rooster, api, los)); e.los = Math.max(e.los, los); }
      finally { e._bij = null; }
      return e;
    })();
    return e._bij;
  },
  async _haal(id, van, tot, v0, t0, api, pauze, los) {
    const lijst = DtAanwezig.lijst;
    const bereik = `begin=${this.ymd(van)}&einde=${this.ymd(tot)}`;
    const uv = `/api/m6/leerlingen/${id}/verantwoordingen?${bereik}`, ua = `/api/leerlingen/${id}/afspraken?status=actief&${bereik}`;
    const wacht = () => new Promise((r) => setTimeout(r, pauze));
    let v, a;
    const rustig = pauze && Date.now() - (DT.druk || 0) < this.TTL;
    if (rustig) { v = await api(uv); await wacht(); a = await api(ua); await wacht(); }
    else { [v, a] = await Promise.all([api(uv), api(ua)]); if (pauze) await new Promise((r) => setTimeout(r, pauze / 2)); }
    const regs = lijst(v), rooster = lijst(a);
    if (los && regs && rooster && rooster.length) rooster.push(...await vzLosseLessen(id, regs, rooster, api, los));
    const e = { id, van: v0, tot: t0, los, at: Date.now(), regs, rooster, status: { regs: v ? v.status : 0, rooster: a ? a.status : 0 } };
    if (!regs || !rooster) return e;   // mislukt: niet bewaren
    for (const [k, o] of this._cache) if (o.id === id && o.van >= v0 && o.tot <= t0 && o.los <= los) this._cache.delete(k);
    this._cache.set(`${id}|${v0}|${t0}|${los}`, e);
    let n = 0; for (const o of this._cache.values()) n += o.regs.length + o.rooster.length;
    for (const [k, o] of this._cache) { if (n <= this.MAX || o === e) break; n -= o.regs.length + o.rooster.length; this._cache.delete(k); }
    return e;
  },
  /* Bewaarde antwoorden van één leerling (of van iedereen) weggooien. */
  vergeet(id) { for (const [k, e] of this._cache) if (id == null || e.id === String(id)) this._cache.delete(k); },
};

/* Statistiek: per les één categorie (afwezigheidstype > te laat > aanwezig), gegroepeerd. */
function vzStats(regs, rooster, van, tot) {
  const ABSENT = new Set(["AB", "ZK", "UI"]);
  const TYPE = { absent: "AB", ab: "AB", telaat: "TL", tl: "TL", ziek: "ZK", zk: "ZK", uitgestuurd: "UI", ui: "UI", vrijstelling: "VR", vr: "VR", boekenvergeten: "MV", materiaalvergeten: "MV", mv: "MV", huiswerkvergeten: "HV", hv: "HV", mobielinklas: "MK", mk: "MK", onbekend: "ON", on: "ON" };
  const norm = (v) => { const k = String(v ?? "").replace(/[\s_-]/g, "").toLowerCase(); return k in TYPE ? TYPE[k] : String(v ?? "").toUpperCase(); };
  const names = (arr, keys) => (Array.isArray(arr) ? arr : []).map((x) => (typeof x === "string" ? x : keys.map((k) => x?.[k]).find(Boolean))).filter(Boolean);
  const DAG = ["zondag", "maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag"];
  /* Rooster: lessen in de periode, op id en op begintijd */
  const byId = new Map(), byStart = new Map();
  const lessen = [];
  /* Alleen echte lessen: Magister geeft lessen "onderwijstijd" (zo bepaalt het ook of een les verantwoord
   * moet worden). Persoonlijke afspraken, gesprekken en activiteiten hebben die niet. Kent het rooster
   * dat veld helemaal niet, dan tellen alle afspraken mee. */
  const metOnderwijstijd = rooster.some((a) => a && a.onderwijstijd != null);
  for (const a of rooster) {
    const b = new Date(a.start || a.begin), e = new Date(a.einde || a.eind);
    if (isNaN(b) || isNaN(e) || e > tot || b < van) continue;
    if (!a._metRegistratie && (a.status === 5 || a.isVervallen === true || (metOnderwijstijd && a.onderwijstijd == null))) continue;
    const l = { id: a.id, begin: b, einde: e, vak: names(a.vakken, ["naam", "omschrijving", "code"]).join(", ") || a.omschrijving || "Onbekend", docent: docentenVan(a), cat: "OK", extra: 0, regs: "", reden: "" };
    lessen.push(l); if (a.id != null) byId.set(String(a.id), l); byStart.set(b.getTime(), l);
  }
  let onbekend = 0;
  for (const it of regs) {
    const a = it.afspraak || it.appointment || it;
    const b = new Date(a.begin || a.start || a.startDateTime), e = new Date(a.einde || a.eind || a.endDateTime || b);
    if (isNaN(b) || b > tot || b < van || (!isNaN(e) && e > tot)) continue;
    const raw = it.verantwoordingen || it.registraties || it.registrations || (it.verantwoording ? [it.verantwoording] : []);
    const rs = raw.map((r) => ({ type: norm(r.reden?.verantwoordingType ?? r.verantwoordingType ?? r.reden?.code ?? r.attendanceTypeCode ?? r.code ?? r.type ?? ""), ok: r.reden?.isGeoorloofd ?? r.isGeoorloofd ?? r.geoorloofd ?? r.approved ?? true,
      naam: String(r.reden?.omschrijving || r.reden?.code || "").trim() }));
    let l = (a.id != null && byId.get(String(a.id))) || byStart.get(b.getTime());
    if (!l) { l = { id: a.id, begin: b, einde: e, vak: a.omschrijving || "Onbekend (niet in rooster)", docent: "", cat: "OK", extra: 0, regs: "", reden: "" }; lessen.push(l); onbekend++; }
    /* Voor de export: alle registraties van de les als tekst, met (on)geoorloofd */
    const NAAM = { AB: "absent", TL: "te laat", ZK: "ziek", UI: "uitgestuurd", VR: "vrijstelling", MV: "materiaal vergeten", HV: "huiswerk vergeten", MK: "mobiel in klas", ON: "onbekend" };
    l.regs = rs.filter((r) => r.type).map((r) => (NAAM[r.type] || r.type.toLowerCase()) + (["AB", "TL", "UI"].includes(r.type) ? (r.ok ? " (geoorloofd)" : " (ongeoorloofd)") : "")).join(", ");
    const abs = rs.find((r) => ABSENT.has(r.type));
    /* Vrijstelling is met toestemming: geen verzuim, en de les valt buiten het percentage. */
    l.cat = abs ? (abs.type === "AB" ? (abs.ok ? "AB_OK" : "AB_NO") : abs.type) : rs.some((r) => r.type === "VR") ? "VR" : (rs.some((r) => r.type === "TL") ? "TL" : "OK");
    /* Magisters eigen reden (de omschrijving van de code, zoals "Dokter / Medisch specialist") van de registratie die
     * de categorie bepaalt. Leeg bij aanwezig. */
    l.reden = ((abs || rs.find((r) => r.type === "VR") || rs.find((r) => r.type === "TL"))?.naam) || "";
  }
  return vzTel(lessen, onbekend);
}
/* De telling van vzStats over lessen die al een categorie hebben (zoals ze bewaard zijn): totaal, en per vak,
 * docent, dag, uur, week en maand. onbekend: het aantal registraties bij een les buiten het rooster. */
function vzTel(lessen, onbekend = 0) {
  const DAG = ["zondag", "maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag"];
  const mk = (label, sub = "") => ({ label, sub, lessen: 0, afwezig: 0, ongeoorloofd: 0, teLaat: 0, vrij: 0, ziek: 0, per: {}, pct: 0 });
  const add = (g, l) => { g.lessen++; g.per[l.cat] = (g.per[l.cat] || 0) + 1; if (l.cat === "VR") g.vrij++; else if (!["OK", "TL"].includes(l.cat)) g.afwezig++; if (l.cat === "AB_NO") g.ongeoorloofd++; if (l.cat === "ZK") g.ziek++; if (l.cat === "TL") g.teLaat++; };
  const fin = (g) => { const telt = g.lessen - g.vrij; g.telt = telt; g.pct = DtAanwezig.pct(telt - g.afwezig, telt); return g; };
  const totaal = mk("Totaal"), vakken = new Map(), docenten = new Map(), dagen = new Map(), uren = new Map(), weken = new Map(), maanden = new Map();
  const MND = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];
  for (const l of lessen) {
    add(totaal, l);
    const kv = l.vak; if (!vakken.has(kv)) vakken.set(kv, mk(l.vak, l.docent)); add(vakken.get(kv), l);
    if (l.docent) { for (const dn of l.docent.split(", ")) { if (!docenten.has(dn)) docenten.set(dn, mk(dn)); add(docenten.get(dn), l); } }
    const kd = l.begin.getDay(); if (!dagen.has(kd)) dagen.set(kd, mk(DAG[kd][0].toUpperCase() + DAG[kd].slice(1))); add(dagen.get(kd), l);
    const ku = l.begin.getHours(); if (!uren.has(ku)) uren.set(ku, mk(`${String(ku).padStart(2, "0")}:00`)); add(uren.get(ku), l);
    const km = `${l.begin.getFullYear()}-${l.begin.getMonth()}`; if (!maanden.has(km)) maanden.set(km, Object.assign(mk(MND[l.begin.getMonth()]), { y: l.begin.getFullYear(), m: l.begin.getMonth(), idx: (l.begin.getMonth() + 5) % 12 })); add(maanden.get(km), l);
    const wk = isoWeek(l.begin); const kw = `${wk.y}-${wk.w}`; if (!weken.has(kw)) weken.set(kw, Object.assign(mk(`week ${wk.w}`), { y: wk.y, week: wk.w })); add(weken.get(kw), l);
  }
  const sortBad = (a, b) => a.pct - b.pct || b.lessen - a.lessen;
  return {
    totaal: fin(totaal), onbekend,
    vakken: [...vakken.values()].map(fin).sort(sortBad),
    docenten: [...docenten.values()].map(fin).sort(sortBad),
    dagen: [...dagen.entries()].sort((a, b) => ((a[0] + 6) % 7) - ((b[0] + 6) % 7)).map(([, g]) => fin(g)),
    uren: [...uren.entries()].sort((a, b) => a[0] - b[0]).map(([, g]) => fin(g)),
    weken: [...weken.values()].map(fin).sort((a, b) => a.y - b.y || a.week - b.week),
    maanden: [...maanden.values()].map(fin).sort((a, b) => a.y - b.y || a.m - b.m),
    lessen: lessen.slice().sort((a, b) => a.begin - b.begin),
  };
}

/* Docenten van een afspraak: Magister levert ze als docenten (naam of code), als deelnames
 * (deelnemers met rol/type docent) of als medewerkers; de eerste gevulde bron wint. */
function docentenVan(a) {
  const naam = (x) => {
    if (!x) return ""; if (typeof x === "string") return x;
    const p = x.persoon || x.medewerker || x.docent || x;
    const vol = p.volledigeNaam || p.weergavenaam || p.naam || p.displayName;
    if (vol) return String(vol);
    const delen = [p.voorletters || p.roepnaam, p.tussenvoegsel, p.achternaam].filter(Boolean);
    return delen.length ? delen.join(" ") : String(p.code || p.afkorting || "");
  };
  const isDocent = (x) => { const t = String(x?.type ?? x?.rol ?? x?.soort ?? "").toLowerCase(); return !t || /docent|medewerker|leraar|personeel|staff|teacher/.test(t) || t === "2"; };
  for (const bron of [a.docenten, a.medewerkers, a.leraren, (a.deelnames || a.deelnemers || []).filter(isDocent)]) {
    const n = (Array.isArray(bron) ? bron : []).map(naam).filter(Boolean);
    if (n.length) return [...new Set(n)].join(", ");
  }
  return "";
}

/* Weeknummer volgens ISO 8601: { y, w }. De naam isoWeek is ouder dan DtAanwezig en blijft bestaan. */
function isoWeek(d) { return DtAanwezig.isoWeek(d); }
