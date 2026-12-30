'use strict';

const assert = require('node:assert/strict');
const { createUi, setControl, submit, click, waitFor } = require('./ui-harness');

async function withUi(fn) {
  const dom = await createUi();
  try { return await fn(dom.window, dom); } finally { dom.window.close(); }
}

function seed(window) {
  const SE = window.SE;
  const key = SE.App.commitDatabase('SeedAnalysis', (database) => {
    const value = SE.model.Analysis.create({ id: 'UI-001', name: 'UI Analysis', lambdaUnit: 'failures per operating hour' });
    database.analyses.push(value);
    return value.key;
  });
  SE.State.selectAnalysis(key);
  const value = SE.State.getAnalysis(key);
  const fn = SE.model.Functions.create(value, { id: 'EF-001', title: 'Fuel Supply' });
  const parent = SE.model.Equipment.create(value, { id: 'EQ-001', title: 'Parent' });
  const child = SE.model.Equipment.createSubEquipment(value, parent.key, '01', { title: 'Child' });
  SE.model.Relationships.attachFunctionEquipment(value, fn.key, parent.key);
  const first = SE.model.FailureModes.create(value, { equipmentKey: parent.key, title: 'Parent failure', lambda: '1.0E-6', functionKeys: [fn.key] });
  const second = SE.model.FailureModes.create(value, { equipmentKey: child.key, title: 'Child failure', lambda: '2.0E-6', functionKeys: [fn.key] });
  SE.model.FailureEffects.update(value, first.key, value.workingConfigurationKey, { nextHigherEffects: 'GEN higher', detection: 'GEN detection' });
  SE.model.FailureEffects.update(value, second.key, value.workingConfigurationKey, { nextHigherEffects: 'Child higher', detection: 'Child detection' });
  SE.model.FMES.create(value, { configurationKey: value.workingConfigurationKey, scopeType: 'analysis', title: 'Combined failure', failureModeKeys: [first.key, second.key] });
  SE.Validation.validateAnalysis(value, null);
  SE.App.explorer.expandAnalysis(key);
  SE.App.renderAll();
  return SE.State.getAnalysis(key);
}

async function createSingleFailureMode(window) {
  const SE = window.SE;
  await click(window, '#new-analysis');
  setControl(window, 'id', 'VERIFY-001'); setControl(window, 'name', 'Verification'); setControl(window, 'revision', 'A');
  await submit(window, '#dialog-form');
  await waitFor(window, () => SE.state.database.analyses.length === 1);
  await click(window, '#add-equipment');
  setControl(window, 'id', 'EQ-001'); setControl(window, 'title', 'Equipment 1');
  await submit(window, '#dialog-form');
  await waitFor(window, () => SE.App.currentAnalysis().equipment.length === 1);
  await click(window, '[data-action="new-failure-mode"]');
  setControl(window, 'title', 'Failure 1'); setControl(window, 'lambda', '1.0E-6');
  await submit(window, '#dialog-form');
  await waitFor(window, () => SE.App.currentAnalysis().failureModes.length === 1);
  const analysis = SE.App.currentAnalysis();
  assert.equal(window.document.querySelectorAll('#individual-fmea-table tbody tr[data-record-key]').length, 1);
  return { analysis, equipment: analysis.equipment[0], failureMode: analysis.failureModes[0] };
}

