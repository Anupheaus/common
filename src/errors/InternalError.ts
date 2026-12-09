import type { AnyObject, ErrorLike } from '../extensions';
import { is } from '../extensions/is';
import { Error } from './BaseError';

/** Options for `InternalError`. */
interface Props {
  /** The message, unless `error` supplies one. */
  message: string;
  /** Extra data, included when serialised. */
  meta?: AnyObject;
  /** Underlying cause; see the base `Error`. Its message and name replace this error's message and title. */
  error?: ErrorLike | string | unknown;
}

/** An unexpected internal failure, with title `'Internal Error'` and serialised `statusCode` 500 (there is no `statusCode` getter). */
export class InternalError extends Error {
  /** Creates the error with a message. */
  public constructor(message: string);
  /** Creates the error from props. If `error` is a library error or a serialised registered one, that type is returned instead of an `InternalError`. */
  public constructor(props: Props);
  /** Spreads `error` as the props, copying only its own enumerable properties: a native Error loses its message. Prefer `(message, { error })`. */
  public constructor(error: ErrorLike);
  /** Creates the error with a message and a cause or meta. A cause's own message replaces `message`, and a library error as cause is returned itself. */
  public constructor(message: string, props: Omit<Props, 'message'>);
  public constructor(messageOrProps: string | Props, otherProps?: Omit<Props, 'message'>) {
    const props = is.string(messageOrProps) ? { ...otherProps, message: messageOrProps } : messageOrProps;
    super({
      title: 'Internal Error',
      statusCode: 500,
      ...props,
    });
  }
}

Error.register(InternalError);
