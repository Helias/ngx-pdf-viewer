import { CDPSession } from '@playwright/test';

import { Harness, expect, test } from './support';

const WHEEL_STEP = 1.1;

async function zoomValues(harness: Harness): Promise<number[]> {
  return (await harness.events('zoomChange')).map((e) => e.value as number);
}

test.describe('zoom input', () => {
  test('zoom scales the pages and emits zoomChange', async ({ harness }) => {
    await harness.load();
    await harness.relayout(() => harness.set({ zoom: 2 }));
    const s = await harness.state();
    expect(s.scale).toBeCloseTo(2, 5);
    expect(s.pages[0].width).toBeCloseTo(816 * 2, 0);
    expect(await zoomValues(harness)).toContain(2);
  });

  test('non-positive zoom is ignored', async ({ harness }) => {
    await harness.load({ zoom: 1.5 });
    await harness.set({ zoom: 0 });
    await harness.set({ zoom: -1 });
    await harness.page.waitForTimeout(400);
    await harness.settle();
    const s = await harness.state();
    expect(s.zoom).toBeCloseTo(1.5, 5);
    expect(s.scale).toBeCloseTo(1.5, 5);
  });

  test('minZoom and maxZoom clamp the zoom input', async ({ harness }) => {
    await harness.load({ minZoom: 0.5, maxZoom: 2 });
    await harness.relayout(() => harness.set({ zoom: 5 }));
    expect((await harness.state()).scale).toBeCloseTo(2, 5);
    await expect.poll(async () => (await harness.config()).zoom).toBeCloseTo(2, 5);

    await harness.relayout(() => harness.set({ zoom: 0.1 }));
    expect((await harness.state()).scale).toBeCloseTo(0.5, 5);
    await expect.poll(async () => (await harness.config()).zoom).toBeCloseTo(0.5, 5);
  });
});

