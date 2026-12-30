(function (global) {
  'use strict';
  const SE = global.SE = global.SE || {};
  SE.ui = SE.ui || {};

  function commonFields(analysis, failureMode) {
    const custom = SE.ui.Dialogs.customFields(analysis, 'failureMode', 'failureMode', failureMode ? failureMode.key : null, null);
    const fields = [
      { key: 'title', label: 'Failure Mode Title', required: true, wide: true },
      { key: 'cause', label: 'Cause', type: 'textarea', wide: true },
      { key: 'localEffects', label: 'Local Effects', type: 'textarea', wide: true },
      { key: 'localDetection', label: 'Local Detection', type: 'textarea', wide: true },
      { key: 'lambda', label: `Lambda${analysis.lambdaUnit ? ` (${analysis.lambdaUnit})` : ''}`, required: true, placeholder: '1.0E-6', help: analysis.lambdaUnit ? '' : 'Lambda unit is not defined for this analysis. Scientific notation is supported.' },
      ...custom
    ];
    return { fields, custom, values: failureMode ? { ...failureMode, lambda: SE.util.formatLambda(failureMode.lambda) } : { lambda: '1.0E-6' } };
  }

  function createDialog(app, analysis, equipmentKey) {
    const equipment = analysis.equipment.find((item) => item.key === equipmentKey);
    if (!equipment) {
      SE.ui.Dialogs.showError(new Error('Select an equipment or sub-equipment before creating a failure mode.'));
      return false;
    }
    const common = commonFields(analysis, null);
    const equipmentFunctions = SE.model.Relationships.functionsForEquipment(analysis, equipmentKey).filter((fn) => fn.status === 'active');
    const functionList = equipmentFunctions.length ? equipmentFunctions.map((fn) => `${fn.id} — ${fn.title}`).join(', ') : 'None; functions can be added after creation.';
    SE.ui.Dialogs.open({
      title: `New Failure Mode — ${SE.model.FailureModes.nextId(analysis)}`, fields: common.fields, values: common.values, wide: true, submitLabel: 'Create Failure Mode',
      intro: `The failure-mode ID is generated automatically and is never reused. Equipment-associated functions: <strong>${SE.util.escapeHtml(functionList)}</strong>. They will be attached automatically and can be edited after creation.`,
      onSubmit: (values) => {
        const failureMode = app.commit(analysis.key, 'CreateFailureMode', (draft) => SE.model.FailureModes.create(draft, { ...values, equipmentKey, customValues: SE.ui.Dialogs.customValues(common.custom, values) }));
        if (!failureMode) return false;
        app.selectRecord('failureModeRecord', failureMode.key, analysis.key);
        return true;
      }
    });
    return true;
  }

  function render(container, app, analysis, failureMode) {
    const common = commonFields(analysis, failureMode);
    const configuration = SE.State.getWorkingConfiguration(analysis);
    const effect = SE.model.FailureEffects.get(analysis, failureMode.key, configuration.key);
    const effectCustom = SE.ui.Dialogs.customFields(analysis, 'configurationEffect', 'failureEffect', effect ? effect.key : null, configuration.key);
    const effectFields = [
      { key: 'nextHigherEffects', label: 'Next Higher Effects', type: 'textarea', wide: true },
      { key: 'detection', label: 'Detection (configuration-specific)', type: 'textarea', wide: true, help: 'Distinct from Local Detection.' },
      { key: 'endEffects', label: 'End Effects', type: 'textarea', wide: true },
      { key: 'severityKey', label: 'Severity', type: 'select', options: SE.ui.EditorCommon.withBlank(SE.ui.EditorCommon.scaleOptions(analysis.severityScale), '— Select severity —') },
      { key: 'probabilityKey', label: 'Probability', type: 'select', options: SE.ui.EditorCommon.withBlank(SE.ui.EditorCommon.scaleOptions(analysis.probabilityScale), '— Select probability —') },
      ...effectCustom
    ];
    const fields = [...common.fields, ...effectFields];
    const values = { ...common.values, nextHigherEffects: effect ? effect.nextHigherEffects : '', detection: effect ? effect.detection : '', endEffects: effect ? effect.endEffects : '', severityKey: effect ? effect.severityKey || '' : '', probabilityKey: effect ? effect.probabilityKey || '' : '' };
    const attachedFunctions = SE.model.Relationships.functionsForFailureMode(analysis, failureMode.key);
    const equipmentFunctions = SE.model.Relationships.functionsForEquipment(analysis, failureMode.equipmentKey).filter((fn) => fn.status === 'active');
    const availableFunctions = analysis.functions.filter((fn) => fn.status === 'active' && !attachedFunctions.some((attached) => attached.key === fn.key));
    const equipmentFunctionList = equipmentFunctions.length ? equipmentFunctions.map((fn) => `${fn.id} — ${fn.title}`).join(', ') : 'No active function is associated with the owning equipment.';
    const association = SE.ui.EditorCommon.associationPanel({
      title: 'Failure Mode Functions', records: attachedFunctions, available: availableFunctions, recordType: 'functionRecord', recordLabel: 'function',
      selectId: 'failure-mode-function-select', addId: 'failure-mode-function-add', addLabel: 'Add Function to Failure Mode',
      emptyText: 'No function is attached to this failure mode.',
      helpText: 'Adding a function attaches it to this failure mode and to the owning equipment. Removing it here only removes the failure-mode link; the shared equipment association is preserved.'
    });
    container.innerHTML = `<form id="failure-mode-editor" class="editor-panel"><h3>Failure Mode ${SE.util.escapeHtml(failureMode.id)} ${SE.ui.EditorCommon.statusBadge(failureMode.status)}</h3><div class="notice">Configuration-specific assessment: <strong>${SE.util.escapeHtml(configuration.id)}</strong>. Lambda unit: <strong>${SE.util.escapeHtml(analysis.lambdaUnit || 'Not defined')}</strong>.</div><div class="editor-grid">${SE.ui.Dialogs.renderFields(common.fields, values)}<div class="section-divider"><strong>Configuration Effects — ${SE.util.escapeHtml(configuration.id)}</strong></div>${SE.ui.Dialogs.renderFields(effectFields, values)}</div><div class="editor-actions"><button type="submit" class="button primary">Save Failure Mode and ${SE.util.escapeHtml(configuration.id)} Assessment</button><button type="button" class="button primary" data-save-and-new-failure-mode>Save and Create New Failure Mode</button>${failureMode.status === 'active' ? `<button type="button" class="button danger" data-action="inactivate" data-record-type="failureMode" data-key="${failureMode.key}">Inactivate</button>` : `<button type="button" class="button" data-action="reactivate" data-record-type="failureMode" data-key="${failureMode.key}">Reactivate Selectively</button>`}<button type="button" class="button" data-action="history" data-record-type="failureMode" data-key="${failureMode.key}">Review History</button></div></form><div class="record-references editor-panel"><p class="form-help"><strong>Equipment-associated functions:</strong> ${SE.util.escapeHtml(equipmentFunctionList)}</p>${association}</div><div class="table-section"><h3>Individual Failure Mode — Same FMEA Table Structure</h3><div id="individual-fmea-table"></div></div>`;
    const save = (form) => {
      const formValues = SE.ui.Dialogs.readValues(form, fields);
      return app.commit(analysis.key, 'UpdateFailureMode', (draft) => {
        const result = SE.model.FailureModes.update(draft, failureMode.key, { ...formValues, customValues: SE.ui.Dialogs.customValues(common.custom, formValues) });
        SE.model.FailureEffects.update(draft, failureMode.key, configuration.key, { ...formValues, customValues: SE.ui.Dialogs.customValues(effectCustom, formValues) });
        return result;
      }, null, { clearDraftForm: form });
    };
    const form = container.querySelector('#failure-mode-editor');
    form.addEventListener('submit', (event) => { event.preventDefault(); save(form); });
    form.querySelector('[data-save-and-new-failure-mode]').addEventListener('click', () => {
      const result = save(form);
      if (result !== false) createDialog(app, SE.State.getAnalysis(analysis.key), failureMode.equipmentKey);
    });
    SE.ui.EditorCommon.bindAssociationControls(container, {
      selectId: 'failure-mode-function-select', addId: 'failure-mode-function-add', recordLabel: 'function',
      onAdd: (functionKey) => app.commit(analysis.key, 'AttachFunctionToFailureMode', (draft) => SE.model.Relationships.attachFailureModeFunctionToEquipment(draft, failureMode.key, functionKey)),
      onRemove: (functionKey) => app.commit(analysis.key, 'RemoveFunctionFromFailureMode', (draft) => SE.model.Relationships.detachFailureModeFunction(draft, failureMode.key, functionKey))
    });
    app.renderFmeaTable(container.querySelector('#individual-fmea-table'), analysis, { type: 'failureMode', failureModeKey: failureMode.key, configurationKey: configuration.key, configurationId: configuration.id, showInactive: true });
  }

  SE.ui.FailureModeEditor = { createDialog, render, commonFields };
})(typeof window !== 'undefined' ? window : globalThis);
