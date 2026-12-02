/**
 * Created by vadimdez on 21/06/16.
 */
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  model,
  NgZone,
  OnChanges,
  OnDestroy,
  OnInit,
  output,
  SimpleChanges,
  ViewChild,
} from '@angular/core';
// The legacy builds polyfill what pdf.js 6 needs from newer browsers
// (Map.prototype.getOrInsertComputed, RegExp.escape, ...), so the viewer keeps
// working on Chrome 125+ and Safari 18+. The default worker is the legacy one too.
import * as PDFJS from 'pdfjs-dist/legacy/build/pdf.mjs';
import * as PDFJSViewer from 'pdfjs-dist/legacy/web/pdf_viewer.mjs';
import { combineLatest, from, fromEvent, Subject, Subscription } from 'rxjs';
import { debounceTime, filter, takeUntil } from 'rxjs/operators';

import { createEventBus } from '../utils/event-bus-utils';
import { assign, isSSR } from '../utils/helpers';

import {
  getDocument,
  GlobalWorkerOptions,
} from 'pdfjs-dist/legacy/build/pdf.mjs';
import { DocumentInitParameters } from 'pdfjs-dist/types/src/display/api';
import { PanService } from './services/pan.service';
import {
  GESTURE_SETTLE_TIME,
  GESTURE_THROTTLE_TIME,
  ZoomAnchor,
  ZoomGestureEvent,
  ZoomService,
} from './services/zoom.service';
import type {
  PDFDocumentLoadingTask,
  PDFDocumentProxy,
  PDFPageProxy,
  PDFProgressData,
  PDFSource,
  PDFViewerOptions,
  ZoomScale,
} from './typings';

