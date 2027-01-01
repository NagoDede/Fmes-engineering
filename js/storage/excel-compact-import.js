(function (global) {
  'use strict';
  const SE = global.SE = global.SE || {};

  function common() {
    return SE.storage.ExcelCompact;
  }

  function resolveKey(records, keyValue, idValue, label, configurationKey) {
    const key = common().text(keyValue).trim();
    const id = common().text(idValue).trim();
    const idMatches = id ? records.filter((record) => common().text(record.id || record.label || record.name).toLowerCase() === id.toLowerCase()) : [];
    if (idMatches.length) {
      const contextual = configurationKey ? idMatches.filter((record) => record.configurationKey === configurationKey) : idMatches;
      if (configurationKey && !contextual.length) throw new Error(`${label} ID ${id} is not present in the specified configuration.`);
      if (contextual.length === 1) return contextual[0].key;
      const keyed = key ? contextual.find((record) => record.key === key) || idMatches.find((record) => record.key === key) : null;
      if (keyed) return keyed.key;
      throw new Error(`${label} ID ${id} is ambiguous across configurations; preserve its technical key or add a configuration context.`);
    }
    if (key) {
      const byKey = records.find((record) => record.key === key);
      if (byKey) return byKey.key;
    }
    throw new Error(`${label} could not be resolved${key ? ` from key ${key}` : ''}${id ? ` from ID ${id}` : ''}.`);
  }

  function optionalResolveKey(records, keyValue, idValue, label) {
    if (!common().text(keyValue).trim() && !common().text(idValue).trim()) return null;
    return resolveKey(records, keyValue, idValue, label);
  }

  function trackRow(tracker, collection, record, row, mapping) {
    Object.entries(mapping).forEach(([field, header]) => tracker.add(collection, record.key, field, row.cells[header]));
  }

  function trackSource(tracker, collection, record, field, source) {
    tracker.add(collection, record.key, field, source);
  }

  function parameterByHeader(analysis, scope, baseLabel, prefix, keyValue) {
    const key = common().text(keyValue).trim();
    if (key) {
      const byKey = analysis.customParameters.find((parameter) => parameter.key === key);
      if (byKey) return byKey;
    }
    return analysis.customParameters.find((parameter) => parameter.scope === scope && (baseLabel === `${prefix}${parameter.name}` || baseLabel.endsWith(`Parameter: ${parameter.name}`))) || null;
  }

  function parseCustomValues(analysis, tracker, table, row, options) {
    const now = options.now;
    table.headers.filter((header) => header.endsWith(' — Parameter Key')).forEach((parameterKeyHeader) => {
      const baseLabel = parameterKeyHeader.slice(0, -' — Parameter Key'.length);
      if (options.prefix && !baseLabel.startsWith(options.prefix)) return;
      const valueKeyHeader = `${baseLabel} — Value Key`;
      const statusHeader = `${baseLabel} — Status`;
      const createdHeader = `${baseLabel} — Created At`;
      const modifiedHeader = `${baseLabel} — Modified At`;
      const headers = [baseLabel, parameterKeyHeader, valueKeyHeader, statusHeader, createdHeader, modifiedHeader];
      if (!headers.some((header) => common().text(row.values[header]).trim())) return;
      const parameter = parameterByHeader(analysis, options.scope, baseLabel, options.prefix || '', row.values[parameterKeyHeader]);
      if (!parameter) throw new Error(`Custom parameter for ${baseLabel} at ${row.cells[parameterKeyHeader] ? row.cells[parameterKeyHeader].cell : 'unknown cell'} could not be resolved.`);
      const value = {
        key: common().text(row.values[valueKeyHeader]).trim() || SE.util.uid('parameter-value'),
        parameterKey: parameter.key,
        recordType: options.recordType,
        recordKey: options.recordKey,
        configurationKey: options.configurationKey || null,
        value: common().parseParameterValue(parameter, row.values[baseLabel]),
        status: common().status(row.values[statusHeader]),
        createdAt: common().timestamp(row.values[createdHeader], now),
        modifiedAt: common().timestamp(row.values[modifiedHeader], now)
      };
      SE.model.Parameters.validateValue(parameter, value.value, parameter.mandatory);
      analysis.customParameterValues.push(value);
      trackRow(tracker, 'customParameterValues', value, row, {
        value: baseLabel, parameterKey: parameterKeyHeader, key: valueKeyHeader,
        status: statusHeader, createdAt: createdHeader, modifiedAt: modifiedHeader
      });
    });
  }

  function parseParameters(analysis, tracker, grid, now) {
    const table = common().section(grid, common().SECTIONS.customParameters, false);
    if (!table) return;
    table.records.forEach((row) => {
      const parameter = {
        key: common().text(row.values['Parameter Key']).trim() || SE.util.uid('parameter'),
        name: common().required(row.values.Name, 'Parameter name'),
        dataType: common().required(row.values['Data Type'], 'Parameter data type'),
        scope: common().required(row.values.Scope, 'Parameter scope'),
        defaultValue: '', mandatory: common().booleanValue(row.values.Mandatory, false),
        status: common().status(row.values.Status),
        displayOrder: common().numericValue(row.values['Display Order'], 'Parameter display order', 1),
        options: common().parseOptions(row.values.Options),
        createdAt: common().timestamp(row.values['Created At'], now), modifiedAt: common().timestamp(row.values['Modified At'], now)
      };
      parameter.defaultValue = common().parseParameterValue(parameter, row.values['Default Value']);
      SE.model.Parameters.validateValue(parameter, parameter.defaultValue, false);
      analysis.customParameters.push(parameter);
      trackRow(tracker, 'customParameters', parameter, row, {
        key: 'Parameter Key', name: 'Name', dataType: 'Data Type', scope: 'Scope', defaultValue: 'Default Value',
        mandatory: 'Mandatory', status: 'Status', displayOrder: 'Display Order', options: 'Options',
        createdAt: 'Created At', modifiedAt: 'Modified At'
      });
    });
  }

  function parseScales(analysis, tracker, grid, now) {
    [['severityScale', common().SECTIONS.severityScale, 'Severity Key', 'severity'], ['probabilityScale', common().SECTIONS.probabilityScale, 'Probability Key', 'probability']].forEach(([collection, title, keyHeader, prefix]) => {
      const table = common().section(grid, title, false);
      if (!table) return;
      table.records.forEach((row) => {
        const level = {
          key: common().text(row.values[keyHeader]).trim() || SE.util.uid(prefix),
          label: common().required(row.values.Label, `${prefix} label`),
          level: common().numericValue(row.values.Level, `${prefix} level`, null),
          description: common().text(row.values.Description), status: common().status(row.values.Status)
        };
        analysis[collection].push(level);
        trackRow(tracker, collection, level, row, { key: keyHeader, label: 'Label', level: 'Level', description: 'Description', status: 'Status' });
      });
    });
  }

  function ensureConfiguration(analysis, tracker, keyValue, idValue, source, now) {
    const key = common().text(keyValue).trim();
    const id = common().text(idValue).trim();
    const byId = id ? analysis.configurations.find((configuration) => configuration.id.toLowerCase() === id.toLowerCase()) : null;
    if (byId) return byId;
    const byKey = key ? analysis.configurations.find((configuration) => configuration.key === key) : null;
    if (byKey) return byKey;
    if (!id && !key) throw new Error('A configuration ID or key is required.');
    const configuration = {
      key: key || SE.util.uid('configuration'), id: id || key, name: id || key,
      description: 'Added during XLSX import.', status: 'active', createdAt: now, modifiedAt: now
    };
    analysis.configurations.push(configuration);
    ['key', 'id', 'name', 'description', 'status', 'createdAt', 'modifiedAt'].forEach((field) => trackSource(tracker, 'configurations', configuration, field, source));
    return configuration;
  }

  function parseConfigurations(analysis, tracker, grid, now) {
    const table = common().section(grid, common().SECTIONS.configurations, false);
    if (!table) return;
    table.records.forEach((row) => {
      const configuration = {
        key: common().text(row.values['Configuration Key']).trim() || SE.util.uid('configuration'),
        id: common().required(row.values['Configuration ID'] || row.values.Name, 'Configuration ID'),
        name: common().text(row.values.Name).trim() || common().required(row.values['Configuration ID'], 'Configuration name'),
        description: common().text(row.values.Description), status: common().status(row.values.Status),
        createdAt: common().timestamp(row.values['Created At'], now), modifiedAt: common().timestamp(row.values['Modified At'], now)
      };
      analysis.configurations.push(configuration);
      trackRow(tracker, 'configurations', configuration, row, {
        key: 'Configuration Key', id: 'Configuration ID', name: 'Name', description: 'Description',
        status: 'Status', createdAt: 'Created At', modifiedAt: 'Modified At'
      });
    });
  }

  function effectGroups(analysis, tracker, table, now) {
    return table.headers.filter((header) => header.endsWith(' — Effect Key')).map((header) => {
      const prefix = header.slice(0, -' — Effect Key'.length);
      const configurationKeyHeader = `${prefix} — Configuration Key`;
      const keyedRow = table.records.find((row) => common().text(row.values[configurationKeyHeader]).trim());
      const source = keyedRow ? keyedRow.cells[configurationKeyHeader] : table.headerCells[header];
      const configuration = ensureConfiguration(analysis, tracker, keyedRow ? keyedRow.values[configurationKeyHeader] : '', prefix, source, now);
      return { prefix, configuration };
    });
  }

  function ensureFmesConfigurations(analysis, tracker, table, now) {
    table.records.forEach((row) => {
      const configuration = ensureConfiguration(analysis, tracker, row.values['Configuration Key'], row.values['Configuration ID'], row.cells['Configuration ID'] || row.cells['Configuration Key'], now);
      trackSource(tracker, 'configurations', configuration, 'id', row.cells['Configuration ID']);
    });
  }

  function parseFunctions(analysis, tracker, grid, now, mainTable) {
    const table = mainTable || common().section(grid, common().SECTIONS.functions, false);
    if (!table) return;
    const parents = new Map();
    table.records.forEach((row) => {
      const fn = {
        key: common().text(row.values['Function Key']).trim() || SE.util.uid('function'),
        id: common().required(row.values['Function ID'], 'Function ID'),
        title: common().required(row.values.Title, 'Function title'), description: common().text(row.values.Description),
        parentKey: null, status: common().status(row.values.Status),
        createdAt: common().timestamp(row.values['Created At'], now), modifiedAt: common().timestamp(row.values['Modified At'], now)
      };
      analysis.functions.push(fn);
      parents.set(fn.key, row);
      trackRow(tracker, 'functions', fn, row, {
        key: 'Function Key', id: 'Function ID', title: 'Title', description: 'Description', parentKey: 'Parent Function ID',
        status: 'Status', createdAt: 'Created At', modifiedAt: 'Modified At'
      });
      parseCustomValues(analysis, tracker, table, row, { now, scope: 'function', recordType: 'function', recordKey: fn.key, configurationKey: null, prefix: 'Function Parameter: ' });
    });
    analysis.functions.forEach((fn) => {
      const row = parents.get(fn.key);
      fn.parentKey = optionalResolveKey(analysis.functions, row.values['Parent Function Key'], row.values['Parent Function ID'], `Parent of ${fn.id}`);
    });
  }

  function parseEquipment(analysis, tracker, grid, now, mainTable) {
    const table = mainTable || common().section(grid, common().SECTIONS.equipment, false);
    if (!table) return;
    const parents = new Map();
    table.records.forEach((row) => {
      const equipment = {
        key: common().text(row.values['Equipment Key']).trim() || SE.util.uid('equipment'),
        id: common().required(row.values['Equipment ID'], 'Equipment ID'),
        title: common().required(row.values.Title, 'Equipment title'), description: common().text(row.values.Description),
        parentKey: null, status: common().status(row.values.Status),
        createdAt: common().timestamp(row.values['Created At'], now), modifiedAt: common().timestamp(row.values['Modified At'], now)
      };
      analysis.equipment.push(equipment);
      parents.set(equipment.key, row);
      trackRow(tracker, 'equipment', equipment, row, {
        key: 'Equipment Key', id: 'Equipment ID', title: 'Title', description: 'Description', parentKey: 'Parent Equipment ID',
        status: 'Status', createdAt: 'Created At', modifiedAt: 'Modified At'
      });
      parseCustomValues(analysis, tracker, table, row, { now, scope: 'equipment', recordType: 'equipment', recordKey: equipment.key, configurationKey: null, prefix: 'Equipment Parameter: ' });
    });
    analysis.equipment.forEach((equipment) => {
      const row = parents.get(equipment.key);
      equipment.parentKey = optionalResolveKey(analysis.equipment, row.values['Parent Equipment Key'], row.values['Parent Equipment ID'], `Parent of ${equipment.id}`);
    });
  }

  function parseFailureModes(analysis, tracker, table, now) {
    const owners = new Map();
    table.records.forEach((row) => {
      const failureMode = {
        key: common().text(row.values['Failure Mode Key']).trim() || SE.util.uid('failure-mode'),
        id: common().required(row.values['Failure Mode ID'], 'Failure Mode ID'),
        title: common().required(row.values.Title, 'Failure mode title'), cause: common().text(row.values.Cause),
        equipmentKey: null, localEffects: common().text(row.values['Local Effects']),
        localDetection: common().text(row.values['Local Detection']),
        lambda: common().text(row.values.Lambda).trim() ? SE.util.parseLambda(row.values.Lambda) : 0,
        status: common().status(row.values.Status), createdAt: common().timestamp(row.values['Created At'], now),
        modifiedAt: common().timestamp(row.values['Modified At'], now)
      };
      analysis.failureModes.push(failureMode);
      owners.set(failureMode.key, row);
      trackRow(tracker, 'failureModes', failureMode, row, {
        key: 'Failure Mode Key', id: 'Failure Mode ID', title: 'Title', cause: 'Cause', equipmentKey: 'Owning Equipment ID',
        localEffects: 'Local Effects', localDetection: 'Local Detection', lambda: 'Lambda', status: 'Status',
        createdAt: 'Created At', modifiedAt: 'Modified At'
      });
      parseCustomValues(analysis, tracker, table, row, { now, scope: 'failureMode', recordType: 'failureMode', recordKey: failureMode.key, configurationKey: null, prefix: 'FM Parameter: ' });
    });
    analysis.failureModes.forEach((failureMode) => {
      const row = owners.get(failureMode.key);
      failureMode.equipmentKey = resolveKey(analysis.equipment, row.values['Owning Equipment Key'], row.values['Owning Equipment ID'], `Owner of ${failureMode.id}`);
    });
  }

  function parseFunctionEquipmentLinks(analysis, tracker, grid, now) {
    const table = common().section(grid, common().SECTIONS.functionEquipmentLinks, false);
    if (!table) return;
    table.records.forEach((row) => {
      const link = {
        key: common().text(row.values['Link Key']).trim() || SE.util.uid('function-equipment'),
        functionKey: resolveKey(analysis.functions, row.values['Function Key'], row.values['Function ID'], 'Function/equipment link function'),
        equipmentKey: resolveKey(analysis.equipment, row.values['Equipment Key'], row.values['Equipment ID'], 'Function/equipment link equipment'),
        status: common().status(row.values.Status), createdAt: common().timestamp(row.values['Created At'], now),
        modifiedAt: common().timestamp(row.values['Modified At'], now)
      };
      analysis.functionEquipmentLinks.push(link);
      trackRow(tracker, 'functionEquipmentLinks', link, row, {
        key: 'Link Key', functionKey: 'Function ID', equipmentKey: 'Equipment ID', status: 'Status',
        createdAt: 'Created At', modifiedAt: 'Modified At'
      });
    });
  }

  function resolveList(records, keyValue, idValue, label) {
    const keys = common().parseList(keyValue);
    const ids = common().parseList(idValue);
    const length = Math.max(keys.length, ids.length);
    const result = [];
    for (let index = 0; index < length; index += 1) {
      const key = resolveKey(records, keys[index], ids[index], label);
      if (!result.includes(key)) result.push(key);
    }
    return result;
  }

  function parseFailureModeFunctionLinks(analysis, tracker, grid, table, now) {
    const section = common().section(grid, common().SECTIONS.failureModeFunctionLinks, false);
    if (section) section.records.forEach((row) => {
      const link = {
        key: common().text(row.values['Link Key']).trim() || SE.util.uid('failure-mode-function'),
        failureModeKey: resolveKey(analysis.failureModes, row.values['Failure Mode Key'], row.values['Failure Mode ID'], 'Failure-mode/function link failure mode'),
        functionKey: resolveKey(analysis.functions, row.values['Function Key'], row.values['Function ID'], 'Failure-mode/function link function'),
        status: common().status(row.values.Status), createdAt: common().timestamp(row.values['Created At'], now),
        modifiedAt: common().timestamp(row.values['Modified At'], now)
      };
      analysis.failureModeFunctionLinks.push(link);
      trackRow(tracker, 'failureModeFunctionLinks', link, row, {
        key: 'Link Key', failureModeKey: 'Failure Mode ID', functionKey: 'Function ID', status: 'Status',
        createdAt: 'Created At', modifiedAt: 'Modified At'
      });
    });
    (table ? table.records : []).forEach((row) => {
      const failureModeKey = resolveKey(analysis.failureModes, row.values['Failure Mode Key'], row.values['Failure Mode ID'], 'Failure mode relationship row');
      const desired = resolveList(analysis.functions, row.values['Attached Function Keys'], row.values['Attached Function IDs'], `Attached functions of ${row.values['Failure Mode ID']}`);
      const existing = analysis.failureModeFunctionLinks.filter((link) => link.failureModeKey === failureModeKey);
      existing.forEach((link) => {
        const nextStatus = desired.includes(link.functionKey) ? 'active' : 'inactive';
        if (link.status !== nextStatus) {
          link.status = nextStatus;
          link.modifiedAt = now;
          trackSource(tracker, 'failureModeFunctionLinks', link, 'status', row.cells['Attached Function IDs']);
        }
      });
      desired.forEach((functionKey) => {
        if (existing.some((link) => link.functionKey === functionKey)) return;
        const link = { key: SE.util.uid('failure-mode-function'), failureModeKey, functionKey, status: 'active', createdAt: now, modifiedAt: now };
        analysis.failureModeFunctionLinks.push(link);
        ['key', 'failureModeKey', 'functionKey', 'status', 'createdAt', 'modifiedAt'].forEach((field) => trackSource(tracker, 'failureModeFunctionLinks', link, field, row.cells['Attached Function IDs']));
      });
    });
  }

  function effectHasCustomValue(table, row, prefix) {
    return table.headers.some((header) => header.startsWith(`${prefix} — Effect Parameter: `) && common().text(row.values[header]).trim());
  }

  function parseEffects(analysis, tracker, table, groups, now) {
    table.records.forEach((row) => {
      const failureModeKey = resolveKey(analysis.failureModes, row.values['Failure Mode Key'], row.values['Failure Mode ID'], 'Failure effect failure mode');
      groups.forEach((group) => {
        const prefix = group.prefix;
        const columns = common().effectColumns(prefix, []);
        const populated = columns.some((column) => common().text(row.values[column.label]).trim()) || effectHasCustomValue(table, row, prefix);
        if (!populated) return;
        const configuration = group.configuration;
        const effect = {
          key: common().text(row.values[`${prefix} — Effect Key`]).trim() || SE.util.uid('failure-effect'),
          failureModeKey, configurationKey: configuration.key,
          nextHigherEffects: common().text(row.values[`${prefix} — Next Higher Effects`]),
          detection: common().text(row.values[`${prefix} — Detection`]),
          endEffects: common().text(row.values[`${prefix} — End Effects`]),
          severityKey: optionalResolveKey(analysis.severityScale, row.values[`${prefix} — Severity Key`], row.values[`${prefix} — Severity`], 'Failure effect severity'),
          probabilityKey: optionalResolveKey(analysis.probabilityScale, row.values[`${prefix} — Probability Key`], row.values[`${prefix} — Probability`], 'Failure effect probability'),
          status: common().status(row.values[`${prefix} — Status`]),
          createdAt: common().timestamp(row.values[`${prefix} — Created At`], now),
          modifiedAt: common().timestamp(row.values[`${prefix} — Modified At`], now)
        };
        analysis.failureEffects.push(effect);
        const mapping = {};
        columns.forEach((column) => {
          if (['key', 'configurationKey', 'nextHigherEffects', 'detection', 'endEffects', 'severityKey', 'probabilityKey', 'status', 'createdAt', 'modifiedAt'].includes(column.field)) mapping[column.field] = column.label;
        });
        mapping.severityKey = `${prefix} — Severity`;
        mapping.probabilityKey = `${prefix} — Probability`;
        trackRow(tracker, 'failureEffects', effect, row, mapping);
        parseCustomValues(analysis, tracker, table, row, { now, scope: 'configurationEffect', recordType: 'failureEffect', recordKey: effect.key, configurationKey: configuration.key, prefix: `${prefix} — Effect Parameter: ` });
      });
    });
  }

  function parseFmes(analysis, tracker, table, now) {
    const scopes = new Map();
    table.records.forEach((row) => {
      const mode = common().text(row.values['Calculation Mode']).trim().toLowerCase() === 'overridden' ? 'override' : 'calculated';
      const configurationKey = resolveKey(analysis.configurations, row.values['Configuration Key'], row.values['Configuration ID'], 'FMES configuration');
      const fmes = {
        key: common().text(row.values['FMES Key']).trim() || SE.util.uid('fmes'),
        id: common().required(row.values['FMES ID'], 'FMES ID'), title: common().required(row.values.Title, 'FMES title'),
        cause: common().text(row.values.Cause), configurationKey,
        scopeType: common().required(row.values['Scope Type'], 'FMES scope type'), scopeKey: null,
        localEffects: common().text(row.values['Local Effects']), localDetection: common().text(row.values['Local Detection']),
        lambdaMode: mode, overrideLambda: common().text(row.values['Override Lambda']).trim() ? SE.util.parseLambda(row.values['Override Lambda']) : null,
        overrideJustification: common().text(row.values['Override Justification']),
        overrideTimestamp: common().text(row.values['Override Timestamp']).trim() || (mode === 'override' ? now : null),
        overrideReference: common().text(row.values['Override Reference']), overrideAssumption: common().text(row.values['Override Assumption']),
        overrideReviewer: common().text(row.values['Override Reviewer']), overrideRestoredAt: common().text(row.values['Override Restored At']).trim() || null,
        nextHigherEffects: common().text(row.values['Next Higher Effects']), detection: common().text(row.values.Detection),
        endEffects: common().text(row.values['End Effects']),
        severityKey: optionalResolveKey(analysis.severityScale, row.values['Severity Key'], row.values.Severity, 'FMES severity'),
        probabilityKey: optionalResolveKey(analysis.probabilityScale, row.values['Probability Key'], row.values.Probability, 'FMES probability'),
        status: common().status(row.values.Status), isNewDraft: common().booleanValue(row.values['Is New Draft'], false),
        createdAt: common().timestamp(row.values['Created At'], now), modifiedAt: common().timestamp(row.values['Modified At'], now)
      };
      analysis.fmes.push(fmes);
      scopes.set(fmes.key, row);
      trackRow(tracker, 'fmes', fmes, row, {
        key: 'FMES Key', id: 'FMES ID', title: 'Title', cause: 'Cause', configurationKey: 'Configuration ID',
        scopeType: 'Scope Type', scopeKey: 'Scope ID', localEffects: 'Local Effects', localDetection: 'Local Detection',
        lambdaMode: 'Calculation Mode', overrideLambda: 'Override Lambda', overrideJustification: 'Override Justification',
        overrideTimestamp: 'Override Timestamp', overrideReference: 'Override Reference', overrideAssumption: 'Override Assumption',
        overrideReviewer: 'Override Reviewer', overrideRestoredAt: 'Override Restored At', nextHigherEffects: 'Next Higher Effects',
        detection: 'Detection', endEffects: 'End Effects', severityKey: 'Severity', probabilityKey: 'Probability',
        status: 'Status', isNewDraft: 'Is New Draft', createdAt: 'Created At', modifiedAt: 'Modified At'
      });
    });
    analysis.fmes.forEach((fmes) => {
      const row = scopes.get(fmes.key);
      if (fmes.scopeType === 'analysis') fmes.scopeKey = null;
      else {
        const records = fmes.scopeType === 'equipment' ? analysis.equipment : fmes.scopeType === 'function' ? analysis.functions : [];
        fmes.scopeKey = resolveKey(records, row.values['Scope Key'], row.values['Scope ID'], `FMES ${fmes.id} scope`);
      }
      parseCustomValues(analysis, tracker, table, row, { now, scope: 'fmes', recordType: 'fmes', recordKey: fmes.key, configurationKey: fmes.configurationKey, prefix: 'FMES Parameter: ' });
    });
  }

  function parseMemberships(analysis, tracker, grid, table, now) {
    const section = common().section(grid, common().SECTIONS.fmesMemberships, false);
    if (section) section.records.forEach((row) => {
      const configurationKey = optionalResolveKey(analysis.configurations, row.values['Configuration Key'], row.values['Configuration ID'], 'FMES membership configuration');
      const membership = {
        key: common().text(row.values['Membership Key']).trim() || SE.util.uid('fmes-membership'),
        fmesKey: resolveKey(analysis.fmes, row.values['FMES Key'], row.values['FMES ID'], 'FMES membership FMES', configurationKey),
        failureModeKey: resolveKey(analysis.failureModes, row.values['Failure Mode Key'], row.values['Failure Mode ID'], 'FMES membership failure mode'),
        status: common().status(row.values.Status), createdAt: common().timestamp(row.values['Created At'], now),
        modifiedAt: common().timestamp(row.values['Modified At'], now)
      };
      analysis.fmesMemberships.push(membership);
      trackRow(tracker, 'fmesMemberships', membership, row, {
        key: 'Membership Key', fmesKey: 'FMES ID', failureModeKey: 'Failure Mode ID', status: 'Status',
        createdAt: 'Created At', modifiedAt: 'Modified At'
      });
    });
    (table ? table.records : []).forEach((row) => {
      const configurationKey = resolveKey(analysis.configurations, row.values['Configuration Key'], row.values['Configuration ID'], 'FMES membership row configuration');
      const fmesKey = resolveKey(analysis.fmes, row.values['FMES Key'], row.values['FMES ID'], 'FMES membership row', configurationKey);
      const desired = resolveList(analysis.failureModes, row.values['Contributing Failure Mode Keys'], row.values['Contributing Failure Mode IDs'], `Contributors of ${row.values['FMES ID']}`);
      const existing = analysis.fmesMemberships.filter((membership) => membership.fmesKey === fmesKey);
      existing.forEach((membership) => {
        const nextStatus = desired.includes(membership.failureModeKey) ? 'active' : 'inactive';
        if (membership.status !== nextStatus) {
          membership.status = nextStatus;
          membership.modifiedAt = now;
          trackSource(tracker, 'fmesMemberships', membership, 'status', row.cells['Contributing Failure Mode IDs']);
        }
      });
      desired.forEach((failureModeKey) => {
        if (existing.some((membership) => membership.failureModeKey === failureModeKey)) return;
        const membership = { key: SE.util.uid('fmes-membership'), fmesKey, failureModeKey, status: 'active', createdAt: now, modifiedAt: now };
        analysis.fmesMemberships.push(membership);
        ['key', 'fmesKey', 'failureModeKey', 'status', 'createdAt', 'modifiedAt'].forEach((field) => trackSource(tracker, 'fmesMemberships', membership, field, row.cells['Contributing Failure Mode IDs']));
      });
    });
  }

  function parseHistory(analysis, tracker, grid, now) {
    const table = common().section(grid, common().SECTIONS.history, false);
    if (!table) return;
    table.records.forEach((row) => {
      const entry = {
        key: common().text(row.values['History Key']).trim() || SE.util.uid('history'),
        timestamp: common().timestamp(row.values.Timestamp, now),
        recordType: common().required(row.values['Record Type'], 'History record type'),
        recordKey: common().required(row.values['Record Key'], 'History record key'), recordId: common().text(row.values['Record ID']),
        operation: common().required(row.values.Operation, 'History operation'),
        previousValue: common().parseHistoryValue(row.values['Previous Value']), newValue: common().parseHistoryValue(row.values['New Value']),
        details: common().text(row.values.Details)
      };
      analysis.history.push(entry);
      trackRow(tracker, 'history', entry, row, {
        key: 'History Key', timestamp: 'Timestamp', recordType: 'Record Type', recordKey: 'Record Key', recordId: 'Record ID',
        operation: 'Operation', previousValue: 'Previous Value', newValue: 'New Value', details: 'Details'
      });
    });
  }

  function importWorkbook(workbook) {
    const now = new Date().toISOString();
    const fiveSheet = Boolean(workbook.Sheets.Analysis && workbook.Sheets.Equipment && workbook.Sheets.Functions);
    const fmeaGrid = common().readGrid(workbook, 'FMEA');
    const fmesGrid = common().readGrid(workbook, 'FMES');
    const analysisGrid = fiveSheet ? common().readGrid(workbook, 'Analysis') : null;
    const functionsGrid = fiveSheet ? common().readGrid(workbook, 'Functions') : null;
    const equipmentGrid = fiveSheet ? common().readGrid(workbook, 'Equipment') : null;
    const fmeaTable = common().table(fmeaGrid, 'Failure Mode Key');
    const fmesTable = common().table(fmesGrid, 'FMES Key');
    const functionsTable = fiveSheet ? common().table(functionsGrid, 'Function Key') : null;
    const equipmentTable = fiveSheet ? common().table(equipmentGrid, 'Equipment Key') : null;
    const configurationsTable = fiveSheet ? common().section(analysisGrid, common().SECTIONS.configurations) : null;
    const metadata = common().metadata(fiveSheet ? analysisGrid : fmeaGrid, fiveSheet ? configurationsTable.titleRow : fmeaTable.headerRow);
    const schema = common().text(metadata.values.Schema).trim() || (fiveSheet ? common().CURRENT_SCHEMA : common().SCHEMA);
    if (!common().SUPPORTED_SCHEMAS.includes(schema)) throw new Error(`Unsupported compact XLSX schema: ${schema}`);
    const analysis = {
      key: common().text(metadata.values['Analysis Key']).trim() || SE.util.uid('analysis'),
      id: common().required(metadata.values['Analysis ID'], 'Analysis ID'),
      name: common().required(metadata.values.Name, 'Analysis name'), description: common().text(metadata.values.Description),
      revision: common().text(metadata.values.Revision).trim() || 'A', lambdaUnit: common().text(metadata.values['Lambda Unit']),
      workingConfigurationKey: null, status: common().status(metadata.values['Analysis Status']),
      createdAt: common().timestamp(metadata.values['Created At'], now), modifiedAt: common().timestamp(metadata.values['Modified At'], now),
      configurations: [], functions: [], equipment: [], functionEquipmentLinks: [], failureModes: [],
      failureModeFunctionLinks: [], failureEffects: [], fmes: [], fmesMemberships: [], customParameters: [],
      customParameterValues: [], severityScale: [], probabilityScale: [], columnVisibility: {}, columnWidths: {},
      nextFailureModeNumber: 1, nextFmesNumber: 1, history: []
    };
    const tracker = common().sourceTracker(analysis, schema);
    const analysisFields = {
      key: 'Analysis Key', id: 'Analysis ID', name: 'Name', description: 'Description', revision: 'Revision',
      lambdaUnit: 'Lambda Unit', status: 'Analysis Status', createdAt: 'Created At', modifiedAt: 'Modified At'
    };
    Object.entries(analysisFields).forEach(([field, label]) => trackSource(tracker, 'analysis', analysis, field, metadata.cells[label]));
    const relationshipGrid = fiveSheet ? analysisGrid : fmeaGrid;
    const referenceGrid = fiveSheet ? analysisGrid : fmesGrid;
    parseParameters(analysis, tracker, referenceGrid, now);
    parseScales(analysis, tracker, referenceGrid, now);
    parseConfigurations(analysis, tracker, referenceGrid, now);
    const groups = effectGroups(analysis, tracker, fmeaTable, now);
    ensureFmesConfigurations(analysis, tracker, fmesTable, now);
    analysis.workingConfigurationKey = resolveKey(analysis.configurations, metadata.values['Working Configuration Key'], metadata.values['Working Configuration ID'], 'Working configuration');
    trackSource(tracker, 'analysis', analysis, 'workingConfigurationKey', metadata.cells['Working Configuration ID']);
    parseFunctions(analysis, tracker, fiveSheet ? functionsGrid : fmeaGrid, now, functionsTable);
    parseEquipment(analysis, tracker, fiveSheet ? equipmentGrid : fmeaGrid, now, equipmentTable);
    parseFailureModes(analysis, tracker, fmeaTable, now);
    parseFunctionEquipmentLinks(analysis, tracker, relationshipGrid, now);
    parseFailureModeFunctionLinks(analysis, tracker, relationshipGrid, fiveSheet ? null : fmeaTable, now);
    parseEffects(analysis, tracker, fmeaTable, groups, now);
    parseFmes(analysis, tracker, fmesTable, now);
    parseMemberships(analysis, tracker, referenceGrid, fiveSheet ? null : fmesTable, now);
    parseHistory(analysis, tracker, referenceGrid, now);
    analysis.failureModes.forEach((failureMode) => {
      const match = /^FM-(\d+)$/i.exec(failureMode.id);
      if (match) analysis.nextFailureModeNumber = Math.max(analysis.nextFailureModeNumber, Number(match[1]) + 1);
    });
    analysis.fmes.forEach((fmes) => {
      const match = /^FMES-(\d+)$/i.exec(fmes.id);
      if (match) analysis.nextFmesNumber = Math.max(analysis.nextFmesNumber, Number(match[1]) + 1);
    });
    analysis.nextFailureModeNumber = Math.max(analysis.nextFailureModeNumber, common().numericValue(metadata.values['Next Failure Mode Number'], 'Next Failure Mode Number', 1));
    analysis.nextFmesNumber = Math.max(analysis.nextFmesNumber, common().numericValue(metadata.values['Next FMES Number'], 'Next FMES Number', 1));
    trackSource(tracker, 'analysis', analysis, 'nextFailureModeNumber', metadata.cells['Next Failure Mode Number']);
    trackSource(tracker, 'analysis', analysis, 'nextFmesNumber', metadata.cells['Next FMES Number']);
    tracker.finish();
    SE.Validation.validateAnalysis(analysis, null);
    return analysis;
  }

  SE.storage = SE.storage || {};
  SE.storage.ExcelCompactImport = { importWorkbook, resolveKey, resolveList };
})(typeof window !== 'undefined' ? window : globalThis);
