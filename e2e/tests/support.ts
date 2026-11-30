import { BrowserContext, Page, expect, test as base } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { HarnessConfig, HarnessEvent } from '../harness/harness.component';

export const HARNESS_URL = 'http://localhost:4300/';
export const DEMO_URL = 'http://localhost:4200/';
export const FIXTURES_DIR = join(__dirname, '..', 'fixtures');
export const MULTIPAGE = 'fixtures/multipage.pdf';
export const PROTECTED = 'fixtures/protected.pdf';
/** Letter width in CSS px at scale 1 (612pt * 96/72). */
export const PAGE_WIDTH_PX = 816;
export const PAGE_HEIGHT_PX = 1056;

const PDFJS_DIR = join(__dirname, '..', '..', 'node_modules', 'pdfjs-dist');

/**
 * The component loads the pdf.js worker, cmaps and images from public CDNs.
 * Serve them from the installed pdfjs-dist instead, so the suite runs offline
 * and always pairs the worker with the installed API version. Every other
 * external request (demo iframes, fonts) is aborted.
 */
async function routeExternal(context: BrowserContext): Promise<void> {
  await context.route(
    (url) => !['localhost', '127.0.0.1'].includes(url.hostname),
    (route) => route.abort(),
  );
  await context.route(
    /^https:\/\/(cdn\.jsdelivr\.net\/npm|unpkg\.com)\/pdfjs-dist@[^/]+\/(.+)$/,
    (route) => {
      const path = new URL(route.request().url()).pathname.replace(
        /^\/(npm\/)?pdfjs-dist@[^/]+\//,
        '',
      );
      const file = join(PDFJS_DIR, path);
      if (!existsSync(file)) {
        return route.fulfill({ status: 404 });
      }
      return route.fulfill({
        body: readFileSync(file),
        headers: {
          'access-control-allow-origin': '*',
          'content-type': file.endsWith('js')
            ? 'text/javascript'
            : 'application/octet-stream',
        },
      });
    },
  );
}

export const test = base.extend<{ harness: Harness }>({
  context: async ({ context }, use) => {
    await routeExternal(context);
    await use(context);
  },
  harness: async ({ page }, use) => {
    await use(new Harness(page));
  },
});

export { expect };

export interface PageBox {
  n: number;
  width: number;
  height: number;
  offsetTop: number;
}

export interface ViewerState {
  zoom: number;
  scale: number;
  currentPage: number;
  scrollTop: number;
  scrollLeft: number;
  scrollWidth: number;
  scrollHeight: number;
  clientWidth: number;
  clientHeight: number;
  pages: PageBox[];
}

export class Harness {
  constructor(readonly page: Page) {}

  readonly container = () => this.page.locator('#viewer .ng2-pdf-viewer-container');

  async open(cfg: Partial<HarnessConfig> = {}): Promise<void> {
    const query = encodeURIComponent(JSON.stringify(cfg));
    await this.page.goto(`${HARNESS_URL}?cfg=${query}`);
    await this.page.waitForFunction(() => !!(window as any).harness);
  }

  /** Opens the harness with a document and waits until it is laid out and rendered. */
  async load(cfg: Partial<HarnessConfig> = {}): Promise<void> {
    await this.open({ src: MULTIPAGE, ...cfg });
    await this.waitForEvent('after-load-complete');
    await this.waitForEvent('zoomChange');
    await this.waitForEvent('page-rendered');
    await this.settle();
  }

  set(patch: Partial<HarnessConfig>): Promise<void> {
    // the PDFSource type in HarnessConfig is too deep for evaluate()'s serialisation types
    const plain = patch as Record<string, unknown>;
    return this.page.evaluate((p) => (window as any).harness.set(p), plain);
  }

  config(): Promise<HarnessConfig> {
    return this.page.evaluate(() => {
      const { src, ...rest } = (window as any).harness.config;
      return { ...rest, src: typeof src === 'string' ? src : null };
    });
  }

  events(type?: string): Promise<HarnessEvent[]> {
    return this.page.evaluate(
      (t) =>
        ((window as any).harness.events as HarnessEvent[]).filter(
          (e) => !t || e.type === t,
        ),
      type,
    );
  }

  clearEvents(): Promise<void> {
    return this.page.evaluate(() => {
      (window as any).harness.events = [];
    });
  }

  async waitForEvent(
    type: string,
    count = 1,
    timeout = 15_000,
  ): Promise<HarnessEvent[]> {
    await expect
      .poll(async () => (await this.events(type)).length, { timeout })
      .toBeGreaterThanOrEqual(count);
    return this.events(type);
  }

  /**
   * Runs `action` and waits for the debounced re-layout it causes: the next
   * zoomChange (emitted by every updateSize) and the renders after it.
   */
  async relayout(action: () => Promise<unknown>): Promise<void> {
    const before = (await this.events('zoomChange')).length;
    await action();
    await this.waitForEvent('zoomChange', before + 1);
    await this.settle();
  }

  /** Waits until no viewer output has fired for `quietMs` (debounce + render done). */
  async settle(quietMs = 400): Promise<void> {
    await this.page.waitForFunction(
      (quiet) => {
        const events = (window as any).harness.events as HarnessEvent[];
        const last = events.length ? events[events.length - 1].t : 0;
        return performance.now() - last > quiet;
      },
      quietMs,
      { polling: 50, timeout: 15_000 },
    );
    // restoreScrollPosition runs in the next animation frame
    await this.page.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
    );
  }

  state(): Promise<ViewerState> {
    return this.page.evaluate(() => {
      const viewer = (window as any).harness.viewer;
      const c = document.querySelector(
        '#viewer .ng2-pdf-viewer-container',
      ) as HTMLElement;
      const pages = Array.from(
        c.querySelectorAll<HTMLElement>('.page[data-page-number]'),
      ).map((p) => {
        const r = p.getBoundingClientRect();
        return {
          n: Number(p.dataset['pageNumber']),
          width: r.width,
          height: r.height,
          offsetTop: p.offsetTop,
        };
      });
      return {
        zoom: viewer.zoom,
        scale: viewer.pdfViewer.currentScale,
        currentPage: viewer.pdfViewer.currentPageNumber,
        scrollTop: c.scrollTop,
        scrollLeft: c.scrollLeft,
        scrollWidth: c.scrollWidth,
        scrollHeight: c.scrollHeight,
        clientWidth: c.clientWidth,
        clientHeight: c.clientHeight,
        pages,
      };
    });
  }

  /** Viewport centre as a fraction of the scrollable content. */
  async centerRatio(): Promise<{ x: number; y: number }> {
    const s = await this.state();
    return {
      x: (s.scrollLeft + s.clientWidth / 2) / s.scrollWidth,
      y: (s.scrollTop + s.clientHeight / 2) / s.scrollHeight,
    };
  }

  scrollTo(left: number, top: number): Promise<void> {
    return this.container().evaluate(
      (el, [l, t]) => {
        el.scrollLeft = l;
        el.scrollTop = t;
      },
      [left, top],
    );
  }

  async containerCenter(): Promise<{ x: number; y: number }> {
    const box = (await this.container().boundingBox())!;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }

  async ctrlWheel(deltaY: number, times = 1): Promise<void> {
    const { x, y } = await this.containerCenter();
    await this.page.mouse.move(x, y);
    await this.page.keyboard.down('Control');
    for (let i = 0; i < times; i++) {
      await this.page.mouse.wheel(0, deltaY);
    }
    await this.page.keyboard.up('Control');
  }
}
