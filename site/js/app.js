import { DRAAGKRACHT, DRAAGKRACHT_JAAR, INFLATIE, LAATSTE_JAAR, REGELINGEN, RENTE, RENTEVAST_JAREN, GECONTROLEERD, rentevastePeriode, renteIn, verouderd } from './regels.js';
import { draagkrachtVan, extraInMaand, extraVoorDoel, inkomenVoor, jaarVan, maakSituatie, maand, renteverloop, schema, spaarvergelijking, startjaarVan, vergelijk } from './model.js';
import { leesGetal } from './lezen.js';
import { simuleer } from './simulatie.js';
import { tekenGrafiek } from './grafiek.js';

const $ = (id) => document.getElementById(id);
const keuze = (naam) => document.querySelector(`input[name="${naam}"]:checked`).value;

// ---------- schrijven ----------
const MAANDEN = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
const getal = (x, d = 0) => x.toLocaleString('nl-NL', { minimumFractionDigits: d, maximumFractionDigits: d });
const euro = (x) => `€\u00a0${getal(Math.abs(x) < 0.5 ? 0 : x)}`;
const euroCent = (x) => `€\u00a0${getal(x, 2)}`;
const procent = (x) => `${getal(x, 2)}%`;
const datum = (m) => `${MAANDEN[m % 12]}\u00a0${jaarVan(m)}`;
const datumKort = (m) => `${['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'][m % 12]}\u00a0${jaarVan(m)}`;
const duur = (maanden) => {
  const j = Math.floor(maanden / 12);
  const m = maanden % 12;
  const delen = [];
  if (j) delen.push(`${j}\u00a0jaar`);
  if (m || !j) delen.push(`${m}\u00a0${m === 1 ? 'maand' : 'maanden'}`);
  return delen.join(' en ');
};

const leesEuro = (id) => leesGetal($(id).value, { bedrag: true });

// ---------- invoer ----------
const vandaag = new Date();
/** We rekenen vanaf de eerstvolgende maand. */
const NU = maand(vandaag.getFullYear(), vandaag.getMonth() + 2);
const DIT_JAAR = jaarVan(NU);
/** Rentevelden die de gebruiker zelf wijzigde; de andere volgen uit regeling en looptijd. */
const renteHandmatig = new Set();
/** Bedragvelden die de gebruiker zelf invulde; de andere krijgen een voorstel dat bij de schuld past. */
const zelfGekozen = new Set();

const fout = (veld, tekst, ...invoeren) => {
  $(`${veld}-fout`).textContent = tekst;
  for (const id of invoeren.length ? invoeren : [veld]) $(id).toggleAttribute('aria-invalid', false);
  if (tekst) for (const id of invoeren.length ? invoeren : [veld]) $(id).setAttribute('aria-invalid', 'true');
};

function opties(select, paren, gekozen) {
  select.replaceChildren(...paren.map(([waarde, tekst]) => new Option(tekst, waarde, false, String(waarde) === String(gekozen))));
}

function vulStartjaren() {
  const regeling = keuze('regeling');
  const { looptijd, aanloop } = REGELINGEN[regeling];
  $('startjaar-hulp').textContent = regeling === 'lllk'
    ? 'Dit is het jaar nadat je krediet stopte. Je betaalt vanaf mei.'
    : 'Dit begint op 1 januari, na een aanloopfase van twee jaar. Je mag ook een jaar in de toekomst kiezen.';
  const eerste = DIT_JAAR - looptijd + 1;
  const laatste = DIT_JAAR + aanloop;
  const oud = Number($('startjaar').value) || DIT_JAAR;
  const gekozen = Math.min(laatste, Math.max(eerste, oud));
  const jaren = [];
  for (let j = laatste; j >= eerste; j--) jaren.push([j, j]);
  opties($('startjaar'), jaren, gekozen);
}

