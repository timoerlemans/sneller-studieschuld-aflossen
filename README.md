# Sneller studieschuld aflossen

Statische website waarop je uitrekent wat extra aflossen op je studieschuld bij DUO oplevert. Je vult je schuld, aflosregeling, looptijd en inkomen in en kiest een situatie:

- elke maand extra aflossen;
- één keer extra aflossen;
- klaar zijn in een jaar dat je kiest;
- aflossen vergelijken met sparen.

Er is geen backend. De site bewaart en verstuurt niets.

Deze site is niet van DUO en geeft geen financieel advies.

## Lokaal draaien

Er is geen buildstap en de site zelf heeft geen dependencies. Serveer de map `site`, want JavaScript-modules werken niet via `file://`:

```sh
python3 -m http.server --directory site 8000
```

Open daarna http://localhost:8000.

De tests van het rekenwerk draaien met `npm test` (Node 22 of nieuwer). Het formulier test je in Chromium, Firefox en WebKit, de browsermotor van Safari:

```sh
npm ci
npx playwright install
npm run test:browser
```

Beide draaien ook bij elke pull request.

## Opbouw

| Bestand | Inhoud |
|---|---|
| `site/js/regels.js` | Regelingen en rentetarieven van DUO |
| `site/js/lezen.js` | Leest ingetypte bedragen en percentages |
| `site/js/model.js` | Rekenkern, zonder DOM |
| `site/js/simulatie.js` | Simulatie van toekomstige rentes |
| `site/js/grafiek.js` | SVG-grafieken |
| `site/js/app.js` | Formulier en uitkomst |

## Elk jaar bijwerken

DUO maakt in het najaar de rente voor het volgende jaar bekend. Voeg die toe aan `RENTE` in `site/js/regels.js`, controleer daar ook de minimumbedragen en de vrijstellingen in `DRAAGKRACHT` (met `DRAAGKRACHT_JAAR`) en pas `GECONTROLEERD` aan. Verschuif daarna de datums in de laatste twee tests van `browsertest/formulier.spec.js`. Ontbreekt de rente voor het lopende jaar, dan toont de site zelf bovenaan een waarschuwing. De site gebruikt het nieuwste tarief vanzelf als verwachte rente.

## Publiceren

`.github/workflows/pages.yml` test en publiceert de site bij elke push naar `main`. Zet daarvoor eenmalig in GitHub onder Settings → Pages de bron op "GitHub Actions".

## Licentie

[MIT](LICENSE)
