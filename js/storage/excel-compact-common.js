(function (global) {
  'use strict';
  const SE = global.SE = global.SE || {};

  const SCHEMA = 'SafetyEngineeringCompact/1';
  const CURRENT_SCHEMA = 'SafetyEngineeringCompact/2';
  const SUPPORTED_SCHEMAS = [SCHEMA, CURRENT_SCHEMA];
  const SECTIONS = {
    functions: 'FUNCTIONS — REFERENCE',
    equipment: 'EQUIPMENT — REFERENCE',
    functionEquipmentLinks: 'FUNCTION EQUIPMENT LINKS — REFERENCE',
    failureModeFunctionLinks: 'FAILURE MODE FUNCTION LINKS — REFERENCE',
    configurations: 'CONFIGURATIONS — REFERENCE',
    customParameters: 'CUSTOM PARAMETERS — REFERENCE',
    severityScale: 'SEVERITY SCALE — REFERENCE',
    probabilityScale: 'PROBABILITY SCALE — REFERENCE',
    fmesMemberships: 'FMES MEMBERSHIPS — REFERENCE',
    history: 'HISTORY — REFERENCE'
  };

  function dependencies() {
    const XLSX = global.XLSX || (typeof require === 'function' ? require('../../lib/xlsx.full.min.js') : null);
    if (!XLSX) throw new Error('The bundled XLSX reader is not available.');
    return XLSX;
  }

  function text(value) {
    return value === null || value === undefined ? '' : String(value);
  }

  function required(value, label) {
    const result = text(value).trim();
    if (!result) throw new Error(`${label} is required.`);
    return result;
  }

  function status(value) {
    return text(value).trim().toLowerCase() === 'inactive' ? 'inactive' : 'active';
  }

  function booleanValue(value, defaultValue) {
    const normalized = text(value).trim().toLowerCase();
    if (!normalized) return Boolean(defaultValue);
    if (['true', '1', 'yes', 'y'].includes(normalized)) return true;
    if (['false', '0', 'no', 'n'].includes(normalized)) return false;
    throw new Error(`Invalid boolean value: ${text(value)}`);
  }

  function booleanText(value) {
    return value ? 'TRUE' : 'FALSE';
  }

  function numericValue(value, label, defaultValue) {
    if (text(value).trim() === '') return defaultValue;
    const result = Number(value);
    if (!Number.isFinite(result)) throw new Error(`${label} must be numeric.`);
    return result;
  }

  function timestamp(value, now) {
    return text(value).trim() || now || new Date().toISOString();
  }

  function lambdaText(value) {
    if (value === null || value === undefined || value === '') return '';
    const number = SE.util.parseLambda(value);
    return number === 0 ? '0' : number.toExponential().toUpperCase();
  }

  function parseList(value) {
    const normalized = text(value).trim();
    if (!normalized) return [];
    if (normalized.startsWith('[')) {
      const parsed = JSON.parse(normalized);
      if (!Array.isArray(parsed)) throw new Error('Expected a list.');
      return parsed.map((item) => String(item).trim()).filter(Boolean);
    }
    return normalized.split(/\s*\|\s*/).map((item) => item.trim()).filter(Boolean);
  }

  function parseOptions(value) {
    return parseList(value);
  }

  function parameterText(value) {
    if (Array.isArray(value)) return JSON.stringify(value);
    if (typeof value === 'boolean') return booleanText(value);
    return text(value);
  }

  function parseParameterValue(parameter, value) {
    const normalized = text(value);
    if (parameter.dataType === 'multiselect') {
      if (!normalized.trim()) return [];
      const values = parseList(normalized);
      return values;
    }
    if (parameter.dataType === 'boolean') return booleanValue(normalized, false);
    if (parameter.dataType === 'number') return numericValue(normalized, `Parameter ${parameter.name}`, null);
    return normalized;
  }

  function parseHistoryValue(value) {
    const normalized = text(value);
    if (!normalized) return null;
    try { return JSON.parse(normalized); } catch (error) { return normalized; }
  }

  function customColumns(label, parameter) {
    return [
      { label, kind: 'custom', parameter, field: 'value', hidden: false },
      { label: `${label} — Parameter Key`, kind: 'custom', parameter, field: 'parameterKey', hidden: true },
      { label: `${label} — Value Key`, kind: 'custom', parameter, field: 'key', hidden: true },
      { label: `${label} — Status`, kind: 'custom', parameter, field: 'status', hidden: true },
      { label: `${label} — Created At`, kind: 'custom', parameter, field: 'createdAt', hidden: true },
      { label: `${label} — Modified At`, kind: 'custom', parameter, field: 'modifiedAt', hidden: true }
    ];
  }

  function effectColumns(configurationId, parameters) {
    const prefix = `${configurationId} — `;
    const columns = [
      { label: `${prefix}Effect Key`, kind: 'effect', field: 'key', hidden: true },
      { label: `${prefix}Configuration Key`, kind: 'effect', field: 'configurationKey', hidden: true },
      { label: `${prefix}Next Higher Effects`, kind: 'effect', field: 'nextHigherEffects', hidden: false },
      { label: `${prefix}Detection`, kind: 'effect', field: 'detection', hidden: false },
      { label: `${prefix}End Effects`, kind: 'effect', field: 'endEffects', hidden: false },
      { label: `${prefix}Severity`, kind: 'effect', field: 'severityLabel', hidden: false },
      { label: `${prefix}Severity Key`, kind: 'effect', field: 'severityKey', hidden: true },
      { label: `${prefix}Probability`, kind: 'effect', field: 'probabilityLabel', hidden: false },
      { label: `${prefix}Probability Key`, kind: 'effect', field: 'probabilityKey', hidden: true },
      { label: `${prefix}Status`, kind: 'effect', field: 'status', hidden: true },
      { label: `${prefix}Created At`, kind: 'effect', field: 'createdAt', hidden: true },
      { label: `${prefix}Modified At`, kind: 'effect', field: 'modifiedAt', hidden: true }
    ];
    parameters.forEach((parameter) => columns.push(...customColumns(`${prefix}Effect Parameter: ${parameter.name}`, parameter)));
    return columns;
  }

  function readGrid(workbook, name, requiredSheet) {
    const XLSX = dependencies();
    const sheet = workbook.Sheets[name];
    if (!sheet) {
      if (requiredSheet === false) return null;
      throw new Error(`Required worksheet ${name} is missing.`);
    }
    const range = XLSX.utils.decode_range(sheet['!ref'] || 'A1');
    const rows = [];
    for (let row = range.s.r; row <= range.e.r; row += 1) {
      const values = [];
      for (let column = range.s.c; column <= range.e.c; column += 1) {
        const cell = sheet[XLSX.utils.encode_cell({ r: row, c: column })];
        values[column] = cell ? text(cell.w === undefined ? cell.v : cell.w) : '';
      }
      rows[row] = values;
    }
    return { name, rows };
  }

  function rowValues(grid, row) {
    return grid.rows[row] || [];
  }

  function blankRow(grid, row, maximumColumn) {
    const values = rowValues(grid, row);
    for (let column = 0; column <= maximumColumn; column += 1) {
      if (text(values[column]).trim()) return false;
    }
    return true;
  }

  function tableAt(grid, headerRow, requiredTable) {
    const XLSX = dependencies();
    const headerValues = rowValues(grid, headerRow);
    if (!headerValues || !headerValues.some((value) => text(value).trim())) {
      if (requiredTable === false) return null;
      throw new Error(`Worksheet ${grid.name} has no header at row ${headerRow + 1}.`);
    }
    const headers = [];
    headerValues.forEach((value, column) => { if (text(value).trim()) headers[column] = text(value).trim(); });
    const maximumColumn = headers.length - 1;
    const seen = new Set();
    headers.forEach((header) => {
      if (!header) return;
      if (seen.has(header)) throw new Error(`Worksheet ${grid.name} has duplicate column ${header}.`);
      seen.add(header);
    });
    const headerCells = {};
    headers.forEach((header, column) => {
      if (!header) return;
      headerCells[header] = { sheet: grid.name, cell: `${XLSX.utils.encode_col(column)}${headerRow + 1}`, row: headerRow, column, header, rawValue: header };
    });
    const records = [];
    for (let row = headerRow + 1; row < grid.rows.length && !blankRow(grid, row, maximumColumn); row += 1) {
      const values = {};
      const cells = {};
      headers.forEach((header, column) => {
        if (!header) return;
        const raw = text(rowValues(grid, row)[column]);
        values[header] = raw;
        cells[header] = { sheet: grid.name, cell: `${XLSX.utils.encode_col(column)}${row + 1}`, row, column, header, rawValue: raw };
      });
      records.push({ row, values, cells });
    }
    return { headerRow, headers: headers.filter(Boolean), headerCells, records, maximumColumn };
  }

  function table(grid, firstHeader, requiredTable) {
    const headerRow = grid.rows.findIndex((row) => text((row || [])[0]).trim() === firstHeader);
    if (headerRow < 0) {
      if (requiredTable === false) return null;
      throw new Error(`Worksheet ${grid.name} is missing the ${firstHeader} table.`);
    }
    return tableAt(grid, headerRow, requiredTable);
  }

  function section(grid, title, requiredSection) {
    const titleRow = grid.rows.findIndex((row) => text((row || [])[0]).trim() === title);
    if (titleRow < 0) {
      if (requiredSection === false) return null;
      throw new Error(`Worksheet ${grid.name} is missing section ${title}.`);
    }
    const result = tableAt(grid, titleRow + 1, requiredSection);
    if (result) result.titleRow = titleRow;
    return result;
  }

  function metadata(grid, headerRow) {
    const values = {};
    const cells = {};
    for (let row = 0; row < headerRow; row += 1) {
      const current = rowValues(grid, row);
      for (let column = 0; column < current.length - 1; column += 2) {
        const label = text(current[column]).trim();
        if (!label) continue;
        values[label] = text(current[column + 1]);
        cells[label] = { sheet: grid.name, cell: `${dependencies().utils.encode_col(column + 1)}${row + 1}`, row, column: column + 1, header: label, rawValue: text(current[column + 1]) };
      }
    }
    return { values, cells };
  }

  function sourceTracker(analysis, schema) {
    const maps = {};
    const format = schema || SCHEMA;
    function add(collection, recordKey, field, source) {
      if (!source) return;
      maps[collection] = maps[collection] || {};
      maps[collection][recordKey] = maps[collection][recordKey] || {};
      maps[collection][recordKey][field] = { sheet: source.sheet, cell: source.cell, header: source.header, rawValue: source.rawValue };
    }
    function finish() {
      Object.defineProperty(analysis, 'excelSource', { value: { format, maps }, enumerable: false, configurable: true });
    }
    return { maps, add, finish };
  }

  SE.storage = SE.storage || {};
  SE.storage.ExcelCompact = {
    SCHEMA, CURRENT_SCHEMA, SUPPORTED_SCHEMAS, SECTIONS, dependencies, text, required, status, booleanValue, booleanText, numericValue, timestamp,
    lambdaText, parseList, parseOptions, parameterText, parseParameterValue, parseHistoryValue,
    customColumns, effectColumns, readGrid, table, tableAt, section, metadata, sourceTracker
  };
})(typeof window !== 'undefined' ? window : globalThis);
