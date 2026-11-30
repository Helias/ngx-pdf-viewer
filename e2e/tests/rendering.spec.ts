import { expect, test } from './support';

test.describe('rendering', () => {
  test('render-text builds a text layer and emits text-layer-rendered', async ({
    harness,
  }) => {
    await harness.load();
    const events = await harness.waitForEvent('text-layer-rendered');
    expect(events.map((e) => (e.value as any).pageNumber)).toContain(1);
    await expect(
      harness.page.locator('#viewer .page[data-page-number="1"] .textLayer'),
    ).toContainText('alpha marker text');
  });

  test('render-text=false skips the text layer, also when toggled at runtime', async ({
    harness,
  }) => {
    await harness.load({ renderText: false });
    await expect(harness.page.locator('#viewer .textLayer span')).toHaveCount(0);
    expect(await harness.events('text-layer-rendered')).toHaveLength(0);

    await harness.set({ renderText: true });
    await expect(
      harness.page.locator('#viewer .page[data-page-number="1"] .textLayer'),
    ).toContainText('alpha marker text');
    await harness.set({ renderText: false });
    await harness.settle();
    await expect(harness.page.locator('#viewer .textLayer span')).toHaveCount(0);
  });

  for (const [target, expected] of [
    ['blank', '_blank'],
    ['self', '_self'],
    ['parent', '_parent'],
    ['top', '_top'],
  ] as const) {
    test(`external-link-target=${target} sets target=${expected}`, async ({
      harness,
    }) => {
      await harness.load({ externalLinkTarget: target });
      const link = harness.page.locator(
        '#viewer .annotationLayer a[href="https://example.com/"]',
      );
      await expect(link).toHaveAttribute('target', expected);
    });
  }

  test('external-link-target=none leaves the target unset', async ({ harness }) => {
    await harness.load({ externalLinkTarget: 'none' });
    const link = harness.page.locator(
      '#viewer .annotationLayer a[href="https://example.com/"]',
    );
    await expect(link).toHaveCount(1);
    expect((await link.getAttribute('target')) ?? '').toBe('');
  });

  test('rotation turns the pages and ignores invalid angles', async ({ harness }) => {
    await harness.load();
    const before = (await harness.state()).pages[0];
    expect(before.height).toBeGreaterThan(before.width);

    await harness.set({ rotation: 90 });
    await expect
      .poll(async () => {
        const p = (await harness.state()).pages[0];
        return p.width > p.height;
      })
      .toBe(true);
    const canvas = await harness.page
      .locator('#viewer .page[data-page-number="1"] canvas')
      .evaluate((c: HTMLCanvasElement) => [c.width, c.height]);
    expect(canvas[0]).toBeGreaterThan(canvas[1]);

    const warnings: string[] = [];
    harness.page.on('console', (m) => warnings.push(m.text()));
    await harness.set({ rotation: 45 });
    await harness.settle();
    expect(warnings).toContain('Invalid pages rotation angle.');
    const after = (await harness.state()).pages[0];
    expect(after.width).toBeGreaterThan(after.height);
  });

  test('show-borders toggles the page borders', async ({ harness }) => {
    await harness.load();
    await expect(harness.page.locator('#viewer .pdfViewer')).toHaveClass(
      /removePageBorders/,
    );
    await harness.load({ showBorders: true });
    await expect(harness.page.locator('#viewer .pdfViewer')).not.toHaveClass(
      /removePageBorders/,
    );
  });

  test('find highlights every match through the find controller', async ({
    harness,
  }) => {
    await harness.load();
    await harness.page.evaluate(() => (window as any).harness.find('needle'));
    await expect
      .poll(() =>
        harness.page.evaluate(
          () => (window as any).harness.viewer.pdfFindController._matchesCountTotal,
        ),
      )
      .toBe(3);
    await expect(
      harness.page.locator('#viewer .page[data-page-number="1"] .textLayer .highlight'),
    ).toHaveCount(2);
    await expect(harness.page.locator('#viewer .textLayer .highlight.selected')).toHaveCount(1);

    await harness.page.evaluate(() => (window as any).harness.find('needle', true));
    await expect
      .poll(() =>
        harness.page.evaluate(
          () => (window as any).harness.viewer.pdfFindController.selected,
        ),
      )
      .toEqual({ pageIdx: 0, matchIdx: 1 });
  });
});
