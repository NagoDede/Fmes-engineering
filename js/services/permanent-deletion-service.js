(function (global) {
  'use strict';
  const SE = global.SE = global.SE || {};

  const COLLECTIONS = ['configurations', 'functions', 'equipment', 'functionEquipmentLinks', 'failureModes', 'failureModeFunctionLinks', 'failureEffects', 'fmes', 'fmesMemberships', 'customParameters', 'customParameterValues', 'severityScale', 'probabilityScale'];
  const ROOT_COLLECTIONS = { function: 'functions', equipment: 'equipment', failureMode: 'failureModes', fmes: 'fmes' };
  const VALUE_COLLECTIONS = { failureMode: 'failureModes', failureEffect: 'failureEffects', fmes: 'fmes', function: 'functions', equipment: 'equipment' };
  const RULES = [
    { collection: 'functions', field: 'parentKey', target: 'functions' },
    { collection: 'equipment', field: 'parentKey', target: 'equipment' },
    { collection: 'functionEquipmentLinks', field: 'functionKey', target: 'functions' },
    { collection: 'functionEquipmentLinks', field: 'equipmentKey', target: 'equipment' },
    { collection: 'failureModes', field: 'equipmentKey', target: 'equipment' },
    { collection: 'failureModeFunctionLinks', field: 'failureModeKey', target: 'failureModes' },
    { collection: 'failureModeFunctionLinks', field: 'functionKey', target: 'functions' },
    { collection: 'failureEffects', field: 'failureModeKey', target: 'failureModes', owned: true },
    { collection: 'failureEffects', field: 'configurationKey', target: 'configurations', owned: true },
    { collection: 'failureEffects', field: 'severityKey', target: 'severityScale' },
    { collection: 'failureEffects', field: 'probabilityKey', target: 'probabilityScale' },
    { collection: 'fmes', field: 'configurationKey', target: 'configurations' },
    { collection: 'fmes', field: 'scopeKey', target: (record) => record.scopeType === 'equipment' ? 'equipment' : record.scopeType === 'function' ? 'functions' : null },
    { collection: 'fmes', field: 'severityKey', target: 'severityScale' },
    { collection: 'fmes', field: 'probabilityKey', target: 'probabilityScale' },
    { collection: 'fmesMemberships', field: 'fmesKey', target: 'fmes' },
    { collection: 'fmesMemberships', field: 'failureModeKey', target: 'failureModes' },
    { collection: 'customParameterValues', field: 'parameterKey', target: 'customParameters', owned: true },
    { collection: 'customParameterValues', field: 'recordKey', target: (record) => VALUE_COLLECTIONS[record.recordType] || null, owned: true },
    { collection: 'customParameterValues', field: 'configurationKey', target: 'configurations', owned: true }
  ];

  function recordId(record) {
    return record.id || record.label || record.name || record.key;
  }

  function emptySelection() {
    return Object.fromEntries(COLLECTIONS.map((collection) => [collection, new Set()]));
  }

  function buildPlan(analysis, roots) {
    const selected = emptySelection();
    roots.forEach((root) => {
      if (selected[root.collection]) selected[root.collection].add(root.key);
    });
    const blockers = new Set();
    let changed = true;
    while (changed) {
      changed = false;
      COLLECTIONS.forEach((collection) => {
        analysis[collection].forEach((record) => {
          if (selected[collection].has(record.key)) return;
          const references = RULES.filter((rule) => rule.collection === collection).map((rule) => {
            const targetCollection = typeof rule.target === 'function' ? rule.target(record) : rule.target;
            const targetKey = record[rule.field];
            return { rule, targetCollection, targetKey, selected: targetCollection && targetKey && selected[targetCollection] && selected[targetCollection].has(targetKey) };
          }).filter((reference) => reference.selected);
          if (!references.length) return;
          const owned = references.some((reference) => reference.rule.owned);
          if (owned || record.status === 'inactive') {
            selected[collection].add(record.key);
            changed = true;
            return;
          }
          references.forEach((reference) => {
            const target = analysis[reference.targetCollection].find((candidate) => candidate.key === reference.targetKey);
            blockers.add(`${collection} ${recordId(record)} is active and references ${reference.targetCollection} ${target ? recordId(target) : reference.targetKey}.`);
          });
        });
      });
    }
    const records = COLLECTIONS.flatMap((collection) => analysis[collection].filter((record) => selected[collection].has(record.key)).map((record) => ({ collection, recordKey: record.key, recordId: recordId(record), status: record.status || 'active' })));
    const counts = Object.fromEntries(COLLECTIONS.map((collection) => [collection, selected[collection].size]).filter((entry) => entry[1] > 0));
    return { records, counts, total: records.length, blockers: Array.from(blockers) };
  }

  function planDeletion(analysis, recordType, recordKey) {
    const collection = ROOT_COLLECTIONS[recordType];
    if (!collection) throw new Error(`Unsupported permanent-deletion record type: ${recordType}`);
    const record = analysis[collection].find((item) => item.key === recordKey);
    if (!record) throw new Error('Record not found.');
    if (record.status !== 'inactive') throw new Error('Only inactive records can be permanently deleted. Inactivate the record first.');
    return buildPlan(analysis, [{ collection, key: recordKey }]);
  }

  function planEmpty(analysis) {
    const roots = COLLECTIONS.flatMap((collection) => analysis[collection].filter((record) => record.status === 'inactive').map((record) => ({ collection, key: record.key })));
    return buildPlan(analysis, roots);
  }

  function assertApplicable(plan) {
    if (plan.blockers.length) throw new Error(`Permanent deletion would break active references:\n${plan.blockers.slice(0, 8).join('\n')}${plan.blockers.length > 8 ? `\n… ${plan.blockers.length - 8} more` : ''}`);
  }

  function applyPlan(analysis, plan) {
    assertApplicable(plan);
    if (!plan.total) return { changed: false, counts: {}, deleted: [] };
    COLLECTIONS.forEach((collection) => {
      const keys = new Set(plan.records.filter((entry) => entry.collection === collection).map((entry) => entry.recordKey));
      if (keys.size) analysis[collection] = analysis[collection].filter((record) => !keys.has(record.key));
    });
    SE.services.History.record(analysis, {
      recordType: 'Analysis', recordKey: analysis.key, recordId: analysis.id, operation: 'PermanentDeletion',
      newValue: plan.counts,
      details: 'Inactive engineering records and owned dependents were permanently removed. Audit history and ID sequences were retained; deleted IDs will not be reused.'
    });
    SE.Validation.validateAnalysis(analysis, null);
    return { changed: true, counts: plan.counts, deleted: plan.records };
  }

  function deleteRecord(analysis, recordType, recordKey) {
    return applyPlan(analysis, planDeletion(analysis, recordType, recordKey));
  }

  function emptyInactive(analysis) {
    return applyPlan(analysis, planEmpty(analysis));
  }

  SE.services = SE.services || {};
  SE.services.PermanentDeletion = { planDeletion, planEmpty, applyPlan, deleteRecord, emptyInactive };
})(typeof window !== 'undefined' ? window : globalThis);
