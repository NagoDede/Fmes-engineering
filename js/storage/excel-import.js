(function (global) {
  'use strict';
  const SE = global.SE = global.SE || {};

  function dependencies() {
    const XLSX = global.XLSX || (typeof require === 'function' ? require('../../lib/xlsx.full.min.js') : null);
    if (!XLSX) throw new Error('The bundled XLSX reader is not available.');
    return XLSX;
  }

  function text(value) {
    return value === null || value === undefined ? '' : String(value);
  }

  function required(value, label) {
    const result = text(value).trim();
    if (!result) throw new Error(`${label} is required.`);
    return result;
  }

  function status(value) {
    return text(value).trim().toLowerCase() === 'inactive' ? 'inactive' : 'active';
  }

  function booleanValue(value, defaultValue) {
    const normalized = text(value).trim().toLowerCase();
    if (!normalized) return Boolean(defaultValue);
    if (['true', '1', 'yes', 'y'].includes(normalized)) return true;
    if (['false', '0', 'no', 'n'].includes(normalized)) return false;
    throw new Error(`Invalid boolean value: ${text(value)}`);
  }

  function numericValue(value, label, defaultValue) {
    if (text(value).trim() === '') return defaultValue;
    const result = Number(value);
    if (!Number.isFinite(result)) throw new Error(`${label} must be numeric.`);
    return result;
  }

  function timestamp(value) {
    return text(value).trim() || new Date().toISOString();
  }

  function sheetRows(workbook, name, requiredSheet) {
    const sheet = workbook.Sheets[name];
    if (!sheet) {
      if (requiredSheet === false) return [];
      throw new Error(`Required worksheet ${name} is missing.`);
    }
    return XLSX.utils.sheet_to_json(sheet, { defval: '', raw: false });
  }

  let XLSX;

  function resolveKey(records, keyValue, idValue, label) {
    const key = text(keyValue).trim();
    const id = text(idValue).trim();
    if (key) {
      const byKey = records.find((record) => record.key === key);
      if (byKey) return byKey.key;
    }
    if (id) {
      const byId = records.find((record) => String(record.id || record.label || '').toLowerCase() === id.toLowerCase());
      if (byId) return byId.key;
    }
    throw new Error(`${label} could not be resolved${key ? ` from key ${key}` : ''}${id ? ` from ID ${id}` : ''}.`);
  }

  function optionalResolveKey(records, keyValue, idValue, label) {
    if (!text(keyValue).trim() && !text(idValue).trim()) return null;
    return resolveKey(records, keyValue, idValue, label);
  }

  function parseOptions(value) {
    const normalized = text(value).trim();
    if (!normalized) return [];
    if (normalized.startsWith('[')) {
      const parsed = JSON.parse(normalized);
      if (!Array.isArray(parsed)) throw new Error('Parameter options must be an array.');
      return parsed.map((option) => String(option));
    }
    return normalized.split(/\s*\|\s*/).map((option) => option.trim()).filter(Boolean);
  }

  function parseParameterValue(parameter, value) {
    const normalized = text(value);
    if (parameter.dataType === 'multiselect') {
      if (!normalized.trim()) return [];
      if (normalized.trim().startsWith('[')) {
        const parsed = JSON.parse(normalized);
        if (!Array.isArray(parsed)) throw new Error(`Parameter ${parameter.name} requires an array.`);
        return parsed;
      }
      return normalized.split(/\s*\|\s*/).filter(Boolean);
    }
    if (parameter.dataType === 'boolean') return booleanValue(normalized, false);
    if (parameter.dataType === 'number') return numericValue(normalized, `Parameter ${parameter.name}`, null);
    return normalized;
  }

  function parseHistoryValue(value) {
    const normalized = text(value);
    if (!normalized) return null;
    try { return JSON.parse(normalized); } catch (error) { return normalized; }
  }

  function importLegacyWorkbook(input) {
    XLSX = dependencies();
    const workbook = input && input.Sheets ? input : XLSX.read(input, { type: 'array', cellDates: false });
    const analysisRows = sheetRows(workbook, 'Analysis');
    if (analysisRows.length !== 1) throw new Error('The Analysis worksheet must contain exactly one data row.');
    const analysisRow = analysisRows[0];
    const now = new Date().toISOString();
    const analysis = {
      key: text(analysisRow.AnalysisKey).trim() || SE.util.uid('analysis'),
      id: required(analysisRow.AnalysisID, 'AnalysisID'),
      name: required(analysisRow.Name, 'Analysis name'),
      description: text(analysisRow.Description), revision: text(analysisRow.Revision).trim() || 'A',
      lambdaUnit: text(analysisRow.LambdaUnit), workingConfigurationKey: null,
      status: status(analysisRow.Status), createdAt: timestamp(analysisRow.CreatedAt), modifiedAt: timestamp(analysisRow.ModifiedAt),
      configurations: [], functions: [], equipment: [], functionEquipmentLinks: [], failureModes: [],
      failureModeFunctionLinks: [], failureEffects: [], fmes: [], fmesMemberships: [],
      customParameters: [], customParameterValues: [], severityScale: [], probabilityScale: [],
      columnVisibility: {}, columnWidths: {}, nextFailureModeNumber: 1, nextFmesNumber: 1, history: []
    };

    analysis.severityScale = sheetRows(workbook, 'SeverityScale').map((row) => ({
      key: text(row.SeverityKey).trim() || SE.util.uid('severity'),
      label: required(row.Label, 'Severity label'), level: numericValue(row.Level, 'Severity level', null),
      description: text(row.Description), status: status(row.Status)
    }));
    analysis.probabilityScale = sheetRows(workbook, 'ProbabilityScale').map((row) => ({
      key: text(row.ProbabilityKey).trim() || SE.util.uid('probability'),
      label: required(row.Label, 'Probability label'), level: numericValue(row.Level, 'Probability level', null),
      description: text(row.Description), status: status(row.Status)
    }));

    analysis.configurations = sheetRows(workbook, 'Configurations').map((row) => ({
      key: text(row.ConfigurationKey).trim() || SE.util.uid('configuration'),
      id: required(row.ConfigurationID || row.Name, 'ConfigurationID'), name: text(row.Name).trim() || required(row.ConfigurationID, 'Configuration name'),
      description: text(row.Description), status: status(row.Status), createdAt: timestamp(row.CreatedAt), modifiedAt: timestamp(row.ModifiedAt)
    }));
    analysis.workingConfigurationKey = resolveKey(analysis.configurations, analysisRow.WorkingConfigurationKey, analysisRow.WorkingConfigurationID, 'Working configuration');

    analysis.customParameters = sheetRows(workbook, 'CustomParameters').map((row) => {
      const parameter = {
        key: text(row.ParameterKey).trim() || SE.util.uid('parameter'),
        name: required(row.Name, 'Parameter name'), dataType: required(row.DataType, 'Parameter data type'),
        scope: required(row.Scope, 'Parameter scope'), defaultValue: '', mandatory: booleanValue(row.Mandatory, false),
        status: status(row.Status), displayOrder: numericValue(row.DisplayOrder, 'Parameter display order', 1),
        options: parseOptions(row.Options), createdAt: timestamp(row.CreatedAt), modifiedAt: timestamp(row.ModifiedAt)
      };
      parameter.defaultValue = parseParameterValue(parameter, row.DefaultValue);
      SE.model.Parameters.validateValue(parameter, parameter.defaultValue, false);
      return parameter;
    });

    const functionParents = new Map();
    analysis.functions = sheetRows(workbook, 'Functions').map((row) => {
      const fn = {
        key: text(row.FunctionKey).trim() || SE.util.uid('function'), id: required(row.FunctionID, 'FunctionID'),
        title: required(row.Title, 'Function title'), description: text(row.Description), parentKey: null,
        status: status(row.Status), createdAt: timestamp(row.CreatedAt), modifiedAt: timestamp(row.ModifiedAt)
      };
      functionParents.set(fn.key, { key: row.ParentKey, id: row.ParentID });
      return fn;
    });
    const equipmentParents = new Map();
    analysis.equipment = sheetRows(workbook, 'Equipment').map((row) => {
      const equipment = {
        key: text(row.EquipmentKey).trim() || SE.util.uid('equipment'), id: required(row.EquipmentID, 'EquipmentID'),
        title: required(row.Title, 'Equipment title'), description: text(row.Description), parentKey: null,
        status: status(row.Status), createdAt: timestamp(row.CreatedAt), modifiedAt: timestamp(row.ModifiedAt)
      };
      equipmentParents.set(equipment.key, { key: row.ParentKey, id: row.ParentID });
      return equipment;
    });
    analysis.functions.forEach((fn) => {
      const parent = functionParents.get(fn.key);
      fn.parentKey = optionalResolveKey(analysis.functions, parent.key, parent.id, `Parent of ${fn.id}`);
    });
    analysis.equipment.forEach((equipment) => {
      const parent = equipmentParents.get(equipment.key);
      equipment.parentKey = optionalResolveKey(analysis.equipment, parent.key, parent.id, `Parent of ${equipment.id}`);
    });

    const failureModeOwners = new Map();
    analysis.failureModes = sheetRows(workbook, 'FailureModes').map((row) => {
      const failureMode = {
        key: text(row.FailureModeKey).trim() || SE.util.uid('failure-mode'), id: required(row.FailureModeID, 'FailureModeID'),
        title: required(row.Title, 'Failure mode title'), cause: text(row.Cause), equipmentKey: null,
        localEffects: text(row.LocalEffects), localDetection: text(row.LocalDetection),
        lambda: row.Lambda === '' ? 0 : SE.util.parseLambda(row.Lambda), status: status(row.Status),
        createdAt: timestamp(row.CreatedAt), modifiedAt: timestamp(row.ModifiedAt)
      };
      failureModeOwners.set(failureMode.key, { key: row.OwningEquipmentKey, id: row.OwningEquipmentID });
      return failureMode;
    });
    analysis.failureModes.forEach((failureMode) => {
      const owner = failureModeOwners.get(failureMode.key);
      failureMode.equipmentKey = resolveKey(analysis.equipment, owner.key, owner.id, `Owner of ${failureMode.id}`);
    });

    analysis.functionEquipmentLinks = sheetRows(workbook, 'FunctionEquipmentLinks').map((row) => ({
      key: text(row.LinkKey).trim() || SE.util.uid('function-equipment'),
      functionKey: resolveKey(analysis.functions, row.FunctionKey, row.FunctionID, 'Function/equipment link function'),
      equipmentKey: resolveKey(analysis.equipment, row.EquipmentKey, row.EquipmentID, 'Function/equipment link equipment'),
      status: status(row.Status), createdAt: timestamp(row.CreatedAt), modifiedAt: timestamp(row.ModifiedAt)
    }));
    analysis.failureModeFunctionLinks = sheetRows(workbook, 'FailureModeFunctions').map((row) => ({
      key: text(row.LinkKey).trim() || SE.util.uid('failure-mode-function'),
      failureModeKey: resolveKey(analysis.failureModes, row.FailureModeKey, row.FailureModeID, 'Failure-mode/function link failure mode'),
      functionKey: resolveKey(analysis.functions, row.FunctionKey, row.FunctionID, 'Failure-mode/function link function'),
      status: status(row.Status), createdAt: timestamp(row.CreatedAt), modifiedAt: timestamp(row.ModifiedAt)
    }));

    analysis.failureEffects = sheetRows(workbook, 'FailureEffects').map((row) => ({
      key: text(row.FailureEffectKey).trim() || SE.util.uid('failure-effect'),
      failureModeKey: resolveKey(analysis.failureModes, row.FailureModeKey, row.FailureModeID, 'Failure effect failure mode'),
      configurationKey: resolveKey(analysis.configurations, row.ConfigurationKey, row.ConfigurationID, 'Failure effect configuration'),
      nextHigherEffects: text(row.NextHigherEffects), detection: text(row.Detection), endEffects: text(row.EndEffects),
      severityKey: optionalResolveKey(analysis.severityScale, row.SeverityKey, row.Severity, 'Failure effect severity'),
      probabilityKey: optionalResolveKey(analysis.probabilityScale, row.ProbabilityKey, row.Probability, 'Failure effect probability'),
      status: status(row.Status), createdAt: timestamp(row.CreatedAt), modifiedAt: timestamp(row.ModifiedAt)
    }));

    const fmesScopes = new Map();
    analysis.fmes = sheetRows(workbook, 'FMES').map((row) => {
      const mode = text(row.CalculationMode).trim().toLowerCase() === 'overridden' ? 'override' : 'calculated';
      const fmes = {
        key: text(row.FMESKey).trim() || SE.util.uid('fmes'), id: required(row.FMESID, 'FMESID'),
        title: required(row.Title, 'FMES title'), cause: text(row.Cause),
        configurationKey: resolveKey(analysis.configurations, row.ConfigurationKey, row.ConfigurationID, 'FMES configuration'),
        scopeType: required(row.ScopeType, 'FMES scope type'), scopeKey: null,
        localEffects: text(row.LocalEffects), localDetection: text(row.LocalDetection),
        lambdaMode: mode, overrideLambda: row.OverrideLambda === '' ? null : SE.util.parseLambda(row.OverrideLambda),
        overrideJustification: text(row.OverrideJustification),
        overrideTimestamp: text(row.OverrideTimestamp).trim() || (mode === 'override' ? now : null),
        overrideReference: text(row.OverrideReference), overrideAssumption: text(row.OverrideAssumption),
        overrideReviewer: text(row.OverrideReviewer), overrideRestoredAt: text(row.OverrideRestoredAt).trim() || null,
        nextHigherEffects: text(row.NextHigherEffects), detection: text(row.Detection), endEffects: text(row.EndEffects),
        severityKey: optionalResolveKey(analysis.severityScale, row.SeverityKey, row.Severity, 'FMES severity'),
        probabilityKey: optionalResolveKey(analysis.probabilityScale, row.ProbabilityKey, row.Probability, 'FMES probability'),
        status: status(row.Status), isNewDraft: booleanValue(row.IsNewDraft, false),
        createdAt: timestamp(row.CreatedAt), modifiedAt: timestamp(row.ModifiedAt)
      };
      fmesScopes.set(fmes.key, { key: row.ScopeKey, id: row.ScopeID });
      return fmes;
    });
    analysis.fmes.forEach((fmes) => {
      if (fmes.scopeType === 'analysis') {
        fmes.scopeKey = null;
        return;
      }
      const scope = fmesScopes.get(fmes.key);
      const records = fmes.scopeType === 'equipment' ? analysis.equipment : fmes.scopeType === 'function' ? analysis.functions : [];
      fmes.scopeKey = resolveKey(records, scope.key, scope.id, `FMES ${fmes.id} scope`);
    });
    analysis.fmesMemberships = sheetRows(workbook, 'FMESMemberships').map((row) => ({
      key: text(row.MembershipKey).trim() || SE.util.uid('fmes-membership'),
      fmesKey: resolveKey(analysis.fmes, row.FMESKey, row.FMESID, 'FMES membership FMES'),
      failureModeKey: resolveKey(analysis.failureModes, row.FailureModeKey, row.FailureModeID, 'FMES membership failure mode'),
      status: status(row.Status), createdAt: timestamp(row.CreatedAt), modifiedAt: timestamp(row.ModifiedAt)
    }));

    analysis.customParameterValues = sheetRows(workbook, 'CustomParameterValues').map((row) => {
      const parameter = analysis.customParameters.find((item) => item.key === text(row.ParameterKey).trim()) || analysis.customParameters.find((item) => item.name.toLowerCase() === text(row.ParameterName).trim().toLowerCase());
      if (!parameter) throw new Error(`Custom parameter ${row.ParameterName || row.ParameterKey} could not be resolved.`);
      const recordType = required(row.RecordType, 'Custom value record type');
      const records = { failureMode: analysis.failureModes, failureEffect: analysis.failureEffects, fmes: analysis.fmes, function: analysis.functions, equipment: analysis.equipment }[recordType];
      if (!records) throw new Error(`Unsupported custom value record type: ${recordType}`);
      const recordKey = resolveKey(records, row.RecordKey, row.RecordID, `Custom value ${parameter.name} record`);
      return {
        key: text(row.ParameterValueKey).trim() || SE.util.uid('parameter-value'), parameterKey: parameter.key,
        recordType, recordKey,
        configurationKey: optionalResolveKey(analysis.configurations, row.ConfigurationKey, row.ConfigurationID, 'Custom value configuration'),
        value: parseParameterValue(parameter, row.Value), status: status(row.Status),
        createdAt: timestamp(row.CreatedAt), modifiedAt: timestamp(row.ModifiedAt)
      };
    });

    analysis.history = sheetRows(workbook, 'History').map((row) => ({
      key: text(row.HistoryKey).trim() || SE.util.uid('history'), timestamp: timestamp(row.Timestamp),
      recordType: required(row.RecordType, 'History record type'), recordKey: required(row.RecordKey, 'History record key'),
      recordId: text(row.RecordID), operation: required(row.Operation, 'History operation'),
      previousValue: parseHistoryValue(row.PreviousValue), newValue: parseHistoryValue(row.NewValue), details: text(row.Details)
    }));

    analysis.failureModes.forEach((failureMode) => {
      const match = /^FM-(\d+)$/i.exec(failureMode.id);
      if (match) analysis.nextFailureModeNumber = Math.max(analysis.nextFailureModeNumber, Number(match[1]) + 1);
    });
    analysis.nextFailureModeNumber = Math.max(analysis.nextFailureModeNumber, numericValue(analysisRow.NextFailureModeNumber, 'NextFailureModeNumber', 1));
    analysis.fmes.forEach((fmes) => {
      const match = /^FMES-(\d+)$/i.exec(fmes.id);
      if (match) analysis.nextFmesNumber = Math.max(analysis.nextFmesNumber, Number(match[1]) + 1);
    });
    analysis.nextFmesNumber = Math.max(analysis.nextFmesNumber, numericValue(analysisRow.NextFmesNumber, 'NextFmesNumber', 1));
    SE.services.History.record(analysis, { recordType: 'Analysis', recordKey: analysis.key, recordId: analysis.id, operation: 'XLSXImport', newValue: { id: analysis.id, name: analysis.name, revision: analysis.revision }, details: 'Imported through controlled visible-worksheet mapping.' });
    analysis.modifiedAt = now;
    SE.Validation.validateAnalysis(analysis, null);
    return analysis;
  }

  function importWorkbook(data) {
    const reader = dependencies();
    const workbook = data && data.Sheets ? data : reader.read(data, { type: 'array', cellDates: false });
    if (workbook.Sheets.FMEA && workbook.Sheets.FMES && !workbook.Sheets.FailureModes) return SE.storage.ExcelCompactImport.importWorkbook(workbook);
    return importLegacyWorkbook(workbook);
  }

  async function importFile(file) {
    return importWorkbook(await file.arrayBuffer());
  }

  function remapAnalysisKeys(input) {
    const analysis = SE.util.clone(input);
    const keyMap = new Map();
    const oldAnalysisKey = analysis.key;
    analysis.key = SE.util.uid('analysis');
    keyMap.set(oldAnalysisKey, analysis.key);
    const collections = ['configurations', 'functions', 'equipment', 'functionEquipmentLinks', 'failureModes', 'failureModeFunctionLinks', 'failureEffects', 'fmes', 'fmesMemberships', 'customParameters', 'customParameterValues', 'severityScale', 'probabilityScale', 'history'];
    collections.forEach((collection) => analysis[collection].forEach((record) => {
      const oldKey = record.key;
      const newKey = SE.util.uid(collection.replace(/s$/, ''));
      keyMap.set(oldKey, newKey);
      record.key = newKey;
    }));
    const mapped = (key) => keyMap.get(key) || key || null;
    analysis.workingConfigurationKey = mapped(analysis.workingConfigurationKey);
    [...analysis.functions, ...analysis.equipment].forEach((record) => { record.parentKey = mapped(record.parentKey); });
    analysis.functionEquipmentLinks.forEach((link) => { link.functionKey = mapped(link.functionKey); link.equipmentKey = mapped(link.equipmentKey); });
    analysis.failureModes.forEach((failureMode) => { failureMode.equipmentKey = mapped(failureMode.equipmentKey); });
    analysis.failureModeFunctionLinks.forEach((link) => { link.failureModeKey = mapped(link.failureModeKey); link.functionKey = mapped(link.functionKey); });
    analysis.failureEffects.forEach((effect) => {
      effect.failureModeKey = mapped(effect.failureModeKey); effect.configurationKey = mapped(effect.configurationKey);
      effect.severityKey = mapped(effect.severityKey); effect.probabilityKey = mapped(effect.probabilityKey);
    });
    analysis.fmes.forEach((fmes) => {
      fmes.configurationKey = mapped(fmes.configurationKey); fmes.scopeKey = mapped(fmes.scopeKey);
      fmes.severityKey = mapped(fmes.severityKey); fmes.probabilityKey = mapped(fmes.probabilityKey);
    });
    analysis.fmesMemberships.forEach((membership) => { membership.fmesKey = mapped(membership.fmesKey); membership.failureModeKey = mapped(membership.failureModeKey); });
    analysis.customParameterValues.forEach((value) => {
      value.parameterKey = mapped(value.parameterKey); value.recordKey = mapped(value.recordKey); value.configurationKey = mapped(value.configurationKey);
    });
    analysis.history.forEach((entry) => { entry.recordKey = mapped(entry.recordKey); });
    SE.services.History.record(analysis, { recordType: 'Analysis', recordKey: analysis.key, recordId: analysis.id, operation: 'ImportAsSeparateAnalysis', newValue: { id: analysis.id, name: analysis.name }, details: 'All immutable keys remapped consistently; engineering IDs and relationships preserved.' });
    SE.Validation.validateAnalysis(analysis, null);
    return analysis;
  }

  SE.storage = SE.storage || {};
  SE.storage.ExcelImport = { importWorkbook, importLegacyWorkbook, importFile, remapAnalysisKeys, parseParameterValue, resolveKey };
})(typeof window !== 'undefined' ? window : globalThis);
