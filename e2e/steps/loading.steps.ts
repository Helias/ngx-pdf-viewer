import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { FIXTURES_DIR, Given, MULTIPAGE, Then, When, expect } from './fixtures';

Given('the harness is open with the viewer hidden', async ({ harness }) => {
  await harness.open({ src: MULTIPAGE, hidden: true });
});

// a plain DOM change: nothing tells Angular to run change detection
When('the viewer is shown from outside Angular', async ({ harness }) => {
  await harness.page.evaluate(() => {
    document.getElementById('viewer')!.style.display = '';
  });
});

Then('the page reported no errors', async ({ harness }) => {
  expect(await harness.errors()).toEqual([]);
});

When('I load {string} as bytes', async ({ harness }, url: string) => {
  await harness.page.evaluate((u) => (window as any).harness.loadBytes(u), url);
});

Then('after-load-complete reports {int} pages', async ({ harness }, numPages: number) => {
  const [loaded] = await harness.waitForEvent('after-load-complete');
  expect(loaded.value).toEqual({ numPages });
});

Then(
  'the last on-progress event reports the full size of {string}',
  async ({ harness }, file: string) => {
    const size = readFileSync(join(FIXTURES_DIR, file)).length;
    const progress = await harness.events('on-progress');
    expect(progress.length).toBeGreaterThan(0);
    expect(progress[progress.length - 1].value).toEqual({ loaded: size, total: size });
  },
);

Then('the canvas of page {int} is visible and not empty', async ({ harness }, n: number) => {
  const canvas = harness.page.locator(`#viewer .page[data-page-number="${n}"] canvas`);
  await expect(canvas).toBeVisible();
  const dims = await canvas.evaluate((c: HTMLCanvasElement) => [c.width, c.height]);
  expect(dims[0]).toBeGreaterThan(0);
  expect(dims[1]).toBeGreaterThan(0);
});

Then('error {int} is a {string}', async ({ harness }, n: number, name: string) => {
  const errors = await harness.waitForEvent('error', n);
  expect((errors[n - 1].value as any).name).toBe(name);
});

Then(
  'error {int} is named like {string}',
  async ({ harness }, n: number, pattern: string) => {
    const errors = await harness.waitForEvent('error', n);
    expect((errors[n - 1].value as any).name).toMatch(new RegExp(`^(${pattern})$`));
  },
);
