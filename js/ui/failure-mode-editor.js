(function (global) {
  'use strict';
  const SE = global.SE = global.SE || {};
  SE.ui = SE.ui || {};

  function commonFields(analysis, failureMode) {
    const functions = failureMode ? SE.model.Relationships.functionsForFailureMode(analysis, failureMode.key) : [];
    const custom = SE.ui.Dialogs.customFields(analysis, 'failureMode', 'failureMode', failureMode ? failureMode.key : null, null);
    const fields = [
      { key: 'title', label: 'Failure Mode Title', required: true, wide: true },
      { key: 'cause', label: 'Cause', type: 'textarea', wide: true },
      { key: 'equipmentKey', label: 'Owning equipment / sub-equipment', type: 'select', required: true, options: SE.ui.EditorCommon.recordOptions(analysis.equipment, true) },
      { key: 'functionKeys', label: 'Attached functions', type: 'multiselect', options: SE.ui.EditorCommon.recordOptions(analysis.functions, true), wide: true },
      { key: 'localEffects', label: 'Local Effects', type: 'textarea', wide: true },
      { key: 'localDetection', label: 'Local Detection', type: 'textarea', wide: true },
      { key: 'lambda', label: `Lambda${analysis.lambdaUnit ? ` (${analysis.lambdaUnit})` : ''}`, required: true, placeholder: '1.0E-6', help: analysis.lambdaUnit ? '' : 'Lambda unit is not defined for this analysis. Scientific notation is supported.' },
      ...custom
    ];
    return { fields, custom, values: failureMode ? { ...failureMode, lambda: SE.util.formatLambda(failureMode.lambda), functionKeys: functions.map((fn) => fn.key) } : { lambda: '1.0E-6', functionKeys: [] } };
  }

  function createDialog(app, analysis, equipmentKey) {
    const common = commonFields(analysis, null);
    common.values.equipmentKey = equipmentKey;
    SE.ui.Dialogs.open({
      title: `New Failure Mode — ${SE.model.FailureModes.nextId(analysis)}`, fields: common.fields, values: common.values, wide: true, submitLabel: 'Create Failure Mode',
      intro: 'The failure-mode ID is generated automatically and is never reused. Exactly one owning equipment record is required.',
      onSubmit: (values) => {
        const failureMode = app.commit(analysis.key, 'CreateFailureMode', (draft) => SE.model.FailureModes.create(draft, { ...values, customValues: SE.ui.Dialogs.customValues(common.custom, values) }));
        if (!failureMode) return false;
        app.selectRecord('failureModeRecord', failureMode.key, analysis.key);
        return true;
      }
    });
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
    container.innerHTML = `<form id="failure-mode-editor" class="editor-panel"><h3>Failure Mode ${SE.util.escapeHtml(failureMode.id)} ${SE.ui.EditorCommon.statusBadge(failureMode.status)}</h3><div class="notice">Configuration-specific assessment: <strong>${SE.util.escapeHtml(configuration.id)}</strong>. Lambda unit: <strong>${SE.util.escapeHtml(analysis.lambdaUnit || 'Not defined')}</strong>.</div><div class="editor-grid">${SE.ui.Dialogs.renderFields(common.fields, values)}<div class="section-divider"><strong>Configuration Effects — ${SE.util.escapeHtml(configuration.id)}</strong></div>${SE.ui.Dialogs.renderFields(effectFields, values)}</div><div class="editor-actions"><button type="submit" class="button primary">Save Failure Mode and ${SE.util.escapeHtml(configuration.id)} Assessment</button>${failureMode.status === 'active' ? `<button type="button" class="button danger" data-action="inactivate" data-record-type="failureMode" data-key="${failureMode.key}">Inactivate</button>` : `<button type="button" class="button" data-action="reactivate" data-record-type="failureMode" data-key="${failureMode.key}">Reactivate Selectively</button>`}<button type="button" class="button" data-action="history" data-record-type="failureMode" data-key="${failureMode.key}">Review History</button></div></form><div class="table-section"><h3>Individual Failure Mode — Same FMEA Table Structure</h3><div id="individual-fmea-table"></div></div>`;
    container.querySelector('#failure-mode-editor').addEventListener('submit', (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const formValues = SE.ui.Dialogs.readValues(form, fields);
      app.commit(analysis.key, 'UpdateFailureMode', (draft) => {
        const result = SE.model.FailureModes.update(draft, failureMode.key, { ...formValues, customValues: SE.ui.Dialogs.customValues(common.custom, formValues) });
        SE.model.FailureEffects.update(draft, failureMode.key, configuration.key, { ...formValues, customValues: SE.ui.Dialogs.customValues(effectCustom, formValues) });
        return result;
      }, null, { clearDraftForm: form });
    });
    app.renderFmeaTable(container.querySelector('#individual-fmea-table'), analysis, { type: 'failureMode', failureModeKey: failureMode.key, configurationKey: configuration.key, configurationId: configuration.id, showInactive: true });
  }

  SE.ui.FailureModeEditor = { createDialog, render, commonFields };
})(typeof window !== 'undefined' ? window : globalThis);
