'use strict';

const assert = require('node:assert/strict');
const { SE, analysis } = require('./load-model');

function setup() {
  const value = analysis();
  const fn = SE.model.Functions.create(value, { id: 'EF-001', title: 'Fuel Regulation' });
  const equipment = SE.model.Equipment.create(value, { id: 'EQ-001', title: 'Valve' });
  const fm1 = SE.model.FailureModes.create(value, { equipmentKey: equipment.key, title: 'One', lambda: '1.0E-6' });
  const fm2 = SE.model.FailureModes.create(value, { equipmentKey: equipment.key, title: 'Two', lambda: '2.0E-6' });
  const fm3 = SE.model.FailureModes.create(value, { equipmentKey: equipment.key, title: 'Three', lambda: '5.0E-7' });
  const fmes = SE.model.FMES.create(value, { configurationKey: value.workingConfigurationKey, scopeType: 'function', scopeKey: fn.key, title: 'Combined', failureModeKeys: [fm1.key, fm2.key, fm3.key] });
  return { value, fn, equipment, fm1, fm2, fm3, fmes };
}

module.exports = (test) => {
  test('FMES creation stores configuration, scope, and immutable identity', () => {
    const { value, fmes, fn } = setup();
    assert.equal(fmes.id, 'FMES-001');
    assert.equal(fmes.configurationKey, value.workingConfigurationKey);
    assert.equal(fmes.scopeType, 'function');
    assert.equal(fmes.scopeKey, fn.key);
    assert.ok(fmes.key);
    assert.equal(value.failureModes.length, 3);
  });

  test('Automatic FMES Lambda sums active contributors using the specification example', () => {
    const { value, fmes } = setup();
    assert.ok(Math.abs(SE.services.FmesCalculation.calculatedLambda(value, fmes.key) - 3.5e-6) < 1e-15);
    assert.equal(SE.util.formatLambda(SE.services.FmesCalculation.calculatedLambda(value, fmes.key)), '3.5E-6');
  });

  test('Membership addition and removal update calculated Lambda', () => {
    const { value, fmes, fm1, fm2, fm3 } = setup();
    SE.model.FMES.setMemberships(value, fmes.key, [fm1.key]);
    assert.equal(SE.services.FmesCalculation.calculatedLambda(value, fmes.key), 1e-6);
    SE.model.FMES.setMemberships(value, fmes.key, [fm1.key, fm2.key, fm3.key]);
    assert.ok(Math.abs(SE.services.FmesCalculation.calculatedLambda(value, fmes.key) - 3.5e-6) < 1e-15);
  });

  test('Contributing failure-mode Lambda changes update FMES result', () => {
    const { value, fmes, fm1 } = setup();
    SE.model.FailureModes.update(value, fm1.key, { lambda: '4.0E-6' });
    assert.ok(Math.abs(SE.services.FmesCalculation.calculatedLambda(value, fmes.key) - 6.5e-6) < 1e-15);
  });

  test('Inactive contributors are excluded from FMES Lambda', () => {
    const { value, fmes, fm2 } = setup();
    SE.services.Lifecycle.inactivate(value, 'failureMode', fm2.key);
    assert.ok(Math.abs(SE.services.FmesCalculation.calculatedLambda(value, fmes.key) - 1.5e-6) < 1e-15);
  });

  test('A failure mode can contribute to several FMES without record duplication', () => {
    const { value, fm1 } = setup();
    const other = SE.model.FMES.create(value, { configurationKey: value.workingConfigurationKey, scopeType: 'analysis', title: 'Other', failureModeKeys: [fm1.key] });
    assert.equal(value.failureModes.length, 3);
    assert.equal(SE.services.FmesCalculation.contributingFailureModes(value, other.key)[0].key, fm1.key);
  });

  test('Manual override requires a numeric Lambda and engineering justification', () => {
    const { value, fmes } = setup();
    assert.throws(() => SE.model.FMES.setOverride(value, fmes.key, { lambda: '2.5E-6', justification: '' }), /justification/);
    assert.throws(() => SE.model.FMES.setOverride(value, fmes.key, { lambda: 'bad', justification: 'Reason' }), /Lambda/);
  });

  test('Override displays calculated and applied values with explicit OVERRIDDEN text', () => {
    const { value, fmes } = setup();
    SE.model.FMES.setOverride(value, fmes.key, { lambda: '2.5E-6', justification: 'Engineering reason' });
    const row = new SE.ui.FmesTable(null, { analysis: value }).getRow(fmes);
    assert.equal(row.calculatedLambda, '3.5E-6');
    assert.equal(row.appliedLambda, '2.5E-6');
    assert.equal(row.calculationMode, 'OVERRIDDEN');
    assert.equal(row.overrideJustification, 'Engineering reason');
  });

  test('Underlying automatic value continues updating during override', () => {
    const { value, fmes, fm1 } = setup();
    SE.model.FMES.setOverride(value, fmes.key, { lambda: '9.0E-6', justification: 'Conservative value' });
    SE.model.FailureModes.update(value, fm1.key, { lambda: '2.0E-6' });
    assert.ok(Math.abs(SE.services.FmesCalculation.calculatedLambda(value, fmes.key) - 4.5e-6) < 1e-15);
    assert.equal(SE.services.FmesCalculation.appliedLambda(value, fmes), 9e-6);
  });

  test('Restore automatic calculation preserves override information and records history', () => {
    const { value, fmes } = setup();
    SE.model.FMES.setOverride(value, fmes.key, { lambda: '2.5E-6', justification: 'Preserved reason' });
    SE.model.FMES.restoreAutomatic(value, fmes.key);
    assert.equal(fmes.lambdaMode, 'calculated');
    assert.equal(SE.services.FmesCalculation.appliedLambda(value, fmes), SE.services.FmesCalculation.calculatedLambda(value, fmes.key));
    assert.equal(fmes.overrideLambda, 2.5e-6);
    assert.equal(fmes.overrideJustification, 'Preserved reason');
    assert.ok(fmes.overrideRestoredAt);
    assert.ok(value.history.some((entry) => entry.operation === 'OverrideRestoration'));
  });

  test('FMES is inactivated when it loses its last valid contributor', () => {
    const { value, fmes, fm1, fm2, fm3 } = setup();
    [fm1, fm2, fm3].forEach((failureMode) => SE.services.Lifecycle.inactivate(value, 'failureMode', failureMode.key));
    assert.equal(fmes.status, 'inactive');
    assert.ok(value.history.some((entry) => entry.operation === 'AutomaticInactivation' && entry.recordKey === fmes.key));
  });

  test('Empty newly created FMES draft is not automatically inactivated', () => {
    const { value, equipment, fm1 } = setup();
    const draft = SE.model.FMES.create(value, { configurationKey: value.workingConfigurationKey, scopeType: 'equipment', scopeKey: equipment.key, title: 'Empty draft' });
    SE.services.Lifecycle.inactivate(value, 'failureMode', fm1.key);
    assert.equal(draft.status, 'active');
    assert.equal(draft.isNewDraft, true);
  });

  test('FMES table filters by working configuration', () => {
    const { value, fmes } = setup();
    const other = SE.model.Configuration.add(value, { id: 'ALT', name: 'ALT' });
    SE.model.FMES.create(value, { configurationKey: other.key, scopeType: 'analysis', title: 'Alternative' });
    assert.deepEqual(SE.ui.FmesTable.getRecords(value, { configurationKey: value.workingConfigurationKey }).map((item) => item.key), [fmes.key]);
    SE.model.Configuration.selectWorking(value, other.key);
    assert.equal(SE.ui.FmesTable.getRecords(value, {}).length, 1);
    assert.equal(SE.ui.FmesTable.getRecords(value, {})[0].configurationKey, other.key);
  });

  test('Configuration duplication copies effects and FMES with new keys but not common failure modes', () => {
    const { value, fmes } = setup();
    const fm = value.failureModes[0];
    SE.model.FailureEffects.update(value, fm.key, value.workingConfigurationKey, { nextHigherEffects: 'Copied effect', detection: 'Copied detection' });
    SE.model.FMES.setOverride(value, fmes.key, { lambda: '4.0E-6', justification: 'Copied override' });
    const failureModeCount = value.failureModes.length;
    const target = SE.model.Configuration.duplicate(value, value.workingConfigurationKey, 'COPY');
    const copiedFmes = value.fmes.find((item) => item.configurationKey === target.key);
    assert.ok(copiedFmes);
    assert.notEqual(copiedFmes.key, fmes.key);
    assert.equal(copiedFmes.overrideJustification, 'Copied override');
    assert.equal(value.failureModes.length, failureModeCount);
    assert.equal(value.failureEffects.filter((effect) => effect.configurationKey === target.key).length, 1);
    assert.ok(value.fmesMemberships.some((membership) => membership.fmesKey === copiedFmes.key && membership.failureModeKey === fm.key));
    SE.Validation.validateAnalysis(value, null);
  });

  test('FMES membership and override operations are recorded in history', () => {
    const { value, fmes } = setup();
    SE.model.FMES.setOverride(value, fmes.key, { lambda: '2.5E-6', justification: 'History check' });
    assert.ok(value.history.some((entry) => entry.operation === 'MembershipChange'));
    assert.ok(value.history.some((entry) => entry.operation === 'LambdaOverride'));
    assert.ok(value.history.every((entry) => entry.timestamp && entry.operation));
    assert.ok(value.history.every((entry) => !Object.prototype.hasOwnProperty.call(entry, 'author')));
  });
};
