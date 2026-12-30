(function (global) {
  'use strict';
  const SE = global.SE = global.SE || {};
  SE.ui = SE.ui || {};

  function scopeOptions(analysis) {
    return [
      { value: 'analysis:', label: 'Analysis level' },
      ...analysis.equipment.filter((item) => item.status === 'active').map((item) => ({ value: `equipment:${item.key}`, label: `Equipment / sub-equipment — ${item.id} ${item.title}` })),
      ...analysis.functions.filter((item) => item.status === 'active').map((item) => ({ value: `function:${item.key}`, label: `Subfunction — ${item.id} ${item.title}` }))
    ];
  }

  function parseScope(value) {
    const separator = value.indexOf(':');
    return { scopeType: value.slice(0, separator), scopeKey: value.slice(separator + 1) || null };
  }

  function effectFields(analysis, fmes) {
    const custom = SE.ui.Dialogs.customFields(analysis, 'fmes', 'fmes', fmes ? fmes.key : null, fmes ? fmes.configurationKey : analysis.workingConfigurationKey);
    const fields = [
      { key: 'localEffects', label: 'Local Effects', type: 'textarea', wide: true },
      { key: 'localDetection', label: 'Local Detection', type: 'textarea', wide: true },
      { key: 'nextHigherEffects', label: 'Next Higher Effects', type: 'textarea', wide: true },
      { key: 'detection', label: 'Detection', type: 'textarea', wide: true },
      { key: 'endEffects', label: 'End Effects', type: 'textarea', wide: true },
      { key: 'severityKey', label: 'Severity', type: 'select', options: SE.ui.EditorCommon.withBlank(SE.ui.EditorCommon.scaleOptions(analysis.severityScale), '— Select severity —') },
      { key: 'probabilityKey', label: 'Probability', type: 'select', options: SE.ui.EditorCommon.withBlank(SE.ui.EditorCommon.scaleOptions(analysis.probabilityScale), '— Select probability —') },
      ...custom
    ];
    return { fields, custom };
  }

  function createDialog(app, analysis) {
    const effects = effectFields(analysis, null);
    const fields = [
      { key: 'title', label: 'FMES Title', required: true, wide: true },
      { key: 'cause', label: 'Cause', type: 'textarea', wide: true },
      { key: 'configurationKey', label: 'Configuration (fixed at creation)', type: 'select', required: true, options: SE.ui.EditorCommon.recordOptions(analysis.configurations, false) },
      { key: 'scope', label: 'Owning scope (fixed at creation)', type: 'select', required: true, options: scopeOptions(analysis), wide: true },
      { key: 'failureModeKeys', label: 'Contributing failure modes', type: 'multiselect', options: SE.ui.EditorCommon.recordOptions(analysis.failureModes, false), wide: true },
      ...effects.fields
    ];
    const values = { configurationKey: analysis.workingConfigurationKey, scope: 'analysis:', failureModeKeys: [], severityKey: '', probabilityKey: '' };
    SE.ui.Dialogs.open({
      title: `New FMES — ${SE.model.FMES.nextId(analysis)}`, fields, values, wide: true, submitLabel: 'Create FMES',
      intro: SE.util.escapeHtml(SE.services.FmesCalculation.AGGREGATION_RULE),
      onSubmit: (formValues) => {
        const scope = parseScope(formValues.scope);
        const fmes = app.commit(analysis.key, 'CreateFMES', (draft) => SE.model.FMES.create(draft, {
          title: formValues.title, cause: formValues.cause, configurationKey: formValues.configurationKey,
          scopeType: scope.scopeType, scopeKey: scope.scopeKey, failureModeKeys: formValues.failureModeKeys,
          localEffects: formValues.localEffects, localDetection: formValues.localDetection,
          nextHigherEffects: formValues.nextHigherEffects, detection: formValues.detection, endEffects: formValues.endEffects,
          severityKey: formValues.severityKey || null, probabilityKey: formValues.probabilityKey || null,
          customValues: SE.ui.Dialogs.customValues(effects.custom, formValues)
        }));
        if (!fmes) return false;
        app.selectRecord('fmesRecord', fmes.key, analysis.key);
        return true;
      }
    });
  }

  function scopeLabel(analysis, fmes) {
    if (fmes.scopeType === 'analysis') return 'Analysis level';
    const records = fmes.scopeType === 'equipment' ? analysis.equipment : analysis.functions;
    const scope = records.find((item) => item.key === fmes.scopeKey);
    return `${fmes.scopeType === 'equipment' ? 'Equipment / sub-equipment' : 'Subfunction'} — ${scope ? `${scope.id} ${scope.title}` : 'Missing scope'}`;
  }

  function render(container, app, analysis, fmes) {
    const configuration = analysis.configurations.find((item) => item.key === fmes.configurationKey);
    const memberships = analysis.fmesMemberships.filter((membership) => membership.fmesKey === fmes.key && membership.status === 'active');
    const effects = effectFields(analysis, fmes);
    const fields = [
      { key: 'title', label: 'FMES Title', required: true, wide: true },
      { key: 'cause', label: 'Cause', type: 'textarea', wide: true },
      { key: 'configuration', label: 'Configuration (fixed at creation)', type: 'static', value: configuration ? configuration.id : 'Missing configuration' },
      { key: 'scope', label: 'Owning scope (fixed at creation)', type: 'static', value: scopeLabel(analysis, fmes), wide: true },
      { key: 'failureModeKeys', label: 'Contributing failure modes', type: 'multiselect', options: SE.ui.EditorCommon.recordOptions(analysis.failureModes, true), wide: true },
      ...effects.fields
    ];
    const values = { ...fmes, failureModeKeys: memberships.map((membership) => membership.failureModeKey), severityKey: fmes.severityKey || '', probabilityKey: fmes.probabilityKey || '' };
    const calculated = SE.services.FmesCalculation.calculatedLambda(analysis, fmes.key);
    const applied = SE.services.FmesCalculation.appliedLambda(analysis, fmes);
    const mode = SE.services.FmesCalculation.calculationMode(fmes);
    const overrideFields = [
      { key: 'lambda', label: 'Override Lambda', required: true, placeholder: '2.5E-6' },
      { key: 'justification', label: 'Engineering justification *', type: 'textarea', required: true, wide: true },
      { key: 'reference', label: 'Reference document' },
      { key: 'reviewer', label: 'Reviewer' },
      { key: 'assumption', label: 'Engineering assumption', type: 'textarea', wide: true }
    ];
    const overrideValues = { lambda: SE.util.formatLambda(fmes.overrideLambda === null ? calculated : fmes.overrideLambda), justification: fmes.overrideJustification || '', reference: fmes.overrideReference || '', reviewer: fmes.overrideReviewer || '', assumption: fmes.overrideAssumption || '' };
    container.innerHTML = `<form id="fmes-editor" class="editor-panel"><h3>FMES ${SE.util.escapeHtml(fmes.id)} ${SE.ui.EditorCommon.statusBadge(fmes.status)} ${fmes.lambdaMode === 'override' ? '<span class="badge override">OVERRIDDEN</span>' : ''}</h3><div class="notice ${fmes.lambdaMode === 'override' ? 'warning' : ''}"><strong>Calculated Lambda:</strong> ${SE.util.escapeHtml(SE.util.formatLambda(calculated))}<br><strong>Applied Lambda:</strong> ${SE.util.escapeHtml(SE.util.formatLambda(applied))}<br><strong>Calculation mode:</strong> ${SE.util.escapeHtml(mode)}${fmes.overrideTimestamp ? `<br><strong>Override timestamp:</strong> ${SE.util.escapeHtml(fmes.overrideTimestamp)}` : ''}<br>${SE.util.escapeHtml(SE.services.FmesCalculation.AGGREGATION_RULE)}</div><div class="editor-grid">${SE.ui.Dialogs.renderFields(fields, values)}</div><div class="editor-actions"><button type="submit" class="button primary">Save FMES</button>${fmes.status === 'active' ? `<button type="button" class="button danger" data-action="inactivate" data-record-type="fmes" data-key="${fmes.key}">Inactivate</button>` : `<button type="button" class="button" data-action="reactivate" data-record-type="fmes" data-key="${fmes.key}">Reactivate Selectively</button>`}<button type="button" class="button" data-action="history" data-record-type="fmes" data-key="${fmes.key}">Review History</button></div></form><form id="fmes-override-form" class="editor-panel"><h3>Lambda Override</h3><p class="muted">Automatic calculation continues while an override is active. Justification and timestamp are mandatory; restoring automatic calculation preserves override history.</p><div class="editor-grid">${SE.ui.Dialogs.renderFields(overrideFields, overrideValues)}</div><div class="editor-actions"><button type="submit" class="button primary">Save Lambda Override</button>${fmes.lambdaMode === 'override' ? `<button type="button" class="button" data-action="restore-override" data-key="${fmes.key}">Restore Automatic Calculation</button>` : ''}</div></form><div class="table-section"><h3>Individual FMES Record</h3><div id="individual-fmes-table"></div></div>`;
    container.querySelector('#fmes-editor').addEventListener('submit', (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const formValues = SE.ui.Dialogs.readValues(form, fields);
      app.commit(analysis.key, 'UpdateFMES', (draft) => SE.model.FMES.update(draft, fmes.key, { ...formValues, severityKey: formValues.severityKey || null, probabilityKey: formValues.probabilityKey || null, customValues: SE.ui.Dialogs.customValues(effects.custom, formValues) }), null, { clearDraftForm: form });
    });
    container.querySelector('#fmes-override-form').addEventListener('submit', (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const formValues = SE.ui.Dialogs.readValues(form, overrideFields);
      app.commit(analysis.key, 'LambdaOverride', (draft) => SE.model.FMES.setOverride(draft, fmes.key, formValues), null, { clearDraftForm: form });
    });
    app.renderFmesTable(container.querySelector('#individual-fmes-table'), analysis, { fmesKey: fmes.key, configurationKey: fmes.configurationKey, configurationId: configuration ? configuration.id : '', showInactive: true });
  }

  SE.ui.FMESEditor = { createDialog, render, scopeOptions, parseScope };
})(typeof window !== 'undefined' ? window : globalThis);
