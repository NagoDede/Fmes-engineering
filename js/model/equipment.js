(function (global) {
  'use strict';
  const SE = global.SE = global.SE || {};
  SE.model = SE.model || {};

  function assertUniqueId(analysis, id, excludeKey) {
    if (!id) throw new Error('Equipment ID is required.');
    if (analysis.equipment.some((item) => item.key !== excludeKey && item.id.toLowerCase() === id.toLowerCase())) throw new Error(`Equipment ID ${id} already exists.`);
  }

  function create(analysis, input) {
    const id = SE.util.normaliseText(input.id);
    const title = SE.util.normaliseText(input.title);
    assertUniqueId(analysis, id, null);
    if (!title) throw new Error('Equipment title is required.');
    const parentKey = input.parentKey || null;
    if (parentKey) {
      const parent = analysis.equipment.find((item) => item.key === parentKey);
      if (!parent) throw new Error('Parent equipment not found.');
      if (parent.status !== 'active') throw new Error('Sub-equipment cannot be created under inactive equipment.');
    }
    const timestamp = new Date().toISOString();
    const equipment = {
      key: SE.util.uid('equipment'), id, title, description: input.description || '',
      parentKey, status: 'active', createdAt: timestamp, modifiedAt: timestamp
    };
    analysis.equipment.push(equipment);
    SE.services.History.record(analysis, { recordType: 'Equipment', recordKey: equipment.key, recordId: equipment.id, operation: 'Creation', newValue: equipment });
    Object.entries(input.customValues || {}).forEach(([parameterKey, value]) => SE.model.Parameters.setValue(analysis, parameterKey, 'equipment', equipment.key, null, value));
    return equipment;
  }

  function createSubEquipment(analysis, parentKey, suffix, input) {
    const parent = analysis.equipment.find((item) => item.key === parentKey);
    if (!parent) throw new Error('Parent equipment not found.');
    const cleanSuffix = SE.util.normaliseText(suffix);
    if (!/^[a-z0-9-]+$/i.test(cleanSuffix)) throw new Error('Enter a valid child identifier suffix.');
    return create(analysis, { ...(input || {}), id: `${parent.id}.${cleanSuffix}`, parentKey });
  }

  function update(analysis, equipmentKey, changes) {
    const equipment = analysis.equipment.find((item) => item.key === equipmentKey);
    if (!equipment) throw new Error('Equipment not found.');
    const previousValue = SE.util.clone(equipment);
    if (changes.id !== undefined) {
      const id = SE.util.normaliseText(changes.id);
      assertUniqueId(analysis, id, equipmentKey);
      equipment.id = id;
    }
    if (changes.title !== undefined) {
      const title = SE.util.normaliseText(changes.title);
      if (!title) throw new Error('Equipment title is required.');
      equipment.title = title;
    }
    if (changes.description !== undefined) equipment.description = changes.description;
    if (changes.parentKey !== undefined && changes.parentKey !== equipment.parentKey) {
      const change = SE.services.Hierarchy.move(analysis.equipment, equipmentKey, changes.parentKey || null);
      previousValue.parentKey = change.previousValue;
    }
    equipment.modifiedAt = new Date().toISOString();
    Object.entries(changes.customValues || {}).forEach(([parameterKey, value]) => SE.model.Parameters.setValue(analysis, parameterKey, 'equipment', equipment.key, null, value));
    SE.services.History.record(analysis, { recordType: 'Equipment', recordKey: equipment.key, recordId: equipment.id, operation: 'Modification', previousValue, newValue: SE.util.clone(equipment) });
    return equipment;
  }

  SE.model.Equipment = { create, createSubEquipment, update, assertUniqueId };
})(typeof window !== 'undefined' ? window : globalThis);
