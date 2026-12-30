# XLSX Exchange Schema

## Controlled mapping principle

The workbook is a visible, editable exchange format. It does not rely on an embedded JSON database as its authoritative representation. Each engineering collection has a dedicated worksheet with visible keys, engineering IDs, and fields.

Do not rename worksheets or column headers. Keep immutable key cells unchanged when editing existing records. Relationship columns accept an immutable key or a visible engineering ID; key resolution is attempted first, then ID/label resolution. A blank record key generates a new immutable key during import.

## Worksheets

### `ReadMe`

Application/analysis context, working configuration, Lambda unit, FMES aggregation warning, and editing rules. It is documentation, not an import record source.

### `Analysis`

Exactly one data row is required.

`AnalysisKey`, `AnalysisID`, `Name`, `Description`, `Revision`, `LambdaUnit`, `WorkingConfigurationKey`, `WorkingConfigurationID`, `Status`, `CreatedAt`, `ModifiedAt`, `NextFailureModeNumber`, `NextFmesNumber`, `SchemaVersion`

### `Configurations`

`ConfigurationKey`, `ConfigurationID`, `Name`, `Description`, `Status`, `CreatedAt`, `ModifiedAt`

### `Functions`

`FunctionKey`, `FunctionID`, `Title`, `Description`, `ParentKey`, `ParentID`, `Status`, `CreatedAt`, `ModifiedAt`

### `Equipment`

`EquipmentKey`, `EquipmentID`, `Title`, `Description`, `ParentKey`, `ParentID`, `Status`, `CreatedAt`, `ModifiedAt`

### `FunctionEquipmentLinks`

`LinkKey`, `FunctionKey`, `FunctionID`, `EquipmentKey`, `EquipmentID`, `Status`, `CreatedAt`, `ModifiedAt`

### `FailureModes`

`FailureModeKey`, `FailureModeID`, `Title`, `Cause`, `OwningEquipmentKey`, `OwningEquipmentID`, `LocalEffects`, `LocalDetection`, `Lambda`, `LambdaUnit`, `Status`, `CreatedAt`, `ModifiedAt`

Lambda is exported as full-precision scientific text and imported as a validated finite, non-negative number. `LambdaUnit` is analysis metadata repeated for reviewer context.

### `FailureModeFunctions`

`LinkKey`, `FailureModeKey`, `FailureModeID`, `FunctionKey`, `FunctionID`, `Status`, `CreatedAt`, `ModifiedAt`

### `FailureEffects`

`FailureEffectKey`, `FailureModeKey`, `FailureModeID`, `ConfigurationKey`, `ConfigurationID`, `NextHigherEffects`, `Detection`, `EndEffects`, `SeverityKey`, `Severity`, `ProbabilityKey`, `Probability`, `Status`, `CreatedAt`, `ModifiedAt`

There is at most one effect record per failure mode/configuration pair.

### `FMES`

`FMESKey`, `FMESID`, `Title`, `Cause`, `ConfigurationKey`, `ConfigurationID`, `ScopeType`, `ScopeKey`, `ScopeID`, `LocalEffects`, `LocalDetection`, `CalculatedLambda`, `AppliedLambda`, `CalculationMode`, `OverrideLambda`, `OverrideJustification`, `OverrideTimestamp`, `OverrideReference`, `OverrideAssumption`, `OverrideReviewer`, `OverrideRestoredAt`, `NextHigherEffects`, `Detection`, `EndEffects`, `SeverityKey`, `Severity`, `ProbabilityKey`, `Probability`, `Status`, `IsNewDraft`, `CreatedAt`, `ModifiedAt`

`CalculatedLambda` and `AppliedLambda` are reviewer outputs derived from memberships and mode. Import uses `CalculationMode`, `OverrideLambda`, justification, and timestamp to reconstruct the override state; it does not treat the calculated display column as an independent input. `CalculationMode` value `OVERRIDDEN` selects override mode. Justification is mandatory in that mode.

