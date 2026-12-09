import type { CommonProps } from './privateModels';
import type { OnGetCallback, OnGetEvent } from './publicModels';
import { pathFromArgs, pathsMatch } from './proxyUtils';
import type { Unsubscribe } from '../events';

/** Options of `onGet`. */
export interface OnGetProps {
  /** Also match every path below the given one. Default false. */
  includeSubProperties?: boolean;
}

interface Props extends CommonProps { }

export function createGet<T extends object>({ proxyCache, api }: Props) {
  const callbacks = new Set<OnGetCallback>();

  function callOnGetCallbacks(value: unknown, path: PropertyKey[]): unknown {
    const event: OnGetEvent = { value, get path() { return path; } };
    callbacks.forEach(callback => callback(event));
    return event.value;
  }

  /** Calls `callback` whenever `get` reads the proxy's path (reading properties of the proxy itself does not count). Returns the unsubscribe function. */
  function onGet<R>(proxy: R, callback: OnGetCallback<R>, props?: OnGetProps): Unsubscribe;
  /** Calls `callback` whenever `get` reads `path`. Returns the unsubscribe function. */
  function onGet<R>(path: PropertyKey[], callback: OnGetCallback<R>, props?: OnGetProps): Unsubscribe;
  function onGet(...args: unknown[]): Unsubscribe {
    if (args.length < 2) throw new SyntaxError('This onGet function requires at least 2 arguments.');
    const path = pathFromArgs(args, proxyCache);
    const providedCallback = (typeof (args[1]) === 'function' ? args[1] : undefined) as OnGetCallback | undefined;
    const { includeSubProperties = false } = (args[2] != null && typeof (args[2]) === 'object' ? args[2] : {}) as OnGetProps;
    if (providedCallback == null) throw new SyntaxError('The callback function for this onGet function was invalid.');
    const callback: OnGetCallback = event => {
      if (!pathsMatch(path, event.path, includeSubProperties)) return;
      providedCallback(event);
    };
    callbacks.add(callback);
    return () => { callbacks.delete(callback); };
  }


  /** The target itself (not a copy), after the root `onGet` callbacks. */
  function get(): T;
  /**
   * The value at the proxy's path (not a copy), or undefined if missing; a property holding null also gives undefined.
   * `onGet` callbacks can replace the result.
   */
  function get<R>(proxy: R): R | undefined;
  /**
   * The value at `path` (not a copy), or undefined if missing; a property holding null also gives undefined.
   * `onGet` callbacks can replace the result.
   */
  function get<R>(path: PropertyKey[]): R | undefined;
  function get(...args: unknown[]) {
    const path = args.length === 0 ? [] : pathFromArgs(args, proxyCache);
    return callOnGetCallbacks(api.get(path).value, path);
  }

  return {
    get,
    onGet,
  };
}