// Leest wat iemand intypt. Geen DOM.

/**
 * Leest een Nederlands getal. Geeft null bij een leeg veld en NaN als de invoer niet duidelijk is.
 *
 * Met `bedrag` gelden de gewoonten voor euro's: 25000 / 25.000 / 25.000,50 / 25.000,- en ook 25,000 of 25,000.50.
 * Meer dan twee cijfers achter de komma keuren we dan af, want niemand schrijft zo een bedrag.
 */
export function leesGetal(tekst, { bedrag = false } = {}) {
  let t = tekst.replace(/[€%\s\u00a0]/g, '');
  if (!t) return null;
  if (bedrag) {
    t = t.replace(/[.,][-–—]+$/, '');
    if (/^[1-9]\d{0,2}(,\d{3})+(\.\d{1,2})?$/.test(t)) return Number(t.replace(/,/g, ''));
  }
  if (/^[1-9]\d{0,2}(\.\d{3})+(,\d*)?$/.test(t)) t = t.replace(/\./g, '');
  t = t.replace(',', '.');
  return (bedrag ? /^\d+(\.\d{0,2})?$/ : /^\d+(\.\d*)?$/).test(t) ? Number(t) : NaN;
}
