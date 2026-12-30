(function (global) {
  'use strict';
  const SE = global.SE = global.SE || {};
  SE.ui = SE.ui || {};

  class FmesTable extends SE.ui.EngineeringTable {
    constructor(container, options) {
      super(container, { ...options, storageKey: 'fmes' });
    }

    static getRecords(analysis, context) {
      const configurationKey = context.configurationKey || analysis.workingConfigurationKey;
      return analysis.fmes.filter((fmes) => fmes.configurationKey === configurationKey && (context.showInactive || fmes.status === 'active') && (!context.fmesKey || fmes.key === context.fmesKey)).sort((a, b) => SE.util.compareIds(a.id, b.id));
    }

    getRecords(context) {
      return FmesTable.getRecords(this.options.analysis, context);
    }

    getColumns() {
      const columns = [
        { key: 'id', label: 'FMES ID', width: 130 },
        { key: 'title', label: 'FMES Title', width: 210 },
        { key: 'cause', label: 'Cause', width: 220 },
        { key: 'contributors', label: 'Contributing Failure Modes', width: 230 },
        { key: 'localEffects', label: 'Local Effects', width: 220 },
        { key: 'localDetection', label: 'Local Detection', width: 200 },
        { key: 'calculatedLambda', label: 'Calculated Lambda', width: 150 },
        { key: 'appliedLambda', label: 'Applied Lambda', width: 150 },
        { key: 'calculationMode', label: 'Calculation Mode', width: 150 },
        { key: 'overrideJustification', label: 'Override Justification', width: 230 },
        { key: 'nextHigherEffects', label: 'Next Higher Effects', width: 220 },
        { key: 'detection', label: 'Detection', width: 200 },
        { key: 'endEffects', label: 'End Effects', width: 220 },
        { key: 'severity', label: 'Severity', width: 120 },
        { key: 'probability', label: 'Probability', width: 150 }
      ];
      SE.model.Parameters.definitions(this.options.analysis, 'fmes', false).forEach((parameter) => columns.push({ key: `customFmes:${parameter.key}`, label: `FMES: ${parameter.name}`, width: 170 }));
      return columns;
    }

    getRow(fmes) {
      const analysis = this.options.analysis;
      const contributors = SE.services.FmesCalculation.contributingFailureModes(analysis, fmes.key).map((failureMode) => `${failureMode.id} — ${failureMode.title}`);
      const severity = analysis.severityScale.find((level) => level.key === fmes.severityKey);
      const probability = analysis.probabilityScale.find((level) => level.key === fmes.probabilityKey);
      const row = {
        id: fmes.id, title: fmes.title, cause: fmes.cause, contributors,
        localEffects: fmes.localEffects, localDetection: fmes.localDetection,
        calculatedLambda: SE.util.formatLambda(SE.services.FmesCalculation.calculatedLambda(analysis, fmes.key)),
        appliedLambda: SE.util.formatLambda(SE.services.FmesCalculation.appliedLambda(analysis, fmes)),
        calculationMode: SE.services.FmesCalculation.calculationMode(fmes),
        overrideJustification: fmes.lambdaMode === 'override' ? fmes.overrideJustification : '',
        nextHigherEffects: fmes.nextHigherEffects, detection: fmes.detection, endEffects: fmes.endEffects,
        severity: severity ? `${severity.label} (${severity.level})` : '',
        probability: probability ? `${probability.label} (${probability.level})` : ''
      };
      SE.model.Parameters.definitions(analysis, 'fmes', false).forEach((parameter) => {
        row[`customFmes:${parameter.key}`] = SE.model.Parameters.getValue(analysis, parameter.key, 'fmes', fmes.key, fmes.configurationKey);
      });
      return row;
    }

    rowClass(fmes) {
      return fmes.lambdaMode === 'override' ? 'override-row' : '';
    }
  }

  SE.ui.FmesTable = FmesTable;
})(typeof window !== 'undefined' ? window : globalThis);
