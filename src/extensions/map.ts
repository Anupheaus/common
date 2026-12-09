/* eslint-disable max-classes-per-file */
import './object';
import type { MapOf } from './global';
import { is } from './is';

/** Options for `map.merge`. */
interface MergeOptions<K, T, R, V> {
  /** Array merge only (ignored when merging a `Map`): new value for an existing key whose item is not deep equal. Omitted or nullish keeps the existing value. */
  mapMatchedTo?(firstItem: T, secondItem: R, key: K): V;
  /** New value for a key only in this map. Nullish keeps the existing value; entries cannot be removed. */
  mapUnmatchedLeftTo?(firstItem: T, key: K): V | undefined;
  /** Array merge only (ignored when merging a `Map`): value to add for a new key. Omitted or nullish means the item is not added. */
  mapUnmatchedRightTo?(secondItem: R, key: K): V | undefined;
}

/** Options for merging an array into a map. */
interface ArrayMergeOptions<K, T, R, V> extends MergeOptions<K, T, R, V> {
  /** Returns the map key for an array item. */
  keyExtractor(item: T): K;
}

class MapExtensions<K, V> {

  /** The entries as an array of `[key, value]` pairs. */
  public toArray(): [K, V][];
  public toArray(this: Map<K, V>): [K, V][] {
    return Array.from(this.entries());
  }

  /** The keys as an array. */
  public toKeysArray(): K[];
  public toKeysArray(this: Map<K, V>): K[] {
    return Array.from(this.keys());
  }

  /** The values as an array. */
  public toValuesArray(): V[];
  public toValuesArray(this: Map<K, V>): V[] {
    return Array.from(this.values());
  }

  /** Merges an array into this map IN PLACE and returns this map. New and changed items are only stored if the matching mapper returns a value. */
  public merge<R>(other: V[], options: ArrayMergeOptions<K, V, V, R>): Map<K, R>;
  /**
   * Copies all of `other` into this map IN PLACE (overwriting), applies `mapUnmatchedLeftTo` to the other keys, and returns this map.
   * `mapMatchedTo` and `mapUnmatchedRightTo` are ignored. `options` is required.
   */
  public merge<R>(other: Map<K, V>, options: MergeOptions<K, V, V, R>): Map<K, R>;
  public merge<R>(this: Map<K, V>, other: Map<K, V> | V[], options: ArrayMergeOptions<K, V, V, R>): Map<K, V> {
    const ignoredKeys = new Set<K>();
    if (other instanceof Map) {
      for (const [key, value] of other) {
        this.set(key, value);
        ignoredKeys.add(key);
      }
    }
    if (other instanceof Array) other.forEach(item => {
      const key = options.keyExtractor(item);
      ignoredKeys.add(key);
      let newItem: V | undefined = undefined;

      if (this.has(key)) {
        const thisItem = this.get(key)!;
        if (is.deepEqual(thisItem, item)) return;
        newItem = options.mapMatchedTo?.(thisItem, item, key) as unknown as V | undefined;
        if (newItem == null) return;
      } else {
        newItem = options.mapUnmatchedRightTo?.(item, key) as unknown as V | undefined;
      }
      if (newItem != null) this.set(key, newItem);
    });
    this.forEach((value, key) => {
      if (ignoredKeys.has(key)) return;
      const newItem = options.mapUnmatchedLeftTo?.(value, key) as unknown as V | undefined;
      if (newItem != null) this.set(key, newItem);
    });
    return this;
  }

  /** Returns a shallow copy. */
  public clone(): Map<K, V>;
  public clone(this: Map<K, V>): Map<K, V> {
    return new Map(this);
  }

  /** Returns the value for `key`; if the key is missing, stores and returns `defaultValue()`. */
  public getOrSet(key: K, defaultValue: () => V): V;
  public getOrSet(this: Map<K, V>, key: K, defaultValue: () => V): V {
    if (this.has(key)) return this.get(key)!; // eslint-disable-line @typescript-eslint/no-non-null-assertion
    const value = defaultValue();
    this.set(key, value);
    return value;
  }

  /** Maps the entries to an array. Note the argument order is `(key, value)`. */
  public map<R>(func: (key: K, value: V) => R): R[];
  public map<R>(this: Map<K, V>, func: (key: K, value: V, index: number) => R): R[] {
    return Array.from(this.entries()).map(([key, value], index) => func(key, value, index));
  }

}

class MapConstructorExtensions {

  /** Creates a map from a plain object's own enumerable properties. Throws if `object` is not a plain object. */
  public fromPlainObject<V>(object: MapOf<V>): Map<string, V> {
    if (!is.plainObject(object)) throw new Error('Unable to convert provided object to a map, the object was either invalid or missing.');
    return new Map(Object.entries(object));
  }

}

Object.extendPrototype(Map.prototype, MapExtensions.prototype);
Object.extendPrototype(Map, MapConstructorExtensions.prototype);

declare global {
  interface Map<K, V> extends MapExtensions<K, V> { }
  interface MapConstructor extends MapConstructorExtensions { }
}
