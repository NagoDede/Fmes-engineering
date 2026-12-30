'use strict';

const assert = require('node:assert/strict');
const { SE, analysis, commit } = require('./load-model');

function failureModeSetup() {
  const value = analysis();
  const fn = SE.model.Functions.create(value, { id: 'EF-001', title: 'Function' });
  const equipment = SE.model.Equipment.create(value, { id: 'EQ-001', title: 'Equipment' });
  SE.model.Relationships.attachFunctionEquipment(value, fn.key, equipment.key);
  const failureMode = SE.model.FailureModes.create(value, { equipmentKey: equipment.key, title: 'Failure', lambda: '1.0E-6' });
  return { value, fn, equipment, failureMode };
}

module.exports = (test) => {
  test('Permanent deletion removes an inactive failure mode and owned dependents while retaining audit history and sequence', () => {
    const { value, fn, equipment, failureMode } = failureModeSetup();
    SE.model.FailureEffects.update(value, failureMode.key, value.workingConfigurationKey, { detection: 'Detection' });
    const parameter = SE.model.Parameters.createDefinition(value, { name: 'Evidence', dataType: 'text', scope: 'failureMode' });
    SE.model.Parameters.setValue(value, parameter.key, 'failureMode', failureMode.key, null, 'TEST-001');
    const fmes = SE.model.FMES.create(value, { configurationKey: value.workingConfigurationKey, scopeType: 'analysis', title: 'Combined', failureModeKeys: [failureMode.key] });
    const sequence = value.nextFailureModeNumber;
    const historyCount = value.history.length;
    SE.services.Lifecycle.inactivate(value, 'failureMode', failureMode.key);
    const result = SE.services.PermanentDeletion.deleteRecord(value, 'failureMode', failureMode.key);
    assert.equal(result.changed, true);
    assert.equal(value.failureModes.length, 0);
    assert.equal(value.failureEffects.length, 0);
    assert.equal(value.failureModeFunctionLinks.length, 0);
    assert.equal(value.fmesMemberships.length, 0);
    assert.equal(value.customParameterValues.length, 0);
    assert.equal(value.nextFailureModeNumber, sequence);
    assert.ok(value.history.length > historyCount);
    assert.ok(value.history.some((entry) => entry.operation === 'PermanentDeletion'));
    assert.ok(value.history.some((entry) => entry.recordKey === failureMode.key && entry.operation === 'Creation'));
    assert.equal(value.functions[0].key, fn.key);
    assert.equal(value.equipment[0].key, equipment.key);
    assert.equal(value.fmes[0].key, fmes.key);
    assert.equal(SE.Validation.validateAnalysis(value, null), true);
  });

  test('Active independent references block permanent deletion and the transaction rolls back', () => {
    const { value, failureMode } = failureModeSetup();
    SE.model.FMES.create(value, { configurationKey: value.workingConfigurationKey, scopeType: 'analysis', title: 'Combined', failureModeKeys: [failureMode.key] });
    failureMode.status = 'inactive';
    const before = JSON.stringify(SE.State.getAnalysis(value.key));
    const plan = SE.services.PermanentDeletion.planDeletion(value, 'failureMode', failureMode.key);
    assert.ok(plan.blockers.some((blocker) => blocker.includes('fmesMemberships')));
    assert.throws(() => commit(value, 'BlockedPermanentDeletion', (draft) => SE.services.PermanentDeletion.deleteRecord(draft, 'failureMode', failureMode.key)), /active references/);
    assert.equal(JSON.stringify(SE.State.getAnalysis(value.key)), before);
  });

  test('Permanent function deletion includes inactive descendants', () => {
    const value = analysis();
    const parent = SE.model.Functions.create(value, { id: 'EF-001', title: 'Parent' });
    const child = SE.model.Functions.createSubfunction(value, parent.key, '01', { title: 'Child' });
    SE.services.Lifecycle.inactivate(value, 'function', parent.key);
    const result = SE.services.PermanentDeletion.deleteRecord(value, 'function', parent.key);
    assert.equal(result.changed, true);
    assert.equal(value.functions.some((fn) => fn.key === parent.key), false);
    assert.equal(value.functions.some((fn) => fn.key === child.key), false);
    assert.equal(SE.Validation.validateAnalysis(value, null), true);
  });

  test('An active child blocks deletion of an inactive parent', () => {
    const value = analysis();
    const parent = SE.model.Functions.create(value, { id: 'EF-001', title: 'Parent' });
    const child = SE.model.Functions.createSubfunction(value, parent.key, '01', { title: 'Child' });
    parent.status = 'inactive';
    const plan = SE.services.PermanentDeletion.planDeletion(value, 'function', parent.key);
    assert.ok(plan.blockers.some((blocker) => blocker.includes(child.id)));
    assert.throws(() => SE.services.PermanentDeletion.deleteRecord(value, 'function', parent.key), /active references/);
    assert.equal(value.functions.length, 2);
  });

  test('Empty Inactive Records purges eligible records and preserves active engineering data', () => {
    const { value, equipment, failureMode } = failureModeSetup();
    const activeFailureMode = SE.model.FailureModes.create(value, { equipmentKey: equipment.key, title: 'Active failure' });
    SE.services.Lifecycle.inactivate(value, 'failureMode', failureMode.key);
    const result = SE.services.PermanentDeletion.emptyInactive(value);
    assert.equal(result.changed, true);
    assert.deepEqual(value.failureModes.map((record) => record.key), [activeFailureMode.key]);
    assert.equal(value.functions.length, 1);
    assert.equal(value.equipment.length, 1);
    assert.equal(SE.Validation.validateAnalysis(value, null), true);
  });

  test('Empty Inactive Records blocks active assessments that use an inactive scale level', () => {
    const { value, failureMode } = failureModeSetup();
    const level = value.severityScale[0];
    SE.model.FailureEffects.update(value, failureMode.key, value.workingConfigurationKey, { severityKey: level.key });
    level.status = 'inactive';
    const before = JSON.stringify(value);
    const plan = SE.services.PermanentDeletion.planEmpty(value);
    assert.ok(plan.blockers.some((blocker) => blocker.includes('failureEffects')));
    assert.throws(() => SE.services.PermanentDeletion.emptyInactive(value), /active references/);
    assert.equal(JSON.stringify(value), before);
  });

  test('Permanent deletion requires an inactive root record', () => {
    const { value, failureMode } = failureModeSetup();
    assert.throws(() => SE.services.PermanentDeletion.deleteRecord(value, 'failureMode', failureMode.key), /Only inactive records/);
    assert.equal(value.failureModes.length, 1);
  });
};