function leesSituatie() {
  const regeling = keuze('regeling');
  const schuld = leesEuro('schuld');
  let goed = true;
  let watMist = null;
  if (schuld === null) {
    fout('schuld', '');
    goed = false;
  } else if (!(schuld >= 1 && schuld <= 500000)) {
    fout('schuld', 'Vul een bedrag in tussen € 1 en € 500.000.');
    goed = false;
  } else fout('schuld', '');

  const invoer = { schuld, regeling, nu: NU };
  // Hoe het inkomen meetelt: 'bekend', 'onbekend', of 'oud' voor SF15-oud, waarvan we de inkomensregels niet meerekenen.
  const inkomensoort = !DRAAGKRACHT[regeling] ? 'oud' : keuze('inkomenbekend') === 'ja' ? 'bekend' : 'onbekend';
  $('blok-inkomen').hidden = inkomensoort === 'oud';
  $('blok-bedrag').hidden = inkomensoort !== 'bekend';
  const inkomen = inkomensoort === 'bekend' ? leesBedrag('inkomen', 1000000) : null;
  const groei = inkomensoort === 'bekend' ? leesBedrag('groei', 10, true) : 0;
  $('blok-huishouden').hidden = inkomen === null;
  if (inkomen !== null && groei !== null) {
    const huishouden = keuze('huishouden');
    invoer.draagkracht = (jaar) => draagkrachtVan(regeling, inkomen, huishouden, groei, jaar - DIT_JAAR);
    invoer.groei = groei;
  } else if (inkomensoort === 'bekend') {
    if (goed && !$('inkomen').value.trim()) watMist = 'Vul nog je inkomen in, of kies ‘Weet ik niet’.';
    goed = false;
  }
  if (keuze('looptijd') === 'start') {
    fout('looptijd', '', 'jaren', 'maanden');
    invoer.startjaar = Number($('startjaar').value);
  } else {
    const jaren = leesGetal($('jaren').value);
    const maanden = leesGetal($('maanden').value) ?? 0;
    const totaal = jaren * 12 + maanden;
    const max = (REGELINGEN[regeling].looptijd + REGELINGEN[regeling].aanloop) * 12;
    const leeg = jaren === null && maanden === 0;
    const klopt = Number.isInteger(totaal) && maanden <= 11 && totaal >= 1 && totaal <= max;
    fout('looptijd', leeg || klopt ? '' : `Vul een looptijd in van 1 maand tot ${max / 12} jaar.`, 'jaren', 'maanden');
    if (leeg || !klopt) return { situatie: null, goed: false, watMist: leeg && (goed || watMist) ? 'Vul nog in hoelang je looptijd nog duurt.' : null };
    invoer.resterend = totaal;
  }
  return { situatie: { ...maakSituatie(invoer), groei: invoer.groei, inkomensoort }, goed, watMist };
}

function vulRente(situatie) {
  let geschat = false;
  if (situatie) {
    const p = rentevastePeriode(situatie.regeling, startjaarVan(situatie), DIT_JAAR);
    geschat = !p.bekend && !renteHandmatig.has('rente');
    if (!renteHandmatig.has('rente')) $('rente').value = getal(p.rente, 2);
    if (!renteHandmatig.has('vasttot')) opties($('vasttot'), Array.from({ length: RENTEVAST_JAREN }, (_, i) => [DIT_JAAR + i, DIT_JAAR + i]), p.totEnMet);
    if (!renteHandmatig.has('later')) $('later').value = getal(renteIn(situatie.regeling, LAATSTE_JAAR), 2);
    $('rente-schatting').textContent = `Wij kennen het DUO-tarief voor ${p.van} nog niet en gebruiken dat van ${LAATSTE_JAAR}. Vul je eigen rente in; die staat in Mijn DUO.`;
  }
  $('rente-schatting').hidden = !geschat;
  const rente = leesGetal($('rente').value);
  const later = leesGetal($('later').value);
  const klopt = [rente, later].every((r) => r !== null && r >= 0 && r <= 15);
  fout('rente', klopt ? '' : 'Vul percentages in tussen 0 en 15.', 'rente', 'later');
  const vastTot = Number($('vasttot').value);
  $('rente-kort').textContent = klopt
    ? `Je rente is ${geschat ? 'naar schatting ' : ''}${procent(rente)}, vast tot en met ${vastTot}${renteHandmatig.has('later') ? `, daarna ${procent(later)}` : ''}`
    : 'Rente';
  $('rente-reset').hidden = renteHandmatig.size === 0;
  if (!klopt) $('renteblok').open = true;
  return klopt ? { rente, vastTot, later } : null;
}

function vulTijden(situatie) {
  const n = situatie.eind - situatie.nu;
  const wanneer = Number($('eenmaligin').value) || 0;
  opties($('eenmaligin'), Array.from({ length: Math.min(n, 120) }, (_, i) => [i, i === 0 ? `Nu (${datum(NU)})` : datum(NU + i)]), Math.min(wanneer, Math.min(n, 120) - 1));

  const laatste = jaarVan(situatie.eind - 1);
  const jaren = [];
  for (let j = DIT_JAAR; j < laatste; j++) jaren.push([j, j]);
  if (!jaren.length) jaren.push([laatste, laatste]);
  const oud = Number($('doeljaar').value);
  const midden = DIT_JAAR + Math.floor((laatste - DIT_JAAR) / 2);
  opties($('doeljaar'), jaren, jaren.some(([j]) => j === oud) ? oud : midden);
}

const PERCENTAGES = ['groei', 'spaarrente'];

function leesBedrag(id, max, leegIsNul = false) {
  const v = PERCENTAGES.includes(id) ? leesGetal($(id).value) : leesEuro(id);
  if (v === null) {
    fout(id, '');
    return leegIsNul ? 0 : null;
  }
  const klopt = v >= 0 && v <= max;
  fout(id, klopt ? '' : `Vul een getal in van 0 tot ${getal(max)}.`);
  return klopt ? v : null;
}

