import type { F } from 'ts-toolbelt';
import { is as isCommon } from '../extensions/is';

/** An entry for a selectable list. */
export interface ListItem {
  /** Identifies the entry. */
  id: string;
  /** Display text. */
  text: string;
  /** Intended sort position. Not read by this package. */
  ordinal?: number;
  /** Marks the entry as not selectable. Not read by this package. */
  isDisabled?: boolean;
}

/** Helpers for building and checking `ListItem`s. */
export namespace ListItems {
  /** Result of `ListItems.create`: `pairs` is the items as passed in; `ids` is an array of their ids at runtime, although typed as a single id. */
  interface CreateListItems<T extends readonly ListItem[]> { ids: T[number]['id'], pairs: T; }

  /** Returns `pairs` (the same array, not a copy) with `ids`, an array of each item's id in order (typed as a single id). Item types are kept as literals. */
  export function create<T extends ListItem[]>(pairs: F.Narrow<T>): CreateListItems<T>;
  export function create<T extends ListItem[]>(pairs: F.Narrow<T>) {
    return {
      ids: pairs.map(pair => pair.id),
      pairs,
    };
  }

  /** Returns a `create` that constrains items to the list item subtype `B`: `ListItems.as<MyItem>().create([...])`. */
  export function as<B extends ListItem>(): { create<T extends B[]>(items: F.Narrow<T>): CreateListItems<T>; } {
    return { create };
  }

  /** True for a plain object whose `id` and `text` are both strings (empty allowed). `is.listItem` applies different rules. */
  export const is = (item: unknown): item is ListItem => isCommon.plainObject(item) && isCommon.string(item.id) && isCommon.string(item.text);
}

// const { ids, pairs } = ListItems.create([
//   { id: '1', text: 'One' },
//   { id: '2', text: 'Two' },
//   { id: '3', text: 'Three' },
// ]);