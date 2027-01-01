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
const Compact = SE.storage.ExcelCompact;

async function exported(value) {
  const source = value || richAnalysis();
  const data = await SE.storage.ExcelExport.exportArrayBuffer(source);
  return { source, data };
}

function replaceRows(workbook, name, rows) {
  const headers = rows.length ? Object.keys(rows[0]) : workbook.Sheets[name] ? XLSX.utils.sheet_to_json(workbook.Sheets[name], { header: 1 })[0] : [];
  workbook.Sheets[name] = XLSX.utils.json_to_sheet(rows, { header: headers });
}

function setCell(sheet, address, value) {
  if (value === '') {
    delete sheet[address];
    return;
  }
  const cell = sheet[address] || {};
  cell.t = 's';
  cell.v = String(value);
  cell.w = String(value);
  sheet[address] = cell;
}

function blankColumn(table, sheet, header) {
  table.records.forEach((row) => { if (row.cells[header]) setCell(sheet, row.cells[header].cell, ''); });
}

function compactTable(workbook, sheetName, firstHeader) {
  const grid = Compact.readGrid(workbook, sheetName);
  return { grid, table: Compact.table(grid, firstHeader) };
}

function compactSection(workbook, sheetName, title) {
  const grid = Compact.readGrid(workbook, sheetName);
  return Compact.section(grid, title, false);
}

function databaseWith(value) {
  return { schema: 'SafetyEngineeringDatabase', schemaVersion: 1, databaseMetadata: { databaseId: 'db' }, analyses: [value] };
}

function assertRecordSetsEqual(expected, actual, collection) {
  assert.equal(actual.length, expected.length, `${collection} count`);
  const actualByKey = new Map(actual.map((record) => [record.key, record]));
  expected.forEach((record) => assert.deepEqual(actualByKey.get(record.key), record, `${collection}:${record.key}`));
}

function assertSameAnalysis(source, imported) {
  ['key', 'id', 'name', 'description', 'revision', 'lambdaUnit', 'workingConfigurationKey', 'status', 'createdAt', 'modifiedAt', 'nextFailureModeNumber', 'nextFmesNumber'].forEach((field) => assert.equal(imported[field], source[field], field));
  ['configurations', 'functions', 'equipment', 'functionEquipmentLinks', 'failureModes', 'failureModeFunctionLinks', 'failureEffects', 'fmes', 'fmesMemberships', 'customParameters', 'customParameterValues', 'severityScale', 'probabilityScale', 'history'].forEach((collection) => assertRecordSetsEqual(source[collection], imported[collection], collection));
  assert.equal(SE.Validation.validateAnalysis(imported, null), true);
}

function duplicatedAnalysis() {
  const value = richAnalysis();
  SE.model.Configuration.duplicate(value, value.configurations[0].key, 'COPY');
  return value;
}

