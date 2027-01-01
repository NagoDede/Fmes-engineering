## Controlled mapping principle

The current export uses schema `SafetyEngineeringCompact/2` and contains exactly five visible worksheets, in this order:

1. `Analysis`
2. `Equipment`
3. `Functions`
4. `FMEA`
5. `FMES`

This is a visible, editable exchange format, not an embedded JSON database. Each dedicated engineering sheet contains its main table. `Analysis` contains general analysis metadata and the authoritative normalized reference and relationship sections. This separation keeps one authoritative source for each collection while providing readable cross-sheet traceability.

The importer remains backward-compatible with `SafetyEngineeringCompact/1` two-sheet workbooks (`FMEA` and `FMES`) and the legacy 16-worksheet format. New exports always use the five-sheet format.

## `Analysis` worksheet

The rows above the first reference table contain Analysis ID/key, name, description, revision, Lambda unit, working configuration, status, schema, timestamps, and next ID sequences. The first table is `CONFIGURATIONS — REFERENCE`; its header is the frozen/filterable main header for this sheet.

The following authoritative sections are stored on this sheet:

- `CONFIGURATIONS — REFERENCE`: configuration keys, IDs, names, descriptions, status, and timestamps.
- `CUSTOM PARAMETERS — REFERENCE`: definitions, types, scopes, defaults, mandatory flags, display order, and options.
- `SEVERITY SCALE — REFERENCE` and `PROBABILITY SCALE — REFERENCE`.
- `FUNCTION EQUIPMENT LINKS — REFERENCE`: active and inactive function/equipment relationships.
- `FAILURE MODE FUNCTION LINKS — REFERENCE`: active and inactive failure-mode/function relationships, including immutable link keys.
- `FMES MEMBERSHIPS — REFERENCE`: active and inactive contributors with immutable membership keys and configuration context.
- `HISTORY — REFERENCE`: timestamp, record type/key/ID, operation, previous value, new value, and details.

Function and equipment definitions are not duplicated here: their authoritative tables are on `Functions` and `Equipment`. Previous and new history values are JSON strings in individual cells; they are audit values, not a replacement for the visible engineering tables.

## `Equipment` worksheet

There is one row per equipment record, including inactive records. Columns include Equipment ID/key, title, description, parent equipment ID/key, status, timestamps, and equipment custom values.

The following derived columns make relationships visible without creating another authoritative copy:

- `Attached Function IDs (automatic)`
- `Failure Mode IDs (automatic)`
- `FMES IDs (automatic)`

They are calculated from equipment ownership, active function/equipment links, FMES scope, and active FMES memberships. They are ignored on import.

## `Functions` worksheet

There is one row per function record, including inactive records. Columns include Function ID/key, title, description, parent function ID/key, status, timestamps, and function custom values.

The following derived columns are provided for review:

- `Attached Equipment IDs (automatic)`
- `Failure Mode IDs (automatic)`
- `FMES IDs (automatic)`

They are calculated from active function/equipment links, active failure-mode/function links, FMES scope, and active FMES memberships. They are ignored on import.

## `FMEA` worksheet

There is one row per failure mode, including inactive failure modes. Common columns include:

- Failure Mode ID/key, title, cause, and owning Equipment ID/key.
- Local Effects, Local Detection, Lambda, and status.
- Failure-mode custom parameters.
- `Attached Function IDs (automatic)` and `Attached Function Keys (automatic)` for review.

Each configuration has a labelled column group, for example `GEN — Next Higher Effects`, `GEN — Detection`, `GEN — End Effects`, `GEN — Severity`, and `GEN — Probability`. The group also contains its effect key, configuration key, status, timestamps, and configuration-effect custom values in technical columns.

`Detection` is configuration-specific and distinct from `Local Detection`. Owning equipment is edited in this table. Failure-mode/function relationships are edited in `Analysis` → `FAILURE MODE FUNCTION LINKS — REFERENCE`; the automatic FMEA relationship columns do not control import.

## `FMES` worksheet

There is one row per configuration-specific FMES. Columns include FMES ID/key, title, cause, Configuration ID/key, scope type/ID/key, local and configuration effects, severity, probability, status, override data, and FMES custom values.

`Contributing Failure Mode IDs (automatic)` and `Contributing Failure Mode Keys (automatic)` are derived review columns. Authoritative contributors, including inactive memberships and their immutable keys, are edited in `Analysis` → `FMES MEMBERSHIPS — REFERENCE`.

`Calculated Lambda (automatic)` and `Applied Lambda (automatic)` are also derived reviewer columns. Import recalculates them from contributors and override inputs. Edit `Calculation Mode`, `Override Lambda`, and `Override Justification` instead of typing over automatic values.

