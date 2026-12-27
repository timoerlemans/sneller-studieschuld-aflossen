# Sneller studieschuld aflossen

Statische website waarop je uitrekent wat extra aflossen op je studieschuld bij DUO oplevert. Je vult je schuld, aflosregeling, looptijd en eventueel je inkomen in en kiest een situatie:

- elke maand extra aflossen;
- één keer extra aflossen;
- klaar zijn in een jaar dat je kiest;
- aflossen vergelijken met sparen.

Er is geen backend. De site bewaart en verstuurt niets.

Deze site is niet van DUO en geeft geen financieel advies.

## Lokaal draaien

Er is geen buildstap en er zijn geen dependencies. Serveer de map `site`, want JavaScript-modules werken niet via `file://`:

```sh
python3 -m http.server --directory site 8000
```

Open daarna http://localhost:8000. De tests draaien met `npm test` (Node 22 of nieuwer).

## Opbouw

| Bestand | Inhoud |
|---|---|
| `site/js/regels.js` | Regelingen en rentetarieven van DUO |
| `site/js/model.js` | Rekenkern, zonder DOM |
| `site/js/simulatie.js` | Simulatie van toekomstige rentes |
| `site/js/grafiek.js` | SVG-grafieken |
| `site/js/app.js` | Formulier en uitkomst |

## Elk jaar bijwerken

DUO maakt in het najaar de rente voor het volgende jaar bekend. Voeg die toe aan `RENTE` in `site/js/regels.js`, controleer daar ook de minimumbedragen en de vrijstellingen in `DRAAGKRACHT` en pas `GECONTROLEERD` aan. De site gebruikt het nieuwste tarief vanzelf als verwachte rente.

## Publiceren

`.github/workflows/pages.yml` test en publiceert de site bij elke push naar `main`. Zet daarvoor eenmalig in GitHub onder Settings → Pages de bron op "GitHub Actions".

## Licentie

[MIT](LICENSE)
