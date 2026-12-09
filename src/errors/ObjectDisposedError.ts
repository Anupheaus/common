import { Error } from './BaseError';

/** An operation on a disposed object. Title is `'Unexpected Error'`. */
export class ObjectDisposedError extends Error {
  /** An omitted or empty `message` becomes `'This instance has been disposed.'`. */
  public constructor(message?: string) {
    message = message || 'This instance has been disposed.';
    super({ message });
  }
}

Error.register(ObjectDisposedError);
