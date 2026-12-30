(function (global) {
  'use strict';
  const SE = global.SE = global.SE || {};

  class LocalDatabase {
    constructor() {
      this.handle = null;
      this.lastKnownFileModified = null;
      this.saveQueue = Promise.resolve();
      this.fileName = null;
    }

    get fileSystemSupported() {
      return typeof global.showOpenFilePicker === 'function' && typeof global.showSaveFilePicker === 'function';
    }

    newDatabase() {
      this.handle = null;
      this.lastKnownFileModified = null;
      this.fileName = null;
      SE.State.setDatabase(SE.State.createDatabase());
      SE.State.setPersistence({ status: 'New in-memory database; use Save Database to persist it.', dirty: false, mode: 'memory', fileName: null, error: null });
    }

    async verifyPermission(handle, readwrite) {
      if (!handle || !handle.queryPermission) return true;
      const options = { mode: readwrite ? 'readwrite' : 'read' };
      if (await handle.queryPermission(options) === 'granted') return true;
      if (await handle.requestPermission(options) === 'granted') return true;
      return false;
    }

    async open() {
      if (this.fileSystemSupported) {
        try {
          const handles = await global.showOpenFilePicker({ types: [{ description: 'Safety Engineering JSON database', accept: { 'application/json': ['.json'] } }], multiple: false });
          const handle = handles[0];
          const file = await handle.getFile();
          const database = SE.storage.DatabaseMigration.deserialize(await file.text());
          const permitted = await this.verifyPermission(handle, true);
          this.handle = permitted ? handle : null;
          this.fileName = file.name;
          this.lastKnownFileModified = file.lastModified;
          SE.State.setDatabase(database);
          SE.State.setPersistence({ status: permitted ? `Opened ${file.name}; automatic saving enabled.` : `Opened ${file.name} read-only; explicit save required.`, dirty: false, mode: permitted ? 'file' : 'download', fileName: file.name, error: null });
          return database;
        } catch (error) {
          if (error.name === 'AbortError') return null;
          throw error;
        }
      }
      const file = await this.chooseFile();
      if (!file) return null;
      const database = SE.storage.DatabaseMigration.deserialize(await file.text());
      this.handle = null;
      this.fileName = file.name;
      this.lastKnownFileModified = file.lastModified;
      SE.State.setDatabase(database);
      SE.State.setPersistence({ status: `Opened ${file.name}; automatic writing unavailable, use explicit Save Database.`, dirty: false, mode: 'download', fileName: file.name, error: null });
      return database;
    }

    chooseFile() {
      return new Promise((resolve) => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.json,application/json';
        input.onchange = () => resolve(input.files && input.files[0] ? input.files[0] : null);
        input.click();
      });
    }

    async chooseSaveHandle() {
      if (!this.fileSystemSupported) return null;
      const handle = await global.showSaveFilePicker({ suggestedName: this.fileName || 'Safety_Engineering_Database.json', types: [{ description: 'Safety Engineering JSON database', accept: { 'application/json': ['.json'] } }] });
      if (!await this.verifyPermission(handle, true)) throw new Error('Write permission was not granted; the database has not been saved.');
      this.handle = handle;
      this.fileName = handle.name;
      this.lastKnownFileModified = null;
      SE.State.setPersistence({ mode: 'file', fileName: handle.name });
      return handle;
    }

    save() {
      if (!SE.state.database) return Promise.reject(new Error('No database is open.'));
      if (!this.handle && this.fileSystemSupported) {
        return this.chooseSaveHandle().then((handle) => handle ? this.enqueueSave() : this.download()).catch((error) => {
          if (error.name === 'AbortError') {
            SE.State.setPersistence({ status: 'Save cancelled; changes are not persisted.', dirty: true, error: error.message });
            return false;
          }
          throw error;
        });
      }
      return this.handle ? this.enqueueSave() : Promise.resolve(this.download());
    }

    saveCommitted() {
      if (this.handle) return this.enqueueSave();
      SE.State.setPersistence({ status: 'Changes are committed in memory but not persisted. Use Save Database to authorize a file or download JSON.', dirty: true, error: null });
      return Promise.resolve(false);
    }

    enqueueSave() {
      const snapshot = SE.util.clone(SE.state.database);
      SE.State.setPersistence({ status: 'Saving…', error: null });
      const operation = this.saveQueue.then(() => this.writeSnapshot(snapshot));
      this.saveQueue = operation.catch(() => undefined);
      return operation;
    }

    async writeSnapshot(snapshot) {
      try {
        if (!await this.verifyPermission(this.handle, true)) throw new Error('Write permission was not granted.');
        const currentFile = await this.handle.getFile();
        if (this.lastKnownFileModified && currentFile.lastModified !== this.lastKnownFileModified) {
          const conflict = new Error('The local file changed since it was opened. Save As to another file to avoid overwriting external changes.');
          conflict.code = 'FILE_CONFLICT';
          throw conflict;
        }
        const writable = await this.handle.createWritable();
        try {
          await writable.write(SE.storage.DatabaseMigration.serialize(snapshot));
          await writable.close();
        } catch (error) {
          try { await writable.abort(); } catch (abortError) { void abortError; }
          throw error;
        }
        const writtenFile = await this.handle.getFile();
        this.lastKnownFileModified = writtenFile.lastModified;
        this.fileName = writtenFile.name;
        const isLatest = SE.state.database && SE.state.database.databaseMetadata.modifiedAt === snapshot.databaseMetadata.modifiedAt;
        SE.State.setPersistence({ status: isLatest ? `Saved ${writtenFile.name}.` : `Saved ${writtenFile.name}; newer changes are waiting to be saved.`, dirty: !isLatest, mode: 'file', fileName: writtenFile.name, error: null });
        return true;
      } catch (error) {
        SE.State.setPersistence({ status: `Save failed: ${error.message} Changes remain in memory and are not persisted.`, dirty: true, mode: this.handle ? 'file' : 'download', error: error.message });
        throw error;
      }
    }

    download() {
      if (!SE.state.database) throw new Error('No database is open.');
      const json = SE.storage.DatabaseMigration.serialize(SE.state.database);
      const filename = `${SE.util.safeFilename(SE.state.database.databaseMetadata.title)}.json`;
      SE.util.downloadBlob(new Blob([json], { type: 'application/json' }), filename);
      this.fileName = filename;
      SE.State.setPersistence({ status: `Explicit download of ${filename} requested; automatic writing is unavailable.`, dirty: false, mode: 'download', fileName: filename, error: null });
      return true;
    }

    async saveAs() {
      this.handle = null;
      this.lastKnownFileModified = null;
      return this.save();
    }
}

  SE.storage = SE.storage || {};
  SE.storage.LocalDatabase = LocalDatabase;
})(typeof window !== 'undefined' ? window : globalThis);
