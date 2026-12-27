// Rekenkern. Geen DOM, geen klok: alles komt via argumenten binnen.
// Maanden zijn gehele getallen: jaar * 12 + (maand - 1).

import { DRAAGKRACHT, REGELINGEN, RENTEVAST_JAREN, INFLATIE } from './regels.js';

export const maand = (jaar, m = 1) => jaar * 12 + m - 1;
export const jaarVan = (m) => Math.floor(m / 12);

const HALVE_CENT = 0.005;

/** Jaarrente in procenten naar samengestelde maandrente. */
export const maandrente = (procent) => Math.pow(1 + procent / 100, 1 / 12) - 1;

/** Vast maandbedrag waarmee een schuld in een aantal maanden op nul komt. */
export function annuiteit(schuld, rente, maanden) {
  if (rente < 1e-12) return schuld / maanden;
  return (schuld * rente) / (1 - Math.pow(1 + rente, -maanden));
}

/**
 * Hoogste maandbedrag dat DUO bij een jaarinkomen vraagt. `huishouden` is 'alleen' of 'samen'.
 * Na `jaren` jaar is het inkomen `groei` procent per jaar gestegen en de vrijstelling met de inflatie.
 */
export function draagkrachtVan(regeling, inkomen, huishouden, groei = 0, jaren = 0) {
  const { deel, vrijstelling, drempel } = DRAAGKRACHT[regeling];
  const perMaand = (Math.max(0, inkomen * (1 + groei / 100) ** jaren - vrijstelling[huishouden] * (1 + INFLATIE / 100) ** jaren) * deel) / 12;
  return perMaand < drempel ? 0 : perMaand;
}

/** Jaarinkomen vanaf waar iemand een maandbedrag volledig moet betalen. */
export function inkomenVoor(regeling, perMaand, huishouden) {
  const { deel, vrijstelling } = DRAAGKRACHT[regeling];
  return vrijstelling[huishouden] + (perMaand * 12) / deel;
}

/**
 * Maakt een situatie. Geef `startjaar` (eerste jaar van de aflosfase)
 * of `resterend` (maanden tot het einde van de looptijd, vanaf `nu`).
 * `draagkracht` is het hoogste maandbedrag dat DUO bij het inkomen vraagt: een bedrag, of een functie
 * die per kalenderjaar een bedrag geeft. Zonder inkomen is het null en geldt er geen grens.
 */
export function maakSituatie({ schuld, regeling, nu, startjaar, resterend, draagkracht = null }) {
  const { looptijd, eersteMaand, minimum } = REGELINGEN[regeling];
  const eind = startjaar === undefined ? nu + resterend : maand(startjaar + looptijd);
  return { schuld, regeling, nu, eind, aflosStart: eind - looptijd * 12 + eersteMaand - 1, minimum, draagkracht };
}

/**
 * Eerste jaar van de aflosfase, ook als alleen de resterende looptijd bekend is.
 * Dan ronden we af op hele jaren, maar nooit voorbij de lopende aanloopfase.
 */
export function startjaarVan({ regeling, nu, eind }) {
  const { looptijd, aanloop } = REGELINGEN[regeling];
  return Math.min(Math.round(eind / 12) - looptijd, jaarVan(nu) + aanloop);
}

/**
 * Renteverloop: nu `rente` tot en met december van `vastTot`, daarna elke vijf jaar een nieuwe rente.
 * `later` is een getal, of een functie die voor de k-de nieuwe periode een rente geeft.
 */
export function renteverloop(situatie, { rente, vastTot, later }) {
  const perioden = [{ van: situatie.nu, rente }];
  let k = 0;
  for (let van = maand(vastTot + 1); van < situatie.eind; van += RENTEVAST_JAREN * 12) {
    if (van > situatie.nu) perioden.push({ van, rente: typeof later === 'function' ? later(k, jaarVan(van)) : later });
    k++;
  }
  return perioden;
}

/** Extra bedrag in maand `m`, met de jaarlijkse verhoging maar zonder de dubbele betaling in december. */
export function extraInMaand({ perMaand = 0, indexeer = false }, nu, m) {
  return indexeer ? perMaand * Math.pow(1 + INFLATIE / 100, jaarVan(m) - jaarVan(nu)) : perMaand;
}

/**
 * Loopt de schuld maand voor maand af.
 *
 * plan.perMaand    extra bedrag bovenop het wettelijke maandbedrag
 * plan.indexeer    dat extra bedrag elk jaar in januari met inflatie verhogen
 * plan.december    in december het hele maandbedrag dubbel betalen
 * plan.eenmalig    bedrag dat aan het begin van maand `plan.eenmaligIn` wordt afgelost
 * plan.verlagen    het wettelijke maandbedrag na de eenmalige aflossing laten verlagen
 *
 * Zonder `verlagen` betaalt iemand het wettelijke bedrag uit `basis` door, dus het bedrag
 * dat zonder extra aflossen gold. Zo komt elk extra bedrag er echt bovenop.
 *
 * Wat aan het einde van de looptijd overblijft, scheldt DUO kwijt: `kwijt`.
 */
