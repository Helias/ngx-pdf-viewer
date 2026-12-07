# ngx-pdf-viewer

[![npm version](https://img.shields.io/npm/v/@helias32/ngx-pdf-viewer.svg?style=flat)](https://www.npmjs.com/package/@helias32/ngx-pdf-viewer)
[![license](https://img.shields.io/npm/l/@helias32/ngx-pdf-viewer.svg?style=flat)](LICENSE.md)

PDF viewer component for Angular, built on [pdf.js](https://github.com/mozilla/pdf.js).

ngx-pdf-viewer is a maintained continuation of [ng2-pdf-viewer](https://github.com/VadimDez/ng2-pdf-viewer) by [Vadym Yatsyuk](https://github.com/VadimDez). It keeps the same module, component, `pdf-viewer` selector, inputs and outputs, so existing ng2-pdf-viewer templates keep working after switching the package name (see [Migrating from ng2-pdf-viewer](#migrating-from-ng2-pdf-viewer) for what changes). On top of ng2-pdf-viewer 10.4.0 it adds pinch-to-zoom on touch screens, mouse-wheel zoom, click-and-drag panning, zoom limits and the `disableStream` / `disableRange` loading options.

## Overview

- [Install](#install)
- [Angular compatibility](#angular-compatibility)
- [Migrating from ng2-pdf-viewer](#migrating-from-ng2-pdf-viewer)
- [Usage](#usage)
- [Zoom and pan](#zoom-and-pan)
- [Options](#options)
- [Render local PDF file](#render-local-pdf-file)
- [Set custom path to the worker](#set-custom-path-to-the-worker)
- [Running offline / intranet](#running-offline--intranet)
- [Search in the PDF](#search-in-the-pdf)
- [Contribute](#contribute)
- [License](#license)

## Install

```
npm install @helias32/ngx-pdf-viewer
```

The package ships partial Ivy compiled bundles built with Angular 22 and pdf.js (`pdfjs-dist`) 6.5.438. It works with Angular 17.3 or later, see [Angular compatibility](#angular-compatibility).

pdf.js 6 needs Chrome 125+ or Safari 18+. Version 1.x of this package (pdf.js 4.8) is the one to use for older browsers.

See the [changelog](CHANGELOG.md) when upgrading from 1.x or 2.x.

## Angular compatibility

| ngx-pdf-viewer | Angular                       | pdf.js (`pdfjs-dist`) | TypeScript without `skipLibCheck` |
| -------------- | ----------------------------- | --------------------- | --------------------------------- |
| 3.x            | 17.3 or newer (built with 22) | 6.5.438               | 5.9 or newer                      |
| 2.x            | 16 or newer (built with 22)   | 6.5.438               | 5.9 or newer                      |
| 1.x            | 16 or newer (built with 16)   | 4.8.69                | 5.6 or newer                      |

The packages are partial Ivy compiled: your app's Angular compiler links them at build time, so they also work on Angular versions newer than the one they were built with. Angular 15 and older can't compile them.

The last column is the TypeScript version the pdf.js type definitions need. On an older TypeScript, set `"skipLibCheck": true` in your `tsconfig.json`. With 2.x and 3.x that is Angular 20.1 and older, or Angular 20.2 on TypeScript 5.8. With 1.x it is Angular 18 and older, or Angular 19 on TypeScript 5.5. Recent `ng new` projects already set it.

For Angular 15 and older, stay on the original [ng2-pdf-viewer](https://github.com/VadimDez/ng2-pdf-viewer): its 9.x releases were built with Angular 13.

## Migrating from ng2-pdf-viewer

1. Replace the dependency in `package.json`:

   ```
   npm uninstall ng2-pdf-viewer
   npm install @helias32/ngx-pdf-viewer
   ```

2. Update the import paths:

   ```diff
   - import { PdfViewerModule } from 'ng2-pdf-viewer';
   + import { PdfViewerModule } from '@helias32/ngx-pdf-viewer';
   ```

Your templates keep working: the inputs and outputs have the same names as in ng2-pdf-viewer 10.4.0. One difference you can see from a template is that `(pageChange)` no longer fires for a page that `[page]` already holds. This package needs Angular 17.3 or later, and code that uses the component instance directly, for example to set or read inputs or to use the outputs as RxJS observables, has to change. The [changelog](CHANGELOG.md) lists all breaking changes from 2.0.0 on. `PdfViewerModule` still works but is deprecated, so when you can, import `PdfViewerComponent` instead (see [Usage](#usage)). Note that mouse-wheel zoom with `Ctrl` is enabled by default; set `[isWheelZoom]="false"` to turn it off.

## Usage

`PdfViewerComponent` is standalone. Add it to your component's `imports` (on Angular 18 and older, also set `standalone: true` on your component):

```typescript
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { PdfViewerComponent } from '@helias32/ngx-pdf-viewer';

@Component({
  selector: 'example-app',
  imports: [PdfViewerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: ` <pdf-viewer [src]="pdfSrc" [render-text]="true" [original-size]="false" style="width: 400px; height: 500px"></pdf-viewer> `,
})
export class AppComponent {
  pdfSrc = 'https://vadimdez.github.io/ng2-pdf-viewer/assets/pdf-test.pdf';
}
```

The component uses `OnPush` change detection and works with or without zone.js. A viewer that starts hidden, for example in an inactive tab, loads once it is shown.

`PdfViewerModule` still works in NgModule-based apps, but it is deprecated and will be removed in a future major version:

```typescript
import { NgModule } from '@angular/core';
import { PdfViewerModule } from '@helias32/ngx-pdf-viewer';

@NgModule({
  imports: [PdfViewerModule],
  // ...
})
export class FeatureModule {}
```

## Zoom and pan

Users can zoom with a pinch gesture on touch screens and with the mouse wheel (holding `Ctrl` by default). `[(zoom)]` is two-way bound, so the current zoom level stays in sync with your component.

Wheel and pinch zoom keep the point under the cursor, or between the fingers, where it is. The pages resize as soon as the gesture starts, stretched until they are rendered again at the new size. While the gesture goes on, `(zoomChange)` fires about every 150 ms and a new render starts, which finishes when the wheel or the fingers pause long enough. When the gesture ends, the pages are rendered at the final zoom and `(zoomChange)` fires once more. Each 100 px of wheel delta (one notch of a usual mouse wheel) zooms by 10%. A trackpad pinch, which browsers send as `Ctrl`+wheel events with small deltas and no `Ctrl` key pressed, zooms as fast as the browser's own pinch zoom.

```html
<pdf-viewer [src]="pdfSrc" [(zoom)]="zoom" [minZoom]="0.5" [maxZoom]="5" [isWheelZoom]="true" [isWheelCtrlZoom]="true" [enablePan]="true" style="display: block; height: 100vh"></pdf-viewer>
```

```typescript
export class AppComponent {
  pdfSrc = 'https://vadimdez.github.io/ng2-pdf-viewer/assets/pdf-test.pdf';
  zoom = 1;
}
```

| Input / output      | Default | Description                                                                             |
| ------------------- | ------- | --------------------------------------------------------------------------------------- |
| `[(zoom)]`          | `1`     | Zoom level, two-way bindable. `(zoomChange)` fires when the user zooms.                 |
| `[minZoom]`         | `0`     | Lowest zoom level. `0` means no limit.                                                  |
| `[maxZoom]`         | `0`     | Highest zoom level. `0` means no limit.                                                 |
| `[isWheelZoom]`     | `true`  | Zoom with the mouse wheel.                                                              |
| `[isWheelCtrlZoom]` | `true`  | Require `Ctrl` for mouse-wheel zoom. With `false` the wheel zooms instead of scrolling. |
| `[isOptimizeZoom]`  | `true`  | Keep the viewport centre in place when `[zoom]` changes.                                |
| `[enablePan]`       | `false` | Click and drag to move around the document.                                             |

Pinch-to-zoom is always active on touch screens.

## Options

The options are signal inputs and outputs. To set an input from code, call `componentRef.setInput()` with its template name, for example `setInput('page', 2)`.

- [[src]](#src)
- [[(page)]](#page)
- [[stick-to-page]](#stick-to-page)
- [[external-link-target]](#external-link-target)
- [[render-text]](#render-text)
- [[render-text-mode]](#render-text-mode)
- [[rotation]](#rotation)
- [[(zoom)]](#zoom)
- [[zoom-scale]](#zoom-scale)
- [[minZoom]](#minzoom)
- [[maxZoom]](#maxzoom)
- [[isOptimizeZoom]](#isoptimizezoom)
- [[isWheelZoom]](#iswheelzoom)
- [[isWheelCtrlZoom]](#iswheelctrlzoom)
- [[enablePan]](#enablepan)
- [[original-size]](#original-size)
- [[fit-to-page]](#fit-to-page)
- [[show-all]](#show-all)
- [[autoresize]](#autoresize)
- [[c-maps-url]](#c-maps-url)
- [[image-resources-path]](#image-resources-path)
- [[show-borders]](#show-borders)
- [[disableStream]](#disablestream)
- [[disableRange]](#disableRange)
- [(after-load-complete)](#after-load-complete)
- [(page-rendered)](#page-rendered)
- [(text-layer-rendered)](#text-layer-rendered)
- [(error)](#error)
- [(on-progress)](#on-progress)

#### [src]

| Property | Type                         | Required |
| -------- | ---------------------------- | -------- |
| [src]    | _string, object, UInt8Array_ | Required |

Pass pdf location

```
[src]="'https://vadimdez.github.io/ng2-pdf-viewer/assets/pdf-test.pdf'"
```

For more control you can pass options object to `[src]`. [See other attributes for the object here](https://github.com/mozilla/pdf.js/blob/master/src/display/api.js#L130-L222).

Options object for loading protected PDF would be:

```js
{
 url: 'https://vadimdez.github.io/ng2-pdf-viewer/assets/pdf-test.pdf',
 withCredentials: true
}
```

#### [page]

| Property           | Type     | Required                                                                |
| ------------------ | -------- | ----------------------------------------------------------------------- |
| [page] or [(page)] | _number_ | _Required_ with [show-all]="false" or _Optional_ with [show-all]="true" |

Page number

```
[page]="1"
```

supports two way data binding as well

```
[(page)]="pageVariable"
```

If you want that the `two way data binding` actually updates your `page` variable on page change/scroll - you have to be sure that you define the height of the container, for example:

```css
pdf-viewer {
  height: 100vh;
}
```

#### [stick-to-page]

| Property        | Type      | Required   |
| --------------- | --------- | ---------- |
| [stick-to-page] | _boolean_ | _Optional_ |

Sticks view to the page. Works in combination with `[show-all]="true"` and `page`.

```
[stick-to-page]="true"
```

#### [render-text]

| Property      | Type      | Required   |
| ------------- | --------- | ---------- |
| [render-text] | _boolean_ | _Optional_ |

Enable text rendering, allows to select text

```
[render-text]="true"
```

#### [render-text-mode]

| Property           | Type             | Required   |
| ------------------ | ---------------- | ---------- |
| [render-text-mode] | _RenderTextMode_ | _Optional_ |

Used in combination with `[render-text]="true"`

Controls if the text layer is enabled, and the selection mode that is used.

`0 = RenderTextMode.DISABLED` - disable the text selection layer

`1 = RenderTextMode.ENABLED` - enables the text selection layer

`2 = RenderTextMode.ENHANCED` - enables enhanced text selection

```
[render-text-mode]="1"
```

#### [external-link-target]

| Property               | Type     | Required   |
| ---------------------- | -------- | ---------- |
| [external-link-target] | _string_ | _Optional_ |

Used in combination with `[render-text]="true"`

Link target

- `blank`
- `none`
- `self`
- `parent`
- `top`

```
[external-link-target]="'blank'"
```

#### [rotation]

| Property   | Type     | Required   |
| ---------- | -------- | ---------- |
| [rotation] | _number_ | _Optional_ |

Rotate PDF

_Allowed step is 90 degree, ex. 0, 90, 180_

```
[rotation]="90"
```

#### [zoom]

| Property | Type     | Required   |
| -------- | -------- | ---------- |
| [zoom]   | _number_ | _Optional_ |

Zoom pdf, it supports two-way bindings.

```
[(zoom)]="0.5"
```

#### [zoom-scale]

| Property     | Type                                      | Required   |
| ------------ | ----------------------------------------- | ---------- |
| [zoom-scale] | _'page-width'\|'page-fit'\|'page-height'_ | _Optional_ |

Defines how the Zoom scale is computed when `[original-size]="false"`, by default set to 'page-width'.

- _'page-width'_ with zoom of 1 will display a page width that take all the possible horizontal space in the container

- _'page-height'_ with zoom of 1 will display a page height that take all the possible vertical space in the container

- _'page-fit'_ with zoom of 1 will display a page that will be scaled to either width or height to fit completely in the container

```
[zoom-scale]="'page-width'"
```

#### [original-size]

| Property        | Type      | Required   |
| --------------- | --------- | ---------- |
| [original-size] | _boolean_ | _Optional_ |

- if set to _true_ - size will be as same as original document
- if set to _false_ - size will be as same as container block

```
[original-size]="true"
```

#### [fit-to-page]

| Property      | Type      | Required   |
| ------------- | --------- | ---------- |
| [fit-to-page] | _boolean_ | _Optional_ |

Works in combination with `[original-size]="true"`. You can show your document in original size, and make sure that it's not bigger then container block.

```
[fit-to-page]="false"
```

#### [show-all]

| Property   | Type      | Required   |
| ---------- | --------- | ---------- |
| [show-all] | _boolean_ | _Optional_ |

Show single or all pages altogether

```
[show-all]="true"
```

#### [autoresize]

| Property     | Type      | Required   |
| ------------ | --------- | ---------- |
| [autoresize] | _boolean_ | _Optional_ |

Turn on or off auto resize.

**!Important** To make `[autoresize]` work - make sure that `[original-size]="false"` and `pdf-viewer` tag has `max-width` or `display` are set.

```
[autoresize]="true"
```

---

#### [minZoom]

| Property  | Type     | Required |
| --------- | -------- | -------- |
| `minZoom` | _number_ | Optional |

**Default**: `0`, that means no min value.

Define a min value for the zoom.

**Example:**

```html
[minZoom]="0.1"
```

---

#### [maxZoom]

| Property  | Type     | Required |
| --------- | -------- | -------- |
| `maxZoom` | _number_ | Optional |

**Default**: `0`, that means no max value.

Define a max value for the zoom.

**Example:**

```html
[maxZoom]="10"
```

---

#### [isOptimizeZoom]

| Property         | Type      | Required |
| ---------------- | --------- | -------- |
| `isOptimizeZoom` | _boolean_ | Optional |

**Default**: `true`

Keeps the centre of the viewport in place when the zoom changes through `[zoom]`, instead of jumping to the top of the page. Wheel and pinch zoom always keep the point under the cursor or between the fingers in place, whatever this option says.

> Note: This option is always enabled if `[isWheelZoom]` is set to `true`.

**Example:**

```html
[isOptimizeZoom]="true"
```

---

#### [isWheelZoom]

| Property      | Type      | Required |
| ------------- | --------- | -------- |
| `isWheelZoom` | _boolean_ | Optional |

**Default**: `true`

Enables zooming with the mouse wheel. You can control whether zooming requires the `Ctrl` key using `[isWheelCtrlZoom]`.

```html
[isWheelZoom]="true"
```

---

#### [isWheelCtrlZoom]

| Property          | Type      | Required |
| ----------------- | --------- | -------- |
| `isWheelCtrlZoom` | _boolean_ | Optional |

**Default**: `true`

Allows zooming with the mouse wheel only when the `Ctrl` key is pressed.
If set to `false`, the mouse wheel will trigger zooming by default (without requiring `Ctrl`), replacing the typical scroll behavior.

```html
[isWheelCtrlZoom]="true"
```

---

#### [enablePan]

| Property    | Type      | Required |
| ----------- | --------- | -------- |
| `enablePan` | _boolean_ | Optional |

**Default**: `false`

When set to true, enables a "hand tool" mode allowing users to click and drag the PDF document to navigate around. The cursor changes to a grabbing hand while panning is active.

```html
[enablePan]="true"
```

---

#### [c-maps-url]

| Property     | Type     | Required |
| ------------ | -------- | -------- |
| [c-maps-url] | _string_ | Optional |

Url for non-latin characters source maps.

```
[c-maps-url]="'assets/cmaps/'"
```

Default url is `https://unpkg.com/pdfjs-dist@<version>/cmaps/`, where `<version>` is the installed pdfjs-dist version.

To serve cmaps on your own you need to copy `node_modules/pdfjs-dist/cmaps` to `assets/cmaps`.

pdf.js also loads wasm decoders for JPEG 2000 and JBIG2 images, from `https://unpkg.com/pdfjs-dist@<version>/wasm/` by default. To serve them yourself, copy `node_modules/pdfjs-dist/wasm` to your assets and pass the url with the document:

```
[src]="{ url: pdfUrl, wasmUrl: 'assets/pdfjs/wasm/' }"
```

---

#### [image-resources-path]

| Property               | Type     | Required |
| ---------------------- | -------- | -------- |
| [image-resources-path] | _string_ | Optional |

Url of the icons pdf.js shows for note and file attachment annotations. It must end with `/`.

```
[image-resources-path]="'assets/pdfjs/images/'"
```

Default url is `https://unpkg.com/pdfjs-dist@<version>/web/images/`, also used when the value is empty. To serve the icons yourself, copy `node_modules/pdfjs-dist/web/images` to `assets/pdfjs/images`. A new value applies the next time a PDF loads.

---

#### [disableStream]

| Property        | Type      | Required |
| --------------- | --------- | -------- |
| `disableStream` | _boolean_ | Optional |

**Default**: `false`

```html
[disableStream]="false"
```

Disables streaming of PDF data. When set to `true`, the entire PDF will be loaded before rendering begins instead of streaming chunks progressively.

This is useful when:

- Loading PDFs from servers that don't properly support streaming
- You want to ensure the complete PDF is loaded before display
- Working with small PDFs where progressive loading isn't necessary

---

#### [disableRange]

| Property       | Type      | Required |
| -------------- | --------- | -------- |
| `disableRange` | _boolean_ | Optional |

**Default**: `false`

```html
[disableRange]="false"
```

Default: false

Disables HTTP range requests for PDF data. When set to true, the entire PDF will be fetched in a single request instead of requesting it in chunks.

---

### [show-borders]

| Property       | Type      | Required |
| -------------- | --------- | -------- |
| [show-borders] | _boolean_ | Optional |

Show page borders

```
[show-borders]="true"
```

#### (after-load-complete)

| Property              | Type       | Required   |
| --------------------- | ---------- | ---------- |
| (after-load-complete) | _callback_ | _Optional_ |

Get PDF information with callback

First define callback function "callBackFn" in your controller,

```typescript
callBackFn(pdf: PDFDocumentProxy) {
   // do anything with "pdf"
}
```

And then use it in your template:

```
(after-load-complete)="callBackFn($event)"
```

#### (page-rendered)

| Property        | Type       | Required   |
| --------------- | ---------- | ---------- |
| (page-rendered) | _callback_ | _Optional_ |

Get event when a page is rendered. Called for every page rendered.

Define callback in your component:

```typescript
pageRendered(e: CustomEvent) {
  console.log('(page-rendered)', e);
}
```

And then bind it to `<pdf-viewer>`:

```angular2html
(page-rendered)="pageRendered($event)"
```

#### (pages-initialized)

| Property            | Type       | Required   |
| ------------------- | ---------- | ---------- |
| (pages-initialized) | _callback_ | _Optional_ |

Get event when the pages are initialized.

Define callback in your component:

```typescript
pageInitialized(e: CustomEvent) {
  console.log('(pages-initialized)', e);
}
```

And then bind it to `<pdf-viewer>`:

```angular2html
(pages-initialized)="pageInitialized($event)"
```

#### (text-layer-rendered)

| Property              | Type       | Required   |
| --------------------- | ---------- | ---------- |
| (text-layer-rendered) | _callback_ | _Optional_ |

Get event when a text layer is rendered.

Define callback in your component:

```typescript
textLayerRendered(e: CustomEvent) {
  console.log('(text-layer-rendered)', e);
}
```

And then bind it to `<pdf-viewer>`:

```angular2html
(text-layer-rendered)="textLayerRendered($event)"
```

#### (error)

| Property | Type       | Required   |
| -------- | ---------- | ---------- |
| (error)  | _callback_ | _Optional_ |

Error handling callback

Define callback in your component's class

```typescript
onError(error: any) {
  // do anything
}
```

Then add it to `pdf-component` in component's template

```html
(error)="onError($event)"
```

#### (on-progress)

| Property      | Type       | Required   |
| ------------- | ---------- | ---------- |
| (on-progress) | _callback_ | _Optional_ |

Loading progress callback - provides progress information `total` and `loaded` bytes. Is called several times during pdf loading phase.

Define callback in your component's class

```typescript
onProgress(progressData: PDFProgressData) {
  // do anything with progress data. For example progress indicator
}
```

Then add it to `pdf-component` in component's template

```html
(on-progress)="onProgress($event)"
```

## Render local PDF file

In your `html` template add `input`:

```html
<input (change)="onFileSelected()" type="file" id="file" />
```

and then add `onFileSelected` method to your component:

```typescript
onFileSelected() {
  let $img: any = document.querySelector('#file');

  if (typeof (FileReader) !== 'undefined') {
    let reader = new FileReader();

    reader.onload = (e: any) => {
      this.pdfSrc = e.target.result;
    };

    reader.readAsArrayBuffer($img.files[0]);
  }
}
```

## Set custom path to the worker

By default the `worker` is loaded from `cdn.jsdelivr.net`, in the same version as the installed `pdfjs-dist`.

To serve it yourself, copy `node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs` to your assets, for example with the `angular.json` entry from [Running offline / intranet](#running-offline--intranet). The worker must be the same version as `pdfjs-dist`, so copy it again whenever you upgrade. Then set the path to the worker:

```typescript
(window as any).pdfWorkerSrc = './assets/pdfjs/pdf.worker.min.mjs';
```

Keep the leading `./`: a bare `assets/...` path breaks when pdf.js falls back to loading the worker with `import()`, and a path starting with `/` points to the domain root, so it fails when the app is served under a sub-path (`--base-href`).

_This should be set before `pdf-viewer` component is rendered._

If you ever have a (super rare) edge case where you run in an environment that multiple
components are somehow loaded within the same web page, sharing the same window,
but using different versions of pdf.worker, support has been added. You can do the
above, except that you can append the specific version of pdfjs required and override the
custom path _just for that version_. This way setting the global window var won't conflict.

```typescript
// Used only by pdfjs-dist 6.5.438
(window as any)['pdfWorkerSrc6.5.438'] = './assets/pdfjs/pdf.worker.min.mjs';
```

## Running offline / intranet

By default the viewer loads these files from a CDN, in the same version as the installed `pdfjs-dist`:

| File                                       | Default url                                                                         | Self-host with                                                                             |
| ------------------------------------------ | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Worker                                     | `https://cdn.jsdelivr.net/npm/pdfjs-dist@<version>/legacy/build/pdf.worker.min.mjs` | `window.pdfWorkerSrc`, see [Set custom path to the worker](#set-custom-path-to-the-worker) |
| CMaps (non-latin text)                     | `https://unpkg.com/pdfjs-dist@<version>/cmaps/`                                     | `[c-maps-url]`, see [[c-maps-url]](#c-maps-url)                                            |
| Wasm decoders (JPEG 2000 and JBIG2 images) | `https://unpkg.com/pdfjs-dist@<version>/wasm/`                                      | `wasmUrl` in the `[src]` object, see [[c-maps-url]](#c-maps-url)                           |
| Annotation icons                           | `https://unpkg.com/pdfjs-dist@<version>/web/images/`                                | `[image-resources-path]`, see [[image-resources-path]](#image-resources-path)              |

To copy them from `node_modules` at build time, add them to the `assets` of your build target in `angular.json`, next to your existing entries:

```json
"assets": [
  { "glob": "pdf.worker.min.mjs", "input": "node_modules/pdfjs-dist/legacy/build", "output": "assets/pdfjs" },
  { "glob": "**/*", "input": "node_modules/pdfjs-dist/cmaps", "output": "assets/cmaps" },
  { "glob": "**/*", "input": "node_modules/pdfjs-dist/wasm", "output": "assets/pdfjs/wasm" },
  { "glob": "**/*", "input": "node_modules/pdfjs-dist/web/images", "output": "assets/pdfjs/images" }
]
```

Then use `(window as any).pdfWorkerSrc = './assets/pdfjs/pdf.worker.min.mjs';`, `[c-maps-url]="'assets/cmaps/'"`, `wasmUrl: 'assets/pdfjs/wasm/'` and `[image-resources-path]="'assets/pdfjs/images/'"`. The files are copied from the installed `pdfjs-dist` on every build, so they always match its version.

## Search in the PDF

Use `eventBus` for the search functionality.

In your component's ts file:

- Add reference to `pdf-viewer` component,
- then when needed execute `search()` like this:

```typescript
@ViewChild(PdfViewerComponent) private pdfComponent: PdfViewerComponent;

search(stringToSearch: string) {
  this.pdfComponent.eventBus.dispatch('find', {
    query: stringToSearch, type: 'again', caseSensitive: false, findPrevious: undefined, highlightAll: true, phraseSearch: true
  });
}
```

## Contribute

[See CONTRIBUTING.md](CONTRIBUTING.md)

## License

[MIT](LICENSE.md). Original work © 2016 [Vadym Yatsyuk](https://github.com/VadimDez) ([ng2-pdf-viewer](https://github.com/VadimDez/ng2-pdf-viewer)); continued by [Stefano Borzì](https://github.com/Helias).