test.describe('mouse wheel zoom', () => {
  test('Ctrl+wheel zooms in and out by 10% per step', async ({ harness }) => {
    await harness.load();
    await harness.relayout(() => harness.ctrlWheel(-100));
    let s = await harness.state();
    expect(s.zoom).toBeCloseTo(WHEEL_STEP, 5);
    expect(s.scale).toBeCloseTo(WHEEL_STEP, 5);
    // [(zoom)] is two-way: the host sees the new value
    expect((await harness.config()).zoom).toBeCloseTo(WHEEL_STEP, 5);

    await harness.relayout(() => harness.ctrlWheel(100));
    s = await harness.state();
    expect(s.zoom).toBeCloseTo(WHEEL_STEP * 0.9, 5);
    expect(s.scale).toBeCloseTo(WHEEL_STEP * 0.9, 5);
  });

  test('wheel without Ctrl scrolls instead of zooming', async ({ harness }) => {
    await harness.load();
    const { x, y } = await harness.containerCenter();
    await harness.page.mouse.move(x, y);
    await harness.page.mouse.wheel(0, 300);
    await expect.poll(async () => (await harness.state()).scrollTop).toBeGreaterThan(0);
    await harness.page.waitForTimeout(300);
    expect((await harness.state()).zoom).toBe(1);
    expect(await zoomValues(harness)).toEqual([1]);
  });

  test('isWheelCtrlZoom=false zooms with the plain wheel', async ({ harness }) => {
    await harness.load({ isWheelCtrlZoom: false });
    const { x, y } = await harness.containerCenter();
    await harness.page.mouse.move(x, y);
    const before = await harness.centerRatio();
    await harness.relayout(() => harness.page.mouse.wheel(0, -100));
    expect((await harness.state()).zoom).toBeCloseTo(WHEEL_STEP, 5);
    // the wheel did not also scroll the document
    expect((await harness.centerRatio()).y).toBeCloseTo(before.y, 2);
  });

  test('isWheelZoom=false disables wheel zoom', async ({ harness }) => {
    await harness.load({ isWheelZoom: false });
    await harness.ctrlWheel(-100, 3);
    await harness.page.waitForTimeout(400);
    expect((await harness.state()).zoom).toBe(1);
    expect(await zoomValues(harness)).toEqual([1]);
  });

  test('wheel zoom stops at maxZoom and minZoom', async ({ harness }) => {
    await harness.load({ minZoom: 0.8, maxZoom: 1.25 });
    await harness.relayout(() => harness.ctrlWheel(-100, 5));
    expect((await harness.state()).scale).toBeCloseTo(1.25, 5);

    await harness.relayout(() => harness.ctrlWheel(100, 10));
    expect((await harness.state()).scale).toBeCloseTo(0.8, 5);
  });

  test('a burst of wheel steps is debounced into one re-layout', async ({ harness }) => {
    await harness.load();
    await harness.clearEvents();
    const before = await harness.page.evaluate(() => performance.now());
    await harness.relayout(() => harness.ctrlWheel(-100, 5));
    const lastWheel = await harness.page.evaluate(() => performance.now());

    const expected = WHEEL_STEP ** 5;
    const changes = await harness.events('zoomChange');
    // no intermediate value (1.1, 1.21, ...) was ever applied
    for (const c of changes) expect(c.value as number).toBeCloseTo(expected, 5);
    // the first re-layout waits the 150ms debounce after the last wheel step
    expect(changes[0].t - before).toBeGreaterThanOrEqual(150);
    expect(changes[0].t).toBeLessThanOrEqual(lastWheel + 1000);
    expect((await harness.state()).scale).toBeCloseTo(expected, 5);
  });

  test('wheel steps further apart than the debounce re-layout each time', async ({
    harness,
  }) => {
    await harness.load();
    await harness.clearEvents();
    await harness.relayout(() => harness.ctrlWheel(-100));
    await harness.relayout(() => harness.ctrlWheel(-100));
    const values = [...new Set(await zoomValues(harness))];
    expect(values).toHaveLength(2);
    expect(values[0]).toBeCloseTo(WHEEL_STEP, 5);
    expect(values[1]).toBeCloseTo(WHEEL_STEP ** 2, 5);
  });

  test('isOptimizeZoom keeps the viewport centred on the same spot', async ({
    harness,
  }) => {
    await harness.load({ zoom: 1.5 });
    await harness.scrollTo(200, 1500);
    await harness.settle();
    const before = await harness.centerRatio();
    expect((await harness.state()).currentPage).toBe(2);

    await harness.relayout(() => harness.ctrlWheel(-100, 3));
    const after = await harness.centerRatio();
    const s = await harness.state();
    expect(s.scale).toBeCloseTo(1.5 * WHEEL_STEP ** 3, 5);
    expect(after.x).toBeCloseTo(before.x, 2);
    expect(after.y).toBeCloseTo(before.y, 2);
    // the viewport did not jump back to the top-left corner or to the page top
    expect(s.scrollLeft).toBeGreaterThan(200);
    expect(s.scrollTop).toBeGreaterThan(1500);

    await harness.relayout(() => harness.ctrlWheel(100, 2));
    const back = await harness.centerRatio();
    expect(back.x).toBeCloseTo(before.x, 2);
    expect(back.y).toBeCloseTo(before.y, 2);
  });

  test('zoom from the input also keeps the viewport centred', async ({ harness }) => {
    await harness.load({ zoom: 1.5 });
    await harness.scrollTo(200, 1500);
    await harness.settle();
    const before = await harness.centerRatio();
    await harness.relayout(() => harness.set({ zoom: 2.5 }));
    const after = await harness.centerRatio();
    expect(after.x).toBeCloseTo(before.x, 2);
    expect(after.y).toBeCloseTo(before.y, 2);
  });

  test('with isOptimizeZoom and isWheelZoom off, zoom snaps to the page top', async ({
    harness,
  }) => {
    await harness.load({ zoom: 1.5, isOptimizeZoom: false, isWheelZoom: false });
    await harness.scrollTo(200, 1500);
    await harness.settle();
    await harness.relayout(() => harness.set({ zoom: 2.5 }));
    const s = await harness.state();
    const page2 = s.pages.find((p) => p.n === 2)!;
    expect(Math.abs(s.scrollTop - page2.offsetTop)).toBeLessThan(15);
  });
});