// @ts-expect-error This does not exist outside of polyfill which this is doing
if (typeof Promise.withResolvers === 'undefined' && window) {
  // @ts-expect-error This does not exist outside of polyfill which this is doing
  window.Promise.withResolvers = () => {
    let resolve;
    let reject;
    const promise = new Promise((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  };
}

const toBoolean = (value: boolean): boolean => Boolean(value);

/**
 * pdf.js shows a gesture step as a CSS transform and re-renders this long
 * after the last step. The gesture's own tick and end re-render sooner, so
 * this only matters if they never come.
 */
const GESTURE_DRAWING_DELAY = 4 * Math.max(GESTURE_THROTTLE_TIME, GESTURE_SETTLE_TIME);

/** A content point, as a fraction of the page element it is on. */
interface PagePoint {
  page: HTMLElement;
  x: number;
  y: number;
}

export const enum RenderTextMode {
  DISABLED,
  ENABLED,
  ENHANCED,
}

@Component({
  selector: 'pdf-viewer',
  template: `
    <div
      #pdfViewerContainer
      class="ng2-pdf-viewer-container"
      (mousedown)="panService.startPan($event, pdfViewerContainer)"
      (mouseup)="panService.endPan(pdfViewerContainer)"
      (mouseleave)="panService.endPan(pdfViewerContainer)"
      (mousemove)="panService.pan($event, pdfViewerContainer)"
    >
      <div class="pdfViewer"></div>
    </div>
  `,
  styleUrls: ['./pdf-viewer.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ZoomService, PanService],
})
export class PdfViewerComponent
  implements OnChanges, OnInit, OnDestroy, AfterViewInit
{
  static CSS_UNITS = 96.0 / 72.0;
  static BORDER_WIDTH = 9;

  @ViewChild('pdfViewerContainer')
  pdfViewerContainer!: ElementRef<HTMLDivElement>;

  eventBus!: PDFJSViewer.EventBus;
  pdfLinkService!: PDFJSViewer.PDFLinkService;
  pdfFindController!: PDFJSViewer.PDFFindController;
  pdfViewer!: PDFJSViewer.PDFViewer | PDFJSViewer.PDFSinglePageViewer;

  private isVisible = false;
  private visibilityObserver?: ResizeObserver;
  private isDestroyed = false;

  private readonly defaultImageResourcesPath =
    typeof PDFJS !== 'undefined'
      ? `https://unpkg.com/pdfjs-dist@${(PDFJS as any).version}/web/images/`
      : undefined;
  private _wasmUrl =
    typeof PDFJS !== 'undefined'
      ? `https://unpkg.com/pdfjs-dist@${(PDFJS as any).version}/wasm/`
      : undefined;
  private _pdf: PDFDocumentProxy | undefined;
  private _page = 1;
  private _rotation = 0;
  private lastLoaded!: string | Uint8Array | PDFSource | null;
  private _latestScrolledPage!: number;

  private pageScrollTimeout: number | null = null;
  private isInitialized = false;
  private loadingTask?: PDFDocumentLoadingTask | null;
  private destroy$ = new Subject<void>();
  private updateSizeSub$: Subscription | null = null;
  private gestureRenderPending = false;
  /** The page updateSize computed the scale from last. */
  private layoutPage: PDFPageProxy | null = null;
  private gestureTarget: { x: number; y: number } | null = null;
  private lastEmittedZoom: number | null = null;

  readonly afterLoadComplete = output<PDFDocumentProxy>({
    alias: 'after-load-complete',
  });
  readonly pageRendered = output<CustomEvent>({ alias: 'page-rendered' });
  readonly pageInitialized = output<CustomEvent>({
    alias: 'pages-initialized',
  });
  readonly textLayerRendered = output<CustomEvent>({
    alias: 'text-layer-rendered',
  });
  readonly onError = output<any>({ alias: 'error' });
  readonly onProgress = output<PDFProgressData>({ alias: 'on-progress' });
  /**
   * Emitted after every re-layout, even with an unchanged zoom, which a
   * model() would skip. That's why [(zoom)] is an input plus this output.
   * During a wheel or pinch gesture it is also emitted every 150 ms, then once
   * more when the gesture ends.
   */
  readonly zoomChange = output<number>();

  readonly src = input<string | Uint8Array | PDFSource>();
  readonly cMapsUrl = input<string | null>(
    typeof PDFJS !== 'undefined'
      ? `https://unpkg.com/pdfjs-dist@${(PDFJS as any).version}/cmaps/`
      : null,
    { alias: 'c-maps-url' }
  );
  /** An empty path falls back to the default. */
  readonly imageResourcesPath = input<string | undefined>(
    this.defaultImageResourcesPath,
    { alias: 'image-resources-path' }
  );
  /**
   * Parsed and clamped to the document's pages in ngOnChanges. Also the
   * pageChange output: the clamped page and the page scrolled to are set from
   * a setTimeout, so they emit asynchronously, and only if they differ from
   * the current value.
   */
  readonly page = model<number | string | any>(1);
  readonly renderText = input(true, { alias: 'render-text' });
  readonly renderTextMode = input<RenderTextMode>(RenderTextMode.ENABLED, {
    alias: 'render-text-mode',
  });
  readonly originalSize = input(true, { alias: 'original-size' });
  readonly showAll = input(true, { alias: 'show-all' });
  readonly stickToPage = input(false, { alias: 'stick-to-page' });
  /**
   * Only applied when it changes, so wheel and pinch zoom can move away from
   * it. Values <= 0 are ignored.
   */
  readonly zoom = input<number>(1);
  readonly zoomScale = input<ZoomScale>('page-width', {
    alias: 'zoom-scale',
  });
  /** Angles that aren't a multiple of 90 are ignored with a warning. */
  readonly rotation = input<number>(0);
  readonly externalLinkTarget = input<string>('blank', {
    alias: 'external-link-target',
  });
  readonly autoresize = input(true, { transform: toBoolean });
  readonly fitToPage = input(false, {
    alias: 'fit-to-page',
    transform: toBoolean,
  });
  readonly showBorders = input(false, {
    alias: 'show-borders',
    transform: toBoolean,
  });
  readonly isWheelZoom = input(true);
  readonly isWheelCtrlZoom = input(true);
  readonly isOptimizeZoom = input(true);
  readonly minZoom = input<number>(0);
  readonly maxZoom = input<number>(0);
  readonly enablePan = input(false);
  readonly disableStream = input(false);
  readonly disableRange = input(false);

  static getLinkTarget(type: string) {
    switch (type) {
      case 'blank':
        return (PDFJSViewer as any).LinkTarget.BLANK;
      case 'none':
        return (PDFJSViewer as any).LinkTarget.NONE;
      case 'self':
        return (PDFJSViewer as any).LinkTarget.SELF;
      case 'parent':
        return (PDFJSViewer as any).LinkTarget.PARENT;
      case 'top':
        return (PDFJSViewer as any).LinkTarget.TOP;
    }

    return null;
  }

  private readonly element = inject(ElementRef<HTMLElement>);
  private readonly ngZone = inject(NgZone);
  private readonly zoomService = inject(ZoomService);
  protected readonly panService = inject(PanService);

  constructor() {
    if (isSSR()) {
      return;
    }

    let pdfWorkerSrc: string;

    const pdfJsVersion: string = (PDFJS as any).version;
    const versionSpecificPdfWorkerUrl: string = (window as any)[
      `pdfWorkerSrc${pdfJsVersion}`
    ];

    if (versionSpecificPdfWorkerUrl) {
      pdfWorkerSrc = versionSpecificPdfWorkerUrl;
    } else if (
      Object.prototype.hasOwnProperty.call(window, 'pdfWorkerSrc') &&
      typeof (window as any).pdfWorkerSrc === 'string' &&
      (window as any).pdfWorkerSrc
    ) {
      pdfWorkerSrc = (window as any).pdfWorkerSrc;
    } else {
      pdfWorkerSrc = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${pdfJsVersion}/legacy/build/pdf.worker.min.mjs`;
    }

    assign(GlobalWorkerOptions, 'workerSrc', pdfWorkerSrc);
  }

  ngAfterViewInit(): void {
    this.zoomService.initSettings(
      this.pdfViewerContainer?.nativeElement,
      this.isWheelZoom(),
      this.isWheelCtrlZoom()
    );
    this.zoomService.gesture$
      .pipe(takeUntil(this.destroy$))
      .subscribe((event) => this.onZoomGesture(event));
    this.initializeWhenVisible();
  }

  ngOnInit(): void {
    this.initialize();
    this.setupResizeListener();
  }

  ngOnDestroy(): void {
    if (this.updateSizeSub$) {
      this.updateSizeSub$.unsubscribe();
    }

    this.isDestroyed = true;
    this.visibilityObserver?.disconnect();
    this.destroy$.next();
    this.destroy$.complete();

    this.clear();
    this.zoomService.removeListeners(this.pdfViewerContainer?.nativeElement);
    this.loadingTask = null;
  }

  ngOnChanges(changes: SimpleChanges): void {
    const zoomApplied = this.applyInputChanges(changes);

    if (isSSR() || !this.isVisible) {
      return;
    }

    // Typically the [(zoom)] echo of our own zoomChange, which would otherwise
    // re-lay out and emit zoomChange again.
    if (!zoomApplied && Object.keys(changes).length === 1 && 'zoom' in changes) {
      return;
    }

    if ('src' in changes) {
      this.loadPDF();
    } else if (this._pdf) {
      if ('renderText' in changes || 'showAll' in changes) {
        this.setupViewer();
        this.resetPdfDocument();
      }
      if ('page' in changes) {
        const { page } = changes;
        if (page.currentValue === this._latestScrolledPage) {
          return;
        }

        // New form of page changing: The viewer will now jump to the specified page when it is changed.
        // This behavior is introduced by using the PDFSinglePageViewer
        this.pdfViewer.scrollPageIntoView({ pageNumber: this._page });
      }

      this.update();
    }
  }

  /**
   * These inputs take effect as soon as they change, even before the viewer is
   * visible or has a document.
   *
   * Returns false if a zoom change was ignored.
   */
  private applyInputChanges(changes: SimpleChanges): boolean {
    let zoomApplied = true;

    if ('page' in changes) {
      this.setPage(this.page());
    }

    if ('zoom' in changes) {
      zoomApplied = this.setZoom(this.zoom());
    }

    if ('rotation' in changes) {
      this.setRotation(this.rotation());
    }

    if ('minZoom' in changes) {
      this.zoomService.minZoom = this.minZoom();
      this.zoomService.limitZoom();
    }

    if ('maxZoom' in changes) {
      this.zoomService.maxZoom = this.maxZoom();
      this.zoomService.limitZoom();
    }

    if ('enablePan' in changes) {
      const enablePan = this.enablePan();
      this.panService.enablePan = enablePan;

      const cursor = enablePan ? 'grab' : 'default';
      if (this.pdfViewerContainer?.nativeElement) {
        this.pdfViewerContainer.nativeElement.style.cursor = cursor;
      }
    }

    return zoomApplied;
  }

  private setZoom(value: number): boolean {
    // Also drops the [(zoom)] echo of our own zoomChange, which a zoneless
    // host can deliver after the next gesture step has already moved on.
    if (
      value <= 0 ||
      value === this.zoomService.zoom ||
      (this.zoomService.isGesturing && value === this.lastEmittedZoom)
    ) {
      return false;
    }

    this.zoomService.zoom = value;
    this.zoomService.limitZoom();
    return true;
  }

  private setRotation(value: number): void {
    if (!(typeof value === 'number' && value % 90 === 0)) {
      console.warn('Invalid pages rotation angle.');
      return;
    }

    this._rotation = value;
  }

  /** Parses the page, clamps it to the loaded document and reports a clamped page. */
  private setPage(_page: number | string | any): void {
    _page = parseInt(_page, 10) || 1;
    const originalPage = _page;

    if (this._pdf) {
      _page = this.getValidPageNumber(_page);
    }

    this._page = _page;
    if (originalPage !== _page) {
      this.reportPage(_page);
    }
  }

  private reportPage(page: number): void {
    setTimeout(() => {
      if (!this.isDestroyed) {
        this.page.set(page);
      }
    });
  }

  updateSize(): void {
    if (this.updateSizeSub$) {
      this.updateSizeSub$.unsubscribe();
    }

    this.updateSizeSub$ = combineLatest([
      from(this._pdf!.getPage(this.pdfViewer.currentPageNumber)),
      this.zoomService.triggerUpdateSize$,
    ])
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: ([page]: [PDFPageProxy, void]) => {
          this.layoutPage = page;

          if (this.isOptimizeZoom() || this.isWheelZoom()) {
            this.zoomService.saveScrollPosition(
              this.pdfViewerContainer?.nativeElement
            );
          }

          const { scale, stickToPage } = this.computeScale(page);

          this.pdfViewer.currentScale = scale;

          if (stickToPage)
            this.pdfViewer.scrollPageIntoView({
              pageNumber: page.pageNumber,
              ignoreDestinationZoom: true,
            });

          if (this.isOptimizeZoom() || this.isWheelZoom()) {
            this.zoomService.restoreScrollPosition(
              this.pdfViewerContainer?.nativeElement
            );
          }

          page.cleanup();

          this.emitZoom();
        },
      });
  }

  private computeScale(page: PDFPageProxy): {
    scale: number;
    stickToPage: boolean;
  } {
    const rotation = this._rotation + page.rotate;
    const viewportWidth =
      page.getViewport({
        scale: this.zoomService.zoom,
        rotation,
      }).width * PdfViewerComponent.CSS_UNITS;
    let scale = this.zoomService.zoom;
    let stickToPage = true;

    // Scale the document when it shouldn't be in original size or doesn't fit into the viewport
    if (
      !this.originalSize() ||
      (this.fitToPage() &&
        viewportWidth > this.pdfViewerContainer?.nativeElement.clientWidth)
    ) {
      const viewPort = page.getViewport({ scale: 1, rotation });
      scale = this.getScale(viewPort.width, viewPort.height);
      stickToPage = !this.stickToPage();
    }

    return { scale, stickToPage };
  }

  private emitZoom(): void {
    this.lastEmittedZoom = this.zoomService.zoom;
    this.zoomChange.emit(this.zoomService.zoom);
  }

  /**
   * Wheel and pinch zoom skip updateSize: each step rescales the pages at
   * once around the cursor or pinch midpoint, and pdf.js stretches the
   * existing canvases until the next re-render.
   */
  private onZoomGesture(event: ZoomGestureEvent): void {
    if (!this._pdf || !this.pdfViewer?.pdfDocument) {
      // updateSize picks the zoom up once the document is laid out
      return;
    }

    switch (event.type) {
      case 'step':
        this.applyGestureStep(event.anchor);
        break;
      case 'tick':
        if (this.gestureRenderPending) {
          this.gestureRenderPending = false;
          this.pdfViewer.refresh();
        }
        this.emitZoom();
        break;
      case 'end':
        this.commitGesture();
        break;
    }
  }

  private applyGestureStep(anchor: ZoomAnchor): void {
    const page = this.scalePage();

    if (!page) {
      return;
    }

    const point = this.pagePointAt(anchor.fromX, anchor.fromY);
    const { scale } = this.computeScale(page);
    const currentScale = this.pdfViewer.currentScale;

    if (scale !== currentScale) {
      // pdf.js rounds the result to 0.01; commitGesture sets the exact scale.
      this.pdfViewer.updateScale({
        scaleFactor: scale / currentScale,
        drawingDelay: GESTURE_DRAWING_DELAY,
      });
      this.gestureRenderPending = true;
    }

    this.scrollPagePointTo(point, anchor.toX, anchor.toY);
    this.gestureTarget = { x: anchor.toX, y: anchor.toY };
  }

  private commitGesture(): void {
    const page = this.scalePage();

    if (page && this.gestureTarget) {
      const { x, y } = this.gestureTarget;
      const point = this.pagePointAt(x, y);
      const { scale } = this.computeScale(page);

      if (scale !== this.pdfViewer.currentScale) {
        this.pdfViewer.currentScale = scale;
      } else if (this.gestureRenderPending) {
        this.pdfViewer.refresh();
      }

      this.scrollPagePointTo(point, x, y);
    }

    this.gestureRenderPending = false;
    this.gestureTarget = null;
    this.emitZoom();
  }

  /**
   * The page updateSize computes the scale from. Gestures must use the same
   * one: with original-size=false or fit-to-page the scale depends on the
   * page's size, so another page would make documents with mixed page sizes
   * jump.
   */
  private scalePage(): PDFPageProxy | undefined {
    if (this.layoutPage) {
      return this.layoutPage;
    }

    const pageNumber = this.pdfViewer.currentPageNumber;

    return (
      this.pdfViewer.getPageView(pageNumber - 1)?.pdfPage ??
      this.pdfViewer.getPageView(0)?.pdfPage
    );
  }

  /**
   * The content point under the given client coordinates, relative to the
   * page there or, between pages, to the current page. Page relative, so it
   * stays right whatever pdf.js does to the scroll position meanwhile.
   */
  private pagePointAt(clientX: number, clientY: number): PagePoint | null {
    const container = this.pdfViewerContainer.nativeElement;
    const hit = document
      .elementFromPoint(clientX, clientY)
      ?.closest<HTMLElement>('.page');
    const page =
      hit && container.contains(hit)
        ? hit
        : (this.pdfViewer.getPageView(this.pdfViewer.currentPageNumber - 1)
            ?.div as HTMLElement | undefined);

    if (!page) {
      return null;
    }

    const rect = page.getBoundingClientRect();

    if (!rect.width || !rect.height) {
      return null;
    }

    return {
      page,
      x: (clientX - rect.left) / rect.width,
      y: (clientY - rect.top) / rect.height,
    };
  }

  private scrollPagePointTo(
    point: PagePoint | null,
    clientX: number,
    clientY: number
  ): void {
    if (!point) {
      return;
    }

    const container = this.pdfViewerContainer.nativeElement;
    const rect = point.page.getBoundingClientRect();

    container.scrollLeft += rect.left + point.x * rect.width - clientX;
    container.scrollTop += rect.top + point.y * rect.height - clientY;
  }

  clear(): void {
    if (this.pageScrollTimeout) {
      clearTimeout(this.pageScrollTimeout);
    }

    if (this.loadingTask && !this.loadingTask.destroyed) {
      this.loadingTask.destroy();
    }

    if (this._pdf) {
      this._latestScrolledPage = 0;
      this._pdf = undefined;
    }

    this.layoutPage = null;

    this.pdfViewer?.setDocument(null as any);
    this.pdfLinkService?.setDocument(null, null);
    this.pdfFindController?.setDocument(null as any);
  }

  private getPDFLinkServiceConfig(): { externalLinkTarget?: number } {
    const linkTarget = PdfViewerComponent.getLinkTarget(
      this.externalLinkTarget()
    );

    if (linkTarget) {
      return { externalLinkTarget: linkTarget };
    }

    return {};
  }

  private initEventBus(): void {
    this.eventBus = createEventBus(PDFJSViewer, this.destroy$);

    fromEvent<CustomEvent>(this.eventBus, 'pagerendered')
      .pipe(takeUntil(this.destroy$))
      .subscribe((event) => {
        this.pageRendered.emit(event);
      });

    fromEvent<CustomEvent>(this.eventBus, 'pagesinit')
      .pipe(takeUntil(this.destroy$))
      .subscribe((event) => {
        this.pageInitialized.emit(event);
      });

    fromEvent(this.eventBus, 'pagechanging')
      .pipe(takeUntil(this.destroy$))
      .subscribe(({ pageNumber }: any) => {
        if (this.pageScrollTimeout) {
          clearTimeout(this.pageScrollTimeout);
        }

        this.pageScrollTimeout = window.setTimeout(() => {
          this._latestScrolledPage = pageNumber;
          this.reportPage(pageNumber);
        }, 100);
      });

    fromEvent<CustomEvent>(this.eventBus, 'textlayerrendered')
      .pipe(takeUntil(this.destroy$))
      .subscribe((event) => {
        this.textLayerRendered.emit(event);
      });
  }

  private initPDFServices(): void {
    this.pdfLinkService = new PDFJSViewer.PDFLinkService({
      eventBus: this.eventBus,
      ...this.getPDFLinkServiceConfig(),
    });
    this.pdfFindController = new PDFJSViewer.PDFFindController({
      eventBus: this.eventBus,
      linkService: this.pdfLinkService,
    });
  }

  private getPDFOptions(): PDFViewerOptions {
    return {
      eventBus: this.eventBus,
      container: this.element.nativeElement.querySelector('div')!,
      removePageBorders: !this.showBorders(),
      linkService: this.pdfLinkService,
      textLayerMode: this.renderText()
        ? this.renderTextMode()
        : RenderTextMode.DISABLED,
      findController: this.pdfFindController,
      l10n: new PDFJSViewer.GenericL10n('en'),
      imageResourcesPath:
        this.imageResourcesPath() || this.defaultImageResourcesPath,
      annotationEditorMode: PDFJS.AnnotationEditorType.DISABLE,
      // pdf.js 5.1+ turns URL-like text into links by default; ngx-pdf-viewer 1.x did not.
      enableAutoLinking: false,
    };
  }

  private setupViewer(): void {
    if (this.pdfViewer) {
      this.pdfViewer.setDocument(null as any);
    }

    this.initPDFServices();

    if (this.showAll()) {
      this.pdfViewer = new PDFJSViewer.PDFViewer(this.getPDFOptions());
    } else {
      this.pdfViewer = new PDFJSViewer.PDFSinglePageViewer(
        this.getPDFOptions()
      );
    }
    this.pdfLinkService.setViewer(this.pdfViewer);

    this.pdfViewer._currentPageNumber = this._page;
  }

  private getValidPageNumber(page: number): number {
    if (page < 1) {
      return 1;
    }

    if (page > this._pdf!.numPages) {
      return this._pdf!.numPages;
    }

    return page;
  }

  private getDocumentParams(): DocumentInitParameters {
    const src = this.src();
    const srcType = typeof src;

    const params: any = {
      enableXfa: true,
      // JPEG 2000 and JBIG2 images are decoded with these wasm files.
      wasmUrl: this._wasmUrl,
    };

    const cMapsUrl = this.cMapsUrl();
    if (cMapsUrl) {
      params.cMapUrl = cMapsUrl;
      params.cMapPacked = true;
    }

    if (srcType === 'string') {
      params.url = src;
    } else if (srcType === 'object') {
      if ((src as any).byteLength !== undefined) {
        params.data = src;
      } else {
        Object.assign(params, src);
      }
    }

    params.disableStream = this.disableStream();
    params.disableRange = this.disableRange();

    return params;
  }

  private loadPDF(): void {
    const src = this.src();

    if (!src) {
      return;
    }

    if (this.lastLoaded === src) {
      this.update();
      return;
    }

    this.clear();

    this.setupViewer();

    this.loadingTask = getDocument(this.getDocumentParams());

    this.loadingTask!.onProgress = (progressData: PDFProgressData) => {
      this.onProgress.emit(progressData);
    };

    from(this.loadingTask!.promise as Promise<PDFDocumentProxy>)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (pdf) => {
          this._pdf = pdf;
          this.lastLoaded = src;

          this.afterLoadComplete.emit(pdf);
          this.resetPdfDocument();

          this.update();
        },
        error: (error) => {
          this.lastLoaded = null;
          this.onError.emit(error);
        },
      });
  }

  private update(): void {
    this.setPage(this._page);

    this.render();
  }

  private render(): void {
    this._page = this.getValidPageNumber(this._page);

    if (
      this._rotation !== 0 ||
      this.pdfViewer.pagesRotation !== this._rotation
    ) {
      // wait until at least the first page is available.
      this.pdfViewer.firstPagePromise?.then(
        () => (this.pdfViewer.pagesRotation = this._rotation)
      );
    }

    if (this.stickToPage()) {
      setTimeout(() => {
        this.pdfViewer.currentPageNumber = this._page;
      });
    }

    if (!this.pdfViewer._pages?.length) {
      // the first time we wait until pages init
      const sub = this.pageInitialized.subscribe(() => {
        this.updateSize();
        sub.unsubscribe();
      });
    } else {
      this.updateSize();
    }
  }

  private getScale(viewportWidth: number, viewportHeight: number): number {
    const borderSize = this.showBorders()
      ? 2 * PdfViewerComponent.BORDER_WIDTH
      : 0;
    const pdfContainerWidth =
      this.pdfViewerContainer?.nativeElement.clientWidth - borderSize;
    const pdfContainerHeight =
      this.pdfViewerContainer?.nativeElement.clientHeight - borderSize;

    if (
      pdfContainerHeight === 0 ||
      viewportHeight === 0 ||
      pdfContainerWidth === 0 ||
      viewportWidth === 0
    ) {
      return 1;
    }

    let ratio: number;
    switch (this.zoomScale()) {
      case 'page-fit':
        ratio = Math.min(
          pdfContainerHeight / viewportHeight,
          pdfContainerWidth / viewportWidth
        );
        break;
      case 'page-height':
        ratio = pdfContainerHeight / viewportHeight;
        break;
      case 'page-width':
      default:
        ratio = pdfContainerWidth / viewportWidth;
        break;
    }

    return (this.zoomService.zoom * ratio) / PdfViewerComponent.CSS_UNITS;
  }

  private resetPdfDocument(): void {
    this.pdfLinkService.setDocument(this._pdf, null);
    this.pdfFindController.setDocument(this._pdf!);
    this.pdfViewer.setDocument(this._pdf!);
  }

  private initialize(): void {
    if (isSSR() || !this.isVisible) {
      return;
    }

    this.isInitialized = true;
    this.initEventBus();
    this.setupViewer();
  }

  /**
   * pdf.js can't lay out pages in a hidden container (e.g. an inactive tab), so
   * the viewer starts once it is displayed. A ResizeObserver notices that without
   * depending on the host's change detection, which may never run again for an
   * OnPush or zoneless host.
   */
  private initializeWhenVisible(): void {
    if (isSSR() || this.isInitialized) {
      return;
    }

    const container = this.pdfViewerContainer.nativeElement;

    const start = () => {
      if (
        this.isInitialized ||
        this.isDestroyed ||
        container.offsetParent == null
      ) {
        return;
      }

      this.visibilityObserver?.disconnect();
      this.visibilityObserver = undefined;

      // ResizeObserver callbacks run outside the Angular zone; zone-based apps
      // need the load and the outputs it emits inside it to see them.
      this.ngZone.run(() => {
        this.isVisible = true;
        this.initialize();
        this.ngOnChanges({ src: this.src() } as any);
      });
    };

    // ResizeObserver doesn't run in background tabs or jsdom, so check once on
    // our own too.
    setTimeout(start);

    if (typeof ResizeObserver !== 'undefined') {
      // not from inside the callback: pdf.js observes the same element, which
      // would make the browser report a "ResizeObserver loop" error
      this.visibilityObserver = new ResizeObserver(() => setTimeout(start));
      this.visibilityObserver.observe(container);
    }
  }

  private setupResizeListener(): void {
    if (isSSR()) {
      return;
    }

    this.ngZone.runOutsideAngular(() => {
      fromEvent(window, 'resize')
        .pipe(
          debounceTime(100),
          filter(() => this.autoresize() && !!this._pdf),
          takeUntil(this.destroy$)
        )
        .subscribe(() => {
          this.updateSize();
        });
    });
  }
}
