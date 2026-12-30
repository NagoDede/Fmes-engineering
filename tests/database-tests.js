'use strict';

const assert = require('node:assert/strict');
const { SE, environment, analysis, commit, richAnalysis } = require('./load-model');

function fakeHandle(options) {
  const settings = options || {};
  let modified = 1;
  let content = '';
  let writes = 0;
  return {
    name: 'test.json',
    queryPermission: async () => 'granted',
    requestPermission: async () => 'granted',
    getFile: async () => ({ name: 'test.json', lastModified: modified, text: async () => content }),
    createWritable: async () => ({
      write: async (data) => {
        if (settings.failWrite) throw new Error('Simulated write failure');
        content = String(data);
        writes += 1;
      },
      close: async () => { modified += 1; },
      abort: async () => undefined
    }),
    setModified(value) { modified = value; },
    content() { return content; },
    writes() { return writes; }
  };
}

module.exports = (test) => {
  test('Atomic engineering transaction rolls back all related changes on failure', () => {
    const value = analysis();
    const fn = SE.model.Functions.create(value, { id: 'EF-001', title: 'Function' });
    const equipment = SE.model.Equipment.create(value, { id: 'EQ-001', title: 'Equipment' });
    assert.throws(() => commit(value, 'BrokenRelationship', (draft) => {
      SE.model.Relationships.attachFunctionEquipment(draft, fn.key, equipment.key);
      draft.failureModes.push({ key: 'broken', id: 'FM-9999', title: 'Broken', equipmentKey: 'missing', lambda: 0, status: 'active' });
    }), /valid equipment owner/);
    const current = SE.State.getAnalysis(value.key);
    assert.equal(current.functionEquipmentLinks.length, 0);
    assert.equal(current.failureModes.length, 0);
  });

  test('History records timestamp, operation, previous and new values without fabricated author', () => {
    const value = analysis();
    const fn = SE.model.Functions.create(value, { id: 'EF-001', title: 'Before' });
    SE.model.Functions.update(value, fn.key, { title: 'After' });
    const entry = value.history.find((item) => item.recordKey === fn.key && item.operation === 'Modification');
    assert.ok(entry.timestamp);
    assert.equal(entry.previousValue.title, 'Before');
    assert.equal(entry.newValue.title, 'After');
    assert.equal(Object.prototype.hasOwnProperty.call(entry, 'author'), false);
  });

  test('JSON save and reopen preserves multiple analyses and engineering relationships', () => {
    const value = richAnalysis();
    const second = SE.model.Analysis.create({ id: 'A-002', name: 'Second' });
    SE.state.database.analyses.push(second);
    const json = SE.storage.DatabaseMigration.serialize(SE.state.database);
    const reopened = SE.storage.DatabaseMigration.deserialize(json);
    assert.equal(reopened.analyses.length, 2);
    const restored = reopened.analyses.find((item) => item.key === value.key);
    assert.equal(restored.failureModes.length, value.failureModes.length);
    assert.equal(restored.functionEquipmentLinks.length, value.functionEquipmentLinks.length);
    assert.equal(restored.fmesMemberships.length, value.fmesMemberships.length);
    assert.equal(SE.Validation.validateDatabase(reopened), true);
  });

  test('Schema migration initializes missing metadata and advances ID sequences', () => {
    const value = analysis();
    const equipment = SE.model.Equipment.create(value, { id: 'EQ-001', title: 'Equipment' });
    SE.model.FailureModes.create(value, { equipmentKey: equipment.key, title: 'Existing' });
    const legacy = SE.util.clone(SE.state.database);
    legacy.schemaVersion = 0;
    legacy.analyses[0].nextFailureModeNumber = 1;
    delete legacy.analyses[0].columnVisibility;
    delete legacy.analyses[0].columnWidths;
    const migrated = SE.storage.DatabaseMigration.migrate(legacy);
    assert.equal(migrated.schemaVersion, 1);
    assert.equal(migrated.analyses[0].nextFailureModeNumber, 2);
    assert.deepEqual(migrated.analyses[0].columnVisibility, {});
    assert.ok(migrated.analyses[0].history.some((entry) => entry.operation === 'Migration'));
  });

  test('Newer schema versions are rejected rather than destructively migrated', () => {
    const value = analysis();
    const database = SE.util.clone(SE.state.database);
    database.schemaVersion = 99;
    assert.throws(() => SE.storage.DatabaseMigration.migrate(database), /newer application version/);
  });

  test('Import conflict Keep Local does not modify local engineering data', () => {
    const local = richAnalysis();
    const imported = SE.util.clone(local);
    imported.name = 'Imported name';
    const database = { schema: 'SafetyEngineeringDatabase', schemaVersion: 1, databaseMetadata: { databaseId: 'db' }, analyses: [local] };
    const result = SE.storage.ConflictManager.applyToDraft(database, imported, 'keepLocal');
    assert.equal(result.changed, false);
    assert.equal(database.analyses[0].name, local.name);
  });

  test('Accept Imported replaces only after an explicit conflict choice', () => {
    const local = richAnalysis();
    const imported = SE.util.clone(local);
    imported.name = 'Accepted imported name';
    const database = { schema: 'SafetyEngineeringDatabase', schemaVersion: 1, databaseMetadata: { databaseId: 'db' }, analyses: [local] };
    const result = SE.storage.ConflictManager.applyToDraft(database, imported, 'acceptImported');
    assert.equal(result.changed, true);
    assert.equal(database.analyses.length, 1);
    assert.equal(database.analyses[0].name, 'Accepted imported name');
  });

  test('Import as separate analysis remaps immutable keys and preserves relationships', () => {
    const local = richAnalysis();
    const separate = SE.storage.ExcelImport.remapAnalysisKeys(local);
    assert.notEqual(separate.key, local.key);
    assert.equal(separate.id, local.id);
    assert.equal(separate.functions.length, local.functions.length);
    assert.equal(separate.failureModes.length, local.failureModes.length);
    assert.equal(separate.fmes.length, local.fmes.length);
    separate.functions.forEach((fn) => assert.notEqual(fn.key, local.functions.find((item) => item.id === fn.id).key));
    separate.failureModes.forEach((failureMode) => assert.ok(separate.equipment.some((equipment) => equipment.key === failureMode.equipmentKey)));
    separate.fmesMemberships.forEach((membership) => {
      assert.ok(separate.fmes.some((fmes) => fmes.key === membership.fmesKey));
      assert.ok(separate.failureModes.some((failureMode) => failureMode.key === membership.failureModeKey));
    });
    assert.equal(SE.Validation.validateAnalysis(separate, null), true);
  });

  test('Committed changes without an authorized file remain dirty and require explicit save', async () => {
    analysis();
    const storage = new SE.storage.LocalDatabase();
    const result = await storage.saveCommitted();
    assert.equal(result, false);
    assert.equal(SE.state.persistence.dirty, true);
    assert.match(SE.state.persistence.status, /not persisted/);
  });

  test('Authorized local file write saves valid JSON and clears dirty status', async () => {
    analysis();
    const storage = new SE.storage.LocalDatabase();
    const handle = fakeHandle();
    storage.handle = handle;
    storage.lastKnownFileModified = 1;
    SE.State.setPersistence({ dirty: true });
    await storage.enqueueSave();
    assert.equal(handle.writes(), 1);
    assert.equal(SE.storage.DatabaseMigration.deserialize(handle.content()).analyses.length, 1);
    assert.equal(SE.state.persistence.dirty, false);
    assert.match(SE.state.persistence.status, /Saved/);
  });

  test('External file modification is detected before overwrite', async () => {
    analysis();
    const storage = new SE.storage.LocalDatabase();
    const handle = fakeHandle();
    storage.handle = handle;
    storage.lastKnownFileModified = 1;
    handle.setModified(5);
    await assert.rejects(storage.enqueueSave(), /changed since it was opened/);
    assert.equal(handle.writes(), 0);
    assert.equal(SE.state.persistence.dirty, true);
    assert.match(SE.state.persistence.status, /Save failed/);
  });

  test('Write failures are reported and never marked as persisted', async () => {
    analysis();
    const storage = new SE.storage.LocalDatabase();
    const handle = fakeHandle({ failWrite: true });
    storage.handle = handle;
    storage.lastKnownFileModified = 1;
    await assert.rejects(storage.enqueueSave(), /Simulated write failure/);
    assert.equal(SE.state.persistence.dirty, true);
    assert.match(SE.state.persistence.status, /not persisted/);
    assert.ok(SE.state.persistence.error);
  });

  test('Conflict review reports metadata and record-level differences', () => {
    const local = richAnalysis();
    const imported = SE.util.clone(local);
    imported.name = 'Different';
    imported.functions[0].title = 'Different function';
    const differences = SE.storage.ConflictManager.differences(local, imported);
    assert.ok(differences.some((difference) => difference.field === 'name'));
    assert.ok(differences.some((difference) => difference.recordType === 'functions'));
  });

  test('Separate import assigns a unique analysis ID and preserves a valid independent key graph', () => {
    const local = richAnalysis();
    const imported = SE.util.clone(local);
    const database = { schema: 'SafetyEngineeringDatabase', schemaVersion: 1, databaseMetadata: { databaseId: 'db' }, analyses: [local] };
    const result = SE.storage.ConflictManager.applyToDraft(database, imported, 'importSeparate');
    assert.equal(database.analyses.length, 2);
    assert.equal(database.analyses[0].id, 'DEMO-001');
    assert.equal(result.analysis.id, 'DEMO-001_2');
    assert.equal(SE.Validation.validateDatabase(database), true);
    const localKeys = new Set([local.key, ...local.functions.map((record) => record.key)]);
    assert.equal(localKeys.has(result.analysis.key), false);
    result.analysis.functions.forEach((fn) => assert.equal(localKeys.has(fn.key), false));
  });

  test('Record-key-only collisions are detected even when analysis ID and key differ', () => {
    const local = richAnalysis();
    const imported = SE.util.clone(local);
    imported.key = SE.util.uid('analysis');
    imported.id = 'DIFFERENT-ANALYSIS';
    const database = { schema: 'SafetyEngineeringDatabase', schemaVersion: 1, databaseMetadata: { databaseId: 'db' }, analyses: [local] };
    assert.equal(SE.storage.ConflictManager.conflictingAnalysis(database, imported).key, local.key);
    const result = SE.storage.ConflictManager.applyToDraft(database, imported, 'importSeparate');
    assert.equal(result.analysis.id, 'DIFFERENT-ANALYSIS');
    assert.equal(SE.Validation.validateDatabase(database), true);
  });

  test('Database validation rejects duplicate immutable record keys across analyses', () => {
    const first = analysis({ id: 'FIRST' });
    SE.model.Functions.create(first, { id: 'EF-001', title: 'Shared key' });
    const second = SE.model.Analysis.create({ id: 'SECOND', name: 'Second' });
    second.functions.push(SE.util.clone(first.functions[0]));
    SE.state.database.analyses.push(second);
    assert.throws(() => SE.Validation.validateDatabase(SE.state.database), /Duplicate immutable key/);
  });
};
