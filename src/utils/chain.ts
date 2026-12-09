import { is } from '../extensions';

/**
 * Combines functions into one that calls each, in order, with the same arguments (results are not passed along). Non-functions are skipped.
 * Returns the first function's result (undefined if there are none). Promises are not awaited, a throw stops the rest and `this` is not forwarded.
 */
export function chain<TFunc extends Function>(...funcs: TFunc[]): TFunc {
  return ((...args: unknown[]) => {
    if (funcs.length == 0) { return; }
    let result = undefined;
    funcs.filter(is.function).forEach((func, index) => {
      const localResult = func(...args);
      if (index === 0) result = localResult;
    });
    return result;
  }) as unknown as TFunc;
}