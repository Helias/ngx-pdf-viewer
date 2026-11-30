// Writes the PDFs used by the Playwright suite. Run with `node e2e/fixtures/generate.mjs`.
// protected.pdf needs `mutool` (MuPDF) on PATH; the committed copy is used otherwise.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));

function buildPdf(objects) {
  let out = '%PDF-1.7\n%\xe2\xe3\xcf\xd3\n';
  const offsets = [];
  objects.forEach((body, i) => {
    offsets.push(Buffer.byteLength(out, 'latin1'));
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  out += offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

function stream(content) {
  return `<< /Length ${Buffer.byteLength(content, 'latin1')} >>\nstream\n${content}\nendstream`;
}

function textLines(lines) {
  return lines
    .map(([x, y, size, text]) => `BT /F1 ${size} Tf ${x} ${y} Td (${text}) Tj ET`)
    .join('\n');
}

// Three US Letter pages (612x792 pt). Each page has a coloured band and a
// grid so zoom and scroll changes are visible in traces, a unique marker word
// for the text layer, and "needle" three times in total for search.
const pageTexts = [
  [
    [72, 700, 28, 'Page 1 of 3'],
    [72, 660, 14, 'alpha marker text'],
    [72, 630, 14, 'A needle in a haystack, and a second needle.'],
    [72, 606, 14, 'Visit https://example.com/ (external link)'],
  ],
  [
    [72, 700, 28, 'Page 2 of 3'],
    [72, 660, 14, 'bravo marker text'],
  ],
  [
    [72, 700, 28, 'Page 3 of 3'],
    [72, 660, 14, 'charlie marker text'],
    [72, 630, 14, 'The last needle.'],
  ],
];
const colors = ['0.85 0.2 0.2', '0.2 0.6 0.2', '0.2 0.3 0.85'];

function pageContent(i) {
  const grid = [];
  for (let x = 0; x <= 612; x += 51) grid.push(`${x} 0 m ${x} 792 l`);
  for (let y = 0; y <= 792; y += 66) grid.push(`0 ${y} m 612 ${y} l`);
  return [
    `${colors[i]} rg 0 740 612 52 re f`,
    `0.8 G 0.5 w ${grid.join(' ')} S`,
    '0 g',
    textLines(pageTexts[i]),
  ].join('\n');
}

// 1 catalog, 2 pages, 3-5 page, 6 font, 7-9 contents, 10 outlines,
// 11-13 outline items, 14 link annotation
const objects = [
  '<< /Type /Catalog /Pages 2 0 R /Outlines 10 0 R >>',
  '<< /Type /Pages /Kids [3 0 R 4 0 R 5 0 R] /Count 3 >>',
  ...[0, 1, 2].map(
    (i) =>
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 6 0 R >> >> /Contents ${7 + i} 0 R${i === 0 ? ' /Annots [14 0 R]' : ''} >>`,
  ),
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  ...[0, 1, 2].map((i) => stream(pageContent(i))),
  '<< /Type /Outlines /First 11 0 R /Last 12 0 R /Count 3 >>',
  '<< /Title (Chapter 1) /Parent 10 0 R /Next 12 0 R /Dest [3 0 R /XYZ 0 792 null] >>',
  '<< /Title (Chapter 2) /Parent 10 0 R /Prev 11 0 R /First 13 0 R /Last 13 0 R /Count 1 /Dest [4 0 R /XYZ 0 792 null] >>',
  '<< /Title (Section 2.1) /Parent 12 0 R /Dest [5 0 R /XYZ 0 792 null] >>',
  '<< /Type /Annot /Subtype /Link /Rect [72 600 400 622] /Border [0 0 0] /A << /S /URI /URI (https://example.com/) >> >>',
];

const multipage = join(dir, 'multipage.pdf');
writeFileSync(multipage, buildPdf(objects));
console.log('wrote', multipage);

// One 200x200 pt page filled by a 16x16 JPEG 2000 image of a single colour
// (0, 128, 255). pdf.js decodes JPEG 2000 with OpenJPEG compiled to wasm.
const jpxImage = Buffer.from(
  'AAAADGpQICANCocKAAAAFGZ0eXBqcDIgAAAAAGpwMiAAAAAtanAyaAAAABZpaGRyAAAAEAAAABAAAwcHAAAAAAAPY29scgEAAAAAABAAAACnanAyY/9P/1EALwAAAAAAEAAAABAAAAAAAAAAAAAAABAAAAAQAAAAAAAAAAAAAwcBAQcBAQcBAf9SAAwAAAABAAQEBAAB/1wAEEBASEhQSEhQSEhQSEhQ/2QAJQABQ3JlYXRlZCBieSBPcGVuSlBFRyB2ZXJzaW9uIDIuNS40/5AACgAAAAAAIwAB/5PfgAgHgM+0BACAgICAgICAgICAgID/2Q==',
  'base64',
).toString('latin1');
const jpx = join(dir, 'jpx.pdf');
writeFileSync(
  jpx,
  buildPdf([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Resources << /XObject << /Im1 4 0 R >> >> /Contents 5 0 R >>',
    `<< /Type /XObject /Subtype /Image /Width 16 /Height 16 /Filter /JPXDecode /Length ${jpxImage.length} >>\nstream\n${jpxImage}\nendstream`,
    stream('q 200 0 0 200 0 0 cm /Im1 Do Q'),
  ]),
);
console.log('wrote', jpx);

try {
  const target = join(dir, 'protected.pdf');
  execFileSync('mutool', ['clean', '-E', 'aes-128', '-U', 'secret', '-O', 'owner', multipage, target]);
  console.log('wrote', target);
} catch (err) {
  console.warn('skipped protected.pdf (mutool not available):', err.message);
}
