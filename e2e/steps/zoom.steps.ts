import type { HarnessPage } from '../pages/harness.page';
import { PAGE_WIDTH_PX, Then, When, World, expect } from './fixtures';

async function ctrlWheel(
  harnessPage: HarnessPage,
  world: World,
  deltaY: number,
  times: number,
  options: Parameters<HarnessPage['ctrlWheel']>[2] = {},
) {
  world.wheelStart = await harnessPage.now();
  await harnessPage.ctrlWheel(deltaY, times, options);
  world.wheelEnd = await harnessPage.now();
}

When(
  'I zoom {direction} with Ctrl+wheel {int} time(s)',
  async ({ harnessPage, world }, deltaY: number, times: number) => {
    await ctrlWheel(harnessPage, world, deltaY, times);
  },
);

When(
  'I zoom {direction} with Ctrl+wheel {int} time(s) and wait for the re-layout',
  async ({ harnessPage, world }, deltaY: number, times: number) => {
    // wheelEnd is taken before waiting, so it marks the last wheel step
    await harnessPage.relayout(() => ctrlWheel(harnessPage, world, deltaY, times));
  },
);

When(
  'I zoom {direction} with Ctrl+wheel {int} time(s) at {int}, {int} and wait for the re-layout',
  async ({ harnessPage, world }, deltaY: number, times: number, x: number, y: number) => {
    const at = await harnessPage.containerPoint(x, y);
    await harnessPage.relayout(() => ctrlWheel(harnessPage, world, deltaY, times, { at }));
  },
);

When(
  'I turn the Ctrl+wheel by {float} and wait for the re-layout',
  async ({ harnessPage, world }, deltaY: number) => {
    await harnessPage.relayout(() => ctrlWheel(harnessPage, world, deltaY, 1));
  },
);

When(
  'I turn the Ctrl+wheel by {float} {int} times, {int} ms apart, and wait for the re-layout',
  async ({ harnessPage, world }, deltaY: number, times: number, gapMs: number) => {
    await harnessPage.relayout(async () => {
      world.wheelStart = await harnessPage.now();
      await harnessPage.ctrlWheelInPage(deltaY, times, gapMs);
      world.wheelEnd = await harnessPage.now();
    });
  },
);

When(
  'I pinch the trackpad by {float} {int} times, {int} ms apart, and wait for the re-layout',
  async ({ harnessPage }, deltaY: number, times: number, gapMs: number) => {
    await harnessPage.relayout(() =>
      harnessPage.ctrlWheelInPage(deltaY, times, gapMs, { pinch: true }),
    );
  },
);

When('I note the document point at {int}, {int}', async ({ harnessPage, world }, x: number, y: number) => {
  const at = await harnessPage.containerPoint(x, y);
  world.point = { at, point: await harnessPage.pagePointAt(at) };
});

When('I turn the mouse wheel by {int} over the viewer', async ({ harnessPage }, deltaY: number) => {
  await harnessPage.wheel(deltaY);
});

When(
  'I turn the mouse wheel by {int} over the viewer and wait for the re-layout',
  async ({ harnessPage }, deltaY: number) => {
    await harnessPage.relayout(() => harnessPage.wheel(deltaY));
  },
);

When(
  'I pinch from {int} to {int} px apart and wait for the re-layout',
  async ({ harnessPage }, from: number, to: number) => {
    await harnessPage.relayout(() => harnessPage.pinch(from, to));
  },
);

When('I drag one finger {int} px up the viewer', async ({ harnessPage }, dy: number) => {
  await harnessPage.touchDragUp(dy);
});

When(
  'I drag the document with the mouse by {int}, {int}',
  async ({ harnessPage }, dx: number, dy: number) => {
    await harnessPage.drag(dx, dy);
  },
);

// "is" compares to 5 decimals, "is about" to 2 (pinch distances are not exact).
Then('the zoom is {float}', async ({ harnessPage }, zoom: number) => {
  expect((await harnessPage.state()).zoom).toBeCloseTo(zoom, 5);
});

Then('the zoom is about {float}', async ({ harnessPage }, zoom: number) => {
  expect((await harnessPage.state()).zoom).toBeCloseTo(zoom, 2);
});

Then('the zoom is between {float} and {float}', async ({ harnessPage }, low: number, high: number) => {
  const { zoom } = await harnessPage.state();
  expect(zoom).toBeGreaterThan(low);
  expect(zoom).toBeLessThan(high);
});

Then('the zoom is still exactly {float}', async ({ harnessPage }, zoom: number) => {
  expect((await harnessPage.state()).zoom).toBe(zoom);
});

Then('the scale is {float}', async ({ harnessPage }, scale: number) => {
  expect((await harnessPage.state()).scale).toBeCloseTo(scale, 5);
});

Then('the scale is about {float}', async ({ harnessPage }, scale: number) => {
  expect((await harnessPage.state()).scale).toBeCloseTo(scale, 2);
});

Then("the host's zoom is {float}", async ({ harnessPage }, zoom: number) => {
  expect((await harnessPage.config()).zoom).toBeCloseTo(zoom, 5);
});

Then("the host's zoom is about {float}", async ({ harnessPage }, zoom: number) => {
  expect((await harnessPage.config()).zoom).toBeCloseTo(zoom, 2);
});

