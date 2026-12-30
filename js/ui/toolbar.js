(function (global) {
  'use strict';
  const SE = global.SE = global.SE || {};
  SE.ui = SE.ui || {};

  function bind(app) {
    document.getElementById('new-analysis').addEventListener('click', () => app.newAnalysis());
    document.getElementById('open-database').addEventListener('click', () => app.openDatabase());
    document.getElementById('save-database').addEventListener('click', () => app.saveDatabase());
    document.getElementById('import-xlsx').addEventListener('click', () => app.importXlsx());
    document.getElementById('export-xlsx').addEventListener('click', () => app.exportXlsx());
    document.getElementById('add-function').addEventListener('click', () => {
      const analysis = app.requireAnalysis();
      if (analysis) SE.ui.FunctionEditor.createDialog(app, analysis);
    });
    document.getElementById('add-equipment').addEventListener('click', () => {
      const analysis = app.requireAnalysis();
      if (analysis) SE.ui.EquipmentEditor.createDialog(app, analysis);
    });
    document.getElementById('manage-parameters').addEventListener('click', () => {
      const analysis = app.requireAnalysis();
      if (analysis) SE.ui.ParameterManager.open(app, analysis);
    });
    document.getElementById('manage-configurations').addEventListener('click', () => {
      const analysis = app.requireAnalysis();
      if (analysis) SE.ui.ConfigurationManager.open(app, analysis);
    });
    document.getElementById('working-configuration').addEventListener('change', (event) => app.changeConfiguration(event.target.value));
  }

  SE.ui.Toolbar = { bind };
})(typeof window !== 'undefined' ? window : globalThis);