const rond5 = (x) => Math.max(5, Math.round(x / 5) * 5);
const rondBedrag = (x) => {
  const stap = x >= 5000 ? 500 : x >= 1000 ? 100 : 50;
  return Math.max(stap, Math.round(x / stap) * stap);
};

/** Eerste verplichte maandbedrag; in de aanloopfase is dat het bedrag waarmee het aflossen begint. */
const eersteBedrag = (basis) => basis.wettelijk.find((w) => w > 0) ?? 0;

// ---------- uitkomst ----------
let stand = null;

function reken() {
  const soort = keuze('situatie');
  $('blok-start').hidden = keuze('looptijd') !== 'start';
  $('blok-rest').hidden = !$('blok-start').hidden;
  for (const el of document.querySelectorAll('[data-voor]')) el.hidden = !el.dataset.voor.split(' ').includes(soort);

  const { situatie, goed, watMist } = leesSituatie();
  const rente = vulRente(situatie);
  if (situatie) vulTijden(situatie);
  if (!goed || !rente) return toonLeeg(watMist ?? ($('schuld').value.trim() ? 'Controleer de velden met een melding.' : 'Begin met de hoogte van je schuld.'));

  const perioden = renteverloop(situatie, rente);
  const basis = schema(situatie, perioden);
  const bedrag = eersteBedrag(basis);
  // Het maandbedrag zonder verlaging door inkomen. Voorstellen passen daarbij, ook als iemand nu niets hoeft te betalen.
  const volBedrag = eersteBedrag(schema({ ...situatie, draagkracht: null }, perioden));
  if (!zelfGekozen.has('permaand')) $('permaand').value = getal(rond5(volBedrag / 4));
  if (!zelfGekozen.has('eenmalig')) $('eenmalig').value = soort === 'sparen' ? '' : getal(rondBedrag(situatie.schuld / 5));
  const soortBedrag = bedrag < volBedrag ? 'maandbedrag bij jouw inkomen' : 'wettelijke maandbedrag';
  $('permaand-hulp').textContent = situatie.aflosStart > NU
    ? `Bovenop je ${soortBedrag}. Dat is vanaf ${datum(situatie.aflosStart)} ongeveer ${euroCent(bedrag)}.`
    : `Bovenop je ${soortBedrag} van ongeveer ${euroCent(bedrag)}.`;

  const plan = {};
  const spaarrente = soort === 'sparen' ? leesBedrag('spaarrente', 15) : 0;
  if (soort === 'maand' || soort === 'sparen') plan.perMaand = leesBedrag('permaand', 100000, soort === 'sparen');
  if (soort === 'eenmalig' || soort === 'sparen') plan.eenmalig = leesBedrag('eenmalig', 500000, soort === 'sparen');
  if (soort === 'maand') Object.assign(plan, { indexeer: $('indexeer').checked, december: $('december').checked });
  if (soort === 'eenmalig') Object.assign(plan, { eenmaligIn: Number($('eenmaligin').value), verlagen: keuze('daarna') === 'lager' });
  if (Object.values(plan).includes(null) || spaarrente === null) return toonLeeg('Vul een geldig bedrag in om te vergelijken.');
  if (soort === 'sparen' && !(plan.perMaand || plan.eenmalig)) return toonLeeg('Vul een maandbedrag of een eenmalig bedrag in.');
  if (soort === 'doel') plan.perMaand = extraVoorDoel(situatie, perioden, maand(Number($('doeljaar').value) + 1) - NU);

  stand = { soort, situatie, rente, perioden, plan, spaarrente, bedrag, volBedrag, ...vergelijk(situatie, perioden, plan) };
  if (soort === 'sparen') stand.sparen = spaarvergelijking(situatie, perioden, plan, spaarrente);

  $('leeg').hidden = true;
  $('resultaat').hidden = false;
  toonHoofd();
  toonWaarschuwing();
  toonGrafiek();
  toonJaren();
  toonVarianten();
  toonSimulatie();
  toonBalk();
}

function toonLeeg(tekst) {
  stand = null;
  $('balk').hidden = true;
  $('resultaat').hidden = true;
  $('leeg').hidden = false;
  $('leeg-tekst').textContent = tekst;
}

/** Zet tekst neer waarin **dit** nadruk krijgt. */
function zet(el, tekst) {
  el.replaceChildren(...tekst.split('**').map((deel, i) => {
    if (i % 2 === 0) return document.createTextNode(deel);
    const s = document.createElement('strong');
    s.textContent = deel;
    return s;
  }));
}

const rij = (cellen, kop = false) => {
  const tr = document.createElement('tr');
  cellen.forEach((c, i) => {
    const cel = document.createElement(kop || i === 0 ? 'th' : 'td');
    cel.scope = kop ? 'col' : 'row';
    if (!kop && i) cel.removeAttribute('scope');
    cel.append(c);
    tr.append(cel);
  });
  return tr;
};

