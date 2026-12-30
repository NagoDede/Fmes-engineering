(function (global) {
  'use strict';
  const SE = global.SE = global.SE || {};
  SE.model = SE.model || {};

  function assertUniqueId(analysis, id, excludeKey) {
    if (!id) throw new Error('Function ID is required.');
    if (analysis.functions.some((fn) => fn.key !== excludeKey && fn.id.toLowerCase() === id.toLowerCase())) throw new Error(`Function ID ${id} already exists.`);
  }

  function create(analysis, input) {
    const id = SE.util.normaliseText(input.id);
    const title = SE.util.normaliseText(input.title);
    assertUniqueId(analysis, id, null);
    if (!title) throw new Error('Function title is required.');
    const parentKey = input.parentKey || null;
    if (parentKey) {
      const parent = analysis.functions.find((fn) => fn.key === parentKey);
      if (!parent) throw new Error('Parent function not found.');
      if (parent.status !== 'active') throw new Error('A subfunction cannot be created under an inactive parent.');
    }
    const timestamp = new Date().toISOString();
    const fn = {
      key: SE.util.uid('function'), id, title, description: input.description || '',
      parentKey, status: 'active', createdAt: timestamp, modifiedAt: timestamp
    };
    analysis.functions.push(fn);
    SE.services.History.record(analysis, { recordType: 'Function', recordKey: fn.key, recordId: fn.id, operation: 'Creation', newValue: fn });
    Object.entries(input.customValues || {}).forEach(([parameterKey, value]) => SE.model.Parameters.setValue(analysis, parameterKey, 'function', fn.key, null, value));
    return fn;
  }

  function createSubfunction(analysis, parentKey, suffix, input) {
    const parent = analysis.functions.find((fn) => fn.key === parentKey);
    if (!parent) throw new Error('Parent function not found.');
    const cleanSuffix = SE.util.normaliseText(suffix);
    if (!/^[a-z0-9-]+$/i.test(cleanSuffix)) throw new Error('Enter a valid child identifier suffix.');
    return create(analysis, { ...(input || {}), id: `${parent.id}.${cleanSuffix}`, parentKey });
  }

  function update(analysis, functionKey, changes) {
    const fn = analysis.functions.find((item) => item.key === functionKey);
    if (!fn) throw new Error('Function not found.');
    const previousValue = SE.util.clone(fn);
    if (changes.id !== undefined) {
      const id = SE.util.normaliseText(changes.id);
      assertUniqueId(analysis, id, functionKey);
      fn.id = id;
    }
    if (changes.title !== undefined) {
      const title = SE.util.normaliseText(changes.title);
      if (!title) throw new Error('Function title is required.');
      fn.title = title;
    }
    if (changes.description !== undefined) fn.description = changes.description;
    if (changes.parentKey !== undefined && changes.parentKey !== fn.parentKey) {
      const change = SE.services.Hierarchy.move(analysis.functions, functionKey, changes.parentKey || null);
      previousValue.parentKey = change.previousValue;
    }
    fn.modifiedAt = new Date().toISOString();
    if (changes.equipmentKeys) SE.model.Relationships.setFunctionEquipment(analysis, functionKey, changes.equipmentKeys);
    Object.entries(changes.customValues || {}).forEach(([parameterKey, value]) => SE.model.Parameters.setValue(analysis, parameterKey, 'function', fn.key, null, value));
    SE.services.History.record(analysis, { recordType: 'Function', recordKey: fn.key, recordId: fn.id, operation: 'Modification', previousValue, newValue: SE.util.clone(fn) });
    return fn;
  }

  SE.model.Functions = { create, createSubfunction, update, assertUniqueId };
})(typeof window !== 'undefined' ? window : globalThis);
