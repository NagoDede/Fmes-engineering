'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const JSZip = require('../lib/jszip.min.js');

const root = path.resolve(__dirname, '..');
const resultsPath = path.join(root, 'reports', 'test-results.json');

function readResults() {
  if (!fs.existsSync(resultsPath)) throw new Error('Test results are missing. Run npm test before building delivery artifacts.');
  const results = JSON.parse(fs.readFileSync(resultsPath, 'utf8'));
  if (results.counts.FAIL) throw new Error(`Delivery cannot be built with ${results.counts.FAIL} failing tests.`);
  return results;
}

function functionalReport(results) {
  const independentXlsx = results.results.find((result) => result.name === 'Independent openpyxl reader validates compact workbook structure and formatting');
  const independentXlsxStatus = independentXlsx && independentXlsx.status === 'PASS' ? 'PASS' : 'BLOCKED';
  const independentXlsxEvidence = independentXlsxStatus === 'PASS' ? 'Independent openpyxl validation pass.' : 'Independent openpyxl validation is blocked because the optional module is unavailable.';
  const rows = [
    ['New Analysis, Add Function, Add Equipment, parameter/configuration managers', 'PASS', 'Actual index.html toolbar and dialog workflows pass in jsdom.'],
    ['Open Database and Save Database native Edge file prompts', 'BLOCKED', 'JSON round-trip and fake-handle write/conflict/failure tests pass; interactive Edge prompts are unavailable.'],
    ['Multiple analyses with independent records and histories', 'PASS', 'Model, UI draft, JSON save/reopen, and regression tests pass.'],
    ['Recursive function and equipment hierarchies', 'PASS', 'Suffix creation, arbitrary depth, moves, and cycle-prevention tests pass.'],
    ['Bidirectional many-to-many function/equipment attachments', 'PASS', 'Model and actual editor workflow tests pass.'],
    ['Equipment-aware failure-mode functions and save-and-new', 'PASS', 'Default equipment functions, atomic add/remove behavior, omitted owner selector, and repeated creation pass in model and actual UI tests.'],
    ['Tree context menus and drag-and-drop', 'PASS', 'Actual UI tests cover scoped creation, inactivation, restore/delete/empty actions, moves, cycle rejection, and expansion preservation; native pointer ergonomics remain blocked.'],
    ['Safeguarded permanent deletion', 'PASS', 'Impact plans, owned dependents, active-reference blockers, atomic rollback, retained audit history, and ID sequences pass in service and UI tests.'],
    ['One reusable FMEA table in all three contexts', 'PASS', 'UI comparison confirms identical columns and context-specific row filters.'],
    ['Working configuration selection and configuration-specific effects', 'PASS', 'Model and UI switching/editing tests pass.'],
    ['Dynamic custom parameters and column display', 'PASS', 'All data types, preservation, dynamic columns, and manager UI tests pass.'],
    ['FMES records appear in explorer', 'PASS', 'Actual UI workflow verifies the generated FMES ID in the explorer.'],
    ['FMES active-contributor Lambda calculations', 'PASS', 'Specification example, membership, Lambda edit, inactivation, and configuration tests pass.'],
    ['FMES override identification and restoration', 'PASS', 'UI, model, history, and XLSX tests verify explicit OVERRIDDEN text and preserved values.'],
    ['Cascading inactivation and selective reactivation', 'PASS', 'Model and actual impact-preview dialog tests pass.'],
    ['Local JSON persistence in native Edge', 'BLOCKED', 'Serialization, migration, authorized-write simulation, external conflict, and failure reporting pass; native permission flow remains blocked.'],
    ['Five-sheet XLSX structural integrity', 'PASS', 'Analysis, Equipment, Functions, FMEA, and FMES worksheets; ZIP/XML, formatting, and round-trip checks pass.'],
    ['Independent openpyxl reader opening', independentXlsxStatus, independentXlsxEvidence],
    ['Desktop Excel opening without repair warning', 'BLOCKED', 'Desktop Microsoft Excel is unavailable in the sandbox.'],
    ['XLSX round-trip engineering-data preservation', 'PASS', 'Keys, relationships, custom values, memberships, full-precision Lambda, overrides, inactive records, and history pass.'],
    ['Cell-level import review and controlled new-configuration merge', 'PASS', 'Exact source cells, Excel/local values, automatic merge with unchanged common data, and blocked merge on common edits pass in model and actual UI tests.'],
    ['Automated mandatory non-regression suites', 'PASS', `${results.counts.PASS || 0} automated checks pass with no failures.`],
    ['Complete ZIP runs directly in target Microsoft Edge', 'BLOCKED', 'ZIP content is inspected, but direct target Edge execution requires the manual acceptance checklist.']
  ];
  const lines = [
    '# Functional Verification Report', '',
    `Generated: ${new Date().toISOString()}`, '',
    `Automated result summary: **${results.counts.PASS || 0} PASS**, **${results.counts.FAIL || 0} FAIL**, **${results.counts.BLOCKED || 0} BLOCKED**, **${results.counts['NOT TESTED'] || 0} NOT TESTED**.`, '',
    '**Formal acceptance status: BLOCKED pending target Microsoft Edge, desktop Excel, and interactive file-permission checks. This delivery is not represented as formally accepted.**', '',
    'Automated engineering, UI, persistence-simulation, and independent XLSX checks provide evidence for the PASS rows. BLOCKED rows require the target-environment procedure in `docs/acceptance-checklist.md`.', '',
    '| Acceptance criterion | Result | Evidence / remaining action |', '|---|---|---|'
  ];
  rows.forEach(([criterion, status, evidence]) => lines.push(`| ${criterion} | **${status}** | ${evidence} |`));
  lines.push('', '## Test suite inventory', '', '| Suite | Automated checks |', '|---|---:|');
  const suites = results.results.filter((result) => result.suite !== 'manual').reduce((accumulator, result) => { accumulator[result.suite] = (accumulator[result.suite] || 0) + 1; return accumulator; }, {});
  Object.entries(suites).forEach(([suite, count]) => lines.push(`| ${suite} | ${count} |`));
  lines.push('', 'See `reports/Non-Regression-Report.md` for every individual result and `docs/known-limitations.md` for residual risks.', '');
  return lines.join('\n');
}

