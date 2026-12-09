import type { SortDirections } from '../sort';
import type { SimpleMapDelegate } from './mapDelegate';

/** One sort level for `array.orderBy(config[])`; earlier entries take priority. */
export interface ArrayOrderByConfig<T> {
  /** `Descending` reverses; `Ascending` and `None` both sort ascending. An entry without a direction is ignored by `orderBy`: there is no default. */
  direction?: SortDirections;
  /** Returns the value to compare (with `<` and `>`) for an item. */
  delegate: SimpleMapDelegate<T>;
}
