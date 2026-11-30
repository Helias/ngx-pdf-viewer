# Contribute

1. Clone the project
```
git clone https://github.com/Helias/ngx-pdf-viewer.git
```

2. Install dependencies
```
npm install
```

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
npm run lint
npm run test:ci
npm run packagr
npx playwright install chromium   # first time only
npm run e2e
```
The e2e suite drives the viewer through a test-only page in `e2e/harness/` and the demo app, using the PDFs in `e2e/fixtures/` (regenerate them with `npm run e2e:fixtures`).

7. Create pull request

# License

By contributing, you agree that your contributions will be licensed under its MIT License.
