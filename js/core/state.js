(function (global) {
  'use strict';
  const SE = global.SE = global.SE || {};

  const state = {
    database: null,
    selectedAnalysisKey: null,
    selection: { type: 'welcome', key: null, analysisKey: null },
    ui: {
      expanded: new Set(),
      explorerWidth: 300,
      explorerHidden: false,
      search: '',
      fmeaIncludeSubEquipment: false,
      fmeaShowInactive: false,
      table: {},
      workspaceDrafts: {}
    },
    persistence: {
      status: 'No database open',
      dirty: false,
      mode: 'memory',
      error: null,
      fileName: null
    }
  };

  function createDatabase(title) {
    const timestamp = new Date().toISOString();
    return {
      schema: 'SafetyEngineeringDatabase',
      schemaVersion: 1,
      databaseMetadata: {
        databaseId: SE.util.uid('database'),
        title: title || 'Safety Engineering Database',
        createdAt: timestamp,
        modifiedAt: timestamp,
        revision: '1'
      },
      analyses: []
    };
  }

  function setDatabase(database) {
    state.database = database;
    state.selectedAnalysisKey = database.analyses.length ? database.analyses[0].key : null;
    state.selection = state.selectedAnalysisKey
      ? { type: 'analysis', key: state.selectedAnalysisKey, analysisKey: state.selectedAnalysisKey }
      : { type: 'welcome', key: null, analysisKey: null };
    state.persistence.dirty = false;
    state.persistence.error = null;
    SE.events.emit('database-changed', database);
  }

  function getAnalysis(analysisKey) {
    if (!state.database) return null;
    const key = analysisKey || state.selectedAnalysisKey;
    return state.database.analyses.find((analysis) => analysis.key === key) || null;
  }

  function getSelectedAnalysis() {
    return getAnalysis(state.selection.analysisKey || state.selectedAnalysisKey);
  }

  function getWorkingConfiguration(analysis) {
    const value = analysis || getSelectedAnalysis();
    if (!value) return null;
    return value.configurations.find((configuration) => configuration.key === value.workingConfigurationKey) || null;
  }

  function selectAnalysis(analysisKey) {
    const analysis = getAnalysis(analysisKey);
    if (!analysis) throw new Error('Analysis not found.');
    state.selectedAnalysisKey = analysisKey;
    state.selection = { type: 'analysis', key: analysisKey, analysisKey };
    SE.events.emit('selection-changed', state.selection);
  }

  function setSelection(selection) {
    state.selection = selection;
    if (selection.analysisKey) state.selectedAnalysisKey = selection.analysisKey;
    SE.events.emit('selection-changed', selection);
  }

  function setPersistence(patch) {
    Object.assign(state.persistence, patch);
    SE.events.emit('persistence-changed', state.persistence);
  }

  SE.state = state;
  SE.State = { createDatabase, setDatabase, getAnalysis, getSelectedAnalysis, getWorkingConfiguration, selectAnalysis, setSelection, setPersistence };
})(typeof window !== 'undefined' ? window : globalThis);
