/* eslint-disable @typescript-eslint/no-explicit-any */
import { ObjectDisposedError } from '../errors/ObjectDisposedError';
import type { AnyFunction, PromiseMaybe } from '../extensions/global';

const HandlerRemoved = Symbol('handlerRemoved');
const EventType = Symbol('eventType');
const EventProps = Symbol('eventProps');
const PrevEventArgs = Symbol('prevEventArgs');

/** Removes the subscription it was returned for. Safe to call more than once, or after the event is disposed. */
export type Unsubscribe = () => void;

// type AnonymousEvent = (...args: any[]) => any;

interface EventData {
  handlers: Set<Handler>;
  isEnabled: boolean;
}

const eventData = new WeakMap<EventDelegate, EventData>();

/** Options for a single subscription. */
export interface EventDelegateProps {
  /** Handlers run in ascending order of this value. Defaults to 0. */
  orderIndex?: number;
}

/** Options for `Event.create` that apply to every mode. */
export interface CommonEventCreateProps {
  /**
   * When true, each new subscriber is called at subscribe time with the arguments of every earlier raise (not only the last).
   * All argument sets are kept until the event is disposed, so memory grows with each raise. Raises made while disabled are not recorded.
   * Replayed calls ignore the handler's return value and, in passthrough mode, get no previous value. Default false.
   */
  raisePreviousEventsOnNewSubscribers?: boolean;
}

/** Options for a passthrough event, whose raise returns a single value. */
export interface SingleResultEventCreateProps extends CommonEventCreateProps {
  /**
   * Handlers run one at a time; each gets the raise arguments plus the previous handler's result as an extra last argument. The last result is returned.
   * A rejected promise does not reject the raise: the rejection reason is passed on as the previous result (or returned, if from the last handler).
   */
  mode: 'passthrough';
}

/** Options for an event whose raise returns an array of handler results. */
export interface ArrayResultEventCreateProps extends CommonEventCreateProps {
  /**
   * `concurrent` (default) calls every handler at once; if any returns a promise the raise returns `Promise.all` of the results, so one rejection rejects it.
   * `in-turn` waits for each handler before calling the next; a rejection does not reject the raise, its reason takes that handler's place in the results.
   * In `in-turn`, a handler that throws synchronously after an earlier async one leaves the returned promise pending for ever.
   */
  mode?: 'concurrent' | 'in-turn';
}

/** Options accepted by `Event.create`. */
export type EventCreateProps = SingleResultEventCreateProps | ArrayResultEventCreateProps;

interface CommonEventDelegate {
  [EventProps]: EventCreateProps;
  [PrevEventArgs]: Set<unknown[]>;
}

/* eslint-disable max-len */
/** The subscribe function of a `concurrent` or `in-turn` event. Call it to subscribe; use `Event.raise` to raise the event. */
export type ArrayResultEventDelegate<FuncType extends AnyFunction = AnyFunction> = ((delegate: FuncType, props?: EventDelegateProps) => Unsubscribe) & { [EventType]: 'array'; } & CommonEventDelegate;
/** The subscribe function of a `passthrough` event. Call it to subscribe; use `Event.raise` to raise the event. */
export type SingleResultEventDelegate<FuncType extends AnyFunction = AnyFunction> = ((delegate: FuncType, props?: EventDelegateProps) => Unsubscribe) & { [EventType]: 'single'; } & CommonEventDelegate;
/** The subscribe function of any event, as returned by `Event.create`. Throws `ObjectDisposedError` if called after the event is disposed. */
export type EventDelegate<FuncType extends AnyFunction = AnyFunction> = ArrayResultEventDelegate<FuncType> | SingleResultEventDelegate<FuncType>;

type MakeArrayResultEventDelegate<FuncType extends AnyFunction = AnyFunction> = FuncType extends ArrayResultEventDelegate<infer A> ? ArrayResultEventDelegate<A> : ArrayResultEventDelegate<FuncType>;
type MakeSingleResultEventDelegate<FuncType extends AnyFunction = AnyFunction> = FuncType extends SingleResultEventDelegate<infer A> ? SingleResultEventDelegate<A> : SingleResultEventDelegate<FuncType>;
/* eslint-enable max-len */

type GetArgsFromEvent<EventType> = EventType extends EventDelegate<(...args: infer A) => any> ? A : never;
type GetReturnValueFromEvent<EventType> =
  EventType extends ArrayResultEventDelegate<(...args: any[]) => infer A> ? (A extends Promise<infer B> ? Promise<B[]> : A[])
  : EventType extends SingleResultEventDelegate<(...args: any[]) => infer A> ? (A extends Promise<infer B> ? Promise<B> : A)
  : never;

