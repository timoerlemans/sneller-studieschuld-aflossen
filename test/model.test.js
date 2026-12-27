import test from 'node:test';
import assert from 'node:assert/strict';
import {
  annuiteit, draagkrachtVan, extraInMaand, extraVoorDoel, inkomenVoor, maakSituatie, maand, maandrente, renteverloop, schema, spaarvergelijking, startjaarVan, vergelijk,
} from '../site/js/model.js';
import { REGELINGEN, RENTE, RENTEVAST_JAREN, DRAAGKRACHT_JAAR, LAATSTE_JAAR, rentevastePeriode, verouderd } from '../site/js/regels.js';
import { kalibreer, simuleer } from '../site/js/simulatie.js';

const nu = maand(2030);
const vlak = (s, rente) => renteverloop(s, { rente, vastTot: 2031, later: rente });
const bijna = (a, b, marge = 0.01) => assert.ok(Math.abs(a - b) <= marge, `${a} is niet gelijk aan ${b}`);
const som = (a) => a.reduce((x, y) => x + y, 0);

for (const regeling of ['sf35', 'sf15', 'lllk']) {
  for (const rente of [0, 2, 5]) {
    test(`${regeling} bij ${rente}%: schema eindigt op nul en volgt de annuïteit`, () => {
      const s = maakSituatie({ schuld: 40000, regeling, nu, resterend: 120 });
      const b = schema(s, vlak(s, rente));
      assert.equal(b.klaar, 120);
      assert.equal(b.saldo[120], 0);
      const pm = annuiteit(40000, maandrente(rente), 120);
      bijna(b.wettelijk[0], pm);
      bijna(b.totaleRente, pm * 120 - 40000, 0.05);
      bijna(som(b.betaald), 40000 + b.totaleRente, 0.05);
    });
  }
}

test('meer aflossen kost nooit meer rente en duurt nooit langer', () => {
  const s = maakSituatie({ schuld: 30000, regeling: 'sf35', nu, startjaar: 2028 });
  const p = renteverloop(s, { rente: 2, vastTot: 2030, later: 4 });
  let vorige = vergelijk(s, p, {});
  bijna(vorige.bespaard, 0, 1e-9);
  assert.equal(vorige.maandenEerder, 0);
  for (const perMaand of [1, 10, 50, 300, 5000]) {
    const v = vergelijk(s, p, { perMaand });
    assert.ok(v.keuze.totaleRente < vorige.keuze.totaleRente);
    assert.ok(v.keuze.klaar <= vorige.keuze.klaar);
    vorige = v;
  }
  const kaal = vergelijk(s, p, { perMaand: 50 });
  assert.ok(vergelijk(s, p, { perMaand: 50, indexeer: true }).bespaard > kaal.bespaard);
  assert.ok(vergelijk(s, p, { perMaand: 50, december: true }).bespaard > kaal.bespaard);
});

test('eenmalig: maandbedrag gelijk houden bespaart meer dan laten verlagen', () => {
  const s = maakSituatie({ schuld: 20000, regeling: 'sf15', nu, resterend: 120 });
  const p = vlak(s, 3);
  const gelijk = vergelijk(s, p, { eenmalig: 5000, eenmaligIn: 6 });
  const lager = vergelijk(s, p, { eenmalig: 5000, eenmaligIn: 6, verlagen: true });
  assert.ok(gelijk.bespaard > lager.bespaard && lager.bespaard > 0);
  assert.ok(gelijk.maandenEerder > 0);
  assert.equal(lager.maandenEerder, 0);
  assert.ok(lager.keuze.wettelijk[6] < lager.keuze.wettelijk[5]);
  bijna(lager.keuze.wettelijk[5], gelijk.basis.wettelijk[5], 1e-9);
  assert.equal(vergelijk(s, p, { eenmalig: 90000 }).keuze.klaar, 0);
});

test('doelbedrag haalt de datum en één euro minder niet', () => {
  const s = maakSituatie({ schuld: 25000, regeling: 'sf35', nu, resterend: 300 });
  const p = renteverloop(s, { rente: 1, vastTot: 2032, later: 3 });
  for (const doel of [1, 24, 90, 240]) {
    const e = extraVoorDoel(s, p, doel);
    assert.ok(vergelijk(s, p, { perMaand: e }).keuze.klaar <= doel);
    assert.ok(vergelijk(s, p, { perMaand: e - 1 }).keuze.klaar > doel);
  }
  assert.equal(extraVoorDoel(s, p, 300), 0);
});