const klaarTekst = (m) => (m === 0 ? 'meteen' : datum(NU + m - 1));
/** Korte vorm voor in tabellen. */
const klaarKort = (m) => (m === 0 ? 'meteen' : datumKort(NU + m - 1));

/** Zin onder de kop bij een eenmalige aflossing. `i` is de maand waarvan we het maandbedrag tonen. */
function uitlegEenmalig(i) {
  const { situatie, plan, basis, keuze: k, maandenEerder } = stand;
  if (!plan.eenmalig) return 'Vul een bedrag in om te zien wat het oplevert.';
  if (basis.klaar <= plan.eenmaligIn) return 'Je schuld is op dat moment al weg.';
  if (k.klaar === plan.eenmaligIn) return 'Je schuld is dan in één keer weg.';
  if (!plan.verlagen) return stand.bedrag < stand.volBedrag ? 'Je blijft daarna betalen wat DUO bij je inkomen vraagt.' : 'Je blijft daarna hetzelfde maandbedrag betalen.';
  if (maandenEerder > 0) return `Je maandbedrag kan niet lager worden dan het wettelijke minimum van ${euroCent(situatie.minimum)}. Daardoor ben je toch eerder klaar.`;
  if (stand.bedrag < stand.volBedrag && k.wettelijk[i] === basis.wettelijk[i]) return 'Je maandbedrag hangt af van je inkomen en gaat daardoor niet omlaag.';
  if (k.wettelijk[i] < basis.wettelijk[i]) return 'Je einddatum blijft gelijk en je maandbedrag gaat omlaag.';
  return 'Je betaalt al het wettelijke minimum, dus je maandbedrag gaat niet omlaag.';
}

/** Wordt er in een van beide gevallen iets kwijtgescholden? Dan telt het totaal dat je betaalt, niet alleen de rente. */
const metKwijt = () => stand.basis.kwijt > 0 || stand.keuze.kwijt > 0;

/** Zin over het voordeel, met het werkwoord voorop: 'bespaar je ...'. */
function voordeelZin() {
  const { bespaard, maandenEerder } = stand;
  const eerder = `ben je **${duur(maandenEerder)}** eerder klaar`;
  if (Math.abs(bespaard) < 0.5) return maandenEerder > 0 ? eerder : 'bespaar je **niets**';
  const geld = bespaard < 0 ? `betaal je in totaal **${euro(-bespaard)} meer**`
    : metKwijt() ? `betaal je in totaal **${euro(bespaard)} minder**` : `bespaar je **${euro(bespaard)}** aan rente`;
  return maandenEerder > 0 ? `${geld}${bespaard < 0 ? ', maar' : ' en'} ${eerder}` : geld;
}

/** Bedrag voor in tabellen, waarin een nadeel als kosten staat. */
const voordeelKort = (x) => (x <= -0.5 ? `kost ${euro(-x)}` : euro(x));

