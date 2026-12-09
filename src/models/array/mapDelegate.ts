/** Projects an item to a value, without an index. */
export type SimpleMapDelegate<T, V = unknown> = (item: T) => V;
/** Projects an item and its index to a value. */
export type MapDelegate<T, V = unknown> = (item: T, index: number) => V;
/** Returns the group key for an item (used by `array.groupBy`). `keys` is a copy of the group keys created so far. */
export type GroupingDelegate<T, K> = (item: T, index: number, keys: K[]) => K;