test('sparen en aflossen zijn gelijk als spaarrente en schuldrente gelijk zijn', () => {
  const s = maakSituatie({ schuld: 15000, regeling: 'sf15', nu, resterend: 120 });
  for (const plan of [{ perMaand: 75 }, { eenmalig: 4000 }, { eenmalig: 20000 }, { perMaand: 20, eenmalig: 1000, eenmaligIn: 9 }]) {
    const v = spaarvergelijking(s, vlak(s, 3), plan, 3);
    bijna(v.verschil, 0, 0.1);
    bijna(v.omslag, 3, 0.001);
    assert.ok(spaarvergelijking(s, vlak(s, 3), plan, 1).verschil > 0);
    assert.ok(spaarvergelijking(s, vlak(s, 3), plan, 5).verschil < 0);
  }
});

test('startjaar en resterende looptijd geven dezelfde uitkomst', () => {
  const a = maakSituatie({ schuld: 10000, regeling: 'sf15', nu, startjaar: 2025 });
  const b = maakSituatie({ schuld: 10000, regeling: 'sf15', nu, resterend: 120 });
  assert.deepEqual(a, b);
  assert.equal(startjaarVan(b), 2025);
});

test('extra bedrag stijgt per kalenderjaar en laat december buiten beschouwing', () => {
  const plan = { perMaand: 60, indexeer: true, december: true };
  const start = maand(2030, 11);
  assert.equal(extraInMaand(plan, start, maand(2030, 12)), 60);
  bijna(extraInMaand(plan, start, maand(2031, 1)), 60 * 1.02, 1e-9);
  bijna(extraInMaand(plan, start, maand(2032, 12)), 60 * 1.02 ** 2, 1e-9);
  assert.equal(extraInMaand({ perMaand: 60 }, start, maand(2035)), 60);
  assert.equal(extraInMaand({}, start, maand(2035)), 0);
});

test('langste looptijd: de rentevaste periode blijft binnen vijf jaar, in elke maand', () => {
  for (const [regeling, { looptijd, aanloop }] of Object.entries(REGELINGEN)) {
    for (let m = 1; m <= 12; m++) {
      const s = maakSituatie({ schuld: 10000, regeling, nu: maand(2030, m), resterend: (looptijd + aanloop) * 12 });
      assert.equal(startjaarVan(s), 2030 + aanloop);
      const { van, totEnMet } = rentevastePeriode(regeling, startjaarVan(s), 2030);
      assert.ok(van <= 2030 && totEnMet >= 2030 && totEnMet < 2030 + RENTEVAST_JAREN);
    }
  }
});

test('aanloopfase: wel rente, geen verplicht bedrag', () => {
  const s = maakSituatie({ schuld: 10000, regeling: 'sf35', nu, startjaar: 2032 });
  const b = schema(s, vlak(s, 2));
  assert.equal(b.wettelijk[23], 0);
  assert.ok(b.wettelijk[24] > 0);
  bijna(b.saldo[24], 10000 * 1.02 ** 2);
  assert.equal(b.klaar, 24 + 420);
  assert.equal(b.saldo.at(-1), 0);
});

test('levenlanglerenkrediet: geen aanloopfase, wel een eerste betaling in mei', () => {
  const s = maakSituatie({ schuld: 10000, regeling: 'lllk', nu, startjaar: 2030 });
  const b = schema(s, vlak(s, 2));
  assert.equal(s.eind, maand(2045));
  assert.equal(startjaarVan(s), 2030);
  assert.equal(b.betaald[3], 0);
  assert.ok(b.betaald[4] > 0 && b.renteTotaal[4] > 0);
  assert.equal(b.saldo.at(-1), 0);
});

