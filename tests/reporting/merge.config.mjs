// Config for `npx playwright merge-reports --config tests/reporting/merge.config.mjs <blob dirs>`.
// Merges the blob reports of every CI job into the Playwright HTML report and the
// MMGIS capability report.
//
// Playwright resolves reporter output paths against this file's folder, so they are
// made absolute from the directory merge-reports runs in (the repository root).
import path from 'node:path';

const out = (p) => path.resolve(process.cwd(), p);

export default {
  testDir: '../..',
  reporter: [
    ['html', { outputFolder: out('playwright-report'), open: 'never' }],
    ['junit', { outputFile: out('playwright-report/results.xml') }],
    ['./capability-reporter.mjs', { outputFolder: out('test-report') }],
  ],
};
