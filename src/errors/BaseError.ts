import { is } from '../extensions/is';
import type { AnyObject, ConstructorOf } from '../extensions';

const errorTypes = new Map<string, ConstructorOf<Error>>();

/** State held by an `Error`. */
interface InternalProps {
  /** An underlying cause. A non-empty string replaces `message`; an object supplies `message`, title (its `name`), `stack` and `code`, overriding those given. */
  error?: unknown;
  /** Defaults to `'Unexpected Error'`. */
  message: string;
  /** Short heading. Defaults to `'Unexpected Error'`. */
  title: string;
  /** Extra data, included when serialised. */
  meta?: AnyObject;
  /** Included by `toJSON()`; the base class has no getter for it. */
  statusCode?: number;
  /** A flag for consumers, default false; this library only stores and serialises it. */
  isAsync: boolean;
  /** Included by `toJSON()`; the base class has no getter for it. */
  code?: unknown;
}

/** Options for the base `Error`; all optional. */
interface Props extends Partial<InternalProps> { }

/**
 * Rebuilds a serialised error (`toJSON()`, as it arrives from the server) as its registered type (sc-3993).
 *
 * The typed constructors are written for the code that throws them — `new ValidationError(message, path)`,
 * `new ArgumentInvalidError(name, value)`, `new NotImplementedError(message, meta)` — so handing one the serialised
 * object made that object its message ("[object Object]", or "message.startsWith is not a function" on the screen that
 * read it). The base constructor alone knows how to read the serialised form, so it is run with the registered type as
 * `new.target`: the result is an instance of that type, with its name, prototype (getters such as an API error's
 * `statusCode`) and everything that was sent, without calling a constructor that expects something else. The typed
 * constructors add no state of their own — they only shape the props they pass up — which is what makes this safe;
 * a registered error type that does keep its own state must read it from what was sent.
 */
function rebuildAs(errorType: ConstructorOf<Error>, serialised: unknown): Error {
  return Reflect.construct(Error, [serialised], errorType) as Error;
}

// `globalThis`, not `global`: this package runs in browsers too, where `global` does not exist. Bundling
// from source hid that — a bundler shims the name — but the published build is a strict ES module, where
// `global` is simply an undefined free variable, so importing this threw on load and took the app with it.
/** Base class of the library errors. Exported as `Error`, so importing it shadows the built-in. */
export class Error extends globalThis.Error {
  /**
   * Also accepts, at runtime, a native Error (takes its message and name), an existing instance of this class (returned as is) or `toJSON()` output.
   * Serialised input (directly or as `error`) with a registered `@error` type returns an instance of that type, even from `new Error(...)`.
   * If `error` is already an instance of this class, that instance is returned and the other props are lost. May modify `props`.
   */
  constructor(props: Props) {
    super('');
    this.#props = {
      message: 'Unexpected Error',
      title: 'Unexpected Error',
      isAsync: false,
    };
    this.#hasBeenHandled = false;
    Object.setPrototypeOf(this, new.target.prototype);
    const anyProps = props as AnyObject;
    if (anyProps instanceof Error) return anyProps;
    const nativeError: unknown = props;
    if (nativeError instanceof globalThis.Error) {
      // A native Error was passed directly as props — extract its message and name
      props = { message: nativeError.message || undefined, title: nativeError.name } as Props;
    }
    if (typeof (anyProps['@error']) === 'string') {
      const errorType = errorTypes.get(anyProps['@error']);
      if (errorType && errorType !== new.target) return rebuildAs(errorType, props);
    }
    const { error } = props;
    if (error != null) {
      if (typeof error === 'string') {
        if (error.length > 0) props.message = error;
      } else if (typeof error === 'object') {
        const anyError = error as AnyObject;
        const errorTypeAsString = anyError['@error'];
        if (errorTypeAsString != null) {
          const errorType = errorTypes.get(errorTypeAsString as string);
          // Rebuild from the unwrapped error object (which carries @error/message/etc at the
          // top level) — not the { error } wrapper, which hides `message` and causes typed
          // errors to lose it (or recurse).
          if (errorType && errorType !== new.target) return rebuildAs(errorType, anyError);
        }
        if (typeof anyError.message === 'string' && anyError.message.length > 0) props.message = anyError.message;
        if (typeof anyError.name === 'string' && anyError.name.length > 0) props.title = anyError.name;
        else if (typeof (error as object).constructor?.name === 'string' && (error as object).constructor.name !== 'Object') props.title = (error as object).constructor.name;
        if (typeof anyError.stack === 'string') this.stack = anyError.stack;
        if (anyError.code != null) props.code = anyError.code;
      }
    }
    this.name = new.target.name;
    this.#props = {
      message: 'Unexpected Error',
      title: 'Unexpected Error',
      isAsync: false,
      ...props
    };
    Reflect.defineProperty(this, 'message', { get: () => this.#props.message, configurable: true, enumerable: true });
    this.#hasBeenHandled = false;
    if (error instanceof Error) return error;
  }

  /**
   * Registers a subclass by class name so serialised errors can be rebuilt as it; a later class with the same name replaces it.
   * Rebuilding does not run the subclass constructor, so state it sets there is not restored.
   */
  public static register<T extends ConstructorOf<Error>>(errorType: T): void {
    errorTypes.set(errorType.name, errorType);
  }

  /** Whether `value` is a plain object with an `@error` key, i.e. serialised error output. A live instance is not. */
  public static isErrorObject(value: unknown): value is ReturnType<InstanceType<typeof Error>['toJSON']> {
    return is.plainObject(value) && Reflect.has(value, '@error');
  }

  /** Read-only at runtime: defined as a getter with no setter. */
  declare message: string;
  /** The name of the constructed class; used as the `@error` type when serialised. */
  declare name: string;
  /** Message, title and other data. */
  #props: InternalProps;
  /** Set by `markAsHandled`. */
  #hasBeenHandled: boolean;

  /** Short heading for the error. */
  public get title() { return this.#props.title; }
  /** Whether `markAsHandled` has been called. Not restored when an error is rebuilt from serialised form. */
  public get hasBeenHandled() { return this.#hasBeenHandled; }
  /** Extra data, or undefined. */
  public get meta() { return this.#props.meta; }
  /** A flag for consumers; true for `ApiError` and its subclasses. */
  public get isAsync() { return this.#props.isAsync; }

  /** Sets `hasBeenHandled`. This library does not itself skip handled errors. */
  public markAsHandled(): void {
    this.#hasBeenHandled = true;
  }

  /** Plain serialisable form, tagged with `@error`. Omits `stack` and the underlying `error`. */
  public toJSON() {
    return {
      '@error': this.name,
      name: this.name,
      title: this.#props.title,
      message: this.#props.message,
      hasBeenHandled: this.#hasBeenHandled,
      isAsync: this.#props.isAsync,
      meta: this.#props.meta,
      statusCode: this.#props.statusCode,
      code: this.#props.code,
    };
  }

}
