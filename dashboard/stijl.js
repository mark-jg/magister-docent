/* Aanwezigheidsdashboard: de opmaak. Het dashboard staat als pagina binnen Magister; de inhoud, de vensters en de
 * afdruk staan elk in een eigen shadow root met deze stijl, zodat Magisters eigen stylesheets er niet doorheen
 * lopen. Alle kleuren, het lettertype en de afrondingen komen van Magisters tokens (--sl-*): zo volgt het dashboard
 * Magister en elk thema van de extensie (ook donker), net als Lesregistraties en de Te laat-balie. De signaalkleuren
 * (groen, oranje, rood) worden met de tekstkleur gemengd, zodat ze op een lichte en een donkere ondergrond leesbaar
 * blijven. Geen externe fonts. */
var DashStijl = `
:host { display: block; min-width: 0;
  --dt-fg: var(--sl-color-tab-default-foreground, #233243);
  --dt-muted: color-mix(in srgb, var(--dt-fg) 62%, transparent);
  --dt-line: var(--sl-color-card-border, #bcbcbc);
  --dt-accent: var(--sl-color-button-primary-solid-idle-background, #056dc2);
  --dt-font: var(--sl-text-typeset-font-family-body, open-sans), sans-serif;
  --kop-font: var(--sl-text-typeset-font-family-heading, open-sans), sans-serif;
  --kaart: var(--sl-color-card-background, #fefefe);
  --paneel: var(--sl-elevation-surface-base-default, #f6f8fa);
  --vlak: var(--sl-elevation-surface-raised-sunken, #f6f8fa);
  --hover: var(--sl-color-tab-hover-background, #ddeffe);
  --actief: var(--sl-color-tab-active-background, #b7defd);
  --r: var(--sl-size-borderRadius-default, 4px); --rl: var(--sl-size-borderRadius-lg, 8px);
  --ok: color-mix(in srgb, #1e8a4c 78%, var(--dt-fg));
  --warn: color-mix(in srgb, #c98a00 80%, var(--dt-fg));
  --bad: color-mix(in srgb, var(--sl-color-border-accent-red-bold, #d7263d) 82%, var(--dt-fg));
  --raster: color-mix(in srgb, var(--dt-fg) 12%, transparent);
  --as: color-mix(in srgb, var(--dt-fg) 40%, transparent);
  --ref: color-mix(in srgb, var(--dt-fg) 60%, transparent);
  --c0: color-mix(in srgb, var(--dt-accent) 80%, var(--dt-fg));
  --c1: color-mix(in srgb, #2f7ed8 80%, var(--dt-fg)); --c2: var(--bad); --c3: color-mix(in srgb, var(--dt-fg) 50%, transparent);
  --c4: color-mix(in srgb, #8944ab 80%, var(--dt-fg)); --c5: color-mix(in srgb, #c4520a 80%, var(--dt-fg));
  --c6: var(--ok); --c7: color-mix(in srgb, #d12a7c 80%, var(--dt-fg));
  color: var(--dt-fg); font-family: var(--dt-font); font-size: 14px; line-height: 20px; }
* { box-sizing: border-box; }
[hidden] { display: none !important; }
.ad { width: min(1200px, calc(100% - 4rem)); margin: 0 auto; padding: 16px 0 32px; display: flex; flex-direction: column; gap: 16px; min-width: 0; }
h1, h2, h3 { font-family: var(--kop-font); color: var(--dt-fg); }
h2 { font-size: 16px; line-height: 24px; font-weight: 700; margin: 0 0 8px; }
h3 { font-size: 14px; line-height: 20px; font-weight: 700; margin: 16px 0 6px; }
p { margin: 0; }
.muted { color: var(--dt-muted); font-size: 13px; }
.boven { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; }
.boven:not(:has(> :not(:empty, [hidden]))) { display: none; }
.stand { font-size: 13px; color: var(--dt-muted); display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-left: auto; }
.stand:empty { display: none; }
.draai { width: 12px; height: 12px; border-radius: 50%; border: 2px solid color-mix(in srgb, currentColor 30%, transparent); border-top-color: currentColor; animation: draai 0.9s linear infinite; }
@keyframes draai { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .draai { animation: none; } }
.subs { display: flex; flex-wrap: wrap; gap: 6px; }
.subs:empty { display: none; }
button.sub { font: inherit; font-size: 14px; padding: 5px 14px; border-radius: 999px; cursor: pointer; border: 1px solid color-mix(in srgb, currentColor 28%, transparent); background: transparent; color: inherit; }
button.sub:hover { background: color-mix(in srgb, currentColor 8%, transparent); }
button.sub:focus-visible { outline: 2px solid var(--sl-color-border-focused, #1f97f9); outline-offset: 2px; }
button.sub[aria-pressed="true"] { background: var(--sl-color-background-accent-blue-bold, #1f6fd0); border-color: transparent; color: #fff; cursor: default; }
.elders { display: grid; gap: 10px; justify-items: start; }
button, select, input { font-family: inherit; }
select, input[type="date"], input[type="search"] { height: 36px; padding: 0 10px; border: 1px solid var(--dt-line); border-radius: var(--r); background: var(--kaart); color: var(--dt-fg); font-size: 14px; color-scheme: light dark; }
:focus-visible { outline: 2px solid var(--dt-accent); outline-offset: 1px; }
dna-card { display: block; min-width: 0; }
/* Een eigen kaart in de vorm van Magisters kaart, voor wat direct bij het tekenen gemeten moet worden (grafieken). */
.kaart { min-width: 0; background: var(--kaart); border: 1px solid var(--dt-line); border-radius: var(--rl); padding: 16px; box-shadow: var(--sl-elevation-shadow-sm, 0 2px 4px rgba(34,34,34,.08)); }
/* Buiten Magister (of als een onderdeel niet is opgebouwd) zien de kaarten en knoppen er toch als zodanig uit. */
dna-card:not(:defined) { background: var(--kaart); border: 1px solid var(--dt-line); border-radius: var(--rl); padding: 16px; }
dna-button { cursor: pointer; }
dna-button[disabled] { pointer-events: none; opacity: .5; }
dna-button:not(:defined) { display: inline-flex; align-items: center; height: 36px; padding: 0 14px; border: 1px solid var(--dt-line); border-radius: var(--r); background: var(--kaart); color: var(--dt-fg); font-weight: 600; white-space: nowrap; }
dna-button[size="sm"]:not(:defined) { height: 28px; padding: 0 10px; font-size: 13px; }
dna-button[variant="primary"]:not(:defined) { background: var(--dt-accent); border-color: var(--dt-accent); color: #fff; }
dna-button[fill="clear"]:not(:defined) { border-color: transparent; background: transparent; color: var(--dt-accent); }
.aan { box-shadow: inset 0 -2px 0 var(--dt-accent); }

.schakel { display: inline-flex; gap: 8px; align-items: center; cursor: pointer; }
.inline { display: inline-flex; gap: 8px; align-items: center; }
.klassen summary { font-size: 16px; line-height: 24px; }
.klassen[open] summary { margin-bottom: 8px; }
.klassen table.lijst td { padding: 4px 8px; }
.klassen table.lijst tr:last-child td { border-bottom: 0; }
.klassen td.acties { text-align: right; white-space: nowrap; }
.klassen .merk { margin-left: 6px; }
.tekstknop { all: unset; cursor: pointer; font: inherit; font-weight: 600; color: var(--dt-accent); padding: 2px 6px; border-radius: var(--r); }
.tekstknop:hover { background: var(--hover); }
.letop { all: unset; cursor: pointer; font: inherit; color: inherit; text-decoration: underline dotted; text-underline-offset: 3px; border-radius: var(--r); }
.letop::before { content: ""; display: inline-block; width: 7px; height: 7px; border-radius: 50%; background: var(--warn); margin-right: 5px; vertical-align: 1px; }
.letop:hover { color: var(--dt-fg); }
.letop:focus-visible { outline: 2px solid var(--dt-accent); outline-offset: 2px; }
.tekstknop:focus-visible { outline: 2px solid var(--dt-accent); outline-offset: 1px; }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.melding { padding: 10px 12px; border-radius: var(--rl); border: 1px solid color-mix(in srgb, var(--warn) 50%, var(--dt-line)); background: color-mix(in srgb, var(--warn) 12%, var(--kaart)); }
.melding.fout, .waarschuw { padding: 10px 12px; border-radius: var(--rl); border: 1px solid color-mix(in srgb, var(--bad) 50%, var(--dt-line)); background: color-mix(in srgb, var(--bad) 12%, var(--kaart)); }
#inhoud { display: flex; flex-direction: column; gap: 12px; min-width: 0; }

.filters { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.filters select { width: auto; max-width: 16rem; padding-top: 4px; padding-bottom: 4px; font-size: 13px; }
.filters input { font-size: 13px; padding-top: 4px; padding-bottom: 4px; }
.keuzes { display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: center; padding-left: 12px; margin-left: 4px; border-left: 1px solid var(--dt-line); }
.keuzes:empty { display: none; }
.keuzes label { font-size: 13px; color: var(--dt-muted); display: flex; gap: 6px; align-items: center; }
.keuze-groep { display: inline-flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.keuze-groep.zoom { display: flex; margin: 2px 0 10px; } .keuze-groep.zoom button.sub { font-size: 13px; padding: 3px 12px; }
.redenen { margin-top: 10px; }
/* Analyse maken: de vragen, de dia's en het presenteren. */
.ad:has(.wz, .wz-balk) > .boven .subs { display: none; }
/* Bij de vragen staat de stand van het ophalen er alleen zolang er iets wordt opgehaald. */
.ad:has(.wz) > .boven:not(:has(.draai)) { display: none; }
.wz { max-width: 760px; margin: 0 auto; width: 100%; display: flex; flex-direction: column; gap: 12px; }
.wz h3 { margin: 4px 0 0; font-size: 20px; line-height: 26px; }
.wz-stappen { list-style: none; display: flex; flex-wrap: wrap; gap: 6px 18px; margin: 0; padding: 0; font-size: 12px; color: var(--dt-muted); counter-reset: wz; }
.wz-stappen li { counter-increment: wz; } .wz-stappen li::before { content: counter(wz) ". "; }
.wz-stappen li.nu { color: var(--dt-fg); font-weight: 600; } .wz-stappen li.af { color: var(--ok); }
.wz-opties { display: grid; gap: 8px; }
.wz-opties.twee { grid-template-columns: repeat(2, minmax(0, 1fr)); }
@media (max-width: 640px) { .wz-opties.twee { grid-template-columns: minmax(0, 1fr); } }
.wz-kopje { grid-column: 1 / -1; margin-top: 6px; font-size: 12px; text-transform: uppercase; letter-spacing: .04em; color: var(--dt-muted); }
.wz-optie { all: unset; box-sizing: border-box; display: flex; gap: 12px; align-items: flex-start; padding: 10px 14px; border: 1px solid var(--dt-line); border-radius: var(--rl); cursor: pointer; }
.wz-optie:hover { border-color: var(--dt-muted); } .wz-optie:focus-visible { outline: 2px solid var(--dt-accent); outline-offset: 2px; }
.wz-optie[aria-checked="true"] { border-color: var(--c0); background: color-mix(in srgb, var(--c0) 8%, transparent); }
.wz-optie b { display: block; font-size: 15px; } .wz-optie small { display: block; color: var(--dt-muted); font-size: 13px; }
.wz-vink, .wz-rond { flex: none; width: 18px; height: 18px; margin-top: 2px; border: 2px solid var(--dt-muted); border-radius: 4px; position: relative; } .wz-rond { border-radius: 50%; }
.wz-optie[aria-checked="true"] .wz-vink, .wz-optie[aria-checked="true"] .wz-rond { border-color: var(--c0); background: var(--c0); }
.wz-optie[aria-checked="true"] .wz-vink::after { content: ""; position: absolute; left: 4px; top: 0; width: 5px; height: 10px; border: solid #fff; border-width: 0 2px 2px 0; transform: rotate(45deg); }
.wz-optie[aria-checked="true"] .wz-rond::after { content: ""; position: absolute; inset: 3px; border-radius: 50%; background: #fff; }
/* Wat bij de eerdere antwoorden niet te kiezen is, blijft staan maar doet niets. */
.wz-optie.is-uit { opacity: .5; cursor: not-allowed; } .wz-optie.is-uit:hover { border-color: var(--dt-line); }
.wz-stap { all: unset; cursor: pointer; border-radius: var(--r); } .wz-stap:hover { text-decoration: underline; } .wz-stap:focus-visible { outline: 2px solid var(--dt-accent); outline-offset: 2px; }
/* Klassen kiezen: per leerjaar een rij knoppen die je aan- en uitzet. */
.wz-kiesrij { display: flex; flex-wrap: wrap; gap: 4px 6px; align-items: center; } .wz-kiesrij > .muted { margin-right: auto; }
.wz-opl { display: flex; flex-direction: column; gap: 8px; }
.wz-jaar { display: grid; grid-template-columns: 10.5rem minmax(0, 1fr); gap: 6px 12px; align-items: start; } .wz-jaar > .wz-chip { justify-self: start; }
@media (max-width: 640px) { .wz-jaar { grid-template-columns: minmax(0, 1fr); } }
.wz-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.wz-chip { all: unset; box-sizing: border-box; display: inline-flex; align-items: baseline; gap: 6px; padding: 4px 12px; border: 1px solid var(--dt-line); border-radius: 999px; cursor: pointer; font-size: 14px; line-height: 20px; white-space: nowrap; }
.wz-chip small { color: var(--dt-muted); font-size: 12px; font-weight: 400; font-variant-numeric: tabular-nums; }
.wz-chip:hover { border-color: var(--dt-muted); } .wz-chip:focus-visible { outline: 2px solid var(--dt-accent); outline-offset: 2px; }
.wz-chip[aria-checked="true"] { border-color: var(--c0); background: color-mix(in srgb, var(--c0) 12%, transparent); font-weight: 600; }
.wz-chip[aria-checked="mixed"] { border-color: var(--c0); border-style: dashed; }
.wz-datums { display: flex; flex-wrap: wrap; gap: 12px; }
.wz-veld { display: inline-flex; flex-direction: column; gap: 2px; font-size: 13px; color: var(--dt-muted); }
.wz-veld input { font: inherit; font-size: 14px; color: var(--dt-fg); padding: 5px 8px; border: 1px solid var(--dt-line); border-radius: var(--r); background: transparent; color-scheme: light dark; }
.wz-veld input:focus-visible { outline: 2px solid var(--dt-accent); outline-offset: 1px; }
.wz-niet { margin: 0; }
.wz-knoppen { display: flex; flex-wrap: wrap; gap: 8px; justify-content: flex-end; align-items: center; }
.wz-balk { display: flex; flex-wrap: wrap; gap: 10px 16px; align-items: center; justify-content: space-between; }
.wz-balk > div:first-child { min-width: 0; flex: 1 1 320px; } .wz-balk p { margin: 0; }
/* Waarover de analyse gaat: elk deel is een knop terug naar de vraag erover. */
.wz-over { display: flex; flex-wrap: wrap; gap: 2px 6px; align-items: center; margin: 4px 0 2px -6px; }
table.wz-heat td { min-width: 62px; padding: 8px 6px; font-size: 13px; } table.wz-heat th.rh, table.wz-heat td.rh { min-width: 120px; background: var(--kaart); }
/* In een dia staan geen knoppen die naar een tabblad van Analytics gaan: die pagina is hier niet. */
.wz-dia .sig-acties, .wz-dia td .tekstknop.geen-print { display: none; }
.wz-podium { visibility: hidden; height: 0; overflow: hidden; }
.wz-dias { display: flex; flex-direction: column; gap: 24px; }
.wz-dia { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.wz-kop { display: flex; gap: 12px; align-items: baseline; } .wz-nr { flex: none; color: var(--dt-muted); font-size: 12px; font-variant-numeric: tabular-nums; }
.wz-titel { flex: 1; margin: 0; font-size: 22px; line-height: 28px; font-weight: 600; } .wz-kern { margin: 0; font-size: 16px; line-height: 24px; }
.wz-titel, .wz-kern { border-radius: var(--r); outline: none; } .wz-titel:hover, .wz-kern:hover { background: color-mix(in srgb, var(--dt-fg) 5%, transparent); }
.wz-titel:focus, .wz-kern:focus { box-shadow: 0 0 0 2px var(--dt-accent); }
.wz-kern:empty::before, .wz-titel:empty::before { content: attr(data-leeg); color: var(--dt-muted); }
.wz-acties { flex: none; display: inline-flex; gap: 2px; align-items: center; }
/* Presenteren: alleen de gekozen dia, groot en zonder bediening van de pagina. */
.ad.presenteer { width: min(1500px, calc(100% - 6rem)); min-height: 100vh; padding: 28px 0 72px; justify-content: center; }
.ad.presenteer > .boven, .ad.presenteer #filters, .ad.presenteer #chips, .ad.presenteer .wz-balk, .ad.presenteer .wz-acties, .ad.presenteer .geen-print, .ad.presenteer .kopieer, .ad.presenteer .wz-dia:not(.nu) { display: none !important; }
.ad.presenteer .wz-titel { font-size: 34px; line-height: 42px; } .ad.presenteer .wz-kern { font-size: 21px; line-height: 30px; } .ad.presenteer .wz-kern:empty { display: none; }
.ad.presenteer .wz-nr { display: none; } .ad.presenteer .wz-dia { gap: 14px; }
.wz-bediening { position: fixed; left: 50%; bottom: 14px; transform: translateX(-50%); display: flex; gap: 6px; align-items: center; padding: 4px 10px; border: 1px solid var(--dt-line); border-radius: 999px; background: var(--kaart); opacity: .35; transition: opacity .15s; }
.wz-bediening:hover, .wz-bediening:focus-within { opacity: 1; } .wz-teller { min-width: 52px; text-align: center; font-variant-numeric: tabular-nums; color: var(--dt-muted); }
:host(:fullscreen) { background: var(--dt-bg, #fff); overflow: auto; }
.blok > .muted { margin: 2px 0 10px; }
.blok-lijf { min-width: 0; }
.blok .grafiek-kop > .muted { font-size: 13px; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; }
.chips:empty { display: none; }
.chip { font-size: 13px; line-height: 20px; padding: 2px 10px; border-radius: 999px; border: 1px solid var(--dt-line); background: var(--kaart); color: var(--dt-fg); cursor: pointer; }
.chip:hover { background: var(--hover); }
section.blad { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
section.blad > h2.print-titel { display: none; }

.kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; }
.big { font-family: var(--kop-font); font-size: 28px; line-height: 36px; font-weight: 700; font-variant-numeric: tabular-nums; display: block; margin: 2px 0; }
.legend { display: flex; gap: 14px; flex-wrap: wrap; font-size: 13px; color: var(--dt-muted); margin: 4px 0; align-items: center; }
.sw { display: inline-block; width: 12px; height: 12px; border-radius: 3px; vertical-align: -2px; margin-right: 4px; }
.sw.lijn { height: 3px; vertical-align: 3px; }
.sw.streep { height: 0; border-top: 2px dashed var(--ref); vertical-align: 3px; background: none; }
.lg-knop { all: unset; cursor: pointer; font: inherit; color: inherit; padding: 2px 9px 2px 7px; border: 1px solid var(--dt-line); border-radius: 999px; }
.lg-knop:hover { border-color: var(--dt-muted); }
.lg-knop:focus-visible { outline: 2px solid var(--dt-accent); outline-offset: 2px; }
.lg-knop[aria-pressed="false"] { opacity: .6; text-decoration: line-through; }
.lg-knop[aria-pressed="false"] .sw { background: none !important; box-shadow: inset 0 0 0 1.5px var(--dt-muted); }
.grafiek { position: relative; }
.grafiek-kop { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.grafiek-kop h3 { margin-bottom: 0; }
.chart { position: relative; min-height: 120px; }
.chart svg { display: block; max-width: 100%; }
.chart svg text { font-size: 11px; fill: var(--dt-muted); font-family: var(--dt-font); }
.chart svg text.sterk { fill: var(--dt-fg); }
.tip { position: absolute; pointer-events: none; z-index: 5; background: var(--kaart); color: var(--dt-fg); border: 1px solid var(--dt-line); box-shadow: var(--sl-elevation-shadow-overlay, 0 6px 20px rgba(0,0,0,.18)); border-radius: var(--rl); padding: 8px 10px; font-size: 12px; line-height: 18px; max-width: 260px; text-align: left; }
.tip .k { color: var(--dt-muted); }

.heat-wrap { position: relative; overflow-x: auto; min-height: 60px; }
table.heat { border-collapse: separate; border-spacing: 2px; font-size: 12px; font-variant-numeric: tabular-nums; }
table.heat th { font-weight: 600; color: var(--dt-muted); padding: 4px 6px; text-align: center; white-space: nowrap; font-size: 11px; }
table.heat th.rh, table.heat td.rh { text-align: left; color: var(--dt-fg); position: sticky; left: 0; background: var(--paneel); z-index: 1; min-width: 150px; max-width: 260px; }
table.heat td.rh .sub { display: block; font-size: 11px; color: var(--dt-muted); }
table.heat td { padding: 5px 6px; text-align: center; border-radius: var(--r); min-width: 30px; }
table.heat tr.click { cursor: pointer; }
table.heat tr.click:hover td.rh { text-decoration: underline; }
table.heat td.sum { font-weight: 600; }
table.heat td.klik { cursor: pointer; }
.h0 { background: color-mix(in srgb, var(--bad) 45%, var(--kaart)); }
.h1 { background: color-mix(in srgb, var(--warn) 42%, var(--kaart)); }
.h2 { background: color-mix(in srgb, var(--ok) 22%, var(--kaart)); }
.h3 { background: color-mix(in srgb, var(--ok) 50%, var(--kaart)); }
.hx { background: var(--kaart); color: var(--dt-muted); }
.hk { background: repeating-linear-gradient(135deg, var(--kaart), var(--kaart) 4px, color-mix(in srgb, var(--dt-fg) 14%, var(--kaart)) 4px, color-mix(in srgb, var(--dt-fg) 14%, var(--kaart)) 8px); color: var(--dt-muted); }
.g0 { background: var(--kaart); } .g1 { background: color-mix(in srgb, var(--warn) 22%, var(--kaart)); } .g2 { background: color-mix(in srgb, var(--warn) 50%, var(--kaart)); }
.g3 { background: color-mix(in srgb, var(--bad) 40%, var(--kaart)); } .g4 { background: color-mix(in srgb, var(--bad) 68%, var(--kaart)); }
.up, .pos { color: var(--ok); } .down, .neg { color: var(--bad); }
.controls { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; margin: 4px 0 8px; }
.controls label { font-size: 13px; color: var(--dt-muted); display: flex; gap: 6px; align-items: center; }
.weeknav { display: inline-flex; gap: 6px; align-items: center; flex-wrap: wrap; }

.grid-wrap { position: relative; min-height: 200px; }
.wk { display: grid; grid-template-columns: 44px repeat(5, 1fr); gap: 4px; }
.wk-head { font-size: 13px; font-weight: 600; text-align: center; padding-bottom: 4px; }
.wk-head .dt { display: block; font-weight: 400; color: var(--dt-muted); font-size: 11px; }
.wk-col { position: relative; border-top: 1px solid var(--raster); }
.wk-hours { position: relative; }
.wk-hours span { position: absolute; right: 4px; font-size: 11px; color: var(--dt-muted); transform: translateY(-50%); font-variant-numeric: tabular-nums; }
.hline { position: absolute; left: 0; right: 0; border-top: 1px dashed var(--raster); }
.blk { position: absolute; left: 2px; right: 2px; border-radius: var(--r); padding: 4px 6px; overflow: hidden; font-size: 11px; line-height: 14px; color: var(--dt-fg); }
.blk b { display: block; font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.blk .pct { font-variant-numeric: tabular-nums; font-weight: 600; font-size: 13px; }
.blk.dim { opacity: .3; }
.blk.weg { background: color-mix(in srgb, var(--dt-fg) 12%, var(--kaart)); color: var(--dt-muted); border: 1px dashed var(--as); }
.blk.weg b { text-decoration: line-through; }
.day-list .blk { position: static; margin-bottom: 4px; }

table.lijst { border-collapse: collapse; width: 100%; font-size: 13px; font-variant-numeric: tabular-nums; }
table.lijst th, table.lijst td { text-align: left; padding: 6px 8px; border-bottom: 1px solid var(--dt-line); vertical-align: middle; }
table.lijst th { color: var(--dt-muted); font-weight: 600; white-space: nowrap; }
table.lijst th button { all: unset; cursor: pointer; font: inherit; color: inherit; }
table.lijst th button:focus-visible { outline: 2px solid var(--dt-accent); outline-offset: 2px; }
table.lijst td.num, table.lijst th.num { text-align: right; }
table.lijst td.num { white-space: nowrap; }
table.lijst td:first-child { min-width: 130px; }
table.lijst td .sub { display: block; color: var(--dt-muted); font-size: 12px; }
table.lijst td .st-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 6px; color: var(--dt-muted); font-size: 12px; white-space: nowrap; }
table.lijst.dicht td { padding: 4px 8px; }
table.lijst.dicht td:first-child { min-width: 250px; }
table.lijst.dicht td .st-meta { flex-wrap: nowrap; }
table.lijst.dicht td .st-meta .merk { margin: 0; line-height: 14px; }
table.lijst tr.klik { cursor: pointer; }
table.lijst tr.klik:hover td { background: var(--hover); }
table.lijst tr.sel td { background: var(--actief); }
table.lijst td.num.h0, table.lijst td.num.h1, table.lijst td.num.h2, table.lijst td.num.h3 { font-weight: 600; }
.tabel-wrap { overflow-x: auto; position: relative; }
.balkje { display: inline-block; width: 60px; height: 7px; border-radius: 4px; background: var(--raster); overflow: hidden; vertical-align: middle; margin-right: 6px; }
.balkje i { display: block; height: 100%; background: var(--bad); }
.merk { display: inline-block; font-size: 11px; line-height: 16px; padding: 1px 7px; border-radius: 999px; margin: 1px 3px 1px 0; border: 1px solid var(--dt-line); white-space: nowrap; }
.merk.hoog { border-color: var(--bad); color: var(--bad); } .merk.midden { border-color: var(--warn); color: var(--warn); } .merk.positief { border-color: var(--ok); color: var(--ok); }

.signalen { display: flex; flex-direction: column; gap: 4px; }
.sig-grid { display: grid; grid-template-columns: minmax(0, 1.8fr) minmax(280px, 1fr); gap: 12px 24px; align-items: start; }
@media (max-width: 1100px) { .sig-grid { grid-template-columns: minmax(0, 1fr); } }
.sig-kol { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.sig-kop { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; min-height: 32px; }
.sig-kop h3 { margin: 0 auto 0 0; }
.sig-kies { display: flex; flex-wrap: wrap; gap: 4px; }
button.sub.klein { font-size: 13px; padding: 2px 10px; }
.sig-groep { font-size: 12px; text-transform: uppercase; letter-spacing: .04em; color: var(--dt-muted); margin-top: 4px; }
details.sig { padding: 0; }
details.sig summary { display: flex; align-items: baseline; gap: 8px; padding: 6px 10px; cursor: pointer; list-style: none; }
details.sig summary::-webkit-details-marker { display: none; }
details.sig summary::after { content: "▸"; margin-left: auto; color: var(--dt-muted); }
details.sig[open] summary::after { content: "▾"; }
details.sig summary:hover { background: var(--hover); }
details.sig summary:focus-visible { outline: 2px solid var(--dt-accent); outline-offset: -2px; }
details.sig summary b { display: inline; margin: 0; font-weight: 600; min-width: 0; }
details.sig summary .merk { flex: none; }
details.sig > p { padding: 0 10px 8px; max-width: 90ch; }
.sig-meer { padding: 0 10px 10px; display: flex; flex-direction: column; gap: 8px; }
.sig-fig { margin: 0; max-width: 480px; }
.sig-graf { display: block; width: 100%; height: auto; }
.sig-fig figcaption { display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 12px; color: var(--dt-muted); }
.sig-leg i { display: inline-block; width: 12px; height: 3px; border-radius: 2px; margin-right: 5px; vertical-align: middle; }
.sig-leg i.norm { background: none; border-top: 2px dashed var(--ref); height: 0; }
.sig-acties { display: flex; flex-wrap: wrap; gap: 8px; }
.sig { background: var(--kaart); border: 1px solid var(--dt-line); border-left: 4px solid var(--warn); border-radius: var(--rl); padding: 10px 12px; }
.sig.hoog { border-left-color: var(--bad); } .sig.positief { border-left-color: var(--ok); }
.sig b { display: block; margin: 2px 0 4px; }
.sig-lab { font-size: 11px; text-transform: uppercase; letter-spacing: .04em; color: var(--dt-muted); }
.sig dna-button { margin-top: 8px; }

.detail { display: flex; flex-direction: column; gap: 8px; }
.detail-kop { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; justify-content: space-between; }
.detail-kop h2 { margin: 0; }
.status-rij { display: flex; flex-wrap: wrap; gap: 8px 14px; align-items: center; }
.status-rij label { display: inline-flex; gap: 8px; align-items: center; font-weight: 600; }
.merk.status { border-color: var(--as); color: var(--dt-muted); background: var(--vlak); }
.kop-knoppen { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.detail-twee { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 16px; }
.cijfers { display: flex; flex-wrap: wrap; gap: 6px 18px; }
.cijfers b { font-variant-numeric: tabular-nums; }

.voet { margin-top: 8px; }
dialog.instel { width: min(860px, 94vw); max-height: 88vh; padding: 0; border: 1px solid var(--dt-line); border-radius: var(--rl); background: var(--paneel); color: var(--dt-fg); box-shadow: var(--sl-elevation-shadow-overlay, 0 12px 32px rgba(0,0,0,.2)); }
dialog.instel::backdrop { background: rgba(34,34,34,.4); }
.instel-in { display: flex; flex-direction: column; gap: 16px; padding: 16px 20px 20px; }
.instel-kop { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.instel-kop h2 { margin: 0; font-size: 18px; }
.opslag-rij { display: flex; flex-wrap: wrap; gap: 10px 18px; align-items: center; margin-bottom: 8px; }
.avg p { max-width: 90ch; margin-bottom: 6px; }
details summary { cursor: pointer; font-weight: 700; font-family: var(--kop-font); }
details ul { margin: 8px 0 0; padding-left: 1.2em; max-width: 90ch; }
details li { margin-bottom: 4px; }

.rijknop { all: unset; cursor: pointer; font: inherit; color: inherit; font-weight: 600; }
.rijknop:hover { text-decoration: underline; }
.rijknop:focus-visible, .blk:focus-visible, table.heat td[role="button"]:focus-visible { outline: 2px solid var(--dt-accent); outline-offset: 2px; }
.print-kop, .print-week { display: none; }
.print-week { font-size: 13px; }

/* venster */
.modal { position: fixed; inset: 0; z-index: 1350; display: grid; place-items: center; background: rgba(34,34,34,.4); }
.modalkaart { width: min(560px, 92vw); max-height: 86vh; overflow: auto; box-shadow: var(--sl-elevation-shadow-overlay, 0 12px 32px rgba(0,0,0,.2)); }
.modalin { display: flex; flex-direction: column; gap: 12px; }
.modalin h2 { margin: 0; }
.modalin label.veld { display: flex; flex-direction: column; gap: 4px; font-size: 13px; color: var(--dt-muted); }
.modalin .rij { display: flex; gap: 10px; flex-wrap: wrap; }
.modalin .rij > * { flex: 1 1 140px; }
.knoppen { display: flex; gap: 8px; justify-content: flex-end; flex-wrap: wrap; }
fieldset { border: 1px solid var(--dt-line); border-radius: var(--rl); padding: 8px 12px; margin: 0; display: flex; flex-direction: column; gap: 8px; }
legend { font-size: 13px; color: var(--dt-muted); padding: 0 4px; }
.stappen { list-style: none; margin: 0; padding: 0; display: flex; gap: 6px; font-size: 13px; color: var(--dt-muted); }
.stappen li { padding: 2px 10px; border-radius: 999px; border: 1px solid var(--dt-line); }
.stappen li.nu { background: var(--dt-accent); border-color: transparent; color: #fff; font-weight: 600; }
.stappen li.klaar { color: var(--dt-fg); }
.modalin h3.stap-titel { margin: 0; }
table.controle { border-collapse: collapse; width: 100%; }
table.controle th { text-align: left; vertical-align: top; font-weight: 600; white-space: nowrap; padding: 5px 14px 5px 0; color: var(--dt-muted); font-size: 13px; }
table.controle td { padding: 5px 0; }
table.controle tr + tr :is(th, td) { border-top: 1px solid var(--raster); }
.keuze { display: flex; gap: 8px; align-items: flex-start; cursor: pointer; }
.keuze small { display: block; color: var(--dt-muted); font-size: 13px; }
.balk { height: 6px; border-radius: 3px; background: var(--raster); overflow: hidden; }
.balk i { display: block; height: 100%; width: 0; background: var(--dt-accent); transition: width .2s; }

@media (max-width: 640px) { .ad { width: calc(100% - 1.5rem); } table.heat th.rh, table.heat td.rh { min-width: 110px; } }

/* afdruk: de inhoud staat dan in een eigen vak direct onder <body> (zie export.js) */
:host(.print) { --kaart: #fff; --paneel: #fff; --vlak: #fff; --dt-fg: #111; --dt-line: #bbb; --dt-accent: #1b3a5c; color: #111; background: #fff; }
:host(.print) .ad { width: 680px; padding: 0; gap: 8px; }
:host(.print) :is(#klassenkaart, #filters, .chips, .voet, .leeg, .geen-print, .kopieer) { display: none !important; }
:host(.print) .print-kop { display: block; font-size: 11px; line-height: 16px; border-bottom: 1px solid #999; padding-bottom: 6px; margin-bottom: 6px; }
:host(.print) .print-kop b { font-size: 16px; line-height: 24px; display: block; }
:host(.print) .print-week { display: block; }
:host(.print) section.blad > h2.print-titel { display: block; }
:host(.print) section.blad + section.blad { break-before: page; }
:host(.print) :is(.heat-wrap, .tabel-wrap) { overflow: visible; }
:host(.print) :is(table.heat th.rh, table.heat td.rh) { position: static; background: #fff; }
:host(.print) :is(.sig, dna-card.kpi, .grafiek) { break-inside: avoid; }
:host(.print) .kaart { box-shadow: none; }
:host(.print) :is(.h0, .h1, .h2, .h3, .hk, .g1, .g2, .g3, .g4, .blk, .sw, .balkje i, svg, svg *) { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
:host(.print) .chart svg { max-width: 100%; height: auto; }
.gesprek { font-size: 11pt; line-height: 1.4; color: #111; width: 680px; }
.gesprek h1 { font-size: 16pt; margin: 0 0 2mm; } .gesprek h2 { font-size: 11pt; margin: 5mm 0 1.5mm; }
.gesprek .kopregel { display: flex; justify-content: space-between; gap: 10mm; border-bottom: 1px solid #999; padding-bottom: 2mm; margin-bottom: 2mm; }
.gesprek table { border-collapse: collapse; width: 100%; font-size: 10pt; } .gesprek th, .gesprek td { text-align: left; padding: 1mm 2mm; border-bottom: 1px solid #ccc; }
.gesprek td.num, .gesprek th.num { text-align: right; }
.gesprek .sig { padding: 2mm 3mm; margin-bottom: 1.5mm; } .gesprek .sig p { font-size: 10pt; }
.gesprek .lijnen div { border-bottom: 1px solid #999; height: 8mm; }
.gesprek .voetnoot { font-size: 8pt; color: #555; margin-top: 4mm; }
`;

