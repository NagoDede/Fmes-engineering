'use strict';

const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const suites = ['model-tests.js', 'hierarchy-tests.js', 'fmea-tests.js', 'fmes-tests.js', 'database-tests.js', 'permanent-deletion-tests.js', 'excel-tests.js', 'ui-tests.js', 'regression-tests.js'];
const tests = [];

for (const suite of suites) {
  const register = require(path.join(__dirname, suite));
  register((name, fn) => tests.push({ suite: suite.replace(/-tests\.js$/, ''), name, fn }));
}

async function main() {
  const results = [];
  for (const test of tests) {
    const started = new Date().toISOString();
    try {
      const outcome = await test.fn();
      const status = ['PASS', 'FAIL', 'BLOCKED', 'NOT TESTED'].includes(outcome) ? outcome : 'PASS';
      results.push({ ...test, status, started, durationMs: 0, error: null });
      console.log(`${status} ${test.suite} :: ${test.name}${status === 'PASS' ? '' : ` (${outcome})`}`);
    } catch (error) {
      results.push({ ...test, status: 'FAIL', started, durationMs: 0, error: error.stack || String(error) });
      console.error(`FAIL ${test.suite} :: ${test.name}\n${error.stack || error}`);
    }
  }
  const manual = [
    { suite: 'manual', name: 'Run directly from file:// in Microsoft Edge and verify all primary buttons', status: 'BLOCKED', error: 'Microsoft Edge is not available in the Linux test sandbox.' },
    { suite: 'manual', name: 'Open the generated workbook in desktop Microsoft Excel and check for repair warnings', status: 'BLOCKED', error: 'Desktop Microsoft Excel is not available in the Linux test sandbox.' },
    { suite: 'manual', name: 'Verify File System Access API permission prompts with a user-authorized local file in Edge', status: 'BLOCKED', error: 'Microsoft Edge and an interactive user file prompt are not available in the sandbox.' }
  ];
  const all = [...results, ...manual];
  const counts = all.reduce((accumulator, result) => { accumulator[result.status] = (accumulator[result.status] || 0) + 1; return accumulator; }, {});
  fs.mkdirSync(path.join(root, 'reports'), { recursive: true });
  fs.writeFileSync(path.join(root, 'reports', 'test-results.json'), JSON.stringify({ generatedAt: new Date().toISOString(), counts, results: all }, null, 2));
  const lines = ['# Non-Regression Report', '', `Generated: ${new Date().toISOString()}`, '', `Automated tests executed: ${results.length}. Results: **${counts.PASS || 0} PASS**, **${counts.FAIL || 0} FAIL**, **${counts.BLOCKED || 0} BLOCKED**, **${counts['NOT TESTED'] || 0} NOT TESTED**.`, '', 'No complete non-regression claim is made for blocked interactive checks.', '', '| Suite | Test | Result | Evidence / blocker |', '|---|---|---|---|'];
  all.forEach((result) => lines.push(`| ${result.suite} | ${result.name.replace(/\|/g, '\\|')} | **${result.status}** | ${result.error ? String(result.error).replace(/\|/g, '\\|').replace(/\n/g, ' ') : 'Executed successfully'} |`));
  fs.writeFileSync(path.join(root, 'reports', 'Non-Regression-Report.md'), `${lines.join('\n')}\n`);
  console.log(`\n${JSON.stringify(counts)}`);
  if (counts.FAIL) process.exitCode = 1;
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
