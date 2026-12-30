(function (global) {
  'use strict';
  const SE = global.SE = global.SE || {};
  const COLLECTIONS = ['configurations', 'functions', 'equipment', 'functionEquipmentLinks', 'failureModes', 'failureModeFunctionLinks', 'failureEffects', 'fmes', 'fmesMemberships', 'customParameters', 'customParameterValues', 'severityScale', 'probabilityScale', 'history'];

  function recordKeys(analysis) {
    return [analysis.key, ...COLLECTIONS.flatMap((collection) => (analysis[collection] || []).map((record) => record.key))];
  }

  function conflictingAnalyses(database, imported) {
    const importedKeys = new Set(recordKeys(imported));
    return database.analyses.filter((analysis) => analysis.key === imported.key || analysis.id.toLowerCase() === imported.id.toLowerCase() || recordKeys(analysis).some((key) => importedKeys.has(key)));
  }

  function conflictingAnalysis(database, imported) {
    return conflictingAnalyses(database, imported)[0] || null;
  }

  function differences(local, imported) {
    if (!local) return [{ recordType: 'Analysis', recordId: imported.id, field: 'Record', localValue: null, importedValue: { id: imported.id, name: imported.name } }];
    const result = [];
    ['id', 'name', 'description', 'revision', 'lambdaUnit', 'workingConfigurationKey', 'status'].forEach((field) => {
      if (!SE.util.valuesEqual(local[field], imported[field])) result.push({ recordType: 'Analysis', recordId: imported.id, field, localValue: local[field], importedValue: imported[field] });
    });
    COLLECTIONS.forEach((collection) => {
      const localRecords = new Map(local[collection].map((record) => [record.key, record]));
      const importedRecords = new Map(imported[collection].map((record) => [record.key, record]));
      const keys = new Set([...localRecords.keys(), ...importedRecords.keys()]);
      keys.forEach((key) => {
        const localRecord = localRecords.get(key);
        const importedRecord = importedRecords.get(key);
        if (!SE.util.valuesEqual(localRecord || null, importedRecord || null)) {
          result.push({
            recordType: collection, recordId: (importedRecord || localRecord).id || (importedRecord || localRecord).name || key,
            field: 'Record', localValue: localRecord || null, importedValue: importedRecord || null
          });
        }
      });
    });
    return result;
  }

  function uniqueAnalysisId(database, desired) {
    let candidate = desired;
    let suffix = 2;
    while (database.analyses.some((analysis) => analysis.id.toLowerCase() === candidate.toLowerCase())) {
      candidate = `${desired}_${suffix}`;
      suffix += 1;
    }
    return candidate;
  }

  function applyToDraft(database, imported, choice) {
    const conflicts = conflictingAnalyses(database, imported);
    const existing = conflicts[0] || null;
    if (choice === 'keepLocal') return { analysis: existing, changed: false, action: 'keepLocal' };
    if (choice === 'acceptImported') {
      if (conflicts.length > 1) throw new Error('Multiple local analyses share IDs or immutable keys with this import. Choose Import as Separate Analysis or resolve the conflicts first.');
      if (!existing) {
        database.analyses.push(SE.util.clone(imported));
        SE.Validation.validateDatabase(database);
        return { analysis: database.analyses[database.analyses.length - 1], changed: true, action: 'acceptImported' };
      }
      const index = database.analyses.findIndex((analysis) => analysis.key === existing.key);
      database.analyses[index] = SE.util.clone(imported);
      SE.Validation.validateDatabase(database);
      return { analysis: database.analyses[index], changed: true, action: 'acceptImported' };
    }
    if (choice === 'importSeparate') {
      const separate = SE.storage.ExcelImport.remapAnalysisKeys(imported);
      const previousId = separate.id;
      separate.id = uniqueAnalysisId(database, previousId);
      if (separate.id !== previousId) {
        SE.services.History.record(separate, { recordType: 'Analysis', recordKey: separate.key, recordId: separate.id, operation: 'AnalysisIDAssignment', previousValue: previousId, newValue: separate.id, details: 'Unique analysis ID assigned during separate import; engineering record IDs and relationships preserved.' });
      }
      database.analyses.push(separate);
      SE.Validation.validateDatabase(database);
      return { analysis: separate, changed: true, action: 'importSeparate' };
    }
    throw new Error(`Unsupported import conflict choice: ${choice}`);
  }

  SE.storage = SE.storage || {};
  SE.storage.ConflictManager = { conflictingAnalysis, conflictingAnalyses, differences, applyToDraft, uniqueAnalysisId };
})(typeof window !== 'undefined' ? window : globalThis);