module.exports = (test) => {
  test('Workbook contains five human-readable controlled worksheets with centralized traceability', () => {
    const value = richAnalysis();
    const workbook = SE.storage.ExcelExport.buildWorkbook(value);
    assert.deepEqual(workbook.SheetNames, ['Analysis', 'Equipment', 'Functions', 'FMEA', 'FMES']);
    const analysisGrid = Compact.readGrid(workbook, 'Analysis');
    const configurations = Compact.section(analysisGrid, Compact.SECTIONS.configurations);
    const metadata = Compact.metadata(analysisGrid, configurations.titleRow);
    assert.equal(metadata.values['Analysis ID'], value.id);
    assert.equal(metadata.values['Analysis Key'], value.key);
    assert.equal(metadata.values.Schema, Compact.CURRENT_SCHEMA);
    assert.equal(metadata.values.Name, value.name);
    const { table: failureModes } = compactTable(workbook, 'FMEA', 'Failure Mode Key');
    assert.equal(failureModes.records.length, value.failureModes.length);
    assert.equal(failureModes.records[0].values['Failure Mode ID'], value.failureModes[0].id);
    assert.equal(failureModes.records[0].values['Owning Equipment ID'], value.equipment.find((equipment) => equipment.key === value.failureModes[0].equipmentKey).id);
    assert.equal(failureModes.records[0].values['Failure Mode Key'], value.failureModes[0].key);
    const { table: functions } = compactTable(workbook, 'Functions', 'Function Key');
    const { table: equipment } = compactTable(workbook, 'Equipment', 'Equipment Key');
    assert.equal(functions.records.length, value.functions.length);
    assert.equal(equipment.records.length, value.equipment.length);
    assert.ok(functions.headers.includes('Attached Equipment IDs (automatic)'));
    assert.ok(functions.headers.includes('Failure Mode IDs (automatic)'));
    assert.ok(functions.headers.includes('FMES IDs (automatic)'));
    assert.ok(equipment.headers.includes('Attached Function IDs (automatic)'));
    assert.ok(equipment.headers.includes('Failure Mode IDs (automatic)'));
    assert.ok(equipment.headers.includes('FMES IDs (automatic)'));
    assert.ok(Compact.section(analysisGrid, Compact.SECTIONS.functionEquipmentLinks));
    assert.ok(Compact.section(analysisGrid, Compact.SECTIONS.failureModeFunctionLinks));
    assert.ok(Compact.section(analysisGrid, Compact.SECTIONS.fmesMemberships));
    assert.ok(Compact.section(analysisGrid, Compact.SECTIONS.history));
    assert.equal(Compact.section(Compact.readGrid(workbook, 'FMEA'), Compact.SECTIONS.functions, false), null);
    assert.equal(Compact.section(Compact.readGrid(workbook, 'FMES'), Compact.SECTIONS.configurations, false), null);
    assert.equal(workbook.SheetNames.includes('EmbeddedJson'), false);
  });

  test('XLSX package is well-formed with frozen main headers, filters, widths, hidden technical columns, and wrapped styling', async () => {
    const { data } = await exported();
    const zip = await JSZip.loadAsync(data);
    const workbook = XLSX.read(data, { type: 'array' });
    assert.deepEqual(workbook.SheetNames, ['Analysis', 'Equipment', 'Functions', 'FMEA', 'FMES']);
    for (let index = 0; index < workbook.SheetNames.length; index += 1) {
      const xml = await zip.file(`xl/worksheets/sheet${index + 1}.xml`).async('string');
      const document = new JSDOM(xml, { contentType: 'text/xml' }).window.document;
      assert.equal(document.querySelector('parsererror'), null, workbook.SheetNames[index]);
      assert.equal((xml.match(/state="frozen"/g) || []).length, 1, workbook.SheetNames[index]);
      assert.match(xml, /<col /);
      assert.match(xml, /<autoFilter /);
      if (workbook.SheetNames[index] !== 'Analysis') assert.match(xml, /hidden="(?:1|true)"/);
    }
    const styles = await zip.file('xl/styles.xml').async('string');
    assert.match(styles, /wrapText="1"/);
    assert.match(styles, /FF1F4E78/);
  });

  test('Five-sheet round-trip preserves every collection, multiple configurations, inactive records, overrides, and history', async () => {
    const source = duplicatedAnalysis();
    source.functionEquipmentLinks[0].status = 'inactive';
    source.failureModeFunctionLinks[0].status = 'inactive';
    source.customParameterValues[0].status = 'inactive';
    source.functions[0].id = 'EF|001';
    const inspection = source.customParameters.find((parameter) => parameter.name === 'Inspection Method');
    inspection.options = ['Visual|Detailed', 'Borescope', 'Test'];
    inspection.defaultValue = 'Visual|Detailed';
    SE.Validation.validateAnalysis(source, null);
    const { data } = await exported(source);
    const imported = SE.storage.ExcelImport.importWorkbook(data);
    assertSameAnalysis(source, imported);
    const secondData = await SE.storage.ExcelExport.exportArrayBuffer(imported);
    const secondImport = SE.storage.ExcelImport.importWorkbook(secondData);
    assertSameAnalysis(source, secondImport);
  });

  test('Legacy two-sheet compact workbooks remain importable without losing their source schema', async () => {
    const source = duplicatedAnalysis();
    const workbook = SE.storage.ExcelCompactExport.buildLegacyCompactWorkbook(source);
    assert.deepEqual(workbook.SheetNames, ['FMEA', 'FMES']);
    const data = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' });
    const imported = SE.storage.ExcelImport.importWorkbook(data);
    assertSameAnalysis(source, imported);
    assert.equal(imported.excelSource.format, Compact.SCHEMA);
  });

  test('Lambda round-trip preserves full numeric precision', async () => {
    const value = richAnalysis();
    const precise = 1.23456789012345e-7;
    value.failureModes[0].lambda = precise;
    const { data } = await exported(value);
    const imported = SE.storage.ExcelImport.importWorkbook(data);
    assert.equal(imported.failureModes[0].lambda, precise);
  });

  test('Compact visible engineering IDs resolve cross-sheet relationships when technical key cells are blank', async () => {
    const { source, data } = await exported();
    const workbook = XLSX.read(data, { type: 'array' });
    const analysisSheet = workbook.Sheets.Analysis;
    const functionsSheet = workbook.Sheets.Functions;
    const equipmentSheet = workbook.Sheets.Equipment;
    const fmeaSheet = workbook.Sheets.FMEA;
    const fmesSheet = workbook.Sheets.FMES;
    const { table: functionTable } = compactTable(workbook, 'Functions', 'Function Key');
    blankColumn(functionTable, functionsSheet, 'Parent Function Key');
    const { table: equipmentTable } = compactTable(workbook, 'Equipment', 'Equipment Key');
    blankColumn(equipmentTable, equipmentSheet, 'Parent Equipment Key');
    const { table: failureModeTable } = compactTable(workbook, 'FMEA', 'Failure Mode Key');
    blankColumn(failureModeTable, fmeaSheet, 'Owning Equipment Key');
    blankColumn(failureModeTable, fmeaSheet, 'Attached Function Keys (automatic)');
    const functionLinks = compactSection(workbook, 'Analysis', Compact.SECTIONS.functionEquipmentLinks);
    blankColumn(functionLinks, analysisSheet, 'Function Key');
    blankColumn(functionLinks, analysisSheet, 'Equipment Key');
    const failureLinks = compactSection(workbook, 'Analysis', Compact.SECTIONS.failureModeFunctionLinks);
    blankColumn(failureLinks, analysisSheet, 'Failure Mode Key');
    blankColumn(failureLinks, analysisSheet, 'Function Key');
    const { table: fmesTable } = compactTable(workbook, 'FMES', 'FMES Key');
    blankColumn(fmesTable, fmesSheet, 'Configuration Key');
    blankColumn(fmesTable, fmesSheet, 'Scope Key');
    blankColumn(fmesTable, fmesSheet, 'Severity Key');
    blankColumn(fmesTable, fmesSheet, 'Probability Key');
    blankColumn(fmesTable, fmesSheet, 'Contributing Failure Mode Keys (automatic)');
    const memberships = compactSection(workbook, 'Analysis', Compact.SECTIONS.fmesMemberships);
    blankColumn(memberships, analysisSheet, 'Configuration Key');
    blankColumn(memberships, analysisSheet, 'FMES Key');
    blankColumn(memberships, analysisSheet, 'Failure Mode Key');
    const edited = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' });
    const imported = SE.storage.ExcelImport.importWorkbook(edited);
    assert.ok(imported.functions.some((fn) => fn.parentKey));
    imported.failureModes.forEach((failureMode) => assert.ok(imported.equipment.some((item) => item.key === failureMode.equipmentKey)));
    assert.equal(imported.functionEquipmentLinks.length, source.functionEquipmentLinks.length);
    assert.equal(imported.failureModeFunctionLinks.length, source.failureModeFunctionLinks.length);
    assert.equal(imported.fmesMemberships.length, source.fmesMemberships.length);
    assert.equal(SE.Validation.validateAnalysis(imported, null), true);
  });

  test('Automatic traceability columns are ignored as authoritative import input', async () => {
    const { source, data } = await exported();
    const workbook = XLSX.read(data, { type: 'array' });
    const equipment = compactTable(workbook, 'Equipment', 'Equipment Key').table;
    const functions = compactTable(workbook, 'Functions', 'Function Key').table;
    const failureModes = compactTable(workbook, 'FMEA', 'Failure Mode Key').table;
    const fmes = compactTable(workbook, 'FMES', 'FMES Key').table;
    equipment.records.forEach((row) => setCell(workbook.Sheets.Equipment, row.cells['Attached Function IDs (automatic)'].cell, '["NOT-A-FUNCTION"]'));
    functions.records.forEach((row) => setCell(workbook.Sheets.Functions, row.cells['Failure Mode IDs (automatic)'].cell, '["NOT-A-FAILURE-MODE"]'));
    failureModes.records.forEach((row) => setCell(workbook.Sheets.FMEA, row.cells['Attached Function IDs (automatic)'].cell, '["NOT-A-FUNCTION"]'));
    fmes.records.forEach((row) => setCell(workbook.Sheets.FMES, row.cells['Contributing Failure Mode IDs (automatic)'].cell, '["NOT-A-FAILURE-MODE"]'));
    const imported = SE.storage.ExcelImport.importWorkbook(XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }));
    assertSameAnalysis(source, imported);
  });

  test('Legacy 16-sheet workbooks remain importable with visible ID relationship resolution', () => {
    const source = richAnalysis();
    const workbook = SE.storage.ExcelExport.buildLegacyWorkbook(source);
    assert.equal(workbook.SheetNames.length, 16);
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

  test('FMES export visibly separates automatic values, mode, and override justification', () => {
    const value = richAnalysis();
    const workbook = SE.storage.ExcelExport.buildWorkbook(value);
    const { table } = compactTable(workbook, 'FMES', 'FMES Key');
    const overridden = table.records.find((row) => row.values['Calculation Mode'] === 'OVERRIDDEN');
    assert.ok(overridden);
    assert.equal(overridden.values['Calculated Lambda (automatic)'], '3E-6');
    assert.equal(overridden.values['Applied Lambda (automatic)'], '2.5E-6');
    assert.equal(overridden.values['Override Lambda'], '2.5E-6');
    assert.equal(overridden.values['Override Justification'], 'Demonstration engineering justification');
  });

  test('Identical imports have no differences and edits report exact cells with Excel and database values', async () => {
    const local = richAnalysis();
    const identical = SE.storage.ExcelImport.importWorkbook(await SE.storage.ExcelExport.exportArrayBuffer(local));
    assert.deepEqual(SE.storage.ConflictManager.differences(local, identical), []);
    const changed = SE.util.clone(local);
    changed.failureModes[0].title = 'Changed in Excel';
    const effect = changed.failureEffects.find((item) => item.failureModeKey === changed.failureModes[0].key && item.configurationKey === changed.configurations[0].key);
    effect.detection = 'Excel detection changed';
    const changedWorkbook = XLSX.read(await SE.storage.ExcelExport.exportArrayBuffer(changed), { type: 'array' });
    const changedSheet = changedWorkbook.Sheets.FMEA;
    const { table: changedTable } = compactTable(changedWorkbook, 'FMEA', 'Failure Mode Key');
    const newOwner = changed.equipment.find((equipment) => equipment.key !== changed.failureModes[0].equipmentKey);
    setCell(changedSheet, changedTable.records[0].cells['Owning Equipment ID'].cell, newOwner.id);
    const imported = SE.storage.ExcelImport.importWorkbook(XLSX.write(changedWorkbook, { type: 'array', bookType: 'xlsx' }));
    assert.equal(imported.failureModes[0].equipmentKey, newOwner.key);
    const differences = SE.storage.ConflictManager.differences(local, imported);
    const title = differences.find((item) => item.recordType === 'failureModes' && item.field === 'title');
    assert.ok(title);
    assert.equal(title.localValue, local.failureModes[0].title);
    assert.equal(title.importedValue, 'Changed in Excel');
    assert.equal(title.source.sheet, 'FMEA');
    assert.match(title.source.cell, /^[A-Z]+[0-9]+$/);
    assert.equal(title.source.header, 'Title');
    const owner = differences.find((item) => item.recordType === 'failureModes' && item.field === 'equipmentKey');
    assert.ok(owner);
    assert.equal(owner.importedValue, newOwner.id);
    assert.equal(owner.source.header, 'Owning Equipment ID');
    const detection = differences.find((item) => item.recordType === 'failureEffects' && item.field === 'detection');
    assert.ok(detection);
    assert.equal(detection.source.header, 'GEN — Detection');
    assert.equal(detection.localValue, local.failureEffects.find((item) => item.key === effect.key).detection);
    assert.equal(detection.importedValue, 'Excel detection changed');
  });

  test('A new configuration and its own records merge automatically when all common data is unchanged', async () => {
    const local = richAnalysis();
    const changed = SE.util.clone(local);
    SE.model.Configuration.duplicate(changed, changed.configurations[0].key, 'COPY');
    const imported = SE.storage.ExcelImport.importWorkbook(await SE.storage.ExcelExport.exportArrayBuffer(changed));
    const database = databaseWith(SE.util.clone(local));
    const plan = SE.storage.ConflictManager.planImport(database, imported);
    assert.equal(plan.canMerge, true);
    assert.equal(plan.commonDifferences.length, 0);
    assert.deepEqual(plan.newConfigurations.map((configuration) => configuration.id), ['COPY']);
    const result = SE.storage.ConflictManager.applyToDraft(database, imported, 'mergeConfigurations');
    assert.equal(result.changed, true);
    assert.deepEqual(result.configurations, ['COPY']);
    const merged = database.analyses[0];
    assert.equal(merged.configurations.length, local.configurations.length + 1);
    assert.equal(merged.workingConfigurationKey, local.workingConfigurationKey);
    ['functions', 'equipment', 'functionEquipmentLinks', 'failureModes', 'failureModeFunctionLinks', 'customParameters', 'severityScale', 'probabilityScale'].forEach((collection) => assert.deepEqual(merged[collection], local[collection], collection));
    assert.deepEqual(merged.configurations.filter((configuration) => configuration.id !== 'COPY'), local.configurations);
    assert.deepEqual(merged.failureEffects.filter((effect) => local.failureEffects.some((item) => item.key === effect.key)), local.failureEffects);
    assert.equal(merged.failureModes.length, local.failureModes.length);
    assert.ok(merged.history.some((entry) => entry.operation === 'XLSXConfigurationsMerged'));
    assert.equal(SE.Validation.validateDatabase(database), true);
  });

  test('Common evolution blocks automatic configuration merge and leaves local data untouched', async () => {
    const local = richAnalysis();
    const changed = duplicatedAnalysis();
    changed.failureModes[0].title = 'Common title changed';
    const imported = SE.storage.ExcelImport.importWorkbook(await SE.storage.ExcelExport.exportArrayBuffer(changed));
    const database = databaseWith(SE.util.clone(local));
    const before = JSON.stringify(database);
    const plan = SE.storage.ConflictManager.planImport(database, imported);
    assert.equal(plan.canMerge, false);
    assert.ok(plan.commonDifferences.some((item) => item.field === 'title' && item.source && item.source.cell));
    assert.throws(() => SE.storage.ConflictManager.applyToDraft(database, imported, 'mergeConfigurations'), /common engineering data has changed/);
    assert.equal(JSON.stringify(database), before);
    const kept = SE.storage.ConflictManager.applyToDraft(database, imported, 'keepLocal');
    assert.equal(kept.changed, false);
    assert.equal(JSON.stringify(database), before);
  });

  test('Common history evolution also blocks automatic configuration merge', async () => {
    const local = richAnalysis();
    const changed = duplicatedAnalysis();
    SE.services.History.record(changed, { recordType: 'Function', recordKey: changed.functions[0].key, recordId: changed.functions[0].id, operation: 'CommonEngineeringReview', previousValue: 'Local review', newValue: 'Excel review' });
    const imported = SE.storage.ExcelImport.importWorkbook(await SE.storage.ExcelExport.exportArrayBuffer(changed));
    const database = databaseWith(SE.util.clone(local));
    const before = JSON.stringify(database);
    const plan = SE.storage.ConflictManager.planImport(database, imported);
    assert.equal(plan.canMerge, false);
    assert.ok(plan.commonDifferences.some((item) => item.recordType === 'history' && item.changeType === 'added' && String(item.importedValue).includes('CommonEngineeringReview')));
    assert.throws(() => SE.storage.ConflictManager.applyToDraft(database, imported, 'mergeConfigurations'), /common engineering data has changed/);
    assert.equal(JSON.stringify(database), before);
  });

  test('A configuration added only through new Excel effect columns is detected and merged safely', () => {
    const local = richAnalysis();
    const workbook = SE.storage.ExcelExport.buildWorkbook(local);
    const sheet = workbook.Sheets.FMEA;
    const { table } = compactTable(workbook, 'FMEA', 'Failure Mode Key');
    const descriptors = Compact.effectColumns('GEN', SE.model.Parameters.definitions(local, 'configurationEffect', true));
    const range = XLSX.utils.decode_range(sheet['!ref']);
    const startColumn = range.e.c + 1;
    descriptors.forEach((descriptor, index) => {
      const sourceColumn = table.headerCells[descriptor.label].column;
      const targetColumn = startColumn + index;
      const rows = [table.headerRow, ...table.records.map((row) => row.row)];
      rows.forEach((row) => {
        const source = sheet[XLSX.utils.encode_cell({ r: row, c: sourceColumn })];
        if (!source) return;
        const targetAddress = XLSX.utils.encode_cell({ r: row, c: targetColumn });
        const raw = source.w === undefined ? source.v : source.w;
        if (row === table.headerRow) {
          setCell(sheet, targetAddress, descriptor.label.replace(/^GEN — /, 'NEW — '));
          return;
        }
        const clear = ['key', 'configurationKey', 'createdAt', 'modifiedAt'].includes(descriptor.field);
        setCell(sheet, targetAddress, clear ? '' : raw);
      });
    });
    sheet['!ref'] = XLSX.utils.encode_range({ s: range.s, e: { r: range.e.r, c: startColumn + descriptors.length - 1 } });
    const imported = SE.storage.ExcelImport.importWorkbook(XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }));
    const configuration = imported.configurations.find((item) => item.id === 'NEW');
    assert.ok(configuration);
    assert.equal(imported.failureEffects.filter((effect) => effect.configurationKey === configuration.key).length, local.failureModes.length);
    const database = databaseWith(SE.util.clone(local));
    const plan = SE.storage.ConflictManager.planImport(database, imported);
    assert.equal(plan.canMerge, true);
    assert.equal(plan.commonDifferences.length, 0);
    SE.storage.ConflictManager.applyToDraft(database, imported, 'mergeConfigurations');
    assert.ok(database.analyses[0].configurations.some((item) => item.id === 'NEW'));
    assert.equal(SE.Validation.validateDatabase(database), true);
  });

  test('Imported workbook conflict is detected by immutable key or engineering ID', async () => {
    const { source, data } = await exported();
    const imported = SE.storage.ExcelImport.importWorkbook(data);
    const database = databaseWith(source);
    assert.equal(SE.storage.ConflictManager.conflictingAnalysis(database, imported).key, source.key);
    imported.key = SE.util.uid('analysis');
    assert.equal(SE.storage.ConflictManager.conflictingAnalysis(database, imported).key, source.key);
  });

  test('Independent openpyxl reader validates compact workbook structure and formatting', async () => {
    const { data } = await exported();
    const temporary = path.join(os.tmpdir(), `safety-engineering-${process.pid}.xlsx`);
    fs.writeFileSync(temporary, Buffer.from(data));
    try {
      const result = spawnSync('python3', [path.join(root, 'tests', 'verify_xlsx.py'), temporary], { encoding: 'utf8' });
      if (result.status === 77) return 'BLOCKED';
      assert.equal(result.status, 0, result.stderr || result.stdout);
      const report = JSON.parse(result.stdout);
      assert.equal(report.status, 'PASS');
      assert.equal(report.sheets, 5);
    } finally {
      fs.rmSync(temporary, { force: true });
    }
  });

  test('Demonstration JSON and compact XLSX artifacts are present and reimportable', () => {
    const jsonPath = path.join(root, 'examples', 'Demonstration_Analysis.json');
    const xlsxPath = path.join(root, 'examples', 'Demonstration_Analysis.xlsx');
    assert.ok(fs.existsSync(jsonPath), 'Demonstration JSON missing');
    assert.ok(fs.existsSync(xlsxPath), 'Demonstration XLSX missing');
    const database = SE.storage.DatabaseMigration.deserialize(fs.readFileSync(jsonPath, 'utf8'));
    assert.equal(database.analyses[0].id, 'DEMO-001');
    const workbook = XLSX.read(fs.readFileSync(xlsxPath), { type: 'array' });
    assert.deepEqual(workbook.SheetNames, ['Analysis', 'Equipment', 'Functions', 'FMEA', 'FMES']);
    const imported = SE.storage.ExcelImport.importWorkbook(fs.readFileSync(xlsxPath));
    assert.equal(imported.id, 'DEMO-001');
    assert.ok(imported.fmes.some((fmes) => fmes.lambdaMode === 'override'));
  });
};