function toonHoofd() {
  const { soort, plan, basis, keuze: k, sparen, spaarrente } = stand;
  const nIndex = Math.max(soort === 'eenmalig' ? plan.eenmaligIn : 0, stand.situatie.aflosStart - NU);
  let hoofd;
  let onder;

  if (soort === 'sparen') {
    const v = sparen.verschil;
    hoofd = Math.abs(v) < 1 ? 'Aflossen en sparen leveren **evenveel** op'
      : v > 0 ? `Aflossen levert **${euro(v)}** meer op dan sparen`
        : `Sparen levert **${euro(-v)}** meer op dan aflossen`;
    onder = `Bij een spaarrente van ${procent(spaarrente)}, gemeten eind ${datum(stand.situatie.eind - 1)}. `
      + (sparen.omslag < 0.005 ? 'Aflossen levert hier geen voordeel op.' : `Sparen wint pas bij een spaarrente boven ${procent(sparen.omslag)}.`)
      + ' Geld dat je aflost, kun je niet meer opnemen. Houd dus eerst een buffer.';
  } else if (soort === 'doel') {
    hoofd = plan.perMaand === 0
      ? `Je bent zonder extra aflossen al klaar in **${klaarTekst(basis.klaar)}**`
      : `Betaal **${euro(plan.perMaand)}** per maand extra om klaar te zijn in ${klaarTekst(k.klaar)}`;
    onder = plan.perMaand === 0 ? 'Kies een eerder jaar om een maandbedrag te zien.' : `Daarmee ${voordeelZin().replaceAll('**', '')}.`;
  } else {
    const wat = soort === 'maand' ? `Met ${euro(plan.perMaand)} per maand extra ` : `Met ${euro(plan.eenmalig)} in één keer `;
    hoofd = wat + voordeelZin();
    onder = soort === 'maand' ? 'Vergeleken met alleen je verplichte maandbedrag betalen.' : uitlegEenmalig(nIndex);
  }
  if (basis.kwijt > 0) onder += ` Zonder extra aflossen wordt aan het eind van de looptijd ${euro(basis.kwijt)} kwijtgescholden.`;
  zet($('hoofd'), hoofd);
  $('onder').textContent = onder;
  $('balk-tekst').textContent = balkTekst();

  const maandBasis = basis.wettelijk[nIndex];
  const extra = extraInMaand(plan, NU, NU + nIndex);
  const maandKeuze = k.klaar <= nIndex ? 0 : k.wettelijk[nIndex] + extra;
  const vanaf = nIndex ? ` vanaf ${datumKort(NU + nIndex)}` : '';
  const rijen = [
    [metKwijt() ? 'Rente die erbij komt' : 'Rente die je nog betaalt', euro(k.totaleRente), euro(basis.totaleRente)],
    ['Schuldenvrij', klaarKort(k.klaar), klaarKort(basis.klaar)],
    [`Maandbedrag${vanaf}`, euro(maandKeuze), euro(maandBasis)],
  ];
  $('kol-keuze').textContent = soort === 'sparen' ? 'Aflossen' : 'Met extra';
  $('kol-basis').textContent = soort === 'sparen' ? 'Sparen' : 'Niets extra';
  if (soort === 'sparen') {
    // Beide varianten geven evenveel uit, ook als de schuld bij aflossen al weg is.
    const uitgave = euro(maandBasis + extra);
    rijen[2] = [`Uitgave per maand${vanaf}`, uitgave, uitgave];
    rijen.push([`Spaargeld eind ${datumKort(stand.situatie.eind - 1)}`, euro(sparen.aflossen), euro(sparen.sparen)]);
  }
  if (metKwijt()) {
    const totaal = (s) => euro(stand.situatie.schuld + s.totaleRente - s.kwijt);
    rijen.splice(1, 0, ['Kwijtgescholden', euro(k.kwijt), euro(basis.kwijt)], ['Totaal dat je nog betaalt', totaal(k), totaal(basis)]);
  }
  $('kern').replaceChildren(...rijen.map((r) => rij(r)));
}

/** Korte uitkomst voor de vaste balk op smalle schermen. */
function balkTekst() {
  const tekst = balkUitkomst();
  // Zonder inkomen is de uitkomst niet zeker; dat moet ook in de balk staan.
  return stand.situatie.inkomensoort === 'bekend' ? tekst : `Zonder je inkomen: ${tekst[0].toLowerCase()}${tekst.slice(1)}`;
}

function balkUitkomst() {
  const { soort, plan, bespaard, sparen } = stand;
  if (soort === 'sparen') return Math.abs(sparen.verschil) < 1 ? 'Aflossen en sparen: gelijk' : `${sparen.verschil > 0 ? 'Aflossen' : 'Sparen'} levert ${euro(Math.abs(sparen.verschil))} meer op`;
  if (soort === 'doel') return plan.perMaand ? `Nodig: ${euro(plan.perMaand)} per maand extra` : 'Je hoeft niets extra te betalen';
  if (bespaard <= -0.5) return `Je betaalt in totaal ${euro(-bespaard)} meer`;
  return metKwijt() ? `Je betaalt in totaal ${euro(bespaard)} minder` : `Je bespaart ${euro(bespaard)} aan rente`;
}

/** De balk staat er alleen zolang de uitkomst nog onder de rand van het scherm ligt. */
function toonBalk() {
  $('balk').hidden = !stand || $('resultaat').getBoundingClientRect().top < window.innerHeight - 60;
}

/** Gaat er nog een nieuwe rente in voordat de schuld zonder extra aflossen weg is? */
const krijgtNieuweRente = () => maand(stand.rente.vastTot + 1) < NU + stand.basis.klaar;

