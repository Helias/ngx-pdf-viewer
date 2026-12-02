import { Locator } from '@playwright/test';

/**
 * Selectors for the DOM that pdf.js and the viewer's own template generate.
 * The published template carries no data-testid, so these are the only way in.
 */
export const PdfJs = {
  container: '.ng2-pdf-viewer-container',
  pdfViewer: '.pdfViewer',
  page: '.page[data-page-number]',
  pageNumber: (n: number) => `.page[data-page-number="${n}"]`,
  canvas: 'canvas',
  textLayer: '.textLayer',
  highlight: '.highlight',
  link: (href: string) => `.annotationLayer a[href="${href}"]`,
} as const;

/** A `<pdf-viewer>` element, reached from its host's data-testid. */
export class PdfViewerElement {
  constructor(readonly root: Locator) {}

  get container(): Locator {
    return this.root.locator(PdfJs.container);
  }

  get pdfViewer(): Locator {
    return this.root.locator(PdfJs.pdfViewer);
  }

  get pages(): Locator {
    return this.root.locator(PdfJs.page);
  }

  get visiblePages(): Locator {
    return this.root.locator(`${PdfJs.page}:visible`);
  }

  page(n: number): Locator {
    return this.root.locator(PdfJs.pageNumber(n));
  }

  get canvases(): Locator {
    return this.pages.locator(PdfJs.canvas);
  }

  canvas(n: number): Locator {
    return this.page(n).locator(PdfJs.canvas);
  }

  /** The text layer of page `n`, or of every page. */
  textLayer(n?: number): Locator {
    return (n ? this.page(n) : this.root).locator(PdfJs.textLayer);
  }

  get textSpans(): Locator {
    return this.textLayer().locator('span');
  }

  /** Search highlights on page `n`, or on every page. */
  highlights(n?: number): Locator {
    return this.textLayer(n).locator(PdfJs.highlight);
  }

  get selectedHighlights(): Locator {
    return this.textLayer().locator(`${PdfJs.highlight}.selected`);
  }

  link(href: string): Locator {
    return this.root.locator(PdfJs.link(href));
  }
}
