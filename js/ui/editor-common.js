(function (global) {
  'use strict';
  const SE = global.SE = global.SE || {};
  SE.ui = SE.ui || {};

  function scaleOptions(scale) {
    return scale.filter((level) => level.status === 'active').sort((a, b) => a.level - b.level).map((level) => ({ value: level.key, label: `${level.label} — Level ${level.level}` }));
  }

  function recordOptions(records, includeInactive) {
    return records.filter((record) => includeInactive || record.status === 'active').sort((a, b) => SE.util.compareIds(a.id, b.id)).map((record) => ({ value: record.key, label: `${record.id} — ${record.title || record.name || ''}` }));
  }

  function withBlank(options, label) {
    return [{ value: '', label: label || '— None —' }, ...options];
  }

  function statusBadge(status) {
    return `<span class="badge ${status === 'inactive' ? 'inactive' : ''}">${SE.util.escapeHtml(status === 'inactive' ? 'INACTIVE' : 'ACTIVE')}</span>`;
  }

  function historyHtml(analysis, recordKey) {
    const entries = SE.services.History.forRecord(analysis, recordKey);
    if (!entries.length) return '<p class="muted">No history entries for this record.</p>';
    return `<table class="simple-table"><thead><tr><th>Timestamp</th><th>Operation</th><th>Previous value</th><th>New value</th><th>Details</th></tr></thead><tbody>${entries.map((entry) => `<tr><td>${SE.util.escapeHtml(entry.timestamp)}</td><td>${SE.util.escapeHtml(entry.operation)}</td><td><pre>${SE.util.escapeHtml(JSON.stringify(entry.previousValue, null, 2))}</pre></td><td><pre>${SE.util.escapeHtml(JSON.stringify(entry.newValue, null, 2))}</pre></td><td>${SE.util.escapeHtml(entry.details)}</td></tr>`).join('')}</tbody></table>`;
  }

  function showHistory(analysis, recordKey, title) {
    SE.ui.Dialogs.openCustom({ title: `History — ${title}`, wide: true, html: historyHtml(analysis, recordKey) });
  }

  async function inactivate(app, analysis, recordType, recordKey) {
    const entries = SE.services.Lifecycle.impact(analysis, recordType, recordKey);
    const root = entries.find((entry) => entry.recordType === recordType && entry.recordKey === recordKey);
    if (!root) return false;
    const affected = entries.filter((entry) => entry.status === 'active');
    const message = `<p>Inactivate <strong>${SE.util.escapeHtml(root.recordId)}</strong> and its relevant active relationships?</p><ul>${affected.map((entry) => `<li>${SE.util.escapeHtml(entry.recordType)}: ${SE.util.escapeHtml(entry.recordId)} — ${SE.util.escapeHtml(entry.reason)}</li>`).join('')}</ul><p>Equipment is not inactivated merely because it is attached to a function. Records are retained for history.</p>`;
    if (!await SE.ui.Dialogs.confirm({ title: 'Confirm inactivation', message, danger: true, confirmLabel: 'Inactivate' })) return false;
    return app.commit(analysis.key, 'Inactivation', (draft) => SE.services.Lifecycle.inactivate(draft, recordType, recordKey));
  }

  async function reactivate(app, analysis, recordType, recordKey) {
    const candidates = SE.services.Lifecycle.reactivationImpact(analysis, recordType, recordKey);
    if (!candidates.length) {
      SE.ui.Dialogs.showMessage('Reactivation', 'No inactive records are available in this hierarchy.');
      return false;
    }
    const fields = candidates.map((entry) => ({
      key: `select:${entry.recordKey}`,
      label: `${entry.recordType} — ${entry.recordId} — ${entry.reason}`,
      type: 'checkbox',
      value: entry.recordType === recordType && entry.recordKey === recordKey
    }));
    return new Promise((resolve) => {
      SE.ui.Dialogs.open({
        title: 'Selective reactivation impact preview', fields, wide: true, submitLabel: 'Reactivate selected',
        intro: 'Only selected records and relationships will be reactivated. Parent and ownership prerequisites are validated.',
        onSubmit: (values) => {
          const selected = candidates.filter((entry) => values[`select:${entry.recordKey}`]).map((entry) => entry.recordKey);
          const result = app.commit(analysis.key, 'SelectiveReactivation', (draft) => SE.services.Lifecycle.reactivate(draft, recordType, recordKey, selected));
          resolve(result);
          return result;
        }
      });
    });
  }

  function referenceHtml(title, records, type) {
    return `<div><strong>${SE.util.escapeHtml(title)}</strong>${records.length ? `<ul>${records.map((record) => `<li><button type="button" class="link-button" data-action="select-record" data-record-type="${type}" data-key="${record.key}">${SE.util.escapeHtml(record.id)} — ${SE.util.escapeHtml(record.title || record.name || '')}</button></li>`).join('')}</ul>` : '<p class="muted small">None</p>'}</div>`;
  }

  function associationPanel(options) {
    const available = options.available.map((record) => `<option value="${SE.util.escapeHtml(record.key)}">${SE.util.escapeHtml(record.id)} — ${SE.util.escapeHtml(record.title || record.name || '')}</option>`).join('');
    const records = options.records.length ? options.records.map((record) => `<li><span><button type="button" class="link-button" data-action="select-record" data-record-type="${options.recordType}" data-key="${SE.util.escapeHtml(record.key)}">${SE.util.escapeHtml(record.id)} — ${SE.util.escapeHtml(record.title || record.name || '')}</button> ${statusBadge(record.status)}</span><button type="button" class="button danger" data-association-remove="${SE.util.escapeHtml(record.key)}" aria-label="Remove ${SE.util.escapeHtml(record.id)} association">Remove</button></li>`).join('') : `<li class="association-empty">${SE.util.escapeHtml(options.emptyText || 'No active associations.')}</li>`;
    const help = options.helpText || 'Only records in the association list are linked. New records have no default associations; the available list does not create links.';
    return `<section class="association-manager"><strong>${SE.util.escapeHtml(options.title)}</strong><p class="form-help">${SE.util.escapeHtml(help)}</p><ul class="association-list">${records}</ul><div class="association-add"><label for="${options.selectId}">Available ${SE.util.escapeHtml(options.recordLabel)} (not associated)</label><div><select id="${options.selectId}"${options.available.length ? '' : ' disabled'}><option value="">— Select ${SE.util.escapeHtml(options.recordLabel)} —</option>${available}</select><button type="button" id="${options.addId}" class="button primary"${options.available.length ? '' : ' disabled'}>${SE.util.escapeHtml(options.addLabel)}</button></div></div></section>`;
  }

  function bindAssociationControls(container, options) {
    const select = container.querySelector(`#${options.selectId}`);
    const add = container.querySelector(`#${options.addId}`);
    if (add) add.addEventListener('click', () => {
      if (!select.value) {
        SE.ui.Dialogs.showMessage('Association required', `Select ${SE.util.escapeHtml(options.recordLabel)} before adding an association.`);
        return;
      }
      add.disabled = true;
      const result = options.onAdd(select.value);
      if (result === false) add.disabled = false;
    });
    container.querySelectorAll('[data-association-remove]').forEach((button) => button.addEventListener('click', () => {
      button.disabled = true;
      const result = options.onRemove(button.dataset.associationRemove);
      if (result === false) button.disabled = false;
    }));
  }

  SE.ui.EditorCommon = { scaleOptions, recordOptions, withBlank, statusBadge, historyHtml, showHistory, inactivate, reactivate, referenceHtml, associationPanel, bindAssociationControls };
})(typeof window !== 'undefined' ? window : globalThis);
