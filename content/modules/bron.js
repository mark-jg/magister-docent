/* DtBron: de gedeelde bron van Analytics. Eén ophaalronde en één opslag per klas, waar alle onderdelen uit lezen.
 *
 * Eerst haalde elk onderdeel (Dashboard, Lesregistraties, Opleidingen) zijn eigen gegevens op en bewaarde ze op
 * een eigen plek; een klas die je in alle drie bekeek, haalde je drie keer op. Nu:
 *   - de lessen per student staan per klas per schooljaar in de extensie (BronOpslag, via de achtergrond);
 *   - bijwerken haalt alleen op wat de opslag nog niet dekt, meestal de laatste weken (LesOpslag.plan);
 *   - de gekozen map (LesOpslag) is een optionele kopie: wat er in de extensie nog niet staat wordt er één keer
 *     uit overgenomen, en na elke ronde gaat er een kopie heen als er toegang is.
 * De opslag geldt voor het lopende schooljaar. Een periode binnen één eerder schooljaar (voor de vergelijking met
 * vorig schooljaar) wordt per student één keer als heel schooljaar opgehaald en in de extensie bewaard bij de klas
 * van nu: dat jaar verandert niet meer, dus daarna komt het uit de opslag. Elke andere periode die vóór dit
 * schooljaar begint wordt in haar geheel opgehaald en niet bewaard.
 *
 * Lesregistraties en het Dashboard gebruiken dit nu; Opleidingen volgt. */
