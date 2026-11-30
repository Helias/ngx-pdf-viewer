import { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { DEMO_URL, FIXTURES_DIR, expect, test } from './support';

// The demo app only ships its own sample, so the fixtures are served under a
// fake path for the URL-driven tests.
async function openDemo(page: Page): Promise<void> {
  await page.route('**/e2e-fixtures/*.pdf', (route) =>
    route.fulfill({
      body: readFileSync(join(FIXTURES_DIR, new URL(route.request().url()).pathname.split('/').pop()!)),
      contentType: 'application/pdf',
    }),
  );
  await page.goto(DEMO_URL);
  await expect(page.locator('pdf-viewer .page canvas').first()).toBeVisible();
}

async function loadUrl(page: Page, url: string): Promise<void> {
  await page.locator('input[placeholder="Set URL of the PDF file"]').fill(url);
}

// The bundled sample also has 3 pages, so wait for the fixture's own text.
async function waitForFixture(page: Page): Promise<void> {
  await expect(page.locator('pdf-viewer .textLayer').first()).toContainText(
    'alpha marker text',
  );
}

const pageCount = (page: Page) => page.locator('mat-drawer').getByText(/^of \d+$/);
const zoomInput = (page: Page) => page.locator('input[placeholder="Zoom"]');
const toggle = (page: Page, label: string) =>
  page.locator('mat-slide-toggle', { hasText: label }).locator('button');

test.describe('demo app', () => {
  test('renders the bundled sample PDF', async ({ page }) => {
    await openDemo(page);
    await expect(page.locator('pdf-viewer .textLayer').first()).not.toBeEmpty();
  });

  test('loads a PDF typed into the URL field', async ({ page }) => {
    await openDemo(page);
    await toggle(page, 'Show all pages').click();
    await loadUrl(page, '/e2e-fixtures/multipage.pdf');
    await waitForFixture(page);
    await expect(pageCount(page)).toHaveText('of 3');
  });

  test('previews a PDF picked from disk', async ({ page }) => {
    await openDemo(page);
    await toggle(page, 'Show all pages').click();
    await page.locator('#file').setInputFiles(join(FIXTURES_DIR, 'multipage.pdf'));
    await waitForFixture(page);
    await expect(pageCount(page)).toHaveText('of 3');
  });

  test('asks for the password of a protected PDF', async ({ page }) => {
    await openDemo(page);
    await toggle(page, 'Show all pages').click();
    page.once('dialog', (dialog) => dialog.accept('secret'));
    await loadUrl(page, '/e2e-fixtures/protected.pdf');
    await waitForFixture(page);
  });

  test('page buttons move through a single-page view', async ({ page }) => {
    await openDemo(page);
    await toggle(page, 'Show all pages').click();
    await loadUrl(page, '/e2e-fixtures/multipage.pdf');
    await waitForFixture(page);
    const pageInput = page.locator('input[placeholder="Page"]');
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(pageInput).toHaveValue('2');
    await expect(page.locator('pdf-viewer .page:visible')).toHaveAttribute(
      'data-page-number',
      '2',
    );
    await page.getByRole('button', { name: 'Previous' }).click();
    await expect(pageInput).toHaveValue('1');
  });

  test('zoom buttons and Ctrl+wheel update the zoom field', async ({ page }) => {
    await openDemo(page);
    // the demo uses page-width, so the page is as wide as the viewport times zoom
    const widthRatio = () =>
      page.locator('pdf-viewer .ng2-pdf-viewer-container').evaluate((c) => {
        const p = c.querySelector('.page')!.getBoundingClientRect().width;
        return p / c.clientWidth;
      });
    await expect.poll(widthRatio).toBeCloseTo(1, 2);
    const zoomField = page.locator('mat-form-field', { has: zoomInput(page) });
    await zoomField.locator('xpath=following-sibling::button[1]').click();
    await expect(zoomInput(page)).toHaveValue('1.1');
    await expect.poll(widthRatio).toBeCloseTo(1.1, 2);

    const box = (await page.locator('pdf-viewer').boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.keyboard.down('Control');
    await page.mouse.wheel(0, -100);
    await page.keyboard.up('Control');
    await expect
      .poll(async () => Number(await zoomInput(page).inputValue()))
      .toBeCloseTo(1.21, 5);
    await expect.poll(widthRatio).toBeCloseTo(1.21, 2);
  });

  test('search highlights matches', async ({ page }) => {
    await openDemo(page);
    await loadUrl(page, '/e2e-fixtures/multipage.pdf');
    await waitForFixture(page);
    await page.locator('#pdfQueryInput').fill('needle');
    await expect(
      page.locator('pdf-viewer .page[data-page-number="1"] .textLayer .highlight'),
    ).toHaveCount(2);
  });
});
