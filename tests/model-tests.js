'use strict';

const assert = require('node:assert/strict');
const { SE, environment, analysis, commit } = require('./load-model');

module.exports = (test) => {
  test('Create analysis initializes independent empty engineering records and defaults', () => {
    const value = analysis();
    assert.equal(value.configurations.length, 2);
    assert.deepEqual(value.configurations.map((item) => item.id), ['GEN', 'ADASI']);
    assert.equal(value.workingConfigurationKey, value.configurations[0].key);
    assert.equal(value.functions.length, 0);
    assert.equal(value.equipment.length, 0);
    assert.equal(value.failureModes.length, 0);
    assert.equal(value.fmes.length, 0);
    assert.equal(value.severityScale.length, 5);
    assert.equal(value.probabilityScale.length, 4);
    assert.equal(value.history[0].operation, 'Creation');
    assert.equal(SE.Validation.validateAnalysis(value, null), true);
  });

  test('Multiple analyses retain independent records, keys, histories, and selection', () => {
    const first = analysis({ id: 'A-001', name: 'First' });
    const second = SE.model.Analysis.create({ id: 'A-002', name: 'Second' });
    SE.state.database.analyses.push(second);
    SE.model.Functions.create(first, { id: 'EF-001', title: 'First only' });
    assert.notEqual(first.key, second.key);
    assert.equal(second.functions.length, 0);
    SE.State.selectAnalysis(second.key);
    assert.equal(SE.State.getSelectedAnalysis().id, 'A-002');
    SE.State.selectAnalysis(first.key);
    assert.equal(SE.State.getSelectedAnalysis().functions.length, 1);
    assert.equal(SE.Validation.validateDatabase(SE.state.database), true);
  });

  test('Analysis can remain valid without equipment or failure modes', () => {
    const value = analysis();
    assert.doesNotThrow(() => SE.Validation.validateAnalysis(value, null));
  });

  test('Duplicate analysis IDs are rejected atomically', () => {
    const first = analysis({ id: 'DUP' });
    const second = SE.model.Analysis.create({ id: 'OTHER', name: 'Other' });
    SE.state.database.analyses.push(second);
    assert.throws(() => commit(first, 'DuplicateAnalysis', (draft) => { draft.id = 'OTHER'; }), /Analysis ID|already exists/);
    assert.equal(SE.State.getAnalysis(first.key).id, 'DUP');
    second.id = 'DUP';
    assert.throws(() => SE.Validation.validateDatabase(SE.state.database), /already exists|DUP/);
  });

  test('Scientific Lambda notation is stored numerically and invalid values are rejected', () => {
    const value = analysis();
    const equipment = SE.model.Equipment.create(value, { id: 'EQ-001', title: 'Valve' });
    const failureMode = SE.model.FailureModes.create(value, { equipmentKey: equipment.key, title: 'Stuck', lambda: '2.5E-7' });
    assert.equal(failureMode.lambda, 2.5e-7);
    assert.equal(SE.util.formatLambda(failureMode.lambda), '2.5E-7');
    assert.throws(() => SE.model.FailureModes.update(value, failureMode.key, { lambda: '-1E-6' }), /Lambda/);
    assert.throws(() => SE.util.parseLambda('abc'), /Invalid Lambda/);
  });

  test('Custom parameter rename and inactivation preserve recorded values', () => {
    const value = analysis();
    const parameter = SE.model.Parameters.createDefinition(value, { name: 'Original', dataType: 'text', scope: 'failureMode' });
    const equipment = SE.model.Equipment.create(value, { id: 'EQ-001', title: 'Valve' });
    const failureMode = SE.model.FailureModes.create(value, { equipmentKey: equipment.key, title: 'Stuck' });
    SE.model.Parameters.setValue(value, parameter.key, 'failureMode', failureMode.key, null, 'Preserved');
    SE.model.Parameters.updateDefinition(value, parameter.key, { name: 'Renamed' });
    SE.model.Parameters.setDefinitionStatus(value, parameter.key, 'inactive');
    assert.equal(SE.model.Parameters.getValue(value, parameter.key, 'failureMode', failureMode.key, null), 'Preserved');
    assert.equal(SE.model.Parameters.definitions(value, 'failureMode', false).length, 0);
    assert.equal(SE.model.Parameters.definitions(value, 'failureMode', true).length, 1);
  });

  test('All custom parameter data types validate their values', () => {
    const value = analysis();
    const definitions = [
      ['Text', 'text', 'abc'], ['Multiline', 'multiline', 'a\nb'], ['Number', 'number', 2.5],
      ['Boolean', 'boolean', true], ['Date', 'date', '2026-01-31'],
      ['Dropdown', 'dropdown', 'A', ['A', 'B']], ['Multiselect', 'multiselect', ['A', 'B'], ['A', 'B']]
    ];
    definitions.forEach(([name, dataType, defaultValue, options]) => {
      const parameter = SE.model.Parameters.createDefinition(value, { name, dataType, scope: 'failureMode', defaultValue, options: options || [] });
      assert.deepEqual(SE.model.Parameters.getValue(value, parameter.key, 'failureMode', 'missing', null), defaultValue);
    });
    assert.throws(() => SE.model.Parameters.createDefinition(value, { name: 'Bad date', dataType: 'date', scope: 'failureMode', defaultValue: '31/01/2026' }), /valid date/);
  });

  test('Mandatory custom parameters reject empty values', () => {
    const value = analysis();
    const parameter = SE.model.Parameters.createDefinition(value, { name: 'Required', dataType: 'text', scope: 'failureMode', mandatory: true, defaultValue: 'default' });
    assert.throws(() => SE.model.Parameters.setValue(value, parameter.key, 'failureMode', 'record', null, ''), /mandatory/);
  });

  test('Severity and probability levels are analysis-defined and referenced by immutable keys', () => {
    const value = analysis();
    const custom = { key: SE.util.uid('severity'), label: 'CUSTOM', level: 9, description: 'Analysis specific', status: 'active' };
    value.severityScale.push(custom);
    const equipment = SE.model.Equipment.create(value, { id: 'EQ-001', title: 'Valve' });
    const failureMode = SE.model.FailureModes.create(value, { equipmentKey: equipment.key, title: 'Stuck' });
    SE.model.FailureEffects.update(value, failureMode.key, value.workingConfigurationKey, { severityKey: custom.key });
    assert.equal(SE.model.FailureEffects.get(value, failureMode.key, value.workingConfigurationKey).severityKey, custom.key);
    assert.throws(() => SE.model.FailureEffects.update(value, failureMode.key, value.workingConfigurationKey, { severityKey: 'FREE-TEXT' }), /scale level not found/);
  });

  test('Integrity service reports broken references instead of silently accepting them', () => {
    const value = analysis();
    const equipment = SE.model.Equipment.create(value, { id: 'EQ-001', title: 'Valve' });
    const failureMode = SE.model.FailureModes.create(value, { equipmentKey: equipment.key, title: 'Stuck' });
    failureMode.equipmentKey = 'missing';
    const result = SE.services.Integrity.checkDatabase({ schema: 'SafetyEngineeringDatabase', schemaVersion: 1, databaseMetadata: { databaseId: 'db' }, analyses: [value] });
    assert.equal(result.valid, false);
    assert.match(result.errors.join('\n'), /exactly one valid equipment owner/);
  });
};