export function schema(situatie, perioden, plan = {}, basis = null) {
  const { nu, eind, aflosStart, minimum, draagkracht } = situatie;
  const n = eind - nu;
  const saldo = new Float64Array(n + 1);
  const renteTotaal = new Float64Array(n + 1);
  const betaald = new Float64Array(n);
  const wettelijk = new Float64Array(n);
  const extra = new Float64Array(n);
  const { december = false, eenmalig = 0, eenmaligIn = 0, verlagen = false } = plan;

  let schuld = situatie.schuld;
  let r = 0;
  let wet = 0;
  let grens = Infinity;
  let som = 0;
  let p = 0;
  let klaar = -1;
  saldo[0] = schuld;

  for (let i = 0; i < n; i++) {
    const m = nu + i;
    let opnieuw = i === 0 || m === aflosStart;
    while (p < perioden.length && perioden[p].van <= m) {
      r = maandrente(perioden[p++].rente);
      opnieuw = true;
    }

    if (eenmalig > 0 && i === eenmaligIn) {
      const af = Math.min(schuld, eenmalig);
      schuld -= af;
      if (schuld < HALVE_CENT) schuld = 0;
      if (verlagen) opnieuw = true;
      if (schuld === 0 && klaar < 0) klaar = i;
    }

    if (opnieuw) wet = m < aflosStart || schuld === 0 ? 0 : Math.max(minimum, annuiteit(schuld, r, n - i));
    if (draagkracht !== null && (i === 0 || m % 12 === 0)) grens = typeof draagkracht === 'function' ? draagkracht(jaarVan(m)) : draagkracht;
    const verplicht = basis && !verlagen ? basis.wettelijk[i] : Math.min(grens, wet);
    wettelijk[i] = verplicht;

    let bovenop = extraInMaand(plan, nu, m);
    if (december && m % 12 === 11) bovenop += verplicht + bovenop;
    extra[i] = bovenop;

    if (schuld > 0) {
      const rente = schuld * r;
      som += rente;
      const betaling = Math.min(schuld + rente, verplicht + bovenop);
      schuld += rente - betaling;
      if (schuld < HALVE_CENT) schuld = 0;
      betaald[i] = betaling;
      if (schuld === 0) klaar = i + 1;
    }
    saldo[i + 1] = schuld;
    renteTotaal[i + 1] = som;
  }

  return { saldo, renteTotaal, betaald, wettelijk, extra, totaleRente: som, kwijt: schuld, klaar: klaar < 0 ? n : klaar };
}

/**
 * Wat de keuze in totaal scheelt. Iemand betaalt de schuld plus de rente, min wat wordt kwijtgescholden.
 * Zonder kwijtschelding is dit precies de bespaarde rente. Negatief: extra aflossen kost geld.
 */
export const voordeel = (basis, keuze) => basis.totaleRente - basis.kwijt - (keuze.totaleRente - keuze.kwijt);

/** Rekent 'niets extra' en het gekozen plan door met hetzelfde renteverloop. */
export function vergelijk(situatie, perioden, plan) {
  const basis = schema(situatie, perioden);
  const keuze = schema(situatie, perioden, plan, basis);
  return {
    basis,
    keuze,
    bespaard: voordeel(basis, keuze),
    maandenEerder: basis.klaar - keuze.klaar,
  };
}

/** Laagste extra maandbedrag in hele euro's waarmee de schuld binnen `maanden` weg is. */
export function extraVoorDoel(situatie, perioden, maanden) {
  const basis = schema(situatie, perioden);
  const haalt = (perMaand) => schema(situatie, perioden, { perMaand }, basis).klaar <= maanden;
  if (haalt(0)) return 0;
  let laag = 0;
  let hoog = 1;
  while (!haalt(hoog)) hoog *= 2;
  while (hoog - laag > 1) {
    const midden = (laag + hoog) >> 1;
    if (haalt(midden)) hoog = midden;
    else laag = midden;
  }
  return hoog;
}

/**
 * Vergelijkt aflossen met sparen bij gelijke maandelijkse uitgaven, tot het einde van de looptijd.
 * Wie aflost, zet na de laatste aflossing het vrijgekomen geld op de spaarrekening.
 */
export function spaarvergelijking(situatie, perioden, plan, spaarrente) {
  const { basis, keuze, bespaard, maandenEerder } = vergelijk(situatie, perioden, plan);
  const n = situatie.eind - situatie.nu;
  const { eenmalig = 0, eenmaligIn = 0 } = plan;

  const potten = (procent) => {
    const s = maandrente(procent);
    let aflossen = 0;
    let sparen = 0;
    for (let i = 0; i < n; i++) {
      if (i === eenmaligIn) {
        sparen += eenmalig;
        // Een inleg die groter is dan de schuld blijft voor het restant op de spaarrekening.
        aflossen += Math.max(0, eenmalig - keuze.saldo[i]);
      }
      sparen = sparen * (1 + s) + keuze.extra[i];
      aflossen = aflossen * (1 + s) + basis.betaald[i] + keuze.extra[i] - keuze.betaald[i];
    }
    return { aflossen, sparen, verschil: aflossen - sparen };
  };

  let laag = 0;
  let hoog = 25;
  for (let i = 0; i < 40; i++) {
    const midden = (laag + hoog) / 2;
    if (potten(midden).verschil > 0) laag = midden;
    else hoog = midden;
  }
  return { ...potten(spaarrente), omslag: (laag + hoog) / 2, basis, keuze, bespaard, maandenEerder };
}
