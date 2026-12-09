import type { ProxyApi } from './createProxyOf';
import { getProxyApiSymbol, isProxySymbol } from './privateModels';
import type { ProxyOf } from './publicModels';

function isProxy(target: unknown): boolean {
  return target != null && typeof target === 'object' && (target as any)[isProxySymbol] === true;
}

/** The API for the path a proxy stands for, or undefined if `target` is not a proxy. Each call takes a fresh snapshot of `value` and `isSet`. */
export function getProxyApiFrom<T>(target: T | ProxyOf<T>): ProxyApi<T> | undefined {
  if (!isProxy(target)) return;
  return (target as any)[getProxyApiSymbol] as ProxyApi<T>;
}