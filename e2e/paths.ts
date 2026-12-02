import { join } from 'node:path';

// Overridable because another app may already hold the default ports, and
// reuseExistingServer would then silently test that app.
export const HARNESS_PORT = Number(process.env['HARNESS_PORT'] ?? 4300);
export const DEMO_PORT = Number(process.env['DEMO_PORT'] ?? 4200);
export const HARNESS_URL = `http://localhost:${HARNESS_PORT}/`;
export const DEMO_URL = `http://localhost:${DEMO_PORT}/`;

export const FIXTURES_DIR = join(__dirname, 'fixtures');
export const MULTIPAGE = 'fixtures/multipage.pdf';
export const PROTECTED = 'fixtures/protected.pdf';
export const JPX = 'fixtures/jpx.pdf';
