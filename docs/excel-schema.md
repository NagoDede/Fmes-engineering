
## Controlled mapping principle

The current export contains exactly two worksheets: `FMEA` and `FMES`. It is a visible, editable exchange format, not an embedded JSON database. The main engineering tables are at the top of each sheet. Reference sections below them preserve hierarchies, relationships, definitions, inactive records, and history without requiring additional worksheets.

The previous 16-worksheet format remains supported for import. New exports always use the compact two-sheet format.

## `FMEA` worksheet

### Analysis metadata

The rows above the main table contain Analysis ID/key, name, description, revision, Lambda unit, working configuration, status, schema, timestamps, and next ID sequences. The schema identifier is `SafetyEngineeringCompact/1`.

### Main FMEA table

There is one row per failure mode, including inactive failure modes. Common columns include:

- Failure Mode ID, title, cause, owning Equipment ID, attached Function IDs.
- Local Effects, Local Detection, Lambda, and status.
- Failure-mode custom parameters.

Each configuration has a labelled column group, for example `GEN — Next Higher Effects`, `GEN — Detection`, `GEN — End Effects`, `GEN — Severity`, and `GEN — Probability`. The group also contains its effect key, configuration key, status, timestamps, and configuration-effect custom values in technical columns.

`Detection` is configuration-specific and distinct from `Local Detection`.

### Reference sections

- `FUNCTIONS — REFERENCE`: all functions, parents, status, timestamps, and function custom values.
- `EQUIPMENT — REFERENCE`: all equipment, parents, status, timestamps, and equipment custom values.
- `FUNCTION EQUIPMENT LINKS — REFERENCE`: active and inactive function/equipment relationships.
- `FAILURE MODE FUNCTION LINKS — REFERENCE`: active and inactive failure-mode/function relationships. The main table's Attached Function IDs/Keys cells control active memberships; the reference section preserves link keys and inactive history.

## `FMES` worksheet

### Main FMES table

There is one row per configuration-specific FMES. Columns include FMES ID, title, cause, Configuration ID, scope, contributing Failure Mode IDs, local and configuration effects, severity, probability, status, override data, and FMES custom values.

`Calculated Lambda (automatic)` and `Applied Lambda (automatic)` are derived reviewer columns. Import recalculates them from contributors and override inputs; edit contributors, Calculation Mode, Override Lambda, and Override Justification instead of typing over automatic values.

`Calculation Mode` value `OVERRIDDEN` selects manual mode. Override Lambda and engineering justification are mandatory in that mode. Calculated, applied, override, mode, and justification values remain separate visible columns.

The main Contributing Failure Mode IDs/Keys cells control active memberships. The reference section below preserves membership keys and inactive memberships.

### Reference sections

- `CONFIGURATIONS — REFERENCE`: configuration keys, IDs, names, descriptions, status, and timestamps.
- `CUSTOM PARAMETERS — REFERENCE`: definitions, types, scopes, defaults, mandatory flags, order, and options.
- `SEVERITY SCALE — REFERENCE` and `PROBABILITY SCALE — REFERENCE`.
- `FMES MEMBERSHIPS — REFERENCE`: active and inactive contributors with immutable membership keys.
- `HISTORY — REFERENCE`: timestamp, record type/key/ID, operation, previous value, new value, and details.

Previous and new history values are JSON strings in their individual cells. They are audit values, not a replacement for the visible engineering tables.

## Technical columns and human editing

Technical key and timestamp columns are grouped and hidden by default. Engineering IDs and engineering text remain visible. Unhide the technical columns for audit or when adding records manually.

For compact workbooks, a visible engineering ID or scale label takes precedence when both it and a technical key are populated. If the visible reference is blank, the technical key is used. A blank record key generates a new immutable key. This prevents an old hidden key from silently overriding a visible edit.

Do not rename existing table or column headers. To rename an engineering record or configuration, edit its visible ID/name in the appropriate data row or reference section.