test.describe('touch pinch-to-zoom', () => {
  test.use({ hasTouch: true });

  async function pinch(
    harness: Harness,
    cdp: CDPSession,
    fromGap: number,
    toGap: number,
    steps = 8,
  ): Promise<void> {
    const { x, y } = await harness.containerCenter();
    const points = (gap: number) => [
      { x: x - gap / 2, y, id: 0 },
      { x: x + gap / 2, y, id: 1 },
    ];
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: points(fromGap),
    });
    for (let i = 1; i <= steps; i++) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: points(fromGap + ((toGap - fromGap) * i) / steps),
      });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }

  test('spreading two fingers zooms in by the distance ratio', async ({
    harness,
    page,
  }) => {
    await harness.load();
    const cdp = await page.context().newCDPSession(page);
    await harness.clearEvents();
    await harness.relayout(() => pinch(harness, cdp, 100, 200));
    const s = await harness.state();
    expect(s.zoom).toBeCloseTo(2, 2);
    expect(s.scale).toBeCloseTo(2, 2);
    // eight touchmoves, but debounced: only the final value was applied
    for (const v of await zoomValues(harness)) expect(v).toBeCloseTo(2, 2);
    expect((await harness.config()).zoom).toBeCloseTo(2, 2);
  });

  test('pinching two fingers together zooms out', async ({ harness, page }) => {
    await harness.load({ zoom: 2 });
    const cdp = await page.context().newCDPSession(page);
    await harness.relayout(() => pinch(harness, cdp, 300, 150));
    expect((await harness.state()).scale).toBeCloseTo(1, 2);
  });

  test('pinch zoom respects maxZoom and minZoom', async ({ harness, page }) => {
    await harness.load({ minZoom: 0.75, maxZoom: 1.5 });
    const cdp = await page.context().newCDPSession(page);
    await harness.relayout(() => pinch(harness, cdp, 100, 400));
    expect((await harness.state()).scale).toBeCloseTo(1.5, 5);
    await harness.relayout(() => pinch(harness, cdp, 400, 50));
    expect((await harness.state()).scale).toBeCloseTo(0.75, 5);
  });

  test('pinch zoom keeps the viewport centred', async ({ harness, page }) => {
    await harness.load({ zoom: 1.5 });
    await harness.scrollTo(200, 1500);
    await harness.settle();
    const before = await harness.centerRatio();
    const cdp = await page.context().newCDPSession(page);
    await harness.relayout(() => pinch(harness, cdp, 100, 150));
    const after = await harness.centerRatio();
    const s = await harness.state();
    expect(s.scale).toBeCloseTo(2.25, 2);
    expect(after.x).toBeCloseTo(before.x, 2);
    expect(after.y).toBeCloseTo(before.y, 2);
    expect(s.scrollTop).toBeGreaterThan(1500);
  });

  test('a one-finger drag does not zoom', async ({ harness, page }) => {
    await harness.load();
    const cdp = await page.context().newCDPSession(page);
    const { x, y } = await harness.containerCenter();
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x, y }],
    });
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x, y: y - 200 }],
    });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await harness.page.waitForTimeout(400);
    expect((await harness.state()).zoom).toBe(1);
    expect(await zoomValues(harness)).toEqual([1]);
  });
});

test.describe('pan', () => {
  test('enablePan drags the document with the mouse', async ({ harness }) => {
    await harness.load({ zoom: 2, enablePan: true });
    await harness.scrollTo(300, 300);
    const { x, y } = await harness.containerCenter();
    await harness.page.mouse.move(x, y);
    await harness.page.mouse.down();
    await harness.page.mouse.move(x - 100, y - 150, { steps: 5 });
    await harness.page.mouse.up();
    const s = await harness.state();
    expect(s.scrollLeft).toBe(400);
    expect(s.scrollTop).toBe(450);
    await expect(harness.container()).toHaveCSS('cursor', 'grab');
  });

  test('without enablePan, dragging does not scroll', async ({ harness }) => {
    await harness.load({ zoom: 2 });
    await harness.scrollTo(300, 300);
    const { x, y } = await harness.containerCenter();
    await harness.page.mouse.move(x, y);
    await harness.page.mouse.down();
    await harness.page.mouse.move(x - 100, y - 150, { steps: 5 });
    await harness.page.mouse.up();
    const s = await harness.state();
    expect(s.scrollLeft).toBe(300);
    expect(s.scrollTop).toBe(300);
  });
});
