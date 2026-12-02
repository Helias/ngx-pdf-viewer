import { Harness, PAGE_WIDTH_PX, Then, When, World, expect } from './fixtures';

async function ctrlWheel(
  harness: Harness,
  world: World,
  deltaY: number,
  times: number,
  options: Parameters<Harness['ctrlWheel']>[2] = {},
) {
  world.wheelStart = await harness.page.evaluate(() => performance.now());
  await harness.ctrlWheel(deltaY, times, options);
  world.wheelEnd = await harness.page.evaluate(() => performance.now());
}

async function wheel(harness: Harness, deltaY: number) {
  const { x, y } = await harness.containerCenter();
  await harness.page.mouse.move(x, y);
  await harness.page.mouse.wheel(0, deltaY);
}

async function pinch(harness: Harness, world: World, from: number, to: number) {
  world.cdp ??= await harness.page.context().newCDPSession(harness.page);
  await harness.pinch(world.cdp, from, to);
}

async function drag(harness: Harness, dx: number, dy: number) {
  const { x, y } = await harness.containerCenter();
  await harness.page.mouse.move(x, y);
  await harness.page.mouse.down();
  await harness.page.mouse.move(x + dx, y + dy, { steps: 5 });
  await harness.page.mouse.up();
}

When(
  'I zoom {direction} with Ctrl+wheel {int} time(s)',
  async ({ harness, world }, deltaY: number, times: number) => {
    await ctrlWheel(harness, world, deltaY, times);
  },
);

When(
  'I zoom {direction} with Ctrl+wheel {int} time(s) and wait for the re-layout',
  async ({ harness, world }, deltaY: number, times: number) => {
    // wheelEnd is taken before waiting, so it marks the last wheel step
    await harness.relayout(() => ctrlWheel(harness, world, deltaY, times));
  },
);

When(
  'I zoom {direction} with Ctrl+wheel {int} time(s) at {int}, {int} and wait for the re-layout',
  async ({ harness, world }, deltaY: number, times: number, x: number, y: number) => {
    const at = await harness.containerPoint(x, y);
    await harness.relayout(() => ctrlWheel(harness, world, deltaY, times, { at }));
  },
);

When(
  'I turn the Ctrl+wheel by {float} and wait for the re-layout',
  async ({ harness, world }, deltaY: number) => {
    await harness.relayout(() => ctrlWheel(harness, world, deltaY, 1));
  },
);

When(
  'I turn the Ctrl+wheel by {float} {int} times, {int} ms apart, and wait for the re-layout',
  async ({ harness, world }, deltaY: number, times: number, gapMs: number) => {
    await harness.relayout(async () => {
      world.wheelStart = await harness.page.evaluate(() => performance.now());
      await harness.ctrlWheelInPage(deltaY, times, gapMs);
      world.wheelEnd = await harness.page.evaluate(() => performance.now());
    });
  },
);

When(
  'I pinch the trackpad by {float} {int} times, {int} ms apart, and wait for the re-layout',
  async ({ harness }, deltaY: number, times: number, gapMs: number) => {
    await harness.relayout(() => harness.ctrlWheelInPage(deltaY, times, gapMs, { pinch: true }));
  },
);

When('I note the document point at {int}, {int}', async ({ harness, world }, x: number, y: number) => {
  const at = await harness.containerPoint(x, y);
  world.point = { at, point: await harness.pagePointAt(at) };
});

When('I turn the mouse wheel by {int} over the viewer', async ({ harness }, deltaY: number) => {
  await wheel(harness, deltaY);
});

When(
  'I turn the mouse wheel by {int} over the viewer and wait for the re-layout',
  async ({ harness }, deltaY: number) => {
    await harness.relayout(() => wheel(harness, deltaY));
  },
);

When(
  'I pinch from {int} to {int} px apart and wait for the re-layout',
  async ({ harness, world }, from: number, to: number) => {
    await harness.relayout(() => pinch(harness, world, from, to));
  },
);

When('I drag one finger {int} px up the viewer', async ({ harness, world }, dy: number) => {
  world.cdp ??= await harness.page.context().newCDPSession(harness.page);
  const { x, y } = await harness.containerCenter();
  await world.cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x, y }],
  });
  await world.cdp.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ x, y: y - dy }],
  });
  await world.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
});

When(
  'I drag the document with the mouse by {int}, {int}',
  async ({ harness }, dx: number, dy: number) => {
    await drag(harness, dx, dy);
  },
);

// "is" compares to 5 decimals, "is about" to 2 (pinch distances are not exact).
Then('the zoom is {float}', async ({ harness }, zoom: number) => {
  expect((await harness.state()).zoom).toBeCloseTo(zoom, 5);
});

Then('the zoom is about {float}', async ({ harness }, zoom: number) => {
  expect((await harness.state()).zoom).toBeCloseTo(zoom, 2);
});

Then('the zoom is between {float} and {float}', async ({ harness }, low: number, high: number) => {
  const { zoom } = await harness.state();
  expect(zoom).toBeGreaterThan(low);
  expect(zoom).toBeLessThan(high);
});

Then('the zoom is still exactly {float}', async ({ harness }, zoom: number) => {
  expect((await harness.state()).zoom).toBe(zoom);
});

Then('the scale is {float}', async ({ harness }, scale: number) => {
  expect((await harness.state()).scale).toBeCloseTo(scale, 5);
});