/* Wat in het document zelf moet staan (buiten de shadow roots): de plek van de pagina tussen Magisters eigen
 * onderdelen, zoals bij Lesregistraties en de Te laat-balie, en het weglaten van Magister tijdens het afdrukken. */
var DashStijlPagina = `
ui-view.dt-ad-open > mg-att-tiles { display: none !important; }
#dt-adp { display: block; min-width: 0; min-height: 100vh; background: var(--sl-elevation-surface-base-default, transparent); --dna-page-layout-max-width: min(100%, calc(100% - 2 * 2rem));
  font-family: var(--sl-text-typeset-font-family-body, open-sans), sans-serif; font-size: 14px; line-height: 20px; color: var(--sl-color-tab-default-foreground, #233243); }
#dt-adp dna-page-header { --_padding-block: .5rem 1rem; --padding-block: .5rem 1rem; }
#dt-adp dna-tabs { display: block; } #dt-adp dna-tab { width: 100%; justify-self: stretch; } #dt-adp dna-tab:not([selected]) { display: none; }
#dt-adp .dt-ad-acties { display: inline-flex; gap: 8px; align-items: center; }
/* Het vak voor de afdruk staat op het scherm buiten beeld (niet verborgen), zodat de grafieken hun breedte meten. */
#dt-ad-print { position: absolute; left: -10000px; top: 0; width: 680px; }
@media print {
  @page { size: A4; margin: 14mm; }
  html[data-dt-ad-print], html[data-dt-ad-print] body { height: auto !important; min-height: 0 !important; overflow: visible !important; background: #fff !important; }
  html[data-dt-ad-print] body > :not(#dt-ad-print) { display: none !important; }
  html[data-dt-ad-print] #dt-ad-print { display: block !important; position: static !important; width: auto !important; }
}
`;