Custom values use a visible value column followed by technical `Parameter Key`, `Value Key`, `Status`, `Created At`, and `Modified At` columns. Parameter keys preserve the definition link when a parameter is renamed. Relationship lists, multiselect values, and parameter options are exported as JSON arrays so delimiter characters in engineering IDs/options are preserved; pipe-separated input is also accepted.

## Adding a new configuration in Excel

A new configuration can be introduced in any of these ways:

1. Add a row to `CONFIGURATIONS — REFERENCE` with a new Configuration ID and a blank Configuration Key.
2. Add an FMES row with a new Configuration ID and a blank Configuration Key.
3. Duplicate an existing FMEA configuration column group, change the prefix to the new configuration ID, and clear the new group's `Configuration Key`, `Effect Key`, custom `Value Key`, and timestamp cells. A reference row is not required when the new group is detectable from its headers.

On import, the application first compares the common engineering data and all existing configurations. If only the new configuration and its own effects, FMES, memberships, custom values, and related history are new, those records are added automatically. Common records, existing configurations, and the local working configuration are not replaced. An `XLSXConfigurationsMerged` history entry records the operation.

If common data or an existing configuration also changed, automatic merge is blocked. No partial merge is committed.

## Difference review and conflict choices

An identical import reports no engineering difference and changes nothing. Otherwise, the review lists each changed record and field with:

- Worksheet and cell address, for example `FMEA!C12`.
- Column/header name.
- Current local database value.
- Imported Excel value.

References are displayed as readable engineering IDs or labels rather than internal JSON. Added and removed records are identified explicitly. Technical creation/modification timestamps on engineering records do not independently trigger a difference. History entries are compared; only the import-generated `XLSXImport` audit marker and history belonging exclusively to newly added configurations are excluded from automatic-merge blocking.

The available explicit choices are:

- **Keep Local**: no change.
- **Accept Imported**: replace the single conflicting local analysis after confirmation.
- **Review Differences**: display the complete cell-level list.
- **Import as Separate Analysis**: remap all immutable keys consistently, preserve engineering IDs/relationships, and assign a unique analysis ID suffix when required.

Multiple simultaneous local conflicts cannot be overwritten through Accept Imported; resolve them or import separately. Local data is never overwritten silently.

Cell addresses are available for the compact two-sheet format. Legacy 16-sheet imports retain record/field-level review but do not have compact source-cell metadata.

## Status, numbers, and timestamps

`Status` accepts `active` or `inactive`; blank status defaults to active. Lambda values use validated finite, non-negative numeric or scientific-notation input and are exported with full-precision exponential text. Missing timestamps on newly added rows receive the import time. Existing exported timestamps are preserved.

## Formatting

Export applies:

- Frozen panes immediately below each main table header.
- AutoFilter on the main FMEA and FMES tables.
- Readable widths and wrapped cells.
- Bold, filled title, main-header, and reference-header rows.
- Grouped/hidden technical columns while keeping engineering IDs visible.

## Import validation

The importer reconstructs and validates the complete analysis, advances ID sequences beyond imported identifiers, and runs centralized referential-integrity checks. Missing required tables, unresolved references, duplicate IDs/keys, invalid Lambda values, invalid custom values, invalid hierarchy parents, and unjustified overrides reject the import. Automatic configuration merge runs in the same atomic database transaction as other imports.

## Verification

Automated tests cover the two-sheet structure, XML well-formedness, frozen panes, filters, styles, hidden technical columns, full-precision Lambda, visible-ID relationship resolution, legacy import, multiple configurations, inactive records, every engineering collection, history, exact cell differences, automatic new-configuration merge, blocked merge on common edits, and configurations added only through new Excel columns. `tests/verify_xlsx.py` independently opens the workbook with `openpyxl` when available.

Desktop Microsoft Excel repair-warning and visual checks remain interactive acceptance steps; see `docs/acceptance-checklist.md`.