module.exports = (test) => {
  test('Application branding, offline shell, and all primary toolbar buttons render', () => withUi(async (window) => {
    const text = window.document.documentElement.outerHTML;
    assert.equal(window.document.title, 'Safety Engineering');
    assert.equal(text.includes('P7000'), false);
    ['new-analysis', 'open-database', 'save-database', 'import-xlsx', 'export-xlsx', 'add-function', 'add-equipment', 'manage-parameters', 'manage-configurations'].forEach((id) => assert.ok(window.document.getElementById(id), id));
    assert.equal(window.SE.state.database.analyses.length, 0);
    assert.match(window.document.getElementById('workspace-content').textContent, /No internet connection/);
  }));

  test('New Analysis toolbar workflow creates defaults and an explorer entry', () => withUi(async (window) => {
    await click(window, '#new-analysis');
    setControl(window, 'id', 'UI-NEW');
    setControl(window, 'name', 'New UI Analysis');
    setControl(window, 'revision', 'B');
    await submit(window, '#dialog-form');
    const analysis = window.SE.App.currentAnalysis();
    assert.equal(analysis.id, 'UI-NEW');
    assert.equal(analysis.revision, 'B');
    assert.equal(analysis.configurations.map((item) => item.id).join(','), 'GEN,ADASI');
    assert.match(window.document.getElementById('explorer-tree').textContent, /UI-NEW/);
    assert.match(window.SE.state.persistence.status, /not persisted/);
  }));

  test('Function, equipment, attachment, failure mode, FMES, override, and restore work through actual UI', () => withUi(async (window) => {
    const SE = window.SE;
    await click(window, '#new-analysis');
    setControl(window, 'id', 'UI-FLOW'); setControl(window, 'name', 'UI Flow'); setControl(window, 'revision', 'A');
    await submit(window, '#dialog-form');
    await click(window, '#add-function'); setControl(window, 'id', 'EF-001'); setControl(window, 'title', 'Fuel Supply'); await submit(window, '#dialog-form');
    let analysis = SE.App.currentAnalysis();
    const fn = analysis.functions[0];
    await click(window, '#add-equipment'); setControl(window, 'id', 'EQ-001'); setControl(window, 'title', 'Fuel Valve'); await submit(window, '#dialog-form');
    analysis = SE.App.currentAnalysis();
    assert.equal(analysis.functionEquipmentLinks.length, 0);
    const associationSelect = window.document.getElementById('equipment-function-select');
    assert.equal(associationSelect.value, '');
    associationSelect.value = fn.key;
    await click(window, '#equipment-function-add');
    analysis = SE.App.currentAnalysis();
    assert.equal(analysis.functionEquipmentLinks.length, 1);
    await click(window, '[data-action="new-failure-mode"]');
    setControl(window, 'title', 'Valve stuck closed'); setControl(window, 'lambda', '1.0E-6'); setControl(window, 'functionKeys', [fn.key]);
    await submit(window, '#dialog-form');
    analysis = SE.App.currentAnalysis();
    const failureMode = analysis.failureModes[0];
    assert.equal(failureMode.id, 'FM-0001');
    SE.App.select({ type: 'fmesList', key: 'fmes-list', analysisKey: analysis.key });
    await click(window, '[data-action="new-fmes"]');
    setControl(window, 'title', 'Fuel supply loss'); setControl(window, 'failureModeKeys', [failureMode.key]); await submit(window, '#dialog-form');
    analysis = SE.App.currentAnalysis();
    let fmes = analysis.fmes[0];
    assert.equal(SE.services.FmesCalculation.calculatedLambda(analysis, fmes.key), 1e-6);
    assert.match(window.document.getElementById('explorer-tree').textContent, new RegExp(fmes.id));
    setControl(window, 'lambda', '2.5E-6'); setControl(window, 'justification', 'UI justification'); await submit(window, '#fmes-override-form');
    analysis = SE.App.currentAnalysis(); fmes = analysis.fmes[0];
    assert.equal(fmes.lambdaMode, 'override');
    assert.match(window.document.getElementById('workspace-content').textContent, /OVERRIDDEN/);
    await click(window, '[data-action="restore-override"]'); await click(window, '[data-confirm-ok]');
    analysis = SE.App.currentAnalysis(); fmes = analysis.fmes[0];
    assert.equal(fmes.lambdaMode, 'calculated');
    assert.equal(fmes.overrideJustification, 'UI justification');
    assert.match(window.document.getElementById('integrity-status').textContent, /PASS/);
  }));

  test('One reusable FMEA table renders analysis, equipment, and individual contexts with identical columns', () => withUi(async (window) => {
    const SE = window.SE;
    const analysis = seed(window);
    SE.App.select({ type: 'allFmea', key: 'all-fmea', analysisKey: analysis.key });
    const allHeaders = Array.from(window.document.querySelectorAll('#all-fmea-table th')).map((item) => item.textContent.trim());
    assert.equal(window.document.querySelectorAll('#all-fmea-table tbody tr[data-record-key]').length, 2);
    SE.App.select({ type: 'equipmentRecord', key: analysis.equipment[0].key, analysisKey: analysis.key });
    assert.equal(window.document.querySelectorAll('#equipment-fmea-table tbody tr[data-record-key]').length, 1);
    const equipmentHeaders = Array.from(window.document.querySelectorAll('#equipment-fmea-table th')).map((item) => item.textContent.trim());
    assert.deepEqual(equipmentHeaders, allHeaders);
    await click(window, '#include-subequipment');
    assert.equal(window.document.querySelectorAll('#equipment-fmea-table tbody tr[data-record-key]').length, 2);
    SE.App.select({ type: 'failureModeRecord', key: analysis.failureModes[0].key, analysisKey: analysis.key });
    assert.equal(window.document.querySelectorAll('#individual-fmea-table tbody tr[data-record-key]').length, 1);
    const individualHeaders = Array.from(window.document.querySelectorAll('#individual-fmea-table th')).map((item) => item.textContent.trim());
    assert.deepEqual(individualHeaders, allHeaders);
  }));

  test('Table filtering, sorting, and column visibility operate in the browser', () => withUi(async (window) => {
    const SE = window.SE;
    const analysis = seed(window);
    SE.App.select({ type: 'allFmea', key: 'all-fmea', analysisKey: analysis.key });
    const filter = window.document.querySelector('#all-fmea-table [data-table-filter]');
    filter.value = 'Child'; filter.dispatchEvent(new window.Event('input', { bubbles: true }));
    assert.equal(Array.from(window.document.querySelectorAll('#all-fmea-table tbody tr[data-record-key]')).filter((row) => !row.hidden).length, 1);
    const visibility = window.document.querySelector('#all-fmea-table [data-column-visibility="cause"]');
    visibility.checked = false; visibility.dispatchEvent(new window.Event('change', { bubbles: true }));
    assert.equal(SE.State.getAnalysis(analysis.key).columnVisibility.fmea.cause, false);
    assert.equal(window.document.querySelector('#all-fmea-table [data-column="cause"]'), null);
  }));

  test('Parameter manager creates a dynamic parameter and corresponding FMEA column', () => withUi(async (window) => {
    const SE = window.SE;
    const analysis = seed(window);
    SE.ui.ParameterManager.open(SE.App, analysis);
    setControl(window, 'name', 'UI Parameter'); setControl(window, 'defaultValue', 'Default text');
    await submit(window, '[data-parameter-form="failureMode"]');
    assert.equal(SE.State.getAnalysis(analysis.key).customParameters.length, 1);
    SE.ui.Dialogs.close();
    SE.App.select({ type: 'allFmea', key: 'all-fmea', analysisKey: analysis.key });
    assert.match(window.document.querySelector('#all-fmea-table .column-menu-panel').textContent, /UI Parameter/);
  }));

  test('Configuration manager duplicates assessments and FMES with new keys', () => withUi(async (window) => {
    const SE = window.SE;
    const analysis = seed(window);
    const source = analysis.configurations[0];
    SE.ui.ConfigurationManager.open(SE.App, analysis);
    await click(window, `[data-config-action="duplicate"][data-key="${source.key}"]`);
    setControl(window, 'name', 'COPY'); await submit(window, '#dialog-form');
    const current = SE.State.getAnalysis(analysis.key);
    const copy = current.configurations.find((item) => item.id === 'COPY');
    assert.ok(copy);
    assert.equal(current.failureEffects.filter((effect) => effect.configurationKey === copy.key).length, 2);
    assert.equal(current.fmes.filter((fmes) => fmes.configurationKey === copy.key).length, 1);
    assert.notEqual(current.fmes.find((fmes) => fmes.configurationKey === copy.key).key, analysis.fmes[0].key);
    assert.equal(current.failureModes.length, analysis.failureModes.length);
  }));

  test('Unsaved workspace input and explorer expansion survive analysis switching', () => withUi(async (window) => {
    const SE = window.SE;
    const analysis = seed(window);
    const secondKey = SE.App.commitDatabase('SecondAnalysis', (database) => {
      const second = SE.model.Analysis.create({ id: 'UI-002', name: 'Second' }); database.analyses.push(second); return second.key;
    });
    SE.App.select({ type: 'functionRecord', key: analysis.functions[0].key, analysisKey: analysis.key });
    const expanded = new Set(SE.state.ui.expanded);
    const input = window.document.querySelector('#function-editor [name="title"]');
    input.value = 'Unsaved title';
    SE.App.select({ type: 'analysis', key: secondKey, analysisKey: secondKey });
    SE.App.select({ type: 'functionRecord', key: analysis.functions[0].key, analysisKey: analysis.key });
    assert.equal(window.document.querySelector('#function-editor [name="title"]').value, 'Unsaved title');
    expanded.forEach((key) => assert.ok(SE.state.ui.expanded.has(key)));
  }));

  test('Import conflict offers Keep Local, Accept Imported, Review Differences, and Import as Separate', () => withUi(async (window) => {
    const SE = window.SE;
    const analysis = seed(window);
    const imported = SE.util.clone(analysis); imported.name = 'Imported difference';
    SE.App.showImportConflict(imported, analysis);
    assert.equal(window.document.querySelectorAll('[data-import-choice]').length, 4);
    await click(window, '[data-import-choice="review"]');
    assert.match(window.document.getElementById('app-dialog').textContent, /Imported difference/);
    assert.equal(window.document.querySelectorAll('[data-import-choice]').length, 3);
  }));

  test('Subfunction and sub-equipment dialogs generate suffix-based hierarchical IDs', () => withUi(async (window) => {
    const SE = window.SE;
    const analysis = seed(window);
    SE.App.select({ type: 'functionRecord', key: analysis.functions[0].key, analysisKey: analysis.key });
    await click(window, '[data-action="add-subfunction"]');
    setControl(window, 'suffix', '02'); setControl(window, 'title', 'Fuel Shutoff'); await submit(window, '#dialog-form');
    let current = SE.State.getAnalysis(analysis.key);
    assert.ok(current.functions.some((fn) => fn.id === 'EF-001.02'));
    SE.App.select({ type: 'equipmentRecord', key: current.equipment[0].key, analysisKey: analysis.key });
    await click(window, '[data-action="add-subequipment"]');
    setControl(window, 'suffix', '02'); setControl(window, 'title', 'Actuator'); await submit(window, '#dialog-form');
    current = SE.State.getAnalysis(analysis.key);
    assert.ok(current.equipment.some((equipment) => equipment.id === 'EQ-001.02'));
  }));

  test('Configuration-specific effects are editable and remain independent when switching configuration', () => withUi(async (window) => {
    const SE = window.SE;
    const analysis = seed(window);
    const failureMode = analysis.failureModes[0];
    SE.App.select({ type: 'failureModeRecord', key: failureMode.key, analysisKey: analysis.key });
    setControl(window, 'nextHigherEffects', 'Edited GEN higher');
    setControl(window, 'detection', 'Edited GEN detection');
    setControl(window, 'severityKey', analysis.severityScale[1].key);
    await submit(window, '#failure-mode-editor');
    let current = SE.State.getAnalysis(analysis.key);
    assert.equal(SE.model.FailureEffects.get(current, failureMode.key, current.configurations[0].key).nextHigherEffects, 'Edited GEN higher');
    const selector = window.document.getElementById('working-configuration');
    selector.value = current.configurations[1].key;
    selector.dispatchEvent(new window.Event('change', { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 20));
    setControl(window, 'nextHigherEffects', 'Edited ADASI higher');
    await submit(window, '#failure-mode-editor');
    current = SE.State.getAnalysis(analysis.key);
    assert.equal(SE.model.FailureEffects.get(current, failureMode.key, current.configurations[0].key).nextHigherEffects, 'Edited GEN higher');
    assert.equal(SE.model.FailureEffects.get(current, failureMode.key, current.configurations[1].key).nextHigherEffects, 'Edited ADASI higher');
    selector.value = current.configurations[0].key;
    selector.dispatchEvent(new window.Event('change', { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(window.document.querySelector('#failure-mode-editor [name="nextHigherEffects"]').value, 'Edited GEN higher');
  }));

  test('Lifecycle dialogs cascade inactivation and selectively reactivate only chosen records', () => withUi(async (window) => {
    const SE = window.SE;
    const analysis = seed(window);
    const parent = analysis.equipment[0];
    const child = analysis.equipment[1];
    SE.App.select({ type: 'equipmentRecord', key: parent.key, analysisKey: analysis.key });
    await click(window, '[data-action="inactivate"][data-record-type="equipment"]');
    await click(window, '[data-confirm-ok]');
    let current = SE.State.getAnalysis(analysis.key);
    assert.equal(current.equipment.find((item) => item.key === parent.key).status, 'inactive');
    assert.equal(current.equipment.find((item) => item.key === child.key).status, 'inactive');
    assert.ok(current.failureModes.every((failureMode) => failureMode.status === 'inactive'));
    await click(window, '[data-action="reactivate"][data-record-type="equipment"]');
    assert.ok(window.document.querySelectorAll('#dialog-form input[type="checkbox"]').length > 1);
    await submit(window, '#dialog-form');
    current = SE.State.getAnalysis(analysis.key);
    assert.equal(current.equipment.find((item) => item.key === parent.key).status, 'active');
    assert.equal(current.equipment.find((item) => item.key === child.key).status, 'inactive');
    assert.ok(current.failureModes.every((failureMode) => failureMode.status === 'inactive'));
  }));

  test('Used scale levels require controlled reassignment and preserve inactive historical references', () => withUi(async (window) => {
    const SE = window.SE;
    const analysis = seed(window);
    const oldLevel = analysis.severityScale[0];
    const newLevel = analysis.severityScale[1];
    analysis.failureEffects[0].severityKey = oldLevel.key;
    analysis.failureEffects[1].severityKey = oldLevel.key;
    analysis.failureEffects[1].status = 'inactive';
    SE.ui.ParameterManager.open(SE.App, analysis);
    await click(window, `[data-scale-remove="severityScale:${oldLevel.key}"]`);
    setControl(window, 'reassignmentKey', newLevel.key);
    await submit(window, '#dialog-form');
    const current = SE.State.getAnalysis(analysis.key);
    assert.equal(current.severityScale.find((level) => level.key === oldLevel.key).status, 'inactive');
    assert.equal(current.failureEffects[0].severityKey, newLevel.key);
    assert.equal(current.failureEffects[1].severityKey, oldLevel.key);
  }));

  test('Explorer search, visibility, width, expansion, and keyboard controls operate', () => withUi(async (window) => {
    const SE = window.SE;
    seed(window);
    const search = window.document.getElementById('explorer-search');
    search.value = 'Child failure'; search.dispatchEvent(new window.Event('input', { bubbles: true }));
    assert.match(window.document.getElementById('explorer-tree').textContent, /Child failure/);
    search.value = ''; search.dispatchEvent(new window.Event('input', { bubbles: true }));
    await click(window, '#hide-explorer');
    assert.equal(window.document.getElementById('explorer').hidden, true);
    await click(window, '#show-explorer');
    assert.equal(window.document.getElementById('explorer').hidden, false);
    SE.App.explorer.setWidth(450);
    await click(window, '#reset-explorer');
    assert.equal(window.document.getElementById('explorer').style.width, '300px');
    await click(window, '#expand-all');
    assert.ok(SE.state.ui.expanded.size > 0);
    const first = window.document.querySelector('.tree-node');
    first.focus();
    first.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    assert.notEqual(window.document.activeElement, first);
    await click(window, '#collapse-all');
    assert.equal(SE.state.ui.expanded.size, 0);
  }));

  test('New equipment has no default function associations and explicit add/remove works', () => withUi(async (window) => {
    const SE = window.SE;
    const analysis = seed(window);
    const secondFunction = SE.model.Functions.create(analysis, { id: 'EF-002', title: 'Second function' });
    const equipment = SE.model.Equipment.create(analysis, { id: 'EQ-003', title: 'Unlinked equipment' });
    SE.Validation.validateAnalysis(analysis, null);
    SE.App.select({ type: 'equipmentRecord', key: equipment.key, analysisKey: analysis.key });
    assert.equal(SE.model.Relationships.functionsForEquipment(analysis, equipment.key).length, 0);
    assert.match(window.document.querySelector('.association-list').textContent, /No function is associated/);
    let select = window.document.getElementById('equipment-function-select');
    assert.equal(select.value, '');
    assert.equal(Array.from(select.selectedOptions).length, 1);
    select.value = secondFunction.key;
    await click(window, '#equipment-function-add');
    let current = SE.State.getAnalysis(analysis.key);
    assert.equal(SE.model.Relationships.functionsForEquipment(current, equipment.key).length, 1);
    select = window.document.getElementById('equipment-function-select');
    select.value = analysis.functions[0].key;
    await click(window, '#equipment-function-add');
    current = SE.State.getAnalysis(analysis.key);
    assert.equal(SE.model.Relationships.functionsForEquipment(current, equipment.key).length, 2);
    await click(window, `[data-association-remove="${secondFunction.key}"]`);
    current = SE.State.getAnalysis(analysis.key);
    const removed = current.functionEquipmentLinks.find((link) => link.equipmentKey === equipment.key && link.functionKey === secondFunction.key);
    assert.equal(removed.status, 'inactive');
    assert.equal(SE.model.Relationships.functionsForEquipment(current, equipment.key).length, 1);
    assert.equal(window.document.getElementById('equipment-function-select').value, '');
  }));

  test('Function-side association add/remove stays bidirectional and starts empty for new functions', () => withUi(async (window) => {
    const SE = window.SE;
    const analysis = seed(window);
    const fn = SE.model.Functions.create(analysis, { id: 'EF-002', title: 'New function' });
    const child = analysis.equipment[1];
    SE.Validation.validateAnalysis(analysis, null);
    SE.App.select({ type: 'functionRecord', key: fn.key, analysisKey: analysis.key });
    assert.equal(SE.model.Relationships.equipmentForFunction(analysis, fn.key).length, 0);
    assert.match(window.document.querySelector('.association-list').textContent, /No equipment is associated/);
    const select = window.document.getElementById('function-equipment-select');
    select.value = child.key;
    await click(window, '#function-equipment-add');
    let current = SE.State.getAnalysis(analysis.key);
    const link = current.functionEquipmentLinks.find((item) => item.functionKey === fn.key && item.equipmentKey === child.key);
    assert.equal(link.status, 'active');
    SE.App.select({ type: 'equipmentRecord', key: child.key, analysisKey: analysis.key });
    assert.equal(SE.model.Relationships.functionsForEquipment(current, child.key)[0].key, fn.key);
    SE.App.select({ type: 'functionRecord', key: fn.key, analysisKey: analysis.key });
    await click(window, `[data-association-remove="${child.key}"]`);
    current = SE.State.getAnalysis(analysis.key);
    assert.equal(current.functionEquipmentLinks.find((item) => item.key === link.key).status, 'inactive');
    assert.equal(SE.model.Relationships.equipmentForFunction(current, fn.key).length, 0);
    assert.equal(SE.model.Relationships.functionsForEquipment(current, child.key).length, 0);
  }));

  test('Association commits preserve metadata drafts and metadata saves never change links implicitly', () => withUi(async (window) => {
    const SE = window.SE;
    const analysis = seed(window);
    const secondFunction = SE.model.Functions.create(analysis, { id: 'EF-002', title: 'Second function' });
    const equipment = analysis.equipment[0];
    SE.Validation.validateAnalysis(analysis, null);
    SE.App.select({ type: 'equipmentRecord', key: equipment.key, analysisKey: analysis.key });
    const title = window.document.querySelector('#equipment-editor [name="title"]');
    title.value = 'Unsaved equipment title';
    const select = window.document.getElementById('equipment-function-select');
    select.value = secondFunction.key;
    await click(window, '#equipment-function-add');
    assert.equal(window.document.querySelector('#equipment-editor [name="title"]').value, 'Unsaved equipment title');
    await submit(window, '#equipment-editor');
    let current = SE.State.getAnalysis(analysis.key);
    assert.equal(current.equipment.find((item) => item.key === equipment.key).title, 'Unsaved equipment title');
    assert.equal(SE.model.Relationships.functionsForEquipment(current, equipment.key).length, 2);
    const firstFunction = analysis.functions[0];
    await click(window, `[data-association-remove="${firstFunction.key}"]`);
    current = SE.State.getAnalysis(analysis.key);
    assert.equal(SE.model.Relationships.functionsForEquipment(current, equipment.key).length, 1);
    assert.equal(SE.model.Relationships.functionsForEquipment(current, equipment.key)[0].key, secondFunction.key);
    await submit(window, '#equipment-editor');
    current = SE.State.getAnalysis(analysis.key);
    assert.equal(SE.model.Relationships.functionsForEquipment(current, equipment.key).length, 1);
    assert.equal(SE.model.Relationships.functionsForEquipment(current, equipment.key)[0].key, secondFunction.key);
  }));

  test('Failure modes can be created per equipment, logically removed, filtered, and reactivated', () => withUi(async (window) => {
    const SE = window.SE;
    const { analysis, equipment: firstEquipment, failureMode: first } = await createSingleFailureMode(window);
    await click(window, '#add-equipment');
    setControl(window, 'id', 'EQ-002'); setControl(window, 'title', 'Equipment 2');
    await submit(window, '#dialog-form');
    await waitFor(window, () => SE.App.currentAnalysis().equipment.length === 2);
    let current = SE.App.currentAnalysis();
    const secondEquipment = current.equipment[1];
    SE.App.select({ type: 'equipmentRecord', key: secondEquipment.key, analysisKey: analysis.key });
    await click(window, '[data-action="new-failure-mode"]');
    setControl(window, 'title', 'Failure 2'); setControl(window, 'lambda', '2.0E-6');
    await submit(window, '#dialog-form');
    await waitFor(window, () => SE.App.currentAnalysis().failureModes.length === 2);
    current = SE.App.currentAnalysis();
    const second = current.failureModes[1];
    assert.equal(first.equipmentKey, firstEquipment.key);
    assert.equal(second.equipmentKey, secondEquipment.key);
    assert.equal(first.id, 'FM-0001');
    assert.equal(second.id, 'FM-0002');
    SE.App.select({ type: 'equipmentRecord', key: firstEquipment.key, analysisKey: analysis.key });
    assert.equal(window.document.querySelectorAll('#equipment-fmea-table tbody tr[data-record-key]').length, 1);
    assert.equal(window.document.querySelector('#equipment-fmea-table tbody tr[data-record-key]').dataset.recordKey, first.key);
    SE.App.select({ type: 'equipmentRecord', key: secondEquipment.key, analysisKey: analysis.key });
    assert.equal(window.document.querySelectorAll('#equipment-fmea-table tbody tr[data-record-key]').length, 1);
    assert.equal(window.document.querySelector('#equipment-fmea-table tbody tr[data-record-key]').dataset.recordKey, second.key);
    SE.App.select({ type: 'failureModeRecord', key: first.key, analysisKey: analysis.key });
    await click(window, '[data-action="inactivate"][data-record-type="failureMode"]');
    await click(window, '[data-confirm-ok]');
    await waitFor(window, () => SE.App.currentAnalysis().failureModes[0].status === 'inactive');
    SE.App.select({ type: 'allFmea', key: 'all-fmea', analysisKey: analysis.key });
    assert.equal(window.document.querySelectorAll('#all-fmea-table tbody tr[data-record-key]').length, 1);
    assert.equal(window.document.querySelector('#all-fmea-table tbody tr[data-record-key]').dataset.recordKey, second.key);
    SE.App.select({ type: 'inactiveList', key: 'inactive-records', analysisKey: analysis.key });
    assert.match(window.document.getElementById('workspace-content').textContent, new RegExp(first.id));
    SE.App.select({ type: 'failureModeRecord', key: first.key, analysisKey: analysis.key });
    await click(window, '[data-action="reactivate"][data-record-type="failureMode"]');
    await submit(window, '#dialog-form');
    await waitFor(window, () => SE.App.currentAnalysis().failureModes[0].status === 'active');
    assert.match(window.document.getElementById('integrity-status').textContent, /PASS/);
  }));

  test('A newly created configuration accepts complete effects and custom effect values', () => withUi(async (window) => {
    const SE = window.SE;
    const { analysis, failureMode } = await createSingleFailureMode(window);
    await click(window, '#manage-parameters');
    const parameterForm = window.document.querySelector('[data-parameter-form="configurationEffect"]');
    parameterForm.querySelector('[name="name"]').value = 'Effect Evidence';
    parameterForm.querySelector('[name="defaultValue"]').value = '';
    await submit(window, '[data-parameter-form="configurationEffect"]');
    await waitFor(window, () => SE.App.currentAnalysis().customParameters.some((parameter) => parameter.scope === 'configurationEffect'));
    let current = SE.App.currentAnalysis();
    const parameter = current.customParameters.find((item) => item.scope === 'configurationEffect');
    SE.ui.Dialogs.close();
    await click(window, '#manage-configurations');
    const createForm = window.document.querySelector('#configuration-create-form');
    createForm.querySelector('[name="name"]').value = 'QUAL';
    createForm.querySelector('[name="description"]').value = 'Qualification effects';
    await submit(window, '#configuration-create-form');
    await waitFor(window, () => SE.App.currentAnalysis().configurations.some((configuration) => configuration.id === 'QUAL'));
    current = SE.App.currentAnalysis();
    const qual = current.configurations.find((configuration) => configuration.id === 'QUAL');
    await click(window, `[data-config-action="select"][data-key="${qual.key}"]`);
    await waitFor(window, () => SE.App.currentAnalysis().workingConfigurationKey === qual.key);
    SE.ui.Dialogs.close();
    current = SE.App.currentAnalysis();
    SE.App.select({ type: 'failureModeRecord', key: failureMode.key, analysisKey: analysis.key });
    setControl(window, 'nextHigherEffects', 'QUAL higher effects');
    setControl(window, 'detection', 'QUAL detection');
    setControl(window, 'endEffects', 'QUAL end effects');
    setControl(window, 'severityKey', current.severityScale[2].key);
    setControl(window, 'probabilityKey', current.probabilityScale[1].key);
    setControl(window, `custom:${parameter.key}`, 'QUAL-EVIDENCE-001');
    await submit(window, '#failure-mode-editor');
    await waitFor(window, () => {
      const effect = SE.model.FailureEffects.get(SE.App.currentAnalysis(), failureMode.key, qual.key);
      return effect && effect.nextHigherEffects === 'QUAL higher effects';
    });
    current = SE.App.currentAnalysis();
    const effect = SE.model.FailureEffects.get(current, failureMode.key, qual.key);
    assert.equal(effect.detection, 'QUAL detection');
    assert.equal(effect.endEffects, 'QUAL end effects');
    assert.equal(effect.severityKey, current.severityScale[2].key);
    assert.equal(effect.probabilityKey, current.probabilityScale[1].key);
    assert.equal(SE.model.Parameters.getValue(current, parameter.key, 'failureEffect', effect.key, qual.key), 'QUAL-EVIDENCE-001');
    const gen = current.configurations.find((configuration) => configuration.id === 'GEN');
    let selector = window.document.getElementById('working-configuration');
    selector.value = gen.key;
    selector.dispatchEvent(new window.Event('change', { bubbles: true }));
    await waitFor(window, () => SE.App.currentAnalysis().workingConfigurationKey === gen.key);
    current = SE.App.currentAnalysis();
    assert.equal(SE.model.FailureEffects.get(current, failureMode.key, gen.key), null);
    selector = window.document.getElementById('working-configuration');
    selector.value = qual.key;
    selector.dispatchEvent(new window.Event('change', { bubbles: true }));
    await waitFor(window, () => SE.App.currentAnalysis().workingConfigurationKey === qual.key);
    assert.equal(window.document.querySelector('#failure-mode-editor [name="nextHigherEffects"]').value, 'QUAL higher effects');
    assert.equal(window.document.querySelector('#failure-mode-editor [name="detection"]').value, 'QUAL detection');
    assert.equal(window.document.querySelector('#failure-mode-editor [name="endEffects"]').value, 'QUAL end effects');
  }));

  test('Compact import review shows exact Excel cells beside local database values', () => withUi(async (window) => {
    const SE = window.SE;
    const analysis = seed(window);
    const changed = SE.util.clone(analysis);
    changed.failureModes[0].title = 'Title changed in Excel';
    const workbook = SE.storage.ExcelExport.buildWorkbook(changed);
    const data = window.XLSX.write(workbook, { type: 'array', bookType: 'xlsx' });
    const imported = SE.storage.ExcelImport.importWorkbook(data);
    SE.App.showImportConflict(imported, analysis);
    const text = window.document.getElementById('app-dialog').textContent;
    assert.match(text, /FMEA![A-Z]+[0-9]+/);
    assert.match(text, /Database contains/);
    assert.match(text, /Excel contains/);
    assert.match(text, /Parent failure/);
    assert.match(text, /Title changed in Excel/);
    assert.equal(window.document.querySelectorAll('[data-import-choice]').length, 4);
    await click(window, '[data-import-choice="review"]');
    assert.equal(window.document.querySelectorAll('[data-import-choice]').length, 3);
    assert.match(window.document.getElementById('app-dialog').textContent, /FMEA![A-Z]+[0-9]+/);
  }));

  test('Actual UI import automatically adds a new configuration only when common data is unchanged', () => withUi(async (window) => {
    const SE = window.SE;
    const analysis = seed(window);
    const commonBefore = JSON.stringify(analysis.failureModes);
    const changed = SE.util.clone(analysis);
    SE.model.Configuration.duplicate(changed, changed.configurations[0].key, 'COPY');
    const data = window.XLSX.write(SE.storage.ExcelExport.buildWorkbook(changed), { type: 'array', bookType: 'xlsx' });
    SE.ui.Dialogs.chooseFile = async () => ({ name: 'compact.xlsx', arrayBuffer: async () => data });
    const result = await SE.App.importXlsx();
    assert.equal(result, true);
    const current = SE.App.currentAnalysis();
    assert.ok(current.configurations.some((configuration) => configuration.id === 'COPY'));
    assert.equal(JSON.stringify(current.failureModes), commonBefore);
    assert.match(window.document.getElementById('app-dialog').textContent, /verified unchanged/);
    assert.equal(SE.services.Integrity.checkDatabase(SE.state.database).valid, true);
  }));

  test('Actual UI import prompts with cell differences and does not merge when common data changed', () => withUi(async (window) => {
    const SE = window.SE;
    const analysis = seed(window);
    const before = JSON.stringify(SE.state.database);
    const changed = SE.util.clone(analysis);
    changed.failureModes[0].title = 'Common title changed in Excel';
    SE.model.Configuration.duplicate(changed, changed.configurations[0].key, 'COPY');
    const data = window.XLSX.write(SE.storage.ExcelExport.buildWorkbook(changed), { type: 'array', bookType: 'xlsx' });
    SE.ui.Dialogs.chooseFile = async () => ({ name: 'compact-conflict.xlsx', arrayBuffer: async () => data });
    await SE.App.importXlsx();
    assert.equal(SE.App.currentAnalysis().configurations.some((configuration) => configuration.id === 'COPY'), false);
    const text = window.document.getElementById('app-dialog').textContent;
    assert.match(text, /Import differences/);
    assert.match(text, /FMEA![A-Z]+[0-9]+/);
    assert.match(text, /Common title changed in Excel/);
    assert.equal(JSON.stringify(SE.state.database), before);
    await click(window, '[data-import-choice="keepLocal"]');
    assert.equal(JSON.stringify(SE.state.database), before);
  }));
};