test('nieuwe rente: maandbedrag verandert precies in januari na de vaste periode', () => {
  const s = maakSituatie({ schuld: 30000, regeling: 'sf15', nu, resterend: 132 });
  const p = renteverloop(s, { rente: 1, vastTot: 2033, later: 4 });
  assert.deepEqual(p.map((x) => x.van), [nu, maand(2034), maand(2039)]);
  const b = schema(s, p);
  assert.equal(b.wettelijk[47], b.wettelijk[0]);
  assert.ok(b.wettelijk[48] > b.wettelijk[47]);
  bijna(b.wettelijk[108], b.wettelijk[48], 1e-6);
  assert.equal(b.saldo.at(-1), 0);
});

test('minimumbedrag: een kleine schuld is eerder weg', () => {
  const s = maakSituatie({ schuld: 1000, regeling: 'sf15', nu, resterend: 120 });
  const b = schema(s, vlak(s, 2));
  assert.equal(b.wettelijk[0], s.minimum);
  assert.ok(b.klaar < 30);
});

test('rentevaste periode loopt per vijf jaar vanaf de aanloopfase', () => {
  const p = rentevastePeriode('sf35', 2026, 2026);
  assert.deepEqual([p.van, p.totEnMet, p.rente], [2024, 2028, RENTE[2024].sf35]);
  assert.equal(rentevastePeriode('sf35', 2026, 2028).van, 2024);
  assert.equal(rentevastePeriode('sf35', 2019, 2027).van, 2027);
  assert.equal(rentevastePeriode('sf15', 2019, 2027).rente, RENTE[2027].sf15);
  assert.equal(rentevastePeriode('lllk', 2022, 2027).rente, RENTE[2027].sf35);
  assert.equal(rentevastePeriode('sf35', 2029, 2027).van, 2027);
});

test('simulatie: herhaalbaar, geordend en het midden ligt bij het gewone antwoord', () => {
  const s = maakSituatie({ schuld: 30000, regeling: 'sf35', nu, resterend: 360 });
  const rente = { rente: 2.5, vastTot: 2031, later: 2.5 };
  const plan = { perMaand: 90 };
  const a = simuleer(s, rente, plan, { aantal: 400 });
  assert.deepEqual(a, simuleer(s, rente, plan, { aantal: 400 }));
  for (const q of [a.bespaard, a.klaar, a.basis.at(-1), a.keuze.at(-1)]) {
    for (let i = 1; i < q.length; i++) assert.ok(q[i] >= q[i - 1]);
  }
  const midden = vergelijk(s, renteverloop(s, rente), plan).bespaard;
  assert.ok(Math.abs(a.bespaard[2] / midden - 1) < 0.15, `${a.bespaard[2]} tegenover ${midden}`);
  const k = kalibreer('sf35');
  assert.ok(k.behoud > 0 && k.behoud < 1 && k.schok > 0);
});

test('simulatie zonder nieuwe rente heeft geen spreiding', () => {
  const s = maakSituatie({ schuld: 5000, regeling: 'sf15', nu, resterend: 24 });
  const a = simuleer(s, { rente: 2, vastTot: 2031, later: 2 }, { perMaand: 50 }, { aantal: 50 });
  assert.equal(a.bespaard[0], a.bespaard[4]);
});

test('draagkracht: percentage van het inkomen boven de vrijstelling', () => {
  bijna(draagkrachtVan('sf35', 40000, 'alleen'), ((40000 - 26819.42) * 0.04) / 12, 1e-9);
  bijna(draagkrachtVan('sf15', 40000, 'samen'), ((40000 - 32183.3) * 0.12) / 12, 1e-9);
  assert.equal(draagkrachtVan('lllk', 40000, 'alleen'), draagkrachtVan('sf15', 40000, 'alleen'));
  assert.equal(draagkrachtVan('sf15', 20000, 'alleen'), 0);
  // SF35: onder € 5 per maand hoeft niemand te betalen.
  assert.equal(draagkrachtVan('sf35', 28000, 'alleen'), 0);
  bijna(draagkrachtVan('sf35', inkomenVoor('sf35', 100, 'samen'), 'samen'), 100, 1e-9);
});

test('ruim inkomen verandert niets', () => {
  const invoer = { schuld: 30000, regeling: 'sf35', nu, resterend: 420 };
  const a = maakSituatie(invoer);
  const b = maakSituatie({ ...invoer, draagkracht: 5000 });
  assert.deepEqual(vergelijk(a, vlak(a, 2), { perMaand: 25 }), vergelijk(b, vlak(b, 2), { perMaand: 25 }));
});

