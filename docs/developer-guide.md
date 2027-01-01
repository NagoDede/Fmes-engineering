# Safety Engineering Developer Guide

## Architecture principles

The application uses one engineering model for the explorer, editors, tables, calculations, persistence, and Excel exchange. Runtime code is organized into core, model, services, storage, and UI modules.

Classic scripts attach modules to the single `SE` namespace. This is intentional: ES-module imports are commonly blocked by browser CORS rules when `index.html` is opened directly through `file://`. Script order is declared explicitly in `index.html`; there is no runtime build step.

### Core

- `utils.js` — immutable-key generation, cloning, escaping, numeric Lambda parsing/formatting, filenames.
- `state.js` — database selection, UI state, persistence status, and workspace drafts.
- `events.js` — local event dispatch.
- `validation.js` — centralized database and analysis validation.
- `transactions.js` — atomic draft/validate/commit operations.
- `app.js` — application controller and workspace routing.

### Model

`analysis.js`, `functions.js`, `equipment.js`, `failure-modes.js`, `failure-effects.js`, `fmes.js`, `relationships.js`, `configurations.js`, and `parameters.js` implement engineering rules without rendering HTML.

Immutable `key` values identify records. Engineering IDs such as `EF-001.01`, `EQ-001.03`, `FM-0001`, and `FMES-001` are separate visible identifiers. Relationships and custom values use immutable references rather than duplicated records.

### Services

- `hierarchy-service.js` — children, descendants, tree building, cycle prevention, parent moves.
- `lifecycle-service.js` — impact previews, cascading inactivation, selective reactivation.
- `history-service.js` — timestamped previous/new-value history without fabricated authors.
- `fmes-calculation.js` — active-contributor summation and calculated/applied/mode evaluation.
- `integrity-service.js` — validation reporting for status and diagnostics.
- `permanent-deletion-service.js` — reference-graph impact planning, active-reference blockers, atomic purge, and retained audit history/ID sequences.

### Storage

- `local-database.js` — authorized File System Access API writes, explicit download fallback, write queue, external-modification detection, and failure status.
- `database-migration.js` — schema version 1 normalization, validation, serialization, and migration.
- `excel-compact-common.js` — shared compact headers, cell grids, tables, reference sections, value parsing, and source-cell tracking.
- `excel-compact-export.js` — five-sheet Analysis/Equipment/Functions/FMEA/FMES mapping, centralized references, automatic traceability columns, and grouped technical columns.
- `excel-compact-import.js` — compact parsing, visible-ID-first resolution, relationship reconstruction, and source-cell metadata.
- `excel-export.js` — compact export entry point, legacy workbook builder, and XLSX package formatting.
- `excel-import.js` — format detection, legacy visible-worksheet parsing, validation, and separate-import key remapping.
- `conflict-manager.js` — normalized field differences, exact source cells, new-configuration planning, atomic merge, and explicit keep/accept/separate choices.

### UI

`explorer.js` renders reference nodes from the same model and binds context menus, keyboard context actions, and validated drag-and-drop targets. Tree actions route through `App.handleTreeAction()` and `App.handleTreeDrop()` into the same model transactions as editor actions. `fmea-table.js` contains the shared `EngineeringTable` and the single `FmeaTable` implementation. `fmes-table.js` extends the shared grid. Editors and managers use common dialog and lifecycle helpers.

`Relationships.attachFailureModeFunctionToEquipment()` is the single business rule for adding a function to a failure mode and its owner. `detachFailureModeFunction()` removes only the failure-mode link. `PermanentDeletion.planDeletion()` and `planEmpty()` build reference-graph plans before any mutation; active independent references block the plan, while owned effects/custom values are explicitly included in confirmation.

## Transaction contract

Every engineering modification follows this sequence:

1. Capture any uncommitted workspace form draft.
2. Clone the current analysis or database.
3. Apply related mutations to the draft only.
4. Record required history entries.
5. Validate identifiers, references, hierarchy, scales, sequences, Lambda values, overrides, and custom values.
6. Replace the live record only after successful validation.
7. Mark the database dirty and emit the committed event.
8. Render from the validated model.
9. Call `saveCommitted()`.

