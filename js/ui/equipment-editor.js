(function (global) {
  'use strict';
  const SE = global.SE = global.SE || {};
  SE.ui = SE.ui || {};

  function createDialog(app, analysis) {
    const custom = SE.ui.Dialogs.customFields(analysis, 'equipment', 'equipment', null, null);
    const fields = [
      { key: 'id', label: 'Equipment ID', required: true, placeholder: 'EQ-001' },
      { key: 'title', label: 'Title', required: true },
      { key: 'description', label: 'Description', type: 'textarea', wide: true },
      ...custom
    ];
    SE.ui.Dialogs.open({
      title: 'New Top-Level Equipment', fields, submitLabel: 'Create Equipment',
      onSubmit: (values) => {
        const equipment = app.commit(analysis.key, 'CreateEquipment', (draft) => SE.model.Equipment.create(draft, { ...values, customValues: SE.ui.Dialogs.customValues(custom, values) }));
        if (!equipment) return false;
        app.selectRecord('equipmentRecord', equipment.key, analysis.key);
        return true;
      }
    });
  }

  function addSubEquipmentDialog(app, analysis, parentKey) {
    const parent = analysis.equipment.find((item) => item.key === parentKey);
    if (!parent) return;
    const custom = SE.ui.Dialogs.customFields(analysis, 'equipment', 'equipment', null, null);
    const fields = [
      { key: 'parent', label: 'Parent equipment (read-only)', type: 'static', value: `${parent.id} — ${parent.title}` },
      { key: 'suffix', label: 'Child identifier suffix', required: true, placeholder: '03', help: `Generated ID: ${parent.id}.<suffix>` },
      { key: 'title', label: 'Title', required: true },
      { key: 'description', label: 'Description', type: 'textarea', wide: true },
      ...custom
    ];
    const dialog = SE.ui.Dialogs.open({
      title: 'New Sub-equipment', fields, submitLabel: 'Create Sub-equipment',
      intro: `<span data-generated-id>Generated ID: ${SE.util.escapeHtml(parent.id)}.&lt;suffix&gt;</span>`,
      onSubmit: (values) => {
        const equipment = app.commit(analysis.key, 'CreateSubEquipment', (draft) => SE.model.Equipment.createSubEquipment(draft, parentKey, values.suffix, { title: values.title, description: values.description, customValues: SE.ui.Dialogs.customValues(custom, values) }));
        if (!equipment) return false;
        app.selectRecord('equipmentRecord', equipment.key, analysis.key);
        return true;
      }
    });
    const suffix = dialog.querySelector('[name="suffix"]');
    suffix.addEventListener('input', () => { dialog.querySelector('[data-generated-id]').textContent = `Generated ID: ${parent.id}.${suffix.value || '<suffix>'}`; });
  }

  function render(container, app, analysis, equipment) {
    const descendantKeys = SE.services.Hierarchy.descendantKeys(analysis.equipment, equipment.key, true);
    const parentOptions = SE.ui.EditorCommon.withBlank(SE.ui.EditorCommon.recordOptions(analysis.equipment.filter((item) => !descendantKeys.includes(item.key)), true), '— Top-level equipment —');
    const attachedFunctions = SE.model.Relationships.functionsForEquipment(analysis, equipment.key);
    const custom = SE.ui.Dialogs.customFields(analysis, 'equipment', 'equipment', equipment.key, null);
    const fields = [
      { key: 'id', label: 'Equipment ID', required: true },
      { key: 'title', label: 'Title', required: true },
      { key: 'parentKey', label: 'Parent equipment', type: 'select', options: parentOptions },
      { key: 'description', label: 'Description', type: 'textarea', wide: true },
      ...custom
    ];
    const availableFunctions = analysis.functions.filter((item) => item.status === 'active' && !attachedFunctions.some((attached) => attached.key === item.key));
    const values = { ...equipment, parentKey: equipment.parentKey || '' };
    const children = SE.services.Hierarchy.children(analysis.equipment, equipment.key, true);
    const association = SE.ui.EditorCommon.associationPanel({ title: 'Attached Functions', records: attachedFunctions, available: availableFunctions, recordType: 'functionRecord', recordLabel: 'function', selectId: 'equipment-function-select', addId: 'equipment-function-add', addLabel: 'Add Function Association', emptyText: 'No function is associated with this equipment.' });
    container.innerHTML = `<form id="equipment-editor" class="editor-panel"><h3>Equipment ${SE.util.escapeHtml(equipment.id)} ${SE.ui.EditorCommon.statusBadge(equipment.status)}</h3><div class="editor-grid">${SE.ui.Dialogs.renderFields(fields, values)}</div><div class="editor-actions"><button type="submit" class="button primary">Save Equipment</button>${equipment.status === 'active' ? `<button type="button" class="button" data-action="add-subequipment" data-key="${equipment.key}">Add Sub-equipment</button><button type="button" class="button" data-action="new-failure-mode" data-key="${equipment.key}">Add Failure Mode</button><button type="button" class="button danger" data-action="inactivate" data-record-type="equipment" data-key="${equipment.key}">Inactivate</button>` : `<button type="button" class="button" data-action="reactivate" data-record-type="equipment" data-key="${equipment.key}">Reactivate Selectively</button>`}<button type="button" class="button" data-action="history" data-record-type="equipment" data-key="${equipment.key}">Review History</button></div></form><div class="record-references editor-panel">${association}${SE.ui.EditorCommon.referenceHtml('Sub-equipment', children, 'equipmentRecord')}</div><div class="table-section"><h3>Equipment FMEA — Working Configuration</h3><label><input id="include-subequipment" type="checkbox"${SE.state.ui.fmeaIncludeSubEquipment ? ' checked' : ''}> Include sub-equipment</label><div id="equipment-fmea-table"></div></div>`;
    container.querySelector('#equipment-editor').addEventListener('submit', (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const formValues = SE.ui.Dialogs.readValues(form, fields);
      app.commit(analysis.key, 'UpdateEquipment', (draft) => SE.model.Equipment.update(draft, equipment.key, { ...formValues, customValues: SE.ui.Dialogs.customValues(custom, formValues) }), null, { clearDraftForm: form });
    });
    SE.ui.EditorCommon.bindAssociationControls(container, {
      selectId: 'equipment-function-select', addId: 'equipment-function-add', recordLabel: 'function',
      onAdd: (functionKey) => app.commit(analysis.key, 'AttachFunctionToEquipment', (draft) => SE.model.Relationships.attachFunctionEquipment(draft, functionKey, equipment.key)),
      onRemove: (functionKey) => app.commit(analysis.key, 'RemoveFunctionFromEquipment', (draft) => SE.model.Relationships.detachFunctionEquipment(draft, functionKey, equipment.key))
    });
    const include = container.querySelector('#include-subequipment');
    include.addEventListener('change', () => {
      SE.state.ui.fmeaIncludeSubEquipment = include.checked;
      app.renderFmeaTable(container.querySelector('#equipment-fmea-table'), analysis, { type: 'equipment', equipmentKey: equipment.key, includeSubEquipment: include.checked, configurationKey: analysis.workingConfigurationKey, configurationId: SE.State.getWorkingConfiguration(analysis).id });
    });
    app.renderFmeaTable(container.querySelector('#equipment-fmea-table'), analysis, { type: 'equipment', equipmentKey: equipment.key, includeSubEquipment: SE.state.ui.fmeaIncludeSubEquipment, configurationKey: analysis.workingConfigurationKey, configurationId: SE.State.getWorkingConfiguration(analysis).id });
  }

  SE.ui.EquipmentEditor = { createDialog, addSubEquipmentDialog, render };
})(typeof window !== 'undefined' ? window : globalThis);
