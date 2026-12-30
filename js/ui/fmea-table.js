(function (global) {
  'use strict';
  const SE = global.SE = global.SE || {};
  SE.ui = SE.ui || {};

  class EngineeringTable {
    constructor(container, options) {
      this.container = container;
      this.options = options || {};
      this.storageKey = this.options.storageKey || 'table';
      this.context = {};
      this.columns = [];
      this.rows = [];
    }

    getColumns() { return []; }
    getRecords() { return []; }
    getRow() { return {}; }
    rowClass() { return ''; }

    tableState() {
      const analysis = this.options.analysis;
      const key = `${analysis.key}:${this.storageKey}`;
      if (!SE.state.ui.table[key]) SE.state.ui.table[key] = { filter: '', sort: null };
      return SE.state.ui.table[key];
    }

    render(context) {
      this.context = context || {};
      const analysis = this.options.analysis;
      this.columns = this.getColumns();
      const state = this.tableState();
      if (!state.sort || !this.columns.some((column) => column.key === state.sort.key)) state.sort = { key: this.columns[0].key, direction: 1 };
      const visibility = analysis.columnVisibility[this.storageKey] || {};
      const widths = analysis.columnWidths[this.storageKey] || {};
      this.rows = this.getRecords(this.context).map((record) => ({ record, values: this.getRow(record, this.context) }));
      this.rows.sort((a, b) => {
        const left = this.sortValue(a.values[state.sort.key]);
        const right = this.sortValue(b.values[state.sort.key]);
        const comparison = typeof left === 'number' && typeof right === 'number' ? left - right : String(left).localeCompare(String(right), undefined, { numeric: true, sensitivity: 'base' });
        return comparison * state.sort.direction;
      });
      const visible = this.columns.filter((column) => visibility[column.key] !== false);
      const totalWidth = visible.reduce((sum, column) => sum + Number(widths[column.key] || column.width || 170), 0);
      this.container.innerHTML = `<section class="table-panel" data-table="${this.storageKey}">
        <div class="table-toolbar">
          <input type="search" data-table-filter value="${SE.util.escapeHtml(state.filter)}" placeholder="Filter records" aria-label="Filter table records">
          <label><input type="checkbox" data-show-inactive${this.context.showInactive ? ' checked' : ''}> Include inactive</label>
          <details class="column-menu"><summary>Columns</summary><div class="column-menu-panel">${this.columns.map((column) => `<label><input type="checkbox" data-column-visibility="${SE.util.escapeHtml(column.key)}"${visibility[column.key] !== false ? ' checked' : ''}> ${SE.util.escapeHtml(column.label)}</label>`).join('')}</div></details>
          ${this.context.configurationId ? `<span class="badge">Configuration: ${SE.util.escapeHtml(this.context.configurationId)}</span>` : ''}
          <span class="table-count" data-table-count></span>
        </div>
        <div class="table-scroll"><table class="engineering-table" style="min-width:${totalWidth}px"><colgroup>${visible.map((column) => `<col data-col="${SE.util.escapeHtml(column.key)}" style="width:${Number(widths[column.key] || column.width || 170)}px">`).join('')}</colgroup><thead><tr>${visible.map((column) => `<th data-column="${SE.util.escapeHtml(column.key)}" style="width:${Number(widths[column.key] || column.width || 170)}px"><button type="button" class="sort-button" data-sort="${SE.util.escapeHtml(column.key)}">${SE.util.escapeHtml(column.label)}${state.sort.key === column.key ? (state.sort.direction === 1 ? ' ▲' : ' ▼') : ''}</button><span class="column-resizer" data-resize="${SE.util.escapeHtml(column.key)}" title="Resize column"></span></th>`).join('')}</tr></thead><tbody>${this.rows.length ? this.rows.map((row, index) => this.rowHtml(row, index, visible)).join('') : `<tr><td colspan="${visible.length}" class="empty-state">No records in this context.</td></tr>`}</tbody></table></div>
      </section>`;
      this.bind(visible);
      this.applyFilter();
      return this;
    }

    sortValue(value) {
      if (Array.isArray(value)) return value.join(', ');
      if (value === null || value === undefined) return '';
      return value;
    }

    displayValue(value) {
      if (Array.isArray(value)) return value.join(', ');
      if (typeof value === 'boolean') return value ? 'Yes' : 'No';
      if (value === null || value === undefined) return '';
      return String(value);
    }

    rowHtml(row, index, visible) {
      const classes = [row.record.status === 'inactive' ? 'inactive-row' : '', this.rowClass(row.record, row.values)].filter(Boolean).join(' ');
      return `<tr data-row-index="${index}" data-record-key="${row.record.key}" class="${classes}">${visible.map((column) => {
        const value = this.displayValue(row.values[column.key]);
        const content = column.key === 'id' && this.options.onEdit
          ? `<button type="button" class="link-button" data-edit-key="${row.record.key}">${SE.util.escapeHtml(value)}</button>`
          : SE.util.escapeHtml(value);
        return `<td>${content}</td>`;
      }).join('')}</tr>`;
    }

    bind(visible) {
      const filter = this.container.querySelector('[data-table-filter]');
      filter.addEventListener('input', () => {
        this.tableState().filter = filter.value;
        this.applyFilter();
      });
      this.container.querySelector('[data-show-inactive]').addEventListener('change', (event) => {
        this.context.showInactive = event.target.checked;
        this.render(this.context);
      });
      this.container.querySelectorAll('[data-column-visibility]').forEach((input) => input.addEventListener('change', () => {
        if (this.options.onColumnVisibility) this.options.onColumnVisibility(input.dataset.columnVisibility, input.checked);
      }));
      this.container.querySelectorAll('[data-sort]').forEach((button) => button.addEventListener('click', () => {
        const state = this.tableState();
        if (state.sort.key === button.dataset.sort) state.sort.direction *= -1;
        else state.sort = { key: button.dataset.sort, direction: 1 };
        this.render(this.context);
      }));
      this.container.querySelectorAll('[data-edit-key]').forEach((button) => button.addEventListener('click', (event) => {
        event.stopPropagation();
        this.options.onEdit(button.dataset.editKey);
      }));
      this.container.querySelectorAll('tbody tr[data-record-key]').forEach((row) => row.addEventListener('click', () => {
        if (this.options.onSelect) this.options.onSelect(row.dataset.recordKey);
      }));
      this.container.querySelectorAll('[data-resize]').forEach((handle) => handle.addEventListener('pointerdown', (event) => this.startResize(event, handle)));
    }

    startResize(event, handle) {
      event.preventDefault();
      event.stopPropagation();
      const key = handle.dataset.resize;
      const header = handle.closest('th');
      const startX = event.clientX;
      const startWidth = header.getBoundingClientRect().width;
      handle.setPointerCapture(event.pointerId);
      const move = (moveEvent) => {
        const width = Math.max(70, startWidth + moveEvent.clientX - startX);
        header.style.width = `${width}px`;
        const col = this.container.querySelector(`[data-col="${key}"]`);
        if (col) col.style.width = `${width}px`;
      };
      const up = (upEvent) => {
        const width = Math.max(70, Math.round(startWidth + upEvent.clientX - startX));
        handle.removeEventListener('pointermove', move);
        handle.removeEventListener('pointerup', up);
        if (this.options.onColumnWidth) this.options.onColumnWidth(key, width);
      };
      handle.addEventListener('pointermove', move);
      handle.addEventListener('pointerup', up);
    }

    applyFilter() {
      const filter = this.tableState().filter.trim().toLowerCase();
      let count = 0;
      this.container.querySelectorAll('tbody tr[data-row-index]').forEach((rowElement) => {
        const row = this.rows[Number(rowElement.dataset.rowIndex)];
        const matches = !filter || Object.values(row.values).some((value) => this.displayValue(value).toLowerCase().includes(filter));
        rowElement.hidden = !matches;
        if (matches) count += 1;
      });
      const countElement = this.container.querySelector('[data-table-count]');
      if (countElement) countElement.textContent = `${count} of ${this.rows.length} record${this.rows.length === 1 ? '' : 's'}`;
    }
  }

  class FmeaTable extends EngineeringTable {
    constructor(container, options) {
      super(container, { ...options, storageKey: 'fmea' });
    }

    static getRecords(analysis, context) {
      const showInactive = Boolean(context.showInactive);
      let records = analysis.failureModes.slice();
      if (context.type === 'equipment') {
        const equipmentKeys = context.includeSubEquipment
          ? SE.services.Hierarchy.descendantKeys(analysis.equipment, context.equipmentKey, true)
          : [context.equipmentKey];
        records = records.filter((failureMode) => equipmentKeys.includes(failureMode.equipmentKey));
      } else if (context.type === 'failureMode') {
        records = records.filter((failureMode) => failureMode.key === context.failureModeKey);
      }
      return records.filter((failureMode) => showInactive || failureMode.status === 'active').sort((a, b) => SE.util.compareIds(a.id, b.id));
    }

    getRecords(context) {
      return FmeaTable.getRecords(this.options.analysis, context);
    }

    getColumns() {
      const analysis = this.options.analysis;
      const columns = [
        { key: 'id', label: 'Failure Mode ID', width: 130 },
        { key: 'title', label: 'Failure Mode Title', width: 210 },
        { key: 'cause', label: 'Cause', width: 220 },
        { key: 'attachedFunctions', label: 'Attached Functions', width: 220 },
        { key: 'localEffects', label: 'Local Effects', width: 220 },
        { key: 'localDetection', label: 'Local Detection', width: 200 },
        { key: 'lambda', label: 'Lambda', width: 130 },
        { key: 'nextHigherEffects', label: 'Next Higher Effects', width: 220 },
        { key: 'detection', label: 'Detection', width: 200 },
        { key: 'endEffects', label: 'End Effects', width: 220 },
        { key: 'severity', label: 'Severity', width: 120 },
        { key: 'probability', label: 'Probability', width: 150 }
      ];
      SE.model.Parameters.definitions(analysis, 'failureMode', false).forEach((parameter) => columns.push({ key: `customFM:${parameter.key}`, label: `FM: ${parameter.name}`, width: 170 }));
      SE.model.Parameters.definitions(analysis, 'configurationEffect', false).forEach((parameter) => columns.push({ key: `customEffect:${parameter.key}`, label: `Effects: ${parameter.name}`, width: 170 }));
      return columns;
    }

    getRow(failureMode, context) {
      const analysis = this.options.analysis;
      const configurationKey = context.configurationKey || analysis.workingConfigurationKey;
      const effect = SE.model.FailureEffects.get(analysis, failureMode.key, configurationKey) || {};
      const functions = SE.model.Relationships.functionsForFailureMode(analysis, failureMode.key).map((fn) => `${fn.id} — ${fn.title}`);
      const severity = analysis.severityScale.find((level) => level.key === effect.severityKey);
      const probability = analysis.probabilityScale.find((level) => level.key === effect.probabilityKey);
      const row = {
        id: failureMode.id, title: failureMode.title, cause: failureMode.cause,
        attachedFunctions: functions, localEffects: failureMode.localEffects, localDetection: failureMode.localDetection,
        lambda: SE.util.formatLambda(failureMode.lambda), nextHigherEffects: effect.nextHigherEffects || '',
        detection: effect.detection || '', endEffects: effect.endEffects || '',
        severity: severity ? `${severity.label} (${severity.level})` : '', probability: probability ? `${probability.label} (${probability.level})` : ''
      };
      SE.model.Parameters.definitions(analysis, 'failureMode', false).forEach((parameter) => {
        row[`customFM:${parameter.key}`] = SE.model.Parameters.getValue(analysis, parameter.key, 'failureMode', failureMode.key, null);
      });
      SE.model.Parameters.definitions(analysis, 'configurationEffect', false).forEach((parameter) => {
        row[`customEffect:${parameter.key}`] = effect.key ? SE.model.Parameters.getValue(analysis, parameter.key, 'failureEffect', effect.key, configurationKey) : parameter.defaultValue;
      });
      return row;
    }
  }

  SE.ui.EngineeringTable = EngineeringTable;
  SE.ui.FmeaTable = FmeaTable;
})(typeof window !== 'undefined' ? window : globalThis);
