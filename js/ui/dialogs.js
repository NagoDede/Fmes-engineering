(function (global) {
  'use strict';
  const SE = global.SE = global.SE || {};
  SE.ui = SE.ui || {};

  function optionsHtml(options, value) {
    const selectedValues = Array.isArray(value) ? value.map(String) : [String(value === null || value === undefined ? '' : value)];
    return (options || []).map((option) => {
      const item = typeof option === 'object' ? option : { value: option, label: option };
      const selected = selectedValues.includes(String(item.value)) ? ' selected' : '';
      return `<option value="${SE.util.escapeHtml(item.value)}"${selected}>${SE.util.escapeHtml(item.label)}</option>`;
    }).join('');
  }

  function fieldHtml(field, value) {
    const key = SE.util.escapeHtml(field.key);
    const label = SE.util.escapeHtml(field.label);
    const required = field.required ? ' required' : '';
    const readonly = field.readonly ? ' readonly' : '';
    const help = field.help ? `<span class="form-help">${SE.util.escapeHtml(field.help)}</span>` : '';
    const current = value === undefined ? field.value : value;
    if (field.type === 'static') return `<div class="form-field ${field.wide ? 'wide' : ''}"><span class="form-label">${label}</span><div>${SE.util.escapeHtml(current)}</div>${help}</div>`;
    if (field.type === 'checkbox') return `<label class="form-field checkbox-field ${field.wide ? 'wide' : ''}"><input type="checkbox" name="${key}"${current ? ' checked' : ''}> <span>${label}</span>${help}</label>`;
    let control;
    if (field.type === 'textarea' || field.type === 'multiline') control = `<textarea name="${key}"${required}${readonly}>${SE.util.escapeHtml(current)}</textarea>`;
    else if (field.type === 'select' || field.type === 'multiselect') control = `<select name="${key}"${field.type === 'multiselect' ? ' multiple' : ''}${required}>${optionsHtml(field.options, current)}</select>`;
    else control = `<input type="${field.type || 'text'}" name="${key}" value="${SE.util.escapeHtml(current)}"${required}${readonly}${field.placeholder ? ` placeholder="${SE.util.escapeHtml(field.placeholder)}"` : ''}${field.step ? ` step="${field.step}"` : ''}>`;
    return `<div class="form-field ${field.wide ? 'wide' : ''}"><label for="field-${key}">${label}${field.required ? ' *' : ''}</label>${control.replace(`name="${key}"`, `name="${key}" id="field-${key}"`)}${help}</div>`;
  }

  function renderFields(fields, values) {
    return fields.map((field) => fieldHtml(field, values ? values[field.key] : undefined)).join('');
  }

  function readValues(container, fields) {
    const values = {};
    fields.forEach((field) => {
      if (field.type === 'static') return;
      const control = container.querySelector(`[name="${field.key.replace(/"/g, '\\"')}"]`);
      if (!control) return;
      if (field.type === 'checkbox') values[field.key] = control.checked;
      else if (field.type === 'multiselect') values[field.key] = Array.from(control.selectedOptions).map((option) => option.value);
      else if (field.type === 'number') values[field.key] = control.value === '' ? null : Number(control.value);
      else values[field.key] = control.value;
    });
    return values;
  }

  function dialogElement() {
    return document.getElementById('app-dialog');
  }

  function header(title) {
    return `<div class="dialog-header"><h2 id="dialog-title">${SE.util.escapeHtml(title)}</h2><button type="button" class="icon-button" data-dialog-close aria-label="Close dialog">×</button></div>`;
  }

  function bindClose(dialog) {
    dialog.querySelectorAll('[data-dialog-close]').forEach((button) => button.addEventListener('click', () => dialog.close()));
  }

  function show(dialog) {
    if (dialog.open) dialog.close();
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
  }

  function open(options) {
    const dialog = dialogElement();
    const fields = options.fields || [];
    dialog.classList.toggle('wide', Boolean(options.wide));
    dialog.querySelector('#dialog-content').innerHTML = `${header(options.title)}<form id="dialog-form"><div class="dialog-body">${options.intro ? `<div class="notice">${options.intro}</div>` : ''}${renderFields(fields, options.values)}<div class="dialog-error" role="alert" hidden></div></div><div class="dialog-footer"><button type="button" class="button" data-dialog-close>Cancel</button><button type="submit" class="button primary">${SE.util.escapeHtml(options.submitLabel || 'Save')}</button></div></form>`;
    bindClose(dialog);
    const form = dialog.querySelector('#dialog-form');
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const submit = form.querySelector('[type="submit"]');
      const error = dialog.querySelector('.dialog-error');
      submit.disabled = true;
      error.hidden = true;
      try {
        const result = await options.onSubmit(readValues(form, fields), form);
        if (result !== false) dialog.close();
      } catch (caught) {
        error.textContent = caught.message || String(caught);
        error.hidden = false;
      } finally {
        submit.disabled = false;
      }
    });
    show(dialog);
    return dialog;
  }

  function openCustom(options) {
    const dialog = dialogElement();
    dialog.classList.toggle('wide', Boolean(options.wide));
    dialog.querySelector('#dialog-content').innerHTML = `${header(options.title)}<div class="dialog-body">${options.html}</div>`;
    bindClose(dialog);
    show(dialog);
    if (options.onMount) options.onMount(dialog);
    return dialog;
  }

  function confirm(options) {
    return new Promise((resolve) => {
      let settled = false;
      const dialog = openCustom({
        title: options.title || 'Confirm operation',
        html: `<div class="notice ${options.danger ? 'warning' : ''}">${options.message}</div><div class="dialog-footer"><button type="button" class="button" data-confirm-cancel>Cancel</button><button type="button" class="button primary" data-confirm-ok>${SE.util.escapeHtml(options.confirmLabel || 'Continue')}</button></div>`,
        onMount(element) {
          element.querySelector('[data-confirm-ok]').addEventListener('click', () => { settled = true; element.close(); resolve(true); });
          element.querySelector('[data-confirm-cancel]').addEventListener('click', () => { settled = true; element.close(); resolve(false); });
          element.addEventListener('close', () => { if (!settled) resolve(false); }, { once: true });
        }
      });
      return dialog;
    });
  }

  function showError(error) {
    const message = error && error.message ? error.message : String(error);
    const dialog = dialogElement();
    if (dialog.open) {
      const target = dialog.querySelector('.dialog-error');
      if (target) {
        target.textContent = message;
        target.hidden = false;
        return;
      }
    }
    openCustom({ title: 'Operation not completed', html: `<div class="notice error" role="alert">${SE.util.escapeHtml(message)}</div><div class="dialog-footer"><button class="button primary" type="button" data-dialog-close>Close</button></div>` });
    bindClose(dialog);
  }

  function showMessage(title, message) {
    return openCustom({ title, html: `<div class="notice">${message}</div><div class="dialog-footer"><button class="button primary" type="button" data-dialog-close>Close</button></div>` });
  }

  function chooseFile(accept) {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = accept;
      input.onchange = () => resolve(input.files && input.files[0] ? input.files[0] : null);
      input.click();
    });
  }

  function customFields(analysis, scope, recordType, recordKey, configurationKey) {
    return SE.model.Parameters.definitions(analysis, scope, false).map((parameter) => {
      const type = parameter.dataType === 'multiline' ? 'textarea' : parameter.dataType === 'multiselect' ? 'multiselect' : parameter.dataType === 'dropdown' ? 'select' : parameter.dataType === 'boolean' ? 'checkbox' : parameter.dataType === 'number' ? 'number' : parameter.dataType === 'date' ? 'date' : 'text';
      return {
        key: `custom:${parameter.key}`, label: parameter.name, type,
        options: parameter.options, required: parameter.mandatory,
        value: SE.model.Parameters.getValue(analysis, parameter.key, recordType, recordKey, configurationKey),
        help: parameter.mandatory ? 'Mandatory' : ''
      };
    });
  }

  function customValues(fields, values) {
    const result = {};
    fields.filter((field) => field.key.startsWith('custom:')).forEach((field) => {
      result[field.key.slice(7)] = values[field.key];
    });
    return result;
  }

  SE.ui.Dialogs = { fieldHtml, renderFields, readValues, open, openCustom, confirm, showError, showMessage, chooseFile, customFields, customValues, close: () => dialogElement().close() };
})(typeof window !== 'undefined' ? window : globalThis);
