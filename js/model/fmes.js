(function (global) {
  'use strict';
  const SE = global.SE = global.SE || {};
  SE.model = SE.model || {};

  function nextId(analysis) {
    return `FMES-${String(analysis.nextFmesNumber).padStart(3, '0')}`;
  }

  function assertScope(analysis, scopeType, scopeKey) {
    if (scopeType === 'analysis') return;
    if (scopeType === 'equipment' && analysis.equipment.some((item) => item.key === scopeKey)) return;
    if (scopeType === 'function' && analysis.functions.some((item) => item.key === scopeKey)) return;
    throw new Error('Valid FMES owning scope is required.');
  }

  function create(analysis, input) {
    const configuration = analysis.configurations.find((item) => item.key === input.configurationKey);
    if (!configuration || configuration.status !== 'active') throw new Error('An active configuration is required for FMES creation.');
    const scopeType = input.scopeType || 'analysis';
    const scopeKey = scopeType === 'analysis' ? null : input.scopeKey;
    assertScope(analysis, scopeType, scopeKey);
    const title = SE.util.normaliseText(input.title);
    if (!title) throw new Error('FMES title is required.');
    const timestamp = new Date().toISOString();
    const fmes = {
      key: SE.util.uid('fmes'), id: nextId(analysis), title,
      cause: input.cause || '', configurationKey: configuration.key,
      scopeType, scopeKey, localEffects: input.localEffects || '', localDetection: input.localDetection || '',
      lambdaMode: 'calculated', overrideLambda: null, overrideJustification: '',
      overrideTimestamp: null, overrideReference: '', overrideAssumption: '', overrideReviewer: '', overrideRestoredAt: null,
      nextHigherEffects: input.nextHigherEffects || '', detection: input.detection || '', endEffects: input.endEffects || '',
      severityKey: input.severityKey || null, probabilityKey: input.probabilityKey || null,
      status: 'active', isNewDraft: true, createdAt: timestamp, modifiedAt: timestamp
    };
    if (fmes.severityKey) SE.model.FailureEffects.assertScaleValue(analysis, 'severityScale', fmes.severityKey);
    if (fmes.probabilityKey) SE.model.FailureEffects.assertScaleValue(analysis, 'probabilityScale', fmes.probabilityKey);
    analysis.fmes.push(fmes);
    analysis.nextFmesNumber += 1;
    SE.services.History.record(analysis, { recordType: 'FMES', recordKey: fmes.key, recordId: fmes.id, operation: 'Creation', newValue: fmes });
    if (input.failureModeKeys) setMemberships(analysis, fmes.key, input.failureModeKeys);
    Object.entries(input.customValues || {}).forEach(([parameterKey, value]) => SE.model.Parameters.setValue(analysis, parameterKey, 'fmes', fmes.key, configuration.key, value));
    return fmes;
  }

  function setMemberships(analysis, fmesKey, failureModeKeys) {
    const fmes = analysis.fmes.find((item) => item.key === fmesKey);
    if (!fmes) throw new Error('FMES not found.');
    const uniqueKeys = [...new Set(failureModeKeys || [])];
    uniqueKeys.forEach((key) => {
      if (!analysis.failureModes.some((failureMode) => failureMode.key === key)) throw new Error('Contributing failure mode not found.');
    });
    const previousValue = analysis.fmesMemberships.filter((membership) => membership.fmesKey === fmesKey && membership.status === 'active').map((membership) => membership.failureModeKey);
    analysis.fmesMemberships.filter((membership) => membership.fmesKey === fmesKey && membership.status === 'active' && !uniqueKeys.includes(membership.failureModeKey)).forEach((membership) => {
      membership.status = 'inactive';
      membership.modifiedAt = new Date().toISOString();
    });
    uniqueKeys.forEach((failureModeKey) => {
      let membership = analysis.fmesMemberships.find((item) => item.fmesKey === fmesKey && item.failureModeKey === failureModeKey);
      if (membership) {
        membership.status = 'active';
        membership.modifiedAt = new Date().toISOString();
      } else {
        membership = { key: SE.util.uid('fmes-membership'), fmesKey, failureModeKey, status: 'active', createdAt: new Date().toISOString(), modifiedAt: new Date().toISOString() };
        analysis.fmesMemberships.push(membership);
      }
    });
    if (uniqueKeys.length || previousValue.length) fmes.isNewDraft = false;
    fmes.modifiedAt = new Date().toISOString();
    SE.services.History.record(analysis, { recordType: 'FMESMembership', recordKey: fmes.key, recordId: fmes.id, operation: 'MembershipChange', previousValue, newValue: uniqueKeys });
    return fmes;
  }

  function update(analysis, fmesKey, changes) {
    const fmes = analysis.fmes.find((item) => item.key === fmesKey);
    if (!fmes) throw new Error('FMES not found.');
    const previousValue = SE.util.clone(fmes);
    if (changes.title !== undefined) {
      const title = SE.util.normaliseText(changes.title);
      if (!title) throw new Error('FMES title is required.');
      fmes.title = title;
    }
    ['cause', 'localEffects', 'localDetection', 'nextHigherEffects', 'detection', 'endEffects'].forEach((field) => {
      if (changes[field] !== undefined) fmes[field] = changes[field];
    });
    if (changes.severityKey !== undefined) {
      SE.model.FailureEffects.assertScaleValue(analysis, 'severityScale', changes.severityKey);
      fmes.severityKey = changes.severityKey || null;
    }
    if (changes.probabilityKey !== undefined) {
      SE.model.FailureEffects.assertScaleValue(analysis, 'probabilityScale', changes.probabilityKey);
      fmes.probabilityKey = changes.probabilityKey || null;
    }
    fmes.modifiedAt = new Date().toISOString();
    if (changes.failureModeKeys) setMemberships(analysis, fmesKey, changes.failureModeKeys);
    Object.entries(changes.customValues || {}).forEach(([parameterKey, value]) => SE.model.Parameters.setValue(analysis, parameterKey, 'fmes', fmes.key, fmes.configurationKey, value));
    SE.services.History.record(analysis, { recordType: 'FMES', recordKey: fmes.key, recordId: fmes.id, operation: 'Modification', previousValue, newValue: SE.util.clone(fmes) });
    return fmes;
  }

  function setOverride(analysis, fmesKey, input) {
    const fmes = analysis.fmes.find((item) => item.key === fmesKey);
    if (!fmes) throw new Error('FMES not found.');
    const justification = SE.util.normaliseText(input.justification);
    if (!justification) throw new Error('Engineering justification is mandatory for a Lambda override.');
    const value = SE.util.parseLambda(input.lambda);
    const previousValue = { lambdaMode: fmes.lambdaMode, overrideLambda: fmes.overrideLambda, overrideJustification: fmes.overrideJustification };
    fmes.lambdaMode = 'override';
    fmes.overrideLambda = value;
    fmes.overrideJustification = justification;
    fmes.overrideTimestamp = new Date().toISOString();
    fmes.overrideReference = input.reference || '';
    fmes.overrideAssumption = input.assumption || '';
    fmes.overrideReviewer = input.reviewer || '';
    fmes.overrideRestoredAt = null;
    fmes.modifiedAt = new Date().toISOString();
    SE.services.History.record(analysis, { recordType: 'FMES', recordKey: fmes.key, recordId: fmes.id, operation: 'LambdaOverride', previousValue, newValue: { lambdaMode: fmes.lambdaMode, overrideLambda: value, overrideJustification: justification, overrideTimestamp: fmes.overrideTimestamp }, details: 'Calculated Lambda continues to be evaluated and preserved alongside the override.' });
    return fmes;
  }

  function restoreAutomatic(analysis, fmesKey) {
    const fmes = analysis.fmes.find((item) => item.key === fmesKey);
    if (!fmes) throw new Error('FMES not found.');
    if (fmes.lambdaMode !== 'override') return fmes;
    const previousValue = { lambdaMode: fmes.lambdaMode, overrideLambda: fmes.overrideLambda, overrideJustification: fmes.overrideJustification };
    fmes.lambdaMode = 'calculated';
    fmes.overrideRestoredAt = new Date().toISOString();
    fmes.modifiedAt = new Date().toISOString();
    SE.services.History.record(analysis, { recordType: 'FMES', recordKey: fmes.key, recordId: fmes.id, operation: 'OverrideRestoration', previousValue, newValue: { lambdaMode: 'calculated', preservedOverride: previousValue, restoredAt: fmes.overrideRestoredAt }, details: 'Automatic calculation restored; historical override fields preserved.' });
    return fmes;
  }

  SE.model.FMES = { nextId, create, update, setMemberships, setOverride, restoreAutomatic, assertScope };
})(typeof window !== 'undefined' ? window : globalThis);
