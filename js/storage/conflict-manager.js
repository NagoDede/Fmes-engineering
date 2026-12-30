(function (global) {
  'use strict';
  const SE = global.SE = global.SE || {};
  const COLLECTIONS = ['configurations', 'functions', 'equipment', 'functionEquipmentLinks', 'failureModes', 'failureModeFunctionLinks', 'failureEffects', 'fmes', 'fmesMemberships', 'customParameters', 'customParameterValues', 'severityScale', 'probabilityScale', 'history'];
  const COMPARE_COLLECTIONS = COLLECTIONS;
  const RECORD_COLLECTIONS = { failureMode: 'failureModes', failureEffect: 'failureEffects', fmes: 'fmes', function: 'functions', equipment: 'equipment' };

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

  function referenced(records, key) {
    return (records || []).find((record) => record.key === key) || null;
  }

  function referenceId(records, key) {
    const record = referenced(records, key);
    return record ? String(record.id || record.label || record.name || key) : key || null;
  }

  function configurationId(analysis, key) {
    return referenceId(analysis.configurations, key);
  }

  function recordId(collection, record, analysis) {
    if (!record) return '';
    if (collection === 'analysis') return record.id;
    if (['configurations', 'functions', 'equipment', 'failureModes'].includes(collection)) return record.id;
    if (collection === 'fmes') return `${record.id} [${configurationId(analysis, record.configurationKey)}]`;
    if (collection === 'failureEffects') return `${referenceId(analysis.failureModes, record.failureModeKey)} [${configurationId(analysis, record.configurationKey)}]`;
    if (collection === 'functionEquipmentLinks') return `${referenceId(analysis.functions, record.functionKey)} ↔ ${referenceId(analysis.equipment, record.equipmentKey)}`;
    if (collection === 'failureModeFunctionLinks') return `${referenceId(analysis.failureModes, record.failureModeKey)} → ${referenceId(analysis.functions, record.functionKey)}`;
    if (collection === 'fmesMemberships') return `${referenceId(analysis.fmes, record.fmesKey)} ← ${referenceId(analysis.failureModes, record.failureModeKey)}`;
    if (collection === 'customParameters') return `${record.name} [${record.scope}]`;
    if (collection === 'customParameterValues') {
      const parameter = referenced(analysis.customParameters, record.parameterKey);
      const targetCollection = RECORD_COLLECTIONS[record.recordType];
      const target = targetCollection ? referenced(analysis[targetCollection], record.recordKey) : null;
      return `${parameter ? parameter.name : record.parameterKey} / ${target ? recordId(targetCollection, target, analysis) : record.recordKey}`;
    }
    if (collection === 'severityScale' || collection === 'probabilityScale') return record.label;
    if (collection === 'history') return `${record.operation} / ${record.recordId || record.recordKey}`;
    return record.id || record.name || record.key;
  }

  function naturalIdentity(collection, record, analysis) {
    if (!record) return '';
    const id = (value) => String(value || '').trim().toLowerCase();
    if (collection === 'analysis') return `analysis:${id(record.id)}`;
    if (['configurations', 'functions', 'equipment', 'failureModes'].includes(collection)) return `${collection}:${id(record.id)}`;
    if (collection === 'fmes') return `fmes:${id(configurationId(analysis, record.configurationKey))}:${id(record.id)}`;
    if (collection === 'failureEffects') return `effect:${id(referenceId(analysis.failureModes, record.failureModeKey))}:${id(configurationId(analysis, record.configurationKey))}`;
    if (collection === 'functionEquipmentLinks') return `function-equipment:${id(referenceId(analysis.functions, record.functionKey))}:${id(referenceId(analysis.equipment, record.equipmentKey))}`;
    if (collection === 'failureModeFunctionLinks') return `failure-function:${id(referenceId(analysis.failureModes, record.failureModeKey))}:${id(referenceId(analysis.functions, record.functionKey))}`;
    if (collection === 'fmesMemberships') return `membership:${id(referenceId(analysis.fmes, record.fmesKey))}:${id(configurationId(analysis, (referenced(analysis.fmes, record.fmesKey) || {}).configurationKey))}:${id(referenceId(analysis.failureModes, record.failureModeKey))}`;
    if (collection === 'customParameters') return `parameter:${id(record.scope)}:${id(record.name)}`;
    if (collection === 'customParameterValues') {
      const parameter = referenced(analysis.customParameters, record.parameterKey);
      const targetCollection = RECORD_COLLECTIONS[record.recordType];
      const target = targetCollection ? referenced(analysis[targetCollection], record.recordKey) : null;
      return `value:${id(parameter ? parameter.name : record.parameterKey)}:${id(record.recordType)}:${id(target ? naturalIdentity(targetCollection, target, analysis) : record.recordKey)}:${id(configurationId(analysis, record.configurationKey))}`;
    }
    if (collection === 'severityScale' || collection === 'probabilityScale') return `${collection}:${id(record.label)}`;
    return `${collection}:key:${record.key}`;
  }

  function normalizedField(collection, record, field, analysis) {
    const value = record ? record[field] : null;
    if (value === undefined || value === null || value === '') return value === undefined ? null : value;
    if (collection === 'analysis' && field === 'workingConfigurationKey') return configurationId(analysis, value);
    if (field === 'parentKey') return referenceId(analysis[collection], value);
    if (field === 'equipmentKey') return referenceId(analysis.equipment, value);
    if (field === 'functionKey') return referenceId(analysis.functions, value);
    if (field === 'failureModeKey') return referenceId(analysis.failureModes, value);
    if (field === 'fmesKey') return referenceId(analysis.fmes, value);
    if (field === 'configurationKey') return configurationId(analysis, value);
    if (field === 'severityKey') return referenceId(analysis.severityScale, value);
    if (field === 'probabilityKey') return referenceId(analysis.probabilityScale, value);
    if (field === 'scopeKey') {
      const records = record.scopeType === 'equipment' ? analysis.equipment : record.scopeType === 'function' ? analysis.functions : [];
      return referenceId(records, value);
    }
    if (field === 'parameterKey') return referenceId(analysis.customParameters, value);
    if (field === 'recordKey') {
      const targetCollection = RECORD_COLLECTIONS[record.recordType];
      return targetCollection ? referenceId(analysis[targetCollection], value) : value;
    }
    return value;
  }

  function sourceFor(imported, collection, record, field) {
    if (!imported.excelSource || !record) return null;
    const collectionMap = imported.excelSource.maps[collection] || {};
    const recordMap = collectionMap[record.key] || {};
    if (recordMap[field]) return recordMap[field];
    const fields = Object.keys(recordMap);
    return fields.length ? recordMap[fields[0]] : null;
  }

  function humanize(field) {
    if (field === 'Record') return field;
    const spaced = field.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/^./, (letter) => letter.toUpperCase());
    return spaced.replace(/Key$/, 'reference').replace(/Id$/, 'ID');
  }

  function difference(collection, localRecord, importedRecord, localAnalysis, importedAnalysis, field, changeType) {
    const localValue = field === 'Record' ? (localRecord ? recordId(collection, localRecord, localAnalysis) : null) : normalizedField(collection, localRecord, field, localAnalysis);
    const normalizedImported = field === 'Record' ? (importedRecord ? recordId(collection, importedRecord, importedAnalysis) : null) : normalizedField(collection, importedRecord, field, importedAnalysis);
    const source = sourceFor(importedAnalysis, collection, importedRecord, field);
    return {
      recordType: collection,
      recordKey: (importedRecord || localRecord).key,
      recordId: recordId(collection, importedRecord || localRecord, importedRecord ? importedAnalysis : localAnalysis),
      field,
      label: humanize(field),
      changeType,
      localValue: localValue === undefined ? null : localValue,
      importedValue: source && field !== 'Record' ? source.rawValue : (normalizedImported === undefined ? null : normalizedImported),
      source
    };
  }

  function compareRecords(local, imported, collection, result) {
    const localRecords = local[collection] || [];
    const importedRecords = imported[collection] || [];
    const used = new Set();
    const pairs = [];
    importedRecords.forEach((importedRecord) => {
      let localRecord = localRecords.find((record) => record.key === importedRecord.key && !used.has(record.key));
      if (!localRecord) {
        const identity = naturalIdentity(collection, importedRecord, imported);
        localRecord = localRecords.find((record) => !used.has(record.key) && naturalIdentity(collection, record, local) === identity);
      }
      if (localRecord) used.add(localRecord.key);
      pairs.push({ localRecord: localRecord || null, importedRecord });
    });
    localRecords.forEach((localRecord) => { if (!used.has(localRecord.key)) pairs.push({ localRecord, importedRecord: null }); });
    pairs.forEach(({ localRecord, importedRecord }) => {
      if (collection === 'history' && importedRecord && importedRecord.operation === 'XLSXImport') return;
      if (!localRecord || !importedRecord) {
        result.push(difference(collection, localRecord, importedRecord, local, imported, 'Record', localRecord ? 'removed' : 'added'));
        return;
      }
      const fields = new Set([...Object.keys(localRecord), ...Object.keys(importedRecord)]);
      fields.delete('key');
      fields.delete('createdAt');
      fields.delete('modifiedAt');
      fields.forEach((field) => {
        const localValue = normalizedField(collection, localRecord, field, local);
        const importedValue = normalizedField(collection, importedRecord, field, imported);
        if (!SE.util.valuesEqual(localValue === undefined ? null : localValue, importedValue === undefined ? null : importedValue)) result.push(difference(collection, localRecord, importedRecord, local, imported, field, 'modified'));
      });
    });
  }

  function differences(local, imported) {
    if (!local) return [difference('analysis', null, imported, null, imported, 'Record', 'added')];
    const result = [];
    const analysisFields = ['id', 'name', 'description', 'revision', 'lambdaUnit', 'workingConfigurationKey', 'status', 'nextFailureModeNumber', 'nextFmesNumber'];
    analysisFields.forEach((field) => {
      const localValue = normalizedField('analysis', local, field, local);
      const importedValue = normalizedField('analysis', imported, field, imported);
      if (!SE.util.valuesEqual(localValue === undefined ? null : localValue, importedValue === undefined ? null : importedValue)) result.push(difference('analysis', local, imported, local, imported, field, 'modified'));
    });
    COMPARE_COLLECTIONS.forEach((collection) => compareRecords(local, imported, collection, result));
    return result;
  }

  function matchedConfiguration(local, importedConfiguration) {
    return local.configurations.find((configuration) => configuration.key === importedConfiguration.key || configuration.id.toLowerCase() === importedConfiguration.id.toLowerCase()) || null;
  }

  function differenceConfigurationKey(imported, item) {
    const records = imported[item.recordType] || [];
    const record = records.find((candidate) => candidate.key === item.recordKey);
    if (!record) return null;
    if (item.recordType === 'history') {
      const configuration = referenced(imported.configurations, record.recordKey);
      if (configuration) return configuration.key;
      const effect = referenced(imported.failureEffects, record.recordKey);
      if (effect) return effect.configurationKey;
      const fmes = referenced(imported.fmes, record.recordKey);
      if (fmes) return fmes.configurationKey;
      const membership = referenced(imported.fmesMemberships, record.recordKey);
      if (membership) {
        const parent = referenced(imported.fmes, membership.fmesKey);
        return parent ? parent.configurationKey : null;
      }
      const customValue = referenced(imported.customParameterValues, record.recordKey);
      if (customValue) {
        if (customValue.configurationKey) return customValue.configurationKey;
        const targetCollection = RECORD_COLLECTIONS[customValue.recordType];
        const target = targetCollection ? referenced(imported[targetCollection], customValue.recordKey) : null;
        return target && target.configurationKey ? target.configurationKey : null;
      }
      return null;
    }
    if (item.recordType === 'configurations') return record.key;
    if (item.recordType === 'failureEffects' || item.recordType === 'fmes') return record.configurationKey;
    if (item.recordType === 'fmesMemberships') {
      const fmes = referenced(imported.fmes, record.fmesKey);
      return fmes ? fmes.configurationKey : null;
    }
    if (item.recordType === 'customParameterValues') {
      if (record.configurationKey) return record.configurationKey;
      const targetCollection = RECORD_COLLECTIONS[record.recordType];
      const target = targetCollection ? referenced(imported[targetCollection], record.recordKey) : null;
      return target && target.configurationKey ? target.configurationKey : null;
    }
    return null;
  }

  function planImport(database, imported) {
    const existing = conflictingAnalysis(database, imported);
    if (!existing) return { existing: null, differences: [], commonDifferences: [], newConfigurations: [], canMerge: false, changed: false };
    const allDifferences = differences(existing, imported);
    const newConfigurations = imported.configurations.filter((configuration) => !matchedConfiguration(existing, configuration));
    const newKeys = new Set(newConfigurations.map((configuration) => configuration.key));
    const commonDifferences = allDifferences.filter((item) => {
      if (item.recordType === 'analysis' && ['workingConfigurationKey', 'nextFmesNumber'].includes(item.field)) return false;
      const configurationKey = differenceConfigurationKey(imported, item);
      return !configurationKey || !newKeys.has(configurationKey);
    });
    return {
      existing, differences: allDifferences, commonDifferences, newConfigurations,
      canMerge: newConfigurations.length > 0 && commonDifferences.length === 0,
      changed: allDifferences.length > 0
    };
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

  function copyForAccept(imported) {
    const copy = SE.util.clone(imported);
    if (!copy.history.some((entry) => entry.operation === 'XLSXImport')) {
      SE.services.History.record(copy, { recordType: 'Analysis', recordKey: copy.key, recordId: copy.id, operation: 'XLSXImport', newValue: { id: copy.id, name: copy.name, revision: copy.revision }, details: 'Imported through the controlled two-sheet FMEA/FMES mapping.' });
      copy.modifiedAt = new Date().toISOString();
    }
    return copy;
  }

  function mergeNewConfigurations(database, imported) {
    const plan = planImport(database, imported);
    if (!plan.existing) throw new Error('No local analysis matches the imported configurations.');
    if (!plan.newConfigurations.length) throw new Error('The imported workbook contains no new configuration.');
    if (plan.commonDifferences.length) throw new Error(`The common engineering data has changed; automatic configuration merge is blocked. First difference: ${plan.commonDifferences[0].recordId} / ${plan.commonDifferences[0].label}.`);
    const candidate = SE.util.clone(database);
    const index = candidate.analyses.findIndex((analysis) => analysis.key === plan.existing.key);
    const local = candidate.analyses[index];
    const newKeys = new Set(plan.newConfigurations.map((configuration) => configuration.key));
    const addedRecordKeys = new Set();
    const append = (collection, records) => {
      records.forEach((record) => {
        if (local[collection].some((existing) => existing.key === record.key)) throw new Error(`Immutable key collision while merging ${collection}: ${record.key}`);
        local[collection].push(SE.util.clone(record));
        addedRecordKeys.add(record.key);
      });
    };
    append('configurations', imported.configurations.filter((configuration) => newKeys.has(configuration.key)));
    append('failureEffects', imported.failureEffects.filter((effect) => newKeys.has(effect.configurationKey)));
    const newFmes = imported.fmes.filter((fmes) => newKeys.has(fmes.configurationKey));
    const newFmesKeys = new Set(newFmes.map((fmes) => fmes.key));
    append('fmes', newFmes);
    append('fmesMemberships', imported.fmesMemberships.filter((membership) => newFmesKeys.has(membership.fmesKey)));
    const newEffectKeys = new Set(local.failureEffects.filter((effect) => newKeys.has(effect.configurationKey)).map((effect) => effect.key));
    append('customParameterValues', imported.customParameterValues.filter((value) => newKeys.has(value.configurationKey) || (value.recordType === 'failureEffect' && newEffectKeys.has(value.recordKey)) || (value.recordType === 'fmes' && newFmesKeys.has(value.recordKey))));
    const existingHistoryKeys = new Set(local.history.map((entry) => entry.key));
    imported.history.filter((entry) => addedRecordKeys.has(entry.recordKey) && !existingHistoryKeys.has(entry.key)).forEach((entry) => local.history.push(SE.util.clone(entry)));
    local.nextFailureModeNumber = Math.max(local.nextFailureModeNumber, imported.nextFailureModeNumber);
    local.nextFmesNumber = Math.max(local.nextFmesNumber, imported.nextFmesNumber);
    SE.services.History.record(local, {
      recordType: 'Analysis', recordKey: local.key, recordId: local.id, operation: 'XLSXConfigurationsMerged',
      newValue: plan.newConfigurations.map((configuration) => configuration.id),
      details: 'Only new configurations and their configuration-specific records were added; common and existing-configuration data remained local.'
    });
    local.modifiedAt = new Date().toISOString();
    SE.Validation.validateDatabase(candidate);
    database.analyses = candidate.analyses;
    database.databaseMetadata = candidate.databaseMetadata;
    return { analysis: database.analyses[index], changed: true, action: 'mergeConfigurations', configurations: plan.newConfigurations.map((configuration) => configuration.id) };
  }

  function applyToDraft(database, imported, choice) {
    const conflicts = conflictingAnalyses(database, imported);
    const existing = conflicts[0] || null;
    if (choice === 'keepLocal') return { analysis: existing, changed: false, action: 'keepLocal' };
    if (choice === 'mergeConfigurations') return mergeNewConfigurations(database, imported);
    if (choice === 'acceptImported') {
      if (conflicts.length > 1) throw new Error('Multiple local analyses share IDs or immutable keys with this import. Choose Import as Separate Analysis or resolve the conflicts first.');
      const copy = copyForAccept(imported);
      if (!existing) {
        database.analyses.push(copy);
        SE.Validation.validateDatabase(database);
        return { analysis: database.analyses[database.analyses.length - 1], changed: true, action: 'acceptImported' };
      }
      const index = database.analyses.findIndex((analysis) => analysis.key === existing.key);
      database.analyses[index] = copy;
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
  SE.storage.ConflictManager = { conflictingAnalysis, conflictingAnalyses, differences, planImport, applyToDraft, mergeNewConfigurations, uniqueAnalysisId, recordId, naturalIdentity };
})(typeof window !== 'undefined' ? window : globalThis);
