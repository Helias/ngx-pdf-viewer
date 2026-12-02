import { Locator, Page, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { DEMO_URL, FIXTURES_DIR } from '../paths';
import { TestIds } from '../test-ids';
import { PdfJs, PdfViewerElement } from './pdf-viewer.element';

const ids = TestIds.demo;

/** Toggle labels as the feature files name them. */
const TOGGLES: Record<string, string> = {
  'Show all pages': ids.showAllToggle,
};

/** Button labels as the feature files name them. */
const BUTTONS: Record<string, string> = {
  Previous: ids.prevPage,
  Next: ids.nextPage,
};

function byLabel(map: Record<string, string>, label: string): string {
  const id = map[label];
  if (!id) throw new Error(`No test id for "${label}"`);
  return id;
}

/** The demo app. */
export class DemoPage {
  readonly viewer: PdfViewerElement;

  constructor(readonly page: Page) {
    this.viewer = new PdfViewerElement(page.getByTestId(ids.viewer));
  }

  get urlInput(): Locator {
    return this.page.getByTestId(ids.urlInput);
  }

  get fileInput(): Locator {
    return this.page.getByTestId(ids.fileInput);
  }

  get zoomIn(): Locator {
    return this.page.getByTestId(ids.zoomIn);
  }

  get zoomInput(): Locator {
    return this.page.getByTestId(ids.zoomInput);
  }

  get pageInput(): Locator {
    return this.page.getByTestId(ids.pageInput);
  }

  get pageCount(): Locator {
    return this.page.getByTestId(ids.pageCount);
  }

  get searchInput(): Locator {
    return this.page.getByTestId(ids.searchInput);
  }

  /** The switch inside the mat-slide-toggle labelled `label`. */
  toggle(label: string): Locator {
    return this.page.getByTestId(byLabel(TOGGLES, label)).getByRole('switch');
  }

  button(label: string): Locator {
    return this.page.getByTestId(byLabel(BUTTONS, label));
  }

  /** Ctrl+wheel zoom-in step over the viewer centre. */
  async ctrlWheelIn(): Promise<void> {
    const box = (await this.viewer.root.boundingBox())!;
    await this.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await this.page.keyboard.down('Control');
    await this.page.mouse.wheel(0, -100);
    await this.page.keyboard.up('Control');
  }

  /** Answers the next password prompt with `password`. */
  answerPasswordPrompt(password: string): void {
    this.page.once('dialog', (dialog) => dialog.accept(password));
  }

  /**
   * Opens the demo and waits for its sample to render. The fixtures are served
   * under /e2e-fixtures/, since the demo only ships its own sample.
   */
  async open(): Promise<void> {
    await this.page.route('**/e2e-fixtures/*.pdf', (route) =>
      route.fulfill({
        body: readFileSync(
          join(FIXTURES_DIR, new URL(route.request().url()).pathname.split('/').pop()!),
        ),
        contentType: 'application/pdf',
      }),
    );
    await this.page.goto(DEMO_URL);
    await expect(this.viewer.canvases.first()).toBeVisible();
  }

  /** Page width over container width; the demo uses page-width, so this is the zoom. */
  widthRatio(): Promise<number> {
    return this.viewer.container.evaluate(
      (c, pageSelector) =>
        c.querySelector(pageSelector)!.getBoundingClientRect().width / c.clientWidth,
      PdfJs.page,
    );
  }
}
