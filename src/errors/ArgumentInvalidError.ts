import { Error } from './BaseError';

/** A function received an invalid argument. Title is `'Unexpected Error'`. */
export class ArgumentInvalidError extends Error {
  /** The message names `argumentName`; `value` is stored in `meta.value` and included when serialised. */
  public constructor(argumentName: string, value?: unknown) {
    super({ message: `The argument '${argumentName}' was invalid.`, meta: { value } });
  }
}

Error.register(ArgumentInvalidError);