Then('the scale is about {float}', async ({ harness }, scale: number) => {
  expect((await harness.state()).scale).toBeCloseTo(scale, 2);
});

Then("the host's zoom is {float}", async ({ harness }, zoom: number) => {
  expect((await harness.config()).zoom).toBeCloseTo(zoom, 5);
});

Then("the host's zoom is about {float}", async ({ harness }, zoom: number) => {
  expect((await harness.config()).zoom).toBeCloseTo(zoom, 2);
});

Then("the host's zoom becomes {float}", async ({ harness }, zoom: number) => {
  await expect.poll(async () => (await harness.config()).zoom).toBeCloseTo(zoom, 5);
});

Then(
  'the first page is exactly {float} times the natural page width',
  async ({ harness }, factor: number) => {
    expect((await harness.state()).pages[0].width).toBeCloseTo(PAGE_WIDTH_PX * factor, 0);
  },
);

Then('zoomChange has emitted {float}', async ({ harness }, zoom: number) => {
  expect(await harness.zoomValues()).toContain(zoom);
});

Then(
  'the first page is already about {float} times the natural page width',
  async ({ harness }, factor: number) => {
    expect((await harness.state()).pages[0].width).toBeCloseTo(PAGE_WIDTH_PX * factor, -1);
  },
);

Then('zoomChange has not been emitted', async ({ harness }) => {
  expect(await harness.zoomValues()).toEqual([]);
});

Then('zoomChange has emitted {int} time(s)', async ({ harness }, count: number) => {
  expect(await harness.zoomValues()).toHaveLength(count);
});

Then('zoomChange has emitted at most {int} times', async ({ harness }, count: number) => {
  expect((await harness.zoomValues()).length).toBeLessThanOrEqual(count);
});

Then('zoomChange has emitted at least {int} times', async ({ harness }, count: number) => {
  expect((await harness.zoomValues()).length).toBeGreaterThanOrEqual(count);
});

Then('the zoomChange values grow', async ({ harness }) => {
  const values = await harness.zoomValues();
  values.slice(1).forEach((v, i) => expect(v).toBeGreaterThanOrEqual(values[i]));
});

Then('the last zoomChange is the zoom', async ({ harness }) => {
  const values = await harness.zoomValues();
  expect(values.at(-1)).toBe((await harness.state()).zoom);
});

Then('the last zoomChange is {float}', async ({ harness }, zoom: number) => {
  expect((await harness.zoomValues()).at(-1)).toBeCloseTo(zoom, 5);
});

Then('the last zoomChange is about {float}', async ({ harness }, zoom: number) => {
  expect((await harness.zoomValues()).at(-1)).toBeCloseTo(zoom, 2);
});

Then(
  'a zoomChange came before the last wheel step',
  async ({ harness, world }) => {
    const [first] = await harness.events('zoomChange');
    expect(first.t).toBeLessThan(world.wheelEnd!);
  },
);

Then('the noted document point has not moved', async ({ harness, world }) => {
  const { at, point } = world.point!;
  const now = await harness.clientPointOf(point);
  expect(Math.abs(now.x - at.x)).toBeLessThanOrEqual(3);
  expect(Math.abs(now.y - at.y)).toBeLessThanOrEqual(3);
});

Then('zoomChange has only ever emitted {float}', async ({ harness }, zoom: number) => {
  expect(await harness.zoomValues()).toEqual([zoom]);
});

Then('the distinct zoomChange values are {string}', async ({ harness }, list: string) => {
  const expected = list.split(',').map(Number);
  const values = [...new Set(await harness.zoomValues())];
  expect(values).toHaveLength(expected.length);
  expected.forEach((v, i) => expect(values[i]).toBeCloseTo(v, 5));
});

Then(
  'the first zoomChange came at most {int} ms after the last wheel step',
  async ({ harness, world }, ms: number) => {
    const [first] = await harness.events('zoomChange');
    expect(first.t).toBeLessThanOrEqual(world.wheelEnd! + ms);
  },
);

Then('the document scrolls down', async ({ harness }) => {
  await expect.poll(async () => (await harness.state()).scrollTop).toBeGreaterThan(0);
});

Then('the viewport centre is where it was', async ({ harness, world }) => {
  const now = await harness.centerRatio();
  expect(now.x).toBeCloseTo(world.center!.x, 2);
  expect(now.y).toBeCloseTo(world.center!.y, 2);
});

Then('the viewport centre is vertically where it was', async ({ harness, world }) => {
  expect((await harness.centerRatio()).y).toBeCloseTo(world.center!.y, 2);
});

Then('the viewport is scrolled right of {int} px', async ({ harness }, left: number) => {
  expect((await harness.state()).scrollLeft).toBeGreaterThan(left);
});

Then('the viewport is scrolled below {int} px', async ({ harness }, top: number) => {
  expect((await harness.state()).scrollTop).toBeGreaterThan(top);
});

Then('the viewer is scrolled to {int}, {int}', async ({ harness }, left: number, top: number) => {
  const s = await harness.state();
  expect(s.scrollLeft).toBe(left);
  expect(s.scrollTop).toBe(top);
});

Then('the viewer shows the {string} cursor', async ({ harness }, cursor: string) => {
  await expect(harness.container()).toHaveCSS('cursor', cursor);
});
