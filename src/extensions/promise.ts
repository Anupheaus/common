/* eslint-disable max-classes-per-file */
// tslint:disable:interface-name
import './object';
import type { AnyObject } from './global';
import { bind } from '../decorators';
import { is } from './is';
import { InternalError } from '../errors';

/** Settlement state of a `DeferredPromise`. */
// eslint-disable-next-line no-shadow
export enum PromiseState {
  /** Neither `resolve` nor `reject` has been called. */
  Pending,
  /** `resolve` was called (even with a promise that later rejects). */
  Fulfilled,
  /** `reject` was called. */
  Rejected,
}

/** A promise that can be settled from outside with `resolve` or `reject`. */
export class DeferredPromise<T = void> extends Promise<T> {
  /** Creates a pending promise to be settled with `resolve` or `reject`. */
  constructor();
  /** Runs `executor` immediately. Settling through the executor's own callbacks does not update `state`. */
  constructor(executor?: (resolve: (value: T | PromiseLike<T>) => void, reject: (reason?: unknown) => void) => void);
  constructor(executor?: (resolve: (value: T | PromiseLike<T>) => void, reject: (reason?: unknown) => void) => void, meta: AnyObject = {}) {
    super((resolve, reject) => {
      meta.resolve = resolve;
      meta.reject = reject;
      executor?.(resolve, reject);
    });
    this.#resolve = meta.resolve;
    this.#reject = meta.reject;
    this.#state = PromiseState.Pending;
  }

  #state: PromiseState;
  #resolve: (value?: T | PromiseLike<T>) => void;
  #reject: (reason?: unknown) => void;

  /** State as set by the `resolve` and `reject` methods. */
  public get state(): PromiseState { return this.#state; }

  /** Resolves the promise. Bound, so safe to pass as a callback. Ignored once `resolve` or `reject` has been called. */
  @bind
  public resolve(value?: T | PromiseLike<T>): void {
    if (this.#state !== PromiseState.Pending) return;
    this.#state = PromiseState.Fulfilled;
    this.#resolve(value);
  }

  /** Rejects the promise. Bound, so safe to pass as a callback. Ignored once `resolve` or `reject` has been called. */
  @bind
  public reject(reason?: unknown): void {
    if (this.#state !== PromiseState.Pending) return;
    this.#state = PromiseState.Rejected;
    this.#reject(reason);
  }

}

/** Static methods added to `Promise`. */
class PromiseConstructorExtensions {

  /** Resolves after `ms` milliseconds. */
  public async delay(ms: number): Promise<void> {
    return new Promise<void>(resolve => setTimeout(resolve, ms));
  }

  /** Creates a pending `DeferredPromise`. */
  public createDeferred<T = void>(): DeferredPromise<T> {
    return new DeferredPromise<T>();
  }

  /**
   * Waits for all to settle and returns `[values, errors]`; never rejects. String reasons are wrapped in an `Error`;
   * other non-`Error` reasons become `InternalError('Unknown error')`, losing the reason.
   */
  public async whenAllSettled<T>(promises: Promise<T>[]): Promise<[T[], Error[]]> {
    const results = await Promise.allSettled(promises);
    const success = results.filter(result => result.status === 'fulfilled').map(result => (result as PromiseFulfilledResult<T>).value);
    const failed = results.filter(result => result.status === 'rejected').map(result => {
      const reason = (result as PromiseRejectedResult).reason;
      if (is.string(reason)) return new Error(reason);
      if (reason instanceof Error) return reason;
      return new InternalError('Unknown error');
    });
    return [success, failed];
  }

}

Object.extendPrototype(Promise, PromiseConstructorExtensions.prototype);
declare global { interface PromiseConstructor extends PromiseConstructorExtensions { } }
