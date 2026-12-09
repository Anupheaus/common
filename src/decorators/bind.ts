const isPrototype = (target: object) => Object.getOwnPropertyNames(target).includes('constructor');

function defineGetterOn(target: object, key: PropertyKey, func: Function): void {
  if (Reflect.getOwnPropertyDescriptor(target, key)?.get != null) { return; }
  Reflect.defineProperty(target, key, {
    get() {
      return isPrototype(this) ? func : func.bind(this);
    },
    configurable: true,
    enumerable: true,
  });
}

/**
 * Method decorator that binds the method to the instance it is read from, so it can be passed as a callback.
 * Each read returns a new bound function (`obj.method !== obj.method`), so keep a reference if you need to unsubscribe it later.
 * The method can be reassigned once per instance (the new function is bound too); assigning a second time throws a TypeError.
 * Throws if applied to a class or a field. Accessors are left unchanged.
 */
export function bind(_target: object, key: PropertyKey, descriptor: PropertyDescriptor): PropertyDescriptor {
  if (!key) throw new Error('@bind decorator can only be applied to methods not a class');
  if (!descriptor) throw new Error('@bind decorator can only be applied to methods not a variable');
  if (!descriptor.value) { return descriptor; }
  const fn = descriptor.value;
  return {
    get() {
      if (isPrototype(this)) {
        defineGetterOn(this, key, fn);
        return fn;
      } else {
        return fn.bind(this);
      }
    },
    set(value) {
      defineGetterOn(this, key, value);
    },
    configurable: true,
    enumerable: true,
  };
}

