import { BrowserContext, CDPSession, Page, expect } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createBdd, defineParameterType, test as base } from 'playwright-bdd';

import type { HarnessConfig, HarnessEvent } from '../harness/harness.component';

export const HARNESS_URL = 'http://localhost:4300/';
export const DEMO_URL = 'http://localhost:4200/';
export const FIXTURES_DIR = join(__dirname, '..', 'fixtures');
export const MULTIPAGE = 'fixtures/multipage.pdf';
export const PROTECTED = 'fixtures/protected.pdf';
export const JPX = 'fixtures/jpx.pdf';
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

/** Values that one step records for a later step of the same scenario. */
export interface World {
  /** Viewport centre noted by "I note the viewport centre". */
  center?: { x: number; y: number };
  /** Document point noted by "I note the document point at ...". */
  point?: { at: { x: number; y: number }; point: PagePoint };
  /** Layout noted by "I note the layout". */
  layout?: ViewerState;
  /** performance.now() in the page right before and after the last Ctrl+wheel burst. */
  wheelStart?: number;
  wheelEnd?: number;
  cdp?: CDPSession;
}

export const test = base.extend<{ harness: Harness; world: World }>({
  context: async ({ context }, use) => {
    await routeExternal(context);
    await use(context);
  },
  // Scenarios tagged @touch get a touch-enabled context, for the pinch tests.
  hasTouch: async ({ hasTouch, $tags }, use) => {
    await use(hasTouch || $tags.includes('@touch'));
  },
  harness: async ({ page }, use) => {
    await use(new Harness(page));
  },
  // eslint-disable-next-line no-empty-pattern
  world: async ({}, use) => {
    await use({});
  },
});

export { expect };
export const { Given, When, Then } = createBdd(test);

/** `in` or `out`, as the deltaY of one wheel step. */
defineParameterType({
  name: 'direction',
  regexp: /in|out/,
  transformer: (d: string) => (d === 'in' ? -100 : 100),
});

/** A harness input value: JSON when it parses (numbers, booleans), else the raw string. */
export function parseValue(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

export function parseConfig(rows: Record<string, string>): Partial<HarnessConfig> {
  return Object.fromEntries(
    Object.entries(rows).map(([k, v]) => [k, parseValue(v)]),
  ) as Partial<HarnessConfig>;
}

export interface PageBox {
  n: number;
  width: number;
  height: number;
  offsetTop: number;
}

/** A document point: its page and where it lies on it, as fractions of the page box. */
export interface PagePoint {
  n: number;
  x: number;
  y: number;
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
  /** Every console message the page logged. */
  readonly console: string[] = [];

  constructor(readonly page: Page) {
    page.on('console', (m) => this.console.push(m.text()));
    // window error events also cover errors no script threw, like a ResizeObserver loop
    void page.addInitScript(() => {
      (window as any).pageErrors = [];
      window.addEventListener('error', (e) => (window as any).pageErrors.push(e.message));
    });
  }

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

  errors(): Promise<string[]> {
    return this.page.evaluate(() => (window as any).pageErrors as string[]);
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
        zoom: viewer.zoomService.zoom,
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

  /** Client coordinates of a point given relative to the container's top-left corner. */
  async containerPoint(dx: number, dy: number): Promise<{ x: number; y: number }> {
    const box = (await this.container().boundingBox())!;
    return { x: box.x + dx, y: box.y + dy };
  }

  /** Ctrl+wheel steps at `at` (client coordinates; default the container centre). */
  async ctrlWheel(
    deltaY: number,
    times = 1,
    { at, gapMs = 0 }: { at?: { x: number; y: number }; gapMs?: number } = {},
  ): Promise<void> {
    const { x, y } = at ?? (await this.containerCenter());
    await this.page.mouse.move(x, y);
    await this.page.keyboard.down('Control');
    for (let i = 0; i < times; i++) {
      if (i > 0 && gapMs) await this.page.waitForTimeout(gapMs);
      await this.page.mouse.wheel(0, deltaY);
    }
    await this.page.keyboard.up('Control');
  }

  /**
   * Ctrl+wheel steps dispatched from inside the page, `gapMs` apart. Unlike
   * mouse.wheel(), whose round trips take a varying, often long time, this
   * keeps the gaps exact. With `pinch`, the Ctrl key stays up, as in the wheel
   * events a browser makes from a trackpad pinch.
   */
  async ctrlWheelInPage(
    deltaY: number,
    times: number,
    gapMs: number,
    { pinch = false }: { pinch?: boolean } = {},
  ): Promise<void> {
    const at = await this.containerCenter();
    if (!pinch) await this.page.keyboard.down('Control');
    await this.page.evaluate(
      async ({ deltaY, times, gapMs, at }) => {
        const target = document.elementFromPoint(at.x, at.y)!;
        for (let i = 0; i < times; i++) {
          if (i > 0) await new Promise((r) => setTimeout(r, gapMs));
          target.dispatchEvent(
            new WheelEvent('wheel', {
              deltaY,
              clientX: at.x,
              clientY: at.y,
              ctrlKey: true,
              bubbles: true,
              cancelable: true,
            }),
          );
        }
      },
      { deltaY, times, gapMs, at },
    );
    if (!pinch) await this.page.keyboard.up('Control');
  }

  /** The document point under the given client coordinates. */
  pagePointAt(at: { x: number; y: number }): Promise<PagePoint> {
    return this.page.evaluate(({ x, y }) => {
      const page = document.elementFromPoint(x, y)?.closest<HTMLElement>('.page');
      if (!page) throw new Error(`no page at ${x}, ${y}`);
      const r = page.getBoundingClientRect();
      return {
        n: Number(page.dataset['pageNumber']),
        x: (x - r.left) / r.width,
        y: (y - r.top) / r.height,
      };
    }, at);
  }

  /** Where a document point is now, in client coordinates. */
  clientPointOf(point: PagePoint): Promise<{ x: number; y: number }> {
    return this.page.evaluate((p) => {
      const page = document.querySelector<HTMLElement>(
        `#viewer .page[data-page-number="${p.n}"]`,
      )!;
      const r = page.getBoundingClientRect();
      return { x: r.left + p.x * r.width, y: r.top + p.y * r.height };
    }, point);
  }

  async zoomValues(): Promise<number[]> {
    return (await this.events('zoomChange')).map((e) => e.value as number);
  }

  /** Two-finger pinch on the container centre, sent as real touch events. */
  async pinch(cdp: CDPSession, fromGap: number, toGap: number, steps = 8): Promise<void> {
    const { x, y } = await this.containerCenter();
    const points = (gap: number) => [
      { x: x - gap / 2, y, id: 0 },
      { x: x + gap / 2, y, id: 1 },
    ];
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: points(fromGap),
    });
    for (let i = 1; i <= steps; i++) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: points(fromGap + ((toGap - fromGap) * i) / steps),
      });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
}