Then("the host's zoom becomes {float}", async ({ harnessPage }, zoom: number) => {
  await expect.poll(async () => (await harnessPage.config()).zoom).toBeCloseTo(zoom, 5);
});

Then(
  'the first page is exactly {float} times the natural page width',
  async ({ harnessPage }, factor: number) => {
    expect((await harnessPage.state()).pages[0].width).toBeCloseTo(PAGE_WIDTH_PX * factor, 0);
  },
);

Then('zoomChange has emitted {float}', async ({ harnessPage }, zoom: number) => {
  expect(await harnessPage.zoomValues()).toContain(zoom);
});

Then(
  'the first page is already about {float} times the natural page width',
  async ({ harnessPage }, factor: number) => {
    expect((await harnessPage.state()).pages[0].width).toBeCloseTo(PAGE_WIDTH_PX * factor, -1);
  },
);

Then('zoomChange has not been emitted', async ({ harnessPage }) => {
  expect(await harnessPage.zoomValues()).toEqual([]);
});

Then('zoomChange has emitted {int} time(s)', async ({ harnessPage }, count: number) => {
  expect(await harnessPage.zoomValues()).toHaveLength(count);
});

Then('zoomChange has emitted at most {int} times', async ({ harnessPage }, count: number) => {
  expect((await harnessPage.zoomValues()).length).toBeLessThanOrEqual(count);
});

Then('zoomChange has emitted at least {int} times', async ({ harnessPage }, count: number) => {
  expect((await harnessPage.zoomValues()).length).toBeGreaterThanOrEqual(count);
});

Then('the zoomChange values grow', async ({ harnessPage }) => {
  const values = await harnessPage.zoomValues();
  values.slice(1).forEach((v, i) => expect(v).toBeGreaterThanOrEqual(values[i]));
});

Then('the last zoomChange is the zoom', async ({ harnessPage }) => {
  const values = await harnessPage.zoomValues();
  expect(values.at(-1)).toBe((await harnessPage.state()).zoom);
});

Then('the last zoomChange is {float}', async ({ harnessPage }, zoom: number) => {
  expect((await harnessPage.zoomValues()).at(-1)).toBeCloseTo(zoom, 5);
});

Then('the last zoomChange is about {float}', async ({ harnessPage }, zoom: number) => {
  expect((await harnessPage.zoomValues()).at(-1)).toBeCloseTo(zoom, 2);
});

Then(
  'a zoomChange came before the last wheel step',
  async ({ harnessPage, world }) => {
    const [first] = await harnessPage.events('zoomChange');
    expect(first.t).toBeLessThan(world.wheelEnd!);
  },
);

Then('the noted document point has not moved', async ({ harnessPage, world }) => {
  const { at, point } = world.point!;
  const now = await harnessPage.clientPointOf(point);
  expect(Math.abs(now.x - at.x)).toBeLessThanOrEqual(3);
  expect(Math.abs(now.y - at.y)).toBeLessThanOrEqual(3);
});

Then('zoomChange has only ever emitted {float}', async ({ harnessPage }, zoom: number) => {
  expect(await harnessPage.zoomValues()).toEqual([zoom]);
});

Then('the distinct zoomChange values are {string}', async ({ harnessPage }, list: string) => {
  const expected = list.split(',').map(Number);
  const values = [...new Set(await harnessPage.zoomValues())];
  expect(values).toHaveLength(expected.length);
  expected.forEach((v, i) => expect(values[i]).toBeCloseTo(v, 5));
});

Then(
  'the first zoomChange came at most {int} ms after the last wheel step',
  async ({ harnessPage, world }, ms: number) => {
    const [first] = await harnessPage.events('zoomChange');
    expect(first.t).toBeLessThanOrEqual(world.wheelEnd! + ms);
  },
);

Then('the document scrolls down', async ({ harnessPage }) => {
  await expect.poll(async () => (await harnessPage.state()).scrollTop).toBeGreaterThan(0);
});

Then('the viewport centre is where it was', async ({ harnessPage, world }) => {
  const now = await harnessPage.centerRatio();
  expect(now.x).toBeCloseTo(world.center!.x, 2);
  expect(now.y).toBeCloseTo(world.center!.y, 2);
});

Then('the viewport centre is vertically where it was', async ({ harnessPage, world }) => {
  expect((await harnessPage.centerRatio()).y).toBeCloseTo(world.center!.y, 2);
});

Then('the viewport is scrolled right of {int} px', async ({ harnessPage }, left: number) => {
  expect((await harnessPage.state()).scrollLeft).toBeGreaterThan(left);
});

Then('the viewport is scrolled below {int} px', async ({ harnessPage }, top: number) => {
  expect((await harnessPage.state()).scrollTop).toBeGreaterThan(top);
});

Then('the viewer is scrolled to {int}, {int}', async ({ harnessPage }, left: number, top: number) => {
  const s = await harnessPage.state();
  expect(s.scrollLeft).toBe(left);
  expect(s.scrollTop).toBe(top);
});

Then('the viewer shows the {string} cursor', async ({ harnessPage }, cursor: string) => {
  await expect(harnessPage.viewer.container).toHaveCSS('cursor', cursor);
});
