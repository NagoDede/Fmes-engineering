(function (global) {
  'use strict';
  const SE = global.SE = global.SE || {};
  SE.model = SE.model || {};

  function assertUniqueName(analysis, name, excludeKey) {
    if (analysis.configurations.some((configuration) => configuration.key !== excludeKey && configuration.id.toLowerCase() === name.toLowerCase())) {
      throw new Error(`Configuration ${name} already exists.`);
    }
  }

  function create(analysis, input) {
    const name = SE.util.normaliseText(input.name || input.id);
    if (!name) throw new Error('Configuration name is required.');
    assertUniqueName(analysis, name, null);
    const timestamp = new Date().toISOString();
    return {
      key: SE.util.uid('configuration'), id: name, name,
      description: input.description || '', status: 'active',
      createdAt: timestamp, modifiedAt: timestamp
    };
  }

  function add(analysis, input) {
    const configuration = create(analysis, input);
    analysis.configurations.push(configuration);
    SE.services.History.record(analysis, { recordType: 'Configuration', recordKey: configuration.key, recordId: configuration.id, operation: 'Creation', newValue: configuration });
    return configuration;
  }

  function duplicate(analysis, sourceKey, newName) {
    const source = analysis.configurations.find((configuration) => configuration.key === sourceKey);
    if (!source) throw new Error('Source configuration not found.');
    const name = SE.util.normaliseText(newName);
    if (!name) throw new Error('New configuration name is required.');
    assertUniqueName(analysis, name, null);
    const timestamp = new Date().toISOString();
    const target = { ...SE.util.clone(source), key: SE.util.uid('configuration'), id: name, name, status: 'active', createdAt: timestamp, modifiedAt: timestamp };
    analysis.configurations.push(target);

    const effectMap = new Map();
    analysis.failureEffects.filter((effect) => effect.configurationKey === sourceKey).forEach((effect) => {
      const copy = { ...SE.util.clone(effect), key: SE.util.uid('failure-effect'), configurationKey: target.key, createdAt: timestamp, modifiedAt: timestamp };
      effectMap.set(effect.key, copy);
      analysis.failureEffects.push(copy);
    });

    const fmesMap = new Map();
    analysis.fmes.filter((fmes) => fmes.configurationKey === sourceKey).forEach((fmes) => {
      const copy = { ...SE.util.clone(fmes), key: SE.util.uid('fmes'), configurationKey: target.key, createdAt: timestamp, modifiedAt: timestamp };
      fmesMap.set(fmes.key, copy);
      analysis.fmes.push(copy);
    });
    analysis.fmesMemberships.filter((membership) => fmesMap.has(membership.fmesKey)).forEach((membership) => {
      analysis.fmesMemberships.push({ ...SE.util.clone(membership), key: SE.util.uid('fmes-membership'), fmesKey: fmesMap.get(membership.fmesKey).key, createdAt: timestamp, modifiedAt: timestamp });
    });

    effectMap.forEach((copy, oldKey) => SE.model.Parameters.copyValues(analysis, { recordType: 'failureEffect', recordKey: oldKey, configurationKey: sourceKey }, { recordType: 'failureEffect', recordKey: copy.key, configurationKey: target.key }));
    fmesMap.forEach((copy, oldKey) => SE.model.Parameters.copyValues(analysis, { recordType: 'fmes', recordKey: oldKey, configurationKey: sourceKey }, { recordType: 'fmes', recordKey: copy.key, configurationKey: target.key }));

    SE.services.History.record(analysis, { recordType: 'Configuration', recordKey: target.key, recordId: target.id, operation: 'Duplication', previousValue: source.id, newValue: target.id, details: `Copied ${effectMap.size} failure assessments and ${fmesMap.size} FMES records with new immutable keys.` });
    return target;
  }

  function rename(analysis, configurationKey, newName) {
    const configuration = analysis.configurations.find((item) => item.key === configurationKey);
    if (!configuration) throw new Error('Configuration not found.');
    const name = SE.util.normaliseText(newName);
    if (!name) throw new Error('Configuration name is required.');
    assertUniqueName(analysis, name, configurationKey);
    const previousValue = configuration.name;
    configuration.name = name;
    configuration.id = name;
    configuration.modifiedAt = new Date().toISOString();
    SE.services.History.record(analysis, { recordType: 'Configuration', recordKey: configuration.key, recordId: name, operation: 'Rename', previousValue, newValue: name });
    return configuration;
  }

  function setStatus(analysis, configurationKey, status) {
    const configuration = analysis.configurations.find((item) => item.key === configurationKey);
    if (!configuration) throw new Error('Configuration not found.');
    if (status === 'inactive' && analysis.workingConfigurationKey === configurationKey) throw new Error('Select another working configuration before inactivating this configuration.');
    if (status === 'inactive' && analysis.configurations.filter((item) => item.status === 'active').length <= 1) throw new Error('At least one active configuration is required.');
    const previousValue = configuration.status;
    configuration.status = status;
    configuration.modifiedAt = new Date().toISOString();
    SE.services.History.record(analysis, { recordType: 'Configuration', recordKey: configuration.key, recordId: configuration.id, operation: status === 'active' ? 'Reactivation' : 'Inactivation', previousValue, newValue: status });
  }

  function selectWorking(analysis, configurationKey) {
    const configuration = analysis.configurations.find((item) => item.key === configurationKey);
    if (!configuration) throw new Error('Configuration not found.');
    if (configuration.status !== 'active') throw new Error('The working configuration must be active.');
    const previousValue = analysis.workingConfigurationKey;
    analysis.workingConfigurationKey = configurationKey;
    analysis.modifiedAt = new Date().toISOString();
    SE.services.History.record(analysis, { recordType: 'Analysis', recordKey: analysis.key, recordId: analysis.id, operation: 'WorkingConfigurationChange', previousValue, newValue: configurationKey, details: configuration.id });
    return configuration;
  }

  SE.model.Configuration = { create, add, duplicate, rename, setStatus, selectWorking };
})(typeof window !== 'undefined' ? window : globalThis);
