import { CDPSession, Page, expect } from '@playwright/test';

import type { HarnessConfig, HarnessEvent } from '../harness/harness.component';
import { HARNESS_URL, MULTIPAGE } from '../paths';
import { TestIds } from '../test-ids';
import { PdfJs, PdfViewerElement } from './pdf-viewer.element';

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

export interface OutlineEntry {
  title: string;
  children: string[];
}

/** The e2e harness app, driven through its `window.harness` API. */
export class HarnessPage {
  /** Every console message the page logged. */
  readonly console: string[] = [];
  readonly viewer: PdfViewerElement;
  private cdp?: CDPSession;

  constructor(readonly page: Page) {
    this.viewer = new PdfViewerElement(page.getByTestId(TestIds.harness.viewer));
    page.on('console', (m) => this.console.push(m.text()));
    // window error events also cover errors no script threw, like a ResizeObserver loop
    void page.addInitScript(() => {
      (window as any).pageErrors = [];
      window.addEventListener('error', (e) => (window as any).pageErrors.push(e.message));
    });
  }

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

  loadBytes(url: string): Promise<void> {
    return this.page.evaluate((u) => (window as any).harness.loadBytes(u), url);
  }

  find(query: string, again = false): Promise<void> {
    return this.page.evaluate(
      ([q, a]) => (window as any).harness.find(q, a),
      [query, again] as const,
    );
  }

  /** A field of the viewer's pdf.js find controller. */
  findController(field: string): Promise<unknown> {
    return this.page.evaluate(
      (f) => (window as any).harness.viewer.pdfFindController[f],
      field,
    );
  }

  outline(): Promise<OutlineEntry[]> {
    return this.page.evaluate(async () => {
      const items = await (window as any).harness.outline();
      return items.map((i: any) => ({
        title: i.title,
        children: i.items.map((c: any) => c.title),
      }));
    });
  }

  /** Follows the outline item reached through `titles`, from the top level down. */
  followOutline(titles: string[]): Promise<void> {
    return this.page.evaluate(async (path) => {
      let items: any[] = await (window as any).harness.outline();
      const indexes: number[] = [];
      for (const title of path) {
        const i = items.findIndex((item) => item.title === title);
        if (i < 0) throw new Error(`No outline item "${title}"`);
        indexes.push(i);
        items = items[i].items;
      }
      await (window as any).harness.goToOutlineItem(indexes);
    }, titles);
  }

  /** Shows a viewer opened with `hidden`, as a plain DOM change Angular doesn't see. */
  showViewerOutsideAngular(): Promise<void> {
    return this.viewer.root.evaluate((el: HTMLElement) => {
      el.style.display = '';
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

  /** performance.now() in the page. */
  now(): Promise<number> {
    return this.page.evaluate(() => performance.now());
  }

  // One evaluate, so the zoom, scroll and page boxes all come from the same frame.
  state(): Promise<ViewerState> {
    return this.viewer.container.evaluate((c: HTMLElement, pageSelector) => {
      const viewer = (window as any).harness.viewer;
      const pages = Array.from(c.querySelectorAll<HTMLElement>(pageSelector)).map((p) => {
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
    }, PdfJs.page);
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
    return this.viewer.container.evaluate(
      (el, [l, t]) => {
        el.scrollLeft = l;
        el.scrollTop = t;
      },
      [left, top],
    );
  }

  async containerCenter(): Promise<{ x: number; y: number }> {
    const box = (await this.viewer.container.boundingBox())!;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }

  /** Client coordinates of a point given relative to the container's top-left corner. */
  async containerPoint(dx: number, dy: number): Promise<{ x: number; y: number }> {
    const box = (await this.viewer.container.boundingBox())!;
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
    await this.viewer.container.evaluate(
      async (c, { deltaY, times, gapMs, at }) => {
        const target = c.ownerDocument.elementFromPoint(at.x, at.y);
        if (!target || !c.contains(target)) {
          throw new Error(`the container is not at ${at.x}, ${at.y}`);
        }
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

  /** Plain wheel turn over the container centre. */
  async wheel(deltaY: number): Promise<void> {
    const { x, y } = await this.containerCenter();
    await this.page.mouse.move(x, y);
    await this.page.mouse.wheel(0, deltaY);
  }

  /** Mouse drag from the container centre. */
  async drag(dx: number, dy: number): Promise<void> {
    const { x, y } = await this.containerCenter();
    await this.page.mouse.move(x, y);
    await this.page.mouse.down();
    await this.page.mouse.move(x + dx, y + dy, { steps: 5 });
    await this.page.mouse.up();
  }

  /** The document point under the given client coordinates. */
  pagePointAt(at: { x: number; y: number }): Promise<PagePoint> {
    return this.viewer.container.evaluate(
      (c, { at: { x, y }, pageSelector }) => {
        const page = c.ownerDocument
          .elementFromPoint(x, y)
          ?.closest<HTMLElement>(pageSelector);
        if (!page || !c.contains(page)) throw new Error(`no page at ${x}, ${y}`);
        const r = page.getBoundingClientRect();
        return {
          n: Number(page.dataset['pageNumber']),
          x: (x - r.left) / r.width,
          y: (y - r.top) / r.height,
        };
      },
      { at, pageSelector: PdfJs.page },
    );
  }

  /** Where a document point is now, in client coordinates. */
  clientPointOf(point: PagePoint): Promise<{ x: number; y: number }> {
    return this.viewer.page(point.n).evaluate((page, p) => {
      const r = page.getBoundingClientRect();
      return { x: r.left + p.x * r.width, y: r.top + p.y * r.height };
    }, point);
  }

  async zoomValues(): Promise<number[]> {
    return (await this.events('zoomChange')).map((e) => e.value as number);
  }

  private async touch(): Promise<CDPSession> {
    this.cdp ??= await this.page.context().newCDPSession(this.page);
    return this.cdp;
  }

  /** Two-finger pinch on the container centre, sent as real touch events. */
  async pinch(fromGap: number, toGap: number, steps = 8): Promise<void> {
    const cdp = await this.touch();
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

  /** One-finger drag up from the container centre, sent as real touch events. */
  async touchDragUp(dy: number): Promise<void> {
    const cdp = await this.touch();
    const { x, y } = await this.containerCenter();
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x, y }],
    });
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x, y: y - dy }],
    });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
}
