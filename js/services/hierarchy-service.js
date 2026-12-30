(function (global) {
  'use strict';
  const SE = global.SE = global.SE || {};

  function children(records, parentKey, includeInactive) {
    return records.filter((record) => (record.parentKey || null) === (parentKey || null) && (includeInactive || record.status === 'active'));
  }

  function descendantKeys(records, recordKey, includeSelf) {
    const result = includeSelf ? [recordKey] : [];
    const visited = new Set(result);
    function visit(parentKey) {
      records.filter((record) => record.parentKey === parentKey).forEach((record) => {
        if (visited.has(record.key)) return;
        visited.add(record.key);
        result.push(record.key);
        visit(record.key);
      });
    }
    visit(recordKey);
    return result;
  }

  function assertValidParent(records, recordKey, parentKey) {
    if (!parentKey) return;
    if (recordKey && parentKey === recordKey) throw new Error('A record cannot be its own parent.');
    const parent = records.find((record) => record.key === parentKey);
    if (!parent) throw new Error('Parent record not found.');
    let current = parent;
    const visited = new Set();
    while (current) {
      if (current.key === recordKey) throw new Error('Circular parent relationship prevented.');
      if (visited.has(current.key)) throw new Error('Circular parent relationship detected.');
      visited.add(current.key);
      current = records.find((record) => record.key === current.parentKey);
    }
  }

  function move(records, recordKey, parentKey) {
    const record = records.find((item) => item.key === recordKey);
    if (!record) throw new Error('Record not found.');
    assertValidParent(records, recordKey, parentKey || null);
    const previousValue = record.parentKey || null;
    record.parentKey = parentKey || null;
    record.modifiedAt = new Date().toISOString();
    return { previousValue, newValue: record.parentKey };
  }

  function buildTree(records, parentKey, includeInactive) {
    return children(records, parentKey, includeInactive)
      .sort((a, b) => SE.util.compareIds(a.id, b.id))
      .map((record) => ({ record, children: buildTree(records, record.key, includeInactive) }));
  }

  SE.services = SE.services || {};
  SE.services.Hierarchy = { children, descendantKeys, assertValidParent, move, buildTree };
})(typeof window !== 'undefined' ? window : globalThis);
