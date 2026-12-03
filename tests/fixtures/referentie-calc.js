/* Rekencode uit het eerdere aanwezigheidsdashboard (de dash.calc-functies), ongewijzigd overgenomen als referentie:
 * tests/dashboard-referentie.test.js controleert dat dashboard/calc.js op klasniveau dezelfde uitkomsten geeft.
 * Niet bewerken en niet meeleveren met de extensie. */
(function () {
  const pct = d3.format('.0%');
  const aw = window.aw = { pct, sort: 'laag' };
  aw.tone = (p) => p == null || isNaN(p) ? 'hx' : p < 0.5 ? 'h0' : p < 0.65 ? 'h1' : p < 0.8 ? 'h2' : 'h3';
  aw.pt = (d) => d == null || isNaN(d) ? '—' : (d >= 0 ? '+' : '−') + Math.abs(Math.round(d * 100)) + ' pt';
  aw.P = () => { const p = dash.params() || {}; return { opleiding: p.opleiding || '', klas: p.klas || '', periode: p.periode || '', docent: p.docent || '', vak: p.vak || '' }; };
  aw.match = (r, p, skip) => {
    const s = skip || [];
    if (!(r.klasles === 'ja' && r.op_afspraak !== 'ja')) return false;
    if (p.opleiding && !s.includes('opleiding') && r.opleiding !== p.opleiding) return false;
    if (p.klas && !s.includes('klas') && r.klas !== p.klas) return false;
    if (p.periode && !s.includes('periode') && r.periode !== p.periode) return false;
    if (p.docent && !s.includes('docent') && !String(r.docent).split(', ').includes(p.docent)) return false;
    if (p.vak && !s.includes('vak') && r.vak !== p.vak) return false;
    return true;
  };
  aw.sum = (rs) => {
    const s = { lesmomenten: rs.length, telt_mee: 0, aanwezig: 0, ziek: 0, ongeoorloofd: 0, overig: 0 };
    rs.forEach((r) => { s.telt_mee += +r.telt_mee; s.aanwezig += +r.aanwezig; s.ziek += +r.ziek; s.ongeoorloofd += +r.ongeoorloofd; s.overig += (+r.geoorloofd) + (+r.uitgestuurd); });
    s.pct = s.telt_mee ? s.aanwezig / s.telt_mee : null;
    return s;
  };
  // trend: laatste drie weken min eerste drie lesweken (na intro), over rijen met maandag/telt_mee/aanwezig
  aw.trend = (weeks) => {
    const ws = weeks.filter((w) => !w.intro && w.telt_mee > 0);
    if (ws.length < 4) return null;
    const n = Math.min(3, Math.floor(ws.length / 2));
    const f = (a) => d3.sum(a, (w) => w.aanwezig) / d3.sum(a, (w) => w.telt_mee);
    return f(ws.slice(-n)) - f(ws.slice(0, n));
  };
  aw.tip = (tip, lines) => {
    tip.replaceChildren();
    lines.forEach(([k, v], j) => { const d = document.createElement('div'); if (j === 0) { d.style.fontWeight = '600'; d.textContent = k; } else { const s = document.createElement('span'); s.className = 'k'; s.textContent = k + ': '; d.append(s, v); } tip.appendChild(d); });
  };
  aw.place = (tip, el, e, w = 260) => {
    const r = el.getBoundingClientRect(); let x = e.clientX - r.left + el.scrollLeft + 12; if (e.clientX - r.left + w + 12 > r.width) x = e.clientX - r.left + el.scrollLeft - w - 12;
    tip.style.left = Math.max(0, x) + 'px'; tip.style.top = (e.clientY - r.top + 12) + 'px'; tip.hidden = false;
  };
  aw.weekKey = (rows) => d3.groups(rows, (r) => r.maandag).sort((a, b) => d3.ascending(a[0], b[0]));

  dash.calc('opties', {
    title: 'Keuzes voor de filters', description: 'Alle opleidingen, klassen, periodes, docenten en vakken in de data.',
    inputs: ['lesmomenten'],
    fn: (lesmomenten) => {
      const rs = lesmomenten.filter((r) => r.klasles === 'ja' && r.op_afspraak !== 'ja');
      const out = [];
      const add = (soort, vals) => [...new Set(vals)].filter(Boolean).sort().forEach((waarde) => out.push({ soort, waarde }));
      add('opleiding', rs.map((r) => r.opleiding));
      d3.groups(rs, (r) => r.klas).sort((a, b) => d3.ascending(a[0], b[0])).forEach(([klas, g]) => out.push({ soort: 'klas', waarde: klas, opleiding: g[0].opleiding }));
      add('periode', rs.map((r) => r.periode));
      add('docent', rs.filter((r) => r.soort === 'vak' && !String(r.docentcode).includes('|')).map((r) => r.docent));
      add('vak', rs.filter((r) => r.soort === 'vak').map((r) => r.vak));
      return out;
    },
  });

  dash.calc('weken', {
    title: 'Selectie per week', description: 'Klaslessen in de filterselectie, per week opgeteld.',
    inputs: ['lesmomenten'],
    fn: (lesmomenten) => {
      const p = window.aw.P();
      const rs = lesmomenten.filter((r) => window.aw.match(r, p));
      return window.aw.weekKey(rs).map(([maandag, g]) => {
        const s = window.aw.sum(g);
        const intro = g.filter((r) => r.vakbasis === 'Intro').length > g.length / 2;
        const proj = g.filter((r) => r.vakbasis === 'PROJ').length > g.length / 2;
        const per = d3.groups(g, (r) => r.periode).sort((a, b) => b[1].length - a[1].length)[0][0];
        return { week: 'wk ' + g[0].week, maandag, periode: per, intro, soort: intro ? 'introweek' : proj ? 'projectweek' : 'lesweek', ...s,
          ziek_pct: s.ziek / s.telt_mee, ongeo_pct: s.ongeoorloofd / s.telt_mee, overig_pct: s.overig / s.telt_mee };
      });
    },
  });

  dash.calc('kpi', {
    title: 'Kerncijfers selectie', description: 'Hele periode, eerste drie lesweken na de intro en laatste drie weken.',
    inputs: ['weken'],
    fn: (weken) => {
      if (!weken || !weken.length) return [];
      const ws = weken.filter((w) => !w.intro);
      const agg = (a) => { const t = d3.sum(a, (w) => w.telt_mee); return t ? { p: d3.sum(a, (w) => w.aanwezig) / t, o: d3.sum(a, (w) => w.ongeoorloofd) / t, z: d3.sum(a, (w) => w.ziek) / t } : { p: null, o: null, z: null }; };
      const n = Math.min(3, Math.max(1, Math.floor(ws.length / 2)));
      const b = ws.slice(0, n), e = ws.slice(-n), tot = agg(weken), ab = agg(b), ae = agg(e);
      return [{ totaal_pct: tot.p, lesmomenten: d3.sum(weken, (w) => w.lesmomenten), begin_pct: ab.p, eind_pct: ae.p,
        delta: ab.p != null && ae.p != null ? ae.p - ab.p : null, begin_ongeo: ab.o, eind_ongeo: ae.o, begin_ziek: ab.z, eind_ziek: ae.z,
        begin_weken: b.map((w) => w.week).join(', '), eind_weken: e.map((w) => w.week).join(', ') }];
    },
  });

  dash.calc('klasweek', {
    title: 'Klas per week', description: 'Per klas en week; alle filters behalve klas.',
    inputs: ['lesmomenten'],
    fn: (lesmomenten) => {
      const p = window.aw.P();
      const rs = lesmomenten.filter((r) => window.aw.match(r, p, ['klas']));
      const out = [];
      d3.groups(rs, (r) => r.klas).forEach(([klas, g]) => window.aw.weekKey(g).forEach(([maandag, w]) => {
        const s = window.aw.sum(w);
        out.push({ klas, maandag, week: 'wk ' + w[0].week, intro: w.filter((r) => r.vakbasis === 'Intro').length > w.length / 2, telt_mee: s.telt_mee, aanwezig: s.aanwezig, ongeoorloofd: s.ongeoorloofd, pct: s.pct, lesmomenten: w.length });
      }));
      return out.sort((a, b) => d3.ascending(a.klas, b.klas) || d3.ascending(a.maandag, b.maandag));
    },
  });

  dash.calc('klastotaal', {
    title: 'Klas totaal', description: 'Per klas: aanwezigheid, ongeoorloofd en trend; alle filters behalve klas.',
    inputs: ['klasweek', 'klassen'],
    fn: (klasweek, klassen) => d3.groups(klasweek || [], (r) => r.klas).map(([klas, ws]) => {
      const t = d3.sum(ws, (w) => w.telt_mee);
      const k = (klassen || []).find((x) => x.klas === klas) || {};
      return { klas, studenten: k.studenten, opleiding: k.opleiding, telt_mee: t, pct: t ? d3.sum(ws, (w) => w.aanwezig) / t : null, ongeo_pct: t ? d3.sum(ws, (w) => w.ongeoorloofd) / t : null, trend: window.aw.trend(ws) };
    }).sort((a, b) => d3.ascending(a.klas, b.klas)),
  });

  dash.calc('rijweek', {
    title: 'Vak en docent per week', description: 'Gewone vakken met één docent, per week; alle filters.',
    inputs: ['lesmomenten'],
    fn: (lesmomenten) => {
      const p = window.aw.P();
      const rs = lesmomenten.filter((r) => window.aw.match(r, p) && r.soort === 'vak' && !String(r.docentcode).includes('|'));
      const out = [];
      d3.groups(rs, (r) => r.vak + ' · ' + r.docent).forEach(([rij, g]) => window.aw.weekKey(g).forEach(([maandag, w]) => {
        const s = window.aw.sum(w);
        out.push({ rij, vak: w[0].vak, docent: w[0].docent, maandag, week: 'wk ' + w[0].week, telt_mee: s.telt_mee, aanwezig: s.aanwezig, ziek: s.ziek, ongeoorloofd: s.ongeoorloofd, pct: s.pct, lesmomenten: w.length, klassen: [...new Set(w.map((r) => r.klas))].join(', ') });
      }));
      return out;
    },
  });

  dash.calc('rijen', {
    title: 'Vak en docent totaal', description: 'Per vak en docent: aanwezigheid, ziek, ongeoorloofd en trend.',
    inputs: ['rijweek'],
    fn: (rijweek) => d3.groups(rijweek || [], (r) => r.rij).map(([rij, ws]) => {
      const t = d3.sum(ws, (w) => w.telt_mee);
      return { rij, vak: ws[0].vak, docent: ws[0].docent, weken: ws.length, lesmomenten: d3.sum(ws, (w) => w.lesmomenten), telt_mee: t,
        pct: d3.sum(ws, (w) => w.aanwezig) / t, ziek_pct: d3.sum(ws, (w) => w.ziek) / t, ongeo_pct: d3.sum(ws, (w) => w.ongeoorloofd) / t,
        trend: window.aw.trend(ws), klassen: [...new Set(ws.flatMap((w) => w.klassen.split(', ')))].sort().join(', ') };
    }),
  });

  dash.calc('vakklas', {
    title: 'Vak per klas', description: 'Per vak en klas; filters op opleiding, periode en docent.',
    inputs: ['lesmomenten'],
    fn: (lesmomenten) => {
      const p = window.aw.P();
      const rs = lesmomenten.filter((r) => window.aw.match(r, p, ['klas', 'vak']) && r.soort === 'vak');
      const out = [];
      d3.groups(rs, (r) => r.vak, (r) => r.klas).forEach(([vak, ks]) => ks.forEach(([klas, g]) => {
        const s = window.aw.sum(g);
        out.push({ vak, klas, pct: s.pct, telt_mee: s.telt_mee, lesmomenten: g.length, ongeo_pct: s.ongeoorloofd / s.telt_mee, docent: [...new Set(g.map((r) => r.docent))].join(' / ') });
      }));
      return out;
    },
  });

  dash.calc('klaslessen', {
    title: 'Lessen van één klas', description: 'Alle klaslessen van de gekozen klas (of de eerste), per les met aanwezigheid; filter op periode.',
    inputs: ['lesmomenten'],
    fn: (lesmomenten) => {
      const p = window.aw.P();
      const all = lesmomenten.filter((r) => window.aw.match(r, p, ['klas', 'periode', 'docent', 'vak']));
      const klas = p.klas || (all[0] && all[0].klas) || '';
      return all.filter((r) => r.klas === klas && (!p.periode || r.periode === p.periode)).map((r) => ({
        klas, id: r.id, datum: r.datum, maandag: r.maandag, week: 'wk ' + r.week, periode: r.periode, dag: r.dag, begin: r.begin, eind: r.eind,
        vak: r.vak, docent: r.docent, telt_mee: r.telt_mee, aanwezig: r.aanwezig, ziek: r.ziek, ongeoorloofd: r.ongeoorloofd,
        pct: r.telt_mee ? r.aanwezig / r.telt_mee : null })).sort((a, b) => d3.ascending(a.datum, b.datum) || d3.ascending(a.begin, b.begin));
    },
  });

  dash.calc('slots', {
    title: 'Vaste lesmomenten', description: 'Voor één klas en periode: per dag en begintijd het vak dat er het vaakst stond, met de aanwezigheid.',
    inputs: ['lesmomenten'],
    fn: (lesmomenten) => {
      const p = window.aw.P();
      const all = lesmomenten.filter((r) => window.aw.match(r, p, ['klas', 'periode', 'docent', 'vak']) && r.soort === 'vak');
      const klas = p.klas || (all[0] && all[0].klas) || '';
      const kr = all.filter((r) => r.klas === klas);
      const periode = p.periode || (kr.length ? d3.greatest(kr, (r) => r.datum).periode : '');
      const rs = kr.filter((r) => r.periode === periode);
      const out = [];
      d3.groups(rs, (r) => r.dag, (r) => r.begin).forEach(([dag, bs]) => bs.forEach(([begin, g]) => {
        const byVak = d3.groups(g, (r) => r.vakcode + '|' + r.eind).sort((a, b) => b[1].length - a[1].length);
        const top = byVak[0][1];
        if (top.length < 2) return;
        const s = window.aw.sum(top);
        out.push({ klas, periode, dag, begin, eind: top[0].eind, vak: top[0].vak, docent: d3.groups(top, (r) => r.docent).sort((a, b) => b[1].length - a[1].length)[0][0],
          lesmomenten: top.length, pct: s.pct, ziek_pct: s.ziek / s.telt_mee, ongeo_pct: s.ongeoorloofd / s.telt_mee,
          anders: byVak.slice(1).map(([, gg]) => gg[0].vak + ' (' + gg.length + 'x)').join(', ') });
      }));
      return out;
    },
  });
})();
(function () {
  const aw = window.aw;
  const tm = (t) => { const [h, mm] = String(t).split(':').map(Number); return h * 60 + mm; };
  const corr = (xs, ys) => { const mx = d3.mean(xs), my = d3.mean(ys); let a = 0, b = 0, c = 0; xs.forEach((x, i) => { a += (x - mx) * (ys[i] - my); b += (x - mx) ** 2; c += (ys[i] - my) ** 2; }); return b && c ? a / Math.sqrt(b * c) : null; };
  aw.basis = (lesmomenten) => {
    const p = aw.P();
    const rs = lesmomenten.filter((r) => aw.match(r, p, ['vak', 'docent']));
    const wk = new Map(d3.rollups(rs, (g) => d3.sum(g, (r) => r.aanwezig) / d3.sum(g, (r) => r.telt_mee), (r) => r.klas + '|' + r.maandag));
    return rs.filter((r) => r.telt_mee > 0).map((r) => { const pc = r.aanwezig / r.telt_mee; return { ...r, pct: pc, rel: pc - wk.get(r.klas + '|' + r.maandag), rij: r.vak + ' · ' + r.docent, b: tm(r.begin), e: tm(r.eind) }; });
  };
  aw.inSel = (rij) => { const p = aw.P(); const [vak, docent] = rij.split(' · '); return (!p.vak || vak === p.vak) && (!p.docent || String(docent).split(', ').includes(p.docent)); };

  dash.calc('eigentrend', {
    title: 'Eigen trend per vak en docent', description: 'Helling (procentpunt per week) van de aanwezigheid ten opzichte van dezelfde klas in dezelfde week; filters opleiding, klas en periode.',
    inputs: ['lesmomenten'],
    fn: (lesmomenten) => {
      const rs = window.aw.basis(lesmomenten).filter((r) => r.soort === 'vak' && !String(r.docentcode).includes('|'));
      return d3.groups(rs, (r) => r.rij).map(([rij, g]) => {
        const xs = g.map((r) => new Date(r.maandag + 'T00:00:00Z').getTime() / 6048e5), ys = g.map((r) => r.rel);
        const weken = new Set(g.map((r) => r.maandag)).size;
        if (weken < 4) return null;
        const mx = d3.mean(xs), my = d3.mean(ys);
        const helling = d3.sum(xs, (x, i) => (x - mx) * (ys[i] - my)) / d3.sum(xs, (x) => (x - mx) ** 2);
        return { rij, vak: g[0].vak, docent: g[0].docent, lessen: g.length, weken, gem_lln: d3.mean(g, (r) => r.telt_mee), helling_pt: helling * 100, niveau_pt: my * 100, klassen: [...new Set(g.map((r) => r.klas))].sort().join(', ') };
      }).filter(Boolean).sort((a, b) => a.helling_pt - b.helling_pt);
    },
  });

  dash.calc('overgangen', {
    title: 'Overgangen tussen lessen', description: 'Aansluitende lessen op dezelfde dag: verschil in aanwezigheid, gecorrigeerd voor het gemiddelde verschil op die tijdstippen.',
    inputs: ['lesmomenten'],
    fn: (lesmomenten) => {
      const rs = window.aw.basis(lesmomenten).filter((r) => r.soort === 'vak');
      const pairs = [];
      d3.groups(rs, (r) => r.klas + '|' + r.datum).forEach(([, g]) => {
        g.sort((a, b) => a.b - b.b);
        for (let i = 1; i < g.length; i++) { const a = g[i - 1], b = g[i]; if (b.b - a.e >= 0 && b.b - a.e <= 45 && a.vak !== b.vak) pairs.push({ a, b, slot: a.begin + '>' + b.begin, d: b.pct - a.pct }); }
      });
      const slotGem = new Map(d3.rollups(pairs, (g) => d3.mean(g, (x) => x.d), (x) => x.slot));
      return d3.groups(pairs, (x) => x.a.rij + ' → ' + x.b.rij).map(([paar, g]) => ({
        paar, van: g[0].a.rij, naar: g[0].b.rij, keer: g.length, gem_lln: d3.mean(g, (x) => x.b.telt_mee), tijd: [...new Set(g.map((x) => x.a.dag + ' ' + x.a.begin + '/' + x.b.begin))].join(', '),
        klassen: [...new Set(g.map((x) => x.a.klas))].sort().join(', '),
        verschil_pt: d3.mean(g, (x) => x.d) * 100, gecorrigeerd_pt: d3.mean(g, (x) => x.d - slotGem.get(x.slot)) * 100 })).sort((a, b) => a.gecorrigeerd_pt - b.gecorrigeerd_pt);
    },
  });

  dash.calc('dagparen', {
    title: 'Samen beter of slechter bezocht', description: 'Per paar vakken op dezelfde dag: correlatie van hun afwijking van het eigen gemiddelde (na correctie voor klas en week).',
    inputs: ['lesmomenten'],
    fn: (lesmomenten) => {
      const rs = window.aw.basis(lesmomenten).filter((r) => r.soort === 'vak');
      const gem = new Map(d3.rollups(rs, (g) => d3.mean(g, (r) => r.rel), (r) => r.rij));
      const dag = new Map();
      rs.forEach((r) => { const k = r.klas + '|' + r.datum; if (!dag.has(k)) dag.set(k, new Map()); const m = dag.get(k); const dev = r.rel - gem.get(r.rij); if (!m.has(r.rij)) m.set(r.rij, { s: 0, n: 0, b: [] }); const o = m.get(r.rij); o.s += dev; o.n++; o.b.push([r.b, r.e]); });
      const P = new Map();
      dag.forEach((m) => { const keys = [...m.keys()].sort(); for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) {
        const A = m.get(keys[i]), B = m.get(keys[j]), k = keys[i] + ' + ' + keys[j];
        if (!P.has(k)) P.set(k, { a: keys[i], b: keys[j], xs: [], ys: [], aansl: false });
        const q = P.get(k); q.xs.push(A.s / A.n); q.ys.push(B.s / B.n);
        if (A.b.some(([b1, e1]) => B.b.some(([b2, e2]) => (b2 - e1 >= 0 && b2 - e1 <= 45) || (b1 - e2 >= 0 && b1 - e2 <= 45)))) q.aansl = true;
      } });
      return [...P.entries()].filter(([, q]) => q.xs.length >= 5).map(([paar, q]) => ({ paar, a: q.a, b: q.b, dagen: q.xs.length, aansluitend: q.aansl ? 'ja' : 'nee', samenhang: corr(q.xs, q.ys) }))
        .filter((x) => x.samenhang != null).sort((x, y) => y.samenhang - x.samenhang);
    },
  });

  dash.calc('signalen', {
    title: 'Signaleringen', description: 'Opvallende patronen in gewone taal, afgeleid uit de klastrends, de eigen trend per vak, de overgangen tussen lessen en de samenhang op dezelfde dag.',
    inputs: ['klasweek', 'eigentrend', 'overgangen', 'dagparen'],
    fn: (klasweek, eigentrend, overgangen, dagparen) => {
      const out = [], P = d3.format('.0%');
      const nm = (rij) => { const i = rij.indexOf(' · '); return `${rij.slice(0, i)} (${rij.slice(i + 3)})`; };
      const lln = (pt, n) => Math.max(1, Math.round(Math.abs(pt) / 100 * n));
      const wk = (a, b) => `week ${a.replace('wk ', '')} t/m ${b.replace('wk ', '')}`;
      const pk = window.aw.P().klas;
      d3.groups(klasweek || [], (r) => r.klas).forEach(([klas, ws]) => {
        if (pk && klas !== pk) return;
        const w = ws.filter((x) => !x.intro && x.telt_mee > 0);
        if (w.length < 6) return;
        const f = (a) => d3.sum(a, (x) => x.aanwezig) / d3.sum(a, (x) => x.telt_mee), g = (a) => d3.sum(a, (x) => x.ongeoorloofd) / d3.sum(a, (x) => x.telt_mee);
        const b = w.slice(0, 3), e = w.slice(-3), d = f(e) - f(b);
        if (d <= -0.1) out.push({ ernst: d <= -0.2 ? 'hoog' : 'midden', soort: 'klas', betrokken: '', gewicht: -d * 100,
          titel: `${klas}: steeds minder studenten in de les`,
          tekst: `In ${wk(b[0].week, b[2].week)} was ${P(f(b))} van de studenten in de les, in ${wk(e[0].week, e[2].week)} nog ${P(f(e))}. Ongeoorloofd wegblijven ging van ${P(g(b))} naar ${P(g(e))} van de lessen.` });
      });
      (eigentrend || []).filter((r) => r.weken >= 6).forEach((r) => {
        const tot = r.helling_pt * r.weken, n = lln(tot, r.gem_lln);
        if (r.helling_pt <= -1) out.push({ ernst: tot <= -15 ? 'hoog' : 'midden', soort: 'trend', betrokken: r.rij, gewicht: -tot,
          titel: `${nm(r.rij)} loopt sneller leeg dan de rest`,
          tekst: `Over ${r.weken} weken is de opkomst bij dit vak ongeveer ${Math.round(-tot)} procentpunt harder gedaald dan bij de andere lessen van dezelfde klas. In een les van zo'n ${Math.round(r.gem_lln)} studenten zijn dat er nu ongeveer ${n} minder dan je zou verwachten (${r.klassen}).` });
        else if (r.helling_pt >= 1) out.push({ ernst: 'positief', soort: 'trend', betrokken: r.rij, gewicht: tot,
          titel: `${nm(r.rij)} houdt studenten beter vast`,
          tekst: `Over ${r.weken} weken is de opkomst bij dit vak ongeveer ${Math.round(tot)} procentpunt minder gedaald dan bij de andere lessen van dezelfde klas (${r.klassen}).` });
      });
      (overgangen || []).filter((r) => r.keer >= 3).forEach((r) => {
        const n = lln(r.gecorrigeerd_pt, r.gem_lln);
        if (n < 2) return;
        const zeker = r.keer < 5 ? ` Gemeten over maar ${r.keer} keer, dus voorzichtig mee omgaan.` : ` Gemeten over ${r.keer} keer.`;
        if (r.gecorrigeerd_pt <= -5) out.push({ ernst: r.gecorrigeerd_pt <= -10 ? 'hoog' : 'midden', soort: 'overgang', betrokken: r.van + '|' + r.naar, gewicht: -r.gecorrigeerd_pt,
          titel: `Na ${nm(r.van)} haken studenten af`,
          tekst: `Als ${nm(r.naar)} direct daarna komt (${r.tijd}, ${r.klassen}), zitten daar gemiddeld ongeveer ${n} studenten minder dan je op dat tijdstip zou verwachten.` + zeker });
        else if (r.gecorrigeerd_pt >= 8) out.push({ ernst: 'positief', soort: 'overgang', betrokken: r.van + '|' + r.naar, gewicht: r.gecorrigeerd_pt,
          titel: `${nm(r.naar)} trekt extra studenten`,
          tekst: `Na ${nm(r.van)} (${r.tijd}, ${r.klassen}) zitten er bij ${nm(r.naar)} gemiddeld ongeveer ${n} studenten meer dan je op dat tijdstip zou verwachten.` + zeker });
      });
      (dagparen || []).filter((r) => r.samenhang >= 0.75 && r.dagen >= 6).forEach((r) => out.push({ ernst: 'midden', soort: 'dag', betrokken: r.a + '|' + r.b, gewicht: r.samenhang * 10,
        titel: `${nm(r.a)} en ${nm(r.b)} gaan samen op en neer`,
        tekst: `Op dagen dat het ene vak slechter bezocht wordt dan normaal, geldt dat bijna altijd ook voor het andere (${r.dagen} dagen bekeken). ` + (r.aansluitend === 'ja' ? 'Ze staan direct na elkaar: studenten lijken het hele dagdeel over te slaan.' : 'Ze staan op dezelfde dag: studenten lijken de hele dag weg te blijven.') }));
      const rang = { hoog: 0, midden: 1, positief: 2 };
      return out.sort((a, b) => (a.soort === 'klas' ? 0 : 1) - (b.soort === 'klas' ? 0 : 1) || rang[a.ernst] - rang[b.ernst] || b.gewicht - a.gewicht);
    },
  });

})();
