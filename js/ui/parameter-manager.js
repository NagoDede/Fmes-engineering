(function (global) {
  'use strict';
  const SE = global.SE = global.SE || {};
  SE.ui = SE.ui || {};

  const SECTIONS = [
    ['failureMode', 'Failure Mode Parameters'],
    ['configurationEffect', 'Configuration Effect Parameters'],
    ['fmes', 'FMES Parameters'],
    ['function', 'Function Parameters'],
    ['equipment', 'Equipment Parameters']
  ];

  function refresh(app, analysisKey) {
    open(app, SE.State.getAnalysis(analysisKey));
  }

  function parameterSection(analysis, scope, title) {
    const parameters = SE.model.Parameters.definitions(analysis, scope, true);
    return `<details class="manager-section" open><summary>${title}</summary><div class="manager-section-content"><table class="simple-table"><thead><tr><th>Name</th><th>Type</th><th>Status</th><th>Order</th><th>Mandatory</th><th>Values</th><th>Actions</th></tr></thead><tbody>${parameters.length ? parameters.map((parameter) => `<tr><td>${SE.util.escapeHtml(parameter.name)}</td><td>${SE.util.escapeHtml(parameter.dataType)}</td><td>${SE.ui.EditorCommon.statusBadge(parameter.status)}</td><td>${parameter.displayOrder}</td><td>${parameter.mandatory ? 'Yes' : 'No'}</td><td>${analysis.customParameterValues.filter((value) => value.parameterKey === parameter.key).length}</td><td><button type="button" class="link-button" data-parameter-edit="${parameter.key}">Edit</button> <button type="button" class="link-button" data-parameter-status="${parameter.key}">${parameter.status === 'active' ? 'Inactivate' : 'Reactivate'}</button></td></tr>`).join('') : '<tr><td colspan="7" class="muted">No parameters defined.</td></tr>'}</tbody></table><form class="manager-form" data-parameter-form="${scope}"><div class="form-field"><label>Name *</label><input name="name" required></div><div class="form-field"><label>Data type</label><select name="dataType">${SE.model.Parameters.TYPES.map((type) => `<option value="${type}">${type}</option>`).join('')}</select></div><div class="form-field"><label>Default value</label><input name="defaultValue"></div><div class="form-field"><label>Options (pipe separated)</label><input name="options" placeholder="Option A | Option B"></div><div class="form-field"><label>Display order</label><input name="displayOrder" type="number" value="${parameters.length + 1}"></div><label class="checkbox-field"><input name="mandatory" type="checkbox"> Mandatory</label><button type="submit" class="button primary">Add Parameter</button></form></div></details>`;
  }

  function scaleUsage(analysis, scaleName, key) {
    const field = scaleName === 'severityScale' ? 'severityKey' : 'probabilityKey';
    return analysis.failureEffects.filter((effect) => effect.status === 'active' && effect[field] === key).length + analysis.fmes.filter((fmes) => fmes.status === 'active' && fmes[field] === key).length;
  }

  function scaleSection(analysis, scaleName, title) {
    const scale = analysis[scaleName];
    const keyField = scaleName === 'severityScale' ? 'SeverityKey' : 'ProbabilityKey';
    return `<details class="manager-section"><summary>${title}</summary><div class="manager-section-content"><table class="simple-table"><thead><tr><th>Label</th><th>Level</th><th>Description</th><th>Status</th><th>Active uses</th><th>Actions</th></tr></thead><tbody>${scale.map((level) => `<tr><td>${SE.util.escapeHtml(level.label)}</td><td>${level.level}</td><td>${SE.util.escapeHtml(level.description || '')}</td><td>${SE.ui.EditorCommon.statusBadge(level.status)}</td><td>${scaleUsage(analysis, scaleName, level.key)}</td><td><button type="button" class="link-button" data-scale-edit="${scaleName}:${level.key}">Edit</button> ${level.status === 'active' ? `<button type="button" class="link-button" data-scale-remove="${scaleName}:${level.key}">Inactivate / reassign</button>` : `<button type="button" class="link-button" data-scale-reactivate="${scaleName}:${level.key}">Reactivate</button>`}</td></tr>`).join('')}</tbody></table><form class="manager-form" data-scale-form="${scaleName}"><div class="form-field"><label>Label *</label><input name="label" required></div><div class="form-field"><label>Numerical level *</label><input name="level" type="number" step="any" required></div><div class="form-field"><label>Description</label><input name="description"></div><button type="submit" class="button primary">Add Level</button></form><p class="form-help">Scale labels and levels are analysis-defined engineering values, not universal regulatory classifications. Existing assessments retain their immutable level keys when definitions are edited.</p></div></details>`;
  }

  function columnSection(analysis) {
    const fmea = new SE.ui.FmeaTable(null, { analysis });
    const fmes = new SE.ui.FmesTable(null, { analysis });
    const group = (table, label) => `<fieldset><legend>${label}</legend>${table.getColumns().map((column) => `<label class="checkbox-field"><input type="checkbox" data-column-display="${table.storageKey}:${SE.util.escapeHtml(column.key)}"${(analysis.columnVisibility[table.storageKey] || {})[column.key] !== false ? ' checked' : ''}> ${SE.util.escapeHtml(column.label)}</label>`).join('')}</fieldset>`;
    return `<details class="manager-section"><summary>Column Display</summary><div class="manager-section-content"><div class="editor-grid">${group(fmea, 'FMEA columns')}${group(fmes, 'FMES columns')}</div><p class="form-help">Column visibility and widths are stored with the analysis. A visible custom column is editable from its corresponding engineering record.</p></div></details>`;
  }

  function open(app, analysis) {
    const html = `${SECTIONS.map(([scope, title]) => parameterSection(analysis, scope, title)).join('')}${scaleSection(analysis, 'severityScale', 'Severity Scale')}${scaleSection(analysis, 'probabilityScale', 'Probability Scale')}${columnSection(analysis)}<div class="dialog-footer"><button type="button" class="button primary" data-dialog-close>Close</button></div>`;
    const dialog = SE.ui.Dialogs.openCustom({ title: `Manage Parameters — ${analysis.id}`, wide: true, html });
    bind(app, analysis, dialog);
  }

  function parseDefault(name, dataType, value, options) {
    return SE.storage.ExcelImport.parseParameterValue({ name, dataType, options }, value);
  }

  function editParameter(app, analysis, parameterKey) {
    const parameter = analysis.customParameters.find((item) => item.key === parameterKey);
    if (!parameter) return;
    const fields = [
      { key: 'name', label: 'Name', required: true },
      { key: 'dataType', label: 'Data type', type: 'select', options: SE.model.Parameters.TYPES },
      { key: 'defaultValue', label: 'Default value', value: Array.isArray(parameter.defaultValue) ? JSON.stringify(parameter.defaultValue) : parameter.defaultValue },
      { key: 'options', label: 'Options (pipe separated)', value: (parameter.options || []).join(' | '), wide: true },
      { key: 'displayOrder', label: 'Display order', type: 'number', value: parameter.displayOrder },
      { key: 'mandatory', label: 'Mandatory', type: 'checkbox', value: parameter.mandatory }
    ];
    SE.ui.Dialogs.open({
      title: `Edit Parameter — ${parameter.name}`, fields, values: { ...parameter, defaultValue: Array.isArray(parameter.defaultValue) ? JSON.stringify(parameter.defaultValue) : parameter.defaultValue === null ? '' : parameter.defaultValue, options: (parameter.options || []).join(' | ') }, submitLabel: 'Save Parameter',
      onSubmit: (values) => {
        const options = values.options.split(/\s*\|\s*/).map((item) => item.trim()).filter(Boolean);
        const defaultValue = parseDefault(values.name, values.dataType, values.defaultValue, options);
        const result = app.commit(analysis.key, 'UpdateParameter', (draft) => SE.model.Parameters.updateDefinition(draft, parameterKey, { name: values.name, dataType: values.dataType, defaultValue, options, displayOrder: values.displayOrder, mandatory: values.mandatory }));
        if (result) refresh(app, analysis.key);
        return result;
      }
    });
  }

  function editScale(app, analysis, scaleName, key) {
    const level = analysis[scaleName].find((item) => item.key === key);
    if (!level) return;
    const fields = [{ key: 'label', label: 'Label', required: true }, { key: 'level', label: 'Numerical level', type: 'number', required: true }, { key: 'description', label: 'Description', type: 'textarea', wide: true }];
    SE.ui.Dialogs.open({
      title: 'Edit Scale Level', fields, values: level, submitLabel: 'Save Level',
      onSubmit: (values) => {
        const result = app.commit(analysis.key, 'UpdateScale', (draft) => {
          const target = draft[scaleName].find((item) => item.key === key);
          const previousValue = SE.util.clone(target);
          target.label = values.label.trim();
          target.level = values.level;
          target.description = values.description;
          SE.services.History.record(draft, { recordType: scaleName, recordKey: key, recordId: target.label, operation: 'Modification', previousValue, newValue: SE.util.clone(target), details: 'Existing assessment references preserved.' });
          return target;
        });
        if (result) refresh(app, analysis.key);
        return result;
      }
    });
  }

  function removeScale(app, analysis, scaleName, key) {
    const level = analysis[scaleName].find((item) => item.key === key);
    const field = scaleName === 'severityScale' ? 'severityKey' : 'probabilityKey';
    const usages = scaleUsage(analysis, scaleName, key);
    const apply = (reassignmentKey) => app.commit(analysis.key, 'ControlledScaleReassignment', (draft) => {
      let count = 0;
      [...draft.failureEffects, ...draft.fmes].forEach((record) => {
        if (record.status === 'active' && record[field] === key) {
          record[field] = reassignmentKey || null;
          record.modifiedAt = new Date().toISOString();
          count += 1;
        }
      });
      const target = draft[scaleName].find((item) => item.key === key);
      target.status = 'inactive';
      SE.services.History.record(draft, { recordType: scaleName, recordKey: key, recordId: target.label, operation: 'ControlledReassignment', previousValue: { status: 'active', usages }, newValue: { status: 'inactive', reassignmentKey: reassignmentKey || null, reassignedActiveAssessments: count }, details: 'Inactive historical assessments retain their original scale reference.' });
      return target;
    });
    if (usages) {
      const options = analysis[scaleName].filter((item) => item.key !== key && item.status === 'active').map((item) => ({ value: item.key, label: `${item.label} — Level ${item.level}` }));
      if (!options.length) {
        SE.ui.Dialogs.showMessage('Controlled reassignment', 'No active alternative level is available. Create one before inactivating this used level.');
        return;
      }
      SE.ui.Dialogs.open({
        title: 'Reassign Active Assessments', submitLabel: 'Reassign and Inactivate', intro: `${usages} active assessment${usages === 1 ? '' : 's'} use ${SE.util.escapeHtml(level.label)}. Select a replacement. Inactive historical assessments are preserved.`,
        fields: [{ key: 'reassignmentKey', label: 'Replacement level', type: 'select', required: true, options }],
        onSubmit: (values) => {
          const result = apply(values.reassignmentKey);
          if (result) refresh(app, analysis.key);
          return result;
        }
      });
    } else {
      SE.ui.Dialogs.confirm({ title: 'Inactivate scale level', message: `Inactivate <strong>${SE.util.escapeHtml(level.label)}</strong>? No active assessments use it.`, confirmLabel: 'Inactivate' }).then((confirmed) => {
        if (confirmed && apply(null)) refresh(app, analysis.key);
      });
    }
  }

  function bind(app, analysis, dialog) {
    dialog.querySelectorAll('[data-parameter-form]').forEach((form) => form.addEventListener('submit', (event) => {
      event.preventDefault();
      const values = SE.ui.Dialogs.readValues(form, [{ key: 'name' }, { key: 'dataType' }, { key: 'defaultValue' }, { key: 'options' }, { key: 'displayOrder', type: 'number' }, { key: 'mandatory', type: 'checkbox' }]);
      const options = values.options.split(/\s*\|\s*/).map((item) => item.trim()).filter(Boolean);
      const defaultValue = parseDefault(values.name, values.dataType, values.defaultValue, options);
      const result = app.commit(analysis.key, 'CreateParameter', (draft) => SE.model.Parameters.createDefinition(draft, { name: values.name, dataType: values.dataType, scope: form.dataset.parameterForm, defaultValue, options, mandatory: values.mandatory, displayOrder: values.displayOrder }));
      if (result) refresh(app, analysis.key);
      else SE.ui.Dialogs.showError('Parameter was not created. Check the name, type, options, and default value.');
    }));
    dialog.querySelectorAll('[data-parameter-edit]').forEach((button) => button.addEventListener('click', () => editParameter(app, analysis, button.dataset.parameterEdit)));
    dialog.querySelectorAll('[data-parameter-status]').forEach((button) => button.addEventListener('click', () => {
      const parameter = analysis.customParameters.find((item) => item.key === button.dataset.parameterStatus);
      const result = app.commit(analysis.key, 'ParameterStatus', (draft) => SE.model.Parameters.setDefinitionStatus(draft, parameter.key, parameter.status === 'active' ? 'inactive' : 'active'));
      if (result) refresh(app, analysis.key);
    }));
    dialog.querySelectorAll('[data-scale-form]').forEach((form) => form.addEventListener('submit', (event) => {
      event.preventDefault();
      const scaleName = form.dataset.scaleForm;
      const values = SE.ui.Dialogs.readValues(form, [{ key: 'label' }, { key: 'level', type: 'number' }, { key: 'description' }]);
      const result = app.commit(analysis.key, 'CreateScaleLevel', (draft) => {
        const level = { key: SE.util.uid('scale'), label: values.label.trim(), level: values.level, description: values.description, status: 'active' };
        draft[scaleName].push(level);
        SE.services.History.record(draft, { recordType: scaleName, recordKey: level.key, recordId: level.label, operation: 'Creation', newValue: level });
        return level;
      });
      if (result) refresh(app, analysis.key);
    }));
    dialog.querySelectorAll('[data-scale-edit]').forEach((button) => button.addEventListener('click', () => {
      const [scaleName, key] = button.dataset.scaleEdit.split(':');
      editScale(app, analysis, scaleName, key);
    }));
    dialog.querySelectorAll('[data-scale-remove]').forEach((button) => button.addEventListener('click', () => {
      const [scaleName, key] = button.dataset.scaleRemove.split(':');
      removeScale(app, analysis, scaleName, key);
    }));
    dialog.querySelectorAll('[data-scale-reactivate]').forEach((button) => button.addEventListener('click', () => {
      const [scaleName, key] = button.dataset.scaleReactivate.split(':');
      const result = app.commit(analysis.key, 'ReactivateScaleLevel', (draft) => {
        const level = draft[scaleName].find((item) => item.key === key);
        level.status = 'active';
        SE.services.History.record(draft, { recordType: scaleName, recordKey: key, recordId: level.label, operation: 'Reactivation', previousValue: 'inactive', newValue: 'active' });
        return level;
      });
      if (result) refresh(app, analysis.key);
    }));
    dialog.querySelectorAll('[data-column-display]').forEach((input) => input.addEventListener('change', () => {
      const separator = input.dataset.columnDisplay.indexOf(':');
      const table = input.dataset.columnDisplay.slice(0, separator);
      const key = input.dataset.columnDisplay.slice(separator + 1);
      app.commit(analysis.key, 'ColumnDisplay', (draft) => {
        const previousValue = (draft.columnVisibility[table] || {})[key] !== false;
        draft.columnVisibility[table] = draft.columnVisibility[table] || {};
        draft.columnVisibility[table][key] = input.checked;
        SE.services.History.record(draft, { recordType: 'ColumnDisplay', recordKey: `${table}:${key}`, recordId: key, operation: 'Modification', previousValue, newValue: input.checked });
      });
    }));
  }

  SE.ui.ParameterManager = { open };
})(typeof window !== 'undefined' ? window : globalThis);
