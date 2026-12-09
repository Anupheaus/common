import { bind } from '../decorators';
import type { CancellationCallback } from './models';

/** A one-way cancel flag with callbacks. Create with `CancellationToken.create()`. Its methods are bound, so they can be passed around. */
export class CancellationToken {
  private constructor() {
    this._isCancelled = false;
    this._callbacks = [];
    this._reason = undefined;
    this._isDisposed = false;
  }

  //#region Static

  /** Returns a new token that is not cancelled. */
  public static create(): CancellationToken {
    return new CancellationToken();
  }

  //#endregion

  //#region Variables

  private _isCancelled: boolean;
  private _reason: string | undefined;
  private _callbacks: CancellationCallback[];
  private _isDisposed: boolean;

  //#endregion

  //#region Properties

  /** True once `cancel` has taken effect. Stays true after `dispose`. */
  public get isCancelled() { return this._isCancelled; }

  /** Undefined until cancelled, then the reason given to `cancel`, or an empty string if none was. */
  public get reason() { return this._reason; }

  //#endregion

  //#region Methods

  /** Cancels with an empty reason, calling the registered callbacks synchronously. Does nothing if already cancelled or disposed. */
  public cancel(): void;
  /**
   * Cancels with `reason`, calling the registered callbacks synchronously in registration order. Does nothing if already cancelled or disposed.
   * If a callback throws, the error propagates and the remaining callbacks are never called.
   */
  public cancel(reason: string): void;
  /** Implementation of the overloads above. */
  @bind
  public cancel(reason?: string): void {
    if (this._isDisposed || this._isCancelled) { return; }
    this._isCancelled = true;
    this._reason = reason ?? '';
    this.callAllCallbacks();
  }

  /**
   * Calls `callback` with the reason when the token is cancelled, or immediately if it already is. There is no way to unregister it.
   * Returns true if the token is already cancelled. On a disposed token the callback is ignored and false is returned, even if it was cancelled.
   */
  @bind
  public onCancelled(callback: CancellationCallback): boolean {
    if (this._isDisposed) { return false; }
    if (this._isCancelled && this._reason != null) {
      callback(this._reason);
    } else {
      this._callbacks.push(callback);
    }
    return this._isCancelled;
  }

  /** Drops the registered callbacks without calling them; later `cancel` and `onCancelled` calls do nothing. */
  @bind
  public dispose(): void {
    this._isDisposed = true;
    this._callbacks.length = 0;
  }

  private callAllCallbacks(): void {
    const reason = this._reason;
    if (reason == null) return;
    this._callbacks.forEach(callback => callback(reason));
    this._callbacks.length = 0;
  }

  //#endregion

}
