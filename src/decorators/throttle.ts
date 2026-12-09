import '../extensions/math';

/** Options for `@throttle`. */
interface Props {
  /** How long a result is cached, in ms, from the call that produced it. */
  timeout: number;
  /** When true, one cached result is returned whatever the arguments. Default false (cached per hash of the argument values). */
  ignoreArguments?: boolean;
}

/**
 * Method decorator that caches the method's result per argument values for `timeout` ms; calls in that time return it without running the method.
 * The cache is shared by all instances of the class, so one instance can receive another's result. Promises are cached even if they reject.
 * The decorated method cannot be reassigned and is not enumerable.
 */
export function throttle(timeout: number): MethodDecorator;
/**
 * Method decorator that caches the method's result for `props.timeout` ms, per argument values unless `props.ignoreArguments` is set.
 * The cache is shared by all instances of the class, so one instance can receive another's result. Promises are cached even if they reject.
 * The decorated method cannot be reassigned and is not enumerable.
 */
export function throttle(props: Props): MethodDecorator;
export function throttle(propsOrTimeout: number | Props): MethodDecorator {
  const {
    timeout,
    ignoreArguments = false,
  }: Props = typeof (propsOrTimeout) === 'number' ? { timeout: propsOrTimeout } : propsOrTimeout;
  const defaultKey = Math.uniqueId();
  return (_target: object, propertyKey: PropertyKey, descriptor: PropertyDescriptor): PropertyDescriptor => {
    if (!propertyKey) throw new Error('@throttle decorator can only be applied to methods not a class');
    if (!descriptor) throw new Error('@throttle decorator can only be applied to methods not a variable');
    if (!descriptor.value) { return descriptor; }
    const fn = descriptor.value;
    const values = new Map<string, unknown>();

    return {
      value: function (...args: unknown[]) {
        const key = ignoreArguments === true ? defaultKey : Object.hash({ args });
        if (values.has(key)) return values.get(key);
        const value = fn.apply(this, args);
        values.set(key, value);
        setTimeout(() => {
          values.delete(key);
        }, timeout);
        return value;
      },
      configurable: true,
      enumerable: false,
      writable: false,
    };
  };
}

