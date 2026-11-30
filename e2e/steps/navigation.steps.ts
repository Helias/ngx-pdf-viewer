import { DataTable } from 'playwright-bdd';

import { Then, When, expect } from './fixtures';

When('I scroll to the top of page {int}', async ({ harness }, n: number) => {
  const s = await harness.state();
  await harness.scrollTo(0, s.pages.find((p) => p.n === n)!.offsetTop);
});

When('I follow the outline item {string}', async ({ harness }, titles: string) => {
  await harness.page.evaluate(async (path) => {
    let items: any[] = await (window as any).harness.outline();
    const indexes: number[] = [];
    for (const title of path) {
      const i = items.findIndex((item) => item.title === title);
      if (i < 0) throw new Error(`No outline item "${title}"`);
      indexes.push(i);
      items = items[i].items;
    }
    await (window as any).harness.goToOutlineItem(indexes);
  }, titles.split(' > '));
});

When('the document finishes loading and rendering', async ({ harness }) => {
  await harness.waitForEvent('after-load-complete');
  await harness.waitForEvent('page-rendered');
  await harness.settle();
});

Then('pageChange emits {int}', async ({ harness }, n: number) => {
  await expect
    .poll(async () => (await harness.events('pageChange')).map((e) => e.value))
    .toContain(n);
});

Then('the last pageChange is {int}', async ({ harness }, n: number) => {
  const changes = await harness.waitForEvent('pageChange');
  expect(changes[changes.length - 1].value).toBe(n);
});

Then('only page {int} is visible', async ({ harness }, n: number) => {
  const visible = harness.page.locator('#viewer .page:visible');
  await expect(visible).toHaveCount(1);
  await expect(visible).toHaveAttribute('data-page-number', String(n));
});

Then('{int} page(s) is/are visible', async ({ harness }, count: number) => {
  await expect(harness.page.locator('#viewer .page:visible')).toHaveCount(count);
});

Then('the outline is:', async ({ harness }, table: DataTable) => {
  const outline = await harness.page.evaluate(async () => {
    const items = await (window as any).harness.outline();
    return items.map((i: any) => ({
      title: i.title,
      children: i.items.map((c: any) => c.title),
    }));
  });
  expect(outline).toEqual(
    table.raw().map(([title, ...children]) => ({
      title,
      children: children.filter(Boolean),
    })),
  );
});

Then('the top of the viewport is inside page {int}', async ({ harness }, n: number) => {
  const s = await harness.state();
  const page = s.pages.find((p) => p.n === n)!;
  expect(s.scrollTop).toBeGreaterThanOrEqual(page.offsetTop - 15);
  expect(s.scrollTop).toBeLessThan(page.offsetTop + page.height);
});
