/* eslint-disable max-classes-per-file */
import { getProxyApiSymbol, isProxySymbol } from './privateModels';
import type { ProxyContext } from './privateModels';
import { createInternalApi } from './internalApi';
import type { InternalApi } from './internalApi';
import { createGet } from './get';
import { createIsSet } from './isSet';
import { createSet } from './set';
import type { OnSetProps } from './set';
import { createOnDefault } from './onDefault';
import type { ProxyOf } from './publicModels';
import { convertToCorrectPropertyType } from './proxyUtils';

const proxyCache = new WeakMap<object, ProxyContext>();
const rootKey: PropertyKey = Symbol('root');

/** The operations on one path of a proxy, from `getProxyApiFrom`. */
export interface ProxyApi<T = unknown> {
  /** The value when this API object was obtained (not live). Obtaining it runs the `onGet` callbacks. */
  value: T;
  /** Whether the property existed when this API object was obtained. */
  isSet: boolean;
  /**
   * Subscribes to sets of this path. Despite the types, `callback` receives an `OnSetEvent` (called before the write), not the new value,
   * and an unsubscribe function is returned.
   */
  onSet(callback: (newValue: T) => void, props?: OnSetProps): void;
  /** Sets the value at this path, as `set` of `createProxyOf` does. */
  set(newValue: T): void;
}

class GetProxyApiTypes<T extends object> { public set() { return createSet<T>({} as never); } }

interface FullInternalProxyApi<T extends object = object> {
  get: ReturnType<typeof createGet>['get'];
  onGet: ReturnType<typeof createGet>['onGet'];
  isSet: ReturnType<typeof createIsSet>['isSet'];
  set: ReturnType<GetProxyApiTypes<T>['set']>['set'];
  onSet: ReturnType<GetProxyApiTypes<T>['set']>['onSet'];
  onAfterSet: ReturnType<GetProxyApiTypes<T>['set']>['onAfterSet'];
}

function getProxyApi(cache: Map<PropertyKey, () => ProxyApi>, context: ProxyContext, fullApi: FullInternalProxyApi): ProxyApi {
  let propertyKey = context.path[context.path.length - 1]!;
  if (propertyKey === null) propertyKey = rootKey;
  if (cache.has(propertyKey)) return cache.get(propertyKey)!();
  const proxyApi = (): ProxyApi => ({
    value: fullApi.get(context.path),
    isSet: fullApi.isSet(context.path),
    onSet: (callback, props) => fullApi.onSet(context.path, callback, props),
    set: newValue => fullApi.set(context.path, newValue),
  });
  cache.set(propertyKey, proxyApi);
  return proxyApi();
}

function createProxy(context: ProxyContext, internalApi: InternalApi, fullApi: FullInternalProxyApi): object {
  const internalCache = new Map<PropertyKey, object>();
  const apiCache = new Map<PropertyKey, () => ProxyApi>();
  const proxy = new Proxy({}, {
    get: (_target, providedPropertyKey) => {
      if (providedPropertyKey === isProxySymbol) return true;
      if (providedPropertyKey === getProxyApiSymbol) return getProxyApi(apiCache, context, fullApi);
      const propertyKey = convertToCorrectPropertyType(providedPropertyKey);
      if (internalCache.has(propertyKey)) return internalCache.get(propertyKey);
      const result = createProxy({ path: [...context.path, propertyKey] }, internalApi, fullApi);
      internalCache.set(propertyKey, result);
      return result;
    },
    has: (_target, providedPropertyKey) => {
      const propertyKey = convertToCorrectPropertyType(providedPropertyKey);
      return internalApi.get([...context.path, propertyKey]).isSet;
    },
    getOwnPropertyDescriptor: (_target, providedPropertyKey) => {
      const propertyKey = convertToCorrectPropertyType(providedPropertyKey);
      const { value, isSet } = internalApi.get(context.path);
      if (!isSet || value == null || typeof (value) !== 'object') return undefined;
      return Reflect.getOwnPropertyDescriptor(value, propertyKey);
    },
    ownKeys: () => {
      const { value, isSet } = internalApi.get(context.path);
      if (!isSet || value == null || typeof (value) !== 'object') return [];
      return Reflect.ownKeys(value);
    }
  });
  proxyCache.set(proxy, context);
  return proxy;
}

function internalCreateProxyOf<T extends object>(target: T) {
  const api = createInternalApi(target);

  const { get, onGet } = createGet<T>({ proxyCache, api });
  const { isSet } = createIsSet({ proxyCache, api });
  const { raiseOnDefault, onDefault } = createOnDefault({ proxyCache });
  const { set, onSet, onAfterSet } = createSet<T>({ proxyCache, target, raiseOnDefault });

  const fullApi = {
    get,
    onGet,
    isSet,
    set,
    onSet,
    onAfterSet,
  } as unknown as FullInternalProxyApi;

  const proxyInstance = createProxy({ path: [] }, api, fullApi) as ProxyOf<T>;

  return {
    /** Root path proxy: reading any property gives the proxy for that path. `in` and `Object.keys` reflect the target (`Object.keys` throws for an array). */
    proxy: proxyInstance,
    /**
     * The value (not a copy) at a proxy or path; with no argument, the target itself. Undefined when missing, and also when the property holds null.
     * `onGet` callbacks can replace the result.
     */
    get,
    /** Whether the property at a proxy or path exists on the target, even if it holds null or undefined. Raises no callbacks. */
    isSet,
    /**
     * `set(value)` merges into the target with `Object.assign` (other properties are kept). `set(proxyOrPath, value)` writes there, creating missing parents
     * (from `onDefault`, else `{}`, or `[]` when a further parent key is a number; a numeric final key alone gives `{}`).
     * It does nothing if a parent holds null, undefined or a non-object.
     */
    set,
    /** `onGet(proxyOrPath, callback, { includeSubProperties })`: called when `get` reads that path (not on proxy property access). Returns the unsubscribe function. */
    onGet,
    /** `onSet(proxyOrPath, callback, { includeSubProperties })`: called before each `set` of that path, and can change or prevent it. Returns the unsubscribe function. */
    onSet,
    /** `onAfterSet(proxyOrPath, callback, { includeSubProperties })`: called after each unprevented `set` of that path. Returns the unsubscribe function. */
    onAfterSet,
    /**
     * `onDefault(proxyOrPath, callback, { includeSubProperties })`: called when a `set` finds the parent property at that path missing; never on reads.
     * Returns the unsubscribe function.
     */
    onDefault,
  };
}

class GetProxyOfApi<T extends object> { public get type() { return internalCreateProxyOf<T>({} as T); } }
/** What `createProxyOf` returns. */
export type ProxyOfApi<T extends object> = GetProxyOfApi<T>['type'];

/**
 * Observes `target` through paths. Writes made with `set` change `target` itself; changing `target` directly raises no callbacks.
 * Wherever a proxy or a path is accepted, only the proxy's path is used. Anything else throws a `SyntaxError`.
 */
export function createProxyOf<T extends object>(target: T): ProxyOfApi<T> {
  return internalCreateProxyOf(target);
}