var DtBron = {
  /* ---------- de opslag in de extensie ---------- */
  async vraag(op, ...args) {
    const r = await chrome.runtime.sendMessage({ type: "bron", op, args });
    if (!r || !r.ok) throw new Error((r && r.fout) || "de achtergrond van de extensie antwoordde niet");
    return r.r;
  },
  /* De plek waar de ronde leest en schrijft: { naam, lees(klas), schrijf(klas, studenten) }, of null als de
   * achtergrond er niet is (tests zonder extensie). */
  plek() {
    if (typeof chrome === "undefined" || !chrome.runtime?.sendMessage) return null;
    return {
      naam: "extensie",
      lees: async (klas, sj = LesOpslag.sjJaar()) => LesOpslag.ontleed(await this.vraag("lees", klas, sj), klas),
      schrijf: async (klas, studenten, sj = LesOpslag.sjJaar()) => { await this.vraag("schrijf", LesOpslag.maak(klas, studenten, sj)); },
    };
  },
  /* Wat er bewaard is, zonder de lessen: [{ klas, sj, op, studenten }]. */
  async status() { try { return await this.vraag("lijst"); } catch { return []; } },
  /* De bewaarde studenten van een klas ({ op, studenten: { id: { naam, van, tot, op, vol, lessen } } }) of null. */
  async klas(naam, sj = LesOpslag.sjJaar()) { try { return await this.plek()?.lees(naam, sj) ?? null; } catch { return null; } },

  /* ---------- bijwerken ---------- */
  /* Haalt de lessen van de studenten in deze klassen voor de periode per ({ van, tot }).
   *   opslag   de plek in de extensie (standaard), of null om niets in de extensie te bewaren;
   *   map      de gekozen map met toegang, voor de kopie (en om er één keer uit over te nemen);
   *   vol      alles wat bewaard is opnieuw ophalen (volledige controle);
   *   vers     ook aanvullen als dat net nog is gedaan;
   *   lees     wat de opslag al dekt niet aanvullen: alleen lezen (een ander onderdeel werkt de opslag bij);
   *   kort     een student van wie Magister de registraties het afgelopen uur weigerde (403) niet opnieuw vragen.
   * voortgang(klaar, totaal, tekst, soort): soort is "klas", "opslag", "student", "wacht" of "klaar".
   * Geeft { per, klassen, studenten: [{ l, lessen, vervallen, fout }], bron }: lessen zoals vzStats ze telt, met de
   * roostervelden erbij (DtLesmomenten.verrijk), en de vervallen lessen apart. bron zegt waar de gegevens vandaan kwamen:
   *   bewaard  "extensie", "map" of null (niets bewaard);   map  de naam van de map met de kopie, of null;
   *   uit / deels / geheel / oud  aantallen studenten: uit de opslag, laatste weken aangevuld, helemaal opgehaald,
   *                               ophalen mislukt en de vorige stand gebruikt;
   *   mislukt / geenToegang  studenten zonder gegevens, en hoeveel daarvan omdat Magister de registraties weigert (403);
   *   overgenomen  klassen die uit de map naar de extensie zijn overgenomen;   fout / mapFout  wat niet lukte. */
  async werkBij(DT, klassen, per, voortgang, { opslag = this.plek(), map = null, vol = false, vers = false, kort = false, lees = false } = {}) {
    const O = LesOpslag, nu = new Date(), peil = O.ymd(nu);
    const lln = [];
    let klaar = 0;
    const api = (url) => DT.apiRetry(url, { opWachten: () => voortgang(klaar, lln.length, "Even wachten: Magister vraagt om rustiger aan te doen…", "wacht") });
    for (const klas of klassen) {
      voortgang(0, 1, `Klas ${klas} ophalen…`, "klas");
      const z = await DtAanwezig.zoekKlas(DT, klas, { api, peil });
      if (!z.items) throw new Error(`klas ${klas} ophalen lukte niet (Magister antwoordde ${z.status === 429 ? "te veel aanvragen" : z.status || "niet"})`);
      for (const x of z.items) if (!lln.some((l) => l.id === x.id)) lln.push(DtAanwezig.leerling(x, klas));
    }
    lln.sort((a, b) => a.klas.localeCompare(b.klas, "nl", { numeric: true }) || a.achternaam.localeCompare(b.achternaam, "nl"));
    /* oud: de periode valt binnen één eerder schooljaar (heel: dat schooljaar). Bewaard wordt dan in de extensie,
     * onder dat schooljaar en de klas waarin de student nu zit; de map krijgt er geen kopie van. */
    const sjNu = new Date(O.sjJaar(nu), 7, 1), sjOud = O.sjJaar(per.van), oud = per.tot < sjNu && O.sjJaar(per.tot) === sjOud;
    const heel = oud ? { van: new Date(sjOud, 7, 1), tot: new Date(sjOud + 1, 6, 31, 23, 59, 59) } : null;
    const kopie = map && !oud ? { naam: "map", lees: (klas) => O.lees(map, klas), schrijf: (klas, st) => O.schrijf(map, klas, st) } : null;
    const jaarplek = oud && opslag ? { naam: opslag.naam, lees: (klas) => opslag.lees(klas, sjOud), schrijf: (klas, st) => opslag.schrijf(klas, st, sjOud) } : null;
    const hoofd = oud ? jaarplek : per.van >= sjNu ? (opslag || kopie) : null;   // null: niets bewaren
    const bron = { bewaard: hoofd ? hoofd.naam : null, map: hoofd && kopie ? map.name : null, uit: 0, deels: 0, geheel: 0, oud: 0, overgenomen: 0, mislukt: 0, geenToegang: 0, op: Date.now(), fout: null, mapFout: null };
    const bewaard = {}, gewijzigd = new Set();
    if (hoofd) for (const klas of klassen) {
      voortgang(0, 1, `Bewaarde lijst van ${klas} lezen…`, "opslag");
      let b = null;
      try { b = await hoofd.lees(klas); } catch (e) { bron.fout = String(e?.message || e); }
      /* Staat de klas nog niet in de extensie maar wel in de map (van vóór deze opslag, of van een andere computer)? */
      if (!b && kopie && hoofd !== kopie) { b = await kopie.lees(klas); if (b) { bron.overgenomen++; gewijzigd.add(klas); } }
      bewaard[klas] = b || { studenten: {} };
    }
    const werk = lln.slice(), uit = [];
    const doe = async () => {
      while (werk.length) {
        const l = werk.shift(), id = String(l.id), st = hoofd ? bewaard[l.klas].studenten[id] : null;
        const dekt = !!st?.van && st.van <= O.ymd(oud ? heel.van : per.van) && (!oud || st.tot >= O.ymd(heel.tot));
        /* Volledig controleren: alles wat er van de student bewaard is opnieuw, niet alleen deze periode. */
        const eerste = vol && st?.van && O.datum(st.van) < per.van ? O.datum(st.van) : per.van;
        /* Een eerder schooljaar: staat het er helemaal, dan niets; anders het hele jaar in één keer. */
        const p = !hoofd ? { begin: per.van, vol: true } : oud ? (dekt && !vol ? { begin: null, vol: false } : { begin: heel.van, vol: true })
          : lees && dekt && !vol && !vers ? { begin: null, vol: false } : O.plan(vol ? null : st, eerste, per.tot, nu, vers), tot = !hoofd ? per.tot : oud ? heel.tot : nu;
        voortgang(klaar, lln.length, `Student ${klaar + 1} van ${lln.length}: ${l.naam}${!p.begin ? " (al bewaard)" : p.vol ? "" : " (laatste weken aanvullen)"}`, "student");
        let lessen = st ? st.lessen : null, vervallen = st ? st.vervallen || [] : [], fout = null;
        const geweigerd = this._geweigerd || (this._geweigerd = new Map()), wie = oud ? `${id}|${sjOud}` : id;   // een weigering voor een eerder schooljaar zegt niets over dit jaar
        if (!p.begin) bron.uit++;
        else if (kort && !vol && !vers && !dekt && Date.now() - (geweigerd.get(wie) || 0) < 36e5) { lessen = null; vervallen = []; fout = 403; bron.mislukt++; bron.geenToegang++; }
        else {
          const { regs, rooster, status } = await vzBron.haal(l.id, p.begin, tot, { api, pauze: 120, vers: true });
          if (regs && rooster) {
            const nieuw = vzStats(regs, rooster, p.begin, tot).lessen, weg = DtLesmomenten.verrijk(nieuw, rooster, p.begin, tot), toen = Date.now();
            lessen = p.vol ? nieuw : O.voeg(st.lessen, nieuw, p.begin);
            vervallen = p.vol ? weg : O.voeg(st.vervallen, weg, p.begin);
            if (hoofd) { bewaard[l.klas].studenten[id] = { naam: l.naam, van: p.vol ? O.ymd(p.begin) : st.van, tot: O.ymd(oud ? heel.tot : nu), op: toen, vol: p.vol ? toen : st.vol || 0, lessen, vervallen }; gewijzigd.add(l.klas); }
            if (p.vol) bron.geheel++; else bron.deels++;
          } else if (dekt) bron.oud++;   // ophalen mislukte: wat er stond blijft staan
          else { lessen = null; vervallen = []; fout = status.regs !== 200 ? status.regs : status.rooster; bron.mislukt++; if (fout === 403) { bron.geenToegang++; geweigerd.set(wie, Date.now()); } }
        }
        /* Voor de samenvatting: de oudste aanvulling en de oudste volledige controle van de studenten in de lijst. */
        const rec = hoofd && !fout ? bewaard[l.klas].studenten[id] : null;
        if (rec) { bron.aangevuld = Math.min(bron.aangevuld ?? Infinity, rec.op || 0); bron.volledig = Math.min(bron.volledig ?? Infinity, rec.vol || 0); }
        uit.push({ l, lessen: !lessen ? [] : hoofd ? O.binnen(lessen, per.van, per.tot) : lessen, vervallen: hoofd ? O.binnen(vervallen, per.van, per.tot) : vervallen, fout });
        klaar++;
      }
    };
    /* Ook na afbreken of een fout: wat al is opgehaald wordt bewaard. De kopie in de map mag mislukken zonder dat
     * de ronde daaronder lijdt. */
    try { await Promise.all([doe(), doe()]); }
    finally {
      for (const klas of gewijzigd) {
        try { await hoofd.schrijf(klas, bewaard[klas].studenten); } catch (e) { bron.fout = String(e?.message || e); }
        if (kopie && hoofd !== kopie) try { await kopie.schrijf(klas, bewaard[klas].studenten); } catch (e) { bron.mapFout = String(e?.message || e); }
      }
    }
    voortgang(lln.length, lln.length, "", "klaar");
    uit.sort((x, y) => lln.indexOf(x.l) - lln.indexOf(y.l));
    return { per, klassen, studenten: uit, bron };
  },
};
