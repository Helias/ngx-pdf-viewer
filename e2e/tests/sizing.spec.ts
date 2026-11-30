import { PAGE_HEIGHT_PX, PAGE_WIDTH_PX, expect, test } from './support';

const near = (actual: number, expected: number, tolerance = 2) =>
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tolerance);

test.describe('sizing', () => {
  test('original-size renders the page at its natural size times zoom', async ({
    harness,
  }) => {
    await harness.load();
    let s = await harness.state();
    expect(s.scale).toBeCloseTo(1, 5);
    near(s.pages[0].width, PAGE_WIDTH_PX);
    near(s.pages[0].height, PAGE_HEIGHT_PX);

    await harness.load({ zoom: 1.5 });
    s = await harness.state();
    expect(s.scale).toBeCloseTo(1.5, 5);
    near(s.pages[0].width, PAGE_WIDTH_PX * 1.5);
  });

  test('zoom-scale page-width fits the container width', async ({ harness }) => {
    await harness.load({ originalSize: false, zoomScale: 'page-width' });
    const s = await harness.state();
    near(s.pages[0].width, s.clientWidth);
  });

  test('zoom-scale page-width multiplies by zoom', async ({ harness }) => {
    await harness.load({ originalSize: false, zoomScale: 'page-width', zoom: 2 });
    const s = await harness.state();
    near(s.pages[0].width, s.clientWidth * 2, 3);
  });

  test('zoom-scale page-height fits the container height', async ({ harness }) => {
    await harness.load({
      originalSize: false,
      zoomScale: 'page-height',
      width: '400px',
      height: '900px',
    });
    const s = await harness.state();
    near(s.pages[0].height, s.clientHeight);
    expect(s.pages[0].width).toBeGreaterThan(s.clientWidth);
  });

  test('zoom-scale page-fit fits the whole page in both directions', async ({
    harness,
  }) => {
    // narrow, tall container: width is the binding constraint
    await harness.load({
      originalSize: false,
      zoomScale: 'page-fit',
      width: '400px',
      height: '900px',
    });
    let s = await harness.state();
    near(s.pages[0].width, s.clientWidth);
    expect(s.pages[0].height).toBeLessThanOrEqual(s.clientHeight + 1);

    // wide, short container: height is the binding constraint
    await harness.load({
      originalSize: false,
      zoomScale: 'page-fit',
      width: '900px',
      height: '400px',
    });
    s = await harness.state();
    near(s.pages[0].height, s.clientHeight);
    expect(s.pages[0].width).toBeLessThanOrEqual(s.clientWidth + 1);
  });

  test('switching zoom-scale at runtime re-lays out the pages', async ({ harness }) => {
    await harness.load({
      originalSize: false,
      zoomScale: 'page-width',
      width: '900px',
      height: '400px',
    });
    near((await harness.state()).pages[0].width, (await harness.state()).clientWidth);
    await harness.relayout(() => harness.set({ zoomScale: 'page-height' }));
    const s = await harness.state();
    near(s.pages[0].height, s.clientHeight);
  });

  test('fit-to-page shrinks an original-size page wider than the container', async ({
    harness,
  }) => {
    await harness.load({ zoom: 2 });
    near((await harness.state()).pages[0].width, PAGE_WIDTH_PX * 2);

    await harness.load({ zoom: 2, fitToPage: true });
    const s = await harness.state();
    near(s.pages[0].width, s.clientWidth * 2, 3);
    expect(s.pages[0].width).toBeLessThan(PAGE_WIDTH_PX * 2);
  });

  for (const autoresize of [true, false]) {
    test(`autoresize=${autoresize} ${autoresize ? 'follows' : 'ignores'} window resizes`, async ({
      harness,
    }) => {
      await harness.load({
        originalSize: false,
        zoomScale: 'page-width',
        width: '100%',
        autoresize,
      });
      const before = await harness.state();
      near(before.pages[0].width, before.clientWidth);

      if (autoresize) {
        await harness.relayout(() =>
          harness.page.setViewportSize({ width: 700, height: 800 }),
        );
      } else {
        await harness.page.setViewportSize({ width: 700, height: 800 });
        // resize is debounced by 100ms, then the zoom update by 150ms
        await harness.page.waitForTimeout(600);
        expect(await harness.events('zoomChange')).toHaveLength(1);
      }
      const after = await harness.state();
      expect(after.clientWidth).toBeLessThan(before.clientWidth);
      if (autoresize) {
        near(after.pages[0].width, after.clientWidth);
      } else {
        near(after.pages[0].width, before.pages[0].width);
      }
    });
  }
});
