/* Aanwezigheidsdashboard: gedeelde bouwstenen voor de tabbladen (elementen, Magisters knoppen, tooltips, kleurentabellen, het kader
 * van een grafiek en een grafiek als PNG naar het klembord). */
var DashUI = (() => {
  "use strict";
  const C = DashCalc;
  const KLEIN = `Minder dan ${C.GROEP_MIN} studenten: niet getoond`;

  /* Element maken: h("td", { class: "num", text: "12" }, [kinderen]). on…-attributen zijn luisteraars. */
  function h(tag, attrs = {}, kids = []) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === "class") n.className = v; else if (k === "text") n.textContent = v;
      else if (k.startsWith("on") && typeof v === "function") n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? "" : v);
    }
    for (const c of [].concat(kids)) if (c != null && c !== false) n.append(c);
    return n;
  }

  /* Een knop van Magister zelf (dna-button), zoals op Lesregistraties. opties: hoofd (de hoofdactie), klein, stil
   * (zonder rand), en verder gewone attributen. Een uitgeschakelde knop doet niets. */
  function knop(tekst, fn, { hoofd = false, klein = false, stil = false, ...attrs } = {}) {
    const b = h("dna-button", { text: tekst, role: "button", tabindex: "0", variant: hoofd ? "primary" : null, fill: stil ? "clear" : null, size: klein ? "sm" : null, ...attrs });
    const doe = (e) => { if (b.hasAttribute("disabled")) return; fn && fn(e); };
    b.addEventListener("click", doe);
    b.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && e.target === b) { e.preventDefault(); doe(e); } });
    return b;
  }
  /* Een eigen shadow root met de stijl van het dashboard: Magisters stylesheets lopen er zo niet doorheen, de
   * tokens (kleuren, lettertype) erven wel. */
  function schaduw(host) {
    const root = host.attachShadow({ mode: "open" });
    root.appendChild(h("style", { text: DashStijl }));
    return root;
  }

  /* Tooltip binnen `host` (position: relative). regels: [[kop, ""], [label, waarde], …]. */
  function tip(host) {
    const t = h("div", { class: "tip", hidden: true, role: "tooltip" });
    host.appendChild(t);
    return {
      el: t,
      toon(e, regels, w = 260) {
        t.replaceChildren(...regels.map(([k, v], j) => (j === 0 ? h("div", { style: "font-weight:600", text: k }) : h("div", {}, [h("span", { class: "k", text: k + ": " }), String(v)]))));
        const r = host.getBoundingClientRect();
        let x = e.clientX - r.left + host.scrollLeft + 12;
        if (e.clientX - r.left + w + 12 > r.width) x = e.clientX - r.left + host.scrollLeft - w - 12;
        t.style.left = Math.max(0, x) + "px"; t.style.top = (e.clientY - r.top + host.scrollTop + 12) + "px"; t.hidden = false;
      },
      weg() { t.hidden = true; },
    };
  }
  /* Muis en toetsenbord (focus) tonen dezelfde tooltip. */
  function metTip(el, T, regels) {
    el.addEventListener("mousemove", (e) => T.toon(e, regels()));
    el.addEventListener("mouseleave", () => T.weg());
  }

  /* Een cel met een percentage als geheel getal en de kleur van de schaal; te kleine groepjes blijven leeg. */
  function cel(tr, v, cls = "", klein = false) {
    const td = tr.insertCell();
    if (klein) { td.className = (cls + " hk").trim(); td.title = KLEIN; td.setAttribute("aria-label", KLEIN); return td; }
    td.className = (cls + " " + C.toon(v)).trim();
    td.textContent = v == null || isNaN(v) ? "" : Math.round(v * 100);
    return td;
  }

  /* Kleurentabel rij × week, met Totaal, Trend en extra kolommen.
   * rijen: [{ naam, sub, pct, trend, extra: [..], perWeek: Map(maandag -> cel), klein, kies() }]. */
  function heat(el, rijen, weken, opts) {
    const t = h("table", { class: "heat" }), T = tip(el);
    const hr = t.createTHead().insertRow();
    hr.appendChild(h("th", { class: "rh", scope: "col", text: opts.label }));
    weken.forEach((w) => hr.appendChild(h("th", { scope: "col", title: "week " + w.week.replace("wk ", ""), text: w.week.replace("wk ", "") })));
    ["Totaal", "Trend"].concat(opts.extra || []).forEach((n) => hr.appendChild(h("th", { scope: "col", text: n })));
    const tb = t.createTBody();
    rijen.forEach((r) => {
      const tr = tb.insertRow(); tr.className = "click";
      const th = tr.insertCell(); th.className = "rh";
      th.appendChild(h("button", { type: "button", class: "rijknop", text: r.naam, title: opts.klikTip || "", onclick: (e) => { e.stopPropagation(); r.kies(); } }));
      if (r.sub) th.appendChild(h("span", { class: "sub", text: r.sub }));
      weken.forEach((w) => {
        const v = r.perWeek.get(w.maandag), td = cel(tr, v ? v.pct : null, "", !!v && C.klein(v));
        if (v && !C.klein(v)) metTip(td, T, () => [[`${r.naam} · ${v.week}`, ""], ["Aanwezig", C.pct(v.pct)], ...(v.ongeoorloofd != null ? [["Ongeoorloofd", C.pct(v.ongeoorloofd / v.telt_mee)]] : []), ["Lesmomenten", String(v.lesmomenten)]]);
      });
      cel(tr, r.pct, "sum", r.klein);
      const tdT = tr.insertCell(); tdT.textContent = r.klein ? "" : C.pt(r.trend); tdT.className = r.klein || r.trend == null ? "" : r.trend < -0.05 ? "down" : r.trend > 0.05 ? "up" : "";
      (r.extra || []).forEach((x) => { tr.insertCell().textContent = r.klein ? "" : x; });
      tr.addEventListener("click", r.kies);
    });
    el.appendChild(t);
    return t;
  }
  const wekenVan = (rs) => C.groepen(rs, (r) => r.maandag).sort((a, b) => C.oplopend(a[0], b[0])).map(([maandag, g]) => ({ maandag, week: g[0].week }));

  /* Gewone tabel: kolommen [[naam, numeriek?], …], per rij vult `vul(tr, rij)` de cellen. */
  function lijst(el, kolommen, rijen, vul) {
    const t = h("table", { class: "lijst" });
    const hr = t.createTHead().insertRow();
    kolommen.forEach(([n, num]) => hr.appendChild(h("th", { scope: "col", class: num ? "num" : "", text: n })));
    const tb = t.createTBody();
    rijen.forEach((r) => vul(tb.insertRow(), r));
    /* In een kaart staat de tabel los; daarbuiten krijgt ze haar eigen kaart. */
    el.appendChild(h(el.closest && el.closest(".kaart") ? "div" : "dna-card", { class: "tabel-wrap" }, t));
    return t;
  }
  const twee = (td, a, b) => { td.textContent = a; if (b) td.appendChild(h("span", { class: "sub", text: b })); return td; };
  const num = (tr, tekst, cls = "") => { const td = tr.insertCell(); td.className = ("num " + cls).trim(); td.textContent = tekst; return td; };

  /* Een grafiek met kop, knop "Grafiek kopiëren", legenda en een vak voor de tekening (role="img"). */
  function grafiek(ouder, { titel, label, uitleg = "", niveau = "h3" }) {
    const chart = h("div", { class: "chart", role: "img", "aria-label": label });
    const legenda = h("div", { class: "legend" });
    const kn = knop("Grafiek kopiëren", () => kopieer(chart, kn), { klein: true, stil: true, class: "kopieer", title: "Kopieert deze grafiek als afbeelding (PNG) naar het klembord" });
    /* Een eigen kaart (geen dna-card): Magisters kaart bouwt zijn binnenkant pas na het tekenen op, en dan is de
     * breedte van de grafiek nog niet te meten. */
    ouder.appendChild(h("div", { class: "kaart grafiek" }, [h("div", { class: "grafiek-kop" }, [h(niveau, { text: titel }), kn]), uitleg ? h("p", { class: "muted", text: uitleg }) : null, legenda, chart]));
    return { chart, legenda };
  }
  /* Een kaart zoals die van een grafiek, voor een tabel of een andere weergave: de titel, rechts wat erbij hoort
   * (een telling), één regel uitleg en het vak voor de inhoud. Zo ziet elk onderdeel van een tabblad er hetzelfde uit. */
  function blok(ouder, { titel, uitleg = "", acties = null, niveau = "h3" }) {
    const lijf = h("div", { class: "blok-lijf" });
    ouder.appendChild(h("div", { class: "kaart blok" }, [h("div", { class: "grafiek-kop" }, [h(niveau, { text: titel }), acties]), uitleg ? h("p", { class: "muted", text: uitleg }) : null, lijf]));
    return lijf;
  }
  const staal = (kleur, tekst, soort = "") => h("span", {}, [h("i", { class: "sw " + soort, style: soort === "streep" ? "" : `background:${kleur}` }), tekst]);

  /* De breedte waarop een grafiek getekend wordt. Is het vak zelf (nog) niet te meten, dan die van het dichtstbijzijnde
   * vak eromheen dat wel een breedte heeft. */
  function breedte(el) {
    for (let n = el; n; n = n.parentNode instanceof ShadowRoot ? n.parentNode.host : n.parentElement) if (n.clientWidth > 0) return n === el ? n.clientWidth : n.clientWidth - 34;
    return 0;
  }
  /* Kader met een x-as van weken (zoals in het eerdere dashboard). */
  function kader(el, weken, H) {
    const W = Math.max(280, breedte(el)), m = { l: 38, r: 12, t: 12, b: 26 };
    const svg = d3.select(el).append("svg").attr("width", W).attr("height", H).attr("viewBox", `0 0 ${W} ${H}`);
    const x = d3.scalePoint(weken.map((w) => w.maandag), [m.l + 10, W - m.r - 10]);
    const stap = Math.max(1, Math.ceil(weken.length / Math.floor((W - m.l) / 30)));
    svg.append("g").attr("transform", `translate(0,${H - m.b})`).call(d3.axisBottom(x).tickValues(weken.filter((_, i) => i % stap === 0).map((w) => w.maandag)).tickFormat((d) => weken.find((w) => w.maandag === d).week.replace("wk ", "")))
      .call((g) => g.select(".domain").style("stroke", "var(--as)")).call((g) => g.selectAll("line").style("stroke", "var(--as)"));
    return { svg, x, W, m };
  }
  const yAs = (svg, y, m, W, ticks = 5, fmt = "%") => svg.append("g").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(ticks, fmt)).call((g) => g.select(".domain").remove()).call((g) => g.selectAll("line").attr("x2", W - m.l - m.r).style("stroke", "var(--raster)"));

  /* Lijngrafiek per week met een lijn per soort registratie (te laat, ziek, ongeoorloofd, …). De legenda bestaat uit
   * knoppen waarmee je een lijn aan of uit zet; de as schaalt mee met wat aan staat. Welke lijnen uit staan blijft per
   * grafiek (`id`) onthouden zolang de pagina open is.
   * reeksen: [{ id, naam, kleur, waarde(week) -> getal of null, tekst(week) -> tekst in de tooltip }].
   * procent: de waarden zijn aandelen (as in procenten); anders aantallen. */
  const verloopUit = new Map();
  function verloop(ouder, weken, { id, titel, label, uitleg = "", niveau = "h3", reeksen, procent = true, H = 240, kop = (w) => w.week }) {
    if (!verloopUit.has(id)) verloopUit.set(id, new Set());
    const uit = verloopUit.get(id), { chart, legenda } = grafiek(ouder, { titel, label, uitleg, niveau });
    chart.style.position = "relative";
    const teken = () => {
      chart.replaceChildren();
      const aan = reeksen.filter((r) => !uit.has(r.id)), { svg, x, W, m } = kader(chart, weken, H), T = tip(chart);
      const top = Math.max(procent ? 0.05 : 4, d3.max(aan, (r) => d3.max(weken, (w) => r.waarde(w))) || 0);
      const y = d3.scaleLinear([0, top], [H - m.b, m.t]).nice();
      yAs(svg, y, m, W, 4, procent ? "%" : "d");
      aan.forEach((r) => {
        const pts = weken.filter((w) => r.waarde(w) != null);
        svg.append("path").datum(pts).attr("fill", "none").style("stroke", r.kleur).attr("stroke-width", 2).attr("stroke-linejoin", "round").attr("d", d3.line((w) => x(w.maandag), (w) => y(r.waarde(w))));
        svg.append("g").selectAll("circle").data(pts).join("circle").attr("cx", (w) => x(w.maandag)).attr("cy", (w) => y(r.waarde(w))).attr("r", 3).style("fill", r.kleur);
      });
      const bw = (W - m.l - m.r) / Math.max(1, weken.length);
      weken.forEach((w) => svg.append("rect").attr("x", x(w.maandag) - bw / 2).attr("width", bw).attr("y", m.t).attr("height", H - m.b - m.t).attr("fill", "transparent")
        .on("mousemove", (e) => T.toon(e, [[kop(w), ""], ...aan.map((r) => [r.naam, r.waarde(w) == null ? "—" : r.tekst(w)])])).on("mouseleave", () => T.weg()));
    };
    reeksen.forEach((r) => {
      const b = h("button", { type: "button", class: "lg-knop", "aria-pressed": String(!uit.has(r.id)), title: `${r.naam} aan of uit zetten` }, [h("i", { class: "sw", style: `background:${r.kleur}` }), r.naam]);
      b.addEventListener("click", () => { if (uit.has(r.id)) uit.delete(r.id); else uit.add(r.id); b.setAttribute("aria-pressed", String(!uit.has(r.id))); teken(); });
      legenda.appendChild(b);
    });
    teken();
  }

  /* Lijntje per week (aanwezig %), voor de tabel met studenten. Weken zonder lessen laten een gat. */
  function sparkline(weken, alleWeken, { W = 110, H = 26 } = {}) {
    const svg = d3.create("svg").attr("width", W).attr("height", H).attr("viewBox", `0 0 ${W} ${H}`).attr("aria-hidden", "true");
    const x = d3.scalePoint(alleWeken, [3, W - 3]), y = d3.scaleLinear([0, 1], [H - 3, 3]);
    svg.append("line").attr("x1", 0).attr("x2", W).attr("y1", y(0.8)).attr("y2", y(0.8)).style("stroke", "var(--raster)").attr("stroke-dasharray", "2 2");
    const pts = weken.filter((w) => w.pct != null && x(w.maandag) != null);
    svg.append("path").datum(pts).attr("fill", "none").style("stroke", "var(--c0)").attr("stroke-width", 1.5).attr("d", d3.line((w) => x(w.maandag), (w) => y(w.pct)));
    if (pts.length) { const l = pts[pts.length - 1]; svg.append("circle").attr("cx", x(l.maandag)).attr("cy", y(l.pct)).attr("r", 2.2).style("fill", l.pct < 0.65 ? "var(--bad)" : "var(--c0)"); }
    return svg.node();
  }

  /* ---------- grafiek als PNG naar het klembord ---------- */
  const STIJL = ["fill", "stroke", "stroke-width", "stroke-dasharray", "opacity", "font-size", "font-family", "font-weight", "text-anchor"];
  /* Een losse kopie van de svg waarin de kleuren van het thema (CSS-variabelen) zijn uitgeschreven. */
  /* De kleur van de kaart waar de grafiek op staat (het token, uitgerekend door de browser). */
  function achtergrond(svg) {
    const proef = h("i", { style: "position:absolute;visibility:hidden;background:var(--kaart, #fff)" });
    (svg.parentNode || document.body).appendChild(proef);
    const kleur = getComputedStyle(proef).backgroundColor; proef.remove();
    return /rgba\(\s*0,\s*0,\s*0,\s*0\s*\)|transparent/.test(kleur) || !kleur ? "#ffffff" : kleur;
  }
  function losseSvg(svg) {
    const kopie = svg.cloneNode(true), van = [svg, ...svg.querySelectorAll("*")], naar = [kopie, ...kopie.querySelectorAll("*")];
    van.forEach((n, i) => { const cs = getComputedStyle(n); for (const k of STIJL) naar[i].style.setProperty(k, cs.getPropertyValue(k)); });
    const W = +svg.getAttribute("width") || svg.clientWidth, H = +svg.getAttribute("height") || svg.clientHeight;
    kopie.setAttribute("xmlns", "http://www.w3.org/2000/svg"); kopie.setAttribute("width", W); kopie.setAttribute("height", H);
    const vlak = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    vlak.setAttribute("width", W); vlak.setAttribute("height", H); vlak.setAttribute("fill", achtergrond(svg));
    kopie.insertBefore(vlak, kopie.firstChild);
    return { tekst: new XMLSerializer().serializeToString(kopie), W, H };
  }
  function svgNaarPng(svg, schaal = 2) {
    const { tekst, W, H } = losseSvg(svg);
    return new Promise((ok, fout) => {
      const img = new Image();
      img.onload = () => {
        const cv = document.createElement("canvas"); cv.width = W * schaal; cv.height = H * schaal;
        const cx = cv.getContext("2d"); cx.scale(schaal, schaal); cx.drawImage(img, 0, 0, W, H);
        cv.toBlob((b) => (b ? ok(b) : fout(new Error("geen afbeelding"))), "image/png");
      };
      img.onerror = () => fout(new Error("de grafiek kon niet worden omgezet"));
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(tekst);
    });
  }
  async function kopieer(chart, knop) {
    const svg = chart.querySelector("svg");
    if (!svg) return DT.toast("Er is geen grafiek om te kopiëren", "err");
    try {
      const blob = await svgNaarPng(svg);
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      DT.toast("Grafiek gekopieerd naar het klembord", "ok");
    } catch (e) { DT.toast(`Kopiëren mislukt: ${e.message || e}`, "err", 5000); }
    knop && knop.focus();
  }

  const leegte = (el, tekst) => el.appendChild(h("p", { class: "muted", text: tekst }));
  /* Kaart van een signalering. */
  function signaal(r, extra = null) {
    return h("div", { class: "sig " + r.ernst }, [h("span", { class: "sig-lab", text: C.ERNST[r.ernst] }), h("b", { text: r.titel }), h("p", { text: r.tekst }), extra]);
  }
  const nl = (ms, metTijd = false) => new Date(ms).toLocaleDateString("nl-NL", { day: "numeric", month: "short", year: "numeric", ...(metTijd ? { hour: "2-digit", minute: "2-digit" } : {}) });

  return { KLEIN, h, knop, schaduw, breedte, tip, metTip, cel, heat, wekenVan, lijst, twee, num, grafiek, blok, staal, kader, yAs, verloop, sparkline, losseSvg, svgNaarPng, kopieer, leegte, signaal, nl };
})();
