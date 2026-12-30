(function (global) {
  'use strict';
  const SE = global.SE = global.SE || {};

  function transact(analysisKey, operation, mutator, historyEntry) {
    const database = SE.state.database;
    if (!database) throw new Error('Open or create a database before editing engineering data.');
    const index = database.analyses.findIndex((analysis) => analysis.key === analysisKey);
    if (index < 0) throw new Error('Analysis not found.');
    const draft = SE.util.clone(database.analyses[index]);
    const result = mutator(draft);
    if (historyEntry) SE.services.History.record(draft, historyEntry);
    draft.modifiedAt = new Date().toISOString();
    SE.Validation.validateAnalysis(draft, database);
    database.analyses[index] = draft;
    database.databaseMetadata.modifiedAt = new Date().toISOString();
    SE.State.setPersistence({ dirty: true, error: null, status: 'Engineering change committed; saving…' });
    SE.events.emit('engineering-committed', { analysisKey, operation, analysis: draft, result });
    SE.events.emit('database-changed', database);
    return result;
  }

  function transactDatabase(operation, mutator) {
    if (!SE.state.database) throw new Error('Open or create a database first.');
    const draft = SE.util.clone(SE.state.database);
    const result = mutator(draft);
    draft.databaseMetadata.modifiedAt = new Date().toISOString();
    SE.Validation.validateDatabase(draft);
    SE.state.database = draft;
    SE.State.setPersistence({ dirty: true, error: null, status: 'Database change committed; saving…' });
    SE.events.emit('engineering-committed', { analysisKey: null, operation, database: draft, result });
    SE.events.emit('database-changed', draft);
    return result;
  }

  SE.Transactions = { transact, transactDatabase };
})(typeof window !== 'undefined' ? window : globalThis);
