(function (global) {
  'use strict';
  const SE = global.SE = global.SE || {};

  function item(recordType, record, reason) {
    return { recordType, recordKey: record.key, recordId: record.id || record.key, status: record.status, reason };
  }

  function impact(analysis, recordType, recordKey) {
    const items = [];
    const add = (type, record, reason) => {
      if (record && !items.some((entry) => entry.recordType === type && entry.recordKey === record.key)) items.push(item(type, record, reason));
    };
    if (recordType === 'function') {
      const keys = SE.services.Hierarchy.descendantKeys(analysis.functions, recordKey, true);
      keys.forEach((key) => add('function', analysis.functions.find((record) => record.key === key), 'Function hierarchy'));
      analysis.functionEquipmentLinks.filter((link) => keys.includes(link.functionKey)).forEach((link) => add('functionEquipmentLink', link, 'Function/equipment relationship'));
      analysis.failureModeFunctionLinks.filter((link) => keys.includes(link.functionKey)).forEach((link) => add('failureModeFunctionLink', link, 'Failure-mode/function relationship'));
    } else if (recordType === 'equipment') {
      const equipmentKeys = SE.services.Hierarchy.descendantKeys(analysis.equipment, recordKey, true);
      equipmentKeys.forEach((key) => add('equipment', analysis.equipment.find((record) => record.key === key), 'Equipment hierarchy'));
      const failureModes = analysis.failureModes.filter((failureMode) => equipmentKeys.includes(failureMode.equipmentKey));
      failureModes.forEach((failureMode) => add('failureMode', failureMode, 'Owned by equipment hierarchy'));
      const failureModeKeys = failureModes.map((failureMode) => failureMode.key);
      analysis.functionEquipmentLinks.filter((link) => equipmentKeys.includes(link.equipmentKey)).forEach((link) => add('functionEquipmentLink', link, 'Equipment/function relationship'));
      analysis.failureModeFunctionLinks.filter((link) => failureModeKeys.includes(link.failureModeKey)).forEach((link) => add('failureModeFunctionLink', link, 'Owned failure-mode relationship'));
      analysis.fmesMemberships.filter((membership) => failureModeKeys.includes(membership.failureModeKey)).forEach((membership) => add('fmesMembership', membership, 'Owned failure-mode FMES membership'));
      analysis.fmes.filter((fmes) => analysis.fmesMemberships.some((membership) => membership.fmesKey === fmes.key && failureModeKeys.includes(membership.failureModeKey))).forEach((fmes) => add('fmes', fmes, 'Potentially affected FMES'));
    } else if (recordType === 'failureMode') {
      add('failureMode', analysis.failureModes.find((record) => record.key === recordKey), 'Selected failure mode');
      analysis.failureModeFunctionLinks.filter((link) => link.failureModeKey === recordKey).forEach((link) => add('failureModeFunctionLink', link, 'Failure-mode/function relationship'));
      analysis.fmesMemberships.filter((membership) => membership.failureModeKey === recordKey).forEach((membership) => add('fmesMembership', membership, 'FMES membership'));
      analysis.fmes.filter((fmes) => analysis.fmesMemberships.some((membership) => membership.fmesKey === fmes.key && membership.failureModeKey === recordKey)).forEach((fmes) => add('fmes', fmes, 'Potentially affected FMES'));
    } else if (recordType === 'fmes') {
      add('fmes', analysis.fmes.find((record) => record.key === recordKey), 'Selected FMES');
      analysis.fmesMemberships.filter((membership) => membership.fmesKey === recordKey).forEach((membership) => add('fmesMembership', membership, 'FMES membership'));
    } else {
      throw new Error(`Unsupported lifecycle record type: ${recordType}`);
    }
    return items;
  }

  function statusRecord(analysis, entry, status, operation) {
    const collection = {
      function: 'functions', equipment: 'equipment', failureMode: 'failureModes', fmes: 'fmes',
      functionEquipmentLink: 'functionEquipmentLinks', failureModeFunctionLink: 'failureModeFunctionLinks', fmesMembership: 'fmesMemberships'
    }[entry.recordType];
    const record = analysis[collection] && analysis[collection].find((itemValue) => itemValue.key === entry.recordKey);
    if (!record || record.status === status) return;
    const previousValue = record.status;
    record.status = status;
    record.modifiedAt = new Date().toISOString();
    SE.services.History.record(analysis, { recordType: entry.recordType, recordKey: record.key, recordId: entry.recordId, operation: operation || (status === 'active' ? 'Reactivation' : 'Inactivation'), previousValue, newValue: status, details: entry.reason });
  }

  function updateAffectedFmes(analysis, affectedKeys) {
    analysis.fmes.filter((fmes) => affectedKeys.has(fmes.key) && fmes.status === 'active').forEach((fmes) => {
      const remaining = SE.services.FmesCalculation.contributingFailureModes(analysis, fmes.key);
      if (!remaining.length && !fmes.isNewDraft) statusRecord(analysis, { recordType: 'fmes', recordKey: fmes.key, recordId: fmes.id, reason: 'Last valid contributing failure mode inactivated.' }, 'inactive', 'AutomaticInactivation');
    });
  }

  function inactivate(analysis, recordType, recordKey) {
    const entries = impact(analysis, recordType, recordKey);
    const root = entries.find((entry) => entry.recordType === recordType && entry.recordKey === recordKey);
    if (!root) throw new Error('Record not found.');
    if (root.status === 'inactive') return entries;
    const affectedFmes = new Set(entries.filter((entry) => entry.recordType === 'fmes').map((entry) => entry.recordKey));
    entries.filter((entry) => entry.recordType !== 'fmes').forEach((entry) => {
      if (entry.status === 'active') statusRecord(analysis, entry, 'inactive');
    });
    updateAffectedFmes(analysis, affectedFmes);
    return entries;
  }

  function reactivationImpact(analysis, recordType, recordKey) {
    return impact(analysis, recordType, recordKey).filter((entry) => entry.status === 'inactive');
  }

  function reactivate(analysis, recordType, recordKey, selectedKeys) {
    const candidates = reactivationImpact(analysis, recordType, recordKey);
    const rootCandidate = candidates.find((entry) => entry.recordType === recordType && entry.recordKey === recordKey);
    if (!rootCandidate) throw new Error('Record is not inactive or does not exist.');
    const selected = new Set(selectedKeys || [recordKey]);
    selected.forEach((key) => {
      if (!candidates.some((candidate) => candidate.recordKey === key)) throw new Error('Invalid reactivation selection.');
    });
    const chosen = candidates.filter((entry) => selected.has(entry.recordKey));
    if (!chosen.some((entry) => entry.recordType === recordType && entry.recordKey === recordKey)) throw new Error('The selected root record must be reactivated.');
    const order = ['function', 'equipment', 'failureMode', 'fmes', 'functionEquipmentLink', 'failureModeFunctionLink', 'fmesMembership'];
    chosen.sort((a, b) => order.indexOf(a.recordType) - order.indexOf(b.recordType)).forEach((entry) => {
      if (['function', 'equipment'].includes(entry.recordType)) {
        const collection = entry.recordType === 'function' ? analysis.functions : analysis.equipment;
        const record = collection.find((itemValue) => itemValue.key === entry.recordKey);
        if (record.parentKey) {
          const parent = collection.find((itemValue) => itemValue.key === record.parentKey);
          if (parent && parent.status !== 'active') throw new Error(`Reactivate parent ${parent.id} before ${record.id}.`);
        }
      }
      if (entry.recordType === 'failureMode') {
        const failureMode = analysis.failureModes.find((itemValue) => itemValue.key === entry.recordKey);
        const owner = analysis.equipment.find((itemValue) => itemValue.key === failureMode.equipmentKey);
        if (owner && owner.status !== 'active') throw new Error(`Reactivate owning equipment ${owner.id} before ${failureMode.id}.`);
      }
      if (entry.recordType === 'functionEquipmentLink') {
        const link = analysis.functionEquipmentLinks.find((itemValue) => itemValue.key === entry.recordKey);
        const fn = analysis.functions.find((itemValue) => itemValue.key === link.functionKey);
        const equipment = analysis.equipment.find((itemValue) => itemValue.key === link.equipmentKey);
        if ((fn && fn.status !== 'active') || (equipment && equipment.status !== 'active')) throw new Error('Reactivate both function and equipment before their relationship.');
      }
      if (entry.recordType === 'failureModeFunctionLink') {
        const link = analysis.failureModeFunctionLinks.find((itemValue) => itemValue.key === entry.recordKey);
        const failureMode = analysis.failureModes.find((itemValue) => itemValue.key === link.failureModeKey);
        const fn = analysis.functions.find((itemValue) => itemValue.key === link.functionKey);
        if ((failureMode && failureMode.status !== 'active') || (fn && fn.status !== 'active')) throw new Error('Reactivate the failure mode and function before their relationship.');
      }
      if (entry.recordType === 'fmesMembership') {
        const membership = analysis.fmesMemberships.find((itemValue) => itemValue.key === entry.recordKey);
        const fmes = analysis.fmes.find((itemValue) => itemValue.key === membership.fmesKey);
        const failureMode = analysis.failureModes.find((itemValue) => itemValue.key === membership.failureModeKey);
        if ((fmes && fmes.status !== 'active') || (failureMode && failureMode.status !== 'active')) throw new Error('Reactivate the FMES and contributing failure mode before their membership.');
      }
      statusRecord(analysis, entry, 'active');
    });
    return chosen;
  }

  SE.services = SE.services || {};
  SE.services.Lifecycle = { impact, inactivate, reactivationImpact, reactivate };
})(typeof window !== 'undefined' ? window : globalThis);
