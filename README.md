# Docent Tools voor Magister (v0.78.0)

Chrome-extensie voor Magister (docenten/personeel). Alles draait lokaal in je browser: er wordt niets naar een server gestuurd.

## Installeren (lokaal laden)

1. Download de nieuwste `magister-docent-tools-vX.Y.Z.zip` van de [Releases-pagina](https://github.com/mark-jg/magister-docent/releases/latest).
2. Pak de zip uit in een map die je laat staan (bijvoorbeeld `Documenten/magister-docent-tools`).
3. Open Chrome en ga naar `chrome://extensions`.
4. Zet rechtsboven **Ontwikkelaarsmodus** aan.
5. Klik op **Uitgepakte extensie laden** en kies de map met `manifest.json`.
6. Open (of herlaad) Magister. Klik op het icoon van Docent Tools in de werkbalk (of druk op Alt+D): de zijkolom opent naast Magister. Aan de rand van de pagina staat ook een handvat "Docent Tools".

Werkt ook in Edge (`edge://extensions`).

## Bijwerken

De extensie kijkt om de 6 uur op GitHub of er een nieuwere release is (alleen versienummer en downloadlink, er gaat niets over jou mee; uit te zetten in de zijkolom bij Meer › Updates). Is er een nieuwe versie, dan krijgt het extensie-icoon een gele badge en staat bovenin de zijkolom een melding met de knop Bijwerken:

1. **Bijwerken**: opent Meer › Updates in de zijkolom. De eerste keer kies je daar de map waarin je de extensie hebt uitgepakt (de map met `manifest.json`); die keuze wordt onthouden.
2. Klik op **Nu bijwerken naar X**. Chrome vraagt om toestemming voor de map (één klik). De extensie haalt de zip op van GitHub, schrijft de bestanden in de map en herlaadt zichzelf. Herlaad daarna open Magister-tabbladen.
3. Handmatig blijft mogelijk: zip downloaden, uitpakken over de extensiemap en op Herladen klikken.

Er worden alleen bestanden geschreven of overschreven, nooit verwijderd. Het manifest wordt als laatste geschreven, zodat een afgebroken update geen half nieuwe extensie achterlaat.

### GitHub-token (optioneel)

De repo is openbaar, dus controleren en bijwerken werkt zonder token. GitHub beperkt anonieme aanroepen wel tot 60 per uur per adres; wie daar tegenaan loopt (bijvoorbeeld op een gedeeld schoolnetwerk) kan een fine-grained token met alleen **Contents: Read-only** invullen in de zijkolom bij **Meer › Updates › GitHub-token**. Het token staat alleen in de lokale opslag van de extensie op dat apparaat en gaat alleen naar `api.github.com`.

Chrome laat een uitgepakte extensie zijn eigen map alleen beschrijven als de gebruiker die map zelf aanwijst (File System Access API); daarom die eenmalige keuze en de toestemmingsvraag per update. Wie liever met git werkt: `git clone https://github.com/mark-jg/magister-docent`, die map als uitgepakte extensie laden, en bijwerken met `git pull` plus Herladen.

## Ontwikkelen en testen

De extensie zelf heeft geen buildstap. Voor de linter en de tests is Node nodig (eenmalig `npm install`):

- `npm test` draait de tests in `tests/` (rekenfuncties, de brug naar Magister, het dashboard, de Te laat-balie, de instellingen, de updater);
- `npm run lint` controleert alle scripts op onbekende namen en dubbele sleutels;
- `npm run check` doet allebei. GitHub Actions draait dit bij elke push, en er komt geen release als het faalt.

Bij elke release staat naast de zip een bestand `.sha256`; de updater vergelijkt de download daarmee voordat er iets wordt overschreven.

## Wat zit erin

Elk onderdeel is een module die je aan- of uitzet in de zijkolom (tabblad Modules). De zijkolom open je met Alt+D, het icoon van Docent Tools in de werkbalk of het handvat aan de rand van de pagina.

### In de les

Voor de docent, in en met de klas.

| Onderdeel | Waar |
|---|---|
| **Snelle aanwezigheid**: "Iedereen aanwezig", springen naar een naam en een toetsenbordmodus met een letter per kolom | Lesdashboard › leerlinglijst; Alt+A |
| **Hulpmiddelen in de les**: Stille safari (geluidsmeter), Kaartenpakje (beurten en groepjes) en Lesbord (opdracht, stappen en timer), schermvullend voor het digibord | drie tegels op het tabblad Hulpmiddelen van een les |
| **Leaderboard**: wie was per klas en per week het meest aanwezig, met een podium voor de top 3 en een digibordweergave | tegel op het tabblad Hulpmiddelen van een les, tegel op de pagina Aanwezigheid, Acties in de zijkolom of het commandopalet |
| **Sneller invoeren**: Enter springt naar de volgende rij, Ctrl+Shift+V plakt een kolom uit Excel in opeenvolgende velden | automatisch in invoertabellen |

### Analytics

Aanwezigheid van klassen en opleidingen, vooral voor wie ondersteunt of aanstuurt. Magister heeft zelf al een pagina Aanwezigheid; wat de plugin toevoegt heet daarom Analytics. Dashboard, Lesregistraties en Opleidingen staan samen op één pagina **Analytics**: dezelfde kop, en bovenaan een wisselaar tussen de onderdelen. Je opent haar met het item Analytics in het hoofdmenu (onder Aanwezigheid), de tegel Analytics op de pagina Aanwezigheid, Acties in de zijkolom of het commandopalet; ze opent op het onderdeel dat je het laatst gebruikte.

| Onderdeel | Waar |
|---|---|
| **Dashboard**: de aanwezigheid van je klassen op acht tabbladen (Overzicht, Signaleringen, Klassen, Vakken en docenten, Vak per klas, Samenhang, Weekrooster, Studenten), met filters en exports. Via het menu Periode vergelijk je met een andere periode of met vorig schooljaar (dezelfde lesweken naast elkaar). Gegevens staan standaard alleen in het geheugen van het tabblad; lokaal bewaren (7, 30 of 90 dagen) is een keuze | Analytics › Dashboard |
| **Bespreeklijst**: per student de aanwezigheid van laag naar hoog, met een norm die je zelf instelt, een filter "onder de norm" en de plannen van aanpak erbij; naar Excel via Exporteren (per student) | Analytics › Dashboard › tabblad Studenten; de knop Bespreeklijst in de zijkolom springt er direct heen |
| **Lesregistraties**: kies klassen of hele opleidingen en een periode en bekijk de aanwezigheid per student, les, week, vak of docent; naar Excel. Bewaart per klas op deze computer (in de extensie), zodat een volgende lijst alleen de laatste weken ophaalt; een gedeelde map kan als kopie | Analytics › Lesregistraties |
| **Opleidingen**: per opleiding › leerjaar › klas het aantal ingeschreven studenten, het verloop over het schooljaar, de aanwezigheid, studentmutaties en aandachtspunten; naar Excel. Gegevens blijven bewaard, met een back-up in een map naar keuze | Analytics › Opleidingen |
| **Analyse maken** (standaard uit): een wizard die met een paar meerkeuzevragen (voor wie, opleiding, klassen, periode, vergelijken, met of zonder namen, onderwerpen, redenen) een analyse samenstelt als dia's met een titel, een kernzin en een grafiek of tabel. Elke vraag toont alleen wat bij de eerdere antwoorden past. Schermvullend presenteren, of een dia kopiëren naar een eigen presentatie; geen AI, er gaat niets de browser uit | het item Analyse maken in het hoofdmenu (aanzetten bij Modules › Analyse maken) |
| **Aanwezigheid naar Excel**: per leerling, per klas of voor een selectie uit het leerlingenoverzicht, met tabbladen per vak, per lesmoment en per week, en desgewenst met vaste pseudoniemen | "Klas naar Excel" boven de leerlinglijst van een les, de knop in het leerlingenoverzicht, Excel op het tabblad Inzicht, of Acties in de zijkolom |
| **Periodes**: eigen periodes (naam, begin, einde) die je daarna overal als keuze naast week, maand en jaar hebt | zijkolom › Meer › Periodes |

### Student

| Onderdeel | Waar |
|---|---|
| **Leerlingoverzicht**: kaart met aanwezigheid (ring en maandbalken), lessen van vandaag, logboek, taken, terugkomen en verjaardag | tabblad Algemeen van de leerlingkaart |
| **Inzicht en Vergelijken**: aanwezigheid van één leerling per vak, docent, weekdag, lesuur en week, met constateringen, en de vergelijking met de twee vorige schooljaren; naar Excel | twee extra tabbladen op de verzuimpagina van een leerling |
| **Jarig**: de (aankomende) jarige leerlingen, klikbaar naar de leerlingkaart | kaart op Vandaag |

### Begeleiding

| Onderdeel | Waar |
|---|---|
| **Plan van aanpak**: formulier per profiel (opleiding of school) dat naam, klas, aanwezigheid en aanleiding vooraf invult; naar Word of pdf, als gespreksnotitie in het logboek, met evaluaties op Vandaag | knop naast "+ Toevoegen" in Begeleiding › Logboek van een student |
| **Dossier-export**: logboek en verzuim van één student, een klas of een selectie als zip-bestand op je eigen computer (een offline back-up). Per student een leesbaar dossier (HTML), een Excel-bestand en de ruwe gegevens: per logboekitem wie het plaatste en wanneer, de inhoud, de ingevulde velden en de geschiedenis, en het verzuim per schooljaar, per vak en per les. Er wordt alleen gelezen | knop "Dossier-export" naast "+ Toevoegen" in Begeleiding › Logboek, de knop in het leerlingenoverzicht (aangevinkte leerlingen), of Acties in de zijkolom (kies een klas) |
| **Mail bij Melding Expertisecentrum**: controlescherm en daarna een concept-mail in je mailprogramma naar de begeleidingscoach; er wordt niets automatisch verzonden | knop "Mail coach" bij een nieuwe melding, ✉ bij een bestaande melding in het logboek, Acties in de zijkolom of Alt+M |
| **Te laat-balie** (standaard uit): melden met naam, stamnummer of pas, het verzuimprotocol met meldafspraken en signalen per student, mails en notities als concept in Magister. Werkt in dezelfde gedeelde map als de Tardy-app; er wordt niets in Magister geschreven zonder dat jij op Opslaan klikt | menu-item Te laat-balie in het hoofdmenu, de tegel op de pagina Aanwezigheid of Acties in de zijkolom |

### Magister aanpassen

| Onderdeel | Waar |
|---|---|
| **Thema's**: Magister (het origineel), Minimal, Glass, Paper, Soft en Contrast, elk met licht en donker (of volgens je computer) en een accentkleur; lettertype, lettergrootte, hoeken en dichtheid zijn apart instelbaar | zijkolom › Uiterlijk; Alt+T wisselt tussen licht en donker |
| **Tabellen**: elke datatabel naar Excel, CSV of het klembord, met sorteerbare koppen en per soort tabel een keuze van kolommen, kopregel en namen maskeren | knop "Exporteren" bij een tabel, de lijst op Start in de zijkolom, of Alt+E voor alle tabellen |
| **AI-hulp**: een prompt uit een tabel of selectie, met sjablonen en "Namen maskeren" | knop "Naar AI" bij een tabel of in de zijkolom |
| **Commandopalet**: alle menu-onderdelen en acties doorzoeken | Ctrl+K of Alt+K; Alt+1 t/m 9 springt naar een hoofdmenu-item, Alt+S naar het zoekveld |
| **Hoofdmenu aanpassen**: menu-items hoger of lager zetten of verbergen (ze blijven bereikbaar onder "Meer") | "Menu aanpassen" onderaan het hoofdmenu |
| **Opgeruimde interface**: elementen verbergen die je niet gebruikt | Inspector (Alt+I), beweeg over een element en druk op H |
| **Zijkolom**: acties, de tabellen van de pagina, notities, snelle links, updates en alle instellingen, naast Magister in de zijkolom van de browser | Alt+D |
| **Inspector** (voor ontwikkelaars, aan te zetten bij Meer › Ontwikkelaar): selectors vinden, een paginarapport (R) en een netwerkrapport (N), zonder persoonsgegevens | Alt+I |

## Verfijnen op jullie Magister-omgeving

De bovenstaande functies werken op elke Magister-pagina zonder kennis van de interne opbouw. Voor de Magister-specifieke onderdelen (absentie in één klik, standaardopmerkingen bij cijfers, logboeknotities, een klassen- en leerlingendashboard, echte donkere kleuren in plaats van inversie) heb ik de opbouw van jullie docentenmodule nodig. Zo lever je die aan:

1. Open in Magister de pagina waar het om gaat (bijvoorbeeld absentie-invoer of een cijferoverzicht).
2. Druk op **Alt+I** en daarna op **R**. Er wordt een `magister-rapport-….md` gedownload en op het klembord gezet. Het rapport bevat alleen structuur, kolomkoppen en veldnamen, geen leerlinggegevens.
3. Plak het rapport in het gesprek met Claude, met een korte beschrijving van wat je op die pagina sneller wilt doen.
4. Handig erbij: een screenshot van de pagina (namen mogen weggelakt).

Per pagina volgt dan een module die precies op die structuur werkt.

Voor de mailmodule: klopt de naam, het nummer of de klas niet, klik dan in het controlescherm op **Bronnen**. Dat zet op het klembord welke API-calls en veldnamen gevonden zijn (zonder waarden) en welke teksten op de pagina stonden; plak dat in het gesprek, met de naam weggelakt.

## Mappen

```
manifest.json            Extensiebeschrijving (Manifest V3)
background.js            Sneltoetsen, eerste installatie, updatecontrole (GitHub Releases)
content/defaults.js      Standaardinstellingen (één plek, gedeeld door alles)
content/core.js          Modulesysteem, instellingen, helpers
content/boot.js          Opstarten: instellingen laden, modules starten, sneltoetsen
content/kolom.js         Antwoordt op vragen van de zijkolom (tabellen, acties)
content/base.css         Stijl van de eigen UI (paneel, knoppen, toasts)
content/modules/*.js     Eén bestand per functie; aanwezig-kern.js is de gedeelde kern van alles met aanwezigheid
                         (norm, afronding, periodes, klassen en leerlingen ophalen, de telling per les);
                         analytics.js is de ene ingang (tegel, menu, kop en wisselaar) van de pagina Analytics
options/                 Instellingenpagina en zelf-updater (updater.js)
sidepanel/               De zijkolom van de browser (paneel, updates, instellingen)
dashboard/               Analytics › Dashboard (een pagina binnen Magister, geladen als content-scripts): calc.js
                         (berekeningen), data.js (samenvoegen, opslag via de achtergrond), stijl.js (opmaak op
                         Magisters tokens), ui.js, app.js (de pagina), views/*.js (één per tabblad), export.js;
                         content/modules/aanwezigdash.js opent de pagina en haalt de gegevens op
lib/xlsx.full.min.js     SheetJS (Excel-export), Apache 2.0
lib/d3.min.js            D3 7.9.0 (grafieken in het dashboard), ISC; licentie in lib/d3.LICENSE.txt
                         Beide laden pas als je exporteert of het dashboard opent (DT.lib in content/core.js);
                         ze staan niet in het manifest. Het manifest heeft drie blokken content-scripts: voor
                         alle frames, alleen voor het hoofdvenster, en een afsluitend blok met boot.js.
tests/                   Tests (node --test), zonder browser
CHANGELOG.md             Wijzigingen per versie
scripts/release.sh       Nieuwe versie taggen en pushen (zie hieronder)
.github/workflows/       Bouwt bij elke tag v* de zip en publiceert de release
```

## Nieuwe versie uitbrengen (ontwikkelaar)

1. Pas de code aan en zet een regel `- X.Y.Z: ...` bovenaan **Uitgebracht** in `CHANGELOG.md`. Commit.
2. Voer uit: `scripts/release.sh X.Y.Z`. Dat zet het versienummer in `manifest.json` en deze README, commit, maakt tag `vX.Y.Z` en pusht.
3. GitHub Actions bouwt `magister-docent-tools-vX.Y.Z.zip` en zet die als release op GitHub. Het versienummer in `manifest.json` moet gelijk zijn aan de tag, anders stopt de workflow.
4. Geïnstalleerde extensies zien de nieuwe versie bij de volgende controle (uiterlijk na 6 uur, of direct via "Nu controleren" bij Meer › Updates in de zijkolom).

## Goed om te weten

- Magister OP bestaat uit drie lagen: nieuwe webcomponenten (dna/sl, bijvoorbeeld Aanwezigheid), oude AngularJS-schermen (Lesdashboard) en "guest apps" in een iframe (Leerlingen, Toetsinvoer). De extensie draait in alle drie.
- Thema's: de nieuwe schermen van Magister volgen het thema via de variabelen van Magisters eigen ontwerpsysteem; op oude schermen vertaalt de extensie de kleuren zelf, wat op een enkel onderdeel minder strak kan uitvallen.
- Magister is een single-page app; de extensie volgt paginawijzigingen automatisch.
- Als Iddink de interface aanpast, kan een module tijdelijk niet werken. De generieke functies (thema, export, paneel) zijn daar het minst gevoelig voor.
- Overleg met ICT/FG van de school voor je de extensie op een beheerde werkplek installeert, en deel geen herleidbare leerlinggegevens met externe AI-diensten zonder dat dit volgens het schoolbeleid is toegestaan.

## Wijzigingen

Zie [CHANGELOG.md](CHANGELOG.md), nieuwste versie bovenaan.
