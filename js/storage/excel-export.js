(function (global) {
  'use strict';
  const SE = global.SE = global.SE || {};

  function dependencies() {
    const XLSX = global.XLSX || (typeof require === 'function' ? require('../../lib/xlsx.full.min.js') : null);
    const JSZip = global.JSZip || (typeof require === 'function' ? require('../../lib/jszip.min.js') : null);
    if (!XLSX || !JSZip) throw new Error('Bundled XLSX libraries are not available.');
    return { XLSX, JSZip };
  }

  function text(value) {
    return value === null || value === undefined ? '' : String(value);
  }

  function exportLambda(value) {
    if (value === null || value === undefined || value === '') return '';
    const number = SE.util.parseLambda(value);
    return number === 0 ? '0' : number.toExponential().toUpperCase();
  }

  function idOf(records, key) {
    const record = records.find((item) => item.key === key);
    return record ? record.id || record.label || '' : '';
  }

  function labelOf(records, key) {
    const record = records.find((item) => item.key === key);
    return record ? record.label || '' : '';
  }

  function parameterValue(value) {
    if (Array.isArray(value)) return JSON.stringify(value);
    if (value === null || value === undefined) return '';
    return value;
  }

  function rowsForAnalysis(analysis) {
    const working = analysis.configurations.find((configuration) => configuration.key === analysis.workingConfigurationKey);
    return [{
      AnalysisKey: analysis.key, AnalysisID: analysis.id, Name: analysis.name,
      Description: analysis.description, Revision: analysis.revision, LambdaUnit: analysis.lambdaUnit,
      WorkingConfigurationKey: analysis.workingConfigurationKey, WorkingConfigurationID: working ? working.id : '',
      Status: analysis.status, CreatedAt: analysis.createdAt, ModifiedAt: analysis.modifiedAt,
      NextFailureModeNumber: analysis.nextFailureModeNumber, NextFmesNumber: analysis.nextFmesNumber,
      SchemaVersion: 1
    }];
  }

  const definitions = {
    Analysis: {
      columns: ['AnalysisKey', 'AnalysisID', 'Name', 'Description', 'Revision', 'LambdaUnit', 'WorkingConfigurationKey', 'WorkingConfigurationID', 'Status', 'CreatedAt', 'ModifiedAt', 'NextFailureModeNumber', 'NextFmesNumber', 'SchemaVersion'],
      rows: rowsForAnalysis,
      wrap: ['Description']
    },
    Configurations: {
      columns: ['ConfigurationKey', 'ConfigurationID', 'Name', 'Description', 'Status', 'CreatedAt', 'ModifiedAt'],
      rows: (a) => a.configurations.map((r) => ({ ConfigurationKey: r.key, ConfigurationID: r.id, Name: r.name, Description: r.description, Status: r.status, CreatedAt: r.createdAt, ModifiedAt: r.modifiedAt })),
      wrap: ['Description']
    },
    Functions: {
      columns: ['FunctionKey', 'FunctionID', 'Title', 'Description', 'ParentKey', 'ParentID', 'Status', 'CreatedAt', 'ModifiedAt'],
      rows: (a) => a.functions.map((r) => ({ FunctionKey: r.key, FunctionID: r.id, Title: r.title, Description: r.description, ParentKey: r.parentKey || '', ParentID: idOf(a.functions, r.parentKey), Status: r.status, CreatedAt: r.createdAt, ModifiedAt: r.modifiedAt })),
      wrap: ['Description']
    },
    Equipment: {
      columns: ['EquipmentKey', 'EquipmentID', 'Title', 'Description', 'ParentKey', 'ParentID', 'Status', 'CreatedAt', 'ModifiedAt'],
      rows: (a) => a.equipment.map((r) => ({ EquipmentKey: r.key, EquipmentID: r.id, Title: r.title, Description: r.description, ParentKey: r.parentKey || '', ParentID: idOf(a.equipment, r.parentKey), Status: r.status, CreatedAt: r.createdAt, ModifiedAt: r.modifiedAt })),
      wrap: ['Description']
    },
    FunctionEquipmentLinks: {
      columns: ['LinkKey', 'FunctionKey', 'FunctionID', 'EquipmentKey', 'EquipmentID', 'Status', 'CreatedAt', 'ModifiedAt'],
      rows: (a) => a.functionEquipmentLinks.map((r) => ({ LinkKey: r.key, FunctionKey: r.functionKey, FunctionID: idOf(a.functions, r.functionKey), EquipmentKey: r.equipmentKey, EquipmentID: idOf(a.equipment, r.equipmentKey), Status: r.status, CreatedAt: r.createdAt, ModifiedAt: r.modifiedAt })),
      wrap: []
    },
    FailureModes: {
      columns: ['FailureModeKey', 'FailureModeID', 'Title', 'Cause', 'OwningEquipmentKey', 'OwningEquipmentID', 'LocalEffects', 'LocalDetection', 'Lambda', 'LambdaUnit', 'Status', 'CreatedAt', 'ModifiedAt'],
      rows: (a) => a.failureModes.map((r) => ({ FailureModeKey: r.key, FailureModeID: r.id, Title: r.title, Cause: r.cause, OwningEquipmentKey: r.equipmentKey, OwningEquipmentID: idOf(a.equipment, r.equipmentKey), LocalEffects: r.localEffects, LocalDetection: r.localDetection, Lambda: exportLambda(r.lambda), LambdaUnit: a.lambdaUnit, Status: r.status, CreatedAt: r.createdAt, ModifiedAt: r.modifiedAt })),
      wrap: ['Title', 'Cause', 'LocalEffects', 'LocalDetection', 'LambdaUnit']
    },
    FailureModeFunctions: {
      columns: ['LinkKey', 'FailureModeKey', 'FailureModeID', 'FunctionKey', 'FunctionID', 'Status', 'CreatedAt', 'ModifiedAt'],
      rows: (a) => a.failureModeFunctionLinks.map((r) => ({ LinkKey: r.key, FailureModeKey: r.failureModeKey, FailureModeID: idOf(a.failureModes, r.failureModeKey), FunctionKey: r.functionKey, FunctionID: idOf(a.functions, r.functionKey), Status: r.status, CreatedAt: r.createdAt, ModifiedAt: r.modifiedAt })),
      wrap: []
    },
    FailureEffects: {
      columns: ['FailureEffectKey', 'FailureModeKey', 'FailureModeID', 'ConfigurationKey', 'ConfigurationID', 'NextHigherEffects', 'Detection', 'EndEffects', 'SeverityKey', 'Severity', 'ProbabilityKey', 'Probability', 'Status', 'CreatedAt', 'ModifiedAt'],
      rows: (a) => a.failureEffects.map((r) => ({ FailureEffectKey: r.key, FailureModeKey: r.failureModeKey, FailureModeID: idOf(a.failureModes, r.failureModeKey), ConfigurationKey: r.configurationKey, ConfigurationID: idOf(a.configurations, r.configurationKey), NextHigherEffects: r.nextHigherEffects, Detection: r.detection, EndEffects: r.endEffects, SeverityKey: r.severityKey || '', Severity: labelOf(a.severityScale, r.severityKey), ProbabilityKey: r.probabilityKey || '', Probability: labelOf(a.probabilityScale, r.probabilityKey), Status: r.status, CreatedAt: r.createdAt, ModifiedAt: r.modifiedAt })),
      wrap: ['NextHigherEffects', 'Detection', 'EndEffects']
    },
    FMES: {
      columns: ['FMESKey', 'FMESID', 'Title', 'Cause', 'ConfigurationKey', 'ConfigurationID', 'ScopeType', 'ScopeKey', 'ScopeID', 'LocalEffects', 'LocalDetection', 'CalculatedLambda', 'AppliedLambda', 'CalculationMode', 'OverrideLambda', 'OverrideJustification', 'OverrideTimestamp', 'OverrideReference', 'OverrideAssumption', 'OverrideReviewer', 'OverrideRestoredAt', 'NextHigherEffects', 'Detection', 'EndEffects', 'SeverityKey', 'Severity', 'ProbabilityKey', 'Probability', 'Status', 'IsNewDraft', 'CreatedAt', 'ModifiedAt'],
      rows: (a) => a.fmes.map((r) => {
        const scopeRecords = r.scopeType === 'equipment' ? a.equipment : r.scopeType === 'function' ? a.functions : [];
        return {
          FMESKey: r.key, FMESID: r.id, Title: r.title, Cause: r.cause,
          ConfigurationKey: r.configurationKey, ConfigurationID: idOf(a.configurations, r.configurationKey),
          ScopeType: r.scopeType, ScopeKey: r.scopeKey || '', ScopeID: r.scopeType === 'analysis' ? 'Analysis' : idOf(scopeRecords, r.scopeKey),
          LocalEffects: r.localEffects, LocalDetection: r.localDetection,
          CalculatedLambda: exportLambda(SE.services.FmesCalculation.calculatedLambda(a, r.key)),
          AppliedLambda: exportLambda(SE.services.FmesCalculation.appliedLambda(a, r)),
          CalculationMode: SE.services.FmesCalculation.calculationMode(r),
          OverrideLambda: r.overrideLambda === null || r.overrideLambda === undefined ? '' : exportLambda(r.overrideLambda),
          OverrideJustification: r.overrideJustification, OverrideTimestamp: r.overrideTimestamp || '',
          OverrideReference: r.overrideReference, OverrideAssumption: r.overrideAssumption,
          OverrideReviewer: r.overrideReviewer, OverrideRestoredAt: r.overrideRestoredAt || '',
          NextHigherEffects: r.nextHigherEffects, Detection: r.detection, EndEffects: r.endEffects,
          SeverityKey: r.severityKey || '', Severity: labelOf(a.severityScale, r.severityKey),
          ProbabilityKey: r.probabilityKey || '', Probability: labelOf(a.probabilityScale, r.probabilityKey),
          Status: r.status, IsNewDraft: Boolean(r.isNewDraft), CreatedAt: r.createdAt, ModifiedAt: r.modifiedAt
        };
      }),
      wrap: ['Title', 'Cause', 'LocalEffects', 'LocalDetection', 'OverrideJustification', 'OverrideReference', 'OverrideAssumption', 'NextHigherEffects', 'Detection', 'EndEffects']
    },
    FMESMemberships: {
      columns: ['MembershipKey', 'FMESKey', 'FMESID', 'FailureModeKey', 'FailureModeID', 'Status', 'CreatedAt', 'ModifiedAt'],
      rows: (a) => a.fmesMemberships.map((r) => ({ MembershipKey: r.key, FMESKey: r.fmesKey, FMESID: idOf(a.fmes, r.fmesKey), FailureModeKey: r.failureModeKey, FailureModeID: idOf(a.failureModes, r.failureModeKey), Status: r.status, CreatedAt: r.createdAt, ModifiedAt: r.modifiedAt })),
      wrap: []
    },
    CustomParameters: {
      columns: ['ParameterKey', 'Name', 'DataType', 'Scope', 'DefaultValue', 'Mandatory', 'Status', 'DisplayOrder', 'Options', 'CreatedAt', 'ModifiedAt'],
      rows: (a) => a.customParameters.map((r) => ({ ParameterKey: r.key, Name: r.name, DataType: r.dataType, Scope: r.scope, DefaultValue: parameterValue(r.defaultValue), Mandatory: Boolean(r.mandatory), Status: r.status, DisplayOrder: r.displayOrder, Options: (r.options || []).join(' | '), CreatedAt: r.createdAt, ModifiedAt: r.modifiedAt })),
      wrap: ['DefaultValue', 'Options']
    },
    CustomParameterValues: {
      columns: ['ParameterValueKey', 'ParameterKey', 'ParameterName', 'RecordType', 'RecordKey', 'RecordID', 'ConfigurationKey', 'ConfigurationID', 'Value', 'Status', 'CreatedAt', 'ModifiedAt'],
      rows: (a) => a.customParameterValues.map((r) => {
        const parameter = a.customParameters.find((item) => item.key === r.parameterKey);
        const recordCollection = { failureMode: a.failureModes, failureEffect: a.failureEffects, fmes: a.fmes, function: a.functions, equipment: a.equipment }[r.recordType] || [];
        return {
          ParameterValueKey: r.key, ParameterKey: r.parameterKey, ParameterName: parameter ? parameter.name : '',
          RecordType: r.recordType, RecordKey: r.recordKey, RecordID: idOf(recordCollection, r.recordKey),
          ConfigurationKey: r.configurationKey || '', ConfigurationID: idOf(a.configurations, r.configurationKey),
          Value: parameterValue(r.value), Status: r.status, CreatedAt: r.createdAt, ModifiedAt: r.modifiedAt
        };
      }),
      wrap: ['Value']
    },
    SeverityScale: {
      columns: ['SeverityKey', 'Label', 'Level', 'Description', 'Status'],
      rows: (a) => a.severityScale.map((r) => ({ SeverityKey: r.key, Label: r.label, Level: r.level, Description: r.description || '', Status: r.status })),
      wrap: ['Description']
    },
    ProbabilityScale: {
      columns: ['ProbabilityKey', 'Label', 'Level', 'Description', 'Status'],
      rows: (a) => a.probabilityScale.map((r) => ({ ProbabilityKey: r.key, Label: r.label, Level: r.level, Description: r.description || '', Status: r.status })),
      wrap: ['Description']
    },
    History: {
      columns: ['HistoryKey', 'Timestamp', 'RecordType', 'RecordKey', 'RecordID', 'Operation', 'PreviousValue', 'NewValue', 'Details'],
      rows: (a) => a.history.map((r) => ({ HistoryKey: r.key, Timestamp: r.timestamp, RecordType: r.recordType, RecordKey: r.recordKey, RecordID: r.recordId, Operation: r.operation, PreviousValue: JSON.stringify(r.previousValue), NewValue: JSON.stringify(r.newValue), Details: r.details })),
      wrap: ['PreviousValue', 'NewValue', 'Details']
    }
  };

  function buildLegacyWorkbook(analysis) {
    const { XLSX } = dependencies();
    SE.Validation.validateAnalysis(analysis, null);
    const workbook = XLSX.utils.book_new();
    workbook.Props = { Title: `Safety Engineering - ${analysis.id}`, Subject: 'FMEA and FMES engineering exchange', Author: '', CreatedDate: new Date(analysis.createdAt) };
    const readme = XLSX.utils.aoa_to_sheet([
      ['Safety Engineering', 'Editable FMEA/FMES exchange workbook'],
      ['Analysis ID', analysis.id], ['Analysis revision', analysis.revision],
      ['Working configuration', idOf(analysis.configurations, analysis.workingConfigurationKey)],
      ['Lambda unit', analysis.lambdaUnit || 'Not defined'],
      ['FMES aggregation rule', SE.services.FmesCalculation.AGGREGATION_RULE],
      ['Editing rule', 'Visible worksheets are the controlled import mapping. Keep key columns unchanged when editing existing records; engineering IDs can be used to resolve relationships.'],
      ['Override rule', 'CalculationMode, CalculatedLambda, AppliedLambda, OverrideLambda and OverrideJustification are exported as separate visible columns.']
    ]);
    readme['!cols'] = [{ wch: 24 }, { wch: 110 }];
    XLSX.utils.book_append_sheet(workbook, readme, 'ReadMe');
    Object.entries(definitions).forEach(([name, definition]) => {
      const rows = definition.rows(analysis);
      const worksheet = rows.length
        ? XLSX.utils.json_to_sheet(rows, { header: definition.columns })
        : XLSX.utils.aoa_to_sheet([definition.columns]);
      const range = XLSX.utils.decode_range(worksheet['!ref']);
      worksheet['!autofilter'] = { ref: worksheet['!ref'] };
      worksheet['!cols'] = definition.columns.map((column, index) => {
        const longest = rows.reduce((maximum, row) => Math.max(maximum, text(row[column]).length), column.length);
        return { wch: Math.min(60, Math.max(12, longest + 2)), hidden: false, index };
      });
      worksheet['!rows'] = [{ hpt: 30 }];
      worksheet['!wrapColumns'] = definition.wrap;
      worksheet['!range'] = range;
      XLSX.utils.book_append_sheet(workbook, worksheet, name);
    });
    return workbook;
  }

  function buildWorkbook(analysis) {
    return SE.storage.ExcelCompactExport.buildWorkbook(analysis);
  }

  function appendElements(xml, tagName, elements) {
    const expression = new RegExp(`(<${tagName} count=")(\\d+)(">)([\\s\\S]*?)(</${tagName}>)`);
    return xml.replace(expression, (match, start, count, end, content, close) => `${start}${Number(count) + elements.length}${end}${content}${elements.join('')}${close}`);
  }

  function styleSheet(xml) {
    const fontMatch = /<fonts count="(\d+)">/.exec(xml);
    const fillMatch = /<fills count="(\d+)">/.exec(xml);
    const xfsMatch = /<cellXfs count="(\d+)">/.exec(xml);
    if (!fontMatch || !fillMatch || !xfsMatch) throw new Error('Unexpected XLSX styles structure.');
    const fontId = Number(fontMatch[1]);
    const fillId = Number(fillMatch[1]);
    const headerStyle = Number(xfsMatch[1]);
    const wrapStyle = headerStyle + 1;
    xml = appendElements(xml, 'fonts', [`<font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font>`]);
    xml = appendElements(xml, 'fills', [`<fill><patternFill patternType="solid"><fgColor rgb="FF1F4E78"/><bgColor indexed="64"/></patternFill></fill>`]);
    xml = appendElements(xml, 'cellXfs', [
      `<xf numFmtId="0" fontId="${fontId}" fillId="${fillId}" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>`,
      `<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>`
    ]);
    return { xml, headerStyle, wrapStyle };
  }

  function formatWorksheet(xml, styles, layout) {
    const headerRow = layout && Number.isInteger(layout.headerRow) ? layout.headerRow : 0;
    const headerRows = new Set(layout && Array.isArray(layout.headerRows) ? layout.headerRows : [headerRow]);
    const sectionTitleRows = new Set(layout && Array.isArray(layout.sectionTitleRows) ? layout.sectionTitleRows : []);
    const topLeftRow = headerRow + 2;
    const pane = `<pane ySplit="${headerRow + 1}" topLeftCell="A${topLeftRow}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${topLeftRow}" sqref="A${topLeftRow}"/>`;
    xml = xml.replace(/<sheetView\b[^>]*?(?:\/>|>)/g, (match) => match.endsWith('/>')
      ? match.replace(/\/>$/, `>${pane}</sheetView>`)
      : match.replace(/>$/, `>${pane}`));
    xml = xml.replace(/<c\b[^>]*\br="[A-Z]+\d+"[^>]*>/g, (cell) => {
      const rowNumber = Number(/\br="[A-Z]+(\d+)"/.exec(cell)[1]);
      const style = rowNumber === 1 || headerRows.has(rowNumber - 1) || sectionTitleRows.has(rowNumber - 1) ? styles.headerStyle : styles.wrapStyle;
      return cell.replace(/\s+s="\d+"/g, '').replace(/>$/, ` s="${style}">`);
    });
    xml = xml.replace(/<row\b[^>]*\br="\d+"[^>]*>/g, (row) => {
      const rowNumber = Number(/\br="(\d+)"/.exec(row)[1]);
      if (rowNumber !== 1 && !headerRows.has(rowNumber - 1) && !sectionTitleRows.has(rowNumber - 1)) return row;
      return row.replace(/\s+(ht|customHeight)="[^"]*"/g, '').replace(/>$/, ' ht="30" customHeight="1">');
    });
    return xml;
  }

  async function formatPackage(data, workbook) {
    const { JSZip } = dependencies();
    const zip = await JSZip.loadAsync(data);
    const stylesPath = zip.file('xl/styles.xml');
    if (!stylesPath) throw new Error('The generated XLSX package has no styles part.');
    const styles = styleSheet(await stylesPath.async('string'));
    zip.file('xl/styles.xml', styles.xml);
    for (let index = 0; index < workbook.SheetNames.length; index += 1) {
      const path = `xl/worksheets/sheet${index + 1}.xml`;
      const file = zip.file(path);
      if (!file) throw new Error(`The generated XLSX package is missing ${path}.`);
      const worksheet = workbook.Sheets[workbook.SheetNames[index]];
      zip.file(path, formatWorksheet(await file.async('string'), styles, worksheet ? worksheet['!compact'] : null));
    }
    return zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  async function exportArrayBuffer(analysis) {
    const { XLSX } = dependencies();
    const workbook = buildWorkbook(analysis);
    const data = XLSX.write(workbook, { type: 'array', bookType: 'xlsx', compression: true });
    return formatPackage(data, workbook);
  }

  async function exportAnalysis(analysis) {
    const data = await exportArrayBuffer(analysis);
    const filename = `${SE.util.safeFilename(`${analysis.id}_${analysis.name}_Rev_${analysis.revision}`)}.xlsx`;
    const blob = new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    SE.util.downloadBlob(blob, filename);
    return { data, filename, blob };
  }

  SE.storage = SE.storage || {};
  SE.storage.ExcelExport = { definitions, buildWorkbook, buildLegacyWorkbook, exportArrayBuffer, exportAnalysis, formatPackage, formatWorksheet, styleSheet };
})(typeof window !== 'undefined' ? window : globalThis);
