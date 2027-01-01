(function (global) {
  'use strict';
  const SE = global.SE = global.SE || {};

  function common() {
    return SE.storage.ExcelCompact;
  }

  function parameters(analysis, scope) {
    return SE.model.Parameters.definitions(analysis, scope, true);
  }

  function find(records, key) {
    return records.find((record) => record.key === key) || null;
  }

  function idOf(records, key) {
    const record = find(records, key);
    return record ? record.id || record.label || record.name || '' : '';
  }

  function labelOf(records, key) {
    const record = find(records, key);
    return record ? record.label || record.id || record.name || '' : '';
  }

  function list(values) {
    return JSON.stringify(values);
  }

  function customValueColumns(analysis, scope, recordType, recordKey, configurationKey, prefix) {
    return parameters(analysis, scope).map((parameter) => {
      const value = analysis.customParameterValues.find((item) => item.parameterKey === parameter.key && item.recordType === recordType && item.recordKey === recordKey && (item.configurationKey || null) === (configurationKey || null));
      return {
        parameter,
        values: value ? [common().parameterText(value.value), parameter.key, value.key, value.status, value.createdAt, value.modifiedAt] : ['', '', '', '', '', '']
      };
    });
  }

  function appendCustomValues(target, customValues) {
    customValues.forEach((item) => target.push(...item.values));
  }

  function automaticLabel(label, automatic) {
    return automatic ? `${label} (automatic)` : label;
  }

  function fmeaColumns(analysis, automaticRelationships) {
    const columns = [
      { label: 'Failure Mode Key', hidden: true },
      { label: 'Failure Mode ID', hidden: false },
      { label: 'Title', hidden: false },
      { label: 'Cause', hidden: false },
      { label: 'Owning Equipment ID', hidden: false },
      { label: 'Owning Equipment Key', hidden: true },
      { label: automaticLabel('Attached Function IDs', automaticRelationships), hidden: false },
      { label: automaticLabel('Attached Function Keys', automaticRelationships), hidden: true },
      { label: 'Local Effects', hidden: false },
      { label: 'Local Detection', hidden: false },
      { label: 'Lambda', hidden: false },
      { label: 'Status', hidden: false },
      { label: 'Created At', hidden: true },
      { label: 'Modified At', hidden: true }
    ];
    parameters(analysis, 'failureMode').forEach((parameter) => columns.push(...common().customColumns(`FM Parameter: ${parameter.name}`, parameter)));
    analysis.configurations.forEach((configuration) => columns.push(...common().effectColumns(configuration.id, parameters(analysis, 'configurationEffect'))));
    return columns;
  }

  function effectValues(analysis, failureMode, configuration) {
    const effect = SE.model.FailureEffects.get(analysis, failureMode.key, configuration.key);
    const custom = customValueColumns(analysis, 'configurationEffect', 'failureEffect', effect ? effect.key : null, configuration.key, `${configuration.id} — Effect Parameter: `);
    if (!effect) return new Array(common().effectColumns(configuration.id, parameters(analysis, 'configurationEffect')).length).fill('');
    const values = [
      effect.key, configuration.key, effect.nextHigherEffects, effect.detection, effect.endEffects,
      labelOf(analysis.severityScale, effect.severityKey), effect.severityKey || '',
      labelOf(analysis.probabilityScale, effect.probabilityKey), effect.probabilityKey || '',
      effect.status, effect.createdAt, effect.modifiedAt
    ];
    appendCustomValues(values, custom);
    return values;
  }

  function appendSection(rows, layout, title, headers, data) {
    rows.push([]);
    const titleRow = rows.length;
    layout.sectionTitleRows.push(titleRow);
    rows.push([title]);
    const headerRow = rows.length;
    layout.headerRows.push(headerRow);
    rows.push(headers);
    data.forEach((row) => rows.push(row));
    const dataEndRow = data.length ? rows.length - 1 : headerRow;
    return { titleRow, headerRow, dataEndRow };
  }

  function relatedFmesKeys(analysis, failureModeKeys, directScope) {
    const keys = new Set(analysis.fmes.filter(directScope).map((fmes) => fmes.key));
    analysis.fmesMemberships.forEach((membership) => {
      if (membership.status === 'active' && failureModeKeys.has(membership.failureModeKey)) keys.add(membership.fmesKey);
    });
    return keys;
  }

  function functionRelationshipValues(analysis, fn) {
    const equipmentKeys = new Set(analysis.functionEquipmentLinks.filter((link) => link.functionKey === fn.key && link.status === 'active').map((link) => link.equipmentKey));
    const failureModeKeys = new Set(analysis.failureModeFunctionLinks.filter((link) => link.functionKey === fn.key && link.status === 'active').map((link) => link.failureModeKey));
    const fmesKeys = relatedFmesKeys(analysis, failureModeKeys, (fmes) => fmes.scopeType === 'function' && fmes.scopeKey === fn.key);
    return [
      list(Array.from(equipmentKeys).map((key) => idOf(analysis.equipment, key)).filter(Boolean)),
      list(Array.from(failureModeKeys).map((key) => idOf(analysis.failureModes, key)).filter(Boolean)),
      list(Array.from(fmesKeys).map((key) => idOf(analysis.fmes, key)).filter(Boolean))
    ];
  }

  function equipmentRelationshipValues(analysis, equipment) {
    const functionKeys = new Set(analysis.functionEquipmentLinks.filter((link) => link.equipmentKey === equipment.key && link.status === 'active').map((link) => link.functionKey));
    const failureModeKeys = new Set(analysis.failureModes.filter((failureMode) => failureMode.equipmentKey === equipment.key).map((failureMode) => failureMode.key));
    const fmesKeys = relatedFmesKeys(analysis, failureModeKeys, (fmes) => fmes.scopeType === 'equipment' && fmes.scopeKey === equipment.key);
    return [
      list(Array.from(functionKeys).map((key) => idOf(analysis.functions, key)).filter(Boolean)),
      list(Array.from(failureModeKeys).map((key) => idOf(analysis.failureModes, key)).filter(Boolean)),
      list(Array.from(fmesKeys).map((key) => idOf(analysis.fmes, key)).filter(Boolean))
    ];
  }

  function functionColumns(analysis, automaticRelationships) {
    const columns = [
      { label: 'Function Key', hidden: true },
      { label: 'Function ID', hidden: false },
      { label: 'Title', hidden: false },
      { label: 'Description', hidden: false },
      { label: 'Parent Function ID', hidden: false },
      { label: 'Parent Function Key', hidden: true },
      { label: 'Status', hidden: false },
      { label: 'Created At', hidden: true },
      { label: 'Modified At', hidden: true }
    ];
    parameters(analysis, 'function').forEach((parameter) => columns.push(...common().customColumns(`Function Parameter: ${parameter.name}`, parameter)));
    if (automaticRelationships) {
      columns.push(
        { label: 'Attached Equipment IDs (automatic)', hidden: false },
        { label: 'Failure Mode IDs (automatic)', hidden: false },
        { label: 'FMES IDs (automatic)', hidden: false }
      );
    }
    return columns;
  }

  function functionValues(analysis, fn, automaticRelationships) {
    const values = [fn.key, fn.id, fn.title, fn.description, idOf(analysis.functions, fn.parentKey), fn.parentKey || '', fn.status, fn.createdAt, fn.modifiedAt];
    appendCustomValues(values, customValueColumns(analysis, 'function', 'function', fn.key, null, 'Function Parameter: '));
    if (automaticRelationships) values.push(...functionRelationshipValues(analysis, fn));
    return values;
  }

  function equipmentColumns(analysis, automaticRelationships) {
    const columns = [
      { label: 'Equipment Key', hidden: true },
      { label: 'Equipment ID', hidden: false },
      { label: 'Title', hidden: false },
      { label: 'Description', hidden: false },
      { label: 'Parent Equipment ID', hidden: false },
      { label: 'Parent Equipment Key', hidden: true },
      { label: 'Status', hidden: false },
      { label: 'Created At', hidden: true },
      { label: 'Modified At', hidden: true }
    ];
    parameters(analysis, 'equipment').forEach((parameter) => columns.push(...common().customColumns(`Equipment Parameter: ${parameter.name}`, parameter)));
    if (automaticRelationships) {
      columns.push(
        { label: 'Attached Function IDs (automatic)', hidden: false },
        { label: 'Failure Mode IDs (automatic)', hidden: false },
        { label: 'FMES IDs (automatic)', hidden: false }
      );
    }
    return columns;
  }

  function equipmentValues(analysis, equipment, automaticRelationships) {
    const values = [equipment.key, equipment.id, equipment.title, equipment.description, idOf(analysis.equipment, equipment.parentKey), equipment.parentKey || '', equipment.status, equipment.createdAt, equipment.modifiedAt];
    appendCustomValues(values, customValueColumns(analysis, 'equipment', 'equipment', equipment.key, null, 'Equipment Parameter: '));
    if (automaticRelationships) values.push(...equipmentRelationshipValues(analysis, equipment));
    return values;
  }

  function functionSection(analysis, rows, layout) {
    const columns = functionColumns(analysis, false);
    return appendSection(rows, layout, common().SECTIONS.functions, columns.map((column) => column.label), analysis.functions.map((fn) => functionValues(analysis, fn, false)));
  }

  function equipmentSection(analysis, rows, layout) {
    const columns = equipmentColumns(analysis, false);
    return appendSection(rows, layout, common().SECTIONS.equipment, columns.map((column) => column.label), analysis.equipment.map((equipment) => equipmentValues(analysis, equipment, false)));
  }

  function linkSections(analysis, rows, layout) {
    appendSection(rows, layout, common().SECTIONS.functionEquipmentLinks,
      ['Link Key', 'Function ID', 'Function Key', 'Equipment ID', 'Equipment Key', 'Status', 'Created At', 'Modified At'],
      analysis.functionEquipmentLinks.map((link) => [link.key, idOf(analysis.functions, link.functionKey), link.functionKey, idOf(analysis.equipment, link.equipmentKey), link.equipmentKey, link.status, link.createdAt, link.modifiedAt]));
    appendSection(rows, layout, common().SECTIONS.failureModeFunctionLinks,
      ['Link Key', 'Failure Mode ID', 'Failure Mode Key', 'Function ID', 'Function Key', 'Status', 'Created At', 'Modified At'],
      analysis.failureModeFunctionLinks.map((link) => [link.key, idOf(analysis.failureModes, link.failureModeKey), link.failureModeKey, idOf(analysis.functions, link.functionKey), link.functionKey, link.status, link.createdAt, link.modifiedAt]));
  }

  function analysisRows(analysis, schema, title, subtitle) {
    const working = find(analysis.configurations, analysis.workingConfigurationKey);
    return [
      [title, subtitle],
      ['Analysis ID', analysis.id, 'Analysis Key', analysis.key],
      ['Name', analysis.name, 'Revision', analysis.revision],
      ['Description', analysis.description, 'Lambda Unit', analysis.lambdaUnit],
      ['Working Configuration ID', working ? working.id : '', 'Working Configuration Key', analysis.workingConfigurationKey],
      ['Analysis Status', analysis.status, 'Schema', schema],
      ['Created At', analysis.createdAt, 'Modified At', analysis.modifiedAt],
      ['Next Failure Mode Number', analysis.nextFailureModeNumber, 'Next FMES Number', analysis.nextFmesNumber],
      ['Editing Rule', 'Edit visible engineering cells. Technical key and timestamp columns are grouped and hidden by default; unhide them for audit or when adding records. Columns marked (automatic) are read-only traceability and are ignored on import.'],
      []
    ];
  }

  function buildFmea(analysis, options) {
    const XLSX = common().dependencies();
    const settings = options || {};
    const schema = settings.schema || common().SCHEMA;
    const includeReferences = settings.includeReferences !== false;
    const automaticRelationships = settings.automaticRelationships === true;
    const rows = analysisRows(analysis, schema, 'Safety Engineering — FMEA', 'One row per failure mode; configuration assessments are grouped in clearly labelled columns.');
    const layout = { headerRows: [], sectionTitleRows: [] };
    const columns = fmeaColumns(analysis, automaticRelationships);
    layout.headerRows.push(rows.length);
    const headerRow = rows.length;
    rows.push(columns.map((column) => column.label));
    analysis.failureModes.forEach((failureMode) => {
      const links = analysis.failureModeFunctionLinks.filter((link) => link.failureModeKey === failureMode.key && link.status === 'active');
      const values = [
        failureMode.key, failureMode.id, failureMode.title, failureMode.cause,
        idOf(analysis.equipment, failureMode.equipmentKey), failureMode.equipmentKey,
        list(links.map((link) => idOf(analysis.functions, link.functionKey))),
        list(links.map((link) => link.functionKey)),
        failureMode.localEffects, failureMode.localDetection, common().lambdaText(failureMode.lambda),
        failureMode.status, failureMode.createdAt, failureMode.modifiedAt
      ];
      appendCustomValues(values, customValueColumns(analysis, 'failureMode', 'failureMode', failureMode.key, null, 'FM Parameter: '));
      analysis.configurations.forEach((configuration) => values.push(...effectValues(analysis, failureMode, configuration)));
      rows.push(values);
    });
    const dataEndRow = analysis.failureModes.length ? rows.length - 1 : headerRow;
    if (includeReferences) {
      functionSection(analysis, rows, layout);
      equipmentSection(analysis, rows, layout);
      linkSections(analysis, rows, layout);
    }
    const sheet = XLSX.utils.aoa_to_sheet(rows);
    return { sheet, layout, headerRow, dataEndRow, columns };
  }

  function fmesColumns(analysis, automaticRelationships) {
    const columns = [
      { label: 'FMES Key', hidden: true }, { label: 'FMES ID', hidden: false }, { label: 'Title', hidden: false },
      { label: 'Cause', hidden: false }, { label: 'Configuration ID', hidden: false }, { label: 'Configuration Key', hidden: true },
      { label: 'Scope Type', hidden: false }, { label: 'Scope ID', hidden: false }, { label: 'Scope Key', hidden: true },
      { label: automaticLabel('Contributing Failure Mode IDs', automaticRelationships), hidden: false },
      { label: automaticLabel('Contributing Failure Mode Keys', automaticRelationships), hidden: true },
      { label: 'Local Effects', hidden: false }, { label: 'Local Detection', hidden: false },
      { label: 'Calculated Lambda (automatic)', hidden: false }, { label: 'Applied Lambda (automatic)', hidden: false },
      { label: 'Calculation Mode', hidden: false }, { label: 'Override Lambda', hidden: false },
      { label: 'Override Justification', hidden: false }, { label: 'Override Timestamp', hidden: true },
      { label: 'Override Reference', hidden: false }, { label: 'Override Assumption', hidden: false },
      { label: 'Override Reviewer', hidden: false }, { label: 'Override Restored At', hidden: true },
      { label: 'Next Higher Effects', hidden: false }, { label: 'Detection', hidden: false }, { label: 'End Effects', hidden: false },
      { label: 'Severity', hidden: false }, { label: 'Severity Key', hidden: true },
      { label: 'Probability', hidden: false }, { label: 'Probability Key', hidden: true },
      { label: 'Status', hidden: false }, { label: 'Is New Draft', hidden: true },
      { label: 'Created At', hidden: true }, { label: 'Modified At', hidden: true }
    ];
    parameters(analysis, 'fmes').forEach((parameter) => columns.push(...common().customColumns(`FMES Parameter: ${parameter.name}`, parameter)));
    return columns;
  }

  function scopeId(analysis, fmes) {
    if (fmes.scopeType === 'analysis') return 'Analysis';
    return idOf(fmes.scopeType === 'equipment' ? analysis.equipment : analysis.functions, fmes.scopeKey);
  }

  function configurationColumns(hideTechnical) {
    const hidden = hideTechnical !== false;
    return [
      { label: 'Configuration Key', hidden },
      { label: 'Configuration ID', hidden: false },
      { label: 'Name', hidden: false },
      { label: 'Description', hidden: false },
      { label: 'Status', hidden: false },
      { label: 'Created At', hidden },
      { label: 'Modified At', hidden }
    ];
  }

  function configurationSection(analysis, rows, layout, hideTechnical) {
    const columns = configurationColumns(hideTechnical);
    const section = appendSection(rows, layout, common().SECTIONS.configurations,
      columns.map((column) => column.label),
      analysis.configurations.map((configuration) => [configuration.key, configuration.id, configuration.name, configuration.description, configuration.status, configuration.createdAt, configuration.modifiedAt]));
    return { ...section, columns };
  }

  function parameterSection(analysis, rows, layout) {
    return appendSection(rows, layout, common().SECTIONS.customParameters,
      ['Parameter Key', 'Name', 'Data Type', 'Scope', 'Default Value', 'Mandatory', 'Status', 'Display Order', 'Options', 'Created At', 'Modified At'],
      analysis.customParameters.map((parameter) => [parameter.key, parameter.name, parameter.dataType, parameter.scope, common().parameterText(parameter.defaultValue), common().booleanText(parameter.mandatory), parameter.status, parameter.displayOrder, JSON.stringify(parameter.options || []), parameter.createdAt, parameter.modifiedAt]));
  }

  function scaleSection(analysis, rows, layout, collection, title, keyHeader) {
    return appendSection(rows, layout, title, [keyHeader, 'Label', 'Level', 'Description', 'Status'], analysis[collection].map((level) => [level.key, level.label, level.level, level.description || '', level.status]));
  }

  function membershipSection(analysis, rows, layout) {
    return appendSection(rows, layout, common().SECTIONS.fmesMemberships,
      ['Membership Key', 'FMES ID', 'FMES Key', 'Configuration ID', 'Configuration Key', 'Failure Mode ID', 'Failure Mode Key', 'Status', 'Created At', 'Modified At'],
      analysis.fmesMemberships.map((membership) => {
        const fmes = find(analysis.fmes, membership.fmesKey);
        return [membership.key, idOf(analysis.fmes, membership.fmesKey), membership.fmesKey, fmes ? idOf(analysis.configurations, fmes.configurationKey) : '', fmes ? fmes.configurationKey : '', idOf(analysis.failureModes, membership.failureModeKey), membership.failureModeKey, membership.status, membership.createdAt, membership.modifiedAt];
      }));
  }

  function historySection(analysis, rows, layout) {
    return appendSection(rows, layout, common().SECTIONS.history,
      ['History Key', 'Timestamp', 'Record Type', 'Record Key', 'Record ID', 'Operation', 'Previous Value', 'New Value', 'Details'],
      analysis.history.map((entry) => [entry.key, entry.timestamp, entry.recordType, entry.recordKey, entry.recordId, entry.operation, JSON.stringify(entry.previousValue), JSON.stringify(entry.newValue), entry.details]));
  }

  function buildFmes(analysis, options) {
    const XLSX = common().dependencies();
    const settings = options || {};
    const schema = settings.schema || common().SCHEMA;
    const includeReferences = settings.includeReferences !== false;
    const automaticRelationships = settings.automaticRelationships === true;
    const rows = [
      ['Safety Engineering — FMES', 'One row per configuration-specific FMES.'],
      ['Analysis ID', analysis.id, 'Analysis Key', analysis.key],
      ['Schema', schema],
      ['Aggregation Rule', SE.services.FmesCalculation.AGGREGATION_RULE],
      ['Editing Rule', includeReferences ? 'Calculated and Applied Lambda are automatic. Edit contributors, Calculation Mode, Override Lambda and justification; technical columns are grouped and hidden by default.' : 'Calculated and Applied Lambda are automatic. Edit contributors in the Analysis membership section, Calculation Mode, Override Lambda and justification; technical columns are grouped and hidden by default.'],
      []
    ];
    const layout = { headerRows: [], sectionTitleRows: [] };
    const columns = fmesColumns(analysis, automaticRelationships);
    layout.headerRows.push(rows.length);
    const headerRow = rows.length;
    rows.push(columns.map((column) => column.label));
    analysis.fmes.forEach((fmes) => {
      const memberships = analysis.fmesMemberships.filter((membership) => membership.fmesKey === fmes.key && membership.status === 'active');
      const values = [
        fmes.key, fmes.id, fmes.title, fmes.cause, idOf(analysis.configurations, fmes.configurationKey), fmes.configurationKey,
        fmes.scopeType, scopeId(analysis, fmes), fmes.scopeKey || '',
        list(memberships.map((membership) => idOf(analysis.failureModes, membership.failureModeKey))),
        list(memberships.map((membership) => membership.failureModeKey)),
        fmes.localEffects, fmes.localDetection,
        common().lambdaText(SE.services.FmesCalculation.calculatedLambda(analysis, fmes.key)),
        common().lambdaText(SE.services.FmesCalculation.appliedLambda(analysis, fmes)),
        fmes.lambdaMode === 'override' ? 'OVERRIDDEN' : 'CALCULATED', common().lambdaText(fmes.overrideLambda),
        fmes.overrideJustification, fmes.overrideTimestamp || '', fmes.overrideReference, fmes.overrideAssumption,
        fmes.overrideReviewer, fmes.overrideRestoredAt || '', fmes.nextHigherEffects, fmes.detection, fmes.endEffects,
        labelOf(analysis.severityScale, fmes.severityKey), fmes.severityKey || '',
        labelOf(analysis.probabilityScale, fmes.probabilityKey), fmes.probabilityKey || '',
        fmes.status, common().booleanText(fmes.isNewDraft), fmes.createdAt, fmes.modifiedAt
      ];
      appendCustomValues(values, customValueColumns(analysis, 'fmes', 'fmes', fmes.key, fmes.configurationKey, 'FMES Parameter: '));
      rows.push(values);
    });
    const dataEndRow = analysis.fmes.length ? rows.length - 1 : headerRow;
    if (includeReferences) {
      configurationSection(analysis, rows, layout);
      parameterSection(analysis, rows, layout);
      scaleSection(analysis, rows, layout, 'severityScale', common().SECTIONS.severityScale, 'Severity Key');
      scaleSection(analysis, rows, layout, 'probabilityScale', common().SECTIONS.probabilityScale, 'Probability Key');
      membershipSection(analysis, rows, layout);
      historySection(analysis, rows, layout);
    }
    const sheet = XLSX.utils.aoa_to_sheet(rows);
    return { sheet, layout, headerRow, dataEndRow, columns };
  }

  function buildAnalysis(analysis) {
    const XLSX = common().dependencies();
    const rows = analysisRows(analysis, common().CURRENT_SCHEMA, 'Safety Engineering — Analysis', 'General analysis information and the authoritative reference and traceability sections.');
    const layout = { headerRows: [], sectionTitleRows: [] };
    const configurations = configurationSection(analysis, rows, layout, false);
    parameterSection(analysis, rows, layout);
    scaleSection(analysis, rows, layout, 'severityScale', common().SECTIONS.severityScale, 'Severity Key');
    scaleSection(analysis, rows, layout, 'probabilityScale', common().SECTIONS.probabilityScale, 'Probability Key');
    linkSections(analysis, rows, layout);
    membershipSection(analysis, rows, layout);
    historySection(analysis, rows, layout);
    const sheet = XLSX.utils.aoa_to_sheet(rows);
    return { sheet, layout, headerRow: configurations.headerRow, dataEndRow: configurations.dataEndRow, columns: configurations.columns };
  }

  function buildDedicatedTable(analysis, title, subtitle, columns, values) {
    const XLSX = common().dependencies();
    const rows = [
      [title, subtitle],
      ['Analysis ID', analysis.id, 'Analysis Key', analysis.key],
      ['Traceability Rule', 'Relationships marked (automatic) are derived from the authoritative Analysis sections and are ignored on import.'],
      []
    ];
    const layout = { headerRows: [rows.length], sectionTitleRows: [] };
    const headerRow = rows.length;
    rows.push(columns.map((column) => column.label));
    values.forEach((row) => rows.push(row));
    const dataEndRow = values.length ? rows.length - 1 : headerRow;
    const sheet = XLSX.utils.aoa_to_sheet(rows);
    return { sheet, layout, headerRow, dataEndRow, columns };
  }

  function buildFunctions(analysis) {
    const columns = functionColumns(analysis, true);
    return buildDedicatedTable(analysis, 'Safety Engineering — Functions', 'Function definitions with automatic equipment, failure-mode and FMES traceability.', columns, analysis.functions.map((fn) => functionValues(analysis, fn, true)));
  }

  function buildEquipment(analysis) {
    const columns = equipmentColumns(analysis, true);
    return buildDedicatedTable(analysis, 'Safety Engineering — Equipment', 'Equipment definitions with automatic function, failure-mode and FMES traceability.', columns, analysis.equipment.map((equipment) => equipmentValues(analysis, equipment, true)));
  }

  function finishSheet(built) {
    const XLSX = common().dependencies();
    const sheet = built.sheet;
    const range = XLSX.utils.decode_range(sheet['!ref']);
    const maximumColumn = Math.max(range.e.c + 1, built.columns.length);
    const hidden = new Set();
    built.columns.forEach((column, index) => { if (column.hidden) hidden.add(index); });
    sheet['!cols'] = Array.from({ length: maximumColumn }, (_, column) => {
      let longest = built.columns[column] ? built.columns[column].label.length : 12;
      const range = XLSX.utils.decode_range(sheet['!ref']);
      for (let row = range.s.r; row <= range.e.r; row += 1) {
        const cell = sheet[XLSX.utils.encode_cell({ r: row, c: column })];
        if (cell) longest = Math.max(longest, common().text(cell.w === undefined ? cell.v : cell.w).length);
      }
      return { wch: Math.min(42, Math.max(12, longest + 2)), hidden: hidden.has(column), outlineLevel: hidden.has(column) ? 1 : 0 };
    });
    const lastColumn = XLSX.utils.encode_col(built.columns.length - 1);
    sheet['!autofilter'] = { ref: `A${built.headerRow + 1}:${lastColumn}${built.dataEndRow + 1}` };
    sheet['!compact'] = { headerRow: built.headerRow, headerRows: built.layout.headerRows, sectionTitleRows: built.layout.sectionTitleRows };
    return sheet;
  }

  function createWorkbook(analysis, subject) {
    const XLSX = common().dependencies();
    SE.Validation.validateAnalysis(analysis, null);
    const workbook = XLSX.utils.book_new();
    workbook.Props = { Title: `Safety Engineering - ${analysis.id}`, Subject: subject, Author: '', CreatedDate: new Date(analysis.createdAt) };
    return workbook;
  }

  function buildLegacyCompactWorkbook(analysis) {
    const XLSX = common().dependencies();
    const workbook = createWorkbook(analysis, 'Two-sheet FMEA and FMES engineering exchange');
    XLSX.utils.book_append_sheet(workbook, finishSheet(buildFmea(analysis)), 'FMEA');
    XLSX.utils.book_append_sheet(workbook, finishSheet(buildFmes(analysis)), 'FMES');
    return workbook;
  }

  function buildWorkbook(analysis) {
    const XLSX = common().dependencies();
    const workbook = createWorkbook(analysis, 'Five-sheet FMEA and FMES engineering exchange with centralized traceability');
    const options = { schema: common().CURRENT_SCHEMA, includeReferences: false, automaticRelationships: true };
    XLSX.utils.book_append_sheet(workbook, finishSheet(buildAnalysis(analysis)), 'Analysis');
    XLSX.utils.book_append_sheet(workbook, finishSheet(buildEquipment(analysis)), 'Equipment');
    XLSX.utils.book_append_sheet(workbook, finishSheet(buildFunctions(analysis)), 'Functions');
    XLSX.utils.book_append_sheet(workbook, finishSheet(buildFmea(analysis, options)), 'FMEA');
    XLSX.utils.book_append_sheet(workbook, finishSheet(buildFmes(analysis, options)), 'FMES');
    return workbook;
  }

  SE.storage = SE.storage || {};
  SE.storage.ExcelCompactExport = {
    buildWorkbook, buildLegacyCompactWorkbook, buildAnalysis, buildEquipment, buildFunctions, buildFmea, buildFmes,
    fmeaColumns, fmesColumns, functionColumns, equipmentColumns
  };
})(typeof window !== 'undefined' ? window : globalThis);
