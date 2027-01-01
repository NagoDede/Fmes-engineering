# Safety Engineering User Guide

## 1. Start and persist a database

Open `index.html` in Microsoft Edge. The application starts with an empty in-memory database.

- **New Analysis** creates an analysis with empty hierarchies, GEN and ADASI configurations, default severity/probability scales, and history.
- **Open Database** opens a Safety Engineering JSON file.
- **Save Database** authorizes a file for automatic writing where Edge supports the File System Access API. If that API or permission is unavailable, it downloads JSON explicitly.
- **Import XLSX** imports one analysis through the controlled worksheet mapping.
- **Export XLSX** exports the selected analysis, including inactive records and history.

The status bar distinguishes committed-in-memory changes from persisted changes. If no file has been authorized, it states that changes are **not persisted** and directs you to **Save Database**. A write failure retains the in-memory data and displays an error; it never reports a successful save.

When a file is authorized, the application checks its modification timestamp before writing. If the file changed externally, it refuses to overwrite it and asks you to use Save As/another file.

## 2. Analyses and explorer

Each analysis has an engineering ID, name, description, revision, Lambda unit, working configuration, independent records, and independent history. Select the analysis node to edit metadata.

The explorer contains:

- **All FMEA Entries**
- **Functions List**
- **Equipment List**
- **FMES** for the working configuration
- **Inactive Records**

Use the twisty controls or **Expand all / Collapse all** to change branches. Expansion state is preserved during editing. Search filters the tree without resetting saved expansion state. Arrow keys navigate visible nodes; Enter selects; Left/Right collapses or expands. The splitter resizes the explorer, and **Reset width** restores 300 pixels. The explorer can be hidden and shown again.

Switching analyses or configurations preserves uncommitted form input in per-context workspace drafts. A successful form save replaces the saved form's draft with validated record values.

Right-click tree records for contextual actions:

- **Functions List** or a function: create a top-level function or subfunction.
- **Equipment List** or equipment: create top-level equipment, sub-equipment, or a failure mode.
- **Failure Modes** or a failure mode: create another failure mode for the same owner; the group also supports group inactivation.
- Active functions, equipment, failure modes, FMES, and analyses: inactivate them. Container titles such as All FMEA Entries, Functions List, Equipment List, FMES, and Inactive Records are not inactivated.
- Inactive records: restore selectively or delete permanently. **Inactive Records** itself offers **Empty Inactive Records Permanently**.

Drag canonical function/equipment records onto another record or their list title to change parent. Drag a failure mode onto equipment or its Failure Modes group to change owner. Circular parents, inactive targets, reference-only tree copies, and invalid drops are rejected. Expansion state is preserved, and indentation/guides are kept compact.

## 3. Functions and equipment

**Add Function** and **Add Equipment** in the main toolbar always create top-level records. They do not create analyses.

Select a function and choose **Add Subfunction**. The parent ID is read-only; enter a suffix such as `02` to generate `EF-001.02`. Equipment uses the same pattern, for example `EQ-001.03`.

Function and equipment editors support:

- ID, title, and description editing.
- Parent changes without changing the immutable key or silently regenerating the engineering ID.
- Bidirectional many-to-many attachments using explicit **Add** and **Remove** controls.
- Dynamic custom parameters where defined.
- Cascading inactivation and selective reactivation.
- History review.

New functions and equipment start with **no associations**. The available-record list does not create links. To associate records, select an available function or equipment record and click **Add Function Association** or **Add Equipment Association**. The association appears immediately in both editors. Click **Remove** beside an attached record to inactivate that relationship without deleting its history. Saving title, description, parent, or custom-parameter metadata does not change associations implicitly.

Circular parent relationships are rejected. Tree references point to the same records; they do not create duplicates.

## 4. Failure modes and FMEA tables

Select equipment and choose **Add Failure Mode**, or right-click equipment, its **Failure Modes** group, or an existing failure mode. The ID is generated automatically as `FM-0001`, `FM-0002`, and so on. Sequences are analysis-specific and are not reused after inactivation or permanent deletion.

Each failure mode has exactly one owning equipment or sub-equipment record. It can contribute to several functions and several FMES records. Creation defaults to the active functions already associated with the owning equipment. The editor shows those equipment-associated functions and provides explicit **Add** and **Remove** controls:

