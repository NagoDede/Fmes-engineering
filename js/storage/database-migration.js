(function (global) {
  'use strict';
  const SE = global.SE = global.SE || {};

  const CURRENT_SCHEMA_VERSION = 1;
  const COLLECTIONS = ['configurations', 'functions', 'equipment', 'functionEquipmentLinks', 'failureModes', 'failureModeFunctionLinks', 'failureEffects', 'fmes', 'fmesMemberships', 'customParameters', 'customParameterValues', 'severityScale', 'probabilityScale', 'history'];

  function migrate(input) {
    const database = SE.util.clone(input);
    if (!database || typeof database !== 'object') throw new Error('The selected file does not contain a database object.');
    if (database.schema && database.schema !== 'SafetyEngineeringDatabase') throw new Error(`Unsupported database schema: ${database.schema}`);
    if (Number(database.schemaVersion || 0) > CURRENT_SCHEMA_VERSION) throw new Error('This database was created by a newer application version.');
    database.schema = 'SafetyEngineeringDatabase';
    database.databaseMetadata = database.databaseMetadata || {};
    database.databaseMetadata.databaseId = database.databaseMetadata.databaseId || SE.util.uid('database');
    database.databaseMetadata.title = database.databaseMetadata.title || 'Safety Engineering Database';
    database.databaseMetadata.createdAt = database.databaseMetadata.createdAt || new Date().toISOString();
    database.databaseMetadata.modifiedAt = database.databaseMetadata.modifiedAt || new Date().toISOString();
    database.databaseMetadata.revision = database.databaseMetadata.revision || '1';
    database.analyses = Array.isArray(database.analyses) ? database.analyses : [];

    database.analyses.forEach((analysis) => {
      COLLECTIONS.forEach((collection) => { if (!Array.isArray(analysis[collection])) analysis[collection] = []; });
      analysis.columnVisibility = analysis.columnVisibility || {};
      analysis.columnWidths = analysis.columnWidths || {};
      analysis.lambdaUnit = analysis.lambdaUnit || '';
      analysis.status = analysis.status || 'active';
      analysis.revision = analysis.revision || 'A';
      analysis.description = analysis.description || '';
      analysis.nextFailureModeNumber = Number(analysis.nextFailureModeNumber) || 1;
      analysis.nextFmesNumber = Number(analysis.nextFmesNumber) || 1;

      if (!analysis.configurations.length) {
        const general = SE.model.Configuration.create(analysis, { id: 'GEN', name: 'GEN' });
        const adasi = SE.model.Configuration.create(analysis, { id: 'ADASI', name: 'ADASI' });
        analysis.configurations.push(general, adasi);
        analysis.workingConfigurationKey = general.key;
      }
      if (!analysis.workingConfigurationKey || !analysis.configurations.some((configuration) => configuration.key === analysis.workingConfigurationKey)) {
        const active = analysis.configurations.find((configuration) => configuration.status === 'active') || analysis.configurations[0];
        analysis.workingConfigurationKey = active.key;
        active.status = 'active';
      }
      if (!analysis.severityScale.length || !analysis.probabilityScale.length) {
        const defaults = SE.model.Analysis.create({ id: analysis.id, name: analysis.name });
        if (!analysis.severityScale.length) analysis.severityScale = defaults.severityScale;
        if (!analysis.probabilityScale.length) analysis.probabilityScale = defaults.probabilityScale;
      }
      analysis.failureModes.forEach((failureMode) => {
        failureMode.status = failureMode.status || 'active';
        failureMode.lambda = SE.util.parseLambda(failureMode.lambda === undefined ? 0 : failureMode.lambda);
        const match = /^FM-(\d+)$/i.exec(failureMode.id || '');
        if (match) analysis.nextFailureModeNumber = Math.max(analysis.nextFailureModeNumber, Number(match[1]) + 1);
      });
      analysis.fmes.forEach((fmes) => {
        fmes.status = fmes.status || 'active';
        fmes.lambdaMode = fmes.lambdaMode || 'calculated';
        fmes.isNewDraft = Boolean(fmes.isNewDraft);
        fmes.overrideJustification = fmes.overrideJustification || '';
        fmes.overrideReference = fmes.overrideReference || '';
        fmes.overrideAssumption = fmes.overrideAssumption || '';
        fmes.overrideReviewer = fmes.overrideReviewer || '';
        const match = /^FMES-(\d+)$/i.exec(fmes.id || '');
        if (match) analysis.nextFmesNumber = Math.max(analysis.nextFmesNumber, Number(match[1]) + 1);
      });
      analysis.functions.forEach((record) => { record.status = record.status || 'active'; record.parentKey = record.parentKey || null; });
      analysis.equipment.forEach((record) => { record.status = record.status || 'active'; record.parentKey = record.parentKey || null; });
      analysis.failureEffects.forEach((record) => { record.status = record.status || 'active'; });
      analysis.functionEquipmentLinks.forEach((record) => { record.status = record.status || 'active'; });
      analysis.failureModeFunctionLinks.forEach((record) => { record.status = record.status || 'active'; });
      analysis.fmesMemberships.forEach((record) => { record.status = record.status || 'active'; });
      if (Number(database.schemaVersion || 0) < CURRENT_SCHEMA_VERSION) {
        SE.services.History.record(analysis, { recordType: 'Database', recordKey: database.databaseMetadata.databaseId, recordId: database.databaseMetadata.title, operation: 'Migration', previousValue: Number(database.schemaVersion || 0), newValue: CURRENT_SCHEMA_VERSION });
      }
    });
    database.schemaVersion = CURRENT_SCHEMA_VERSION;
    SE.Validation.validateDatabase(database);
    return database;
  }

  function serialize(database) {
    SE.Validation.validateDatabase(database);
    return JSON.stringify(database, null, 2);
  }

  function deserialize(text) {
    let parsed;
    try { parsed = JSON.parse(text); } catch (error) { throw new Error(`Invalid JSON database: ${error.message}`); }
    return migrate(parsed);
  }

  SE.storage = SE.storage || {};
  SE.storage.DatabaseMigration = { CURRENT_SCHEMA_VERSION, migrate, serialize, deserialize };
})(typeof window !== 'undefined' ? window : globalThis);
