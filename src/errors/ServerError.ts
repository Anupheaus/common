import { ApiError } from './ApiError';
import type { ApiErrorProps } from './ApiError';
import { Error } from './BaseError';

/** The `ApiErrorProps` that `ServerError` accepts. */
interface Props extends Pick<ApiErrorProps, 'url' | 'method' | 'message' | 'body'> { }

/** A server-side failure: an `ApiError` with status 500 and title `'Server Error'`. */
export class ServerError extends ApiError {
  /** All options are optional; `message` has a default. */
  constructor({ url, method, message, body }: Props = {}) {
    super({ url, method, statusCode: 500, title: 'Server Error', message: message ?? 'A server error has occurred when making this request.', body });
  }
}

Error.register(ServerError);
