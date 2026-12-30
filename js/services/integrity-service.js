(function (global) {
  'use strict';
  const SE = global.SE = global.SE || {};

  function checkDatabase(database) {
    try {
      SE.Validation.validateDatabase(database);
      return { valid: true, errors: [] };
    } catch (error) {
      return { valid: false, errors: error.message.split('\n').filter(Boolean) };
    }
  }

  function assertValid(database) {
    const result = checkDatabase(database);
    if (!result.valid) throw new Error(result.errors.join('\n'));
    return true;
  }

  SE.services = SE.services || {};
  SE.services.Integrity = { checkDatabase, assertValid };
})(typeof window !== 'undefined' ? window : globalThis);
