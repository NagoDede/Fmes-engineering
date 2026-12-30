(function (global) {
  'use strict';
  const SE = global.SE = global.SE || {};

  const App = {
    storage: null,
    explorer: null,

    init() {
      this.storage = new SE.storage.LocalDatabase();
      this.storage.newDatabase();
      this.explorer = new SE.ui.Explorer(document.getElementById('explorer-tree'), {
        onSelect: (selection) => this.select(selection),
        onAction: (action, node) => this.handleTreeAction(action, node),
        onDrop: (drag, target) => this.handleTreeDrop(drag, target)
      });
      SE.ui.Toolbar.bind(this);
      SE.events.on('persistence-changed', () => this.renderStatus());
      document.querySelector('.workspace').addEventListener('click', (event) => {
        const button = event.target.closest('[data-action]');
        if (!button) return;
        Promise.resolve(this.handleAction(button.dataset.action, button)).catch((error) => SE.ui.Dialogs.showError(error));
      });
      global.addEventListener('beforeunload', (event) => {
        if (SE.state.persistence.dirty || Object.keys(SE.state.ui.workspaceDrafts).length) {
          event.preventDefault();
          event.returnValue = '';
        }
      });
      this.renderAll();
    },

    currentAnalysis() {
      return SE.State.getAnalysis(SE.state.selection.analysisKey || SE.state.selectedAnalysisKey);
    },

    requireAnalysis() {
      const analysis = this.currentAnalysis();
      if (!analysis) SE.ui.Dialogs.showMessage('Analysis required', 'Create a new analysis or import an XLSX workbook first.');
      return analysis;
    },

    select(selection) {
      this.captureWorkspaceDraft();
      if (selection.type === 'analysis') SE.State.selectAnalysis(selection.key);
      else SE.State.setSelection(selection);
      this.renderAll();
    },

    selectRecord(type, key, analysisKey) {
      this.select({ type, key, analysisKey: analysisKey || SE.state.selectedAnalysisKey });
    },

    persist() {
      this.storage.saveCommitted().catch(() => undefined);
    },

    commit(analysisKey, operation, mutator, historyEntry, options) {
      this.captureWorkspaceDraft();
      try {
        const result = SE.Transactions.transact(analysisKey, operation, mutator, historyEntry);
        if (options && options.clearDraftForm) this.clearWorkspaceDraftForm(options.clearDraftForm);
        this.renderAll();
        this.persist();
        return result === undefined ? true : result;
      } catch (error) {
        SE.ui.Dialogs.showError(error);
        return false;
      }
    },

    commitDatabase(operation, mutator) {
      this.captureWorkspaceDraft();
      try {
        const result = SE.Transactions.transactDatabase(operation, mutator);
        this.renderAll();
        this.persist();
        return result === undefined ? true : result;
      } catch (error) {
        SE.ui.Dialogs.showError(error);
        return false;
      }
    },

    draftKey(selection, analysis) {
      const base = `${selection.analysisKey || ''}:${selection.type}:${selection.key || ''}`;
      const configurationSensitive = ['allFmea', 'equipmentRecord', 'failureModeRecord', 'fmesList', 'fmesRecord'].includes(selection.type);
      return configurationSensitive && analysis ? `${base}:${analysis.workingConfigurationKey}` : base;
    },

    captureWorkspaceDraft() {
      const content = document.getElementById('workspace-content');
      const analysis = this.currentAnalysis();
      if (!content || !analysis) return;
      const forms = Array.from(content.querySelectorAll('form'));
      if (!forms.length) return;
      const key = this.draftKey(SE.state.selection, analysis);
      SE.state.ui.workspaceDrafts[key] = forms.map((form) => Array.from(form.elements).filter((control) => control.name).map((control) => ({
        name: control.name, type: control.type, value: control.value, checked: control.checked,
        selected: control.multiple ? Array.from(control.selectedOptions).map((option) => option.value) : null
      })));
    },

    restoreWorkspaceDraft() {
      const analysis = this.currentAnalysis();
      if (!analysis) return;
      const key = this.draftKey(SE.state.selection, analysis);
      const draft = SE.state.ui.workspaceDrafts[key];
      if (!draft) return;
      const forms = Array.from(document.getElementById('workspace-content').querySelectorAll('form'));
      draft.forEach((controls, formIndex) => {
        const form = forms[formIndex];
        if (!form) return;
        controls.forEach((saved) => {
          const control = form.elements.namedItem(saved.name);
          if (!control) return;
          if (saved.type === 'checkbox') control.checked = saved.checked;
          else if (saved.selected) Array.from(control.options).forEach((option) => { option.selected = saved.selected.includes(option.value); });
          else control.value = saved.value;
        });
      });
    },

    clearWorkspaceDraftForm(form) {
      const analysis = this.currentAnalysis();
      if (!analysis) return;
      const key = this.draftKey(SE.state.selection, analysis);
      const draft = SE.state.ui.workspaceDrafts[key];
      if (!draft) return;
      const forms = Array.from(document.getElementById('workspace-content').querySelectorAll('form'));
      const index = forms.indexOf(form);
      if (index >= 0) draft[index] = null;
      if (draft.every((entry) => !entry || !entry.length)) delete SE.state.ui.workspaceDrafts[key];
    },

    renderAll() {
      if (this.explorer) this.explorer.render();
      this.renderConfigurationSelector();
      this.renderWorkspace();
      this.renderStatus();
    },

    renderConfigurationSelector() {
      const selector = document.getElementById('working-configuration');
      const analysis = this.currentAnalysis();
      selector.innerHTML = analysis ? analysis.configurations.filter((configuration) => configuration.status === 'active').map((configuration) => `<option value="${configuration.key}">${SE.util.escapeHtml(configuration.id)}</option>`).join('') : '';
      selector.disabled = !analysis;
      if (analysis) selector.value = analysis.workingConfigurationKey;
    },

    renderStatus() {
      const persistence = SE.state.persistence;
      const status = document.getElementById('persistence-status');
      status.textContent = persistence.status;
      status.dataset.dirty = String(persistence.dirty);
      const analysis = this.currentAnalysis();
      const working = analysis ? SE.State.getWorkingConfiguration(analysis) : null;
      document.getElementById('selection-status').textContent = analysis ? `${analysis.id} • Rev ${analysis.revision} • ${working ? working.id : 'No configuration'}` : 'No analysis selected';
      const integrity = SE.state.database ? SE.services.Integrity.checkDatabase(SE.state.database) : { valid: false, errors: ['No database'] };
      document.getElementById('integrity-status').textContent = integrity.valid ? 'Integrity: PASS • Offline • Local data' : `Integrity: FAIL • ${integrity.errors[0]}`;
    },

    setWorkspace(title, subtitle, actions, html) {
      document.getElementById('workspace-title').textContent = title;
      document.getElementById('workspace-subtitle').textContent = subtitle || '';
      document.getElementById('context-actions').innerHTML = actions || '';
      document.getElementById('workspace-content').innerHTML = html;
    },

    renderWorkspace() {
      const analysis = this.currentAnalysis();
      const selection = SE.state.selection;
      const content = document.getElementById('workspace-content');
      if (!analysis) {
        this.setWorkspace('Safety Engineering', 'Create or open an analysis to begin.', '<button class="button primary" data-action="new-analysis">New Analysis</button><button class="button" data-action="import-xlsx">Import XLSX</button>', '<div class="empty-state"><h3>Offline FMEA / FMES workspace</h3><p>Create an analysis, open a local JSON database, or import a controlled XLSX workbook. No internet connection or local web server is required.</p></div>');
        return;
      }
      if (selection.type === 'analysis') this.renderAnalysisOverview(analysis);
      else if (selection.type === 'allFmea') {
        this.setWorkspace(`All FMEA Entries — ${analysis.id}`, 'All active failure modes in the selected working configuration.', '<button class="button" data-action="export-xlsx">Export XLSX</button>', '<div id="all-fmea-table"></div>');
        this.renderFmeaTable(content.querySelector('#all-fmea-table'), analysis, { type: 'analysis', configurationKey: analysis.workingConfigurationKey, configurationId: SE.State.getWorkingConfiguration(analysis).id, showInactive: SE.state.ui.fmeaShowInactive });
      } else if (selection.type === 'functionsList') this.renderRecordList(analysis, 'functions');
      else if (selection.type === 'equipmentList') this.renderRecordList(analysis, 'equipment');
      else if (selection.type === 'fmesList') {
        const configuration = SE.State.getWorkingConfiguration(analysis);
        this.setWorkspace(`FMES — ${analysis.id}`, `Active FMES applicable to ${configuration.id}.`, '<button class="button primary" data-action="new-fmes">New FMES</button><button class="button" data-action="export-xlsx">Export XLSX</button>', '<div class="notice">Automatic Lambda is an arithmetic sum of active contributors. Analysts remain responsible for engineering interpretation.</div><div id="fmes-list-table"></div>');
        this.renderFmesTable(content.querySelector('#fmes-list-table'), analysis, { configurationKey: configuration.key, configurationId: configuration.id, showInactive: false });
      } else if (selection.type === 'inactiveList') this.renderInactive(analysis);
      else if (selection.type === 'functionRecord') {
        const fn = analysis.functions.find((item) => item.key === selection.key);
        if (fn) {
          this.setWorkspace(`Function ${fn.id}`, fn.title, '<button class="button" data-action="new-function">New Top-Level Function</button>');
          SE.ui.FunctionEditor.render(content, this, analysis, fn);
        }
      } else if (selection.type === 'equipmentRecord') {
        const equipment = analysis.equipment.find((item) => item.key === selection.key);
        if (equipment) {
          this.setWorkspace(`Equipment ${equipment.id}`, equipment.title, '<button class="button" data-action="new-equipment">New Top-Level Equipment</button>');
          SE.ui.EquipmentEditor.render(content, this, analysis, equipment);
        }
      } else if (selection.type === 'failureModeRecord') {
        const failureMode = analysis.failureModes.find((item) => item.key === selection.key);
        if (failureMode) {
          this.setWorkspace(`Failure Mode ${failureMode.id}`, failureMode.title, '');
          SE.ui.FailureModeEditor.render(content, this, analysis, failureMode);
        }
      } else if (selection.type === 'fmesRecord') {
        const fmes = analysis.fmes.find((item) => item.key === selection.key);
        if (fmes) {
          this.setWorkspace(`FMES ${fmes.id}`, fmes.title, '<button class="button primary" data-action="new-fmes">New FMES</button>');
          SE.ui.FMESEditor.render(content, this, analysis, fmes);
        }
      }
      this.restoreWorkspaceDraft();
    },

    renderAnalysisOverview(analysis) {
      const fields = [
        { key: 'id', label: 'Analysis ID', required: true },
        { key: 'name', label: 'Analysis name', required: true },
        { key: 'revision', label: 'Revision', required: true },
        { key: 'lambdaUnit', label: 'Lambda unit', placeholder: 'failures per operating hour', help: 'No unit is assumed automatically.' },
        { key: 'description', label: 'Description', type: 'textarea', wide: true }
      ];
      const working = SE.State.getWorkingConfiguration(analysis);
      const html = `<form id="analysis-editor" class="editor-panel"><h3>Analysis Metadata</h3><div class="editor-grid">${SE.ui.Dialogs.renderFields(fields, analysis)}</div><div class="editor-actions"><button type="submit" class="button primary">Save Analysis</button><button type="button" class="button" data-action="history" data-record-type="analysis" data-key="${analysis.key}">Review History</button><button type="button" class="button" data-action="export-xlsx">Export XLSX</button></div></form><div class="editor-grid"><section class="editor-panel"><h3>Engineering Records</h3><table class="simple-table"><tbody><tr><th>Functions</th><td>${analysis.functions.length}</td></tr><tr><th>Equipment</th><td>${analysis.equipment.length}</td></tr><tr><th>Failure modes</th><td>${analysis.failureModes.length}</td></tr><tr><th>FMES</th><td>${analysis.fmes.length}</td></tr><tr><th>Custom parameters</th><td>${analysis.customParameters.length}</td></tr><tr><th>History entries</th><td>${analysis.history.length}</td></tr></tbody></table></section><section class="editor-panel"><h3>Configuration Context</h3><p>Working configuration: <strong>${SE.util.escapeHtml(working.id)}</strong></p><p>${analysis.configurations.length} configurations; configuration-specific effects and FMES are displayed one working configuration at a time.</p><button type="button" class="button" data-action="manage-configurations">Manage Configurations</button> <button type="button" class="button" data-action="manage-parameters">Manage Parameters</button></section></div>`;
      this.setWorkspace(`${analysis.id} — ${analysis.name}`, `Revision ${analysis.revision} • Independent engineering records and history`, '<button class="button primary" data-action="new-function">Add Function</button><button class="button primary" data-action="new-equipment">Add Equipment</button>', html);
      document.getElementById('analysis-editor').addEventListener('submit', (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const values = SE.ui.Dialogs.readValues(form, fields);
        this.commit(analysis.key, 'UpdateAnalysis', (draft) => SE.model.Analysis.update(draft, values), null, { clearDraftForm: form });
      });
    },

    renderRecordList(analysis, type) {
      const functions = type === 'functions';
      const records = analysis[type].slice().sort((a, b) => SE.util.compareIds(a.id, b.id));
      const recordType = functions ? 'functionRecord' : 'equipmentRecord';
      const rows = records.map((record) => {
        const parent = (functions ? analysis.functions : analysis.equipment).find((item) => item.key === record.parentKey);
        const attachments = functions ? SE.model.Relationships.equipmentForFunction(analysis, record.key, true).length : SE.model.Relationships.functionsForEquipment(analysis, record.key, true).length;
        return `<tr><td><button class="link-button" data-action="select-record" data-record-type="${recordType}" data-key="${record.key}">${SE.util.escapeHtml(record.id)}</button></td><td>${SE.util.escapeHtml(record.title)}</td><td>${SE.util.escapeHtml(parent ? parent.id : '—')}</td><td>${attachments}</td><td>${SE.ui.EditorCommon.statusBadge(record.status)}</td></tr>`;
      }).join('');
      this.setWorkspace(`${functions ? 'Functions' : 'Equipment'} List — ${analysis.id}`, 'Select an engineering ID to edit the record and its relationships.', `<button class="button primary" data-action="${functions ? 'new-function' : 'new-equipment'}">${functions ? 'Add Function' : 'Add Equipment'}</button>`, `<table class="simple-table"><thead><tr><th>ID</th><th>Title</th><th>Parent</th><th>Attachments</th><th>Status</th></tr></thead><tbody>${rows || `<tr><td colspan="5" class="empty-state">No ${type} records.</td></tr>`}</tbody></table>`);
    },

    renderInactive(analysis) {
      const records = [
        ...analysis.functions.map((record) => ({ record, type: 'function', selection: 'functionRecord' })),
        ...analysis.equipment.map((record) => ({ record, type: 'equipment', selection: 'equipmentRecord' })),
        ...analysis.failureModes.map((record) => ({ record, type: 'failureMode', selection: 'failureModeRecord' })),
        ...analysis.fmes.map((record) => ({ record, type: 'fmes', selection: 'fmesRecord' }))
      ].filter((entry) => entry.record.status === 'inactive');
      const rows = records.map(({ record, type, selection }) => `<tr><td>${SE.util.escapeHtml(type)}</td><td><button class="link-button" data-action="select-record" data-record-type="${selection}" data-key="${record.key}">${SE.util.escapeHtml(record.id)}</button></td><td>${SE.util.escapeHtml(record.title)}</td><td><button class="button" data-action="reactivate" data-record-type="${type}" data-key="${record.key}">Reactivate Selectively</button> <button class="button danger" data-action="delete-record" data-record-type="${type}" data-key="${record.key}">Delete Permanently</button></td></tr>`).join('');
      this.setWorkspace(`Inactive Records — ${analysis.id}`, 'Right-click items to restore or delete them. Right-click the tree title to empty all inactive records. Audit history and ID sequences are retained after permanent deletion.', '<button class="button danger" data-action="empty-inactive">Empty Inactive Records</button>', `<table class="simple-table"><thead><tr><th>Type</th><th>ID</th><th>Title</th><th>Controlled action</th></tr></thead><tbody>${rows || '<tr><td colspan="4" class="empty-state">No inactive records.</td></tr>'}</tbody></table>`);
    },

    renderFmeaTable(container, analysis, context) {
      return new SE.ui.FmeaTable(container, {
        analysis,
        onEdit: (key) => this.selectRecord('failureModeRecord', key, analysis.key),
        onSelect: (key) => this.selectRecord('failureModeRecord', key, analysis.key),
        onColumnVisibility: (key, visible) => this.setColumnVisibility(analysis, 'fmea', key, visible),
        onColumnWidth: (key, width) => this.setColumnWidth(analysis, 'fmea', key, width)
      }).render(context);
    },

    renderFmesTable(container, analysis, context) {
      return new SE.ui.FmesTable(container, {
        analysis,
        onEdit: (key) => this.selectRecord('fmesRecord', key, analysis.key),
        onSelect: (key) => this.selectRecord('fmesRecord', key, analysis.key),
        onColumnVisibility: (key, visible) => this.setColumnVisibility(analysis, 'fmes', key, visible),
        onColumnWidth: (key, width) => this.setColumnWidth(analysis, 'fmes', key, width)
      }).render(context);
    },

    setColumnVisibility(analysis, table, key, visible) {
      this.commit(analysis.key, 'ColumnVisibility', (draft) => {
        draft.columnVisibility[table] = draft.columnVisibility[table] || {};
        const previousValue = draft.columnVisibility[table][key] !== false;
        draft.columnVisibility[table][key] = visible;
        SE.services.History.record(draft, { recordType: 'ColumnDisplay', recordKey: `${table}:${key}`, recordId: key, operation: 'Modification', previousValue, newValue: visible });
      });
    },

    setColumnWidth(analysis, table, key, width) {
      this.commit(analysis.key, 'ColumnWidth', (draft) => {
        draft.columnWidths[table] = draft.columnWidths[table] || {};
        draft.columnWidths[table][key] = width;
      });
    },

    handleTreeAction(action, node) {
      const analysis = SE.State.getAnalysis(node.analysisKey);
      if (!analysis) return false;
      if (action === 'new-function') return SE.ui.FunctionEditor.createDialog(this, analysis);
      if (action === 'new-subfunction') return SE.ui.FunctionEditor.addSubfunctionDialog(this, analysis, node.key);
      if (action === 'new-equipment') return SE.ui.EquipmentEditor.createDialog(this, analysis);
      if (action === 'new-subequipment') return SE.ui.EquipmentEditor.addSubEquipmentDialog(this, analysis, node.key);
      if (action === 'new-failure-mode') return SE.ui.FailureModeEditor.createDialog(this, analysis, node.ownerKey || node.key);
      if (action === 'new-fmes') return SE.ui.FMESEditor.createDialog(this, analysis);
      if (action === 'inactivate-failure-mode-group') return this.confirmInactivateFailureModeGroup(analysis, node.ownerKey);
      if (action === 'inactivate') return SE.ui.EditorCommon.inactivate(this, analysis, node.recordType, node.key);
      if (action === 'reactivate') return SE.ui.EditorCommon.reactivate(this, analysis, node.recordType, node.key);
      if (action === 'delete-record') return this.confirmPermanentDelete(analysis, node);
      if (action === 'empty-inactive') return this.confirmEmptyInactive(analysis);
      if (action === 'inactivate-analysis') return this.setAnalysisStatus(analysis, 'inactive');
      if (action === 'reactivate-analysis') return this.setAnalysisStatus(analysis, 'active');
      if (action === 'delete-analysis') return this.deleteAnalysis(analysis);
      return false;
    },

    handleTreeDrop(drag, target) {
      const analysis = SE.State.getAnalysis(drag.analysisKey);
      if (!analysis) return false;
      if (drag.recordType === 'function') {
        const parentKey = target.recordType === 'functionsList' ? null : target.key;
        return this.commit(analysis.key, 'MoveFunctionFromTree', (draft) => SE.model.Functions.update(draft, drag.key, { parentKey }));
      }
      if (drag.recordType === 'equipment') {
        const parentKey = target.recordType === 'equipmentList' ? null : target.key;
        return this.commit(analysis.key, 'MoveEquipmentFromTree', (draft) => SE.model.Equipment.update(draft, drag.key, { parentKey }));
      }
      if (drag.recordType === 'failureMode') {
        const equipmentKey = target.recordType === 'equipment' ? target.key : target.ownerKey;
        return this.commit(analysis.key, 'MoveFailureModeFromTree', (draft) => SE.model.FailureModes.update(draft, drag.key, { equipmentKey }));
      }
      return false;
    },

    async confirmInactivateFailureModeGroup(analysis, equipmentKey) {
      const records = analysis.failureModes.filter((failureMode) => failureMode.equipmentKey === equipmentKey && failureMode.status === 'active');
      if (!records.length) {
        SE.ui.Dialogs.showMessage('Inactivate Failure Modes', 'No active failure mode is owned by this equipment.');
        return false;
      }
      const message = `<p>Inactivate all active failure modes owned by this equipment and their relevant relationships?</p><ul>${records.map((record) => `<li>${SE.util.escapeHtml(record.id)} — ${SE.util.escapeHtml(record.title)}</li>`).join('')}</ul>`;
      if (!await SE.ui.Dialogs.confirm({ title: 'Inactivate Failure Modes', message, danger: true, confirmLabel: 'Inactivate All' })) return false;
      return this.commit(analysis.key, 'InactivateFailureModeGroup', (draft) => {
        records.forEach((record) => SE.services.Lifecycle.inactivate(draft, 'failureMode', record.key));
        return records.length;
      });
    },

    deletionMessage(plan, title) {
      const counts = Object.entries(plan.counts).map(([collection, count]) => `${collection}: ${count}`).join(', ');
      return `<p><strong>${SE.util.escapeHtml(title)}</strong></p><p>This permanent deletion cannot be undone. Owned effects, relationships, and custom values included in the plan will also be removed. Audit history and ID sequences are retained.</p><p>${SE.util.escapeHtml(counts)}</p><ul>${plan.records.slice(0, 12).map((entry) => `<li>${SE.util.escapeHtml(entry.collection)} — ${SE.util.escapeHtml(entry.recordId)} (${SE.util.escapeHtml(entry.status)})</li>`).join('')}</ul>${plan.total > 12 ? `<p>… ${plan.total - 12} more records.</p>` : ''}`;
    },

    clearDeletedWorkspace(analysisKey, records, entireAnalysis) {
      const prefix = `${analysisKey}:`;
      const removed = (key) => key.startsWith(prefix) && (entireAnalysis || records.some((entry) => key.includes(`:${entry.recordKey}`)));
      Object.keys(SE.state.ui.workspaceDrafts).forEach((key) => { if (removed(key)) delete SE.state.ui.workspaceDrafts[key]; });
      Array.from(SE.state.ui.expanded).forEach((key) => { if (removed(key)) SE.state.ui.expanded.delete(key); });
    },

    async confirmPermanentDelete(analysis, node) {
      let plan;
      try { plan = SE.services.PermanentDeletion.planDeletion(analysis, node.recordType, node.key); } catch (error) { SE.ui.Dialogs.showError(error); return false; }
      if (!plan.total) {
        SE.ui.Dialogs.showMessage('Permanent deletion', 'No inactive record is available to delete.');
        return false;
      }
      if (plan.blockers.length) {
        SE.ui.Dialogs.showError(new Error(`Permanent deletion is blocked by active references:\n${plan.blockers.join('\n')}`));
        return false;
      }
      const root = plan.records.find((entry) => entry.recordKey === node.key);
      if (!await SE.ui.Dialogs.confirm({ title: 'Confirm permanent deletion', message: this.deletionMessage(plan, `Delete ${root ? root.recordId : node.key} permanently?`), danger: true, confirmLabel: 'Delete Permanently' })) return false;
      const result = this.commit(analysis.key, 'PermanentDeletion', (draft) => SE.services.PermanentDeletion.deleteRecord(draft, node.recordType, node.key));
      if (result && result.changed !== false) {
        this.clearDeletedWorkspace(analysis.key, plan.records, false);
        SE.State.setSelection({ type: 'inactiveList', key: 'inactive-records', analysisKey: analysis.key });
        this.renderAll();
      }
      return result;
    },

    async confirmEmptyInactive(analysis) {
      const plan = SE.services.PermanentDeletion.planEmpty(analysis);
      if (!plan.total) {
        SE.ui.Dialogs.showMessage('Empty Inactive Records', 'There are no inactive records to delete.');
        return false;
      }
      if (plan.blockers.length) {
        SE.ui.Dialogs.showError(new Error(`Empty Inactive Records is blocked by active references:\n${plan.blockers.join('\n')}`));
        return false;
      }
      if (!await SE.ui.Dialogs.confirm({ title: 'Empty Inactive Records', message: this.deletionMessage(plan, `Permanently delete all ${plan.total} planned records and dependents?`), danger: true, confirmLabel: 'Empty Permanently' })) return false;
      const result = this.commit(analysis.key, 'EmptyInactiveRecords', (draft) => SE.services.PermanentDeletion.emptyInactive(draft));
      if (result && result.changed !== false) {
        this.clearDeletedWorkspace(analysis.key, plan.records, false);
        SE.State.setSelection({ type: 'inactiveList', key: 'inactive-records', analysisKey: analysis.key });
        this.renderAll();
      }
      return result;
    },

    async setAnalysisStatus(analysis, status) {
      const inactive = status === 'inactive';
      if (!await SE.ui.Dialogs.confirm({ title: inactive ? 'Inactivate Analysis' : 'Restore Analysis', message: `${inactive ? 'Inactivate' : 'Restore'} analysis ${SE.util.escapeHtml(analysis.id)}? This changes the analysis status only; engineering records are not cascaded.`, danger: inactive, confirmLabel: inactive ? 'Inactivate Analysis' : 'Restore Analysis' })) return false;
      return this.commitDatabase('AnalysisStatus', (database) => {
        const draft = database.analyses.find((item) => item.key === analysis.key);
        if (!draft) throw new Error('Analysis not found.');
        const previousValue = draft.status;
        draft.status = status;
        draft.modifiedAt = new Date().toISOString();
        SE.services.History.record(draft, { recordType: 'Analysis', recordKey: draft.key, recordId: draft.id, operation: inactive ? 'Inactivation' : 'Reactivation', previousValue, newValue: status });
        return draft;
      });
    },

    async deleteAnalysis(analysis) {
      if (!await SE.ui.Dialogs.confirm({ title: 'Delete Analysis Permanently', message: `Permanently delete analysis <strong>${SE.util.escapeHtml(analysis.id)}</strong> and all of its engineering records? This cannot be undone.`, danger: true, confirmLabel: 'Delete Analysis Permanently' })) return false;
      const result = this.commitDatabase('DeleteAnalysis', (database) => {
        const index = database.analyses.findIndex((item) => item.key === analysis.key);
        if (index < 0) throw new Error('Analysis not found.');
        database.analyses.splice(index, 1);
        return { changed: true, id: analysis.id };
      });
      if (result) {
        this.clearDeletedWorkspace(analysis.key, [], true);
        const remaining = SE.state.database.analyses;
        if (remaining.length) SE.State.selectAnalysis(remaining[0].key);
        else SE.State.setSelection({ type: 'welcome', key: null, analysisKey: null });
        this.renderAll();
      }
      return result;
    },

    handleAction(action, element) {
      if (action === 'new-analysis') return this.newAnalysis();
      if (action === 'import-xlsx') return this.importXlsx();
      const analysis = this.requireAnalysis();
      if (!analysis) return false;
      const key = element.dataset.key;
      if (action === 'export-xlsx') return this.exportXlsx();
      if (action === 'new-function') return SE.ui.FunctionEditor.createDialog(this, analysis);
      if (action === 'new-equipment') return SE.ui.EquipmentEditor.createDialog(this, analysis);
      if (action === 'new-failure-mode') return SE.ui.FailureModeEditor.createDialog(this, analysis, key);
      if (action === 'new-fmes') return SE.ui.FMESEditor.createDialog(this, analysis);
      if (action === 'add-subfunction') return SE.ui.FunctionEditor.addSubfunctionDialog(this, analysis, key);
      if (action === 'add-subequipment') return SE.ui.EquipmentEditor.addSubEquipmentDialog(this, analysis, key);
      if (action === 'select-record') return this.selectRecord(element.dataset.recordType, key, analysis.key);
      if (action === 'manage-parameters') return SE.ui.ParameterManager.open(this, analysis);
      if (action === 'manage-configurations') return SE.ui.ConfigurationManager.open(this, analysis);
      if (action === 'inactivate') return SE.ui.EditorCommon.inactivate(this, analysis, element.dataset.recordType, key);
      if (action === 'reactivate') return SE.ui.EditorCommon.reactivate(this, analysis, element.dataset.recordType, key);
      if (action === 'delete-record') return this.confirmPermanentDelete(analysis, { recordType: element.dataset.recordType, key, analysisKey: analysis.key });
      if (action === 'empty-inactive') return this.confirmEmptyInactive(analysis);
      if (action === 'history') {
        const type = element.dataset.recordType;
        const collection = { function: analysis.functions, equipment: analysis.equipment, failureMode: analysis.failureModes, fmes: analysis.fmes, analysis: [analysis] }[type];
        const record = collection && collection.find((item) => item.key === key);
        if (record) return SE.ui.EditorCommon.showHistory(analysis, key, record.id || record.name);
      }
      if (action === 'restore-override') {
        return SE.ui.Dialogs.confirm({ title: 'Restore automatic calculation', message: 'Restore the calculated Lambda as the applied value? The manual value and justification will be preserved in history.', confirmLabel: 'Restore Automatic' }).then((confirmed) => confirmed ? this.commit(analysis.key, 'RestoreAutomaticCalculation', (draft) => SE.model.FMES.restoreAutomatic(draft, key)) : false);
      }
      return false;
    },

    newAnalysis() {
      const fields = [
        { key: 'id', label: 'Analysis ID', required: true, placeholder: 'A-001' },
        { key: 'name', label: 'Analysis name', required: true },
        { key: 'revision', label: 'Revision', required: true, value: 'A' },
        { key: 'lambdaUnit', label: 'Lambda unit', placeholder: 'failures per operating hour', help: 'Optional; no unit is assumed automatically.' },
        { key: 'description', label: 'Description', type: 'textarea', wide: true }
      ];
      SE.ui.Dialogs.open({
        title: 'New Analysis', fields, submitLabel: 'Create Analysis',
        onSubmit: (values) => {
          const key = this.commitDatabase('NewAnalysis', (database) => {
            const analysis = SE.model.Analysis.create(values);
            SE.model.Analysis.assertUniqueId(database, analysis, null);
            database.analyses.push(analysis);
            return analysis.key;
          });
          if (!key) return false;
          SE.State.selectAnalysis(key);
          this.explorer.expandAnalysis(key);
          this.renderAll();
          return true;
        }
      });
    },

    async openDatabase() {
      if (SE.state.persistence.dirty && !await SE.ui.Dialogs.confirm({ title: 'Open another database', message: 'The current database has unsaved changes. Opening another database will replace the in-memory workspace. Save first or cancel.', danger: true, confirmLabel: 'Open Anyway' })) return;
      try {
        const database = await this.storage.open();
        if (database) {
          SE.state.ui.workspaceDrafts = {};
          if (database.analyses.length) this.explorer.expandAnalysis(database.analyses[0].key);
          this.renderAll();
        }
      } catch (error) { SE.ui.Dialogs.showError(error); }
    },

    async saveDatabase() {
      try { await this.storage.save(); this.renderStatus(); } catch (error) { SE.ui.Dialogs.showError(error); }
    },

    async exportXlsx() {
      const analysis = this.requireAnalysis();
      if (!analysis) return false;
      try {
        const result = await SE.storage.ExcelExport.exportAnalysis(analysis);
        SE.State.setPersistence({ status: `XLSX export ${result.filename} requested.` });
        this.renderStatus();
        return true;
      } catch (error) { SE.ui.Dialogs.showError(error); return false; }
    },

    async importXlsx() {
      const file = await SE.ui.Dialogs.chooseFile('.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      if (!file) return false;
      try {
        const imported = await SE.storage.ExcelImport.importFile(file);
        const plan = SE.storage.ConflictManager.planImport(SE.state.database, imported);
        if (!plan.existing) return this.applyImport(imported, 'acceptImported');
        if (!plan.changed) {
          SE.ui.Dialogs.showMessage('XLSX Import', `No engineering difference was found between ${SE.util.escapeHtml(imported.id)} and the local analysis. No data was changed.`);
          return false;
        }
        if (plan.canMerge) {
          const applied = this.applyImport(imported, 'mergeConfigurations');
          if (applied) SE.ui.Dialogs.showMessage('Configurations added', `Added ${SE.util.escapeHtml(plan.newConfigurations.map((configuration) => configuration.id).join(', '))}. The common engineering data and existing configurations were verified unchanged and were not replaced.`);
          return applied;
        }
        return this.showImportConflict(imported, plan.existing, plan);
      } catch (error) { SE.ui.Dialogs.showError(error); return false; }
    },

    applyImport(imported, choice) {
      const result = this.commitDatabase('XLSXImport', (database) => SE.storage.ConflictManager.applyToDraft(database, imported, choice));
      if (!result || !result.changed) return false;
      if (choice === 'acceptImported') {
        Object.keys(SE.state.ui.workspaceDrafts).forEach((key) => { if (key.startsWith(`${result.analysis.key}:`)) delete SE.state.ui.workspaceDrafts[key]; });
      }
      SE.State.selectAnalysis(result.analysis.key);
      this.explorer.expandAnalysis(result.analysis.key);
      this.renderAll();
      SE.ui.Dialogs.close();
      return true;
    },

    differenceValue(value) {
      if (value === null || value === undefined || value === '') return '(empty)';
      return typeof value === 'object' ? JSON.stringify(value) : String(value);
    },

    differenceListHtml(differences) {
      if (!differences.length) return '<div class="notice">No engineering differences found.</div>';
      return `<div class="difference-list">${differences.map((difference) => {
        const location = difference.source ? `<div class="form-help">Excel cell ${SE.util.escapeHtml(difference.source.sheet)}!${SE.util.escapeHtml(difference.source.cell)} — ${SE.util.escapeHtml(difference.source.header || difference.label)}</div>` : '';
        return `<div class="difference-item"><strong>${SE.util.escapeHtml(difference.recordType)} / ${SE.util.escapeHtml(difference.recordId)} / ${SE.util.escapeHtml(difference.label)}</strong>${location}<div class="editor-grid"><div><span class="form-label">Database contains</span><pre>${SE.util.escapeHtml(this.differenceValue(difference.localValue))}</pre></div><div><span class="form-label">Excel contains</span><pre>${SE.util.escapeHtml(this.differenceValue(difference.importedValue))}</pre></div></div></div>`;
      }).join('')}</div>`;
    },

    showImportConflict(imported, existing, currentPlan) {
      const plan = currentPlan || SE.storage.ConflictManager.planImport(SE.state.database, imported);
      const preview = plan.differences.slice(0, 5);
      const remaining = plan.differences.length - preview.length;
      const html = `<div class="notice warning"><strong>Import differences:</strong> ${plan.differences.length} engineering change${plan.differences.length === 1 ? '' : 's'} detected between Excel and local analysis ${SE.util.escapeHtml(existing.id)}. No local data will be overwritten without an explicit choice.</div>${this.differenceListHtml(preview)}${remaining > 0 ? `<p>${remaining} additional difference${remaining === 1 ? '' : 's'} available in Review Differences.</p>` : ''}<div class="editor-actions"><button class="button" data-import-choice="keepLocal">Keep Local</button><button class="button danger" data-import-choice="acceptImported">Accept Imported</button><button class="button" data-import-choice="review">Review Differences</button><button class="button primary" data-import-choice="importSeparate">Import as Separate Analysis</button></div>`;
      const dialog = SE.ui.Dialogs.openCustom({ title: 'XLSX Import Conflict', wide: true, html, onMount: (element) => this.bindImportChoices(element, imported, existing) });
      return dialog;
    },

    bindImportChoices(dialog, imported, existing) {
      dialog.querySelectorAll('[data-import-choice]').forEach((button) => button.addEventListener('click', () => {
        const choice = button.dataset.importChoice;
        if (choice === 'keepLocal') { dialog.close(); return; }
        if (choice === 'review') { this.showImportDifferences(imported, existing); return; }
        this.applyImport(imported, choice);
      }));
    },

    showImportDifferences(imported, existing) {
      const differences = SE.storage.ConflictManager.differences(existing, imported);
      const html = `<p>${differences.length} difference${differences.length === 1 ? '' : 's'} found. Cell addresses refer to the imported workbook; values are shown beside the current local database content.</p>${this.differenceListHtml(differences)}<div class="dialog-footer"><button class="button" data-import-choice="keepLocal">Keep Local</button><button class="button danger" data-import-choice="acceptImported">Accept Imported</button><button class="button primary" data-import-choice="importSeparate">Import as Separate Analysis</button></div>`;
      SE.ui.Dialogs.openCustom({ title: 'Review Import Differences', wide: true, html, onMount: (dialog) => this.bindImportChoices(dialog, imported, existing) });
    },

    changeConfiguration(configurationKey) {
      const analysis = this.requireAnalysis();
      if (analysis) this.commit(analysis.key, 'SelectWorkingConfiguration', (draft) => SE.model.Configuration.selectWorking(draft, configurationKey));
    }
  };

  SE.App = App;
  document.addEventListener('DOMContentLoaded', () => App.init());
})(typeof window !== 'undefined' ? window : globalThis);