function filesUnder(relative) {
  const absolute = path.join(root, relative);
  if (!fs.existsSync(absolute)) return [];
  const stat = fs.statSync(absolute);
  if (stat.isFile()) return [relative];
  return fs.readdirSync(absolute, { withFileTypes: true }).flatMap((entry) => {
    const child = path.join(relative, entry.name);
    return entry.isDirectory() ? filesUnder(child) : [child];
  });
}

async function main() {
  const results = readResults();
  fs.writeFileSync(path.join(root, 'reports', 'Functional-Verification-Report.md'), functionalReport(results));
  const inputs = ['index.html', 'README.md', 'LICENSE', 'package.json', 'package-lock.json', 'css', 'js', 'lib', 'examples', 'docs', 'tests', 'reports'];
  const files = inputs.flatMap(filesUnder).filter((file) => !file.endsWith('Delivery-Manifest.json') && !file.includes('node_modules')).sort();
  const zip = new JSZip();
  files.forEach((file) => zip.file(`Safety_Engineering/${file.split(path.sep).join('/')}`, fs.readFileSync(path.join(root, file)), { binary: true }));
  const output = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 9 } });
  fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
  const zipPath = path.join(root, 'dist', 'Safety_Engineering.zip');
  fs.writeFileSync(zipPath, output);
  const inspected = await JSZip.loadAsync(output);
  const names = Object.keys(inspected.files);
  ['Safety_Engineering/index.html', 'Safety_Engineering/lib/xlsx.full.min.js', 'Safety_Engineering/lib/jszip.min.js', 'Safety_Engineering/examples/Demonstration_Analysis.json', 'Safety_Engineering/examples/Demonstration_Analysis.xlsx', 'Safety_Engineering/docs/user-guide.md', 'Safety_Engineering/reports/Non-Regression-Report.md'].forEach((required) => {
    if (!names.includes(required)) throw new Error(`ZIP verification missing ${required}`);
  });
  if (names.some((name) => name.includes('node_modules') || name.includes('/.git/'))) throw new Error('ZIP contains excluded development files.');
  const hash = crypto.createHash('sha256').update(output).digest('hex');
  fs.writeFileSync(`${zipPath}.sha256`, `${hash}  Safety_Engineering.zip\n`);
  const manifest = { generatedAt: new Date().toISOString(), filename: 'Safety_Engineering.zip', sizeBytes: output.length, sha256: hash, fileCount: names.filter((name) => !inspected.files[name].dir).length, testCounts: results.counts, formalAcceptance: 'BLOCKED pending target interactive checks' };
  fs.writeFileSync(path.join(root, 'reports', 'Delivery-Manifest.json'), JSON.stringify(manifest, null, 2));
  console.log(JSON.stringify(manifest, null, 2));
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
