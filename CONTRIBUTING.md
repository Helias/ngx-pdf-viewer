# Contribute

1. Clone the project
```
git clone https://github.com/Helias/ngx-pdf-viewer.git
```

2. Install dependencies (Node.js ^22.22.3, ^24.15.0 or >=26, as required by Angular 22; CI uses Node 24)
```
npm install
```
Dependencies are pinned to exact versions, and `.npmrc` sets `save-exact=true` so `npm install <pkg>` keeps it that way.

3. Run the project
```
npm start
```

4. then open in browser
```
http://localhost:4200/
```

5. Make changes under `src/`.
- Use [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/) when writing commit messages

6. Run the checks that CI runs
```
npx playwright install chromium   # first time only
npm run lint
npm test
npm run packagr
npm run e2e
```
Unit tests (`src/**/*.spec.ts`) run with [Vitest](https://vitest.dev/) through Angular's `@angular/build:unit-test` builder, in headless Chromium via Playwright. `npm run test:w` keeps them running in watch mode.

The e2e suite uses [playwright-bdd](https://github.com/vitalets/playwright-bdd). Scenarios are written in Gherkin in `e2e/features/*.feature` and their steps are defined in `e2e/steps/` (shared fixtures are in `e2e/steps/fixtures.ts`). Steps write no selectors: they go through the page objects in `e2e/pages/`, which find the demo and harness elements by the `data-testid` values in `e2e/test-ids.ts`, and the DOM that pdf.js generates through `PdfViewerElement`. `npm run e2e` first runs `bddgen`, which turns the feature files into Playwright tests in `.features-gen/` (not committed), then runs them with `playwright test`. To run some scenarios only, generate and then filter, for example `npx bddgen && npx playwright test -g "pinch"`.

The scenarios drive the viewer through a test-only page in `e2e/harness/` and the demo app, using the PDFs in `e2e/fixtures/` (regenerate them with `npm run e2e:fixtures`). Tag a scenario `@fail` to mark it as an expected failure (a known bug), and `@touch` to run it in a touch-enabled browser context.

The suite serves the harness on port 4300 and the demo on 4200, and reuses a server already running there outside CI. If another app holds one of those ports, pick free ones with `HARNESS_PORT` and `DEMO_PORT`, for example `DEMO_PORT=4250 HARNESS_PORT=4350 npm run e2e`.

7. Create pull request

# License

By contributing, you agree that your contributions will be licensed under its MIT License.
