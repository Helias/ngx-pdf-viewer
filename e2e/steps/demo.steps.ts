import { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { DEMO_URL, FIXTURES_DIR, Given, Then, When, expect } from './fixtures';

const zoomInput = (page: Page) => page.locator('input[placeholder="Zoom"]');

/** Page width over container width; the demo uses page-width, so this is the zoom. */
const widthRatio = (page: Page) =>
  page.locator('pdf-viewer .ng2-pdf-viewer-container').evaluate((c) => {
    const p = c.querySelector('.page')!.getBoundingClientRect().width;
    return p / c.clientWidth;
  });

Given('the demo app is open', async ({ page }) => {
  await page.route('**/e2e-fixtures/*.pdf', (route) =>
    route.fulfill({
      body: readFileSync(
        join(FIXTURES_DIR, new URL(route.request().url()).pathname.split('/').pop()!),
      ),
      contentType: 'application/pdf',
    }),
  );
  await page.goto(DEMO_URL);
  await expect(page.locator('pdf-viewer .page canvas').first()).toBeVisible();
});

When('I turn off {string}', async ({ page }, label: string) => {
  await page.locator('mat-slide-toggle', { hasText: label }).locator('button').click();
});

When('I type {string} into the URL field', async ({ page }, url: string) => {
  await page.locator('input[placeholder="Set URL of the PDF file"]').fill(url);
});

When('I pick {string} from disk', async ({ page }, file: string) => {
  await page.locator('#file').setInputFiles(join(FIXTURES_DIR, file));
});

When('I will answer the password prompt with {string}', async ({ page }, password: string) => {
  page.once('dialog', (dialog) => dialog.accept(password));
});

When('I click {string}', async ({ page }, name: string) => {
  await page.getByRole('button', { name }).click();
});

When('I click the zoom-in button', async ({ page }) => {
  const zoomField = page.locator('mat-form-field', { has: zoomInput(page) });
  await zoomField.locator('xpath=following-sibling::button[1]').click();
});

When('I zoom in with Ctrl+wheel over the demo viewer', async ({ page }) => {
  const box = (await page.locator('pdf-viewer').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -100);
  await page.keyboard.up('Control');
});

When('I search the demo for {string}', async ({ page }, query: string) => {
  await page.locator('#pdfQueryInput').fill(query);
});

Then('the demo text layer is not empty', async ({ page }) => {
  await expect(page.locator('pdf-viewer .textLayer').first()).not.toBeEmpty();
});

Then('the demo shows the fixture document', async ({ page }) => {
  await expect(page.locator('pdf-viewer .textLayer').first()).toContainText(
    'alpha marker text',
  );
});

Then('the page count reads {string}', async ({ page }, text: string) => {
  await expect(page.locator('mat-drawer').getByText(/^of \d+$/)).toHaveText(text);
});

Then('the page field reads {string}', async ({ page }, value: string) => {
  await expect(page.locator('input[placeholder="Page"]')).toHaveValue(value);
});

Then('the demo shows page {int}', async ({ page }, n: number) => {
  await expect(page.locator('pdf-viewer .page:visible')).toHaveAttribute(
    'data-page-number',
    String(n),
  );
});

Then('the zoom field reads {string}', async ({ page }, value: string) => {
  await expect(zoomInput(page)).toHaveValue(value);
});

Then('the zoom field becomes {float}', async ({ page }, zoom: number) => {
  await expect
    .poll(async () => Number(await zoomInput(page).inputValue()))
    .toBeCloseTo(zoom, 5);
});

Then(
  'the demo page is {float} times as wide as the viewport',
  async ({ page }, factor: number) => {
    await expect.poll(() => widthRatio(page)).toBeCloseTo(factor, 2);
  },
);

Then(
  'the demo highlights {int} matches on page {int}',
  async ({ page }, count: number, n: number) => {
    await expect(
      page.locator(`pdf-viewer .page[data-page-number="${n}"] .textLayer .highlight`),
    ).toHaveCount(count);
  },
);
