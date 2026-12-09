import type { ISyncWithOptions } from './syncOptions';

/** Ready-made `updateMatched` delegates for `array.mergeWith` and `array.syncWith`. */
export const MergeWithUpdateOperations = {
  /** Returns `item1` when it is `===` to `item2`, otherwise `item2`; the resulting value is therefore the same as `KeepTarget`. */
  UseTargetIfDifferent<T1, T2>(item1: T1, item2: T2) { return item1 === item2 as unknown ? item1 : item2; },
  /** Returns the existing item unchanged (the `mergeWith` default). */
  KeepSource<T>(item1: T) { return item1; },
  /** Returns the incoming item, replacing the existing one. */
  KeepTarget<T1, T2>(_item1: T1, item2: T2) { return item2; },
  /** Deep-merges `item2` into `item1` with `Object.merge`. Mutates and returns `item1`, so `mergeWith` sees no change when `item1` is an object. */
  Merge<T1, T2>(item1: T1, item2: T2) { return Object.merge(item1, item2); },
};

/** Options for `array.mergeWith` and `array.syncWith`. */
export interface IMergeWithOptions<T, P> extends ISyncWithOptions<T, P> {
  /** Drop source items that match no incoming item; a function decides per source item. Default false. `syncWith` always sets true. */
  removeUnmatched?: boolean | ((item: T) => boolean);
  /** Add incoming items that match no source item; a function decides per incoming item. Default true. */
  addNew?: boolean | ((item: P) => boolean);
  /** Order the result like the incoming array. Default false; `syncWith` always sets true. When true, `updateUnmatched` is never called. */
  matchOrder?: boolean;
}