### `FMESMemberships`

`MembershipKey`, `FMESKey`, `FMESID`, `FailureModeKey`, `FailureModeID`, `Status`, `CreatedAt`, `ModifiedAt`

### `CustomParameters`

`ParameterKey`, `Name`, `DataType`, `Scope`, `DefaultValue`, `Mandatory`, `Status`, `DisplayOrder`, `Options`, `CreatedAt`, `ModifiedAt`

Supported data types: `text`, `multiline`, `number`, `boolean`, `date`, `dropdown`, `multiselect`. Supported scopes: `failureMode`, `configurationEffect`, `fmes`, `function`, `equipment`.

Options are pipe-separated, for example `Visual | Borescope | Test`. A JSON array is also accepted.

### `CustomParameterValues`

`ParameterValueKey`, `ParameterKey`, `ParameterName`, `RecordType`, `RecordKey`, `RecordID`, `ConfigurationKey`, `ConfigurationID`, `Value`, `Status`, `CreatedAt`, `ModifiedAt`

`RecordType` is `failureMode`, `failureEffect`, `fmes`, `function`, or `equipment`. Values are interpreted using the referenced parameter definition:

- Number: numeric or empty/null.
- Boolean: `TRUE`/`FALSE`, `1`/`0`, `YES`/`NO`.
- Date: `YYYY-MM-DD`.
- Dropdown: one listed option.
- Multiselect: JSON array or pipe-separated listed options.
- Text/multiline: string content.

### `SeverityScale`

`SeverityKey`, `Label`, `Level`, `Description`, `Status`

### `ProbabilityScale`

`ProbabilityKey`, `Label`, `Level`, `Description`, `Status`

### `History`

`HistoryKey`, `Timestamp`, `RecordType`, `RecordKey`, `RecordID`, `Operation`, `PreviousValue`, `NewValue`, `Details`

Previous and new values are JSON values serialized in their individual cells. This does not replace the visible engineering worksheets; it only represents audit values.

## Status and timestamps

`Status` accepts `active` or `inactive`; blank status defaults to active for imported records. Timestamp cells use ISO-8601 text. Missing timestamps on newly added rows receive the import time. Existing exported timestamps are preserved.

## Formatting

Export applies:

- Frozen top row (`A2` freeze pane).
- AutoFilters on engineering worksheets.
- Readable column widths.
- Wrapped data cells and descriptions.
- Bold, filled header row and increased header height.
- Separate visible FMES calculated/applied/mode/override columns.

## Import validation

The importer reconstructs the analysis, advances ID sequences beyond imported numeric identifiers, adds an `XLSXImport` history entry, and runs the same centralized validation as interactive editing. Missing worksheets, unresolved references, duplicate IDs, invalid Lambda values, invalid custom values, and unjustified overrides reject the import.

## Conflict handling

A matching analysis immutable key, case-insensitive engineering ID, or any shared immutable record key causes an explicit choice:

- **Keep Local** — no change.
- **Accept Imported** — replace the single conflicting local analysis after confirmation. Multiple simultaneous conflicts require separate import or prior resolution.
- **Review Differences** — inspect metadata and record-level local/imported values.
- **Import as Separate Analysis** — consistently remap all immutable keys and retain engineering record IDs/relationships. A duplicate analysis ID receives a unique `_2`, `_3`, … suffix recorded in history.

## Verification

Automated tests cover workbook structure, XML well-formedness, frozen panes, filters, styles, full-precision Lambda, editable ID-based relationship resolution, round-trip keys/relationships/custom values/memberships/overrides/history, and demonstration artifacts. `tests/verify_xlsx.py` independently opens the workbook with `openpyxl` when available.

Desktop Microsoft Excel repair-warning verification remains an interactive acceptance step; see `docs/acceptance-checklist.md` and the current non-regression report for its classification.
