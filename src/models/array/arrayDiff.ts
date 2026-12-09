/** A pair that `array.diff` matched. */
export interface IMatchedArrayDiffItem<T, P> {
  /** The item from the array `diff` was called on. */
  sourceItem: T;
  /** The item from the array passed to `diff`. */
  targetItem: P;
}

/** Result of `array.diff(items)`. Each passed item is matched at most once. */
export interface IArrayDiff<T, P> {
  /** Passed items that matched nothing in the source array. */
  added: P[];
  /** Source items that matched nothing in the passed items. */
  removed: T[];
  /** Source and passed items that matched, in source order. */
  matched: IMatchedArrayDiffItem<T, P>[];
}
