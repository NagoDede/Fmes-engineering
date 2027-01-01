# Safety Engineering

Safety Engineering is a standalone, offline FMEA / FMES engineering workspace for Microsoft Edge. It uses HTML5, CSS, and classic JavaScript modules, with a local JSON database as the authoritative working store and controlled XLSX exchange for review, backup, and reporting.

## Run the application

1. Download and extract `dist/Safety_Engineering.zip` from this repository, or use the repository files directly.
2. Open `index.html` in Microsoft Edge.
3. Select **New Analysis** to create an analysis, or **Open Database** to open `examples/Demonstration_Analysis.json`.
4. Select **Save Database** and authorize a local JSON file. When the File System Access API is available and permission is granted, subsequent committed changes are written automatically. Otherwise, use **Save Database** for an explicit JSON download.

No web server, administrator privileges, software installation, internet connection, CDN, or online API is required at runtime. The XLSX libraries are included under `lib/`.

To explore the demonstration workbook, select **Import XLSX** and choose `examples/Demonstration_Analysis.xlsx`. If its analysis ID already exists, the application requires an explicit conflict choice.

## Implemented capabilities

- Multiple independent analyses with immutable internal keys and separate histories.
- Recursive function and equipment hierarchies with circular-reference prevention.
- Bidirectional many-to-many function/equipment attachments using normalized references.
- Equipment-aware failure-mode function defaults and editing, with atomic add-to-failure-mode-and-equipment behavior and save-and-create-new.
- Tree right-click creation/lifecycle menus, validated drag-and-drop reorganization, compact indentation, selective restore, and safeguarded permanent deletion.
- Failure modes with exactly one equipment owner, analysis-specific automatic IDs, and scientific-notation Lambda values.
- One reusable FMEA table for analysis-level, equipment-level, and individual-record views.
- One working configuration per analysis, with configuration-specific effects, severity, probability, and custom values.
- Configuration creation, duplication, renaming, inactivation, and working-configuration selection.
- Dynamic text, multiline, number, boolean, date, dropdown, and multiselect parameters.
- Analysis-defined severity and probability scales with controlled reassignment of used levels.
- Configuration-specific FMES with multiple contributors, active-only arithmetic Lambda summation, manual override, mandatory justification, visible `OVERRIDDEN` text, and restoration with preserved history.
- Logical inactivation, impact previews, and selective reactivation.
- Atomic draft/validate/commit transactions and centralized referential-integrity checks.
- Local JSON persistence, schema migration, external-file conflict detection, and explicit unsaved-change status.
- Five-sheet human-readable `Analysis`/`Equipment`/`Functions`/`FMEA`/`FMES` XLSX export/import with centralized traceability, frozen main headers, filters, widths, wrapped cells, grouped technical columns, and full-precision Lambda values.
- Cell-level import differences showing worksheet/cell, Excel value, and local database value; automatic new-configuration merge only when common and existing-configuration data are unchanged.
- Backward-compatible import of legacy 16-sheet and two-sheet compact workbooks, plus explicit keep/accept/review/separate conflict choices.
- Exploration controls for search, expansion, keyboard navigation, resizing, hiding, and width reset.
- Per-analysis and per-configuration workspace drafts so switching context does not discard uncommitted form input.

## Demonstration data

- `examples/Demonstration_Analysis.json` — local database containing one demonstration analysis.
- `examples/Demonstration_Analysis.xlsx` — the same engineering records through the five-sheet `Analysis`/`Equipment`/`Functions`/`FMEA`/`FMES` mapping, with authoritative reference and relationship sections centralized in `Analysis`.

The demonstration includes recursive hierarchies, attachments, four failure modes, configuration effects, custom parameters, two FMES records, and one explicit Lambda override.

## Documentation

- [User guide](docs/user-guide.md)
- [Developer guide](docs/developer-guide.md)
- [Database schema](docs/database-schema.md)
- [Excel schema](docs/excel-schema.md)
- [Known limitations register](docs/known-limitations.md)
- [Manual acceptance checklist](docs/acceptance-checklist.md)
- [Functional verification report](reports/Functional-Verification-Report.md)
- [Non-regression report](reports/Non-Regression-Report.md)

## Verification and rebuilding artifacts

Runtime files have no package-install step. The automated tests use Node.js; `jsdom` is a development-only dependency for browser-level tests.

```bash
npm install
npm test
npm run generate:examples
npm run build:zip
```

The test runner executes model, hierarchy, FMEA, FMES, database, Excel, UI, and specification-level regression suites. It writes machine-readable and Markdown reports under `reports/`. The current delivery has 128 passing automated checks, including independent `openpyxl` validation. Microsoft Edge interaction, desktop Excel opening, and interactive file-permission prompts are explicitly classified **BLOCKED** in this Linux sandbox; they are not claimed as verified.

## Source layout

```text
index.html
css/                 Application, layout, explorer, table, and dialog styling
js/core/             State, validation, transactions, events, utilities, controller
js/model/            Engineering records and relationship rules
js/services/         Hierarchy, lifecycle, history, integrity, FMES calculation
js/storage/          JSON persistence, migration, XLSX exchange, conflicts
js/ui/               Explorer, shared tables, editors, dialogs, managers
lib/                 Vendored SheetJS and JSZip with license notices
examples/            Demonstration JSON database and XLSX workbook
tests/               Automated functional and non-regression suites
docs/                User, developer, schema, and limitations documentation
reports/             Generated verification evidence
dist/                Generated downloadable application ZIP
```

SheetJS 0.18.5 is Apache-2.0 licensed; JSZip 3.10.1 is MIT licensed. Their notices are included in `lib/`.
