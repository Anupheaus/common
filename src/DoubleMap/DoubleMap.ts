/**
 * Map addressed by two keys, stored as a map of maps.
 * Several methods decide what to do from the number of arguments passed, so passing `undefined` explicitly is not the same as omitting it.
 */
export class DoubleMap<K1, K2, V> {
  /** Creates an empty map. */
  constructor() {
    this.#data = new Map();
  }

  /** Inner maps by first key. */
  #data: Map<K1, Map<K2, V>>;

  /** Total number of values across all first keys. */
  public get size(): number {
    let size = 0;
    this.#data.forEach(map => { size += map.size; });
    return size;
  }

  /** Returns the first keys, including any left with no values after `delete(key1, key2)`. */
  public keys(): K1[];
  /** Returns the second keys under `key`, or an empty array if there are none. */
  public keys(key: K1): K2[];
  /** Implementation of the overloads above. */
  public keys(...args: unknown[]) {
    if (args.length === 0) return this.#data.toKeysArray();
    const key = args[0] as K1;
    return this.#data.get(key)?.toKeysArray() ?? [];
  }

  /** Returns a new array of every value, grouped by first key. */
  public values(): V[] {
    return this.#data.toValuesArray().mapMany(map => map.toValuesArray());
  }

  /** Removes everything, or only the entries under `key` if one is passed. Passing `undefined` explicitly removes only the `undefined` key. */
  public clear(key?: K1): void;
  /** Implementation of the overloads above. */
  public clear(...args: unknown[]): void {
    if (args.length === 0) {
      this.#data.clear();
    } else {
      const key = args[0] as K1;
      this.#data.delete(key);
    }
  }

  /** Returns a copy with its own maps; keys and values are not copied. */
  public clone(): DoubleMap<K1, K2, V> {
    const clone = new DoubleMap<K1, K2, V>();
    this.#data.forEach((map, key) => {
      map.forEach((value, key2) => {
        clone.set(key, key2, value);
      });
    });
    return clone;
  }

  /**
   * With one argument removes everything under `key1`; with two removes just that value, leaving `key1` present even if now empty.
   * Passing `undefined` as `key2` targets the `undefined` second key, not all of `key1`.
   */
  public delete(key1: K1, key2?: K2): void;
  /** Implementation of the overloads above. */
  public delete(...args: unknown[]): void {
    if (args.length === 1) { this.#data.delete(args[0] as K1); return; }
    const subKeys = this.#data.get(args[0] as K1);
    if (subKeys == null) return;
    subKeys.delete(args[1] as K2);
  }

  /** Returns the value, or undefined if there is none. */
  public get(key1: K1, key2: K2): V | undefined;
  /** Returns the value; if there is none, calls `defaultValue`, stores its result under the keys and returns it. */
  public get(key1: K1, key2: K2, defaultValue: () => V): V;
  /** Implementation of the overloads above. */
  public get(...args: unknown[]) {
    const key1 = args[0] as K1;
    const key2 = args[1] as K2;
    const defaultValue = args[2] as () => V;
    const hasDefaultValue = args.length > 2;
    if (!this.#data.has(key1)) {
      if (!hasDefaultValue) return;
      const dv = defaultValue();
      this.#data.set(key1, new Map([[key2, dv]]));
      return dv;
    }
    const map = this.#data.get(key1)!;
    if (!map.has(key2)) {
      if (!hasDefaultValue) return;
      const dv = defaultValue();
      map.set(key2, dv);
      return dv;
    }
    return map.get(key2);
  }

  /** Sets the value for the pair of keys, replacing any existing one. */
  public set(key1: K1, key2: K2, value: V): void {
    let map = this.#data.get(key1);
    if (map == null) { map = new Map(); this.#data.set(key1, map); }
    map.set(key2, value);
  }

  /**
   * With one argument, true if `key1` exists (even if all its values were deleted); with two, true if that pair has a value.
   * Passing `undefined` as `key2` checks for the `undefined` second key.
   */
  public has(key1: K1, key2?: K2): boolean;
  /** Implementation of the overloads above. */
  public has(...args: unknown[]): boolean {
    if (args.length === 1) return this.#data.has(args[0] as K1);
    return this.#data.get(args[0] as K1)?.has(args[1] as K2) ?? false;
  }

  /** Calls `callback` for every value. */
  public forEach(callback: (value: V, key1: K1, key2: K2) => void): void;
  /** Calls `callback` for each value under `key1`; does nothing if the key is absent. */
  public forEach(key1: K1, callback: (value: V, key2: K2) => void): void;
  /** Implementation of the overloads above. */
  public forEach(...args: unknown[]): void {
    if (args.length === 1) {
      const callback = args[0] as (value: V, key1: K1, key2: K2) => void;
      this.#data.forEach((map, key1) => map.forEach((value, key2) => callback(value, key1, key2)));
    } else if (args.length === 2) {
      const key1 = args[0] as K1;
      const callback = args[1] as (value: V, key2: K2) => void;
      this.#data.get(key1)?.forEach((value, key2) => callback(value, key2));
    }
  }

  /** Returns a copy of the outer map only: the inner maps are the live ones, so changing them changes this DoubleMap. */
  public toMap(): Map<K1, Map<K2, V>> {
    return this.#data.clone();
  }

  /** Maps every value to a new array. */
  public map<R>(callback: (value: V, key1: K1, key2: K2) => R): R[] {
    const results = [] as R[];
    this.forEach((value, key1, key2) => results.push(callback(value, key1, key2)));
    return results;
  }

}