import type { CommonProps } from './privateModels';
import { pathFromArgs } from './proxyUtils';

interface Props extends CommonProps { }

export function createIsSet({ proxyCache, api }: Props) {
  /** Whether the property at the proxy's path exists on the target, even if it holds null or undefined. Raises no callbacks. */
  function isSet(proxy: unknown): boolean;
  /** Whether the property at `path` exists on the target, even if it holds null or undefined. Raises no callbacks. */
  function isSet(path: PropertyKey[]): boolean;
  function isSet(...args: unknown[]): boolean {
    const path = pathFromArgs(args, proxyCache);
    return api.get(path).isSet;
  }

  return {
    isSet,
  };
}