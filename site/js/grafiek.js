// Lijn- en waaiergrafiek in SVG, met een afleeslijn voor muis, vinger en toetsenbord.

const NS = 'http://www.w3.org/2000/svg';
const maak = (naam, kenmerken = {}, tekst) => {
  const el = document.createElementNS(NS, naam);
  for (const [k, v] of Object.entries(kenmerken)) el.setAttribute(k, v);
  if (tekst !== undefined) el.textContent = tekst;
  return el;
};

const MARGE = { links: 58, rechts: 12, boven: 12, onder: 28 };

function netteStap(max) {
  const ruw = max / 4 || 1;
  const macht = 10 ** Math.floor(Math.log10(ruw));
  return [1, 2, 2.5, 5, 10].map((f) => f * macht).find((s) => s >= ruw);
}

/**
 * Tekent in `houder`. `invoer`:
 *   reeksen  [{ soort: 'keuze'|'basis', waarden, banden?: [[laag, hoog, 'wijd'|'smal']] }]
 *   nu       eerste maand (jaar * 12 + maand)
 *   as       functie die een bedrag als aslabel schrijft
 *   label    omschrijving voor schermlezers
 *   lees     functie(index) die de afgelezen waarden toont en als tekst teruggeeft
 *   start    index waar de afleeslijn begint
 */
export function tekenGrafiek(houder, invoer) {
  const { reeksen, nu, as, label, lees, start } = invoer;
  const n = reeksen[0].waarden.length - 1;
  let svg = houder.querySelector('svg');
  const vers = !svg;
  if (vers) {
    svg = maak('svg', { tabindex: 0, role: 'slider', 'aria-valuemin': 0 });
    houder.append(svg);
  }
  const b = svg.clientWidth;
  const h = svg.clientHeight;
  if (!b || !h) return;

  let top = 1;
  for (const r of reeksen) {
    for (const v of r.waarden) top = Math.max(top, v);
    for (const [, hoog] of r.banden ?? []) for (const v of hoog) top = Math.max(top, v);
  }
  const stap = netteStap(top);
  const max = Math.max(top * 1.03, stap);
  const x = (i) => MARGE.links + (i / n) * (b - MARGE.links - MARGE.rechts);
  const y = (v) => h - MARGE.onder - (v / max) * (h - MARGE.boven - MARGE.onder);
  const punten = (a) => Array.from(a, (v, i) => `${x(i).toFixed(1)} ${y(v).toFixed(1)}`);

  svg.replaceChildren();
  svg.setAttribute('aria-label', label);
  svg.setAttribute('aria-valuemax', n);

  for (let v = 0; v <= max; v += stap) {
    svg.append(maak('line', { class: v ? 'raster' : 'as', x1: MARGE.links, x2: b - MARGE.rechts, y1: y(v), y2: y(v) }));
    svg.append(maak('text', { x: MARGE.links - 8, y: y(v) + 4, 'text-anchor': 'end' }, as(v)));
  }

  const eersteJaar = Math.ceil(nu / 12);
  const laatsteJaar = Math.floor((nu + n) / 12);
  const ruimte = Math.max(2, Math.floor((b - MARGE.links) / 62));
  const om = [1, 2, 5, 10].find((s) => (laatsteJaar - eersteJaar) / s <= ruimte) ?? 20;
  for (let j = Math.ceil(eersteJaar / om) * om; j <= laatsteJaar; j += om) {
    const px = x(j * 12 - nu);
    const anker = px > b - 24 ? 'end' : 'middle';
    svg.append(maak('text', { x: px, y: h - 8, 'text-anchor': anker }, j));
  }

  for (const r of reeksen) {
    for (const [laag, hoog, maat] of r.banden ?? []) {
      svg.append(maak('path', { class: `band ${r.soort} ${maat}`, d: `M${punten(laag).join('L')}L${punten(hoog).reverse().join('L')}Z` }));
    }
  }
  for (const r of reeksen) svg.append(maak('path', { class: `lijn ${r.soort}`, d: `M${punten(r.waarden).join('L')}` }));

  const draad = maak('line', { class: 'draad', y1: MARGE.boven, y2: h - MARGE.onder });
  const stippen = reeksen.map((r) => maak('circle', { class: `stip ${r.soort}`, r: 5 }));
  svg.append(draad, ...stippen);

  let plek = Math.min(start, n);
  const wijs = (i) => {
    plek = Math.max(0, Math.min(n, i));
    draad.setAttribute('x1', x(plek));
    draad.setAttribute('x2', x(plek));
    stippen.forEach((s, k) => {
      s.setAttribute('cx', x(plek));
      s.setAttribute('cy', y(reeksen[k].waarden[plek]));
    });
    svg.setAttribute('aria-valuenow', plek);
    svg.setAttribute('aria-valuetext', lees(plek));
  };
  const volg = (e) => {
    const vak = svg.getBoundingClientRect();
    wijs(Math.round(((e.clientX - vak.left - MARGE.links) / (vak.width - MARGE.links - MARGE.rechts)) * n));
  };
  svg.onpointerdown = volg;
  svg.onpointermove = volg;
  svg.onkeydown = (e) => {
    const naar = {
      ArrowLeft: plek - 1, ArrowDown: plek - 1, ArrowRight: plek + 1, ArrowUp: plek + 1,
      PageDown: plek - 12, PageUp: plek + 12, Home: 0, End: n,
    }[e.key];
    if (naar === undefined) return;
    e.preventDefault();
    wijs(naar);
  };
  wijs(plek);
}
