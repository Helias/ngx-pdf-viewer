import { join } from 'node:path';

import { FIXTURES_DIR, Given, Then, When, expect } from './fixtures';

Given('the demo app is open', async ({ demoPage }) => {
  await demoPage.open();
});

When('I turn off {string}', async ({ demoPage }, label: string) => {
  await demoPage.toggle(label).click();
});

When('I type {string} into the URL field', async ({ demoPage }, url: string) => {
  await demoPage.urlInput.fill(url);
});

When('I pick {string} from disk', async ({ demoPage }, file: string) => {
  await demoPage.fileInput.setInputFiles(join(FIXTURES_DIR, file));
});

When('I will answer the password prompt with {string}', async ({ demoPage }, password: string) => {
  demoPage.answerPasswordPrompt(password);
});

When('I click {string}', async ({ demoPage }, label: string) => {
  await demoPage.button(label).click();
});

When('I click the zoom-in button', async ({ demoPage }) => {
  await demoPage.zoomIn.click();
});

When('I zoom in with Ctrl+wheel over the demo viewer', async ({ demoPage }) => {
  await demoPage.ctrlWheelIn();
});

When('I search the demo for {string}', async ({ demoPage }, query: string) => {
  await demoPage.searchInput.fill(query);
});

Then('the demo text layer is not empty', async ({ demoPage }) => {
  await expect(demoPage.viewer.textLayer().first()).not.toBeEmpty();
});

Then('the demo shows the fixture document', async ({ demoPage }) => {
  await expect(demoPage.viewer.textLayer().first()).toContainText('alpha marker text');
});

Then('the page count reads {string}', async ({ demoPage }, text: string) => {
  await expect(demoPage.pageCount).toHaveText(text);
});

Then('the page field reads {string}', async ({ demoPage }, value: string) => {
  await expect(demoPage.pageInput).toHaveValue(value);
});

Then('the demo shows page {int}', async ({ demoPage }, n: number) => {
  await expect(demoPage.viewer.visiblePages).toHaveAttribute('data-page-number', String(n));
});

Then('the zoom field reads {string}', async ({ demoPage }, value: string) => {
  await expect(demoPage.zoomInput).toHaveValue(value);
});

Then('the zoom field becomes {float}', async ({ demoPage }, zoom: number) => {
  await expect
    .poll(async () => Number(await demoPage.zoomInput.inputValue()))
    .toBeCloseTo(zoom, 5);
});

Then(
  'the demo page is {float} times as wide as the viewport',
  async ({ demoPage }, factor: number) => {
    await expect.poll(() => demoPage.widthRatio()).toBeCloseTo(factor, 2);
  },
);

Then(
  'the demo highlights {int} matches on page {int}',
  async ({ demoPage }, count: number, n: number) => {
    await expect(demoPage.viewer.highlights(n)).toHaveCount(count);
  },
);
