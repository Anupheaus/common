# auditor

Append-only audit log for domain entities — stores a history of operations and can reconstruct or time-travel over object state.

## Overview

This module provides `AuditOf<T>`, a data structure that holds an entity's full change history as an array of typed operations, and the `auditor` object whose functions create, extend and replay it.

Consumers work with `AuditOf<T>` values directly (they are plain objects). `auditor` is the only runtime export, and its functions are the read/write API. None of them changes the history of an audit passed in: a change comes back as a new audit, so keep the return value.

## Contents

### Data structure (`auditor-models.ts`)
- `AuditOf<T>` — `{ id: string; history: AuditRecord<T>[] }` — the serialisable audit envelope. `T` must have an `id`.
- `AuditRecord<T>` — discriminated union of all operation types, each with a `timestamp`:
  - `AuditCreateOrRestoredRecord<T>` — `type: 'created' | 'restored'`, `userId` and the full entity snapshot (`value`).
  - `AuditUpdateRecord` — `type: 'updated'`, `userId` and the patch operations (`ops`).
  - `AuditDeleteRecord` — `type: 'deleted'`, `userId` only.
  - `AuditBranchedRecord<T>` — `type: 'branched'`, a full snapshot (`value`) but **no `userId`**.
- `AuditOperation` — `{ type, path, value? }`: a `just-diff` operation (`add`, `remove`, `replace`) with its `op` renamed to `type`.
- `Timestamp` — `number` (milliseconds since the Unix epoch).
- Also exported: `AuditCommonRecord`, `AuditRecordType`, `Operation`.

### Functions (`auditor.<name>`)
Signatures and details are in each function's doc comment.

- `createAuditFrom(record, userId)` — New audit with one `created` entry.
- `updateAuditWith(currentRecord, audit, userId, onError?)` — Appends the differences as `updated`. Note the argument order: record first. Returns the same audit if nothing differs; an `undefined` record means delete; on a deleted audit it appends `restored`.
- `createRecordFrom(audit, timestamp?, onError?)` — Rebuilds the record, optionally as it was at `timestamp` (inclusive).
- `restoreTo(audit, timestamp, userId, onError?)` — Returns `{ record, audit }` with a `restored` entry appended.
- `delete(audit, userId)` — Appends `deleted`.
- `createBranchFrom(recordOrAudit, onError?)` — New audit with one `branched` entry.
- `createFromBranch(audit, userId)` — Turns a branch audit into one that starts with `created`.
- `merge(originalAudit, newAudit, validateRecord?, onError?)` — Combines two histories, ordered by timestamp.
- `isAudit(value)`, `isDeleted(audit)`, `hasHistory(audit)`, `lastUpdated(audit)` — Queries.

## Architecture

History is a flat array, oldest first. New entries are appended in the order the calls are made, stamped from the local clock; only `merge` sorts by `timestamp`.

Reconstruction replays the history from the beginning: `created`/`restored` set a snapshot, `updated` applies its patches with `just-diff-apply`, `deleted` yields `undefined`. A history must start with `created` to replay: **`branched` is not replayed**, so a branch audit's history yields `undefined` until `createFromBranch` has converted it. Replay works on copies and never changes the entries; entries made by `auditor` hold their own copies of the records passed in.

A private `WeakMap` caches the current record for each `AuditOf` object. There is no way to set or clear it directly; a new object (a spread, or a JSON round trip) simply has no entry and is replayed on first use.

## Decision rationale

`AuditOf<T>` is a plain serialisable object (not a class) so audit records can be stored and retrieved from a database without a deserialisation step. The functions are separate from the data structure for the same reason.

`branched` records have no `userId` by design: they represent system forks (e.g. a copy created by an automated process) where attributing to a user would be misleading.

Prototype pollution is guarded on replay: a patch operation whose path contains `__proto__`, `constructor` or `prototype` is skipped, and reported only to `onError`.

## Ambiguities and gotchas

- **Do not mutate records**: the cache holds records by reference, both the ones `createRecordFrom` / `restoreTo` return and the one you pass to `updateAuditWith`. Mutate one and pass it back to `updateAuditWith` and nothing differs, so no entry is added. Copy first, then change the copy.
- **`createRecordFrom(audit, timestamp)` poisons the cache**: the old state is cached as current for that audit object, so later reads and `updateAuditWith` use it. Query history on a copy, e.g. `createRecordFrom({ ...audit }, timestamp)`.
- **Explicit `undefined` fields and JSON**: if a record has a field set to `undefined` which is later given a value, the audit fails to replay after a JSON round trip (`Audit operation failed on record`). Omit the field instead.
- **Failed patches**: they throw `InternalError` unless `onError` is given. `onError` is not called when the answer comes from the cache.
- **Updating a branch audit**: when its current record is not cached, `updateAuditWith` appends a full `restored` snapshot instead of a diff. Merged back, that snapshot replaces the whole record, including changes made to the original since the branch.
- **`merge`**: entries are not de-duplicated; `created` and `branched` entries of `newAudit` are dropped.
- **`'restored'` vs `'created'`**: both carry full snapshots. Only `'created'` can start a replayable history.
- **Reconstruction cost**: replaying is O(n) in the number of operations, once per audit object.
