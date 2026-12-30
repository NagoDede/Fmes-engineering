'use strict';

const path = require('node:path');
const root = path.resolve(__dirname, '..');

for (const file of ['utils', 'events', 'state', 'validation', 'transactions']) require(path.join(root, 'js', 'core', `${file}.js`));
for (const file of ['history-service', 'hierarchy-service', 'fmes-calculation', 'lifecycle-service', 'permanent-deletion-service', 'integrity-service']) require(path.join(root, 'js', 'services', `${file}.js`));
for (const file of ['parameters', 'configurations', 'analysis', 'relationships', 'functions', 'equipment', 'failure-effects', 'failure-modes', 'fmes']) require(path.join(root, 'js', 'model', `${file}.js`));
for (const file of ['database-migration', 'local-database', 'excel-compact-common', 'excel-compact-export', 'excel-compact-import', 'excel-export', 'excel-import', 'conflict-manager']) require(path.join(root, 'js', 'storage', `${file}.js`));
for (const file of ['dialogs', 'editor-common', 'fmea-table', 'fmes-table']) require(path.join(root, 'js', 'ui', `${file}.js`));

const SE = globalThis.SE;

function environment() {
  SE.state.database = SE.State.createDatabase('Test Database');
  SE.state.selectedAnalysisKey = null;
  SE.state.selection = { type: 'welcome', key: null, analysisKey: null };
  SE.state.ui.expanded = new Set();
  SE.state.ui.search = '';
  SE.state.ui.table = {};
  SE.state.ui.workspaceDrafts = {};
  SE.state.persistence = { status: 'Test', dirty: false, mode: 'memory', error: null, fileName: null };
  return SE;
}

function analysis(options) {
  const se = environment();
  const value = se.model.Analysis.create({ id: 'A-001', name: 'Test Analysis', revision: 'A', lambdaUnit: 'failures per operating hour', ...(options || {}) });
  se.state.database.analyses.push(value);
  se.State.selectAnalysis(value.key);
  se.State.setPersistence({ dirty: false, status: 'Test' });
  return value;
}

function commit(value, operation, mutator) {
  return SE.Transactions.transact(value.key, operation, mutator);
}

function richAnalysis() {
  const value = analysis({ id: 'DEMO-001', name: 'Demonstration Analysis' });
  const fuel = SE.model.Functions.create(value, { id: 'EF-001', title: 'Fuel Supply', description: 'Supply fuel to the engine.' });
  const regulation = SE.model.Functions.createSubfunction(value, fuel.key, '01', { title: 'Fuel Regulation', description: 'Regulate fuel flow.' });
  const distribution = SE.model.Functions.create(value, { id: 'EF-002', title: 'Fuel Distribution' });
  const metering = SE.model.Equipment.create(value, { id: 'EQ-001', title: 'Fuel Metering Unit' });
  const actuator = SE.model.Equipment.createSubEquipment(value, metering.key, '01', { title: 'Actuator' });
  const valve = SE.model.Equipment.create(value, { id: 'EQ-002', title: 'Fuel Valve' });
  SE.model.Relationships.attachFunctionEquipment(value, regulation.key, metering.key);
  SE.model.Relationships.attachFunctionEquipment(value, regulation.key, valve.key);
  SE.model.Relationships.attachFunctionEquipment(value, distribution.key, valve.key);
  const fm1 = SE.model.FailureModes.create(value, { equipmentKey: valve.key, title: 'Valve stuck closed', cause: 'Contamination', localEffects: 'No fuel flow', localDetection: 'Local position switch', lambda: '1.0E-6', functionKeys: [regulation.key, distribution.key] });
  const fm2 = SE.model.FailureModes.create(value, { equipmentKey: valve.key, title: 'Valve stuck open', cause: 'Spring failure', localEffects: 'Uncommanded fuel flow', localDetection: 'Local position switch', lambda: '2.0E-6', functionKeys: [regulation.key] });
  const fm3 = SE.model.FailureModes.create(value, { equipmentKey: metering.key, title: 'Incorrect metering', cause: 'Sensor drift', localEffects: 'Incorrect flow', localDetection: 'Local display', lambda: '5.0E-7', functionKeys: [regulation.key] });
  const fm4 = SE.model.FailureModes.create(value, { equipmentKey: actuator.key, title: 'Actuator seizure', cause: 'Bearing wear', localEffects: 'No movement', localDetection: 'Motor current', lambda: '2.5E-7', functionKeys: [regulation.key] });
  [fm1, fm2, fm3, fm4].forEach((failureMode, index) => {
    SE.model.FailureEffects.update(value, failureMode.key, value.workingConfigurationKey, {
      nextHigherEffects: index % 2 ? 'Unstable fuel supply' : 'Loss of fuel supply',
      detection: 'Crew warning and pressure indication', endEffects: 'Engine shutdown',
      severityKey: value.severityScale[Math.min(index + 1, value.severityScale.length - 1)].key,
      probabilityKey: value.probabilityScale[index % value.probabilityScale.length].key
    });
  });
  const inspection = SE.model.Parameters.createDefinition(value, { name: 'Inspection Method', dataType: 'dropdown', scope: 'failureMode', options: ['Visual', 'Borescope', 'Test'], defaultValue: 'Visual', displayOrder: 1 });
  const evidence = SE.model.Parameters.createDefinition(value, { name: 'Evidence Reference', dataType: 'text', scope: 'configurationEffect', defaultValue: '', displayOrder: 2 });
  const review = SE.model.Parameters.createDefinition(value, { name: 'Review Required', dataType: 'boolean', scope: 'fmes', defaultValue: false, displayOrder: 3 });
  SE.model.Parameters.setValue(value, inspection.key, 'failureMode', fm1.key, null, 'Borescope');
  const effect = SE.model.FailureEffects.get(value, fm1.key, value.workingConfigurationKey);
  SE.model.Parameters.setValue(value, evidence.key, 'failureEffect', effect.key, value.workingConfigurationKey, 'TEST-001');
  const fmes = SE.model.FMES.create(value, { configurationKey: value.workingConfigurationKey, scopeType: 'function', scopeKey: regulation.key, title: 'Fuel regulation loss', cause: 'Multiple fuel metering failures', failureModeKeys: [fm1.key, fm2.key, fm3.key], localEffects: 'Unstable fuel flow', localDetection: 'Fuel pressure indication', nextHigherEffects: 'Loss of thrust', detection: 'Crew alert', endEffects: 'Engine shutdown', severityKey: value.severityScale[3].key, probabilityKey: value.probabilityScale[2].key });
  SE.model.Parameters.setValue(value, review.key, 'fmes', fmes.key, value.workingConfigurationKey, true);
  const overridden = SE.model.FMES.create(value, { configurationKey: value.workingConfigurationKey, scopeType: 'equipment', scopeKey: valve.key, title: 'Valve failure combination', failureModeKeys: [fm1.key, fm2.key] });
  SE.model.FMES.setOverride(value, overridden.key, { lambda: '2.5E-6', justification: 'Demonstration engineering justification', reference: 'DEMO-ASSUMPTION-001', assumption: 'Conservative screening value', reviewer: '' });
  SE.Validation.validateAnalysis(value, null);
  return value;
}

module.exports = { SE, root, environment, analysis, commit, richAnalysis };
