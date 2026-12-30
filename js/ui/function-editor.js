(function (global) {
  'use strict';
  const SE = global.SE = global.SE || {};
  SE.ui = SE.ui || {};

  function createDialog(app, analysis) {
    const custom = SE.ui.Dialogs.customFields(analysis, 'function', 'function', null, null);
    const fields = [
      { key: 'id', label: 'Function ID', required: true, placeholder: 'EF-001' },
      { key: 'title', label: 'Title', required: true },
      { key: 'description', label: 'Description', type: 'textarea', wide: true },
      ...custom
    ];
    SE.ui.Dialogs.open({
      title: 'New Top-Level Function', fields, submitLabel: 'Create Function',
      onSubmit: (values) => {
        const fn = app.commit(analysis.key, 'CreateFunction', (draft) => SE.model.Functions.create(draft, { ...values, customValues: SE.ui.Dialogs.customValues(custom, values) }));
        if (!fn) return false;
        app.selectRecord('functionRecord', fn.key, analysis.key);
        return true;
      }
    });
  }

  function addSubfunctionDialog(app, analysis, parentKey) {
    const parent = analysis.functions.find((fn) => fn.key === parentKey);
    if (!parent) return;
    const custom = SE.ui.Dialogs.customFields(analysis, 'function', 'function', null, null);
    const fields = [
      { key: 'parent', label: 'Parent function (read-only)', type: 'static', value: `${parent.id} — ${parent.title}` },
      { key: 'suffix', label: 'Child identifier suffix', required: true, placeholder: '02', help: `Generated ID: ${parent.id}.<suffix>` },
      { key: 'title', label: 'Title', required: true },
      { key: 'description', label: 'Description', type: 'textarea', wide: true },
      ...custom
    ];
    const dialog = SE.ui.Dialogs.open({
      title: 'New Subfunction', fields, submitLabel: 'Create Subfunction',
      intro: `<span data-generated-id>Generated ID: ${SE.util.escapeHtml(parent.id)}.&lt;suffix&gt;</span>`,
      onSubmit: (values) => {
        const fn = app.commit(analysis.key, 'CreateSubfunction', (draft) => SE.model.Functions.createSubfunction(draft, parentKey, values.suffix, { title: values.title, description: values.description, customValues: SE.ui.Dialogs.customValues(custom, values) }));
        if (!fn) return false;
        app.selectRecord('functionRecord', fn.key, analysis.key);
        return true;
      }
    });
    const suffix = dialog.querySelector('[name="suffix"]');
    suffix.addEventListener('input', () => { dialog.querySelector('[data-generated-id]').textContent = `Generated ID: ${parent.id}.${suffix.value || '<suffix>'}`; });
  }

  function render(container, app, analysis, fn) {
    const descendantKeys = SE.services.Hierarchy.descendantKeys(analysis.functions, fn.key, true);
    const parentOptions = SE.ui.EditorCommon.withBlank(SE.ui.EditorCommon.recordOptions(analysis.functions.filter((item) => !descendantKeys.includes(item.key)), true), '— Top-level function —');
    const attachedEquipment = SE.model.Relationships.equipmentForFunction(analysis, fn.key);
    const custom = SE.ui.Dialogs.customFields(analysis, 'function', 'function', fn.key, null);
    const fields = [
      { key: 'id', label: 'Function ID', required: true },
      { key: 'title', label: 'Title', required: true },
      { key: 'parentKey', label: 'Parent function', type: 'select', options: parentOptions },
      { key: 'description', label: 'Description', type: 'textarea', wide: true },
      ...custom
    ];
    const availableEquipment = analysis.equipment.filter((item) => item.status === 'active' && !attachedEquipment.some((attached) => attached.key === item.key));
    const values = { ...fn, parentKey: fn.parentKey || '' };
    const children = SE.services.Hierarchy.children(analysis.functions, fn.key, true);
    const association = SE.ui.EditorCommon.associationPanel({ title: 'Attached Equipment', records: attachedEquipment, available: availableEquipment, recordType: 'equipmentRecord', recordLabel: 'equipment', selectId: 'function-equipment-select', addId: 'function-equipment-add', addLabel: 'Add Equipment Association', emptyText: 'No equipment is associated with this function.' });
    container.innerHTML = `<form id="function-editor" class="editor-panel"><h3>Function ${SE.util.escapeHtml(fn.id)} ${SE.ui.EditorCommon.statusBadge(fn.status)}</h3><div class="editor-grid">${SE.ui.Dialogs.renderFields(fields, values)}</div><div class="editor-actions"><button type="submit" class="button primary">Save Function</button>${fn.status === 'active' ? `<button type="button" class="button" data-action="add-subfunction" data-key="${fn.key}">Add Subfunction</button><button type="button" class="button danger" data-action="inactivate" data-record-type="function" data-key="${fn.key}">Inactivate</button>` : `<button type="button" class="button" data-action="reactivate" data-record-type="function" data-key="${fn.key}">Reactivate Selectively</button>`}<button type="button" class="button" data-action="history" data-record-type="function" data-key="${fn.key}">Review History</button></div></form><div class="record-references editor-panel">${association}${SE.ui.EditorCommon.referenceHtml('Subfunctions', children, 'functionRecord')}</div>`;
    container.querySelector('#function-editor').addEventListener('submit', (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const formValues = SE.ui.Dialogs.readValues(form, fields);
      app.commit(analysis.key, 'UpdateFunction', (draft) => SE.model.Functions.update(draft, fn.key, { ...formValues, customValues: SE.ui.Dialogs.customValues(custom, formValues) }), null, { clearDraftForm: form });
    });
    SE.ui.EditorCommon.bindAssociationControls(container, {
      selectId: 'function-equipment-select', addId: 'function-equipment-add', recordLabel: 'equipment',
      onAdd: (equipmentKey) => app.commit(analysis.key, 'AttachEquipmentToFunction', (draft) => SE.model.Relationships.attachFunctionEquipment(draft, fn.key, equipmentKey)),
      onRemove: (equipmentKey) => app.commit(analysis.key, 'RemoveEquipmentFromFunction', (draft) => SE.model.Relationships.detachFunctionEquipment(draft, fn.key, equipmentKey))
    });
  }

  SE.ui.FunctionEditor = { createDialog, addSubfunctionDialog, render };
})(typeof window !== 'undefined' ? window : globalThis);
