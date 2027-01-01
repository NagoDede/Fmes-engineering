# Non-Regression Report

Generated: 2027-01-01T11:40:20.254Z

Automated tests executed: 128. Results: **128 PASS**, **0 FAIL**, **3 BLOCKED**, **0 NOT TESTED**.

No complete non-regression claim is made for blocked interactive checks.

| Suite | Test | Result | Evidence / blocker |
|---|---|---|---|
| model | Create analysis initializes independent empty engineering records and defaults | **PASS** | Executed successfully |
| model | Multiple analyses retain independent records, keys, histories, and selection | **PASS** | Executed successfully |
| model | Analysis can remain valid without equipment or failure modes | **PASS** | Executed successfully |
| model | Duplicate analysis IDs are rejected atomically | **PASS** | Executed successfully |
| model | Scientific Lambda notation is stored numerically and invalid values are rejected | **PASS** | Executed successfully |
| model | Custom parameter rename and inactivation preserve recorded values | **PASS** | Executed successfully |
| model | All custom parameter data types validate their values | **PASS** | Executed successfully |
| model | Mandatory custom parameters reject empty values | **PASS** | Executed successfully |
| model | Severity and probability levels are analysis-defined and referenced by immutable keys | **PASS** | Executed successfully |
| model | Integrity service reports broken references instead of silently accepting them | **PASS** | Executed successfully |
| hierarchy | Create top-level function and suffix-based subfunction | **PASS** | Executed successfully |
| hierarchy | Equipment hierarchy supports arbitrary recursive depth | **PASS** | Executed successfully |
| hierarchy | Circular function and equipment parent relationships are prevented | **PASS** | Executed successfully |
| hierarchy | Moving a function preserves immutable key and engineering ID | **PASS** | Executed successfully |
| hierarchy | Function and equipment attachments are many-to-many and editable from either side | **PASS** | Executed successfully |
| hierarchy | Tree references reuse records instead of duplicating engineering objects | **PASS** | Executed successfully |
| hierarchy | Function inactivation cascades to descendants and relationships but not equipment | **PASS** | Executed successfully |
| hierarchy | Equipment inactivation cascades to sub-equipment, owned failure modes, and relationships | **PASS** | Executed successfully |
| hierarchy | Selective equipment reactivation does not automatically restore every historical failure mode | **PASS** | Executed successfully |
| hierarchy | Failure-mode reactivation can be selected after equipment is active | **PASS** | Executed successfully |
| hierarchy | Invalid reactivation selection is rejected | **PASS** | Executed successfully |
| hierarchy | Atomic rollback leaves no partial hierarchy after a failed transaction | **PASS** | Executed successfully |
| fmea | Failure-mode IDs are automatic and analysis-specific | **PASS** | Executed successfully |
| fmea | Failure-mode identifiers are never reused after inactivation | **PASS** | Executed successfully |
| fmea | Failure mode has exactly one owner and editable common definition | **PASS** | Executed successfully |
| fmea | Configuration effects are independent and use the selected working configuration | **PASS** | Executed successfully |
| fmea | Detection is distinct from Local Detection and immediately follows Next Higher Effects | **PASS** | Executed successfully |
| fmea | All FMEA Entries filter displays every active failure mode | **PASS** | Executed successfully |
| fmea | Equipment FMEA filters direct owners and optionally includes sub-equipment | **PASS** | Executed successfully |
| fmea | Individual failure-mode view uses the same component and returns exactly one row | **PASS** | Executed successfully |
| fmea | Dynamic custom parameters add table columns and retain editable values | **PASS** | Executed successfully |
| fmea | Severity and probability assessments use scale keys rather than unrestricted text | **PASS** | Executed successfully |
| fmea | Attached functions are references displayed in the unified row | **PASS** | Executed successfully |
| fmea | Failure-mode creation defaults to active functions associated with the owning equipment | **PASS** | Executed successfully |
| fmea | Adding a failure-mode function also attaches equipment and removal preserves that shared association | **PASS** | Executed successfully |
| fmea | Lambda unit comes from analysis metadata and is not assumed | **PASS** | Executed successfully |
| fmes | FMES creation stores configuration, scope, and immutable identity | **PASS** | Executed successfully |
| fmes | Automatic FMES Lambda sums active contributors using the specification example | **PASS** | Executed successfully |
| fmes | Membership addition and removal update calculated Lambda | **PASS** | Executed successfully |
| fmes | Contributing failure-mode Lambda changes update FMES result | **PASS** | Executed successfully |
| fmes | Inactive contributors are excluded from FMES Lambda | **PASS** | Executed successfully |
| fmes | A failure mode can contribute to several FMES without record duplication | **PASS** | Executed successfully |
| fmes | Manual override requires a numeric Lambda and engineering justification | **PASS** | Executed successfully |
| fmes | Override displays calculated and applied values with explicit OVERRIDDEN text | **PASS** | Executed successfully |
| fmes | Underlying automatic value continues updating during override | **PASS** | Executed successfully |
| fmes | Restore automatic calculation preserves override information and records history | **PASS** | Executed successfully |
| fmes | FMES is inactivated when it loses its last valid contributor | **PASS** | Executed successfully |
| fmes | Empty newly created FMES draft is not automatically inactivated | **PASS** | Executed successfully |
| fmes | FMES table filters by working configuration | **PASS** | Executed successfully |
| fmes | Configuration duplication copies effects and FMES with new keys but not common failure modes | **PASS** | Executed successfully |
| fmes | FMES membership and override operations are recorded in history | **PASS** | Executed successfully |
| database | Atomic engineering transaction rolls back all related changes on failure | **PASS** | Executed successfully |
| database | History records timestamp, operation, previous and new values without fabricated author | **PASS** | Executed successfully |
| database | JSON save and reopen preserves multiple analyses and engineering relationships | **PASS** | Executed successfully |
| database | Schema migration initializes missing metadata and advances ID sequences | **PASS** | Executed successfully |
| database | Newer schema versions are rejected rather than destructively migrated | **PASS** | Executed successfully |
| database | Import conflict Keep Local does not modify local engineering data | **PASS** | Executed successfully |
| database | Accept Imported replaces only after an explicit conflict choice | **PASS** | Executed successfully |
| database | Import as separate analysis remaps immutable keys and preserves relationships | **PASS** | Executed successfully |
| database | Committed changes without an authorized file remain dirty and require explicit save | **PASS** | Executed successfully |
| database | Authorized local file write saves valid JSON and clears dirty status | **PASS** | Executed successfully |
| database | External file modification is detected before overwrite | **PASS** | Executed successfully |
| database | Write failures are reported and never marked as persisted | **PASS** | Executed successfully |
| database | Conflict review reports metadata and field-level differences | **PASS** | Executed successfully |
| database | Separate import assigns a unique analysis ID and preserves a valid independent key graph | **PASS** | Executed successfully |
| database | Record-key-only collisions are detected even when analysis ID and key differ | **PASS** | Executed successfully |
| database | Database validation rejects duplicate immutable record keys across analyses | **PASS** | Executed successfully |
| permanent-deletion | Permanent deletion removes an inactive failure mode and owned dependents while retaining audit history and sequence | **PASS** | Executed successfully |
| permanent-deletion | Active independent references block permanent deletion and the transaction rolls back | **PASS** | Executed successfully |
| permanent-deletion | Permanent function deletion includes inactive descendants | **PASS** | Executed successfully |
| permanent-deletion | An active child blocks deletion of an inactive parent | **PASS** | Executed successfully |
| permanent-deletion | Empty Inactive Records purges eligible records and preserves active engineering data | **PASS** | Executed successfully |
| permanent-deletion | Empty Inactive Records blocks active assessments that use an inactive scale level | **PASS** | Executed successfully |
| permanent-deletion | Permanent deletion requires an inactive root record | **PASS** | Executed successfully |
| excel | Workbook contains five human-readable controlled worksheets with centralized traceability | **PASS** | Executed successfully |
| excel | XLSX package is well-formed with frozen main headers, filters, widths, hidden technical columns, and wrapped styling | **PASS** | Executed successfully |
| excel | Five-sheet round-trip preserves every collection, multiple configurations, inactive records, overrides, and history | **PASS** | Executed successfully |
| excel | Legacy two-sheet compact workbooks remain importable without losing their source schema | **PASS** | Executed successfully |
| excel | Lambda round-trip preserves full numeric precision | **PASS** | Executed successfully |
| excel | Compact visible engineering IDs resolve cross-sheet relationships when technical key cells are blank | **PASS** | Executed successfully |
| excel | Automatic traceability columns are ignored as authoritative import input | **PASS** | Executed successfully |
| excel | Legacy 16-sheet workbooks remain importable with visible ID relationship resolution | **PASS** | Executed successfully |
| excel | FMES export visibly separates automatic values, mode, and override justification | **PASS** | Executed successfully |
| excel | Identical imports have no differences and edits report exact cells with Excel and database values | **PASS** | Executed successfully |
| excel | A new configuration and its own records merge automatically when all common data is unchanged | **PASS** | Executed successfully |
| excel | Common evolution blocks automatic configuration merge and leaves local data untouched | **PASS** | Executed successfully |
| excel | Common history evolution also blocks automatic configuration merge | **PASS** | Executed successfully |
| excel | A configuration added only through new Excel effect columns is detected and merged safely | **PASS** | Executed successfully |
| excel | Imported workbook conflict is detected by immutable key or engineering ID | **PASS** | Executed successfully |
| excel | Independent openpyxl reader validates compact workbook structure and formatting | **PASS** | Executed successfully |
| excel | Demonstration JSON and compact XLSX artifacts are present and reimportable | **PASS** | Executed successfully |
| ui | Application branding, offline shell, and all primary toolbar buttons render | **PASS** | Executed successfully |
| ui | New Analysis toolbar workflow creates defaults and an explorer entry | **PASS** | Executed successfully |
| ui | Function, equipment, attachment, failure mode, FMES, override, and restore work through actual UI | **PASS** | Executed successfully |
| ui | One reusable FMEA table renders analysis, equipment, and individual contexts with identical columns | **PASS** | Executed successfully |
| ui | Table filtering, sorting, and column visibility operate in the browser | **PASS** | Executed successfully |
| ui | Parameter manager creates a dynamic parameter and corresponding FMEA column | **PASS** | Executed successfully |
| ui | Configuration manager duplicates assessments and FMES with new keys | **PASS** | Executed successfully |
| ui | Unsaved workspace input and explorer expansion survive analysis switching | **PASS** | Executed successfully |
| ui | Import conflict offers Keep Local, Accept Imported, Review Differences, and Import as Separate | **PASS** | Executed successfully |
| ui | Subfunction and sub-equipment dialogs generate suffix-based hierarchical IDs | **PASS** | Executed successfully |
| ui | Configuration-specific effects are editable and remain independent when switching configuration | **PASS** | Executed successfully |
| ui | Lifecycle dialogs cascade inactivation and selectively reactivate only chosen records | **PASS** | Executed successfully |
| ui | Used scale levels require controlled reassignment and preserve inactive historical references | **PASS** | Executed successfully |
| ui | Explorer search, visibility, width, expansion, and keyboard controls operate | **PASS** | Executed successfully |
| ui | New equipment has no default function associations and explicit add/remove works | **PASS** | Executed successfully |
| ui | Function-side association add/remove stays bidirectional and starts empty for new functions | **PASS** | Executed successfully |
| ui | Association commits preserve metadata drafts and metadata saves never change links implicitly | **PASS** | Executed successfully |
| ui | Failure modes can be created per equipment, logically removed, filtered, and reactivated | **PASS** | Executed successfully |
| ui | A newly created configuration accepts complete effects and custom effect values | **PASS** | Executed successfully |
| ui | Compact import review shows exact Excel cells beside local database values | **PASS** | Executed successfully |
| ui | Actual UI import automatically adds a new configuration only when common data is unchanged | **PASS** | Executed successfully |
| ui | Actual UI import prompts with cell differences and does not merge when common data changed | **PASS** | Executed successfully |
| ui | Failure-mode editor uses equipment functions, edits both link types correctly, and saves then creates another | **PASS** | Executed successfully |
| ui | Tree context menus create functions, equipment, and failure modes at the selected scope | **PASS** | Executed successfully |
| ui | Tree context menus exclude container inactivation and support restore, delete, and empty inactive | **PASS** | Executed successfully |
| ui | Tree drag-and-drop reorganizes functions, equipment, and failure modes and rejects cycles | **PASS** | Executed successfully |
| ui | Analysis context menu supports status restoration and confirmed permanent deletion | **PASS** | Executed successfully |
| regression | Regression — Analysis: create, open multiple, switch, save, and reopen | **PASS** | Executed successfully |
| regression | Regression — Functions: create, subfunction, move, attach, remove, inactivate, reactivate | **PASS** | Executed successfully |
| regression | Regression — Equipment: create, sub-equipment, move, attach, failure modes, inactivate | **PASS** | Executed successfully |
| regression | Regression — Failure modes: automatic ID, create, edit, custom parameters, and Lambda | **PASS** | Executed successfully |
| regression | Regression — FMEA: working configuration, effects, and all three display contexts | **PASS** | Executed successfully |
| regression | Regression — FMES: create, edit, assign multiple failure modes, calculate, and update | **PASS** | Executed successfully |
| regression | Regression — FMES override: override, visible warning, and restore automatic | **PASS** | Executed successfully |
| regression | Regression — FMES lifecycle: configuration switch, contributor inactivation, and recalculation | **PASS** | Executed successfully |
| regression | Regression — Excel: export, reimport, identifiers, relationships, parameters, and overrides | **PASS** | Executed successfully |
| regression | Regression — Atomicity and history remain valid after a complete engineering workflow | **PASS** | Executed successfully |
| manual | Run directly from file:// in Microsoft Edge and verify all primary buttons | **BLOCKED** | Microsoft Edge is not available in the Linux test sandbox. |
| manual | Open the generated workbook in desktop Microsoft Excel and check for repair warnings | **BLOCKED** | Desktop Microsoft Excel is not available in the Linux test sandbox. |
| manual | Verify File System Access API permission prompts with a user-authorized local file in Edge | **BLOCKED** | Microsoft Edge and an interactive user file prompt are not available in the sandbox. |
