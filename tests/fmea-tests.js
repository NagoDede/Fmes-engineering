'use strict';

const assert = require('node:assert/strict');
const { SE, analysis } = require('./load-model');

function setup() {
  const value = analysis();
  const fn = SE.model.Functions.create(value, { id: 'EF-001', title: 'Fuel Supply' });
  const parent = SE.model.Equipment.create(value, { id: 'EQ-001', title: 'Parent' });
  const child = SE.model.Equipment.createSubEquipment(value, parent.key, '01', { title: 'Child' });
  const first = SE.model.FailureModes.create(value, { equipmentKey: parent.key, title: 'Parent failure', lambda: '1.0E-6', functionKeys: [fn.key] });
  const second = SE.model.FailureModes.create(value, { equipmentKey: child.key, title: 'Child failure', lambda: '2.0E-6', functionKeys: [fn.key] });
  return { value, fn, parent, child, first, second };
}

module.exports = (test) => {
  test('Failure-mode IDs are automatic and analysis-specific', () => {
    const firstAnalysis = setup();
    const secondAnalysis = analysis({ id: 'A-002', name: 'Second' });
    const equipment = SE.model.Equipment.create(secondAnalysis, { id: 'EQ-001', title: 'Equipment' });
    const failureMode = SE.model.FailureModes.create(secondAnalysis, { equipmentKey: equipment.key, title: 'Independent' });
    assert.equal(firstAnalysis.first.id, 'FM-0001');
    assert.equal(firstAnalysis.second.id, 'FM-0002');
    assert.equal(failureMode.id, 'FM-0001');
  });

  test('Failure-mode identifiers are never reused after inactivation', () => {
    const { value, parent } = setup();
    SE.services.Lifecycle.inactivate(value, 'failureMode', value.failureModes[0].key);
    const next = SE.model.FailureModes.create(value, { equipmentKey: parent.key, title: 'Next' });
    assert.equal(next.id, 'FM-0003');
    assert.equal(value.nextFailureModeNumber, 4);
  });

  test('Failure mode has exactly one owner and editable common definition', () => {
    const { value, first, child } = setup();
    SE.model.FailureModes.update(value, first.key, { title: 'Updated', cause: 'Wear', localEffects: 'Effect', localDetection: 'Detection', lambda: '3.0E-5', equipmentKey: child.key });
    assert.equal(first.title, 'Updated');
    assert.equal(first.cause, 'Wear');
    assert.equal(first.lambda, 3e-5);
    assert.equal(first.equipmentKey, child.key);
    assert.throws(() => SE.model.FailureModes.create(value, { title: 'No owner' }), /Exactly one/);
  });

  test('Configuration effects are independent and use the selected working configuration', () => {
    const { value, first } = setup();
    const other = SE.model.Configuration.add(value, { id: 'ALT', name: 'ALT' });
    SE.model.FailureEffects.update(value, first.key, value.workingConfigurationKey, { nextHigherEffects: 'GEN effect', detection: 'GEN detection', endEffects: 'GEN end' });
    SE.model.FailureEffects.update(value, first.key, other.key, { nextHigherEffects: 'ALT effect', detection: 'ALT detection', endEffects: 'ALT end' });
    SE.model.Configuration.selectWorking(value, other.key);
    const table = new SE.ui.FmeaTable(null, { analysis: value });
    const row = table.getRow(first, { configurationKey: value.workingConfigurationKey });
    assert.equal(row.nextHigherEffects, 'ALT effect');
    assert.equal(row.detection, 'ALT detection');
    SE.model.Configuration.selectWorking(value, value.configurations[0].key);
    assert.equal(table.getRow(first, { configurationKey: value.workingConfigurationKey }).nextHigherEffects, 'GEN effect');
  });

  test('Detection is distinct from Local Detection and immediately follows Next Higher Effects', () => {
    const { value, first } = setup();
    SE.model.FailureModes.update(value, first.key, { localDetection: 'Local detection' });
    SE.model.FailureEffects.update(value, first.key, value.workingConfigurationKey, { nextHigherEffects: 'Higher', detection: 'Configuration detection' });
    const table = new SE.ui.FmeaTable(null, { analysis: value });
    const columns = table.getColumns();
    assert.deepEqual(columns.slice(0, 12).map((column) => column.label), ['Failure Mode ID', 'Failure Mode Title', 'Cause', 'Attached Functions', 'Local Effects', 'Local Detection', 'Lambda', 'Next Higher Effects', 'Detection', 'End Effects', 'Severity', 'Probability']);
    const row = table.getRow(first, { configurationKey: value.workingConfigurationKey });
    assert.equal(row.localDetection, 'Local detection');
    assert.equal(row.detection, 'Configuration detection');
  });

  test('All FMEA Entries filter displays every active failure mode', () => {
    const { value, first } = setup();
    SE.services.Lifecycle.inactivate(value, 'failureMode', first.key);
    const records = SE.ui.FmeaTable.getRecords(value, { type: 'analysis' });
    assert.equal(records.length, 1);
    assert.equal(records[0].id, 'FM-0002');
    assert.equal(SE.ui.FmeaTable.getRecords(value, { type: 'analysis', showInactive: true }).length, 2);
  });

  test('Equipment FMEA filters direct owners and optionally includes sub-equipment', () => {
    const { value, parent } = setup();
    const direct = SE.ui.FmeaTable.getRecords(value, { type: 'equipment', equipmentKey: parent.key });
    const recursive = SE.ui.FmeaTable.getRecords(value, { type: 'equipment', equipmentKey: parent.key, includeSubEquipment: true });
    assert.deepEqual(direct.map((record) => record.id), ['FM-0001']);
    assert.deepEqual(recursive.map((record) => record.id), ['FM-0001', 'FM-0002']);
  });

  test('Individual failure-mode view uses the same component and returns exactly one row', () => {
    const { value, first } = setup();
    const table = new SE.ui.FmeaTable(null, { analysis: value });
    const records = table.getRecords({ type: 'failureMode', failureModeKey: first.key });
    assert.equal(records.length, 1);
    assert.equal(records[0].key, first.key);
    assert.equal(table.getColumns()[0].label, 'Failure Mode ID');
    assert.ok(table instanceof SE.ui.EngineeringTable);
  });

  test('Dynamic custom parameters add table columns and retain editable values', () => {
    const { value, first } = setup();
    const parameter = SE.model.Parameters.createDefinition(value, { name: 'Inspection', dataType: 'text', scope: 'failureMode' });
    SE.model.Parameters.setValue(value, parameter.key, 'failureMode', first.key, null, 'Borescope');
    const table = new SE.ui.FmeaTable(null, { analysis: value });
    const column = table.getColumns().find((item) => item.key === `customFM:${parameter.key}`);
    assert.ok(column);
    assert.equal(table.getRow(first, { configurationKey: value.workingConfigurationKey })[column.key], 'Borescope');
  });

  test('Severity and probability assessments use scale keys rather than unrestricted text', () => {
    const { value, first } = setup();
    SE.model.FailureEffects.update(value, first.key, value.workingConfigurationKey, { severityKey: value.severityScale[4].key, probabilityKey: value.probabilityScale[1].key });
    const row = new SE.ui.FmeaTable(null, { analysis: value }).getRow(first, { configurationKey: value.workingConfigurationKey });
    assert.match(row.severity, /CAT/);
    assert.match(row.probability, /Extremely remote/);
  });

  test('Attached functions are references displayed in the unified row', () => {
    const { value, first, fn } = setup();
    const row = new SE.ui.FmeaTable(null, { analysis: value }).getRow(first, { configurationKey: value.workingConfigurationKey });
    assert.deepEqual(row.attachedFunctions, [`${fn.id} — ${fn.title}`]);
    assert.equal(value.functions.length, 1);
  });

  test('Failure-mode creation defaults to active functions associated with the owning equipment', () => {
    const value = analysis();
    const first = SE.model.Functions.create(value, { id: 'EF-001', title: 'First' });
    const second = SE.model.Functions.create(value, { id: 'EF-002', title: 'Second' });
    const equipment = SE.model.Equipment.create(value, { id: 'EQ-001', title: 'Equipment' });
    SE.model.Relationships.attachFunctionEquipment(value, first.key, equipment.key);
    SE.model.Relationships.attachFunctionEquipment(value, second.key, equipment.key);
    second.status = 'inactive';
    const failureMode = SE.model.FailureModes.create(value, { equipmentKey: equipment.key, title: 'Default functions' });
    assert.deepEqual(SE.model.Relationships.functionsForFailureMode(value, failureMode.key).map((fn) => fn.key), [first.key]);
    const explicit = SE.model.FailureModes.create(value, { equipmentKey: equipment.key, title: 'Explicit empty', functionKeys: [] });
    assert.equal(SE.model.Relationships.functionsForFailureMode(value, explicit.key).length, 0);
  });

  test('Adding a failure-mode function also attaches equipment and removal preserves that shared association', () => {
    const value = analysis();
    const fn = SE.model.Functions.create(value, { id: 'EF-001', title: 'Function' });
    const equipment = SE.model.Equipment.create(value, { id: 'EQ-001', title: 'Equipment' });
    const failureMode = SE.model.FailureModes.create(value, { equipmentKey: equipment.key, title: 'Failure', functionKeys: [] });
    SE.model.Relationships.attachFailureModeFunctionToEquipment(value, failureMode.key, fn.key);
    assert.equal(SE.model.Relationships.functionsForFailureMode(value, failureMode.key).length, 1);
    assert.equal(SE.model.Relationships.functionsForEquipment(value, equipment.key).length, 1);
    SE.model.Relationships.detachFailureModeFunction(value, failureMode.key, fn.key);
    assert.equal(SE.model.Relationships.functionsForFailureMode(value, failureMode.key).length, 0);
    assert.equal(SE.model.Relationships.functionsForEquipment(value, equipment.key).length, 1);
    failureMode.status = 'inactive';
    assert.throws(() => SE.model.Relationships.attachFailureModeFunctionToEquipment(value, failureMode.key, fn.key), /must be active/);
    failureMode.status = 'active';
    assert.equal(SE.Validation.validateAnalysis(value, null), true);
  });

  test('Lambda unit comes from analysis metadata and is not assumed', () => {
    const { value } = setup();
    assert.equal(value.lambdaUnit, 'failures per operating hour');
    value.lambdaUnit = '';
    assert.equal(value.lambdaUnit, '');
  });
};
