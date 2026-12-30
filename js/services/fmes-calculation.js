(function (global) {
  'use strict';
  const SE = global.SE = global.SE || {};

  const AGGREGATION_RULE = 'Applied automatic Lambda is the arithmetic sum of active contributing failure-mode Lambda values. This selected aggregation rule is not, by itself, proof of a statistically valid combined event rate; engineering interpretation remains the analyst’s responsibility.';

  function contributingFailureModes(analysis, fmesKey, includeInactive) {
    const memberships = analysis.fmesMemberships.filter((membership) => membership.fmesKey === fmesKey && (includeInactive || membership.status === 'active'));
    return memberships
      .map((membership) => analysis.failureModes.find((failureMode) => failureMode.key === membership.failureModeKey))
      .filter((failureMode) => failureMode && (includeInactive || failureMode.status === 'active'));
  }

  function calculatedLambda(analysis, fmesKey) {
    let sum = 0;
    let compensation = 0;
    contributingFailureModes(analysis, fmesKey).forEach((failureMode) => {
      const value = SE.util.parseLambda(failureMode.lambda);
      const adjusted = value - compensation;
      const next = sum + adjusted;
      compensation = (next - sum) - adjusted;
      sum = next;
    });
    return sum;
  }

  function appliedLambda(analysis, fmesOrKey) {
    const fmes = typeof fmesOrKey === 'string' ? analysis.fmes.find((item) => item.key === fmesOrKey) : fmesOrKey;
    if (!fmes) throw new Error('FMES not found.');
    return fmes.lambdaMode === 'override' ? SE.util.parseLambda(fmes.overrideLambda) : calculatedLambda(analysis, fmes.key);
  }

  function calculationMode(fmes) {
    return fmes.lambdaMode === 'override' ? 'OVERRIDDEN' : 'Calculated';
  }

  SE.services = SE.services || {};
  SE.services.FmesCalculation = { AGGREGATION_RULE, contributingFailureModes, calculatedLambda, appliedLambda, calculationMode };
})(typeof window !== 'undefined' ? window : globalThis);
