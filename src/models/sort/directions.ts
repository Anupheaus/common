/** Numeric sort direction, used by `array.orderBy`. `DataSortDirection` is the string form used in data requests. */
export enum SortDirections {
  /** Unsorted (0). Note that `array.orderBy` sorts ascending when given this. */
  None,
  /** Smallest first (1). */
  Ascending,
  /** Largest first (2). */
  Descending,
}

export namespace SortDirections {
  /** Returns `sorted-asc`, `sorted-desc`, or `''` for `None`. */
  export function toCSSClass(direction: SortDirections): string {
    switch (direction) {
      case SortDirections.Ascending: return 'sorted-asc';
      case SortDirections.Descending: return 'sorted-desc';
      default: return '';
    }
  }

  /** Returns `Asc`, `Desc`, or `''` for `None`. */
  export function toShortName(direction: SortDirections): string {
    switch (direction) {
      case SortDirections.Ascending: return 'Asc';
      case SortDirections.Descending: return 'Desc';
      default: return '';
    }
  }

  /** Cycles `None` to `Ascending` to `Descending` and back to `None`. */
  export function nextDirectionAfter(direction: SortDirections): SortDirections {
    return direction === 2 ? 0 : direction + 1;
  }
}
