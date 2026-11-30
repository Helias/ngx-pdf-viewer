import { PAGE_HEIGHT_PX, PAGE_WIDTH_PX, Then, When, expect } from './fixtures';

/** Sizes match within 2 px, or 3 px when scaled from the container size. */
const near = (actual: number, expected: number, tolerance = 2) =>
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tolerance);

When(
  'I resize the window to {int} x {int}',
  async ({ page }, width: number, height: number) => {
    await page.setViewportSize({ width, height });
  },
);

When(
  'I resize the window to {int} x {int} and wait for the re-layout',
  async ({ harness }, width: number, height: number) => {
    await harness.relayout(() => harness.page.setViewportSize({ width, height }));
  },
);

Then(
  'the first page is {float} times the natural page width',
  async ({ harness }, factor: number) => {
    near((await harness.state()).pages[0].width, PAGE_WIDTH_PX * factor);
  },
);

Then(
  'the first page is {float} times the natural page height',
  async ({ harness }, factor: number) => {
    near((await harness.state()).pages[0].height, PAGE_HEIGHT_PX * factor);
  },
);

Then(
  'the first page is narrower than {float} times the natural page width',
  async ({ harness }, factor: number) => {
    expect((await harness.state()).pages[0].width).toBeLessThan(PAGE_WIDTH_PX * factor);
  },
);

Then('the first page is as wide as the container', async ({ harness }) => {
  const s = await harness.state();
  near(s.pages[0].width, s.clientWidth);
});

Then(
  'the first page is {float} times as wide as the container',
  async ({ harness }, factor: number) => {
    const s = await harness.state();
    near(s.pages[0].width, s.clientWidth * factor, 3);
  },
);

Then('the first page is as tall as the container', async ({ harness }) => {
  const s = await harness.state();
  near(s.pages[0].height, s.clientHeight);
});

Then('the first page is wider than the container', async ({ harness }) => {
  const s = await harness.state();
  expect(s.pages[0].width).toBeGreaterThan(s.clientWidth);
});

Then('the first page is no taller than the container', async ({ harness }) => {
  const s = await harness.state();
  expect(s.pages[0].height).toBeLessThanOrEqual(s.clientHeight + 1);
});

Then('the first page is no wider than the container', async ({ harness }) => {
  const s = await harness.state();
  expect(s.pages[0].width).toBeLessThanOrEqual(s.clientWidth + 1);
});

Then('the container is narrower than before', async ({ harness, world }) => {
  expect((await harness.state()).clientWidth).toBeLessThan(world.layout!.clientWidth);
});

Then('the first page is as wide as before', async ({ harness, world }) => {
  near((await harness.state()).pages[0].width, world.layout!.pages[0].width);
});
