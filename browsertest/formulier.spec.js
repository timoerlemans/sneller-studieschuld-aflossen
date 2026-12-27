import { test, expect } from '@playwright/test';

/** Opent de site op een vaste datum en bewaakt fouten in de console. */
async function open(page, datum = '2027-01-15T12:00:00') {
  const fouten = [];
  page.on('pageerror', (e) => fouten.push(e.message));
  page.on('console', (m) => m.type() === 'error' && fouten.push(m.text()));
  await page.clock.setFixedTime(new Date(datum));
  await page.goto('/');
  return fouten;
}
/** De keuzerondjes liggen onzichtbaar over hun tekst, net als voor een bezoeker. */
const kies = (page, naam, waarde) => page.locator(`input[name="${naam}"][value="${waarde}"]`).check();

test('zonder inkomen vraagt de site er eerst om', async ({ page }) => {
  const fouten = await open(page);
  await page.fill('#schuld', '30000');
  await expect(page.locator('#leeg-tekst')).toContainText('Vul nog je inkomen in');
  await expect(page.locator('#resultaat')).toBeHidden();
  await page.fill('#inkomen', '80000');
  await expect(page.locator('#hoofd')).toContainText('bespaar je');
  await expect(page.locator('#voorbehoud')).toBeHidden();
  await expect(page.locator('#draagkracht')).toContainText('verlaagt je maandbedrag nu niet');
  expect(fouten).toEqual([]);
});

test('weet ik niet: het voorbehoud staat boven de uitkomst', async ({ page }) => {
  await open(page);
  await page.fill('#schuld', '30000');
  await kies(page, 'inkomenbekend', 'nee');
  await expect(page.locator('#inkomen')).toBeHidden();
  await expect(page.locator('#voorbehoud')).toContainText('geldt alleen als je inkomen hoger is dan');
  const [voorbehoud, hoofd] = await Promise.all(['#voorbehoud', '#hoofd'].map((id) => page.locator(id).boundingBox()));
  expect(voorbehoud.y).toBeLessThan(hoofd.y);
  await expect(page.locator('#balk-tekst')).toHaveText(/^Zonder je inkomen: /);
});

test('laag inkomen: extra aflossen kost geld', async ({ page }) => {
  await open(page);
  await page.fill('#schuld', '30000');
  await page.fill('#inkomen', '28000');
  await expect(page.locator('#hoofd')).toContainText('meer');
  await expect(page.locator('#onder')).toContainText('kwijtgescholden');
});

test('SF15-oud vraagt geen inkomen en noemt geen inkomensgrens', async ({ page }) => {
  await open(page);
  await page.fill('#schuld', '15000');
  await page.fill('#inkomen', '28000');
  await kies(page, 'regeling', 'sf15oud');
  await expect(page.locator('#blok-inkomen')).toBeHidden();
  await expect(page.locator('#voorbehoud')).toContainText('SF15-oud');
  await expect(page.locator('#voorbehoud')).not.toContainText('€');
  await expect(page.locator('#hoofd')).toContainText('bespaar je');
  await kies(page, 'regeling', 'sf15');
  await expect(page.locator('#inkomen')).toHaveValue('28000');
  await expect(page.locator('#onder')).toContainText('kwijtgescholden');
});

test('onduidelijke bedragen geven een melding, gangbare niet', async ({ page }) => {
  await open(page);
  await kies(page, 'inkomenbekend', 'nee');
  await page.fill('#schuld', '30000');
  const verwacht = await page.locator('#hoofd').innerText();
  for (const t of ['30,000', '€ 30.000,-', '30.000']) {
    await page.fill('#schuld', t);
    await expect(page.locator('#hoofd')).toHaveText(verwacht);
  }
  for (const t of ['30.0000', 'abc', '0,01', '500001']) {
    await page.fill('#schuld', t);
    await expect(page.locator('#schuld-fout')).toContainText('Vul een bedrag in');
    await expect(page.locator('#resultaat')).toBeHidden();
  }
});

test('elke situatie geeft een uitkomst, ook met de simulatie open', async ({ page }) => {
  const fouten = await open(page);
  await page.fill('#schuld', '30000');
  await page.fill('#inkomen', '45000');
  await page.locator('#onzeker summary').click();
  for (const s of ['maand', 'eenmalig', 'doel', 'sparen']) {
    await kies(page, 'situatie', s);
    if (s === 'sparen') await page.fill('#permaand', '100');
    await expect(page.locator('#hoofd')).toContainText('€');
    await expect(page.locator('#grafiek svg path.lijn')).toHaveCount(2);
    await expect(page.locator('#sim-tekst')).toContainText('simulaties');
    await expect(page.locator('#varianten-rijen tr[aria-current=true]')).toHaveCount(1);
  }
  expect(fouten).toEqual([]);
});

test('de site past op een smal scherm', async ({ page }) => {
  await open(page);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.fill('#schuld', '500000');
  await kies(page, 'inkomenbekend', 'nee');
  await expect(page.locator('#balk')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});

// De tests hieronder horen bij de gegevens van 2026 en 2027. Pas de datums aan als je regels.js bijwerkt.
test('nieuw jaar, oude vrijstelling: een korte melding bij het inkomen', async ({ page }) => {
  await open(page, '2027-01-15T12:00:00');
  await expect(page.locator('#vrijstelling-let')).toContainText('2026');
  await expect(page.locator('#verouderd')).toBeHidden();
});

test('zonder nieuwe rente waarschuwt de site bovenaan', async ({ page }) => {
  await open(page, '2028-02-01T12:00:00');
  await expect(page.locator('#verouderd')).toContainText('verouderd');
});