function toonWaarschuwing() {
  const { situatie, rente, bedrag, volBedrag, basis } = stand;
  const later = situatie.aflosStart > NU;
  const bekend = situatie.inkomensoort === 'bekend';
  $('voorbehoud').hidden = bekend;
  $('draagkracht').hidden = !bekend;
  if (situatie.inkomensoort === 'oud') {
    zet($('voorbehoud'), '**We rekenen je inkomen niet mee.** Voor SF15-oud gelden eigen inkomensregels. DUO verlaagt je maandbedrag alleen als je daar zelf om vraagt. Heb je een verlaagd maandbedrag, dan klopt deze uitkomst niet en kan extra aflossen zelfs geld kosten.');
  } else if (!bekend) {
    const grens = (huishouden) => euro(Math.ceil(inkomenVoor(situatie.regeling, volBedrag, huishouden) / 100) * 100);
    zet($('voorbehoud'), `**Deze uitkomst geldt alleen als je inkomen hoger is dan ongeveer ${grens('alleen')} per jaar.** Met een partner of kinderen is dat ${grens('samen')}. Verdien je minder, dan ${later ? 'betaal je straks' : 'betaal je'} minder dan ${euro(volBedrag)} per maand. Extra aflossen levert dan minder op, of kost zelfs geld.`);
  } else if (bedrag < volBedrag) {
    zet($('draagkracht'), `**Door je inkomen ${later ? 'betaal je straks eerst' : 'betaal je nu'} ${bedrag ? `${euro(bedrag)} per maand in plaats van ${euro(volBedrag)}` : 'niets per maand'}.** We rekenen met een inkomen dat elk jaar ${getal(situatie.groei, situatie.groei % 1 ? 2 : 0)}% groeit. Ga je meer verdienen, dan betaal je meer${basis.kwijt > 0 ? ' en wordt er minder kwijtgescholden. Extra aflossen kan dan gunstiger uitpakken' : ''}.`);
  } else {
    zet($('draagkracht'), `**Je inkomen verlaagt je maandbedrag nu niet.** We rekenen met een inkomen dat elk jaar ${getal(situatie.groei, situatie.groei % 1 ? 2 : 0)}% groeit.${basis.kwijt > 0 ? ' Later betaal je wel minder dan het wettelijke bedrag.' : ''}`);
  }

  const tip = !stand.basis.kwijt && krijgtNieuweRente() && (rente.rente === 0 ? rente.later > 0 : rente.later - rente.rente >= 0.5);
  $('rentetip').hidden = !tip;
  if (tip) {
    zet($('rentetip'), rente.rente === 0
      ? `**Tot en met ${rente.vastTot} betaal je geen rente.** Wat je tot die tijd aflost, verlaagt alleen de rente daarna. Je kunt het geld dus eerst sparen en eind ${rente.vastTot} in één keer aflossen.`
      : `**Je rente is nu lager dan wat je daarna verwacht.** Is je spaarrente hoger dan ${procent(rente.rente)}, dan kun je het geld eerst sparen en eind ${rente.vastTot} aflossen.`);
  }
}

function legenda(houder, regels, wanneer) {
  const kop = document.createElement('span');
  kop.className = 'wanneer';
  kop.textContent = wanneer;
  houder.replaceChildren(kop, ...regels.map(([soort, naam, waarde]) => {
    const s = document.createElement('span');
    const lijn = document.createElement('i');
    lijn.className = soort;
    const b = document.createElement('b');
    b.textContent = waarde;
    s.append(lijn, naam, b);
    return s;
  }));
  return `${wanneer}. ${regels.map(([, naam, waarde]) => `${naam}: ${waarde}`).join(', ')}`;
}

const moment = (i) => (i === 0 ? `Nu, begin ${datum(NU)}` : `Eind ${datum(NU + i - 1)}`);
const namen = () => (stand.soort === 'sparen' ? ['Aflossen', 'Sparen'] : ['Met extra', 'Niets extra']);

function toonGrafiek() {
  const { basis, keuze: k } = stand;
  const [a, b] = namen();
  tekenGrafiek($('grafiek'), {
    reeksen: [{ soort: 'basis', waarden: basis.saldo }, { soort: 'keuze', waarden: k.saldo }],
    nu: NU,
    as: getal,
    label: 'Restschuld per maand. Gebruik de pijltjestoetsen om af te lezen.',
    start: Math.max(1, Math.round(k.klaar / 2)),
    lees: (i) => legenda($('legenda'), [['keuze', a, euro(k.saldo[i])], ['basis', b, euro(basis.saldo[i])]], moment(i)),
  });
}

function toonJaren() {
  const { basis, keuze: k, situatie } = stand;
  const [a, b] = namen().map((x) => x.toLowerCase());
  $('jaarkop').replaceChildren(rij(['Eind', `Schuld ${a}`, `Schuld ${b}`, `Rente t/m dan, ${a}`, `Rente t/m dan, ${b}`], true));
  const rijen = [];
  for (let j = DIT_JAAR; ; j++) {
    const i = Math.min(maand(j + 1), situatie.eind) - NU;
    rijen.push(rij([String(j), euro(k.saldo[i]), euro(basis.saldo[i]), euro(k.renteTotaal[i]), euro(basis.renteTotaal[i])]));
    if (maand(j + 1) >= situatie.eind || basis.saldo[i] === 0) break;
  }
  $('jaren-tabel').replaceChildren(...rijen);
}

