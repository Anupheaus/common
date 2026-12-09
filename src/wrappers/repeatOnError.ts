import { is } from '../extensions/is';

/** Callbacks accepted by every `repeatOnError` configuration. */
interface ICommonConfig<T> {
  /** Called with the last error once retrying stops; its return value becomes the result. Without it the error is thrown. */
  onFailure?(error: Error): T;
  /**
   * Called after a synchronous success with the result and attempt number; a value other than undefined replaces the result. Its errors are swallowed.
   * Never called when the delegate returns a promise.
   */
  onSuccess?(result: T, attempts: number): T | void;
}

/** Configuration that limits the number of attempts. */
interface IConfigMaxAttempts {
  /** Total number of attempts, including the first. 0 means no limit. */
  maxAttempts: number;
  /** Called after each failed attempt (numbered from 1), including the last. Return false to stop retrying. */
  onAttempt?(attempt: number, error: Error): boolean | void;
}

/** Configuration where `onAttempt` alone decides when to stop. */
interface IConfigOnAttempt {
  /** Called after each failed attempt (numbered from 1). Return false to stop; otherwise retries continue without limit. */
  onAttempt(attempt: number, error: Error): boolean | void;
}

/** Configuration for `repeatOnError`. */
type IConfig<T> = ICommonConfig<T> & (IConfigMaxAttempts | IConfigOnAttempt);

/**
 * Runs `delegate`, running it again immediately (no delay) each time it throws or its promise rejects, as limited by `config`.
 * Returns the delegate's result (a promise if it returned one), or the result of `onFailure`.
 */
export function repeatOnError<T>(delegate: () => T, config: IConfig<T>): T {
  const { onSuccess, onAttempt, onFailure, maxAttempts }: ICommonConfig<T> & IConfigMaxAttempts & IConfigOnAttempt = {
    onSuccess: () => void 0,
    onAttempt: () => true,
    maxAttempts: 0,
    ...config,
  };
  let attempt = 1;

  const handleError = (error: Error): T => {
    if (onAttempt(attempt, error) !== false && (maxAttempts === 0 || attempt < maxAttempts)) {
      attempt++;
      // eslint-disable-next-line @typescript-eslint/no-use-before-define
      return attemptToExecuteDelegate();
    } else if (onFailure) {
      return onFailure(error);
    } else {
      throw error;
    }
  };

  const attemptToExecuteDelegate = (): T => {
    try {
      let result = delegate();
      if (is.promise(result)) { return result.catch(handleError) as unknown as T; }
      let successResult: T | void | undefined;
      try { successResult = onSuccess(result, attempt); } catch (e) { /* ignore */ }
      if (successResult !== undefined) { result = successResult as T; }
      return result;
    } catch (error) {
      return handleError(error as Error);
    }
  };

  return attemptToExecuteDelegate();
}