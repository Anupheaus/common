import { Error } from './BaseError';

/** Data that failed validation. Title is `'Unexpected Error'`. */
export class ValidationError extends Error {
  /** `path` identifies the failing field and is stored in `meta.path`. */
  public constructor(message: string, path: string) {
    super({
      message,
      meta: {
        path,
      },
    });
  }
}

Error.register(ValidationError);
