(function (global) {
  'use strict';
  const SE = global.SE = global.SE || {};
  SE.ui = SE.ui || {};

  function refresh(app, analysisKey) {
    open(app, SE.State.getAnalysis(analysisKey));
  }

  function open(app, analysis) {
    const rows = analysis.configurations.map((configuration) => `<tr><td>${SE.util.escapeHtml(configuration.id)}</td><td>${SE.util.escapeHtml(configuration.description || '')}</td><td>${SE.ui.EditorCommon.statusBadge(configuration.status)}</td><td>${analysis.workingConfigurationKey === configuration.key ? 'Working' : ''}</td><td>${analysis.failureEffects.filter((effect) => effect.configurationKey === configuration.key).length}</td><td>${analysis.fmes.filter((fmes) => fmes.configurationKey === configuration.key).length}</td><td><button type="button" class="link-button" data-config-action="select" data-key="${configuration.key}"${configuration.status !== 'active' || analysis.workingConfigurationKey === configuration.key ? ' disabled' : ''}>Select working</button> <button type="button" class="link-button" data-config-action="duplicate" data-key="${configuration.key}">Duplicate</button> <button type="button" class="link-button" data-config-action="rename" data-key="${configuration.key}">Rename</button> <button type="button" class="link-button" data-config-action="status" data-key="${configuration.key}">${configuration.status === 'active' ? 'Inactivate' : 'Reactivate'}</button></td></tr>`).join('');
    const html = `<table class="simple-table"><thead><tr><th>ID / Name</th><th>Description</th><th>Status</th><th>Selected</th><th>Effects</th><th>FMES</th><th>Actions</th></tr></thead><tbody>${rows}</tbody></table><form id="configuration-create-form" class="manager-form"><div class="form-field"><label>New configuration name *</label><input name="name" required></div><div class="form-field"><label>Description</label><input name="description"></div><button type="submit" class="button primary">Create Empty Configuration</button></form><div class="notice">Duplication copies configuration-specific failure effects and FMES records, including memberships and custom values, with new immutable keys. Common failure-mode definitions are not duplicated.</div><div class="dialog-footer"><button type="button" class="button primary" data-dialog-close>Close</button></div>`;
    const dialog = SE.ui.Dialogs.openCustom({ title: `Manage Configurations — ${analysis.id}`, wide: true, html });
    dialog.querySelector('#configuration-create-form').addEventListener('submit', (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const values = SE.ui.Dialogs.readValues(form, [{ key: 'name' }, { key: 'description' }]);
      const result = app.commit(analysis.key, 'CreateConfiguration', (draft) => SE.model.Configuration.add(draft, values));
      if (result) refresh(app, analysis.key);
    });
    dialog.querySelectorAll('[data-config-action]').forEach((button) => button.addEventListener('click', () => handleAction(app, analysis, button.dataset.configAction, button.dataset.key)));
  }

  function handleAction(app, analysis, action, key) {
    const configuration = analysis.configurations.find((item) => item.key === key);
    if (!configuration) return;
    if (action === 'select') {
      app.commit(analysis.key, 'SelectWorkingConfiguration', (draft) => SE.model.Configuration.selectWorking(draft, key));
      refresh(app, analysis.key);
      return;
    }
    if (action === 'status') {
      const newStatus = configuration.status === 'active' ? 'inactive' : 'active';
      SE.ui.Dialogs.confirm({ title: `${newStatus === 'active' ? 'Reactivate' : 'Inactivate'} configuration`, message: `${newStatus === 'active' ? 'Reactivate' : 'Inactivate'} <strong>${SE.util.escapeHtml(configuration.id)}</strong>?`, danger: newStatus === 'inactive', confirmLabel: newStatus === 'active' ? 'Reactivate' : 'Inactivate' }).then((confirmed) => {
        if (confirmed && app.commit(analysis.key, 'ConfigurationStatus', (draft) => SE.model.Configuration.setStatus(draft, key, newStatus))) refresh(app, analysis.key);
      });
      return;
    }
    const duplicate = action === 'duplicate';
    SE.ui.Dialogs.open({
      title: duplicate ? `Duplicate ${configuration.id}` : `Rename ${configuration.id}`,
      fields: [{ key: 'name', label: duplicate ? 'New configuration name' : 'Configuration name', required: true, value: duplicate ? `${configuration.id}_COPY` : configuration.id }],
      submitLabel: duplicate ? 'Duplicate Configuration' : 'Rename Configuration',
      intro: duplicate ? 'Assessments, FMES, memberships, overrides, and configuration-specific custom values are copied with new immutable keys.' : '',
      onSubmit: (values) => {
        const result = app.commit(analysis.key, duplicate ? 'DuplicateConfiguration' : 'RenameConfiguration', (draft) => duplicate ? SE.model.Configuration.duplicate(draft, key, values.name) : SE.model.Configuration.rename(draft, key, values.name));
        if (result) refresh(app, analysis.key);
        return result;
      }
    });
  }

  SE.ui.ConfigurationManager = { open };
})(typeof window !== 'undefined' ? window : globalThis);
