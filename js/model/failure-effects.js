(function (global) {
  'use strict';
  const SE = global.SE = global.SE || {};
  SE.model = SE.model || {};

  function get(analysis, failureModeKey, configurationKey) {
    return analysis.failureEffects.find((effect) => effect.failureModeKey === failureModeKey && effect.configurationKey === configurationKey) || null;
  }

  function assertScaleValue(analysis, scaleName, key) {
    if (!key) return;
    const scale = analysis[scaleName].find((item) => item.key === key);
    if (!scale) throw new Error('Selected scale level not found.');
    if (scale.status !== 'active') throw new Error('Selected scale level is inactive; choose an active level or reassign the assessment.');
  }

  function update(analysis, failureModeKey, configurationKey, changes) {
    if (!analysis.failureModes.some((failureMode) => failureMode.key === failureModeKey)) throw new Error('Failure mode not found.');
    if (!analysis.configurations.some((configuration) => configuration.key === configurationKey)) throw new Error('Configuration not found.');
    let effect = get(analysis, failureModeKey, configurationKey);
    const previousValue = effect ? SE.util.clone(effect) : null;
    if (!effect) {
      const timestamp = new Date().toISOString();
      effect = {
        key: SE.util.uid('failure-effect'), failureModeKey, configurationKey,
        nextHigherEffects: '', detection: '', endEffects: '', severityKey: null, probabilityKey: null,
        status: 'active', createdAt: timestamp, modifiedAt: timestamp
      };
      analysis.failureEffects.push(effect);
    }
    ['nextHigherEffects', 'detection', 'endEffects'].forEach((field) => {
      if (changes[field] !== undefined) effect[field] = changes[field];
    });
    if (changes.severityKey !== undefined) {
      assertScaleValue(analysis, 'severityScale', changes.severityKey);
      effect.severityKey = changes.severityKey || null;
    }
    if (changes.probabilityKey !== undefined) {
      assertScaleValue(analysis, 'probabilityScale', changes.probabilityKey);
      effect.probabilityKey = changes.probabilityKey || null;
    }
    effect.modifiedAt = new Date().toISOString();
    Object.entries(changes.customValues || {}).forEach(([parameterKey, value]) => SE.model.Parameters.setValue(analysis, parameterKey, 'failureEffect', effect.key, configurationKey, value));
    SE.services.History.record(analysis, { recordType: 'FailureEffect', recordKey: effect.key, recordId: analysis.failureModes.find((item) => item.key === failureModeKey).id, operation: previousValue ? 'Modification' : 'Creation', previousValue, newValue: SE.util.clone(effect), details: `Configuration ${configurationKey}` });
    return effect;
  }

  SE.model.FailureEffects = { get, update, assertScaleValue };
})(typeof window !== 'undefined' ? window : globalThis);
