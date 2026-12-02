import { DataTable } from 'playwright-bdd';

import { Then, When, expect } from './fixtures';

When('I scroll to the top of page {int}', async ({ harnessPage }, n: number) => {
  const s = await harnessPage.state();
  await harnessPage.scrollTo(0, s.pages.find((p) => p.n === n)!.offsetTop);
});

When('I follow the outline item {string}', async ({ harnessPage }, titles: string) => {
  await harnessPage.followOutline(titles.split(' > '));
});

When('the document finishes loading and rendering', async ({ harnessPage }) => {
  await harnessPage.waitForEvent('after-load-complete');
  await harnessPage.waitForEvent('page-rendered');
  await harnessPage.settle();
});

Then('pageChange emits {int}', async ({ harnessPage }, n: number) => {
  await expect
    .poll(async () => (await harnessPage.events('pageChange')).map((e) => e.value))
    .toContain(n);
});

Then('the last pageChange is {int}', async ({ harnessPage }, n: number) => {
  const changes = await harnessPage.waitForEvent('pageChange');
  expect(changes[changes.length - 1].value).toBe(n);
});

Then('only page {int} is visible', async ({ harnessPage }, n: number) => {
  const visible = harnessPage.viewer.visiblePages;
  await expect(visible).toHaveCount(1);
  await expect(visible).toHaveAttribute('data-page-number', String(n));
});

Then('{int} page(s) is/are visible', async ({ harnessPage }, count: number) => {
  await expect(harnessPage.viewer.visiblePages).toHaveCount(count);
});

Then('the outline is:', async ({ harnessPage }, table: DataTable) => {
  expect(await harnessPage.outline()).toEqual(
    table.raw().map(([title, ...children]) => ({
      title,
      children: children.filter(Boolean),
    })),
  );
});

Then('the top of the viewport is inside page {int}', async ({ harnessPage }, n: number) => {
  const s = await harnessPage.state();
  const page = s.pages.find((p) => p.n === n)!;
  expect(s.scrollTop).toBeGreaterThanOrEqual(page.offsetTop - 15);
  expect(s.scrollTop).toBeLessThan(page.offsetTop + page.height);
});
