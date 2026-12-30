(function (global) {
  'use strict';
  const SE = global.SE = global.SE || {};

  function assert(condition, message, errors) {
    if (!condition) errors.push(message);
  }

  function uniqueKeys(records, label, errors) {
    const seen = new Set();
    records.forEach((record) => {
      assert(record && record.key, `${label} record has no immutable key.`, errors);
      if (record && record.key) {
        assert(!seen.has(record.key), `${label} has duplicate immutable key ${record.key}.`, errors);
        seen.add(record.key);
      }
      if (record) assert(['active', 'inactive'].includes(record.status) || record.status === undefined, `${label} ${record.id || record.key} has invalid status.`, errors);
    });
  }

  function uniqueEngineeringIds(records, label, errors, configurationKey) {
    const seen = new Set();
    records.forEach((record) => {
      if (configurationKey && record.configurationKey !== configurationKey) return;
      const id = SE.util.normaliseText(record.id).toLowerCase();
      assert(id, `${label} record ${record.key} has no engineering ID.`, errors);
      assert(!seen.has(id), `${label} engineering ID ${record.id} is duplicated${configurationKey ? ' in the configuration' : ''}.`, errors);
      seen.add(id);
    });
  }

  function validateAnalysis(analysis, database) {
    const errors = [];
    assert(analysis && analysis.key && analysis.id && analysis.name, 'Analysis metadata is incomplete.', errors);
    if (!analysis) throw new Error(errors.join('\n'));
    if (database) {
      assert(!database.analyses.some((item) => item.key !== analysis.key && item.id.toLowerCase() === analysis.id.toLowerCase()), `Analysis ID ${analysis.id} already exists.`, errors);
    }
    const collections = {
      configurations: analysis.configurations, functions: analysis.functions, equipment: analysis.equipment,
      functionEquipmentLinks: analysis.functionEquipmentLinks, failureModes: analysis.failureModes,
      failureModeFunctionLinks: analysis.failureModeFunctionLinks, failureEffects: analysis.failureEffects,
      fmes: analysis.fmes, fmesMemberships: analysis.fmesMemberships,
      customParameters: analysis.customParameters, customParameterValues: analysis.customParameterValues,
      severityScale: analysis.severityScale, probabilityScale: analysis.probabilityScale, history: analysis.history
    };
    Object.entries(collections).forEach(([name, records]) => {
      assert(Array.isArray(records), `Analysis collection ${name} is missing.`, errors);
      if (Array.isArray(records)) uniqueKeys(records, name, errors);
    });
    if (errors.length) throw new Error(errors.join('\n'));

    uniqueEngineeringIds(analysis.configurations, 'Configuration', errors);
    uniqueEngineeringIds(analysis.functions, 'Function', errors);
    uniqueEngineeringIds(analysis.equipment, 'Equipment', errors);
    uniqueEngineeringIds(analysis.failureModes, 'Failure mode', errors);
    analysis.configurations.forEach((configuration) => uniqueEngineeringIds(analysis.fmes.filter((fmes) => fmes.configurationKey === configuration.key), `FMES ${configuration.id}`, errors, configuration.key));

    const working = analysis.configurations.find((configuration) => configuration.key === analysis.workingConfigurationKey);
    assert(working && working.status === 'active', 'An active working configuration must be selected.', errors);
    assert(analysis.configurations.some((configuration) => configuration.status === 'active'), 'At least one active configuration is required.', errors);

    [['functions', analysis.functions, 'Function'], ['equipment', analysis.equipment, 'Equipment']].forEach(([name, records, label]) => {
      records.forEach((record) => {
        if (record.parentKey) {
          assert(records.some((parent) => parent.key === record.parentKey), `${label} ${record.id} has missing parent.`, errors);
          try { SE.services.Hierarchy.assertValidParent(records, record.key, record.parentKey); } catch (error) { errors.push(`${label} ${record.id}: ${error.message}`); }
        }
      });
    });

    analysis.functionEquipmentLinks.forEach((link) => {
      assert(analysis.functions.some((record) => record.key === link.functionKey), `Function/equipment link ${link.key} has missing function.`, errors);
      assert(analysis.equipment.some((record) => record.key === link.equipmentKey), `Function/equipment link ${link.key} has missing equipment.`, errors);
    });
    analysis.failureModeFunctionLinks.forEach((link) => {
      assert(analysis.failureModes.some((record) => record.key === link.failureModeKey), `Failure-mode/function link ${link.key} has missing failure mode.`, errors);
      assert(analysis.functions.some((record) => record.key === link.functionKey), `Failure-mode/function link ${link.key} has missing function.`, errors);
    });

    let maximumFailureModeNumber = 0;
    analysis.failureModes.forEach((failureMode) => {
      assert(analysis.equipment.some((equipment) => equipment.key === failureMode.equipmentKey), `Failure mode ${failureMode.id} must have exactly one valid equipment owner.`, errors);
      try { SE.util.parseLambda(failureMode.lambda); } catch (error) { errors.push(`Failure mode ${failureMode.id}: ${error.message}`); }
      const match = /^FM-(\d+)$/i.exec(failureMode.id);
      if (match) maximumFailureModeNumber = Math.max(maximumFailureModeNumber, Number(match[1]));
    });
    assert(Number.isInteger(analysis.nextFailureModeNumber) && analysis.nextFailureModeNumber > maximumFailureModeNumber, 'Failure-mode sequence would permit identifier reuse.', errors);

    const effectPairs = new Set();
    analysis.failureEffects.forEach((effect) => {
      assert(analysis.failureModes.some((record) => record.key === effect.failureModeKey), `Failure effect ${effect.key} has missing failure mode.`, errors);
      assert(analysis.configurations.some((record) => record.key === effect.configurationKey), `Failure effect ${effect.key} has missing configuration.`, errors);
      const pair = `${effect.failureModeKey}:${effect.configurationKey}`;
      assert(!effectPairs.has(pair), `Duplicate failure effect for ${pair}.`, errors);
      effectPairs.add(pair);
      if (effect.severityKey) assert(analysis.severityScale.some((record) => record.key === effect.severityKey), `Failure effect ${effect.key} has missing severity level.`, errors);
      if (effect.probabilityKey) assert(analysis.probabilityScale.some((record) => record.key === effect.probabilityKey), `Failure effect ${effect.key} has missing probability level.`, errors);
    });

    analysis.fmes.forEach((fmes) => {
      assert(analysis.configurations.some((record) => record.key === fmes.configurationKey), `FMES ${fmes.id} has missing configuration.`, errors);
      try { SE.model.FMES.assertScope(analysis, fmes.scopeType, fmes.scopeKey); } catch (error) { errors.push(`FMES ${fmes.id}: ${error.message}`); }
      assert(['calculated', 'override'].includes(fmes.lambdaMode), `FMES ${fmes.id} has invalid Lambda calculation mode.`, errors);
      if (fmes.lambdaMode === 'override') {
        assert(SE.util.normaliseText(fmes.overrideJustification), `FMES ${fmes.id} override requires engineering justification.`, errors);
        assert(fmes.overrideTimestamp, `FMES ${fmes.id} override requires a modification timestamp.`, errors);
        try { SE.util.parseLambda(fmes.overrideLambda); } catch (error) { errors.push(`FMES ${fmes.id}: ${error.message}`); }
      }
      if (fmes.severityKey) assert(analysis.severityScale.some((record) => record.key === fmes.severityKey), `FMES ${fmes.id} has missing severity level.`, errors);
      if (fmes.probabilityKey) assert(analysis.probabilityScale.some((record) => record.key === fmes.probabilityKey), `FMES ${fmes.id} has missing probability level.`, errors);
    });
    analysis.fmesMemberships.forEach((membership) => {
      assert(analysis.fmes.some((record) => record.key === membership.fmesKey), `FMES membership ${membership.key} has missing FMES.`, errors);
      assert(analysis.failureModes.some((record) => record.key === membership.failureModeKey), `FMES membership ${membership.key} has missing failure mode.`, errors);
    });

    analysis.customParameters.forEach((parameter) => {
      assert(SE.model.Parameters.TYPES.includes(parameter.dataType), `Parameter ${parameter.name} has invalid data type.`, errors);
      assert(SE.model.Parameters.SCOPES.includes(parameter.scope), `Parameter ${parameter.name} has invalid scope.`, errors);
    });
    analysis.customParameterValues.forEach((value) => {
      const parameter = analysis.customParameters.find((record) => record.key === value.parameterKey);
      assert(parameter, `Parameter value ${value.key} has missing definition.`, errors);
      if (parameter) {
        try { SE.model.Parameters.validateValue(parameter, value.value, false); } catch (error) { errors.push(`Parameter value ${value.key}: ${error.message}`); }
      }
      const recordCollection = { failureMode: 'failureModes', failureEffect: 'failureEffects', fmes: 'fmes', function: 'functions', equipment: 'equipment' }[value.recordType];
      assert(recordCollection && analysis[recordCollection].some((record) => record.key === value.recordKey), `Parameter value ${value.key} has missing engineering record.`, errors);
    });
    ['severityScale', 'probabilityScale'].forEach((scaleName) => {
      analysis[scaleName].forEach((level) => assert(Number.isFinite(Number(level.level)) && SE.util.normaliseText(level.label), `${scaleName} level ${level.key} is incomplete.`, errors));
    });
    analysis.history.forEach((entry) => assert(entry.timestamp && entry.operation, `History entry ${entry.key} is incomplete.`, errors));

    if (errors.length) throw new Error(errors.join('\n'));
    return true;
  }

  function validateDatabase(database) {
    const errors = [];
    assert(database && database.schema === 'SafetyEngineeringDatabase', 'Invalid database schema.', errors);
    assert(database && Number.isInteger(database.schemaVersion), 'Database schema version is required.', errors);
    assert(database && database.databaseMetadata && database.databaseMetadata.databaseId, 'Database metadata is incomplete.', errors);
    assert(database && Array.isArray(database.analyses), 'Database analyses collection is missing.', errors);
    if (database && Array.isArray(database.analyses)) {
      const ids = new Set();
      const immutableKeys = new Set();
      const collections = ['configurations', 'functions', 'equipment', 'functionEquipmentLinks', 'failureModes', 'failureModeFunctionLinks', 'failureEffects', 'fmes', 'fmesMemberships', 'customParameters', 'customParameterValues', 'severityScale', 'probabilityScale', 'history'];
      database.analyses.forEach((analysis) => {
        const normalizedId = String(analysis.id || '').toLowerCase();
        assert(!ids.has(normalizedId), `Duplicate analysis ID ${analysis.id}.`, errors);
        ids.add(normalizedId);
        assert(!immutableKeys.has(analysis.key), `Duplicate immutable key ${analysis.key} in database.`, errors);
        immutableKeys.add(analysis.key);
        collections.forEach((collection) => {
          if (!Array.isArray(analysis[collection])) return;
          analysis[collection].forEach((record) => {
            assert(!immutableKeys.has(record.key), `Duplicate immutable key ${record.key} in database.`, errors);
            immutableKeys.add(record.key);
          });
        });
        try { validateAnalysis(analysis, database); } catch (error) { errors.push(error.message); }
      });
    }
    if (errors.length) throw new Error(errors.join('\n'));
    return true;
  }

  SE.Validation = { validateAnalysis, validateDatabase };
})(typeof window !== 'undefined' ? window : globalThis);
