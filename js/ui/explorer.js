(function (global) {
  'use strict';
  const SE = global.SE = global.SE || {};
  SE.ui = SE.ui || {};

  class Explorer {
    constructor(container, options) {
      this.container = container;
      this.options = options || {};
      this.bindTree();
      this.bindControls();
    }

    node(analysis, id, label, type, key, children, status) {
      return { analysisKey: analysis.key, id, expandKey: `${analysis.key}:${id}`, label, type, key: key || id, children: children || [], status: status || 'active' };
    }

    functionNode(analysis, fn, reference) {
      const node = this.node(analysis, `function:${fn.key}`, `${fn.id} ${fn.title}`, 'functionRecord', fn.key, [], fn.status);
      if (reference) return node;
      const equipment = SE.model.Relationships.equipmentForFunction(analysis, fn.key).filter((item) => item.status === 'active');
      if (equipment.length) {
        node.children.push(this.node(analysis, `function:${fn.key}:equipment`, 'Attached Equipment', 'group', null, equipment.map((item) => this.equipmentNode(analysis, item, true))));
      }
      const failureModes = analysis.failureModeFunctionLinks.filter((link) => link.functionKey === fn.key && link.status === 'active').map((link) => analysis.failureModes.find((failureMode) => failureMode.key === link.failureModeKey)).filter((failureMode) => failureMode && failureMode.status === 'active');
      if (failureModes.length) {
        node.children.push(this.node(analysis, `function:${fn.key}:failure-modes`, 'Attached Failure Modes', 'group', null, failureModes.map((failureMode) => this.node(analysis, `failure-mode:${failureMode.key}`, `${failureMode.id} ${failureMode.title}`, 'failureModeRecord', failureMode.key, [], failureMode.status))));
      }
      const children = SE.services.Hierarchy.children(analysis.functions, fn.key).sort((a, b) => SE.util.compareIds(a.id, b.id));
      children.forEach((child) => node.children.push(this.functionNode(analysis, child, false)));
      return node;
    }

    equipmentNode(analysis, equipment, reference) {
      const node = this.node(analysis, `equipment:${equipment.key}`, `${equipment.id} ${equipment.title}`, 'equipmentRecord', equipment.key, [], equipment.status);
      if (reference) return node;
      const functions = SE.model.Relationships.functionsForEquipment(analysis, equipment.key).filter((fn) => fn.status === 'active');
      if (functions.length) {
        node.children.push(this.node(analysis, `equipment:${equipment.key}:functions`, 'Attached Functions', 'group', null, functions.map((fn) => this.functionNode(analysis, fn, true))));
      }
      const failureModes = analysis.failureModes.filter((failureMode) => failureMode.equipmentKey === equipment.key && failureMode.status === 'active').sort((a, b) => SE.util.compareIds(a.id, b.id));
      if (failureModes.length) {
        node.children.push(this.node(analysis, `equipment:${equipment.key}:failure-modes`, 'Failure Modes', 'group', null, failureModes.map((failureMode) => this.node(analysis, `failure-mode:${failureMode.key}`, `${failureMode.id} ${failureMode.title}`, 'failureModeRecord', failureMode.key, [], failureMode.status))));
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
        ...analysis.functions.filter((record) => record.status === 'inactive').map((record) => this.node(analysis, `inactive:function:${record.key}`, `${record.id} ${record.title}`, 'functionRecord', record.key, [], 'inactive')),
        ...analysis.equipment.filter((record) => record.status === 'inactive').map((record) => this.node(analysis, `inactive:equipment:${record.key}`, `${record.id} ${record.title}`, 'equipmentRecord', record.key, [], 'inactive')),
        ...analysis.failureModes.filter((record) => record.status === 'inactive').map((record) => this.node(analysis, `inactive:failure-mode:${record.key}`, `${record.id} ${record.title}`, 'failureModeRecord', record.key, [], 'inactive')),
        ...analysis.fmes.filter((record) => record.status === 'inactive').map((record) => this.node(analysis, `inactive:fmes:${record.key}`, `${record.id} ${record.title}`, 'fmesRecord', record.key, [], 'inactive'))
      ];
      const children = [
        this.node(analysis, 'all-fmea', 'All FMEA Entries', 'allFmea', 'all-fmea'),
        this.node(analysis, 'functions-list', 'Functions List', 'functionsList', 'functions-list', roots.map((fn) => this.functionNode(analysis, fn, false))),
        this.node(analysis, 'equipment-list', 'Equipment List', 'equipmentList', 'equipment-list', equipmentRoots.map((equipment) => this.equipmentNode(analysis, equipment, false))),
        this.node(analysis, 'fmes-list', `FMES${working ? ` [${working.id}]` : ''}`, 'fmesList', 'fmes-list', fmes.map((fmesRecord) => this.node(analysis, `fmes:${fmesRecord.key}`, `${fmesRecord.id} ${fmesRecord.title}`, 'fmesRecord', fmesRecord.key, [], fmesRecord.status))),
        this.node(analysis, 'inactive-records', `Inactive Records (${inactive.length})`, 'inactiveList', 'inactive-records', inactive)
      ];
      return this.node(analysis, 'analysis', `${analysis.id} — ${analysis.name} Rev ${analysis.revision}`, 'analysis', analysis.key, children, analysis.status);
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
        return `<li role="none"><div class="tree-node${selected ? ' selected' : ''}${node.status === 'inactive' ? ' inactive' : ''}${node.type === 'group' ? ' tree-group-label' : ''}" role="treeitem" tabindex="0" data-type="${node.type}" data-key="${SE.util.escapeHtml(node.key)}" data-analysis-key="${node.analysisKey}" data-expand-key="${SE.util.escapeHtml(node.expandKey)}" aria-expanded="${hasChildren ? expanded : 'false'}" aria-selected="${selected}">${hasChildren ? `<button type="button" class="tree-twisty" data-twisty="${SE.util.escapeHtml(node.expandKey)}" aria-label="${expanded ? 'Collapse' : 'Expand'} ${SE.util.escapeHtml(node.label)}">${expanded ? '▾' : '▸'}</button>` : '<span class="tree-twisty placeholder">•</span>'}<span class="node-label">${SE.util.escapeHtml(node.label)}</span></div>${hasChildren ? `<div class="tree-children"${expanded ? '' : ' hidden'}>${this.renderNodes(node.children, query)}</div>` : ''}</li>`;
      }).join('')}</ul>`;
    }

    render() {
      const database = SE.state.database;
      const query = SE.state.ui.search.trim().toLowerCase();
      if (!database || !database.analyses.length) {
        this.container.innerHTML = '<div class="explorer-empty">No analyses. Use New Analysis or Import XLSX.</div>';
        return;
      }
      const nodes = this.filterNodes(database.analyses.map((analysis) => this.analysisNode(analysis)), query);
      this.container.innerHTML = nodes.length ? this.renderNodes(nodes, query) : '<div class="explorer-empty">No matching records.</div>';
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
      this.container.addEventListener('keydown', (event) => {
        const node = event.target.closest('.tree-node');
        if (!node) return;
        const nodes = Array.from(this.container.querySelectorAll('.tree-node')).filter((item) => !item.closest('.tree-children[hidden]'));
        const index = nodes.indexOf(node);
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); this.activate(node); }
        else if (event.key === 'ArrowRight') { event.preventDefault(); if (node.getAttribute('aria-expanded') === 'false') this.toggle(node.dataset.expandKey); else if (nodes[index + 1]) nodes[index + 1].focus(); }
        else if (event.key === 'ArrowLeft') { event.preventDefault(); if (node.getAttribute('aria-expanded') === 'true') this.toggle(node.dataset.expandKey); }
        else if (event.key === 'ArrowDown') { event.preventDefault(); if (nodes[index + 1]) nodes[index + 1].focus(); }
        else if (event.key === 'ArrowUp') { event.preventDefault(); if (nodes[index - 1]) nodes[index - 1].focus(); }
      });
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
