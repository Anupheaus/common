# models

Shared value types for data APIs, geometry, sorting, arrays, and dates — used as the common contract between UI, API, and data layers.

## Overview

Five sub-modules (`data/`, `sort/`, `array/`, `geometry/`, `date/`), all exported from the package root. Most are plain types, but several have runtime logic in a companion namespace of the same name (`DataRequest`, `DataFilters`, `DataSorts`, `DateRange`, …). The doc comments give the detail.

## Contents

### Data API types (`data/`)
Types for querying and paging collections.
- `DataRequest<T>` — `{ filters?, sorts?, pagination? }` — the query envelope sent to data sources. `DataRequest.isEmpty(request)` returns true if it has no effective filters, sorts, or pagination.
- `DataResponse<T>` — `{ data: T[]; total: number; limit?; offset? }` — the response envelope.
- `DataPagination` — `{ limit: number; offset?: number }`.
- `DataFilters<T>` — MongoDB-style query: per field a value or an operator object (nested objects filter sub-fields), or `$or` / `$and` lists. `DataFilters.parse(filters, { leaf, fork })` walks it to build another query form.
- `DataFilterOperators` — Array of `{ id, text, acceptableTypes }` (e.g. `$eq` / `'is equal to'`), for filter UIs.
- `DataFilterOperator` — Union of those ids. Its namespace holds the key lists `singleValueKeys`, `multiValueKeys`, `booleanKeys`, `arrayValueSingleKeys`, `arrayValueMultiKeys`, `allKeys`.
- `DataFilterValueTypes` — The value kinds named in `acceptableTypes`.
- `DataSorts<T>` — A field name, or a list whose entries are a field name or `[field, 'asc' | 'desc']` (`DataSort<T>`, `StrictDataSort<T>`, `DataSortDirection`). A bare field means ascending. `DataSorts.toArray` normalises; `DataSorts.applyTo` sorts records.
- `DataSortDirections` — `toCSSClass`, `moveToNextState` (`asc` → `desc` → `undefined`).

### Sort types (`sort/`)
- `SortDirections` — Numeric enum: `None` (0), `Ascending` (1), `Descending` (2), with `toCSSClass`, `toShortName`, `nextDirectionAfter`. Used by `array.orderBy`; data requests use the string `DataSortDirection` instead.

### Array operation types (`array/`)
Types used by the array prototype extensions (see [`../extensions/AGENTS.md`](../extensions/AGENTS.md)).
- `MapDelegate<T, V>` — `(item, index) => V`. `SimpleMapDelegate<T, V>` — `(item) => V`. `GroupingDelegate<T, K>` — `(item, index, keys) => K`, for `groupBy`.
- `ArrayOrderByConfig<T>` — `{ delegate, direction? }`, one sort level for `orderBy`.
- `IArrayDiff<T, P>` — Result of `diff`: `{ added: P[]; removed: T[]; matched: IMatchedArrayDiffItem<T, P>[] }`, each match being `{ sourceItem, targetItem }`.
- `ISyncWithOptions<T, P>` — `matchBy`, `updateMatched`, `updateUnmatched`, `createBy`.
- `IMergeWithOptions<T, P>` — Extends it with `removeUnmatched`, `addNew`, `matchOrder`; accepted by `mergeWith` and `syncWith`.
- `MergeWithUpdateOperations` — Ready-made `updateMatched` delegates: `KeepSource`, `KeepTarget`, `UseTargetIfDifferent`, `Merge`.

### Geometry types (`geometry/`)
- `Coordinates` — `{ x; y }`
- `Location` — `{ top; left }` (a position on screen or page, not a geographic one)
- `Size` — `{ width; height }`
- `Dimensions` — `Location` and `Size`: `{ top; left; width; height }`
- `Geometry` — `Coordinates` and `Size`: `{ x; y; width; height }`

### Date and time types (`date/`)
- `Time` — `{ hours: number; minutes: number }`
- `DateRange` — `{ from; to }`, both Luxon `DateTime`s. Its namespace has `compare`, `filterTo`, `merge`, `sort`, `findOverlaps`, `findGaps`, `isWithin`.

## Decision rationale

The filter operators use MongoDB-style `$`-prefixed keys (`$eq`, `$gt`, etc.) to stay close to a MongoDB back end. They are not all MongoDB operators: `$ni`, `$like`, `$beginsWith` and `$endsWith` need translating.

`DataRequest.isEmpty` is a namespace function (not a standalone export) to keep it colocated with the type it operates on, following the TypeScript namespace-as-companion pattern.

## Ambiguities and gotchas

- **`DataFilterOperator` vs `DataFilterOperators`**: the type (`DataFilterOperator`) is the id string union; the constant (`DataFilterOperators`) is the operator list with labels and metadata. Don't confuse them.
- **`$elemMatch` and `$size` are not in `allKeys` or `DataFilterOperators`**: `DataFilters.parse` treats them as field names in the path.
- **`DataFilters.parse` only understands `$or`**: `$and` comes out as an `$in` condition on a field called `$and`, and a bare `RegExp` value produces nothing (use `{ $regex }`).
- **`DataRequest.isEmpty` can report true for a real query**: a `sorts` given as a single string is not counted, and `{ field: { $eq: null } }` counts as empty.
- **`DataSorts.applyTo` makes the LAST sort the primary one**: `records.orderBy(sorts)` gives the first one priority.
- **`orderBy` ignores a config entry with no `direction`**, although it is typed optional. `SortDirections.None` sorts ascending.
- **`syncWith` can miss a removal**: if the only change is removed items, it returns the original array with them still in it (as can `mergeWith` with `matchOrder`). `syncWith` always sets `removeUnmatched` and `matchOrder`, and `updateUnmatched` is not called when `matchOrder` is on.
- **`MergeWithUpdateOperations.Merge` mutates the source item**, so no change is detected and the same array is returned. `UseTargetIfDifferent` gives the same result as `KeepTarget`.
- **`DateRange.merge` mutates the range objects passed in** (so can `findOverlaps` and `findGaps`) and can leave overlapping results; pass copies, sorted by `from`.
- **`DateRange.findOverlaps` means covered by every range**, not by any two. `findGaps(range, ranges)` can return gaps outside `range` if some `ranges` lie wholly outside it.
- **`Location` shares its name with the DOM `Location`**: without the import, TypeScript silently uses the DOM type.
