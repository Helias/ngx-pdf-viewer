import { expect, test } from './support';

test.describe('page navigation', () => {
  test('page input scrolls to the page', async ({
    harness,
  }) => {
    await harness.load();
    await harness.set({ page: 2 });
    await expect.poll(async () => (await harness.state()).currentPage).toBe(2);
    const s = await harness.state();
    const page2 = s.pages.find((p) => p.n === 2)!;
    expect(Math.abs(s.scrollTop - page2.offsetTop)).toBeLessThan(15);
  });

  test('out-of-range page is clamped and emitted through pageChange', async ({
    harness,
  }) => {
    await harness.load();
    await harness.clearEvents();
    await harness.set({ page: 99 });
    await expect
      .poll(async () => (await harness.events('pageChange')).map((e) => e.value))
      .toContain(3);
    expect((await harness.config()).page).toBe(3);
    expect((await harness.state()).currentPage).toBe(3);
  });

  test('scrolling the document emits pageChange', async ({ harness }) => {
    await harness.load();
    await harness.clearEvents();
    const s = await harness.state();
    const page3 = s.pages.find((p) => p.n === 3)!;
    await harness.scrollTo(0, page3.offsetTop);
    const changes = await harness.waitForEvent('pageChange');
    expect(changes[changes.length - 1].value).toBe(3);
    await expect.poll(async () => (await harness.config()).page).toBe(3);
  });

  test('show-all=false shows a single page at a time', async ({ harness }) => {
    await harness.load({ showAll: false });
    const visiblePages = harness.page.locator('#viewer .page:visible');
    await expect(visiblePages).toHaveCount(1);
    await expect(visiblePages).toHaveAttribute('data-page-number', '1');

    await harness.set({ page: 2 });
    await expect(visiblePages).toHaveCount(1);
    await expect(visiblePages).toHaveAttribute('data-page-number', '2');
  });

  test('switching show-all at runtime rebuilds the viewer', async ({ harness }) => {
    await harness.load();
    await expect(harness.page.locator('#viewer .page:visible')).toHaveCount(3);
    await harness.set({ showAll: false });
    await expect(harness.page.locator('#viewer .page:visible')).toHaveCount(1);
    await harness.set({ showAll: true });
    await expect(harness.page.locator('#viewer .page:visible')).toHaveCount(3);
  });

  test('outline is exposed and its destinations navigate', async ({ harness }) => {
    await harness.load();
    const outline = await harness.page.evaluate(async () => {
      const items = await (window as any).harness.outline();
      return items.map((i: any) => ({
        title: i.title,
        children: i.items.map((c: any) => c.title),
      }));
    });
    expect(outline).toEqual([
      { title: 'Chapter 1', children: [] },
      { title: 'Chapter 2', children: ['Section 2.1'] },
    ]);

    await harness.clearEvents();
    await harness.page.evaluate(() => (window as any).harness.goToOutlineItem([1, 0]));
    await expect.poll(async () => (await harness.state()).currentPage).toBe(3);
    await expect
      .poll(async () => (await harness.events('pageChange')).map((e) => e.value))
      .toContain(3);
  });

  test('stick-to-page keeps the selected page after a re-layout', async ({
    harness,
  }) => {
    await harness.load({ stickToPage: true, originalSize: false });
    await harness.set({ page: 2 });
    await expect.poll(async () => (await harness.state()).currentPage).toBe(2);
    await harness.relayout(() => harness.set({ zoom: 1.5 }));
    const s = await harness.state();
    expect(s.currentPage).toBe(2);
    const page2 = s.pages.find((p) => p.n === 2)!;
    expect(s.scrollTop).toBeGreaterThanOrEqual(page2.offsetTop - 15);
    expect(s.scrollTop).toBeLessThan(page2.offsetTop + page2.height);
  });

  test('a page set while the document is still loading is applied once it loads', async ({
    harness,
  }) => {
    // Known bug: ngOnChanges ignores `page` while `_pdf` is unset, and after
    // loading the viewer starts at the page captured in setupViewer(). The
    // demo hits this when "Next" is clicked during a reload. Remove
    // test.fail() once fixed.
    test.fail();
    await harness.load({ showAll: false });
    await harness.clearEvents();
    await harness.set({ src: { url: 'fixtures/protected.pdf', password: 'secret' } as any });
    await harness.set({ page: 2 });
    await harness.waitForEvent('after-load-complete');
    await harness.waitForEvent('page-rendered');
    await harness.settle();
    expect((await harness.config()).page).toBe(2);
    await expect(harness.page.locator('#viewer .page:visible')).toHaveAttribute(
      'data-page-number',
      '2',
      { timeout: 2000 },
    );
  });
});
