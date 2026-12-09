import { ApiError } from './ApiError';
import type { ApiErrorProps } from './ApiError';
import { Error } from './BaseError';

/** The `ApiErrorProps` that `AuthenticationError` accepts. */
interface Props extends Pick<ApiErrorProps, 'url' | 'method' | 'message' | 'body' | 'meta'> { }

/** An unauthenticated request: an `ApiError` with status 401 and title `'Authentication Error'`. */
export class AuthenticationError extends ApiError {
  /** Uses `message`, with method `'GET'`. */
  constructor(message: string);
  /** `method` defaults to `'GET'` when the key is absent. A `meta.statusCode` would override the 401. */
  constructor(props: Props);
  constructor(messageOrProps: string | Props) {
    let props = messageOrProps;
    if (typeof (props) === 'string') props = { message: props };
    super({ method: 'GET', ...props, statusCode: 401, title: 'Authentication Error' });
  }
}

Error.register(AuthenticationError);
