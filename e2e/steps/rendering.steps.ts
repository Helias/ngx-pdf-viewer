import { Given, Harness, JPX, Then, When, expect } from './fixtures';

const link = (harness: Harness, href: string) =>
  harness.page.locator(`#viewer .annotationLayer a[href="${href}"]`);

const findController = (harness: Harness, field: string) =>
  harness.page.evaluate(
    (f) => (window as any).harness.viewer.pdfFindController[f],
    field,
  );

const firstPage = async (harness: Harness) => (await harness.state()).pages[0];

When('I search for {string}', async ({ harness }, query: string) => {
  await harness.page.evaluate((q) => (window as any).harness.find(q), query);
});

When('I search for {string} again', async ({ harness }, query: string) => {
  await harness.page.evaluate((q) => (window as any).harness.find(q, true), query);
});

Then('there is no text in the text layer', async ({ harness }) => {
  await expect(harness.page.locator('#viewer .textLayer span')).toHaveCount(0);
});

Then(
  'the link to {string} has target {string}',
  async ({ harness }, href: string, target: string) => {
    await expect(link(harness, href)).toHaveAttribute('target', target);
  },
);

Then('the link to {string} has no target', async ({ harness }, href: string) => {
  await expect(link(harness, href)).toHaveCount(1);
  expect((await link(harness, href).getAttribute('target')) ?? '').toBe('');
});

Then('the first page is portrait', async ({ harness }) => {
  const p = await firstPage(harness);
  expect(p.height).toBeGreaterThan(p.width);
});

Then('the first page is landscape', async ({ harness }) => {
  const p = await firstPage(harness);
  expect(p.width).toBeGreaterThan(p.height);
});

Then('the first page becomes landscape', async ({ harness }) => {
  await expect
    .poll(async () => {
      const p = await firstPage(harness);
      return p.width > p.height;
    })
    .toBe(true);
});

Then('the canvas of page {int} is landscape', async ({ harness }, n: number) => {
  const [width, height] = await harness.page
    .locator(`#viewer .page[data-page-number="${n}"] canvas`)
    .evaluate((c: HTMLCanvasElement) => [c.width, c.height]);
  expect(width).toBeGreaterThan(height);
});

Then('the console logged {string}', async ({ harness }, message: string) => {
  expect(harness.console).toContain(message);
});

Then('the page borders are hidden', async ({ harness }) => {
  await expect(harness.page.locator('#viewer .pdfViewer')).toHaveClass(/removePageBorders/);
});

Then('the page borders are shown', async ({ harness }) => {
  await expect(harness.page.locator('#viewer .pdfViewer')).not.toHaveClass(
    /removePageBorders/,
  );
});

Then('the find controller counts {int} matches', async ({ harness }, count: number) => {
  await expect.poll(() => findController(harness, '_matchesCountTotal')).toBe(count);
});

Then('page {int} has {int} highlights', async ({ harness }, n: number, count: number) => {
  await expect(
    harness.page.locator(`#viewer .page[data-page-number="${n}"] .textLayer .highlight`),
  ).toHaveCount(count);
});

Then('{int} highlight(s) is/are selected', async ({ harness }, count: number) => {
  await expect(harness.page.locator('#viewer .textLayer .highlight.selected')).toHaveCount(
    count,
  );
});

Then(
  'match {int} on page {int} is selected',
  async ({ harness }, match: number, page: number) => {
    await expect
      .poll(() => findController(harness, 'selected'))
      .toEqual({ pageIdx: page - 1, matchIdx: match - 1 });
  },
);

Given('the viewer is loaded with the JPEG 2000 document', async ({ harness }) => {
  await harness.load({ src: JPX });
});

Then(
  'the centre of the canvas of page {int} is {int}, {int}, {int}',
  async ({ harness }, n: number, r: number, g: number, b: number) => {
    const canvas = harness.page.locator(`#viewer .page[data-page-number="${n}"] canvas`);
    await expect
      .poll(() =>
        canvas.evaluate((c: HTMLCanvasElement) => {
          const pixel = c
            .getContext('2d')!
            .getImageData(c.width / 2, c.height / 2, 1, 1).data;
          return Array.from(pixel.slice(0, 3));
        }),
      )
      .toEqual([r, g, b]);
  },
);
