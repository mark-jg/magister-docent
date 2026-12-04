/* Sneller invoeren in tabellen.
 *  - Enter in een tekstveld binnen een tabel springt naar hetzelfde veld in de volgende rij
 *    (handig bij cijfers of opmerkingen per leerling invullen)
 *  - Ctrl+Shift+V plakt een kolom cijfers uit Excel in opeenvolgende velden
 * De sneltoetsen van de extensie zelf (Alt+D, Alt+T, Alt+I, Alt+E) staan in boot.js en werken ook als deze
 * module uit staat.
 */
DT.register({
  id: "quickinput",
  _handler: null,

  init(DT) {
    this._handler = (e) => this.onKey(DT, e);
    document.addEventListener("keydown", this._handler, true);
  },

  destroy() {
    document.removeEventListener("keydown", this._handler, true);
  },

  onKey(DT, e) {
    const t = e.target;
    const typing = t && (t.isContentEditable || /^(input|textarea|select)$/i.test(t.tagName));

    // Enter in een invoerveld binnen een tabelrij: naar dezelfde kolom in de volgende rij.
    if (e.key === "Enter" && typing && !e.shiftKey && t.tagName === "INPUT") {
      const next = this.sameFieldNextRow(t);
      if (next) { e.preventDefault(); next.focus(); next.select?.(); }
    }
    // Ctrl+Shift+V: kolom uit klembord in opeenvolgende velden plakken.
    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "v" && typing && t.tagName === "INPUT") {
      e.preventDefault();
      navigator.clipboard.readText().then((text) => this.pasteColumn(DT, t, text)).catch(() => DT.toast("Plakken lukte niet: sta het lezen van het klembord toe voor Magister", "err", 4500));
    }
  },

  sameFieldNextRow(input) {
    const cell = input.closest("td, th"); const row = cell?.parentElement;
    if (!row) return null;
    const idx = [...row.children].indexOf(cell);
    let r = row.nextElementSibling;
    while (r) {
      const f = r.children[idx]?.querySelector("input, textarea, select");
      if (f) return f;
      r = r.nextElementSibling;
    }
    return null;
  },

  pasteColumn(DT, start, text) {
    const values = text.split(/\r?\n/).map((v) => v.trim()).filter((v) => v !== "");
    let field = start, n = 0;
    for (const v of values) {
      if (!field) break;
      setValue(field, v); n++;
      field = this.sameFieldNextRow(field);
    }
    DT.toast(`${n} waarden ingevuld`, "ok");
  }
});

/* Vult een veld zó in dat frameworks (Angular/React) de wijziging ook zien. */
function setValue(field, value) {
  const proto = Object.getPrototypeOf(field);
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  setter ? setter.call(field, value) : (field.value = value);
  field.dispatchEvent(new Event("input", { bubbles: true }));
  field.dispatchEvent(new Event("change", { bubbles: true }));
}
window.DT.setValue = setValue;
