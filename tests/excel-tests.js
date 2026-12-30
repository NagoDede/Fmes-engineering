'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { JSDOM } = require('jsdom');
const { SE, root, richAnalysis } = require('./load-model');
const XLSX = require('../lib/xlsx.full.min.js');
const JSZip = require('../lib/jszip.min.js');

async function exported(value) {
  const source = value || richAnalysis();
  const data = await SE.storage.ExcelExport.exportArrayBuffer(source);
  return { source, data };
}

function replaceRows(workbook, name, rows) {
  const headers = rows.length ? Object.keys(rows[0]) : workbook.Sheets[name] ? XLSX.utils.sheet_to_json(workbook.Sheets[name], { header: 1 })[0] : [];
  workbook.Sheets[name] = XLSX.utils.json_to_sheet(rows, { header: headers });
}

module.exports = (test) => {
  test('Workbook contains human-readable controlled worksheets rather than an embedded database payload', () => {
    const value = richAnalysis();
    const workbook = SE.storage.ExcelExport.buildWorkbook(value);
    const required = ['Analysis', 'Configurations', 'Functions', 'Equipment', 'FunctionEquipmentLinks', 'FailureModes', 'FailureModeFunctions', 'FailureEffects', 'FMES', 'FMESMemberships', 'CustomParameters', 'CustomParameterValues', 'SeverityScale', 'ProbabilityScale', 'History'];
    required.forEach((name) => assert.ok(workbook.SheetNames.includes(name), name));
    const rows = XLSX.utils.sheet_to_json(workbook.Sheets.FailureModes);
    assert.equal(rows.length, value.failureModes.length);
    assert.ok(rows[0].FailureModeID);
    assert.ok(rows[0].OwningEquipmentID);
    assert.equal(rows[0].FailureModeKey, value.failureModes[0].key);
    assert.equal(workbook.SheetNames.includes('EmbeddedJson'), false);
  });

  test('XLSX package is well-formed with frozen headers, filters, widths, and wrapped styling', async () => {
    const { data } = await exported();
    const zip = await JSZip.loadAsync(data);
    const workbook = XLSX.read(data, { type: 'array' });
    for (let index = 0; index < workbook.SheetNames.length; index += 1) {
      const xml = await zip.file(`xl/worksheets/sheet${index + 1}.xml`).async('string');
      const document = new JSDOM(xml, { contentType: 'text/xml' }).window.document;
      assert.equal(document.querySelector('parsererror'), null, workbook.SheetNames[index]);
      assert.equal((xml.match(/state="frozen"/g) || []).length, 1, workbook.SheetNames[index]);
      assert.match(xml, /<col /);
      if (index > 0) assert.match(xml, /<autoFilter /);
    }
    const styles = await zip.file('xl/styles.xml').async('string');
    assert.match(styles, /wrapText="1"/);
    assert.match(styles, /FF1F4E78/);
  });

  test('XLSX round-trip preserves immutable keys, relationships, parameters, FMES, overrides, and history', async () => {
    const { source, data } = await exported();
    const imported = SE.storage.ExcelImport.importWorkbook(data);
    assert.equal(imported.key, source.key);
    assert.equal(imported.id, source.id);
    ['configurations', 'functions', 'equipment', 'functionEquipmentLinks', 'failureModes', 'failureModeFunctionLinks', 'failureEffects', 'fmes', 'fmesMemberships', 'customParameters', 'customParameterValues', 'severityScale', 'probabilityScale'].forEach((collection) => {
      assert.deepEqual(imported[collection].map((record) => record.key), source[collection].map((record) => record.key), collection);
    });
    assert.deepEqual(imported.functionEquipmentLinks.map((link) => [link.functionKey, link.equipmentKey, link.status]), source.functionEquipmentLinks.map((link) => [link.functionKey, link.equipmentKey, link.status]));
    assert.deepEqual(imported.fmesMemberships.map((link) => [link.fmesKey, link.failureModeKey, link.status]), source.fmesMemberships.map((link) => [link.fmesKey, link.failureModeKey, link.status]));
    assert.deepEqual(imported.customParameterValues.map((value) => [value.parameterKey, value.recordKey, value.value]), source.customParameterValues.map((value) => [value.parameterKey, value.recordKey, value.value]));
    const sourceOverride = source.fmes.find((fmes) => fmes.lambdaMode === 'override');
    const importedOverride = imported.fmes.find((fmes) => fmes.key === sourceOverride.key);
    assert.equal(importedOverride.lambdaMode, 'override');
    assert.equal(importedOverride.overrideLambda, sourceOverride.overrideLambda);
    assert.equal(importedOverride.overrideJustification, sourceOverride.overrideJustification);
    source.history.forEach((entry) => assert.ok(imported.history.some((item) => item.key === entry.key && item.operation === entry.operation)));
    assert.equal(SE.Validation.validateAnalysis(imported, null), true);
  });

  test('Lambda round-trip preserves full numeric precision', async () => {
    const value = richAnalysis();
    const precise = 1.23456789012345e-7;
    value.failureModes[0].lambda = precise;
    const { data } = await exported(value);
    const imported = SE.storage.ExcelImport.importWorkbook(data);
    assert.equal(imported.failureModes[0].lambda, precise);
  });

  test('Visible engineering IDs can resolve edited worksheet relationships when key cells are blank', async () => {
    const { data } = await exported();
    const workbook = XLSX.read(data, { type: 'array' });
    const functions = XLSX.utils.sheet_to_json(workbook.Sheets.Functions);
    functions.forEach((row) => { row.ParentKey = ''; });
    replaceRows(workbook, 'Functions', functions);
    const failureModes = XLSX.utils.sheet_to_json(workbook.Sheets.FailureModes);
    failureModes.forEach((row) => { row.OwningEquipmentKey = ''; });
    replaceRows(workbook, 'FailureModes', failureModes);
    const links = XLSX.utils.sheet_to_json(workbook.Sheets.FunctionEquipmentLinks);
    links.forEach((row) => { row.FunctionKey = ''; row.EquipmentKey = ''; });
    replaceRows(workbook, 'FunctionEquipmentLinks', links);
    const memberships = XLSX.utils.sheet_to_json(workbook.Sheets.FMESMemberships);
    memberships.forEach((row) => { row.FMESKey = ''; row.FailureModeKey = ''; });
    replaceRows(workbook, 'FMESMemberships', memberships);
    const edited = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' });
    const imported = SE.storage.ExcelImport.importWorkbook(edited);
    assert.ok(imported.functions.some((fn) => fn.parentKey));
    imported.failureModes.forEach((failureMode) => assert.ok(imported.equipment.some((equipment) => equipment.key === failureMode.equipmentKey)));
    assert.equal(imported.functionEquipmentLinks.length, links.length);
    assert.equal(imported.fmesMemberships.length, memberships.length);
    assert.equal(SE.Validation.validateAnalysis(imported, null), true);
  });

  test('FMES export visibly separates calculated, applied, mode, and override justification', () => {
    const value = richAnalysis();
    const workbook = SE.storage.ExcelExport.buildWorkbook(value);
    const rows = XLSX.utils.sheet_to_json(workbook.Sheets.FMES);
    const overridden = rows.find((row) => row.CalculationMode === 'OVERRIDDEN');
    assert.ok(overridden);
    assert.equal(overridden.CalculatedLambda, '3E-6');
    assert.equal(overridden.AppliedLambda, '2.5E-6');
    assert.equal(overridden.OverrideLambda, '2.5E-6');
    assert.equal(overridden.OverrideJustification, 'Demonstration engineering justification');
  });

  test('Imported workbook conflict is detected by immutable key or engineering ID', async () => {
    const { source, data } = await exported();
    const imported = SE.storage.ExcelImport.importWorkbook(data);
    const database = { schema: 'SafetyEngineeringDatabase', schemaVersion: 1, databaseMetadata: { databaseId: 'db' }, analyses: [source] };
    assert.equal(SE.storage.ConflictManager.conflictingAnalysis(database, imported).key, source.key);
    imported.key = SE.util.uid('analysis');
    assert.equal(SE.storage.ConflictManager.conflictingAnalysis(database, imported).key, source.key);
  });

  test('Independent openpyxl reader validates workbook structure and formatting', async () => {
    const { data } = await exported();
    const temporary = path.join(os.tmpdir(), `safety-engineering-${process.pid}.xlsx`);
    fs.writeFileSync(temporary, Buffer.from(data));
    try {
      const result = spawnSync('python3', [path.join(root, 'tests', 'verify_xlsx.py'), temporary], { encoding: 'utf8' });
      if (result.status === 77) return 'BLOCKED';
      assert.equal(result.status, 0, result.stderr || result.stdout);
      assert.equal(JSON.parse(result.stdout).status, 'PASS');
    } finally {
      fs.rmSync(temporary, { force: true });
    }
  });

  test('Demonstration JSON and XLSX artifacts are present and reimportable', () => {
    const jsonPath = path.join(root, 'examples', 'Demonstration_Analysis.json');
    const xlsxPath = path.join(root, 'examples', 'Demonstration_Analysis.xlsx');
    assert.ok(fs.existsSync(jsonPath), 'Demonstration JSON missing');
    assert.ok(fs.existsSync(xlsxPath), 'Demonstration XLSX missing');
    const database = SE.storage.DatabaseMigration.deserialize(fs.readFileSync(jsonPath, 'utf8'));
    assert.equal(database.analyses[0].id, 'DEMO-001');
    const imported = SE.storage.ExcelImport.importWorkbook(fs.readFileSync(xlsxPath));
    assert.equal(imported.id, 'DEMO-001');
    assert.ok(imported.fmes.some((fmes) => fmes.lambdaMode === 'override'));
  });
};
