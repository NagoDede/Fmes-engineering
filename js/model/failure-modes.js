(function (global) {
  'use strict';
  const SE = global.SE = global.SE || {};
  SE.model = SE.model || {};

  function nextId(analysis) {
    return `FM-${String(analysis.nextFailureModeNumber).padStart(4, '0')}`;
  }

  function create(analysis, input) {
    const equipment = analysis.equipment.find((item) => item.key === input.equipmentKey);
    if (!equipment) throw new Error('Exactly one owning equipment or sub-equipment is required.');
    if (equipment.status !== 'active') throw new Error('A failure mode cannot be created for inactive equipment.');
    const title = SE.util.normaliseText(input.title);
    if (!title) throw new Error('Failure mode title is required.');
    const timestamp = new Date().toISOString();
    const failureMode = {
      key: SE.util.uid('failure-mode'),
      id: nextId(analysis),
      title,
      cause: input.cause || '',
      equipmentKey: equipment.key,
      localEffects: input.localEffects || '',
      localDetection: input.localDetection || '',
      lambda: input.lambda === undefined || input.lambda === '' ? 0 : SE.util.parseLambda(input.lambda),
      status: 'active',
      createdAt: timestamp,
      modifiedAt: timestamp
    };
    analysis.failureModes.push(failureMode);
    analysis.nextFailureModeNumber += 1;
    SE.services.History.record(analysis, { recordType: 'FailureMode', recordKey: failureMode.key, recordId: failureMode.id, operation: 'Creation', newValue: failureMode });
    const functionKeys = input.functionKeys === undefined ? SE.model.Relationships.functionsForEquipment(analysis, equipment.key).filter((fn) => fn.status === 'active').map((fn) => fn.key) : input.functionKeys;
    if (functionKeys) SE.model.Relationships.setFailureModeFunctions(analysis, failureMode.key, functionKeys);
    Object.entries(input.customValues || {}).forEach(([parameterKey, value]) => SE.model.Parameters.setValue(analysis, parameterKey, 'failureMode', failureMode.key, null, value));
    return failureMode;
  }

  function update(analysis, failureModeKey, changes) {
    const failureMode = analysis.failureModes.find((item) => item.key === failureModeKey);
    if (!failureMode) throw new Error('Failure mode not found.');
    const previousValue = SE.util.clone(failureMode);
    if (changes.title !== undefined) {
      const title = SE.util.normaliseText(changes.title);
      if (!title) throw new Error('Failure mode title is required.');
      failureMode.title = title;
    }
    ['cause', 'localEffects', 'localDetection'].forEach((field) => {
      if (changes[field] !== undefined) failureMode[field] = changes[field];
    });
    if (changes.lambda !== undefined) failureMode.lambda = SE.util.parseLambda(changes.lambda);
    if (changes.equipmentKey !== undefined && changes.equipmentKey !== failureMode.equipmentKey) {
      const equipment = analysis.equipment.find((item) => item.key === changes.equipmentKey);
      if (!equipment) throw new Error('Owning equipment not found.');
      if (equipment.status !== 'active') throw new Error('Owning equipment must be active.');
      failureMode.equipmentKey = equipment.key;
    }
    failureMode.modifiedAt = new Date().toISOString();
    if (changes.functionKeys) SE.model.Relationships.setFailureModeFunctions(analysis, failureMode.key, changes.functionKeys);
    Object.entries(changes.customValues || {}).forEach(([parameterKey, value]) => SE.model.Parameters.setValue(analysis, parameterKey, 'failureMode', failureMode.key, null, value));
    SE.services.History.record(analysis, { recordType: 'FailureMode', recordKey: failureMode.key, recordId: failureMode.id, operation: 'Modification', previousValue, newValue: SE.util.clone(failureMode) });
    return failureMode;
  }

  SE.model.FailureModes = { nextId, create, update };
})(typeof window !== 'undefined' ? window : globalThis);
