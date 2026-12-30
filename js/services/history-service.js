(function (global) {
  'use strict';
  const SE = global.SE = global.SE || {};

  function record(analysis, entry) {
    const item = {
      key: SE.util.uid('history'),
      timestamp: entry.timestamp || new Date().toISOString(),
      recordType: entry.recordType || 'Analysis',
      recordKey: entry.recordKey || analysis.key,
      recordId: entry.recordId || analysis.id,
      operation: entry.operation,
      previousValue: SE.util.clone(entry.previousValue === undefined ? null : entry.previousValue),
      newValue: SE.util.clone(entry.newValue === undefined ? null : entry.newValue),
      details: entry.details || ''
    };
    if (!item.operation) throw new Error('History operation is required.');
    analysis.history.push(item);
    return item;
  }

  function forRecord(analysis, recordKey) {
    return analysis.history.filter((entry) => entry.recordKey === recordKey).sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  }

  SE.services = SE.services || {};
  SE.services.History = { record, forRecord };
})(typeof window !== 'undefined' ? window : globalThis);
