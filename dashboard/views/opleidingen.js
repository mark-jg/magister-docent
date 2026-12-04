/* Analytics: de weergaven van Opleidingen op de pagina zelf. De boom opleiding › leerjaar › klas met de details van
 * het gekozen niveau (bij Overzicht), en het verloop van de inschrijvingen, de mutaties en de keuze en opslag (bij
 * Inschrijvingen). content/modules/opleidingen.js tekent ze, met dezelfde gegevens en dezelfde bediening als het
 * onderdeel Opleidingen; het niveau komt uit de balk. Deze weergaven hebben geen opgehaalde klassen nodig. */
(() => {
  "use strict";
  const h = DashUI.h;
  const VIEWS = [["opl-boom", "overzicht", "Opleidingen en klassen", true], ["opl-verloop", "verloop", "Verloop", false], ["opl-mutaties", "mutaties", "Mutaties", false], ["opl-opslag", "opslag", "Keuze en opslag", false]];
  for (const [id, tab, titel, volgt] of VIEWS) {
    Dash.view({ id, titel, elders: true, eigenFilter: true, zonderKlassen: true, teken(sec) {
      const O = DT.module("opleidingen");
      if (!O || !DT.actief("opleidingen")) { sec.append(h("p", { class: "melding", text: "Deze weergave hoort bij Opleidingen. Zet Opleidingen aan bij Modules in de zijkolom (Alt+D); het eigen item in het hoofdmenu zet je daar los uit." })); return; }
      sec.append(h("style", { text: O.cssTekst() }), O.inbed(DT, { tab, zoom: volgt ? DtAnalytics.knoopId() : null }));
    } });
  }
})();
