import { BrowserContext, expect } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createBdd, defineParameterType, test as base } from 'playwright-bdd';

import type { HarnessConfig } from '../harness/harness.component';
import { DemoPage } from '../pages/demo.page';
import { HarnessPage, PagePoint, ViewerState } from '../pages/harness.page';

export { FIXTURES_DIR, JPX, MULTIPAGE, PROTECTED } from '../paths';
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
}

export const test = base.extend<{
  harnessPage: HarnessPage;
  demoPage: DemoPage;
  world: World;
}>({
  context: async ({ context }, use) => {
    await routeExternal(context);
    await use(context);
  },
  // Scenarios tagged @touch get a touch-enabled context, for the pinch tests.
  hasTouch: async ({ hasTouch, $tags }, use) => {
    await use(hasTouch || $tags.includes('@touch'));
  },
  harnessPage: async ({ page }, use) => {
    await use(new HarnessPage(page));
  },
  demoPage: async ({ page }, use) => {
    await use(new DemoPage(page));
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
