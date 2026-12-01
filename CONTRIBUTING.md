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

The e2e suite uses [playwright-bdd](https://github.com/vitalets/playwright-bdd). Scenarios are written in Gherkin in `e2e/features/*.feature` and their steps are defined in `e2e/steps/` (shared fixtures and helpers are in `e2e/steps/fixtures.ts`). `npm run e2e` first runs `bddgen`, which turns the feature files into Playwright tests in `.features-gen/` (not committed), then runs them with `playwright test`. To run some scenarios only, generate and then filter, for example `npx bddgen && npx playwright test -g "pinch"`.

The scenarios drive the viewer through a test-only page in `e2e/harness/` and the demo app, using the PDFs in `e2e/fixtures/` (regenerate them with `npm run e2e:fixtures`). Tag a scenario `@fail` to mark it as an expected failure (a known bug), and `@touch` to run it in a touch-enabled browser context.

7. Create pull request

# License

By contributing, you agree that your contributions will be licensed under its MIT License.
