import type { AnyFunction } from '../extensions';
import '../extensions/object';

const cache = new WeakMap<AnyFunction, Map<string, unknown>>();

/** Options for `memoize`. */
interface MemoizeConfig {
  /**
   * Extra values hashed into the cache key, so changing them gives a new entry. They are appended to the arguments,
   * so a dependency and a trailing argument with the same value produce the same key.
   */
  dependencies?: unknown[];
  /** Maximum number of cached results; the oldest added is dropped first. 0 (default) means no limit. */
  maxCacheLength?: number;
}

/**
 * Returns a version of `func` that caches results by a hash of the argument values (and `dependencies`).
 * The cache belongs to `func`: every `memoize(func)` wrapper shares it, and it lasts as long as `func` does.
 * Returned promises are cached even if they reject; synchronous throws are not. `this` is not forwarded. Functions are hashed by their source, not identity.
 */
export function memoize<T extends AnyFunction>(func: T, config?: MemoizeConfig): T {
  const { dependencies, maxCacheLength } = {
    dependencies: [] as unknown[],
    maxCacheLength: 0,
    ...config,
  };

  const funcCache: Map<string, unknown> = cache.get(func) ?? new Map();
  cache.set(func, funcCache);

  return ((...args: unknown[]) => {
    const key = Object.hash([...args, ...dependencies]);

    if (funcCache.has(key)) return funcCache.get(key);

    const result = func(...args);
    funcCache.set(key, result);

    if (maxCacheLength > 0) {
      while (funcCache.size > maxCacheLength) {
        funcCache.delete(funcCache.keys().next().value!);
      }
    }

    return result;
  }) as T;
}
