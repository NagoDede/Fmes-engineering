(function (global) {
  'use strict';
  const SE = global.SE = global.SE || {};
  SE.ui = SE.ui || {};

  class Explorer {
    constructor(container, options) {
      this.container = container;
      this.options = options || {};
      this.menu = document.getElementById('tree-context-menu');
      this.dragged = null;
      this.bindTree();
      this.bindControls();
      this.menu.addEventListener('click', (event) => {
        const button = event.target.closest('[data-tree-action]');
        if (!button || !this.contextNode) return;
        const action = button.dataset.treeAction;
        const node = this.contextNode;
        this.closeContextMenu();
        if (this.options.onAction) this.options.onAction(action, node);
      });
      document.addEventListener('click', (event) => {
        if (!this.menu.contains(event.target)) this.closeContextMenu();
      });
      document.addEventListener('keydown', (event) => { if (event.key === 'Escape') this.closeContextMenu(); });
    }

    node(analysis, id, label, type, key, children, status, context) {
      return { analysisKey: analysis.key, id, expandKey: `${analysis.key}:${id}`, label, type, key: key || id, children: children || [], status: status || 'active', context: context || { recordType: type } };
    }

    functionNode(analysis, fn, reference) {
      const node = this.node(analysis, `function:${fn.key}`, `${fn.id} ${fn.title}`, 'functionRecord', fn.key, [], fn.status, { recordType: 'function', parentKey: fn.parentKey || '', reference: Boolean(reference), draggable: !reference && fn.status === 'active' });
      if (reference) return node;
      const equipment = SE.model.Relationships.equipmentForFunction(analysis, fn.key).filter((item) => item.status === 'active');
      if (equipment.length) node.children.push(this.node(analysis, `function:${fn.key}:equipment`, 'Attached Equipment', 'group', null, equipment.map((item) => this.equipmentNode(analysis, item, true)), 'active', { recordType: 'group' }));
      const failureModes = analysis.failureModeFunctionLinks.filter((link) => link.functionKey === fn.key && link.status === 'active').map((link) => analysis.failureModes.find((failureMode) => failureMode.key === link.failureModeKey)).filter((failureMode) => failureMode && failureMode.status === 'active');
      if (failureModes.length) {
        const records = failureModes.map((failureMode) => this.node(analysis, `failure-mode:${failureMode.key}`, `${failureMode.id} ${failureMode.title}`, 'failureModeRecord', failureMode.key, [], failureMode.status, { recordType: 'failureMode', ownerKey: failureMode.equipmentKey, reference: true, draggable: false }));
        node.children.push(this.node(analysis, `function:${fn.key}:failure-modes`, 'Attached Failure Modes', 'group', null, records, 'active', { recordType: 'group' }));
      }
      const children = SE.services.Hierarchy.children(analysis.functions, fn.key).sort((a, b) => SE.util.compareIds(a.id, b.id));
      children.forEach((child) => node.children.push(this.functionNode(analysis, child, false)));
      return node;
    }

    equipmentNode(analysis, equipment, reference) {
      const node = this.node(analysis, `equipment:${equipment.key}`, `${equipment.id} ${equipment.title}`, 'equipmentRecord', equipment.key, [], equipment.status, { recordType: 'equipment', parentKey: equipment.parentKey || '', reference: Boolean(reference), draggable: !reference && equipment.status === 'active' });
      if (reference) return node;
      const functions = SE.model.Relationships.functionsForEquipment(analysis, equipment.key).filter((fn) => fn.status === 'active');
      if (functions.length) node.children.push(this.node(analysis, `equipment:${equipment.key}:functions`, 'Attached Functions', 'group', null, functions.map((fn) => this.functionNode(analysis, fn, true)), 'active', { recordType: 'group' }));
      const failureModes = analysis.failureModes.filter((failureMode) => failureMode.equipmentKey === equipment.key && failureMode.status === 'active').sort((a, b) => SE.util.compareIds(a.id, b.id));
      if (failureModes.length) {
        const records = failureModes.map((failureMode) => this.node(analysis, `failure-mode:${failureMode.key}`, `${failureMode.id} ${failureMode.title}`, 'failureModeRecord', failureMode.key, [], failureMode.status, { recordType: 'failureMode', ownerKey: equipment.key, reference: false, draggable: true }));
        node.children.push(this.node(analysis, `equipment:${equipment.key}:failure-modes`, 'Failure Modes', 'group', null, records, 'active', { recordType: 'failureModeGroup', ownerKey: equipment.key }));
      }
      const children = SE.services.Hierarchy.children(analysis.equipment, equipment.key).sort((a, b) => SE.util.compareIds(a.id, b.id));
      children.forEach((child) => node.children.push(this.equipmentNode(analysis, child, false)));
      return node;
    }

    analysisNode(analysis) {
      const roots = SE.services.Hierarchy.children(analysis.functions, null).sort((a, b) => SE.util.compareIds(a.id, b.id));
      const equipmentRoots = SE.services.Hierarchy.children(analysis.equipment, null).sort((a, b) => SE.util.compareIds(a.id, b.id));
      const working = SE.State.getWorkingConfiguration(analysis);
      const fmes = analysis.fmes.filter((item) => item.configurationKey === analysis.workingConfigurationKey && item.status === 'active').sort((a, b) => SE.util.compareIds(a.id, b.id));
      const inactive = [
        ...analysis.functions.filter((record) => record.status === 'inactive').map((record) => this.node(analysis, `inactive:function:${record.key}`, `${record.id} ${record.title}`, 'functionRecord', record.key, [], 'inactive', { recordType: 'function', parentKey: record.parentKey || '', inactive: true })),
        ...analysis.equipment.filter((record) => record.status === 'inactive').map((record) => this.node(analysis, `inactive:equipment:${record.key}`, `${record.id} ${record.title}`, 'equipmentRecord', record.key, [], 'inactive', { recordType: 'equipment', parentKey: record.parentKey || '', inactive: true })),
        ...analysis.failureModes.filter((record) => record.status === 'inactive').map((record) => this.node(analysis, `inactive:failure-mode:${record.key}`, `${record.id} ${record.title}`, 'failureModeRecord', record.key, [], 'inactive', { recordType: 'failureMode', ownerKey: record.equipmentKey, inactive: true })),
        ...analysis.fmes.filter((record) => record.status === 'inactive').map((record) => this.node(analysis, `inactive:fmes:${record.key}`, `${record.id} ${record.title}`, 'fmesRecord', record.key, [], 'inactive', { recordType: 'fmes', configurationKey: record.configurationKey, inactive: true }))
      ];
      const children = [
        this.node(analysis, 'all-fmea', 'All FMEA Entries', 'allFmea', 'all-fmea', [], 'active', { recordType: 'allFmea' }),
        this.node(analysis, 'functions-list', 'Functions List', 'functionsList', 'functions-list', roots.map((fn) => this.functionNode(analysis, fn, false)), 'active', { recordType: 'functionsList' }),
        this.node(analysis, 'equipment-list', 'Equipment List', 'equipmentList', 'equipment-list', equipmentRoots.map((equipment) => this.equipmentNode(analysis, equipment, false)), 'active', { recordType: 'equipmentList' }),
        this.node(analysis, 'fmes-list', `FMES${working ? ` [${working.id}]` : ''}`, 'fmesList', 'fmes-list', fmes.map((record) => this.node(analysis, `fmes:${record.key}`, `${record.id} ${record.title}`, 'fmesRecord', record.key, [], record.status, { recordType: 'fmes', configurationKey: record.configurationKey })), 'active', { recordType: 'fmesList' }),
        this.node(analysis, 'inactive-records', `Inactive Records (${inactive.length})`, 'inactiveList', 'inactive-records', inactive, 'active', { recordType: 'inactiveList' })
      ];
      return this.node(analysis, 'analysis', `${analysis.id} — ${analysis.name} Rev ${analysis.revision}`, 'analysis', analysis.key, children, analysis.status, { recordType: 'analysis' });
    }

    filterNodes(nodes, query) {
      if (!query) return nodes;
      return nodes.map((node) => {
        const children = this.filterNodes(node.children, query);
        return node.label.toLowerCase().includes(query) || children.length ? { ...node, children } : null;
      }).filter(Boolean);
    }

    renderNodes(nodes, query) {
      return `<ul class="tree-group" role="group">${nodes.map((node) => {
        const hasChildren = node.children.length > 0;
        const expanded = hasChildren && (query || SE.state.ui.expanded.has(node.expandKey));
        const selection = SE.state.selection;
        const selected = selection.analysisKey === node.analysisKey && selection.type === node.type && String(selection.key) === String(node.key);
        const context = node.context || {};
        const draggable = context.draggable ? 'true' : 'false';
        return `<li role="none"><div class="tree-node${selected ? ' selected' : ''}${node.status === 'inactive' ? ' inactive' : ''}${node.type === 'group' ? ' tree-group-label' : ''}" role="treeitem" tabindex="0" draggable="${draggable}" data-node-id="${SE.util.escapeHtml(node.id)}" data-type="${node.type}" data-key="${SE.util.escapeHtml(node.key)}" data-analysis-key="${node.analysisKey}" data-expand-key="${SE.util.escapeHtml(node.expandKey)}" data-record-type="${SE.util.escapeHtml(context.recordType || node.type)}" data-owner-key="${SE.util.escapeHtml(context.ownerKey || '')}" data-parent-key="${SE.util.escapeHtml(context.parentKey || '')}" data-configuration-key="${SE.util.escapeHtml(context.configurationKey || '')}" data-reference="${context.reference ? 'true' : 'false'}" data-status="${SE.util.escapeHtml(node.status)}" aria-expanded="${hasChildren ? expanded : 'false'}" aria-selected="${selected}">${hasChildren ? `<button type="button" class="tree-twisty" data-twisty="${SE.util.escapeHtml(node.expandKey)}" aria-label="${expanded ? 'Collapse' : 'Expand'} ${SE.util.escapeHtml(node.label)}">${expanded ? '▾' : '▸'}</button>` : '<span class="tree-twisty placeholder">•</span>'}<span class="node-label">${SE.util.escapeHtml(node.label)}</span></div>${hasChildren ? `<div class="tree-children"${expanded ? '' : ' hidden'}>${this.renderNodes(node.children, query)}</div>` : ''}</li>`;
      }).join('')}</ul>`;
    }

    render() {
      this.closeContextMenu();
      const database = SE.state.database;
      const query = SE.state.ui.search.trim().toLowerCase();
      if (!database || !database.analyses.length) {
        this.container.innerHTML = '<div class="explorer-empty">No analyses. Use New Analysis or Import XLSX.</div>';
        return;
      }
      const nodes = this.filterNodes(database.analyses.map((analysis) => this.analysisNode(analysis)), query);
      this.container.innerHTML = nodes.length ? this.renderNodes(nodes, query) : '<div class="explorer-empty">No matching records.</div>';
    }

    nodeData(element) {
      return {
        nodeId: element.dataset.nodeId, type: element.dataset.type, key: element.dataset.key,
        analysisKey: element.dataset.analysisKey, expandKey: element.dataset.expandKey,
        recordType: element.dataset.recordType, ownerKey: element.dataset.ownerKey,
        parentKey: element.dataset.parentKey, configurationKey: element.dataset.configurationKey,
        reference: element.dataset.reference === 'true', status: element.dataset.status
      };
    }

    contextActions(node) {
      const type = node.recordType;
      if (type === 'inactiveList') return [{ action: 'empty-inactive', label: 'Empty Inactive Records Permanently', danger: true }];
      if (node.status === 'inactive') {
        if (type === 'analysis') return [{ action: 'reactivate-analysis', label: 'Restore Analysis' }, { action: 'delete-analysis', label: 'Delete Analysis Permanently', danger: true }];
        if (['function', 'equipment', 'failureMode', 'fmes'].includes(type)) return [{ action: 'reactivate', label: 'Restore Selectively' }, { action: 'delete-record', label: 'Delete Permanently', danger: true }];
        return [];
      }
      const actions = [];
      if (type === 'functionsList') actions.push({ action: 'new-function', label: 'New Top-Level Function' });
      if (type === 'function') actions.push({ action: 'new-subfunction', label: 'New Subfunction' }, { action: 'new-function', label: 'New Top-Level Function' });
      if (type === 'equipmentList') actions.push({ action: 'new-equipment', label: 'New Top-Level Equipment' });
      if (type === 'equipment') actions.push({ action: 'new-subequipment', label: 'New Sub-equipment' }, { action: 'new-failure-mode', label: 'New Failure Mode' }, { action: 'new-equipment', label: 'New Top-Level Equipment' });
      if (type === 'failureModeGroup') actions.push({ action: 'new-failure-mode', label: 'New Failure Mode' }, { action: 'inactivate-failure-mode-group', label: 'Inactivate All Failure Modes', danger: true });
      if (type === 'failureMode') actions.push({ action: 'new-failure-mode', label: 'New Failure Mode' });
      if (type === 'fmesList') actions.push({ action: 'new-fmes', label: 'New FMES' });
      if (['function', 'equipment', 'failureMode', 'fmes'].includes(type)) actions.push({ action: 'inactivate', label: 'Inactivate', danger: true });
      if (type === 'analysis') actions.push({ action: 'inactivate-analysis', label: 'Inactivate Analysis', danger: true });
      return actions;
    }

    openContextMenu(element, x, y) {
      this.closeContextMenu();
      const node = this.nodeData(element);
      const actions = this.contextActions(node);
      if (!actions.length) return;
      this.contextNode = node;
      this.menu.innerHTML = actions.map((item) => `<button type="button" role="menuitem" class="tree-context-action${item.danger ? ' danger' : ''}" data-tree-action="${item.action}">${SE.util.escapeHtml(item.label)}</button>`).join('');
      this.menu.hidden = false;
      const width = this.menu.offsetWidth || 240;
      const height = this.menu.offsetHeight || actions.length * 32;
      this.menu.style.left = `${Math.max(4, Math.min(x, global.innerWidth - width - 8))}px`;
      this.menu.style.top = `${Math.max(4, Math.min(y, global.innerHeight - height - 8))}px`;
      const first = this.menu.querySelector('button');
      if (first) first.focus();
    }

    closeContextMenu() {
      if (!this.menu) return;
      this.menu.hidden = true;
      this.menu.innerHTML = '';
      this.contextNode = null;
    }

    canDrop(drag, target) {
      if (!drag || !target || drag.analysisKey !== target.analysisKey || drag.reference || target.reference || drag.status !== 'active') return false;
      if (drag.recordType === 'function') return target.recordType === 'functionsList' || (target.recordType === 'function' && target.key !== drag.key);
      if (drag.recordType === 'equipment') return target.recordType === 'equipmentList' || (target.recordType === 'equipment' && target.key !== drag.key);
      if (drag.recordType === 'failureMode') {
        const targetOwner = target.recordType === 'equipment' ? target.key : target.ownerKey;
        return (target.recordType === 'equipment' || target.recordType === 'failureModeGroup') && targetOwner && targetOwner !== drag.ownerKey;
      }
      return false;
    }

    clearDrag() {
      this.dragged = null;
      this.container.querySelectorAll('.drag-target').forEach((node) => node.classList.remove('drag-target'));
    }

    bindTree() {
      this.container.addEventListener('click', (event) => {
        const twisty = event.target.closest('[data-twisty]');
        if (twisty) {
          event.stopPropagation();
          this.toggle(twisty.dataset.twisty);
          return;
        }
        const node = event.target.closest('.tree-node');
        if (node) this.activate(node);
      });
      this.container.addEventListener('contextmenu', (event) => {
        const node = event.target.closest('.tree-node');
        if (!node) return;
        event.preventDefault();
        event.stopPropagation();
        this.openContextMenu(node, event.clientX, event.clientY);
      });
      this.container.addEventListener('keydown', (event) => {
        const node = event.target.closest('.tree-node');
        if (!node) return;
        if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
          event.preventDefault();
          const rectangle = node.getBoundingClientRect();
          this.openContextMenu(node, rectangle.left, rectangle.bottom);
          return;
        }
        const nodes = Array.from(this.container.querySelectorAll('.tree-node')).filter((item) => !item.closest('.tree-children[hidden]'));
        const index = nodes.indexOf(node);
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); this.activate(node); }
        else if (event.key === 'ArrowRight') { event.preventDefault(); if (node.getAttribute('aria-expanded') === 'false') this.toggle(node.dataset.expandKey); else if (nodes[index + 1]) nodes[index + 1].focus(); }
        else if (event.key === 'ArrowLeft') { event.preventDefault(); if (node.getAttribute('aria-expanded') === 'true') this.toggle(node.dataset.expandKey); }
        else if (event.key === 'ArrowDown') { event.preventDefault(); if (nodes[index + 1]) nodes[index + 1].focus(); }
        else if (event.key === 'ArrowUp') { event.preventDefault(); if (nodes[index - 1]) nodes[index - 1].focus(); }
      });
      this.container.addEventListener('dragstart', (event) => {
        const element = event.target.closest('.tree-node[draggable="true"]');
        if (!element) return;
        this.dragged = this.nodeData(element);
        if (event.dataTransfer) {
          event.dataTransfer.effectAllowed = 'move';
          event.dataTransfer.setData('text/plain', JSON.stringify(this.dragged));
        }
      });
      this.container.addEventListener('dragover', (event) => {
        const element = event.target.closest('.tree-node');
        if (!element) return;
        const target = this.nodeData(element);
        if (!this.canDrop(this.dragged, target)) return;
        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
        this.container.querySelectorAll('.drag-target').forEach((node) => { if (node !== element) node.classList.remove('drag-target'); });
        element.classList.add('drag-target');
      });
      this.container.addEventListener('drop', (event) => {
        const element = event.target.closest('.tree-node');
        if (!element) return;
        const target = this.nodeData(element);
        if (!this.canDrop(this.dragged, target)) return;
        event.preventDefault();
        const drag = this.dragged;
        this.clearDrag();
        if (this.options.onDrop) this.options.onDrop(drag, target);
        this.render();
      });
      this.container.addEventListener('dragend', () => this.clearDrag());
    }

    activate(node) {
      if (node.dataset.type === 'group') {
        this.toggle(node.dataset.expandKey);
        return;
      }
      const selection = { type: node.dataset.type, key: node.dataset.key, analysisKey: node.dataset.analysisKey };
      if (this.options.onSelect) this.options.onSelect(selection);
    }

    toggle(expandKey) {
      if (SE.state.ui.expanded.has(expandKey)) SE.state.ui.expanded.delete(expandKey);
      else SE.state.ui.expanded.add(expandKey);
      this.render();
    }

    expandAnalysis(analysisKey) {
      SE.state.ui.expanded.add(`${analysisKey}:analysis`);
      ['all-fmea', 'functions-list', 'equipment-list', 'fmes-list', 'inactive-records'].forEach((key) => SE.state.ui.expanded.add(`${analysisKey}:${key}`));
    }

    collectExpandKeys(nodes, result) {
      nodes.forEach((node) => {
        if (node.children.length) {
          result.add(node.expandKey);
          this.collectExpandKeys(node.children, result);
        }
      });
      return result;
    }

    bindControls() {
      document.getElementById('expand-all').addEventListener('click', () => {
        const nodes = SE.state.database ? SE.state.database.analyses.map((analysis) => this.analysisNode(analysis)) : [];
        SE.state.ui.expanded = this.collectExpandKeys(nodes, new Set());
        this.render();
      });
      document.getElementById('collapse-all').addEventListener('click', () => { SE.state.ui.expanded = new Set(); this.render(); });
      document.getElementById('explorer-search').addEventListener('input', (event) => { SE.state.ui.search = event.target.value; this.render(); });
      document.getElementById('reset-explorer').addEventListener('click', () => this.setWidth(300));
      document.getElementById('hide-explorer').addEventListener('click', () => this.setHidden(true));
      document.getElementById('show-explorer').addEventListener('click', () => this.setHidden(false));
      const splitter = document.getElementById('explorer-splitter');
      splitter.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        const startX = event.clientX;
        const startWidth = SE.state.ui.explorerWidth;
        splitter.setPointerCapture(event.pointerId);
        const move = (moveEvent) => this.setWidth(startWidth + moveEvent.clientX - startX);
        const up = () => { splitter.removeEventListener('pointermove', move); splitter.removeEventListener('pointerup', up); };
        splitter.addEventListener('pointermove', move);
        splitter.addEventListener('pointerup', up);
      });
      splitter.addEventListener('keydown', (event) => {
        if (event.key === 'ArrowLeft') { event.preventDefault(); this.setWidth(SE.state.ui.explorerWidth - 20); }
        if (event.key === 'ArrowRight') { event.preventDefault(); this.setWidth(SE.state.ui.explorerWidth + 20); }
      });
    }

    setWidth(width) {
      SE.state.ui.explorerWidth = Math.max(200, Math.min(600, Math.round(width)));
      document.getElementById('explorer').style.width = `${SE.state.ui.explorerWidth}px`;
    }

    setHidden(hidden) {
      SE.state.ui.explorerHidden = hidden;
      document.getElementById('explorer').hidden = hidden;
      document.getElementById('explorer-splitter').hidden = hidden;
      document.getElementById('show-explorer').hidden = !hidden;
    }
  }

  SE.ui.Explorer = Explorer;
})(typeof window !== 'undefined' ? window : globalThis);
