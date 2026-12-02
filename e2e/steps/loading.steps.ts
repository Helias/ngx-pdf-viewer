import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { FIXTURES_DIR, Given, MULTIPAGE, Then, When, expect } from './fixtures';

Given('the harness is open with the viewer hidden', async ({ harnessPage }) => {
  await harnessPage.open({ src: MULTIPAGE, hidden: true });
});

// a plain DOM change: nothing tells Angular to run change detection
When('the viewer is shown from outside Angular', async ({ harnessPage }) => {
  await harnessPage.showViewerOutsideAngular();
});

Then('the page reported no errors', async ({ harnessPage }) => {
  expect(await harnessPage.errors()).toEqual([]);
});

When('I load {string} as bytes', async ({ harnessPage }, url: string) => {
  await harnessPage.loadBytes(url);
});

Then('after-load-complete reports {int} pages', async ({ harnessPage }, numPages: number) => {
  const [loaded] = await harnessPage.waitForEvent('after-load-complete');
  expect(loaded.value).toEqual({ numPages });
});

Then(
  'the last on-progress event reports the full size of {string}',
  async ({ harnessPage }, file: string) => {
    const size = readFileSync(join(FIXTURES_DIR, file)).length;
    const progress = await harnessPage.events('on-progress');
    expect(progress.length).toBeGreaterThan(0);
    expect(progress[progress.length - 1].value).toEqual({ loaded: size, total: size });
  },
);

Then('the canvas of page {int} is visible and not empty', async ({ harnessPage }, n: number) => {
  const canvas = harnessPage.viewer.canvas(n);
  await expect(canvas).toBeVisible();
  const dims = await canvas.evaluate((c: HTMLCanvasElement) => [c.width, c.height]);
  expect(dims[0]).toBeGreaterThan(0);
  expect(dims[1]).toBeGreaterThan(0);
});

Then('error {int} is a {string}', async ({ harnessPage }, n: number, name: string) => {
  const errors = await harnessPage.waitForEvent('error', n);
  expect((errors[n - 1].value as any).name).toBe(name);
});

Then(
  'error {int} is named like {string}',
  async ({ harnessPage }, n: number, pattern: string) => {
    const errors = await harnessPage.waitForEvent('error', n);
    expect((errors[n - 1].value as any).name).toMatch(new RegExp(`^(${pattern})$`));
  },
);
