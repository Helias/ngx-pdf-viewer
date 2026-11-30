import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { FIXTURES_DIR, MULTIPAGE, PROTECTED, expect, test } from './support';

test.describe('loading', () => {
  test('loads a PDF from a URL and reports progress, init and rendering', async ({
    harness,
  }) => {
    await harness.load();

    const [loaded] = await harness.events('after-load-complete');
    expect(loaded.value).toEqual({ numPages: 3 });

    const size = readFileSync(join(FIXTURES_DIR, 'multipage.pdf')).length;
    const progress = await harness.events('on-progress');
    expect(progress.length).toBeGreaterThan(0);
    expect(progress[progress.length - 1].value).toEqual({
      loaded: size,
      total: size,
    });

    expect(await harness.events('pages-initialized')).toHaveLength(1);
    const rendered = await harness.events('page-rendered');
    expect(rendered.map((e) => (e.value as any).pageNumber)).toContain(1);

    await expect(harness.page.locator('#viewer .page')).toHaveCount(3);
    const canvas = harness.page.locator('#viewer .page[data-page-number="1"] canvas');
    await expect(canvas).toBeVisible();
    const dims = await canvas.evaluate((c: HTMLCanvasElement) => [c.width, c.height]);
    expect(dims[0]).toBeGreaterThan(0);
    expect(dims[1]).toBeGreaterThan(0);
  });

  test('loads a PDF from a Uint8Array', async ({ harness }) => {
    await harness.open();
    await harness.page.evaluate(
      (url) => (window as any).harness.loadBytes(url),
      MULTIPAGE,
    );
    const [loaded] = await harness.waitForEvent('after-load-complete');
    expect(loaded.value).toEqual({ numPages: 3 });
    await harness.waitForEvent('page-rendered');
    await expect(harness.page.locator('#viewer .page')).toHaveCount(3);
    await expect(harness.page.locator('#viewer .textLayer').first()).toContainText(
      'alpha marker text',
    );
  });

  test('replaces the document when src changes', async ({ harness }) => {
    await harness.load();
    await harness.clearEvents();
    await harness.set({ src: { url: PROTECTED, password: 'secret' } as any });
    const [loaded] = await harness.waitForEvent('after-load-complete');
    expect(loaded.value).toEqual({ numPages: 3 });
    await harness.waitForEvent('page-rendered');
  });

  test('emits error for a missing document', async ({ harness }) => {
    await harness.open({ src: 'fixtures/does-not-exist.pdf' });
    const [error] = await harness.waitForEvent('error');
    expect((error.value as any).name).toMatch(/MissingPDFException|ResponseException/);
    expect(await harness.events('after-load-complete')).toHaveLength(0);
  });

  test('password-protected PDF errors without the password and loads with it', async ({
    harness,
  }) => {
    await harness.open({ src: PROTECTED });
    const [error] = await harness.waitForEvent('error');
    expect((error.value as any).name).toBe('PasswordException');

    await harness.set({ src: { url: PROTECTED, password: 'wrong' } as any });
    await harness.waitForEvent('error', 2);
    expect(((await harness.events('error'))[1].value as any).name).toBe(
      'PasswordException',
    );
    expect(await harness.events('after-load-complete')).toHaveLength(0);

    await harness.set({ src: { url: PROTECTED, password: 'secret' } as any });
    const [loaded] = await harness.waitForEvent('after-load-complete');
    expect(loaded.value).toEqual({ numPages: 3 });
    await expect(harness.page.locator('#viewer .textLayer').first()).toContainText(
      'alpha marker text',
    );
  });
});
