# Local JSON Database Schema

## Top-level structure

Schema identifier: `SafetyEngineeringDatabase`

Current schema version: `1`

```json
{
  "schema": "SafetyEngineeringDatabase",
  "schemaVersion": 1,
  "databaseMetadata": {
    "databaseId": "database_<immutable>",
    "title": "Safety Engineering Database",
    "createdAt": "ISO-8601 timestamp",
    "modifiedAt": "ISO-8601 timestamp",
    "revision": "1"
  },
  "analyses": []
}
```

The JSON file is the authoritative working database. IndexedDB is not used as the authoritative store.

## Analysis collections

Each analysis contains the following collections. Every record has an immutable `key`; visible engineering IDs are stored separately.

| Collection | Principal fields | Meaning |
|---|---|---|
| Analysis metadata | `key`, `id`, `name`, `description`, `revision`, `lambdaUnit`, `workingConfigurationKey`, `status`, `createdAt`, `modifiedAt` | Highest-level engineering object and current configuration context |
| `configurations` | `key`, `id`, `name`, `description`, `status`, timestamps | Configuration-specific assessment context |
| `functions` | `key`, `id`, `title`, `description`, `parentKey`, `status`, timestamps | Recursive function hierarchy |
| `equipment` | `key`, `id`, `title`, `description`, `parentKey`, `status`, timestamps | Recursive equipment hierarchy |
| `functionEquipmentLinks` | `key`, `functionKey`, `equipmentKey`, `status`, timestamps | Many-to-many function/equipment references |
| `failureModes` | `key`, `id`, `title`, `cause`, `equipmentKey`, `localEffects`, `localDetection`, `lambda`, `status`, timestamps | Common failure-mode definition with exactly one owner |
| `failureModeFunctionLinks` | `key`, `failureModeKey`, `functionKey`, `status`, timestamps | Failure-mode contribution to functions |
| `failureEffects` | `key`, `failureModeKey`, `configurationKey`, `nextHigherEffects`, `detection`, `endEffects`, `severityKey`, `probabilityKey`, `status`, timestamps | Configuration-specific failure assessment |
| `fmes` | `key`, `id`, `title`, `cause`, `configurationKey`, `scopeType`, `scopeKey`, local/configurable effects, Lambda override fields, `status`, `isNewDraft`, timestamps | Configuration-specific FMES record |
| `fmesMemberships` | `key`, `fmesKey`, `failureModeKey`, `status`, timestamps | Many-to-many FMES contributors |
| `customParameters` | `key`, `name`, `dataType`, `scope`, `defaultValue`, `mandatory`, `status`, `displayOrder`, `options`, timestamps | Dynamic parameter definitions |
| `customParameterValues` | `key`, `parameterKey`, `recordType`, `recordKey`, `configurationKey`, `value`, `status`, timestamps | Normalized custom values |
| `severityScale` | `key`, `label`, `level`, `description`, `status` | Analysis-defined severity levels |
| `probabilityScale` | `key`, `label`, `level`, `description`, `status` | Analysis-defined probability levels |
| `history` | `key`, `timestamp`, `recordType`, `recordKey`, `recordId`, `operation`, `previousValue`, `newValue`, `details` | Engineering audit trail |

Analysis-level sequence and presentation fields:

- `nextFailureModeNumber`: monotonic source for `FM-0001` identifiers.
- `nextFmesNumber`: monotonic source for `FMES-001` identifiers.
- `columnVisibility`: table/column visibility preferences.
- `columnWidths`: table/column width preferences.

## Identity and sequence rules

- Immutable keys are generated internally and never derived from a parent ID.
- Function/equipment parent moves do not regenerate keys or silently regenerate engineering IDs.
- Failure-mode IDs use `FM-` plus a zero-padded, analysis-specific monotonic sequence.
- FMES IDs use `FMES-` plus a zero-padded monotonic sequence and are unique within analysis/configuration.
- Sequences advance beyond imported numeric IDs to prevent reuse.
- Import as separate analysis remaps all immutable keys consistently while retaining engineering record IDs. A conflicting analysis ID receives a unique suffix recorded in history.
- Immutable keys are unique across the entire database, including records in different analyses.

## Reference rules

- `functions.parentKey` and `equipment.parentKey` reference the same collection; cycles are invalid.
- A failure mode has one valid `equipmentKey` and no owner array.
- Function/equipment and failure-mode/function links are independent records with active/inactive status.
- A failure effect is unique per `failureModeKey` + `configurationKey`.
- FMES `scopeType` is `analysis`, `equipment`, or `function`. Analysis scope has a null `scopeKey`; other scopes reference the corresponding collection.
- FMES memberships reference one FMES and one failure mode.
- Severity and probability assessments reference scale keys, not free-text labels.
- Custom parameter `recordType` is `failureMode`, `failureEffect`, `fmes`, `function`, or `equipment`.
- Configuration-specific custom values also carry `configurationKey`.

## FMES Lambda fields

- `lambdaMode`: `calculated` or `override`.
- `overrideLambda`: numeric manual value, retained even after restoration.
- `overrideJustification`: mandatory when override mode is active.
- `overrideTimestamp`: mandatory when override mode is active.
- `overrideReference`, `overrideAssumption`, `overrideReviewer`: optional supporting information.
- `overrideRestoredAt`: restoration timestamp; historical override fields remain present.

Calculated Lambda is derived from active memberships and active failure modes; it is not an authoritative stored input. Applied Lambda is derived from calculation mode and the calculated/manual values.

## Status and lifecycle

Engineering records use logical `active`/`inactive` status. Physical deletion is not the default operation. Links and memberships also have status so historical relationships can be preserved and selectively restored.

Lifecycle operations record previous/new status and reason. Established FMES records can be automatically inactivated after losing their last valid contributor; a newly created empty draft is exempt.

## History

History entries contain no required author field. If no authenticated identity is available, the application does not invent one. Previous and new values are JSON values appropriate to the operation.

## Validation and atomicity

Validation covers:

- Required metadata and collections.
- Unique immutable keys and engineering IDs in their applicable scopes.
- Active working configuration.
- Existing parents and acyclic hierarchies.
- Valid relationship endpoints and failure-mode ownership.
- Numeric, finite, non-negative Lambda values.
- Failure-mode sequence non-reuse.
- Valid effect/FMES configuration, scope, scale, and membership references.
- Override justification, timestamp, and numeric value.
- Parameter types, values, and record references.
- Complete history entries.

Transactions mutate a clone, validate it, and only then replace the live analysis/database. A failed operation therefore leaves no partial relationship changes.

## Migration and persistence

`migrate()` normalizes missing version-0 collections/metadata, initializes default configurations/scales where absent, advances sequences, and records migration history. Newer schema versions are rejected rather than destructively downgraded.

Where Edge grants File System Access API permission, committed snapshots are written to the authorized file through a queue. The writer checks file modification timestamps to detect external changes. Without an authorized file, changes remain dirty and explicitly not persisted until the user saves/downloads JSON.
