import {
  Component,
  ElementRef,
  NgZone,
  signal,
  viewChild,
  ɵNoopNgZone as NoopNgZone,
} from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { PdfViewerComponent } from './pdf-viewer.component';
import { PdfViewerModule } from './pdf-viewer.module';

import * as PDFJS from 'pdfjs-dist/legacy/build/pdf.mjs';
import { GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { PanService } from './services/pan.service';
import { ZoomService } from './services/zoom.service';

@Component({
  template: ` <pdf-viewer></pdf-viewer> `,
  imports: [PdfViewerComponent],
})
class TestComponent {}

@Component({
  template: ` <pdf-viewer></pdf-viewer> `,
  imports: [PdfViewerModule],
})
class ModuleTestComponent {}

@Component({
  template: `
    <div #wrapper style="display: none">
      <pdf-viewer style="display: block; height: 200px"></pdf-viewer>
    </div>
  `,
  imports: [PdfViewerComponent],
})
class HiddenHostComponent {
  readonly wrapper = viewChild.required<ElementRef<HTMLDivElement>>('wrapper');
  readonly viewer = viewChild.required(PdfViewerComponent);
}

@Component({
  template: ` <pdf-viewer style="height: 200px"></pdf-viewer> `,
  imports: [PdfViewerComponent],
})
class VisibleHostComponent {
  readonly viewer = viewChild.required(PdfViewerComponent);
}

@Component({
  template: `
    <pdf-viewer
      [(page)]="page"
      (pageChange)="changes.push($event)"
    ></pdf-viewer>
  `,
  imports: [PdfViewerComponent],
})
class TwoWayHostComponent {
  readonly viewer = viewChild.required(PdfViewerComponent);
  readonly page = signal(1);
  readonly changes: number[] = [];
}

/** Waits for the next layout, its ResizeObserver callbacks and the task they queue. */
async function settle(): Promise<void> {
  await new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(resolve))
  );
  await new Promise((resolve) => setTimeout(resolve));
}

class RecordingNgZone extends NoopNgZone {
  runs = 0;

  override run<T>(fn: (...args: any[]) => T, applyThis?: any, applyArgs?: any): T {
    this.runs++;
    return super.run(fn, applyThis, applyArgs);
  }
}