- Adding a function attaches it to both the failure mode and the owning equipment in one transaction.
- Removing a function only removes the failure-mode link; the shared equipment association is preserved.
- The owner selector is omitted from the editor because ownership is established by the tree/context and can be changed by drag-and-drop.
- **Save and Create New Failure Mode** saves the current record and assessment, then opens a new failure-mode dialog for the same equipment.

Common fields include title, cause, owner, attached functions, Local Effects, Local Detection, Lambda, status, and custom parameters. Lambda accepts values such as `1.0E-6`, `2.5E-7`, and `3.0E-5`, and is stored numerically. Set the analysis's Lambda unit explicitly; the application does not assume one.

The same FMEA component is used in three contexts:

1. **All FMEA Entries** — all active failure modes in the analysis.
2. **Selected equipment** — direct owners, with an optional **Include sub-equipment** filter.
3. **Selected failure mode** — exactly one row.

The column order is:

1. Failure Mode ID
2. Failure Mode Title
3. Cause
4. Attached Functions
5. Local Effects
6. Local Detection
7. Lambda
8. Next Higher Effects
9. Detection
10. End Effects
11. Severity
12. Probability
13+. Custom parameters

All grids support horizontal scrolling, resizing, visibility, sorting, filtering, inactive-record filtering, and record editing. Configuration **Detection** is distinct from **Local Detection** and immediately follows **Next Higher Effects**.

## 5. Configurations, effects, and scales

Use the **Working Configuration** selector or **Manage Configurations**. Only the selected configuration's effects and FMES are shown in engineering tables.

Configuration operations:

- Create an empty configuration.
- Duplicate a configuration, copying failure effects and FMES records, memberships, overrides, and configuration-specific custom values with new immutable keys. Common failure modes are not duplicated.
- Rename a configuration.
- Inactivate or reactivate a configuration. The working configuration must be active.
- Select the working configuration.

For each failure mode/configuration pair, edit Next Higher Effects, Detection, End Effects, Severity, Probability, and configuration-effect custom parameters.

**Manage Parameters** is the only interface for custom parameters, severity/probability scales, and column display. Scale labels and levels are analysis-defined; they are not automatically regulatory classifications. Editing a scale definition preserves assessment references. Inactivating a level used by active assessments requires selection of a replacement. Inactive historical assessments retain their original reference.

## 6. Custom parameters and columns

The parameter manager supports text, multiline text, number, boolean, date, dropdown, and multiselect types. Definitions have an immutable key, scope, default value, mandatory flag, status, display order, and options where applicable.

Scopes are failure mode, configuration effect, FMES, function, and equipment. New definitions appear automatically in applicable editors, tables, filters, JSON persistence, and XLSX export/import.

Renaming or inactivating a definition preserves its values. A visible custom table column is editable from the corresponding engineering record. Column visibility and widths are stored with the analysis.

## 7. FMES and Lambda

Select **FMES** and choose **New FMES**. Configuration and owning scope are fixed at creation. Scope can be analysis, equipment/sub-equipment, or function/subfunction.

Assign one or more contributing failure modes with the multiselect control. Membership uses immutable references and does not duplicate failure modes.

By default:

```text
Calculated FMES Lambda = sum of Lambda for active contributing failure modes
Applied FMES Lambda   = Calculated FMES Lambda
```

The result updates after membership changes, contributor Lambda edits, and contributor inactivation. Arithmetic summation is the selected aggregation rule; it is not automatically a statistically valid combined event rate. The analyst remains responsible for engineering interpretation.

To override:

1. Enter **Override Lambda**.
2. Enter mandatory **Engineering justification**.
3. Optionally enter reference, assumption, and reviewer.
4. Choose **Save Lambda Override**.

The table and editor continue to show both calculated and applied values. `OVERRIDDEN` is explicit text, not only a color. The override timestamp and history entry are recorded.

**Restore Automatic Calculation** makes the calculated value the applied value while preserving the manual value, justification, and restoration history.

If inactivation leaves an FMES without a valid contributor, an established FMES is inactivated automatically. An empty newly created draft is not automatically inactivated.

## 8. Inactivation, reactivation, and history

Records are logically inactivated rather than physically deleted by default. Permanent deletion is available only through an explicit confirmed action on an inactive record, the Inactive Records menu, or an inactive analysis.