function toonVarianten() {
  const { soort, situatie, perioden, plan, volBedrag, spaarrente, basis } = stand;
  let kop;
  let uitleg;
  let hoofd;
  let rijen;
  const kies = (veld, waarde) => () => {
    $(veld).value = waarde;
    zelfGekozen.add(veld);
    reken();
    document.querySelector('#varianten-rijen tr[aria-current=true] button')?.focus({ preventScroll: true });
  };
  const uniek = (a, huidig) => [...new Set([...a, huidig])].filter((x) => x > 0).sort((x, y) => x - y);

  if (soort === 'maand') {
    kop = 'Andere maandbedragen';
    uitleg = 'Bedragen die passen bij jouw maandbedrag. Klik er een aan om hem te kiezen.';
    hoofd = ['Extra per maand', metKwijt() ? 'Voordeel' : 'Bespaart', 'Klaar'];
    rijen = uniek([0.1, 0.25, 0.5, 1, 2].map((f) => rond5(volBedrag * f)), plan.perMaand).map((x) => {
      const v = vergelijk(situatie, perioden, { ...plan, perMaand: x });
      return [euro(x), kies('permaand', getal(x, x % 1 ? 2 : 0)), x === plan.perMaand, voordeelKort(v.bespaard), klaarKort(v.keuze.klaar)];
    });
  } else if (soort === 'eenmalig') {
    kop = 'Andere bedragen';
    uitleg = 'Van een tiende van je schuld tot alles in één keer. Klik er een aan om hem te kiezen.';
    hoofd = ['Eenmalig', metKwijt() ? 'Voordeel' : 'Bespaart', 'Klaar'];
    // De schuld op het gekozen moment: in de aanloopfase groeit die nog door de rente.
    const alles = Math.ceil(basis.saldo[plan.eenmaligIn]);
    rijen = uniek([...[0.1, 0.2, 0.35, 0.5].map((f) => rondBedrag(alles * f)).filter((x) => x < alles), alles], plan.eenmalig).map((x) => {
      const v = vergelijk(situatie, perioden, { ...plan, eenmalig: x });
      return [euro(x), kies('eenmalig', getal(x, x % 1 ? 2 : 0)), x === plan.eenmalig, voordeelKort(v.bespaard), klaarKort(v.keuze.klaar)];
    });
  } else if (soort === 'doel') {
    kop = 'Andere einddatums';
    uitleg = metKwijt() ? 'Eerder klaar zijn kost meer per maand. Het voordeel is wat je in totaal minder betaalt.' : 'Eerder klaar zijn kost meer per maand en bespaart meer rente.';
    hoofd = ['Klaar eind', 'Extra per maand', metKwijt() ? 'Voordeel' : 'Bespaart'];
    const jaren = Array.from($('doeljaar').options, (o) => Number(o.value));
    const stap = Math.max(1, Math.ceil(jaren.length / 7));
    const huidig = Number($('doeljaar').value);
    rijen = uniek(jaren.filter((_, i) => i % stap === 0), huidig).map((j) => {
      const perMaand = extraVoorDoel(situatie, perioden, maand(j + 1) - NU);
      return [String(j), kies('doeljaar', j), j === huidig, euro(perMaand), voordeelKort(vergelijk(situatie, perioden, { perMaand }).bespaard)];
    });
  } else {
    kop = 'Andere spaarrentes';
    uitleg = 'De spaarrente bepaalt of sparen of aflossen meer oplevert.';
    hoofd = ['Spaarrente', 'Meeste voordeel', 'Verschil'];
    rijen = uniek([1, 2, 3, 4, 5], spaarrente).map((r) => {
      const { verschil } = spaarvergelijking(situatie, perioden, plan, r);
      return [procent(r), kies('spaarrente', getal(r, r % 1 ? 2 : 0)), r === spaarrente, Math.abs(verschil) < 1 ? 'Gelijk' : verschil > 0 ? 'Aflossen' : 'Sparen', euro(Math.abs(verschil))];
    });
  }

  $('varianten-kop').textContent = kop;
  $('varianten-uitleg').textContent = uitleg;
  $('varianten-hoofd').replaceChildren(rij(hoofd, true));
  $('varianten-rijen').replaceChildren(...rijen.map(([naam, actie, actief, ...rest]) => {
    const knop = document.createElement('button');
    knop.type = 'button';
    knop.textContent = naam;
    knop.addEventListener('click', actie);
    const tr = rij([knop, ...rest]);
    if (actief) tr.setAttribute('aria-current', 'true');
    return tr;
  }));
}

