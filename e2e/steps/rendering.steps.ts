import type { HarnessPage } from '../pages/harness.page';
import { Given, JPX, Then, When, expect } from './fixtures';

const firstPage = async (harnessPage: HarnessPage) => (await harnessPage.state()).pages[0];

When('I search for {string}', async ({ harnessPage }, query: string) => {
  await harnessPage.find(query);
});

When('I search for {string} again', async ({ harnessPage }, query: string) => {
  await harnessPage.find(query, true);
});

Then('there is no text in the text layer', async ({ harnessPage }) => {
  await expect(harnessPage.viewer.textSpans).toHaveCount(0);
});

Then(
  'the link to {string} has target {string}',
  async ({ harnessPage }, href: string, target: string) => {
    await expect(harnessPage.viewer.link(href)).toHaveAttribute('target', target);
  },
);

Then('the link to {string} has no target', async ({ harnessPage }, href: string) => {
  const link = harnessPage.viewer.link(href);
  await expect(link).toHaveCount(1);
  expect((await link.getAttribute('target')) ?? '').toBe('');
});

Then('the first page is portrait', async ({ harnessPage }) => {
  const p = await firstPage(harnessPage);
  expect(p.height).toBeGreaterThan(p.width);
});

Then('the first page is landscape', async ({ harnessPage }) => {
  const p = await firstPage(harnessPage);
  expect(p.width).toBeGreaterThan(p.height);
});

Then('the first page becomes landscape', async ({ harnessPage }) => {
  await expect
    .poll(async () => {
      const p = await firstPage(harnessPage);
      return p.width > p.height;
    })
    .toBe(true);
});

Then('the canvas of page {int} is landscape', async ({ harnessPage }, n: number) => {
  const [width, height] = await harnessPage.viewer
    .canvas(n)
    .evaluate((c: HTMLCanvasElement) => [c.width, c.height]);
  expect(width).toBeGreaterThan(height);
});

Then('the console logged {string}', async ({ harnessPage }, message: string) => {
  expect(harnessPage.console).toContain(message);
});

Then('the page borders are hidden', async ({ harnessPage }) => {
  await expect(harnessPage.viewer.pdfViewer).toHaveClass(/removePageBorders/);
});

Then('the page borders are shown', async ({ harnessPage }) => {
  await expect(harnessPage.viewer.pdfViewer).not.toHaveClass(/removePageBorders/);
});

Then('the find controller counts {int} matches', async ({ harnessPage }, count: number) => {
  await expect.poll(() => harnessPage.findController('_matchesCountTotal')).toBe(count);
});

Then('page {int} has {int} highlights', async ({ harnessPage }, n: number, count: number) => {
  await expect(harnessPage.viewer.highlights(n)).toHaveCount(count);
});

Then('{int} highlight(s) is/are selected', async ({ harnessPage }, count: number) => {
  await expect(harnessPage.viewer.selectedHighlights).toHaveCount(count);
});

Then(
  'match {int} on page {int} is selected',
  async ({ harnessPage }, match: number, page: number) => {
    await expect
      .poll(() => harnessPage.findController('selected'))
      .toEqual({ pageIdx: page - 1, matchIdx: match - 1 });
  },
);

Given('the viewer is loaded with the JPEG 2000 document', async ({ harnessPage }) => {
  await harnessPage.load({ src: JPX });
});

Then(
  'the centre of the canvas of page {int} is {int}, {int}, {int}',
  async ({ harnessPage }, n: number, r: number, g: number, b: number) => {
    const canvas = harnessPage.viewer.canvas(n);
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