`Calculation Mode` value `OVERRIDDEN` selects manual mode. Override Lambda and engineering justification are mandatory in that mode. Calculated, applied, override, mode, and justification values remain separate visible columns.

## Technical columns and human editing

Technical key and timestamp columns are grouped and hidden by default on `Equipment`, `Functions`, `FMEA`, and `FMES`. Engineering IDs and engineering text remain visible. `Analysis` keeps its first column visible so section titles and metadata labels remain readable. Unhide technical columns for audit or when adding records manually.

For compact relationship references, a visible engineering ID or scale label takes precedence when both it and a technical key are populated. If the visible reference is blank, the technical key is used. A blank record key generates a new immutable key. This prevents an old hidden key from silently overriding a visible edit.

Do not rename existing worksheet, table, section, or column headers. To rename an engineering record or configuration, edit its visible ID/name in the appropriate main table or `Analysis` reference section. Columns labelled `(automatic)` are read-only derived values and are ignored as authoritative input.

Custom values use a visible value column followed by technical `Parameter Key`, `Value Key`, `Status`, `Created At`, and `Modified At` columns. Parameter keys preserve the definition link when a parameter is renamed. Relationship lists, multiselect values, and parameter options are exported as JSON arrays so delimiter characters in engineering IDs/options are preserved; pipe-separated input is also accepted.

## Adding records and configurations in Excel

Add functions or equipment in their dedicated sheets, failure modes in `FMEA`, and FMES in `FMES`. Add or change normalized relationships and memberships in the corresponding `Analysis` sections. Preserve existing immutable keys when editing existing records; leave a key blank only when intentionally creating a new record.

A new configuration can be introduced in any of these ways:

1. Add a row to `Analysis` → `CONFIGURATIONS — REFERENCE` with a new Configuration ID and a blank Configuration Key.
2. Add an FMES row with a new Configuration ID and a blank Configuration Key.
3. Duplicate an existing FMEA configuration column group, change the prefix to the new configuration ID, and clear the new group's `Configuration Key`, `Effect Key`, custom `Value Key`, and timestamp cells. A reference row is not required when the new group is detectable from its headers.

On import, the application first compares the common engineering data and all existing configurations. If only the new configuration and its own effects, FMES, memberships, custom values, and related history are new, those records are added automatically. Common records, existing configurations, and the local working configuration are not replaced. An `XLSXConfigurationsMerged` history entry records the operation.

If common data or an existing configuration also changed, automatic merge is blocked. No partial merge is committed.

## Difference review and conflict choices

An identical import reports no engineering difference and changes nothing. Otherwise, the review lists each changed record and field with:

- Worksheet and cell address, for example `FMEA!C12` or `Analysis!B20`.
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

Cell addresses are available for both compact schemas. Legacy 16-sheet imports retain record/field-level review but do not have compact source-cell metadata.

## Status, numbers, and timestamps

`Status` accepts `active` or `inactive`; blank status defaults to active. Lambda values use validated finite, non-negative numeric or scientific-notation input and are exported with full-precision exponential text. Missing timestamps on newly added rows receive the import time. Existing exported timestamps are preserved.

## Formatting

Export applies:

- Frozen panes immediately below each main table header.
- AutoFilter on each main table, including the configuration table on `Analysis`.
- Readable widths and wrapped cells.
- Bold, filled title, main-header, and reference-header rows.
- Grouped/hidden technical columns on dedicated engineering sheets while keeping engineering IDs visible.

## Import validation

The importer detects the five-sheet structure, reads general metadata from `Analysis`, reads main tables from their dedicated sheets, and reconstructs relationships from `Analysis`. For earlier compact workbooks it retains the original `FMEA`/`FMES` section locations and main-table relationship behavior.

Every import reconstructs and validates the complete analysis, advances ID sequences beyond imported identifiers, and runs centralized referential-integrity checks. Missing required tables, unresolved references, duplicate IDs/keys, invalid Lambda values, invalid custom values, invalid hierarchy parents, and unjustified overrides reject the import. Automatic configuration merge runs in the same atomic database transaction as other imports.

## Verification

Automated tests cover the five-sheet order and general metadata, dedicated equipment/function tables, automatic traceability columns, ignoring derived input, XML well-formedness, frozen panes, filters, styles, hidden technical columns, full-precision Lambda, visible-ID cross-sheet relationship resolution, double round-trip preservation of every collection, inactive records, history, exact cell differences, automatic new-configuration merge, blocked merge on common edits, and configurations added only through new Excel columns. Tests also explicitly import both the earlier two-sheet compact format and the legacy 16-sheet format. `tests/verify_xlsx.py` independently opens the workbook with `openpyxl` when available.

Desktop Microsoft Excel repair-warning and visual checks remain interactive acceptance steps; see `docs/acceptance-checklist.md`.