interface Handler<T extends AnyFunction = AnyFunction> extends EventDelegateProps {
  handler: T;
}

function processHandlersConcurrently(handlers: Handler[], args: unknown[], hasHandler: (handler: Handler) => boolean): PromiseMaybe<unknown[]> {
  let promiseReturned = false;
  const results = handlers.map(item => {
    if (!hasHandler(item)) return HandlerRemoved;
    const result = item.handler(...args);
    if (result instanceof Promise) { promiseReturned = true; }
    return result;
  }).filter(item => item !== HandlerRemoved);
  return promiseReturned ? Promise.all(results) : results;
}

function processHandlersInTurn(handlers: Handler[], args: unknown[], hasHandler: (handler: Handler) => boolean) {
  const results: unknown[] = [];
  let promiseReturned = false;
  const promise = Promise.createDeferred<unknown[]>();

  const processHandlers = (remainingHandlers: Handler[]) => {
    const currentHandler = remainingHandlers.shift();
    if (currentHandler == null) { promise.resolve(results); return; }
    if (!hasHandler(currentHandler)) { processHandlers(remainingHandlers); return; }
    const result = currentHandler.handler(...args);
    if (result instanceof Promise) {
      promiseReturned = true;
      result.then(promiseResult => {
        results.push(promiseResult);
        processHandlers(remainingHandlers);
      }, error => {
        results.push(error);
        processHandlers(remainingHandlers);
      });
    } else {
      results.push(result);
      processHandlers(remainingHandlers);
    }
  };

  processHandlers(handlers.slice());
  if (promiseReturned) return promise;
  return results;
}

function processHandlersWithPassthrough(handlers: Handler[], args: unknown[], hasHandler: (handler: Handler) => boolean) {
  const processHandlers = (remainingHandlers: Handler[], passthroughValue?: unknown): unknown => {
    const currentHandler = remainingHandlers.shift();
    if (currentHandler == null) { return passthroughValue; }
    if (!hasHandler(currentHandler)) return processHandlers(remainingHandlers, passthroughValue);
    const result = currentHandler.handler(...args, passthroughValue);
    if (result instanceof Promise) {
      return result.then(promiseResult => processHandlers(remainingHandlers, promiseResult), error => processHandlers(remainingHandlers, error));
    } else {
      return processHandlers(remainingHandlers, result);
    }
  };
  return processHandlers(handlers.slice());
}

function applyPrevEventsToHandler<FuncType extends AnyFunction>(event: EventDelegate<FuncType>, handler: Handler<FuncType>): void {
  event[PrevEventArgs].forEach(args => handler.handler(...args));
}

/** Creates a `concurrent` event and returns its subscribe function. Pass that function to `Event.raise` to call the subscribers. */
function create<FuncType extends AnyFunction>(): MakeArrayResultEventDelegate<FuncType>;
/** Exists only to help editor completion of the options; it cannot be satisfied (`ugh: never`). */
// dummy overload for intellisense only
// eslint-disable-next-line max-len
function create<F extends AnyFunction>(props: (ArrayResultEventCreateProps | SingleResultEventCreateProps) & { ugh: never; }): MakeArrayResultEventDelegate<F> | MakeSingleResultEventDelegate<F>;
/** Creates a `concurrent` (default) or `in-turn` event and returns its subscribe function; raising it returns an array of the handler results. */
function create<FuncType extends AnyFunction>(props: ArrayResultEventCreateProps): MakeArrayResultEventDelegate<FuncType>;
/** Creates a `passthrough` event and returns its subscribe function; raising it returns the last handler's result. */
function create<FuncType extends AnyFunction>(props: SingleResultEventCreateProps): MakeSingleResultEventDelegate<FuncType>;
function create<FuncType extends AnyFunction>(props: EventCreateProps = {}): EventDelegate<FuncType> {
  const handlers = new Set<Handler<FuncType>>();
  const event = ((delegate: FuncType, eventProps: EventDelegateProps = {}) => {
    if (!eventData.has(event as EventDelegate)) throw new ObjectDisposedError('Unable to subscribe to an event after it has been disposed.');
    const handler = { handler: delegate, ...eventProps };
    handlers.add(handler);
    if (props.raisePreviousEventsOnNewSubscribers === true) applyPrevEventsToHandler(event, handler);
    return () => { handlers.delete(handler); };
  }) as EventDelegate<FuncType>;
  event[EventType] = props?.mode === 'passthrough' ? 'single' : 'array';
  event[EventProps] = props;
  if (props.raisePreviousEventsOnNewSubscribers === true) event[PrevEventArgs] = new Set<unknown[]>();
  eventData.set(event as EventDelegate, { handlers, isEnabled: true });
  return event;
}

