import type { AnyObject } from '../../extensions/global';
import { SortDirections } from '../sort';

/** Ascending or descending. */
export type DataSortDirection = 'asc' | 'desc';

/** A `[field, direction]` pair. */
export type StrictDataSort<T extends AnyObject = AnyObject> = [keyof T, DataSortDirection];

/** A field, either with a direction or on its own (ascending). */
export type DataSort<T extends AnyObject = AnyObject> = StrictDataSort<T> | keyof T;

/** A single field (ascending), or a list of sorts. */
export type DataSorts<T extends AnyObject = AnyObject> = (DataSort<T>[]) | keyof T;

export namespace DataSorts {
  /** Normalises to a new array of `[field, direction]` pairs; bare fields get `asc`, and nullish input gives `[]`. */
  export function toArray<T extends AnyObject = AnyObject>(sorts?: DataSorts<T>): StrictDataSort<T>[] {
    if (sorts == null) return [];
    if (Array.isArray(sorts)) return sorts.map(sort => Array.isArray(sort) ? sort : [sort, 'asc']);
    return [[sorts, 'asc']];
  }

  /**
   * Returns a sorted copy of `records` (the same array when there are no sorts).
   * Each sort is applied in turn as a separate stable sort, so the LAST entry is the primary key; `records.orderBy(sorts)` gives the first entry priority.
   */
  export function applyTo<T extends AnyObject = AnyObject>(records: T[], sorts: DataSorts<T>): T[] {
    const strictSorts = toArray(sorts);
    strictSorts.forEach(sort => {
      records = records.orderBy(record => record[sort[0]], sort[1] === 'desc' ? SortDirections.Descending : SortDirections.Ascending);
    });
    return records;
  }
}

/** Helpers for `DataSortDirection`. */
export namespace DataSortDirections {
  /** Returns `is-sorted-asc`, `is-sorted-desc`, or `''` for anything else. */
  export function toCSSClass(direction: DataSortDirection): string {
    switch (direction) {
      case 'asc': return 'is-sorted-asc';
      case 'desc': return 'is-sorted-desc';
      default: return '';
    }
  }

  /** Cycles `asc` to `desc` to `undefined` (unsorted); any other input, including `undefined` at runtime, gives `asc`. */
  export function moveToNextState(direction: DataSortDirection): DataSortDirection | undefined {
    if (direction === 'asc') return 'desc';
    if (direction === 'desc') return undefined;
    return 'asc';
  }

}
