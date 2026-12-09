import type { AnyObject } from '../extensions';
import { Error } from './BaseError';

/** Functionality that does not exist yet. Serialised `statusCode` is 404 (there is no getter); title is `'Unexpected Error'`. */
export class NotImplementedError extends Error {
  /** `meta` is optional extra data. */
  public constructor(message: string, meta?: AnyObject) {
    super({
      statusCode: 404,
      message,
      meta,
    });
  }
}

Error.register(NotImplementedError);