let simWacht = 0;
function toonSimulatie() {
  clearTimeout(simWacht);
  if (!$('onzeker').open || !stand) return;
  // Kort wachten, zodat typen niet hapert.
  simWacht = setTimeout(() => {
    const { situatie, rente, plan, soort } = stand;
    const zeker = !krijgtNieuweRente();
    $('sim-beeld').hidden = zeker;
    if (zeker) {
      $('sim-tekst').textContent = 'Je schuld is weg voordat er een nieuwe rente ingaat. De uitkomst hierboven hangt dus niet af van toekomstige rentes.';
      return;
    }
    const uit = simuleer(situatie, rente, plan);
    const [laag, , , , hoog] = uit.bespaard;
    const wie = soort === 'sparen' ? 'Aflossen bespaart' : 'Je bespaart';
    const zin = situatie.draagkracht !== null
      ? hoog - laag < 1
        ? `Extra aflossen ${laag < 0 ? 'kost' : 'scheelt'} je in 9 van de 10 simulaties ${euro(Math.abs(laag))}`
        : `In 9 van de 10 simulaties ligt je voordeel tussen ${euro(laag)} en ${euro(hoog)}${laag < 0 ? ' (een minbedrag betekent dat extra aflossen geld kost)' : ''}`
      : `${wie} in 9 van de 10 simulaties tussen ${euro(laag)} en ${euro(hoog)} aan rente`;
    $('sim-tekst').textContent = `Vanaf januari ${rente.vastTot + 1} krijg je een nieuwe rente. ${zin}, en je bent dan klaar ${uit.klaar[0] === uit.klaar[4] ? `in ${klaarTekst(uit.klaar[0])}` : `tussen ${klaarTekst(uit.klaar[0])} en ${klaarTekst(uit.klaar[4])}`}.`;
    const [a, b] = namen();
    const reeks = (soortReeks, q) => ({
      soort: soortReeks,
      waarden: q.map((x) => x[2]),
      banden: [[q.map((x) => x[0]), q.map((x) => x[4]), 'wijd'], [q.map((x) => x[1]), q.map((x) => x[3]), 'smal']],
    });
    const bereik = (x) => (x[4] - x[0] < 1 ? euro(x[2]) : `${euro(x[2])} (${euro(x[0])} tot ${euro(x[4])})`);
    tekenGrafiek($('sim-grafiek'), {
      reeksen: [reeks('basis', uit.basis), reeks('keuze', uit.keuze)],
      nu: NU,
      as: getal,
      label: 'Rente tot en met elke maand, met bandbreedte. Gebruik de pijltjestoetsen om af te lezen.',
      start: situatie.eind - NU,
      lees: (i) => legenda($('sim-legenda'), [['keuze', a, bereik(uit.keuze[i])], ['basis', b, bereik(uit.basis[i])]], `Rente tot dan, ${moment(i).toLowerCase()}`),
    });
  }, 120);
}

// ---------- start ----------
const jarenlijst = Object.keys(RENTE);
$('bereik').textContent = `van ${jarenlijst[0]} tot en met ${jarenlijst.at(-1)}`;
$('controle').textContent = GECONTROLEERD;
document.querySelector('#indexeer + span').firstChild.textContent = `Elk jaar ${INFLATIE}% verhogen`;
if (verouderd(DIT_JAAR)) {
  $('verouderd').hidden = false;
  zet($('verouderd'), `**De cijfers op deze site zijn verouderd.** We hebben de DUO-gegevens voor ${DIT_JAAR} nog niet verwerkt, dus de uitkomst kan afwijken. Controleer je rente en maandbedrag in Mijn DUO.`);
} else if (DIT_JAAR > DRAAGKRACHT_JAAR) {
  $('vrijstelling-let').hidden = false;
  $('vrijstelling-let').textContent = `We rekenen nog met de inkomensgrenzen van ${DRAAGKRACHT_JAAR}. Die van ${DIT_JAAR} zijn nog niet verwerkt, dus je maandbedrag kan iets afwijken.`;
}
$('vrijstelling-jaar').textContent = DRAAGKRACHT_JAAR;
$('vrijstelling-groei').textContent = `${INFLATIE}%`;
$('groei').value = INFLATIE;
$('groei-hulp').textContent = `Met ${INFLATIE}% houdt je inkomen de inflatie bij. Sta je aan het begin van je loopbaan, dan groeit het waarschijnlijk sneller.`;
vulStartjaren();

$('invoer').addEventListener('submit', (e) => e.preventDefault());
$('invoer').addEventListener('input', (e) => {
  const { id, name } = e.target;
  if (['rente', 'later', 'vasttot'].includes(id)) renteHandmatig.add(id);
  if (['permaand', 'eenmalig'].includes(id)) zelfGekozen.add(id);
  if (name === 'regeling') vulStartjaren();
  // Een andere looptijd hoort bij een andere rentevaste periode. De verwachte rente daarna hangt alleen van de regeling af.
  if (name === 'regeling') renteHandmatig.clear();
  if (name === 'looptijd' || ['startjaar', 'jaren', 'maanden'].includes(id)) {
    renteHandmatig.delete('rente');
    renteHandmatig.delete('vasttot');
  }
  reken();
});
$('rente-reset').addEventListener('click', () => {
  renteHandmatig.clear();
  reken();
});
$('onzeker').addEventListener('toggle', toonSimulatie);
addEventListener('scroll', toonBalk, { passive: true });
addEventListener('resize', toonBalk);
new ResizeObserver(() => {
  if (!stand) return;
  toonGrafiek();
  toonSimulatie();
}).observe($('grafiek'));
reken();
