import type { AnyFunction } from '../extensions';

/** Creates a minimal synchronous pub/sub: `subscribe` registers callbacks and `invoke` calls them. */
export function createSubscriber<TFunc extends AnyFunction>() {
  const callbacks = new Set<TFunc>();

  const subscribe = (callback: TFunc): () => void => {
    callbacks.add(callback);
    return () => {
      callbacks.delete(callback);
    };
  };

  const invoke = (...args: Parameters<TFunc>): ReturnType<TFunc>[] => {
    const results: ReturnType<TFunc>[] = [];
    callbacks.forEach(callback => {
      if (!callbacks.has(callback)) return;
      results.push(callback(...args));
    });
    return results;
  };

  return {
    /** Registers `callback` and returns a function that removes it. The same function is only registered once, however often it is subscribed. */
    subscribe,
    /**
     * Calls the callbacks in subscription order and returns their results (promises are not awaited). A throw stops the rest.
     * Callbacks subscribed during the call are also called.
     */
    invoke,
  };
}