test('laag inkomen: de rest wordt kwijtgescholden en extra aflossen kan geld kosten', () => {
  const s = maakSituatie({ schuld: 30000, regeling: 'sf35', nu, resterend: 420, draagkracht: 40 });
  const p = vlak(s, 2.5);
  const klein = vergelijk(s, p, { perMaand: 10 });
  assert.equal(klein.basis.wettelijk[0], 40);
  assert.ok(klein.basis.kwijt > 0 && klein.keuze.kwijt > 0);
  // Zolang er iets wordt kwijtgescholden, is elke extra euro verloren.
  bijna(klein.bespaard, -10 * 420);
  for (const v of [klein, vergelijk(s, p, { perMaand: 500 }), vergelijk(s, p, { eenmalig: 30000 })]) {
    bijna(som(v.basis.betaald), 30000 + v.basis.totaleRente - v.basis.kwijt, 0.05);
  }
  const alles = vergelijk(s, p, { eenmalig: 30000 });
  assert.equal(alles.keuze.kwijt, 0);
  bijna(alles.bespaard, 40 * 420 - 30000);
});

test('geen draagkracht: er wordt niets betaald en alles wordt kwijtgescholden', () => {
  const s = maakSituatie({ schuld: 10000, regeling: 'sf15', nu, resterend: 180, draagkracht: 0 });
  const b = schema(s, vlak(s, 2));
  assert.equal(som(b.betaald), 0);
  bijna(b.kwijt, 10000 * 1.02 ** 15);
  assert.equal(b.klaar, 180);
});

test('sparen wint als inkomen en kwijtschelding aflossen zinloos maken', () => {
  const s = maakSituatie({ schuld: 30000, regeling: 'sf35', nu, resterend: 420, draagkracht: 40 });
  const v = spaarvergelijking(s, vlak(s, 2.5), { perMaand: 10 }, 0);
  bijna(v.verschil, v.bespaard);
  assert.ok(v.omslag < 0.005);
});

test('inkomensgroei: de draagkracht stijgt elk jaar in januari', () => {
  const beginjaar = 2030;
  const draagkracht = (groei) => (jaar) => draagkrachtVan('sf35', 40000, 'alleen', groei, jaar - beginjaar);
  const maak = (groei) => maakSituatie({ schuld: 30000, regeling: 'sf35', nu, resterend: 420, draagkracht: draagkracht(groei) });
  // Groeit het inkomen even hard als de vrijstelling, dan stijgt de draagkracht net zo hard.
  bijna(draagkracht(2)(2040), draagkracht(2)(2030) * 1.02 ** 10, 1e-9);
  const s = maak(2);
  const b = schema(s, vlak(s, 2.5));
  assert.equal(b.wettelijk[11], b.wettelijk[0]);
  bijna(b.wettelijk[12], b.wettelijk[0] * 1.02, 1e-9);
  // Meer groei betekent minder kwijtschelding, en nooit meer betalen dan het wettelijke bedrag.
  const kwijt = [0, 2, 4, 6].map((g) => schema(maak(g), vlak(maak(g), 2.5)).kwijt);
  for (let i = 1; i < kwijt.length; i++) assert.ok(kwijt[i] <= kwijt[i - 1]);
  assert.ok(kwijt[3] < kwijt[0]);
  bijna(som(b.betaald), 30000 + b.totaleRente - b.kwijt, 0.05);
});

test('SF15-oud volgt SF15, behalve in de inkomensregels', () => {
  const maak = (regeling) => maakSituatie({ schuld: 20000, regeling, nu, resterend: 120 });
  const [a, b] = [maak('sf15'), maak('sf15oud')];
  assert.deepEqual(schema(b, vlak(b, 3)), schema(a, vlak(a, 3)));
  assert.equal(rentevastePeriode('sf15oud', 2019, 2027).rente, RENTE[2027].sf15);
});

test('gegevens zijn verouderd zodra de rente of een te oude vrijstelling ontbreekt', () => {
  assert.equal(verouderd(Math.min(LAATSTE_JAAR, DRAAGKRACHT_JAAR + 1)), false);
  assert.equal(verouderd(LAATSTE_JAAR + 1), true);
  assert.equal(verouderd(DRAAGKRACHT_JAAR + 2), true);
});