- Function inactivation includes descendants and relevant relationships, but does not inactivate attached equipment merely because of the attachment.
- Equipment inactivation includes descendant equipment, owned failure modes, and relevant relationships.
- Failure-mode inactivation excludes the record from active FMEA tables and FMES calculations and updates affected memberships/FMES records.

Reactivation opens an impact preview with checkboxes. Only selected records are restored. Parent, ownership, and relationship prerequisites are validated. Reactivating equipment does not automatically restore every historical failure mode.

History includes timestamp, record type/key/ID, operation, previous value, new value, and details. No author identity is fabricated when no authenticated identity exists.

Permanent deletion first computes an impact plan. Inactive dependents and owned effects/custom values may be removed with the selected record, but active independent references block the entire operation atomically. Confirmation lists the planned records. Audit history and ID sequences are retained, so deleted engineering IDs are not reused. Analysis deletion requires a separate strong confirmation and removes the complete analysis.

## 9. XLSX exchange and conflicts

Export creates exactly five worksheets, in this order:

- **Analysis** — general analysis information plus the authoritative configurations, custom parameters, scales, relationship links, FMES memberships, inactive records, and history reference sections.
- **Equipment** — one row per equipment record, including hierarchy and custom values, with automatic function, failure-mode, and FMES traceability columns.
- **Functions** — one row per function record, including hierarchy and custom values, with automatic equipment, failure-mode, and FMES traceability columns.
- **FMEA** — one row per failure mode, common engineering data, owning equipment, and a clearly labelled column group for each configuration.
- **FMES** — one row per configuration-specific FMES, with scope, automatic/applied Lambda, calculation mode, and override justification.

The dedicated sheets carry their main engineering tables. Relationship columns marked `(automatic)` are derived review aids and are ignored during import; edit the authoritative link and membership sections in **Analysis** instead. Main headers are frozen, filters and readable widths are applied, and descriptions are wrapped. Technical key/timestamp columns are grouped and hidden by default on the dedicated engineering sheets; engineering IDs remain visible.

When editing worksheets:

- Do not rename existing worksheet, table, or column headers.
- Visible engineering IDs/labels take precedence over technical keys in the compact format. Clear the visible reference to use a technical key instead.
- Blank record keys generate new immutable keys during import.
- Edit relationship links and contributors in **Analysis**, and override inputs in **FMES**, rather than typing over columns marked `(automatic)`.
- Follow `docs/excel-schema.md` for types, reference sections, and column mappings.

To add a configuration, add a configuration reference row, add an FMES row with a new Configuration ID, or duplicate an FMEA configuration column group and clear its technical configuration/effect/value keys. Detailed steps are in `docs/excel-schema.md`.

Import first compares Excel with the local analysis:

- **No engineering difference:** nothing changes.
- **Only a new configuration and its own records:** the configuration is added automatically after verifying that common data and existing configurations are unchanged.
- **Any common or existing-configuration change:** automatic merge is blocked and the application asks for an explicit choice.

The review identifies the record and field, worksheet/cell (for example `FMEA!C12`), current database value, and imported Excel value. Choose explicitly:

- **Keep Local**
- **Accept Imported**
- **Review Differences**
- **Import as Separate Analysis**

Import as separate consistently remaps immutable keys while preserving engineering record IDs and relationships. If the analysis ID already exists, a unique suffix such as `_2` is assigned and recorded in history. Local data is never overwritten silently. Legacy 16-sheet and earlier two-sheet compact workbooks remain importable; legacy 16-sheet review is record/field-level rather than compact cell-level.

## 10. Troubleshooting

- **Changes are not persisted:** select **Save Database** and authorize/download a JSON file.
- **Save failed:** read the status bar; the data remains in memory. Resolve permission/file issues and save again or Save As.
- **External file conflict:** the file changed since opening. Preserve both versions and save to a new file.
- **Import fails:** verify required worksheet/column names and references against `docs/excel-schema.md`.
- **Override cannot be saved:** numeric Lambda and justification are mandatory.
- **Scale level cannot be inactivated:** choose a replacement for active assessments or create an active alternative first.
- **Interactive acceptance:** complete `docs/acceptance-checklist.md` in the target Edge/Excel environment.
