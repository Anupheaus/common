/** Matching and update delegates for `array.mergeWith` and `array.syncWith`. `item1` is the existing (source) item, `item2` the incoming one. */
export interface ISyncWithOptions<T, P> {
  /** Whether the two items are the same entity. Default: `===`, or equal non-null `id`s. */
  matchBy?(item1: T, item2: P): boolean;
  /** Returns the item to keep for a match. Default keeps `item1`. Returning a different reference counts as a change. */
  updateMatched?(item1: T, item2: P, item1Index: number, item2Index: number): T;
  /** Returns the item to keep for a source item with no match that is not removed. Default keeps it. Not called when `matchOrder` is true. */
  updateUnmatched?(item1: T): T;
  /** Converts an unmatched incoming item into a source item before it is added. Default uses it as is. */
  createBy?(item2: P): T;
}
