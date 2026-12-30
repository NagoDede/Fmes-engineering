'use strict';

const assert = require('node:assert/strict');
const { SE, analysis, commit, richAnalysis } = require('./load-model');

module.exports = (test) => {
  test('Regression — Analysis: create, open multiple, switch, save, and reopen', () => {
    const first = analysis({ id: 'REG-001', name: 'First' });
    const second = SE.model.Analysis.create({ id: 'REG-002', name: 'Second' });
    SE.state.database.analyses.push(second);
    SE.model.Functions.create(first, { id: 'EF-001', title: 'First function' });
    SE.State.selectAnalysis(second.key);
    assert.equal(SE.State.getSelectedAnalysis().functions.length, 0);
    SE.State.selectAnalysis(first.key);
    assert.equal(SE.State.getSelectedAnalysis().functions.length, 1);
    const reopened = SE.storage.DatabaseMigration.deserialize(SE.storage.DatabaseMigration.serialize(SE.state.database));
    assert.equal(reopened.analyses.length, 2);
    assert.equal(reopened.analyses.find((item) => item.key === first.key).functions.length, 1);
  });

  test('Regression — Functions: create, subfunction, move, attach, remove, inactivate, reactivate', () => {
    const value = analysis();
    const parent = SE.model.Functions.create(value, { id: 'EF-001', title: 'Parent' });
    const other = SE.model.Functions.create(value, { id: 'EF-002', title: 'Other' });
    const child = SE.model.Functions.createSubfunction(value, parent.key, '01', { title: 'Child' });
    const equipment = SE.model.Equipment.create(value, { id: 'EQ-001', title: 'Equipment' });
    SE.model.Functions.update(value, child.key, { parentKey: other.key, equipmentKeys: [equipment.key] });
    assert.equal(child.parentKey, other.key);
    assert.equal(SE.model.Relationships.equipmentForFunction(value, child.key).length, 1);
    SE.model.Functions.update(value, child.key, { equipmentKeys: [] });
    assert.equal(SE.model.Relationships.equipmentForFunction(value, child.key).length, 0);
    SE.services.Lifecycle.inactivate(value, 'function', other.key);
    assert.equal(child.status, 'inactive');
    SE.services.Lifecycle.reactivate(value, 'function', other.key, [other.key, child.key]);
    assert.equal(child.status, 'active');
  });

  test('Regression — Equipment: create, sub-equipment, move, attach, failure modes, inactivate', () => {
    const value = analysis();
    const parent = SE.model.Equipment.create(value, { id: 'EQ-001', title: 'Parent' });
    const other = SE.model.Equipment.create(value, { id: 'EQ-002', title: 'Other' });
    const child = SE.model.Equipment.createSubEquipment(value, parent.key, '01', { title: 'Child' });
    const fn = SE.model.Functions.create(value, { id: 'EF-001', title: 'Function' });
    SE.model.Equipment.update(value, child.key, { parentKey: other.key });
    SE.model.Relationships.attachFunctionEquipment(value, fn.key, child.key);
    const failureMode = SE.model.FailureModes.create(value, { equipmentKey: child.key, title: 'Failure' });
    SE.services.Lifecycle.inactivate(value, 'equipment', other.key);
    assert.equal(child.status, 'inactive');
    assert.equal(failureMode.status, 'inactive');
    assert.equal(fn.status, 'active');
  });

  test('Regression — Failure modes: automatic ID, create, edit, custom parameters, and Lambda', () => {
    const value = analysis();
    const equipment = SE.model.Equipment.create(value, { id: 'EQ-001', title: 'Equipment' });
    const parameter = SE.model.Parameters.createDefinition(value, { name: 'Regression parameter', dataType: 'text', scope: 'failureMode' });
    const failureMode = SE.model.FailureModes.create(value, { equipmentKey: equipment.key, title: 'Initial', lambda: '1.0E-6', customValues: { [parameter.key]: 'Initial value' } });
    SE.model.FailureModes.update(value, failureMode.key, { title: 'Edited', lambda: '2.5E-7', customValues: { [parameter.key]: 'Edited value' } });
    assert.equal(failureMode.id, 'FM-0001');
    assert.equal(failureMode.title, 'Edited');
    assert.equal(failureMode.lambda, 2.5e-7);
    assert.equal(SE.model.Parameters.getValue(value, parameter.key, 'failureMode', failureMode.key, null), 'Edited value');
  });

  test('Regression — FMEA: working configuration, effects, and all three display contexts', () => {
    const value = analysis();
    const fn = SE.model.Functions.create(value, { id: 'EF-001', title: 'Function' });
    const parent = SE.model.Equipment.create(value, { id: 'EQ-001', title: 'Parent' });
    const child = SE.model.Equipment.createSubEquipment(value, parent.key, '01', { title: 'Child' });
    const first = SE.model.FailureModes.create(value, { equipmentKey: parent.key, title: 'First', functionKeys: [fn.key] });
    const second = SE.model.FailureModes.create(value, { equipmentKey: child.key, title: 'Second' });
    const alternate = SE.model.Configuration.add(value, { id: 'ALT', name: 'ALT' });
    SE.model.FailureEffects.update(value, first.key, value.workingConfigurationKey, { nextHigherEffects: 'GEN', detection: 'GEN detection' });
    SE.model.FailureEffects.update(value, first.key, alternate.key, { nextHigherEffects: 'ALT', detection: 'ALT detection' });
    assert.equal(SE.ui.FmeaTable.getRecords(value, { type: 'analysis' }).length, 2);
    assert.equal(SE.ui.FmeaTable.getRecords(value, { type: 'equipment', equipmentKey: parent.key }).length, 1);
    assert.equal(SE.ui.FmeaTable.getRecords(value, { type: 'equipment', equipmentKey: parent.key, includeSubEquipment: true }).length, 2);
    assert.equal(SE.ui.FmeaTable.getRecords(value, { type: 'failureMode', failureModeKey: second.key }).length, 1);
    SE.model.Configuration.selectWorking(value, alternate.key);
    assert.equal(new SE.ui.FmeaTable(null, { analysis: value }).getRow(first, {}).nextHigherEffects, 'ALT');
  });

  test('Regression — FMES: create, edit, assign multiple failure modes, calculate, and update', () => {
    const value = analysis();
    const equipment = SE.model.Equipment.create(value, { id: 'EQ-001', title: 'Equipment' });
    const first = SE.model.FailureModes.create(value, { equipmentKey: equipment.key, title: 'First', lambda: '1.0E-6' });
    const second = SE.model.FailureModes.create(value, { equipmentKey: equipment.key, title: 'Second', lambda: '2.0E-6' });
    const fmes = SE.model.FMES.create(value, { configurationKey: value.workingConfigurationKey, scopeType: 'analysis', title: 'Initial', failureModeKeys: [first.key] });
    SE.model.FMES.update(value, fmes.key, { title: 'Edited', failureModeKeys: [first.key, second.key] });
    assert.equal(fmes.title, 'Edited');
    assert.equal(SE.services.FmesCalculation.calculatedLambda(value, fmes.key), 3e-6);
    SE.model.FMES.setMemberships(value, fmes.key, [second.key]);
    assert.equal(SE.services.FmesCalculation.calculatedLambda(value, fmes.key), 2e-6);
    assert.ok(value.history.some((entry) => entry.operation === 'MembershipChange'));
  });

  test('Regression — FMES override: override, visible warning, and restore automatic', () => {
    const value = analysis();
    const equipment = SE.model.Equipment.create(value, { id: 'EQ-001', title: 'Equipment' });
    const failureMode = SE.model.FailureModes.create(value, { equipmentKey: equipment.key, title: 'Failure', lambda: '1.0E-6' });
    const fmes = SE.model.FMES.create(value, { configurationKey: value.workingConfigurationKey, scopeType: 'analysis', title: 'FMES', failureModeKeys: [failureMode.key] });
    SE.model.FMES.setOverride(value, fmes.key, { lambda: '2.5E-6', justification: 'Regression justification' });
    const row = new SE.ui.FmesTable(null, { analysis: value }).getRow(fmes);
    assert.equal(row.calculationMode, 'OVERRIDDEN');
    assert.equal(row.calculatedLambda, '1E-6');
    assert.equal(row.appliedLambda, '2.5E-6');
    SE.model.FMES.restoreAutomatic(value, fmes.key);
    assert.equal(SE.services.FmesCalculation.appliedLambda(value, fmes), 1e-6);
    assert.equal(fmes.overrideJustification, 'Regression justification');
  });

  test('Regression — FMES lifecycle: configuration switch, contributor inactivation, and recalculation', () => {
    const value = analysis();
    const equipment = SE.model.Equipment.create(value, { id: 'EQ-001', title: 'Equipment' });
    const first = SE.model.FailureModes.create(value, { equipmentKey: equipment.key, title: 'First', lambda: '1.0E-6' });
    const second = SE.model.FailureModes.create(value, { equipmentKey: equipment.key, title: 'Second', lambda: '2.0E-6' });
    const fmes = SE.model.FMES.create(value, { configurationKey: value.workingConfigurationKey, scopeType: 'analysis', title: 'FMES', failureModeKeys: [first.key, second.key] });
    const alternate = SE.model.Configuration.add(value, { id: 'ALT', name: 'ALT' });
    SE.model.Configuration.selectWorking(value, alternate.key);
    assert.equal(SE.ui.FmesTable.getRecords(value, {}).length, 0);
    SE.model.Configuration.selectWorking(value, value.configurations[0].key);
    SE.services.Lifecycle.inactivate(value, 'failureMode', first.key);
    assert.equal(SE.services.FmesCalculation.calculatedLambda(value, fmes.key), 2e-6);
    SE.services.Lifecycle.inactivate(value, 'failureMode', second.key);
    assert.equal(fmes.status, 'inactive');
  });

  test('Regression — Excel: export, reimport, identifiers, relationships, parameters, and overrides', async () => {
    const value = richAnalysis();
    const data = await SE.storage.ExcelExport.exportArrayBuffer(value);
    const imported = SE.storage.ExcelImport.importWorkbook(data);
    assert.equal(imported.id, value.id);
    assert.deepEqual(imported.failureModes.map((item) => item.id), value.failureModes.map((item) => item.id));
    assert.equal(imported.functionEquipmentLinks.length, value.functionEquipmentLinks.length);
    assert.equal(imported.customParameterValues.length, value.customParameterValues.length);
    assert.equal(imported.fmesMemberships.length, value.fmesMemberships.length);
    assert.ok(imported.fmes.some((fmes) => fmes.lambdaMode === 'override' && fmes.overrideJustification));
  });

  test('Regression — Atomicity and history remain valid after a complete engineering workflow', () => {
    const value = richAnalysis();
    const before = SE.util.clone(value);
    assert.throws(() => commit(value, 'InvalidRegressionChange', (draft) => {
      draft.failureModes[0].equipmentKey = 'missing';
      draft.functions[0].title = 'Must roll back';
    }), /equipment owner/);
    const current = SE.State.getAnalysis(value.key);
    assert.equal(current.functions[0].title, before.functions[0].title);
    assert.equal(current.failureModes[0].equipmentKey, before.failureModes[0].equipmentKey);
    assert.equal(SE.services.Integrity.checkDatabase(SE.state.database).valid, true);
    assert.ok(current.history.length >= before.history.length);
  });
};
