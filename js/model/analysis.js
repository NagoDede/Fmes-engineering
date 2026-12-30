(function (global) {
  'use strict';
  const SE = global.SE = global.SE || {};
  SE.model = SE.model || {};

  function create(options) {
    const input = options || {};
    const id = SE.util.normaliseText(input.id);
    const name = SE.util.normaliseText(input.name);
    if (!id) throw new Error('Analysis ID is required.');
    if (!name) throw new Error('Analysis name is required.');
    const timestamp = new Date().toISOString();
    const analysis = {
      key: SE.util.uid('analysis'),
      id,
      name,
      description: input.description || '',
      revision: SE.util.normaliseText(input.revision) || 'A',
      lambdaUnit: input.lambdaUnit || '',
      workingConfigurationKey: null,
      status: 'active',
      createdAt: timestamp,
      modifiedAt: timestamp,
      configurations: [],
      functions: [],
      equipment: [],
      functionEquipmentLinks: [],
      failureModes: [],
      failureModeFunctionLinks: [],
      failureEffects: [],
      fmes: [],
      fmesMemberships: [],
      customParameters: [],
      customParameterValues: [],
      severityScale: [
        { key: SE.util.uid('severity'), label: 'NSE', level: 1, description: 'No safety effect', status: 'active' },
        { key: SE.util.uid('severity'), label: 'MIN', level: 2, description: 'Minor', status: 'active' },
        { key: SE.util.uid('severity'), label: 'MAJ', level: 3, description: 'Major', status: 'active' },
        { key: SE.util.uid('severity'), label: 'HAZ', level: 4, description: 'Hazardous', status: 'active' },
        { key: SE.util.uid('severity'), label: 'CAT', level: 5, description: 'Catastrophic', status: 'active' }
      ],
      probabilityScale: [
        { key: SE.util.uid('probability'), label: 'Extremely improbable', level: 1, description: '', status: 'active' },
        { key: SE.util.uid('probability'), label: 'Extremely remote', level: 2, description: '', status: 'active' },
        { key: SE.util.uid('probability'), label: 'Remote', level: 3, description: '', status: 'active' },
        { key: SE.util.uid('probability'), label: 'Probable', level: 5, description: '', status: 'active' }
      ],
      columnVisibility: {},
      columnWidths: {},
      nextFailureModeNumber: 1,
      nextFmesNumber: 1,
      history: []
    };
    const general = SE.model.Configuration.create(analysis, { id: 'GEN', name: 'GEN', description: 'General configuration' });
    const adasi = SE.model.Configuration.create(analysis, { id: 'ADASI', name: 'ADASI', description: 'ADASI configuration' });
    analysis.workingConfigurationKey = general.key;
    analysis.configurations.push(general, adasi);
    SE.services.History.record(analysis, {
      recordType: 'Analysis',
      recordKey: analysis.key,
      recordId: analysis.id,
      operation: 'Creation',
      newValue: { id: analysis.id, name: analysis.name, revision: analysis.revision },
      details: 'Analysis created with GEN and ADASI configurations.'
    });
    return analysis;
  }

  function update(analysis, changes) {
    const previousValue = { id: analysis.id, name: analysis.name, description: analysis.description, revision: analysis.revision, lambdaUnit: analysis.lambdaUnit };
    if (changes.id !== undefined) {
      const id = SE.util.normaliseText(changes.id);
      if (!id) throw new Error('Analysis ID is required.');
      analysis.id = id;
    }
    if (changes.name !== undefined) {
      const name = SE.util.normaliseText(changes.name);
      if (!name) throw new Error('Analysis name is required.');
      analysis.name = name;
    }
    if (changes.description !== undefined) analysis.description = changes.description;
    if (changes.revision !== undefined) analysis.revision = SE.util.normaliseText(changes.revision);
    if (changes.lambdaUnit !== undefined) analysis.lambdaUnit = changes.lambdaUnit;
    analysis.modifiedAt = new Date().toISOString();
    SE.services.History.record(analysis, {
      recordType: 'Analysis', recordKey: analysis.key, recordId: analysis.id,
      operation: 'Modification', previousValue,
      newValue: { id: analysis.id, name: analysis.name, description: analysis.description, revision: analysis.revision, lambdaUnit: analysis.lambdaUnit }
    });
  }

  function assertUniqueId(database, analysis, analysisKey) {
    const duplicate = database.analyses.find((item) => item.key !== analysisKey && item.id.toLowerCase() === analysis.id.toLowerCase());
    if (duplicate) throw new Error(`Analysis ID ${analysis.id} already exists.`);
  }

  SE.model.Analysis = { create, update, assertUniqueId };
})(typeof window !== 'undefined' ? window : globalThis);
