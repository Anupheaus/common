 
import './object';

class WeakMapExtensions<K extends WeakKey, V> {


  /** Returns the value for `key`; if the key is missing, stores and returns `defaultValue()`. */
  public getOrSet(key: K, defaultValue: () => V): V;
  public getOrSet(this: WeakMap<K, V>, key: K, defaultValue: () => V): V {
    if (this.has(key)) return this.get(key)!;  
    const value = defaultValue();
    this.set(key, value);
    return value;
  }

}

Object.extendPrototype(WeakMap.prototype, WeakMapExtensions.prototype);

declare global {
  interface WeakMap<K, V> extends WeakMapExtensions<K, V> { }
}
