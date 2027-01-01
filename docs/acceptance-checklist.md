# Manual Acceptance Checklist

Complete this checklist in the target Microsoft Edge and Microsoft Excel environment. Record each result as PASS, FAIL, BLOCKED, or NOT TESTED. Do not infer interactive acceptance from syntax checks or `jsdom` alone.

## Application startup and persistence

- [ ] Extract `dist/Safety_Engineering.zip` and open `index.html` directly from `file://` in Microsoft Edge.
- [ ] Confirm the title/header is **Safety Engineering** and no legacy product branding appears.
- [ ] Disconnect from the internet and confirm the application still operates.
- [ ] Create an analysis and select **Save Database**. Authorize a new JSON file.
- [ ] Make several committed changes and confirm automatic write status after each change.
- [ ] Close and reopen the JSON database; verify all records and history.
- [ ] Deny file permission or use an unsupported context; confirm explicit download fallback and clear not-persisted status.
- [ ] Simulate a write failure and confirm the application does not claim persistence.

## Analyses, hierarchies, and relationships

- [ ] Create two analyses and switch between them with uncommitted form input; verify independent records and preserved drafts.
- [ ] Create top-level functions/equipment and multiple levels of subfunctions/sub-equipment.
- [ ] Verify suffix-generated IDs and attempt a circular parent move; confirm rejection.
- [ ] Move a function/equipment record; verify immutable key and engineering ID behavior.
- [ ] Attach several functions to several equipment records from both editor sides.
- [ ] Expand, collapse, search, resize, hide/show, reset, and keyboard-navigate the explorer.
- [ ] Right-click Functions List/functions and Equipment List/equipment; create records at the selected scope.
- [ ] Right-click Failure Modes/failure modes and create another failure mode for the same owner.
- [ ] Drag functions/equipment to new parents or list titles and failure modes to new owners; verify cycle rejection and preserved expansion.
- [ ] Verify compact indentation, context-menu positioning, native drag feedback, and keyboard context-menu access in Edge.

## FMEA and configurations

- [ ] Create failure modes and verify automatic, non-reused IDs.
- [ ] Verify equipment-function defaults, add/remove behavior, omitted owner selector, and Save and Create New Failure Mode.
- [ ] Use Save and Create New Failure Mode repeatedly and verify owner/default functions and ID sequences.
- [ ] Enter scientific-notation Lambda values and set the analysis Lambda unit.
- [ ] Verify All FMEA Entries, equipment-only, Include sub-equipment, and individual-record views use identical columns.
- [ ] Test sorting, filtering, column resizing/visibility, horizontal scrolling, and editing.
- [ ] Edit GEN and ADASI effects independently; verify Detection follows Next Higher Effects and differs from Local Detection.
- [ ] Switch working configuration and verify tables/forms/FMES context update together.
- [ ] Create, duplicate, rename, inactivate, reactivate, and select configurations.

## Parameters and scales

- [ ] Create every custom parameter type in each applicable scope.
- [ ] Verify dynamic creation/editing forms, table columns, filters, JSON persistence, and XLSX round-trip.
- [ ] Rename and inactivate a parameter; verify values remain preserved.
- [ ] Edit severity/probability definitions and verify existing assessment references remain intact.
- [ ] Attempt to inactivate a used scale level; complete controlled reassignment and verify inactive historical references are preserved.

## FMES

- [ ] Create analysis-, equipment-, and function-scoped FMES records and verify they appear in the explorer.
- [ ] Assign several contributors and verify the calculated sum.
- [ ] Add/remove contributors, edit contributor Lambda, and inactivate a contributor; verify recalculation.
- [ ] Save an override without justification and confirm rejection.
- [ ] Save a valid override; verify calculated value, applied value, `OVERRIDDEN` text, justification, timestamp, and history.
- [ ] Restore automatic calculation; verify applied value changes and historical override information remains.
- [ ] Remove the last valid contributor from an established FMES and verify automatic inactivation.
- [ ] Verify an empty newly created FMES draft is not automatically inactivated.

## Lifecycle and history

- [ ] Inactivate a function hierarchy and verify attached equipment is not automatically inactivated.
- [ ] Inactivate equipment and verify descendants, owned failure modes, and relevant relationships.
- [ ] Reactivate equipment with only the root selected; verify historical failure modes remain inactive.
- [ ] Use impact preview to selectively reactivate records and relationships.
- [ ] Review creation, modification, parent, relationship, configuration, parameter, membership, override, and restoration history.
- [ ] Right-click inactive records and restore selectively or delete permanently after reviewing the impact plan.
- [ ] Empty Inactive Records and verify active references block unsafe purges, active data remains valid, and audit history/ID sequences are retained.
- [ ] Inactivate/restore an analysis and confirm permanent analysis deletion only after explicit confirmation.

## XLSX exchange

- [ ] Export the demonstration analysis and open the workbook in desktop Excel; record any repair warning.
- [ ] Confirm the workbook contains exactly five worksheets in order: `Analysis`, `Equipment`, `Functions`, `FMEA`, and `FMES`; verify general analysis information is on the first sheet.
- [ ] Verify equipment/function tables and cross-sheet traceability, with authoritative relationship and membership sections centralized in `Analysis` and derived columns labelled `(automatic)`.
- [ ] Verify frozen main headers, filters, widths, wrapped text, configuration groups, visible engineering IDs, and grouped/hidden technical columns on dedicated engineering sheets.
- [ ] Verify Calculated Lambda, Applied Lambda, Calculation Mode, and Override Justification are separately visible.
- [ ] Edit visible worksheet values and reimport; verify controlled mapping, visible-ID priority, and validation.
- [ ] Export → reimport and compare identifiers, relationships, custom parameters/values, memberships, overrides, and history.
- [ ] Import an identical file and confirm that no data changes.
- [ ] Add a new configuration without changing common data; confirm automatic merge of only that configuration and its own records.
- [ ] Add a configuration and change a common value; confirm automatic merge is blocked and the review shows worksheet/cell, Excel value, and database value.
- [ ] Import a conflicting analysis and exercise Keep Local, Accept Imported, Review Differences, and Import as Separate Analysis.
- [ ] Import a legacy 16-sheet workbook and an earlier two-sheet compact workbook; confirm backward compatibility and the appropriate review level.
- [ ] Confirm no local engineering data is overwritten without an explicit choice.

## Final integrity

- [ ] Run `npm test` and review `reports/test-results.json` and `reports/Non-Regression-Report.md`.
- [ ] Resolve every FAIL or document it as a known limitation.
- [ ] Replace each environment BLOCKED result with an observed target-environment result or retain it explicitly as a limitation.
- [ ] Record reviewer, date, application version, Edge version, and Excel version in the verification report.
