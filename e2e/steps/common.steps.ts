import { DataTable } from 'playwright-bdd';

import { Given, Then, When, expect, parseConfig, parseValue } from './fixtures';

Given('the viewer is loaded', async ({ harnessPage }) => {
  await harnessPage.load();
});

Given('the viewer is loaded with:', async ({ harnessPage }, table: DataTable) => {
  await harnessPage.load(parseConfig(table.rowsHash()));
});

Given('the harness is open without a document', async ({ harnessPage }) => {
  await harnessPage.open();
});

Given('the harness is open with src {string}', async ({ harnessPage }, src: string) => {
  await harnessPage.open({ src });
});

Given('the recorded events are cleared', async ({ harnessPage }) => {
  await harnessPage.clearEvents();
});

When('I set {word} to {word}', async ({ harnessPage }, key: string, value: string) => {
  await harnessPage.set({ [key]: parseValue(value) });
});

When(
  'I set {word} to {word} and wait for the re-layout',
  async ({ harnessPage }, key: string, value: string) => {
    await harnessPage.relayout(() => harnessPage.set({ [key]: parseValue(value) }));
  },
);

When(
  'I switch to the protected document with password {string}',
  async ({ harnessPage }, password: string) => {
    await harnessPage.set({ src: { url: 'fixtures/protected.pdf', password } as any });
  },
);

When('I wait {int} ms', async ({ page }, ms: number) => {
  await page.waitForTimeout(ms);
});

When('the viewer settles', async ({ harnessPage }) => {
  await harnessPage.settle();
});

When('I scroll the viewer to {int}, {int}', async ({ harnessPage }, left: number, top: number) => {
  await harnessPage.scrollTo(left, top);
});

When('I note the viewport centre', async ({ harnessPage, world }) => {
  world.center = await harnessPage.centerRatio();
});

When('I note the layout', async ({ harnessPage, world }) => {
  world.layout = await harnessPage.state();
});

Then('{word} is emitted', async ({ harnessPage }, type: string) => {
  await harnessPage.waitForEvent(type);
});

Then(
  '{word} was emitted {int} time(s)',
  async ({ harnessPage }, type: string, count: number) => {
    expect(await harnessPage.events(type)).toHaveLength(count);
  },
);

Then(
  '{word} was emitted for page {int}',
  async ({ harnessPage }, type: string, pageNumber: number) => {
    const events = await harnessPage.waitForEvent(type);
    expect(events.map((e) => (e.value as any).pageNumber)).toContain(pageNumber);
  },
);

Then('the viewer has {int} pages', async ({ harnessPage }, count: number) => {
  await expect(harnessPage.viewer.pages).toHaveCount(count);
});

Then('the text layer shows {string}', async ({ harnessPage }, text: string) => {
  await expect(harnessPage.viewer.textLayer().first()).toContainText(text);
});

Then(
  'the text layer of page {int} shows {string}',
  async ({ harnessPage }, n: number, text: string) => {
    await expect(harnessPage.viewer.textLayer(n)).toContainText(text);
  },
);

Then('the current page is {int}', async ({ harnessPage }, n: number) => {
  expect((await harnessPage.state()).currentPage).toBe(n);
});

Then('the current page becomes {int}', async ({ harnessPage }, n: number) => {
  await expect.poll(async () => (await harnessPage.state()).currentPage).toBe(n);
});

Then("the host's page is {int}", async ({ harnessPage }, n: number) => {
  expect((await harnessPage.config()).page).toBe(n);
});

Then("the host's page becomes {int}", async ({ harnessPage }, n: number) => {
  await expect.poll(async () => (await harnessPage.config()).page).toBe(n);
});

Then('the viewer is scrolled to the top of page {int}', async ({ harnessPage }, n: number) => {
  const s = await harnessPage.state();
  const page = s.pages.find((p) => p.n === n)!;
  expect(Math.abs(s.scrollTop - page.offsetTop)).toBeLessThan(15);
});