/**
 * Calls the current subscribers with `args`, in `orderIndex` then subscription order, and returns their results as set by the event's mode.
 * Handlers added during the raise wait for the next one; handlers removed before their turn are skipped. A synchronous throw usually propagates and stops the rest.
 * Returns a promise only if a handler returned one. A disabled event calls nothing and returns `[]`, even in passthrough mode.
 * A passthrough event with no subscribers returns undefined. Throws `ObjectDisposedError` if the event is disposed.
 */
function raise<EventType extends EventDelegate>(event: EventType, ...args: GetArgsFromEvent<EventType>): GetReturnValueFromEvent<EventType> {
  const data = eventData.get(event);
  if (!data) throw new ObjectDisposedError('Unable to invoke event after it has been disposed.');
  const { handlers, isEnabled } = data;
  if (!isEnabled) return [] as unknown as GetReturnValueFromEvent<EventType>;
  const handlersInOrder = Array.from(handlers.values()).orderBy(({ orderIndex }) => orderIndex ?? 0);
  const { mode: processingMode = 'concurrent' } = event[EventProps];
  const processingMethod = (() => {
    if (processingMode === 'passthrough') return processHandlersWithPassthrough;
    if (processingMode === 'in-turn') return processHandlersInTurn;
    return processHandlersConcurrently;
  })();
  if (event[PrevEventArgs]) event[PrevEventArgs].add(args);
  return processingMethod(handlersInOrder, args, handler => handlers.has(handler)) as GetReturnValueFromEvent<EventType>;
}

/** Typed pub/sub. `create` returns the subscribe function of a new event, which the other methods take to identify it. */
export const Event = {
  /** Creates an event and returns its subscribe function. The mode defaults to `concurrent`; `passthrough` returns a single result rather than an array. */
  create,
  /** Calls the event's subscribers with the given arguments and returns their results as set by its mode. A disabled event calls nothing and returns `[]`. */
  raise,
  /** Lets a disabled event call its subscribers again. Throws `ObjectDisposedError` if the event is disposed. */
  enable<EventType extends EventDelegate>(event: EventType): void {
    const data = eventData.get(event);
    if (!data) throw new ObjectDisposedError('Unable to enable an event after it has been disposed.');
    data.isEnabled = true;
  },
  /** Makes later raises do nothing (they are not queued or recorded) until re-enabled. Throws `ObjectDisposedError` if the event is disposed. */
  disable<EventType extends EventDelegate>(event: EventType): void {
    const data = eventData.get(event);
    if (!data) throw new ObjectDisposedError('Unable to disable an event after it has been disposed.');
    data.isEnabled = false;
  },
  /** Enables or disables the event. Throws `ObjectDisposedError` if the event is disposed. */
  setEnabled<EventType extends EventDelegate>(event: EventType, isEnabled: boolean): void {
    const data = eventData.get(event);
    if (!data) throw new ObjectDisposedError('Unable to change the state of an event after it has been disposed.');
    data.isEnabled = isEnabled;
  },
  /** Returns the number of current subscriptions. Throws `ObjectDisposedError` if the event is disposed. */
  getSubscriptionCountFor<EventType extends EventDelegate>(event: EventType): number {
    const data = eventData.get(event);
    if (!data) throw new ObjectDisposedError('Unable to count the subscriptions of an event after it has been disposed.');
    return data.handlers.size;
  },
  /** Returns whether the event is enabled. Throws `ObjectDisposedError` if the event is disposed. */
  isEnabled<EventType extends EventDelegate>(event: EventType): boolean {
    const data = eventData.get(event);
    if (!data) throw new ObjectDisposedError('Unable to determine the state of an event after it has been disposed.');
    return data.isEnabled;
  },
  /**
   * Disposes the events: later subscribing, raising or querying them throws. Their existing unsubscribe functions stay safe to call.
   * Disposes every event given, then throws `ObjectDisposedError` if any was already disposed.
   */
  dispose<EventType extends EventDelegate>(...events: EventType[]): void {
    let throwError = false;
    events.forEach(event => {
      if (!eventData.has(event)) { throwError = true; return; }
      eventData.delete(event);
    });
    if (throwError) throw new ObjectDisposedError('Unable to dispose of event as it has already been disposed.');
  },
};