`saveCommitted()` writes only to an already authorized file. Without one, it leaves the database dirty and displays an explicit not-persisted message. It does not trigger repeated downloads or file pickers. The main **Save Database** action is the explicit authorization/download path.

A validation or mutation exception discards the draft. Persistence failure does not roll back valid in-memory engineering data; it reports the failure and preserves the dirty state to prevent silent loss.

## FMEA table contexts

`FmeaTable.getRecords(analysis, context)` is the only record-selection rule:

- `{ type: 'analysis' }`
- `{ type: 'equipment', equipmentKey, includeSubEquipment }`
- `{ type: 'failureMode', failureModeKey }`

All contexts call the same `getColumns()` and `getRow()` methods. Do not create separate FMEA table implementations for these views.

## Configuration and FMES rules

The working configuration key selects failure effects and FMES records. Duplication creates new keys for configuration-specific effects, FMES, memberships, and custom values while retaining common failure-mode records.

`FmesCalculation.calculatedLambda()` sums active memberships whose failure modes are active. `appliedLambda()` returns the manual value only in `override` mode; otherwise it returns the calculated value. Override mode never stops the underlying calculation.

The aggregation text is intentionally explicit: arithmetic summation does not prove statistical validity for every FMES.

## Persistence format

The authoritative runtime store is JSON, not IndexedDB. Schema version is 1. See `database-schema.md` for collections and integrity rules. XLSX is an exchange/review/reporting format with a controlled visible mapping; it is not an embedded JSON wrapper.

## XLSX packaging

SheetJS creates the five-sheet workbook data. JSZip then adds:

- Frozen panes below each main table header, including the configuration table on `Analysis`.
- Title, main-header, reference-header, and wrapped-cell styles.
- Header row heights.

SheetJS supplies main-table filters, readable column widths, and grouped/hidden technical columns. Lambda values are serialized with full-precision `Number.toExponential()` output rather than rounded display text. Compact import gives visible engineering IDs/labels priority, falls back to technical keys when visible references are blank, tracks source cells, and validates the resulting analysis. Legacy import retains key-first resolution.

`ConflictManager.planImport()` separates new-configuration additions from common/existing-configuration differences. `mergeNewConfigurations()` clones the database, appends only configuration-scoped records, records history, validates the complete candidate, and replaces live data only after success.

## Automated verification

```bash
npm install
npm test
```

Suites:

- `model-tests.js`
- `hierarchy-tests.js`
- `fmea-tests.js`
- `fmes-tests.js`
- `database-tests.js`
- `excel-tests.js`
- `ui-tests.js`
- `regression-tests.js`

`ui-harness.js` loads the actual `index.html`, vendored scripts, and controller in `jsdom`. Excel tests inspect ZIP/XML structure, round-trip engineering data, and invoke `tests/verify_xlsx.py` for independent `openpyxl` validation when available.

`run-tests.js` writes:

- `reports/test-results.json`
- `reports/Non-Regression-Report.md`

Every result is classified PASS, FAIL, BLOCKED, or NOT TESTED. Environment-blocked interactive checks remain visible in the report.

Generate demonstration files and the delivery ZIP:

```bash
npm run generate:examples
npm run build:zip
```

## Change procedure

1. Inspect the nearest model/service/UI pattern and existing tests.
2. Make the smallest coherent change in the engineering model first.
3. Route behavior through the existing transaction and validation mechanism.
4. Reuse the shared table/editor patterns rather than duplicating business rules.
5. Add functional and regression tests before delivery.
6. Run the complete suite, not only syntax checks.
7. Regenerate demonstration artifacts, reports, and ZIP when their inputs change.
8. Update schema/user documentation and the known-limitations register when behavior or verification coverage changes.

## Bundled dependencies

- SheetJS 0.18.5, Apache-2.0: `lib/xlsx.full.min.js`, `lib/XLSX-LICENSE.txt`.
- JSZip 3.10.1, MIT: `lib/jszip.min.js`, `lib/JSZip-LICENSE.txt`.
- `jsdom` is declared only as a development dependency for tests. It is not loaded by the application.
