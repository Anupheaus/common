import type { AnyObject } from '../extensions';
import { Error } from './BaseError';

/** Options for `ApiError`. */
export interface ApiErrorProps {
  /** Defaults to `'API Error'`. */
  title?: string;
  /** Defaults to `'An API error has occurred.'`. */
  message?: string;
  /** Requested URL; stored in `meta.url`. */
  url?: string;
  /** HTTP method; stored in `meta.method`. */
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'OPTIONS' | 'HEAD' | 'DELETE';
  /** Body to record with the error; stored in `meta.body` and included when serialised. */
  body?: AnyObject;
  /** Stored in `meta.statusCode`; `toJSON().statusCode` stays undefined. */
  statusCode?: number;
  /** Extra metadata. Its keys override `url`, `method`, `body` and `statusCode`. */
  meta?: AnyObject;
}

/** A failed API call. `isAsync` is true. */
export class ApiError extends Error {
  /** All options are optional. */
  constructor({ message, title, url, method, body, statusCode, meta }: ApiErrorProps = {}) {
    super({ message: message ?? 'An API error has occurred.', title: title ?? 'API Error', isAsync: true, meta: { url, method, body, statusCode, ...meta } });
    // Reflect.defineProperty(this, 'statusCode', { get: () => { console.log('here'); return statusCode; }, configurable: true, enumerable: true });
  }

  /** `meta.statusCode`, or 500 when there is none. */
  public get statusCode(): number { return (this.meta ?? {}).statusCode ?? 500; }
}

Error.register(ApiError);
