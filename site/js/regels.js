// Alle gegevens die van DUO komen staan in dit bestand.
// Elk najaar maakt DUO de rente voor het volgende jaar bekend: voeg dan een regel toe aan RENTE.

/** Rente in procenten per kalenderjaar. Tot en met 2022 gold voor alle regelingen hetzelfde tarief. */
export const RENTE = {
  2006: { sf35: 2.74, sf15: 2.74 },
  2007: { sf35: 3.7, sf15: 3.7 },
  2008: { sf35: 4.17, sf15: 4.17 },
  2009: { sf35: 3.58, sf15: 3.58 },
  2010: { sf35: 2.39, sf15: 2.39 },
  2011: { sf35: 1.5, sf15: 1.5 },
  2012: { sf35: 1.39, sf15: 1.39 },
  2013: { sf35: 0.6, sf15: 0.6 },
  2014: { sf35: 0.81, sf15: 0.81 },
  2015: { sf35: 0.12, sf15: 0.12 },
  2016: { sf35: 0.01, sf15: 0.01 },
  2017: { sf35: 0, sf15: 0 },
  2018: { sf35: 0, sf15: 0 },
  2019: { sf35: 0, sf15: 0 },
  2020: { sf35: 0, sf15: 0 },
  2021: { sf35: 0, sf15: 0 },
  2022: { sf35: 0, sf15: 0 },
  2023: { sf35: 0.46, sf15: 1.78 },
  2024: { sf35: 2.56, sf15: 2.95 },
  2025: { sf35: 2.57, sf15: 2.21 },
  2026: { sf35: 2.33, sf15: 2.29 },
  2027: { sf35: 2.7, sf15: 3.28 },
};

/**
 * looptijd:    duur van de aflosfase in jaren, vanaf 1 januari van het startjaar.
 * aanloop:     jaren tussen het einde van de studie en het startjaar waarin aflossen nog niet hoeft.
 * eersteMaand: maand van het startjaar waarin de eerste betaling valt.
 * tarief:      kolom in RENTE.
 * minimum:     laagste wettelijke maandbedrag in euro's. De wet noemt een bedrag per jaar.
 * SF15-oud verschilt alleen in de inkomensregels. Die rekenen we niet mee, dus het staat niet in DRAAGKRACHT.
 */
export const REGELINGEN = {
  sf35: { naam: 'SF35', looptijd: 35, aanloop: 2, eersteMaand: 1, tarief: 'sf35', minimum: 60 / 12 },
  sf15: { naam: 'SF15', looptijd: 15, aanloop: 2, eersteMaand: 1, tarief: 'sf15', minimum: 545 / 12 },
  sf15oud: { naam: 'SF15-oud', looptijd: 15, aanloop: 2, eersteMaand: 1, tarief: 'sf15', minimum: 545 / 12 },
  lllk: { naam: 'Levenlanglerenkrediet', looptijd: 15, aanloop: 0, eersteMaand: 5, tarief: 'sf35', minimum: 545 / 12 },
};

/**
 * Draagkracht: DUO vraagt nooit meer dan `deel` van het inkomen boven de vrijstelling, in euro's per jaar.
 * alleen:  alleenstaand zonder kinderen.
 * samen:   met partner, of alleenstaande ouder.
 * drempel: onder dit bedrag per maand hoeft iemand niets te betalen.
 * De vrijstellingen veranderen elk jaar in januari. SF15-oud heeft eigen schijven en staat hier niet in.
 */
export const DRAAGKRACHT_JAAR = 2026;
const VRIJSTELLING_15 = { alleen: 22528.31, samen: 32183.3 };
export const DRAAGKRACHT = {
  sf35: { deel: 0.04, vrijstelling: { alleen: 26819.42, samen: 38351.77 }, drempel: 5 },
  sf15: { deel: 0.12, vrijstelling: VRIJSTELLING_15, drempel: 0 },
  lllk: { deel: 0.12, vrijstelling: VRIJSTELLING_15, drempel: 0 },
};

/** De rente staat steeds vijf jaar vast, gerekend vanaf 1 januari nadat de lening stopte. */
export const RENTEVAST_JAREN = 5;
/** Inflatiedoel van de Europese Centrale Bank, voor de optie 'elk jaar verhogen', de vrijstelling en de voorgestelde inkomensgroei. */
export const INFLATIE = 2;

const EERSTE_JAAR = Math.min(...Object.keys(RENTE).map(Number));
export const LAATSTE_JAAR = Math.max(...Object.keys(RENTE).map(Number));

/**
 * Zijn de DUO-gegevens te oud om in `jaar` mee te rekenen? De rente voor een jaar is al in het najaar ervoor bekend.
 * De vrijstelling komt later, dus daarvan mag het vorige jaar nog.
 */
export const verouderd = (jaar) => jaar > LAATSTE_JAAR || jaar > DRAAGKRACHT_JAAR + 1;

/** Rente voor een regeling in een jaar. Onbekende jaren krijgen het dichtstbijzijnde bekende tarief. */
export function renteIn(regeling, jaar) {
  const bekend = Math.min(LAATSTE_JAAR, Math.max(EERSTE_JAAR, jaar));
  return RENTE[bekend][REGELINGEN[regeling].tarief];
}

/**
 * Bepaalt de lopende rentevaste periode.
 * startjaar: eerste jaar van de aflosfase.
 */
export function rentevastePeriode(regeling, startjaar, ditJaar) {
  const eerste = startjaar - REGELINGEN[regeling].aanloop;
  const verstreken = Math.max(0, Math.floor((ditJaar - eerste) / RENTEVAST_JAREN));
  const van = eerste + verstreken * RENTEVAST_JAREN;
  return {
    van,
    totEnMet: van + RENTEVAST_JAREN - 1,
    rente: renteIn(regeling, van),
    bekend: van <= LAATSTE_JAAR,
  };
}

/** Regel onder de bronnen: wanneer en hoe de gegevens zijn gecontroleerd. */
export const GECONTROLEERD = 'De rentes, looptijden, vrijstellingen en regels zijn in december 2026 op duo.nl gecontroleerd. Het wettelijke minimum is ongeveer € 45 per maand bij 15 jaar en € 5 bij 35 jaar; dat speelt alleen bij kleine schulden.';
