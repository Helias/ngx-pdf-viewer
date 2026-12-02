import { Component, signal, viewChild } from '@angular/core';

import { PdfViewerComponent } from '../../src/app/pdf-viewer/pdf-viewer.component';
import {
  PDFDocumentProxy,
  PDFProgressData,
  PDFSource,
  ZoomScale,
} from '../../src/app/pdf-viewer/typings';
import { TestIds } from '../test-ids';

/**
 * Test-only host for the Playwright suite. Every viewer input is driven by
 * `config`, which starts from the `?cfg=<json>` query parameter (inputs read
 * only at init, like isWheelZoom, must be set there) and can be patched at
 * runtime through `window.harness.set()`. Outputs are recorded in
 * `window.harness.events`.
 */
export interface HarnessConfig {
  src: string | Uint8Array | PDFSource | null;
  page: number;
  zoom: number;
  zoomScale: ZoomScale;
  originalSize: boolean;
  showAll: boolean;
  fitToPage: boolean;
  stickToPage: boolean;
  renderText: boolean;
  renderTextMode: number;
  rotation: number;
  externalLinkTarget: string;
  autoresize: boolean;
  showBorders: boolean;
  isWheelZoom: boolean;
  isWheelCtrlZoom: boolean;
  isOptimizeZoom: boolean;
  minZoom: number;
  maxZoom: number;
  enablePan: boolean;
  width: string;
  height: string;
  /** Starts the viewer with display: none, to be shown from outside Angular. */
  hidden: boolean;
}

export interface HarnessEvent {
  type: string;
  value: unknown;
  t: number;
}

// Must match the component's own defaults: a bound `undefined` would override them.
const DEFAULTS: HarnessConfig = {
  src: null,
  page: 1,
  zoom: 1,
  zoomScale: 'page-width',
  originalSize: true,
  showAll: true,
  fitToPage: false,
  stickToPage: false,
  renderText: true,
  renderTextMode: 1,
  rotation: 0,
  externalLinkTarget: 'blank',
  autoresize: true,
  showBorders: false,
  isWheelZoom: true,
  isWheelCtrlZoom: true,
  isOptimizeZoom: true,
  minZoom: 0,
  maxZoom: 0,
  enablePan: false,
  width: '800px',
  height: '600px',
  hidden: false,
};

function readConfig(): HarnessConfig {
  const raw = new URLSearchParams(location.search).get('cfg');
  return { ...DEFAULTS, ...(raw ? JSON.parse(raw) : {}) };
}

@Component({
  selector: 'harness-root',
  imports: [PdfViewerComponent],
  template: `
    @if (mounted()) {
      @let config = cfg();
      <pdf-viewer
        [attr.data-testid]="ids.viewer"
        [style.width]="config.width"
        [style.height]="config.height"
        [style.display]="config.hidden ? 'none' : null"
        [src]="$any(config.src)"
        [page]="config.page"
        [zoom]="config.zoom"
        [zoom-scale]="config.zoomScale"
        [original-size]="config.originalSize"
        [show-all]="config.showAll"
        [fit-to-page]="config.fitToPage"
        [stick-to-page]="config.stickToPage"
        [render-text]="config.renderText"
        [render-text-mode]="$any(config.renderTextMode)"
        [rotation]="config.rotation"
        [external-link-target]="config.externalLinkTarget"
        [autoresize]="config.autoresize"
        [show-borders]="config.showBorders"
        [isWheelZoom]="config.isWheelZoom"
        [isWheelCtrlZoom]="config.isWheelCtrlZoom"
        [isOptimizeZoom]="config.isOptimizeZoom"
        [minZoom]="config.minZoom"
        [maxZoom]="config.maxZoom"
        [enablePan]="config.enablePan"
        (after-load-complete)="record('after-load-complete', $event)"
        (page-rendered)="record('page-rendered', $event)"
        (pages-initialized)="record('pages-initialized', $event)"
        (text-layer-rendered)="record('text-layer-rendered', $event)"
        (error)="record('error', $event)"
        (on-progress)="record('on-progress', $event)"
        (pageChange)="set({ page: $event }); record('pageChange', $event)"
        (zoomChange)="set({ zoom: $event }); record('zoomChange', $event)"
      ></pdf-viewer>
    }
  `,
})
export class HarnessComponent {
  private readonly viewerRef = viewChild(PdfViewerComponent);
  protected readonly ids = TestIds.harness;
  protected readonly cfg = signal(readConfig());
  protected readonly mounted = signal(true);

  events: HarnessEvent[] = [];
  pdf?: PDFDocumentProxy;

  constructor() {
    (window as any).harness = this;
  }

  get viewer(): PdfViewerComponent | undefined {
    return this.viewerRef();
  }

  get config(): HarnessConfig {
    return this.cfg();
  }

  set(patch: Partial<HarnessConfig>): void {
    this.cfg.update((config) => ({ ...config, ...patch }));
  }

  async loadBytes(url: string): Promise<void> {
    const bytes = new Uint8Array(await (await fetch(url)).arrayBuffer());
    this.set({ src: bytes });
  }

  find(query: string, again = false): void {
    this.viewer!.eventBus.dispatch('find', {
      type: again ? 'again' : '',
      query,
      highlightAll: true,
      caseSensitive: false,
      phraseSearch: true,
    });
  }

  async outline(): Promise<{ title: string; dest: unknown; items: unknown[] }[]> {
    return (await this.pdf!.getOutline()) as any;
  }

  goToOutlineItem(path: number[]): Promise<void> {
    return this.outline().then((items: any[]) => {
      let item: any = { items };
      for (const i of path) item = item.items[i];
      this.viewer!.pdfLinkService.goToDestination(item.dest);
    });
  }

  unmount(): void {
    this.mounted.set(false);
  }

  record(type: string, event: any): void {
    let value: unknown = event;
    switch (type) {
      case 'after-load-complete':
        this.pdf = event as PDFDocumentProxy;
        value = { numPages: this.pdf.numPages };
        break;
      case 'page-rendered':
      case 'text-layer-rendered':
        value = { pageNumber: event.pageNumber };
        break;
      case 'pages-initialized':
        value = null;
        break;
      case 'error':
        value = { name: event?.name, message: event?.message };
        break;
      case 'on-progress': {
        const p = event as PDFProgressData;
        value = { loaded: p.loaded, total: p.total };
        break;
      }
    }
    this.events.push({ type, value, t: performance.now() });
  }
}
