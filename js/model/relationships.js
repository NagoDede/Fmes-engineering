(function (global) {
  'use strict';
  const SE = global.SE = global.SE || {};
  SE.model = SE.model || {};

  function findLink(analysis, collectionName, firstField, firstKey, secondField, secondKey) {
    return analysis[collectionName].find((link) => link[firstField] === firstKey && link[secondField] === secondKey);
  }

  function attachFunctionEquipment(analysis, functionKey, equipmentKey) {
    const fn = analysis.functions.find((item) => item.key === functionKey);
    const equipment = analysis.equipment.find((item) => item.key === equipmentKey);
    if (!fn || !equipment) throw new Error('Function and equipment must exist before attachment.');
    let link = findLink(analysis, 'functionEquipmentLinks', 'functionKey', functionKey, 'equipmentKey', equipmentKey);
    const previousValue = link ? link.status : null;
    if (link) {
      link.status = 'active';
      link.modifiedAt = new Date().toISOString();
    } else {
      link = { key: SE.util.uid('function-equipment'), functionKey, equipmentKey, status: 'active', createdAt: new Date().toISOString(), modifiedAt: new Date().toISOString() };
      analysis.functionEquipmentLinks.push(link);
    }
    SE.services.History.record(analysis, { recordType: 'FunctionEquipmentLink', recordKey: link.key, recordId: `${fn.id} / ${equipment.id}`, operation: 'RelationshipChange', previousValue, newValue: 'active' });
    return link;
  }

  function detachFunctionEquipment(analysis, functionKey, equipmentKey) {
    const link = findLink(analysis, 'functionEquipmentLinks', 'functionKey', functionKey, 'equipmentKey', equipmentKey);
    if (!link || link.status === 'inactive') return null;
    link.status = 'inactive';
    link.modifiedAt = new Date().toISOString();
    SE.services.History.record(analysis, { recordType: 'FunctionEquipmentLink', recordKey: link.key, operation: 'RelationshipChange', previousValue: 'active', newValue: 'inactive' });
    return link;
  }

  function attachFailureModeFunction(analysis, failureModeKey, functionKey) {
    const failureMode = analysis.failureModes.find((item) => item.key === failureModeKey);
    const fn = analysis.functions.find((item) => item.key === functionKey);
    if (!failureMode || !fn) throw new Error('Failure mode and function must exist before attachment.');
    let link = findLink(analysis, 'failureModeFunctionLinks', 'failureModeKey', failureModeKey, 'functionKey', functionKey);
    const previousValue = link ? link.status : null;
    if (link) {
      link.status = 'active';
      link.modifiedAt = new Date().toISOString();
    } else {
      link = { key: SE.util.uid('failure-mode-function'), failureModeKey, functionKey, status: 'active', createdAt: new Date().toISOString(), modifiedAt: new Date().toISOString() };
      analysis.failureModeFunctionLinks.push(link);
    }
    SE.services.History.record(analysis, { recordType: 'FailureModeFunctionLink', recordKey: link.key, recordId: `${failureMode.id} / ${fn.id}`, operation: 'RelationshipChange', previousValue, newValue: 'active' });
    return link;
  }

  function attachFailureModeFunctionToEquipment(analysis, failureModeKey, functionKey) {
    const failureMode = analysis.failureModes.find((item) => item.key === failureModeKey);
    const fn = analysis.functions.find((item) => item.key === functionKey);
    if (!failureMode || !fn) throw new Error('Failure mode and function must exist before attachment.');
    const equipment = analysis.equipment.find((item) => item.key === failureMode.equipmentKey);
    if (!equipment) throw new Error('Owning equipment not found.');
    if (failureMode.status !== 'active' || fn.status !== 'active' || equipment.status !== 'active') throw new Error('Failure mode, function, and owning equipment must be active before attachment.');
    attachFailureModeFunction(analysis, failureModeKey, functionKey);
    attachFunctionEquipment(analysis, functionKey, equipment.key);
    return failureMode;
  }

  function detachFailureModeFunction(analysis, failureModeKey, functionKey) {
    const link = findLink(analysis, 'failureModeFunctionLinks', 'failureModeKey', failureModeKey, 'functionKey', functionKey);
    if (!link || link.status === 'inactive') return null;
    link.status = 'inactive';
    link.modifiedAt = new Date().toISOString();
    SE.services.History.record(analysis, { recordType: 'FailureModeFunctionLink', recordKey: link.key, operation: 'RelationshipChange', previousValue: 'active', newValue: 'inactive' });
    return link;
  }

  function setFailureModeFunctions(analysis, failureModeKey, functionKeys) {
    const uniqueKeys = [...new Set(functionKeys || [])];
    uniqueKeys.forEach((key) => {
      if (!analysis.functions.some((fn) => fn.key === key)) throw new Error('Attached function not found.');
    });
    analysis.failureModeFunctionLinks.filter((link) => link.failureModeKey === failureModeKey && link.status === 'active' && !uniqueKeys.includes(link.functionKey)).forEach((link) => {
      link.status = 'inactive';
      link.modifiedAt = new Date().toISOString();
      SE.services.History.record(analysis, { recordType: 'FailureModeFunctionLink', recordKey: link.key, operation: 'RelationshipChange', previousValue: 'active', newValue: 'inactive' });
    });
    uniqueKeys.forEach((key) => attachFailureModeFunction(analysis, failureModeKey, key));
  }

  function setFunctionEquipment(analysis, functionKey, equipmentKeys) {
    const uniqueKeys = [...new Set(equipmentKeys || [])];
    uniqueKeys.forEach((key) => {
      if (!analysis.equipment.some((item) => item.key === key)) throw new Error('Attached equipment not found.');
    });
    analysis.functionEquipmentLinks.filter((link) => link.functionKey === functionKey && link.status === 'active' && !uniqueKeys.includes(link.equipmentKey)).forEach((link) => {
      link.status = 'inactive';
      link.modifiedAt = new Date().toISOString();
      SE.services.History.record(analysis, { recordType: 'FunctionEquipmentLink', recordKey: link.key, operation: 'RelationshipChange', previousValue: 'active', newValue: 'inactive' });
    });
    uniqueKeys.forEach((key) => attachFunctionEquipment(analysis, functionKey, key));
  }

  function functionsForEquipment(analysis, equipmentKey, includeInactive) {
    const links = analysis.functionEquipmentLinks.filter((link) => link.equipmentKey === equipmentKey && (includeInactive || link.status === 'active'));
    return links.map((link) => analysis.functions.find((fn) => fn.key === link.functionKey)).filter(Boolean);
  }

  function equipmentForFunction(analysis, functionKey, includeInactive) {
    const links = analysis.functionEquipmentLinks.filter((link) => link.functionKey === functionKey && (includeInactive || link.status === 'active'));
    return links.map((link) => analysis.equipment.find((item) => item.key === link.equipmentKey)).filter(Boolean);
  }

  function functionsForFailureMode(analysis, failureModeKey, includeInactive) {
    const links = analysis.failureModeFunctionLinks.filter((link) => link.failureModeKey === failureModeKey && (includeInactive || link.status === 'active'));
    return links.map((link) => analysis.functions.find((fn) => fn.key === link.functionKey)).filter(Boolean);
  }

  SE.model.Relationships = { attachFunctionEquipment, detachFunctionEquipment, attachFailureModeFunction, attachFailureModeFunctionToEquipment, detachFailureModeFunction, setFailureModeFunctions, setFunctionEquipment, functionsForEquipment, equipmentForFunction, functionsForFailureMode };
})(typeof window !== 'undefined' ? window : globalThis);