describe(PdfViewerComponent.name, () => {
  let pdfViewerFixture: ComponentFixture<PdfViewerComponent>;
  let pdfViewer: PdfViewerComponent;
  let testFixture: ComponentFixture<TestComponent>;
  let testApp: TestComponent;

  function setInput(name: string, value: unknown) {
    pdfViewerFixture.componentRef.setInput(name, value);
  }

  function setPdf(numPages: number) {
    (pdfViewer as any)._pdf = {
      numPages,
      destroy: () => {},
    };
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TestComponent],
      providers: [ZoomService, PanService],
    }).compileComponents();

    testFixture = TestBed.createComponent(TestComponent);
    testApp = testFixture.debugElement.componentInstance;

    pdfViewerFixture = TestBed.createComponent(PdfViewerComponent);
    pdfViewer = pdfViewerFixture.debugElement.componentInstance;
  });

  it('should create test component', () => {
    expect(testApp).toBeTruthy();
    expect(pdfViewer).toBeTruthy();
  });

  it('should still provide <pdf-viewer> through the deprecated PdfViewerModule', () => {
    const fixture = TestBed.createComponent(ModuleTestComponent);
    fixture.detectChanges();
    expect(
      fixture.debugElement.query(By.directive(PdfViewerComponent))
    ).toBeTruthy();
  });

  describe('getValidPageNumber', () => {
    it('should return page if between first and last pages', () => {
      setPdf(10);

      [1, 3, 7, 10].forEach((page: number) => {
        expect(
          (pdfViewer as any).getValidPageNumber(page),
          `page: ${page}`
        ).toBe(page);
      });
    });

    it('should return last page', () => {
      const pages = 100;
      setPdf(pages);
      expect((pdfViewer as any).getValidPageNumber(pages + 1)).toBe(pages);
      expect((pdfViewer as any).getValidPageNumber(pages + 2)).toBe(pages);
    });

    it('should return first page when page is less then 1', () => {
      setPdf(10);
      expect((pdfViewer as any).getValidPageNumber(0)).toBe(1);
      expect((pdfViewer as any).getValidPageNumber(-1)).toBe(1);
    });
  });

  describe('getScale', () => {
    it('should get scale 1 with viewportWidth = 0 or viewerContainerWidth = 0', () => {
      pdfViewerFixture.detectChanges();
      const spy = vi
        .spyOn(
          (pdfViewer as any).pdfViewerContainer.nativeElement,
          'clientWidth',
          'get'
        )
        .mockReturnValue(0);

      expect((pdfViewer as any).getScale(0)).toBe(1);
      expect(spy).toHaveBeenCalled();
    });
  });

  describe('getDocumentParams', () => {
    const src = 'https://localhost:4200/test.pdf';
    const cMapUrl = 'assets/';
    const wasmUrl = `https://unpkg.com/pdfjs-dist@${(PDFJS as any).version}/wasm/`;

    it('should check default url', () => {
      expect(pdfViewer.cMapsUrl()).toBe(
        `https://unpkg.com/pdfjs-dist@${(PDFJS as any).version}/cmaps/`
      );
    });

    it('should leave out the cmaps without a cmaps url', () => {
      setInput('c-maps-url', '');
      setInput('src', src);

      expect((pdfViewer as any).getDocumentParams()).toEqual({
        url: src,
        enableXfa: true,
        wasmUrl,
        disableStream: false,
        disableRange: false,
      });
    });

    it('should let src override the wasm url', () => {
      setInput('src', { url: src, wasmUrl: '/assets/wasm/' });

      expect((pdfViewer as any).getDocumentParams().wasmUrl).toBe(
        '/assets/wasm/'
      );
    });

    it('should return object', () => {
      setInput('src', src);
      setInput('c-maps-url', cMapUrl);

      expect((pdfViewer as any).getDocumentParams()).toEqual({
        url: src,
        cMapUrl,
        cMapPacked: true,
        enableXfa: true,
        wasmUrl,
        disableStream: false,
        disableRange: false,
      });
    });

    it('should return object when src is an object', () => {
      setInput('src', { url: src });
      setInput('c-maps-url', cMapUrl);

      expect((pdfViewer as any).getDocumentParams()).toEqual({
        url: src,
        cMapUrl,
        cMapPacked: true,
        enableXfa: true,
        wasmUrl,
        disableStream: false,
        disableRange: false,
      });
    });

    it('should return object when src is an object with byte array', () => {
      const srcUrl = new Uint8Array(1);
      setInput('src', { url: srcUrl as any });
      setInput('c-maps-url', cMapUrl);

      expect((pdfViewer as any).getDocumentParams()).toEqual({
        url: srcUrl,
        cMapUrl,
        cMapPacked: true,
        enableXfa: true,
        wasmUrl,
        disableStream: false,
        disableRange: false,
      });
    });
  });

  describe('image resources path', () => {
    const defaultPath = `https://unpkg.com/pdfjs-dist@${(PDFJS as any).version}/web/images/`;

    function viewerOptions() {
      pdfViewerFixture.detectChanges();
      return (pdfViewer as any).getPDFOptions();
    }

    it('should load the annotation icons from unpkg by default', () => {
      expect(viewerOptions().imageResourcesPath).toBe(defaultPath);
    });

    it('should pass the given path to pdf.js', () => {
      setInput('image-resources-path', 'assets/pdfjs/images/');

      expect(viewerOptions().imageResourcesPath).toBe('assets/pdfjs/images/');
    });

    it('should fall back to the default for an empty path', () => {
      setInput('image-resources-path', 'assets/pdfjs/images/');
      setInput('image-resources-path', '');

      expect(viewerOptions().imageResourcesPath).toBe(defaultPath);
    });
  });

  describe('inputs that act when they change', () => {
    function update(name: string, value: unknown) {
      setInput(name, value);
      pdfViewerFixture.detectChanges();
    }

    it('should parse the page and fall back to page 1', () => {
      update('page', '3');
      expect((pdfViewer as any)._page).toBe(3);

      update('page', 'abc');
      expect((pdfViewer as any)._page).toBe(1);
    });

    it('should clamp the page to the document and report it asynchronously', async () => {
      setPdf(5);
      const emitted: number[] = [];
      pdfViewer.page.subscribe((page) => emitted.push(page));

      update('page', 9);
      expect((pdfViewer as any)._page).toBe(5);
      expect(emitted).toEqual([]);

      await new Promise((resolve) => setTimeout(resolve));
      expect(emitted).toEqual([5]);
    });

    it('should not report a page that needs no clamping', async () => {
      setPdf(5);
      const emitted: number[] = [];
      pdfViewer.page.subscribe((page) => emitted.push(page));

      update('page', 4);
      await new Promise((resolve) => setTimeout(resolve));

      expect((pdfViewer as any)._page).toBe(4);
      expect(emitted).toEqual([]);
    });

    it('should keep [(page)] and (pageChange) working for the host', async () => {
      const fixture = TestBed.createComponent(TwoWayHostComponent);
      fixture.detectChanges();
      (fixture.componentInstance.viewer() as any)._pdf = { numPages: 5 };

      fixture.componentInstance.page.set(7);
      fixture.detectChanges();
      expect(fixture.componentInstance.changes).toEqual([]);

      await new Promise((resolve) => setTimeout(resolve));
      expect(fixture.componentInstance.page()).toBe(5);
      expect(fixture.componentInstance.changes).toEqual([5]);
    });

    it('should ignore a zoom <= 0 and keep the zoom within min and max zoom', () => {
      const zoomService: ZoomService = (pdfViewer as any).zoomService;

      update('zoom', 2);
      expect(zoomService.zoom).toBe(2);

      update('zoom', 0);
      expect(zoomService.zoom).toBe(2);

      update('maxZoom', 1.5);
      expect(zoomService.zoom).toBe(1.5);

      setInput('zoom', 0.1);
      update('minZoom', 0.5);
      expect(zoomService.zoom).toBe(0.5);
    });

    it('should not re-layout for a zoom it already has, like the [(zoom)] echo', () => {
      const zoomService: ZoomService = (pdfViewer as any).zoomService;
      update('zoom', 2);
      const setter = vi.spyOn(zoomService, 'zoom', 'set');

      update('zoom', 3);
      expect(setter).toHaveBeenCalledTimes(1);

      // a wheel or pinch gesture zoomed to 4 and the host binds it back
      setter.mockClear();
      (zoomService as any)._zoom = 4;
      update('zoom', 4);
      expect(setter).not.toHaveBeenCalled();
    });

    it('should ignore a rotation that is not a multiple of 90 degrees', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      try {
        update('rotation', 90);
        expect((pdfViewer as any)._rotation).toBe(90);

        update('rotation', 45);
        expect((pdfViewer as any)._rotation).toBe(90);
        expect(warn).toHaveBeenCalledWith('Invalid pages rotation angle.');
      } finally {
        warn.mockRestore();
      }
    });

    it('should enable panning and show the grab cursor', () => {
      pdfViewerFixture.detectChanges();
      update('enablePan', true);

      expect((pdfViewer as any).panService.enablePan).toBe(true);
      expect(
        (pdfViewer as any).pdfViewerContainer.nativeElement.style.cursor
      ).toBe('grab');
    });

    it('should coerce autoresize, fit-to-page and show-borders to booleans', () => {
      setInput('autoresize', 0);
      setInput('fit-to-page', 1);
      setInput('show-borders', 'yes');

      expect(pdfViewer.autoresize()).toBe(false);
      expect(pdfViewer.fitToPage()).toBe(true);
      expect(pdfViewer.showBorders()).toBe(true);
    });
  });

  describe('pdf.worker location', () => {
    const curPdfJsVersion = (PDFJS as any).version;

    beforeEach(() => {
      (window as any).pdfWorkerSrc = undefined;
      (window as any)['pdfWorkerSrc1.2.3'] = undefined;
      (window as any)[`pdfWorkerSrc${curPdfJsVersion}`] = undefined;
    });

    it('should default to the cdn', () => {
      pdfViewerFixture = TestBed.createComponent(PdfViewerComponent);
      pdfViewer = pdfViewerFixture.debugElement.componentInstance;

      expect(GlobalWorkerOptions.workerSrc).toBe(
        `https://cdn.jsdelivr.net/npm/pdfjs-dist@${curPdfJsVersion}/legacy/build/pdf.worker.min.mjs`
      );
    });

    it('should support global override', () => {
      (window as any).pdfWorkerSrc = 'globaloverride';

      pdfViewerFixture = TestBed.createComponent(PdfViewerComponent);
      pdfViewer = pdfViewerFixture.debugElement.componentInstance;

      expect(GlobalWorkerOptions.workerSrc).toBe('globaloverride');
    });

    it('should default to the cdn when version override does not match version', () => {
      (window as any)['pdfWorkerSrc1.2.3'] = 'globaloverride';

      pdfViewerFixture = TestBed.createComponent(PdfViewerComponent);
      pdfViewer = pdfViewerFixture.debugElement.componentInstance;

      expect(GlobalWorkerOptions.workerSrc).toBe(
        `https://cdn.jsdelivr.net/npm/pdfjs-dist@${curPdfJsVersion}/legacy/build/pdf.worker.min.mjs`
      );
    });

    it('should take version override with version match', () => {
      (window as any)[`pdfWorkerSrc${curPdfJsVersion}`] = 'globaloverride';

      pdfViewerFixture = TestBed.createComponent(PdfViewerComponent);
      pdfViewer = pdfViewerFixture.debugElement.componentInstance;

      expect(GlobalWorkerOptions.workerSrc).toBe(`globaloverride`);
    });
  });

  describe('initialization', () => {
    it('should run the tests without zone.js', () => {
      expect((globalThis as any).Zone).toBeUndefined();
      expect(TestBed.inject(NgZone)).toBeInstanceOf(NoopNgZone);
    });

    it('should start once a hidden viewer is shown, without change detection', async () => {
      const fixture = TestBed.createComponent(HiddenHostComponent);
      fixture.detectChanges();
      await fixture.whenStable();
      await settle();

      const viewer = fixture.componentInstance.viewer() as any;
      expect(viewer.isInitialized).toBe(false);

      // shown from outside Angular, so nothing marks the OnPush host for check
      fixture.componentInstance.wrapper().nativeElement.style.display = 'block';
      await settle();

      expect(viewer.isInitialized).toBe(true);
      expect(viewer.pdfViewer).toBeTruthy();
    });

    it('should start a visible viewer even if ResizeObserver never reports', async () => {
      // like a background tab, where ResizeObserver callbacks don't run
      const resizeObserver = window.ResizeObserver;
      window.ResizeObserver = class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      };
      try {
        const fixture = TestBed.createComponent(VisibleHostComponent);
        fixture.detectChanges();
        await fixture.whenStable();
        await settle();

        const viewer = fixture.componentInstance.viewer() as any;
        expect(viewer.isInitialized).toBe(true);
        expect(viewer.pdfViewer).toBeTruthy();
      } finally {
        window.ResizeObserver = resizeObserver;
      }
    });

    it('should start inside NgZone.run, so zone.js apps see the outputs', async () => {
      TestBed.resetTestingModule();
      const zone = new RecordingNgZone();
      TestBed.configureTestingModule({
        imports: [HiddenHostComponent],
        providers: [{ provide: NgZone, useValue: zone }],
      });

      const fixture = TestBed.createComponent(HiddenHostComponent);
      fixture.detectChanges();
      await settle();
      const runsBefore = zone.runs;

      fixture.componentInstance.wrapper().nativeElement.style.display = 'block';
      await settle();

      const viewer = fixture.componentInstance.viewer() as any;
      expect(viewer.isInitialized).toBe(true);
      expect(zone.runs).toBeGreaterThan(runsBefore);
    });
  });

  describe('gesture zoom', () => {
    let zoomService: ZoomService;
    let container: HTMLElement;
    let pageDiv: HTMLElement;
    let fake: {
      currentScale: number;
      currentPageNumber: number;
      pdfDocument: object;
      updateScale: ReturnType<typeof vi.fn>;
      refresh: ReturnType<typeof vi.fn>;
      setDocument: ReturnType<typeof vi.fn>;
      getPageView: (i: number) => unknown;
    };
    let emitted: number[];

    /** Scales the page element like pdf.js, without moving its top-left corner. */
    function layout(scale: number): void {
      pageDiv.style.width = `${400 * scale}px`;
      pageDiv.style.height = `${500 * scale}px`;
    }

    beforeEach(() => {
      vi.useFakeTimers();
      pdfViewerFixture.nativeElement.style.cssText =
        'display: block; width: 300px; height: 300px';
      document.body.appendChild(pdfViewerFixture.nativeElement);
      pdfViewerFixture.detectChanges();

      // keep the visibility check from replacing the fake pdfViewer
      (pdfViewer as any).isInitialized = true;
      zoomService = (pdfViewer as any).zoomService;
      container = (pdfViewer as any).pdfViewerContainer.nativeElement;
      pageDiv = container.querySelector('.pdfViewer') as HTMLElement;
      pageDiv.innerHTML = '<div class="page"></div>';
      pageDiv = pageDiv.firstElementChild as HTMLElement;
      layout(1);

      const pdfPage = {
        rotate: 0,
        getViewport: ({ scale }: { scale: number }) => ({
          width: 300 * scale,
          height: 400 * scale,
        }),
      };
      fake = {
        currentScale: 1,
        currentPageNumber: 1,
        pdfDocument: {},
        updateScale: vi.fn(({ scaleFactor }: { scaleFactor: number }) => {
          fake.currentScale =
            Math.round(fake.currentScale * scaleFactor * 100) / 100;
          layout(fake.currentScale);
        }),
        refresh: vi.fn(),
        setDocument: vi.fn(),
        getPageView: () => ({ pdfPage, div: pageDiv }),
      };
      (pdfViewer as any).pdfViewer = fake;
      setPdf(1);

      emitted = [];
      pdfViewer.zoomChange.subscribe((z) => emitted.push(z));
    });

    afterEach(() => {
      vi.useRealTimers();
      pdfViewerFixture.nativeElement.remove();
    });

    function wheel(deltaY: number, clientX: number, clientY: number): void {
      container.dispatchEvent(
        new WheelEvent('wheel', {
          deltaY,
          clientX,
          clientY,
          ctrlKey: true,
          cancelable: true,
        })
      );
    }

    function pointUnder(clientX: number, clientY: number) {
      const rect = pageDiv.getBoundingClientRect();
      return {
        x: (clientX - rect.left) / rect.width,
        y: (clientY - rect.top) / rect.height,
      };
    }

    it('should rescale at once, keep the point under the cursor and commit the exact scale', () => {
      const { left, top } = container.getBoundingClientRect();
      const [x, y] = [left + 100, top + 120];
      const before = pointUnder(x, y);

      wheel(-100, x, y);

      expect(fake.updateScale).toHaveBeenCalledTimes(1);
      expect(fake.currentScale).toBe(1.1);
      expect(pointUnder(x, y).x).toBeCloseTo(before.x, 2);
      expect(pointUnder(x, y).y).toBeCloseTo(before.y, 2);
      expect(emitted).toEqual([]);

      wheel(-30, x, y);
      vi.advanceTimersByTime(150);

      // updateScale rounds to 0.01, the commit sets the exact scale
      expect(fake.currentScale).toBe(zoomService.zoom);
      expect(zoomService.zoom).not.toBeCloseTo(1.13, 3);
      expect(zoomService.zoom).toBeCloseTo(1.1 ** 1.3, 10);
      expect(pointUnder(x, y).x).toBeCloseTo(before.x, 2);
      expect(pointUnder(x, y).y).toBeCloseTo(before.y, 2);
      expect(emitted).toEqual([zoomService.zoom]);
      expect(fake.refresh).not.toHaveBeenCalled();
    });

    it('should re-render and report the zoom while the gesture goes on', () => {
      const { left, top } = container.getBoundingClientRect();

      for (let t = 0; t < 300; t += 20) {
        wheel(-5, left + 50, top + 50);
        vi.advanceTimersByTime(20);
      }
      expect(fake.refresh).toHaveBeenCalledTimes(1);
      expect(emitted).toHaveLength(1);

      vi.advanceTimersByTime(300);
      expect(emitted.length).toBeGreaterThan(1);
      expect(emitted[emitted.length - 1]).toBe(zoomService.zoom);
    });

    it('should compute the scale from the page the last re-layout used', () => {
      const layoutPage = { rotate: 0, getViewport: () => ({ width: 1, height: 1 }) };
      (pdfViewer as any).layoutPage = layoutPage;
      const computeScale = vi.spyOn(pdfViewer as any, 'computeScale');
      const { left, top } = container.getBoundingClientRect();

      wheel(-100, left + 50, top + 50);

      expect(computeScale).toHaveBeenCalledWith(layoutPage);
    });

    it('should ignore the echo of a zoomChange that arrives mid-gesture', () => {
      const { left, top } = container.getBoundingClientRect();
      wheel(-100, left + 50, top + 50);
      vi.advanceTimersByTime(140);
      wheel(-100, left + 50, top + 50);
      vi.advanceTimersByTime(20);
      expect(emitted).toHaveLength(1);
      wheel(-100, left + 50, top + 50);

      const current = zoomService.zoom;
      setInput('zoom', emitted[0]);
      pdfViewerFixture.detectChanges();

      expect(zoomService.zoom).toBe(current);
    });
  });
});
