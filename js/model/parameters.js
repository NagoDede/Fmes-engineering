(function (global) {
  'use strict';
  const SE = global.SE = global.SE || {};
  SE.model = SE.model || {};

  const TYPES = ['text', 'multiline', 'number', 'boolean', 'date', 'dropdown', 'multiselect'];
  const SCOPES = ['failureMode', 'configurationEffect', 'fmes', 'function', 'equipment'];

  function createDefinition(analysis, input) {
    const name = SE.util.normaliseText(input.name);
    if (!name) throw new Error('Parameter name is required.');
    if (!TYPES.includes(input.dataType)) throw new Error(`Unsupported parameter type: ${input.dataType}`);
    if (!SCOPES.includes(input.scope)) throw new Error(`Unsupported parameter scope: ${input.scope}`);
    if (analysis.customParameters.some((parameter) => parameter.name.toLowerCase() === name.toLowerCase() && parameter.scope === input.scope)) {
      throw new Error(`Parameter ${name} already exists for this scope.`);
    }
    if (['dropdown', 'multiselect'].includes(input.dataType) && (!Array.isArray(input.options) || !input.options.length)) {
      throw new Error('Dropdown and multiselect parameters require at least one option.');
    }
    const parameter = {
      key: SE.util.uid('parameter'),
      name,
      dataType: input.dataType,
      scope: input.scope,
      defaultValue: input.defaultValue === undefined ? defaultValue(input.dataType) : input.defaultValue,
      mandatory: Boolean(input.mandatory),
      status: 'active',
      displayOrder: Number.isFinite(Number(input.displayOrder)) ? Number(input.displayOrder) : analysis.customParameters.length + 1,
      options: Array.isArray(input.options) ? input.options.map((option) => SE.util.normaliseText(option)).filter(Boolean) : [],
      createdAt: new Date().toISOString(),
      modifiedAt: new Date().toISOString()
    };
    validateValue(parameter, parameter.defaultValue, false);
    analysis.customParameters.push(parameter);
    SE.services.History.record(analysis, { recordType: 'Parameter', recordKey: parameter.key, recordId: parameter.name, operation: 'Creation', newValue: parameter });
    return parameter;
  }

  function defaultValue(dataType) {
    if (dataType === 'boolean') return false;
    if (dataType === 'multiselect') return [];
    if (dataType === 'number') return null;
    return '';
  }

  function updateDefinition(analysis, parameterKey, changes) {
    const parameter = analysis.customParameters.find((item) => item.key === parameterKey);
    if (!parameter) throw new Error('Parameter definition not found.');
    const previousValue = SE.util.clone(parameter);
    if (changes.name !== undefined) {
      const name = SE.util.normaliseText(changes.name);
      if (!name) throw new Error('Parameter name is required.');
      if (analysis.customParameters.some((item) => item.key !== parameterKey && item.scope === parameter.scope && item.name.toLowerCase() === name.toLowerCase())) {
        throw new Error(`Parameter ${name} already exists for this scope.`);
      }
      parameter.name = name;
    }
    if (changes.dataType !== undefined && changes.dataType !== parameter.dataType && analysis.customParameterValues.some((value) => value.parameterKey === parameterKey)) {
      throw new Error('Cannot change the data type after values have been recorded.');
    }
    ['dataType', 'defaultValue', 'mandatory', 'displayOrder', 'options'].forEach((field) => {
      if (changes[field] !== undefined) parameter[field] = changes[field];
    });
    parameter.displayOrder = Number(parameter.displayOrder);
    parameter.modifiedAt = new Date().toISOString();
    validateValue(parameter, parameter.defaultValue, false);
    SE.services.History.record(analysis, { recordType: 'Parameter', recordKey: parameter.key, recordId: parameter.name, operation: 'Modification', previousValue, newValue: SE.util.clone(parameter) });
    return parameter;
  }

  function setDefinitionStatus(analysis, parameterKey, status) {
    const parameter = analysis.customParameters.find((item) => item.key === parameterKey);
    if (!parameter) throw new Error('Parameter definition not found.');
    if (!['active', 'inactive'].includes(status)) throw new Error('Invalid parameter status.');
    const previousValue = parameter.status;
    parameter.status = status;
    parameter.modifiedAt = new Date().toISOString();
    SE.services.History.record(analysis, { recordType: 'Parameter', recordKey: parameter.key, recordId: parameter.name, operation: status === 'active' ? 'Reactivation' : 'Inactivation', previousValue, newValue: status, details: 'Historical parameter values preserved.' });
  }

  function definitions(analysis, scope, includeInactive) {
    return analysis.customParameters
      .filter((parameter) => parameter.scope === scope && (includeInactive || parameter.status === 'active'))
      .sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name));
  }

  function valueRecord(analysis, parameterKey, recordType, recordKey, configurationKey) {
    return analysis.customParameterValues.find((value) => value.parameterKey === parameterKey && value.recordType === recordType && value.recordKey === recordKey && (value.configurationKey || null) === (configurationKey || null));
  }

  function getValue(analysis, parameterKey, recordType, recordKey, configurationKey) {
    const parameter = analysis.customParameters.find((item) => item.key === parameterKey);
    const existing = valueRecord(analysis, parameterKey, recordType, recordKey, configurationKey);
    return existing ? SE.util.clone(existing.value) : SE.util.clone(parameter ? parameter.defaultValue : null);
  }

  function getValues(analysis, scope, recordType, recordKey, configurationKey, includeInactive) {
    const result = {};
    definitions(analysis, scope, includeInactive).forEach((parameter) => {
      result[parameter.key] = getValue(analysis, parameter.key, recordType, recordKey, configurationKey);
    });
    return result;
  }

  function setValue(analysis, parameterKey, recordType, recordKey, configurationKey, value) {
    const parameter = analysis.customParameters.find((item) => item.key === parameterKey);
    if (!parameter) throw new Error('Parameter definition not found.');
    validateValue(parameter, value, parameter.mandatory);
    let existing = valueRecord(analysis, parameterKey, recordType, recordKey, configurationKey);
    const previousValue = existing ? SE.util.clone(existing.value) : null;
    if (existing) {
      existing.value = SE.util.clone(value);
      existing.modifiedAt = new Date().toISOString();
      existing.status = 'active';
    } else {
      existing = {
        key: SE.util.uid('parameter-value'), parameterKey, recordType, recordKey,
        configurationKey: configurationKey || null, value: SE.util.clone(value), status: 'active',
        createdAt: new Date().toISOString(), modifiedAt: new Date().toISOString()
      };
      analysis.customParameterValues.push(existing);
    }
    SE.services.History.record(analysis, { recordType: 'ParameterValue', recordKey: existing.key, recordId: parameter.name, operation: 'Modification', previousValue, newValue: SE.util.clone(value), details: `${recordType}:${recordKey}${configurationKey ? `:${configurationKey}` : ''}` });
    return existing;
  }

  function validateValue(parameter, value, mandatory) {
    const empty = value === null || value === undefined || value === '' || (Array.isArray(value) && !value.length);
    if (mandatory && empty) throw new Error(`Parameter ${parameter.name} is mandatory.`);
    if (empty) return;
    switch (parameter.dataType) {
      case 'text':
      case 'multiline':
      case 'date':
        if (typeof value !== 'string') throw new Error(`Parameter ${parameter.name} requires text.`);
        if (parameter.dataType === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error(`Parameter ${parameter.name} requires a valid date.`);
        break;
      case 'number':
        if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`Parameter ${parameter.name} requires a finite number.`);
        break;
      case 'boolean':
        if (typeof value !== 'boolean') throw new Error(`Parameter ${parameter.name} requires a boolean.`);
        break;
      case 'dropdown':
        if (!parameter.options.includes(value)) throw new Error(`Parameter ${parameter.name} requires a listed option.`);
        break;
      case 'multiselect':
        if (!Array.isArray(value) || value.some((item) => !parameter.options.includes(item))) throw new Error(`Parameter ${parameter.name} requires listed options.`);
        break;
      default:
        throw new Error(`Unsupported parameter type: ${parameter.dataType}`);
    }
  }

  function copyValues(analysis, source, target) {
    analysis.customParameterValues
      .filter((value) => value.recordType === source.recordType && value.recordKey === source.recordKey && (value.configurationKey || null) === (source.configurationKey || null))
      .forEach((value) => {
        analysis.customParameterValues.push({
          ...SE.util.clone(value), key: SE.util.uid('parameter-value'), recordType: target.recordType,
          recordKey: target.recordKey, configurationKey: target.configurationKey || null,
          createdAt: new Date().toISOString(), modifiedAt: new Date().toISOString()
        });
      });
  }

  SE.model.Parameters = { TYPES, SCOPES, createDefinition, updateDefinition, setDefinitionStatus, definitions, getValue, getValues, setValue, validateValue, copyValues, valueRecord };
})(typeof window !== 'undefined' ? window : globalThis);
