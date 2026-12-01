# Agent instructions

## Angular version floor

Library code (everything `public_api.ts` reaches through its imports, now `src/app/pdf-viewer/` and `src/app/utils/`, specs excluded) may use only Angular APIs and template syntax available in the `@angular/core` peer floor in `package.json`, currently 17.3. This overrides the Angular skills' preference for newer APIs (`linkedSignal`, `resource`, `@let`, …). CI tests only the installed Angular, so it won't catch a violation: check when an API landed in the [Angular changelog](https://github.com/angular/angular/blob/main/CHANGELOG.md).

The demo app, unit tests and `e2e/` may use anything the installed Angular supports.
