import { DataTable } from 'playwright-bdd';

import { Given, Then, When, expect, parseConfig, parseValue } from './fixtures';

Given('the viewer is loaded', async ({ harness }) => {
  await harness.load();
});

Given('the viewer is loaded with:', async ({ harness }, table: DataTable) => {
  await harness.load(parseConfig(table.rowsHash()));
});

Given('the harness is open without a document', async ({ harness }) => {
  await harness.open();
});

Given('the harness is open with src {string}', async ({ harness }, src: string) => {
  await harness.open({ src });
});

Given('the recorded events are cleared', async ({ harness }) => {
  await harness.clearEvents();
});

When('I set {word} to {word}', async ({ harness }, key: string, value: string) => {
  await harness.set({ [key]: parseValue(value) });
});

When(
  'I set {word} to {word} and wait for the re-layout',
  async ({ harness }, key: string, value: string) => {
    await harness.relayout(() => harness.set({ [key]: parseValue(value) }));
  },
);

When(
  'I switch to the protected document with password {string}',
  async ({ harness }, password: string) => {
    await harness.set({ src: { url: 'fixtures/protected.pdf', password } as any });
  },
);

When('I wait {int} ms', async ({ page }, ms: number) => {
  await page.waitForTimeout(ms);
});

When('the viewer settles', async ({ harness }) => {
  await harness.settle();
});

When('I scroll the viewer to {int}, {int}', async ({ harness }, left: number, top: number) => {
  await harness.scrollTo(left, top);
});

When('I note the viewport centre', async ({ harness, world }) => {
  world.center = await harness.centerRatio();
});

When('I note the layout', async ({ harness, world }) => {
  world.layout = await harness.state();
});

Then('{word} is emitted', async ({ harness }, type: string) => {
  await harness.waitForEvent(type);
});

Then(
  '{word} was emitted {int} time(s)',
  async ({ harness }, type: string, count: number) => {
    expect(await harness.events(type)).toHaveLength(count);
  },
);

Then(
  '{word} was emitted for page {int}',
  async ({ harness }, type: string, pageNumber: number) => {
    const events = await harness.waitForEvent(type);
    expect(events.map((e) => (e.value as any).pageNumber)).toContain(pageNumber);
  },
);

Then('the viewer has {int} pages', async ({ harness }, count: number) => {
  await expect(harness.page.locator('#viewer .page')).toHaveCount(count);
});

Then('the text layer shows {string}', async ({ harness }, text: string) => {
  await expect(harness.page.locator('#viewer .textLayer').first()).toContainText(text);
});

Then(
  'the text layer of page {int} shows {string}',
  async ({ harness }, n: number, text: string) => {
    await expect(
      harness.page.locator(`#viewer .page[data-page-number="${n}"] .textLayer`),
    ).toContainText(text);
  },
);

Then('the current page is {int}', async ({ harness }, n: number) => {
  expect((await harness.state()).currentPage).toBe(n);
});

Then('the current page becomes {int}', async ({ harness }, n: number) => {
  await expect.poll(async () => (await harness.state()).currentPage).toBe(n);
});

Then("the host's page is {int}", async ({ harness }, n: number) => {
  expect((await harness.config()).page).toBe(n);
});

Then("the host's page becomes {int}", async ({ harness }, n: number) => {
  await expect.poll(async () => (await harness.config()).page).toBe(n);
});

Then('the viewer is scrolled to the top of page {int}', async ({ harness }, n: number) => {
  const s = await harness.state();
  const page = s.pages.find((p) => p.n === n)!;
  expect(Math.abs(s.scrollTop - page.offsetTop)).toBeLessThan(15);
});
