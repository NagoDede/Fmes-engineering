# Functional Verification Report

Generated: 2027-01-01T11:40:25.160Z

Automated result summary: **128 PASS**, **0 FAIL**, **3 BLOCKED**, **0 NOT TESTED**.

**Formal acceptance status: BLOCKED pending target Microsoft Edge, desktop Excel, and interactive file-permission checks. This delivery is not represented as formally accepted.**

Automated engineering, UI, persistence-simulation, and independent XLSX checks provide evidence for the PASS rows. BLOCKED rows require the target-environment procedure in `docs/acceptance-checklist.md`.

| Acceptance criterion | Result | Evidence / remaining action |
|---|---|---|
| New Analysis, Add Function, Add Equipment, parameter/configuration managers | **PASS** | Actual index.html toolbar and dialog workflows pass in jsdom. |
| Open Database and Save Database native Edge file prompts | **BLOCKED** | JSON round-trip and fake-handle write/conflict/failure tests pass; interactive Edge prompts are unavailable. |
| Multiple analyses with independent records and histories | **PASS** | Model, UI draft, JSON save/reopen, and regression tests pass. |
| Recursive function and equipment hierarchies | **PASS** | Suffix creation, arbitrary depth, moves, and cycle-prevention tests pass. |
| Bidirectional many-to-many function/equipment attachments | **PASS** | Model and actual editor workflow tests pass. |
| Equipment-aware failure-mode functions and save-and-new | **PASS** | Default equipment functions, atomic add/remove behavior, omitted owner selector, and repeated creation pass in model and actual UI tests. |
| Tree context menus and drag-and-drop | **PASS** | Actual UI tests cover scoped creation, inactivation, restore/delete/empty actions, moves, cycle rejection, and expansion preservation; native pointer ergonomics remain blocked. |
| Safeguarded permanent deletion | **PASS** | Impact plans, owned dependents, active-reference blockers, atomic rollback, retained audit history, and ID sequences pass in service and UI tests. |
| One reusable FMEA table in all three contexts | **PASS** | UI comparison confirms identical columns and context-specific row filters. |
| Working configuration selection and configuration-specific effects | **PASS** | Model and UI switching/editing tests pass. |
| Dynamic custom parameters and column display | **PASS** | All data types, preservation, dynamic columns, and manager UI tests pass. |
| FMES records appear in explorer | **PASS** | Actual UI workflow verifies the generated FMES ID in the explorer. |
| FMES active-contributor Lambda calculations | **PASS** | Specification example, membership, Lambda edit, inactivation, and configuration tests pass. |
| FMES override identification and restoration | **PASS** | UI, model, history, and XLSX tests verify explicit OVERRIDDEN text and preserved values. |
| Cascading inactivation and selective reactivation | **PASS** | Model and actual impact-preview dialog tests pass. |
| Local JSON persistence in native Edge | **BLOCKED** | Serialization, migration, authorized-write simulation, external conflict, and failure reporting pass; native permission flow remains blocked. |
| Five-sheet XLSX structural integrity | **PASS** | Analysis, Equipment, Functions, FMEA, and FMES worksheets; ZIP/XML, formatting, and round-trip checks pass. |
| Independent openpyxl reader opening | **PASS** | Independent openpyxl validation pass. |
| Desktop Excel opening without repair warning | **BLOCKED** | Desktop Microsoft Excel is unavailable in the sandbox. |
| XLSX round-trip engineering-data preservation | **PASS** | Keys, relationships, custom values, memberships, full-precision Lambda, overrides, inactive records, and history pass. |
| Cell-level import review and controlled new-configuration merge | **PASS** | Exact source cells, Excel/local values, automatic merge with unchanged common data, and blocked merge on common edits pass in model and actual UI tests. |
| Automated mandatory non-regression suites | **PASS** | 128 automated checks pass with no failures. |
| Complete ZIP runs directly in target Microsoft Edge | **BLOCKED** | ZIP content is inspected, but direct target Edge execution requires the manual acceptance checklist. |

## Test suite inventory

| Suite | Automated checks |
|---|---:|
| model | 10 |
| hierarchy | 12 |
| fmea | 14 |
| fmes | 15 |
| database | 16 |
| permanent-deletion | 7 |
| excel | 17 |
| ui | 27 |
| regression | 10 |

See `reports/Non-Regression-Report.md` for every individual result and `docs/known-limitations.md` for residual risks.
