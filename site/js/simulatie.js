// Simulatie van toekomstige rentes. De spreiding komt uit de openbare DUO-tarieven in regels.js.

import { RENTE, REGELINGEN } from './regels.js';
import { renteverloop, schema } from './model.js';

/**
 * Schat uit de tariefgeschiedenis hoe sterk de rente per jaar beweegt.
 * Model: afwijking(jaar) = terugkeer * afwijking(vorig jaar) + schok.
 */
export function kalibreer(regeling) {
  const kolom = REGELINGEN[regeling].tarief;
  const x = Object.keys(RENTE).map(Number).sort((a, b) => a - b).map((j) => RENTE[j][kolom]);
  const vorige = x.slice(0, -1);
  const volgende = x.slice(1);
  const gem = (a) => a.reduce((s, v) => s + v, 0) / a.length;
  const gv = gem(vorige);
  const gn = gem(volgende);
  const teller = vorige.reduce((s, v, i) => s + (v - gv) * (volgende[i] - gn), 0);
  const noemer = vorige.reduce((s, v) => s + (v - gv) ** 2, 0);
  const behoud = Math.min(0.99, Math.max(0, teller / noemer));
  const rest = vorige.reduce((s, v, i) => s + (volgende[i] - gn - behoud * (v - gv)) ** 2, 0);
  return { behoud, schok: Math.sqrt(rest / (vorige.length - 2)) };
}

/** Toevalsgenerator met vaste beginwaarde (mulberry32), zodat dezelfde invoer dezelfde uitkomst geeft. */
export function toeval(zaad) {
  let a = zaad | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PUNTEN = [0.05, 0.25, 0.5, 0.75, 0.95];
export function percentielen(waarden) {
  const s = Float64Array.from(waarden).sort();
  return PUNTEN.map((q) => s[Math.round(q * (s.length - 1))]);
}

/**
 * Rekent `aantal` renteverlopen door, steeds met en zonder extra aflossen.
 * De verlopen schommelen rond de verwachte rente uit de invoer.
 */
export function simuleer(situatie, rente, plan, { aantal = 1000, zaad = 1 } = {}) {
  const { behoud, schok } = kalibreer(situatie.regeling);
  const u = toeval(zaad);
  const normaal = () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u());
  const n = situatie.eind - situatie.nu;
  const matrix = () => Array.from({ length: n + 1 }, () => new Float64Array(aantal));
  const basisRente = matrix();
  const keuzeRente = matrix();
  const bespaard = new Float64Array(aantal);
  const klaar = new Float64Array(aantal);
  const beginjaar = Math.floor(situatie.nu / 12);

  for (let i = 0; i < aantal; i++) {
    let afwijking = 0;
    let jaar = beginjaar;
    const later = (_, doeljaar) => {
      for (; jaar < doeljaar; jaar++) afwijking = behoud * afwijking + schok * normaal();
      return Math.round(Math.max(0, rente.later + afwijking) * 100) / 100;
    };
    const perioden = renteverloop(situatie, { ...rente, later });
    const basis = schema(situatie, perioden);
    const keuze = schema(situatie, perioden, plan, basis);
    for (let m = 0; m <= n; m++) {
      basisRente[m][i] = basis.renteTotaal[m];
      keuzeRente[m][i] = keuze.renteTotaal[m];
    }
    bespaard[i] = basis.totaleRente - keuze.totaleRente;
    klaar[i] = keuze.klaar;
  }

  return {
    basis: basisRente.map(percentielen),
    keuze: keuzeRente.map(percentielen),
    bespaard: percentielen(bespaard),
    klaar: percentielen(klaar),
  };
}
