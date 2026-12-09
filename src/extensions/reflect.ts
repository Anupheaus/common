import { InternalError } from '../errors/InternalError';
import { is } from './is';
import './object';
import type { AnyObject } from './global';
import { DateTime } from 'luxon';

/** Kind of access tested by `Reflect.checkPropertyAccess`. */
export enum PropertyAccess {
  /** Readable (see `checkPropertyAccess` for how this is judged). */
  CanRead,
  /** Writable: has a setter or is a writable value. */
  CanWrite,
}

declare global {

  namespace Reflect {

    /** Internal to the path helpers: what to do when part of a property path is missing. */
    interface IEndOfPathAction {
      /** Value to create at the missing step, if not nullish. */
      value: unknown;
      /** Whether to carry on down the path after creating the value. */
      shouldContinue: boolean;
    }

    /** Description of a value's type. Nothing in this library creates or returns it. */
    export interface TypeOf<T = object> {
      /** Name of the type. */
      type: string;
      /** Whether the value is an array. */
      isArray: boolean;
      /** Whether the value is an object. */
      isObject: boolean;
      /** Whether the value is a prototype. */
      isPrototype: boolean;
      /** Whether the value is a class instance. */
      isInstance: boolean;
      /** Whether the value is null. */
      isNull: boolean;
      /** Whether the value is undefined. */
      isUndefined: boolean;
      /** Whether the value is null or undefined. */
      isNullOrUndefined: boolean;
      /** Whether the value is a boolean. */
      isBoolean: boolean;
      /** Whether the value is a number. */
      isNumber: boolean;
      /** Whether the value is a string. */
      isString: boolean;
      /** Whether the value is a primitive. */
      isPrimitive: boolean;
      /** Whether the value is a function. */
      isFunction: boolean;
      /** Whether the value is a `Date`. */
      isDate: boolean;
      /** The value described. */
      value: T;
    }

    /** A property visited by `Reflect.walk`. */
    export interface WalkerProperty<T = unknown> {
      /** Property name. Not updated by `rename`. */
      name: string;
      /** Names (and array indexes) from the walked root to this property. */
      path: (string | number)[];
      /** The `WalkerProperty` of the containing property (not the containing object); undefined at the root. */
      parent: object | undefined;
      /** The property descriptor as it was when visited. */
      descriptor: PropertyDescriptor;
      /** Position of the property within its object. */
      propertyIndex: number;
      /** Calls the getter, or returns the value captured when visited, so it does not reflect a later `set`. */
      get(): T;
      /** Writes the property if it is writable or has a setter; otherwise does nothing. */
      set(value: T): void;
      /** Moves the property to `newName` on the same object, keeping its descriptor. */
      rename(newName: string): void;
    }

    /** Whether `source` (class or instance) is, or inherits from, `derivesFrom`. Deriving from `Object` returns false. */
    function isOrDerivesFrom(source: unknown, derivesFrom: unknown): boolean;

    /** Class name of an instance or class. Throws for plain objects and primitives; a prototype object gives `undefined`. */
    function className(instance: unknown): string;

    /** Nearest descriptor of `memberKey` on `target` or its prototype chain (excluding `Object.prototype`); `undefined` if none, despite the type. */
    function getDefinition(target: unknown, memberKey: PropertyKey): PropertyDescriptor;

    /** Every descriptor of `memberName` along the prototype chain (excluding `Object.prototype`), nearest first. */
    function getAllDefinitionsForMember(target: unknown, memberName: string): PropertyDescriptor[];

    /**
     * Descriptors of all string-keyed members along the chain, nearest winning. For a class or instance this starts at the prototype, so instance fields are omitted;
     * for a plain object it includes its own properties. Names found on `Object.prototype` (`constructor`, `toString`, ...) are always omitted.
     */
    function getAllDefinitions(target: unknown): PropertyDescriptorMap;

    /** Reads a dot-separated path; `undefined` if any part is missing. */
    function getProperty<T>(target: unknown, propertyName: string): T;
    /** Reads a dot-separated path. `defaultValue` is returned only when an intermediate part is missing; a missing last property still gives `undefined`. */
    function getProperty<T>(target: unknown, propertyName: string, defaultValue: T): T;
    /** As above; with `addIfNotExists`, creates the missing path and stores `defaultValue` (as non-enumerable properties) and returns it. */
    function getProperty<T>(target: unknown, propertyName: string, defaultValue: T, addIfNotExists: boolean): T;

    /**
     * Writes a dot-separated path, creating missing parts. Properties it creates are NON-ENUMERABLE (absent from `Object.keys` and JSON).
     * Throws if the property is read-only or an intermediate value is null.
     */
    function setProperty<T>(target: unknown, propertyName: string, value: T): void;

    /**
     * Tests a dot-separated property. Both kinds are true for a writable value, so a read-only value reports `CanRead` false. False if the property is missing;
     * throws if an intermediate part is missing.
     */
    function checkPropertyAccess(target: unknown, propertyName: string, access: PropertyAccess): boolean;

    /**
     * The prototype chain, nearest first, excluding `Object.prototype`: from a class's prototype, an instance's prototype, or a plain object itself.
     * Empty for arrays, non-class functions and primitives.
     */
    function getAllPrototypesOf(target: unknown): Object[];

    /**
     * Redefines every method (own and inherited) as a self-binding getter on the CLASS prototype, so it affects all instances of that class.
     * Throws if `target` is not a class or instance.
     */
    function bindAllMethodsOn(target: unknown): void;

    /**
     * Calls the method at the dot-separated `name` and returns its result. Intermediate parts that are not objects are skipped rather than failing.
     * Throws if no function is found.
     */
    function invoke(target: unknown, name: string, ...args: unknown[]): unknown;
    /** Calls every implementation of method `name` along the prototype chain (nearest first) on `target`, and returns their results. */
    function invokeAll(target: unknown, name: string, ...args: unknown[]): unknown[];

    /** Calls every getter named `propertyName` along the prototype chain and deep-merges the results, derived classes taking priority. `{}` if none. */
    function getAndCombineAll<T extends {}>(target: unknown, propertyName: string): T;

    /**
     * Parameter names parsed from the function's source. Only reliable for `function`s and methods with simple parameters:
     * arrow functions, destructuring and complex default values give wrong results.
     */
    function parameterNames(func: Function): string[];

    /** @deprecated Please use is.deepEqual */
    function areDeepEqual(source: unknown, target: unknown): boolean;

    /** @deprecated Please use is.shallowEqual */
    function areShallowEqual(source: unknown, target: unknown): boolean;

    /**
     * Replaces `target[method.name]` with a call to `delegate`. Despite the types, `delegate` receives `(originalFunc, ...args)`, so its second parameter is
     * the first argument rather than an array, and `wrapMethod` itself returns nothing.
     */
    function wrapMethod<T extends Function, R>(target: object, method: T, delegate: (originalFunc: T, args: unknown[]) => R): R;

    /** Distinct hashes of each prototype in the chain. They are strings, despite the declared `number[]`. */
    function hashesOf(target: unknown): number[];

    /**
     * Visits each property depth-first, descending into plain objects and arrays (not arrays directly inside arrays). Return `false` to skip a property's children.
     * A class instance's own fields are not visited, and `Date` and `DateTime` values are not entered.
     */
    function walk(target: object, onProperty: (property: Reflect.WalkerProperty) => void | false): void;

    /** Reads a path such as `a.b[0].c`. Only descends through plain objects and arrays; `wasFound` is false otherwise or if a part is missing. */
    function getByPath<T = unknown>(target: object, propertyKey: string): { wasFound: boolean; value: T; };
    /** Writes a path such as `a.b[0].c`, creating missing objects and arrays. Consecutive indexes (`a[0][1]`) are not handled correctly. */
    function setByPath<T = unknown>(target: object, propertyKey: string, value: T): boolean;
    /** As above; with `createPathIfNotExists` false, returns false if an intermediate part is missing (a missing last property is still set). */
    function setByPath<T = unknown>(target: object, propertyKey: string, value: T, createPathIfNotExists: boolean): boolean;

  }
}

function navigateToProperty(target: AnyObject, propertyName: string,
  endOfPathAction: (target: object, propertyName: string) => Reflect.IEndOfPathAction = () => ({ value: null, shouldContinue: false })): [AnyObject | undefined, string] {
  const propertyNames = propertyName.split('.');
  let currentProperty = propertyNames.shift();
  let currentTarget = target;
  while (propertyNames.length > 0 && currentProperty) {
    const value = currentTarget[currentProperty];
    if (value === undefined) {
      const result = endOfPathAction(currentTarget, currentProperty);
      if (result.value != null) {
        Reflect.defineProperty(currentTarget, currentProperty, { value: result.value, enumerable: false, writable: true, configurable: true });
        if (!result.shouldContinue) { break; }
      }
    }
    currentTarget = currentTarget[currentProperty] as never;
    currentProperty = propertyNames.shift();
    if (currentTarget == null) { break; }
  }
  if (currentTarget == null || propertyNames.length > 0) { return [undefined, '']; }
  return [currentTarget, currentProperty ?? ''];
}

Object.addMethods(Reflect, [

  function isOrDerivesFrom(source: unknown, derivesFrom: unknown): boolean {
    let sourcePrototype = typeof (source) === 'function' ? source.prototype : source;
    if (sourcePrototype == null) { return false; }
    const derivesFromPrototype = typeof (derivesFrom) === 'function' ? derivesFrom.prototype : derivesFrom;
    do {
      if (sourcePrototype === derivesFromPrototype) { return true; }
      sourcePrototype = Object.getPrototypeOf(sourcePrototype);
    } while (sourcePrototype !== Object.prototype);
    return false;
  },

  function className(target: unknown): string {
    if (is.instance(target)) return target.constructor.name;
    if (is.prototype(target)) return target.name;
    throw new Error('The type of the target provided was neither an instance or a class definition.');
  },

  function getDefinition(target: object, memberKey: PropertyKey): PropertyDescriptor | undefined {
    if (!target) { return undefined; }
    let definition: PropertyDescriptor | undefined;
    // if (target.prototype) { target = target.prototype; }
    // if (target.constructor && target.constructor.prototype) { target = target.constructor.prototype; }
    let nullableTarget: object | null = target;
    do {
      if (nullableTarget == null || nullableTarget == Object.prototype) break;
      definition = Reflect.getOwnPropertyDescriptor(nullableTarget, memberKey);
      if (definition == null) { nullableTarget = Reflect.getPrototypeOf(nullableTarget); }
    } while (definition == null);
    return definition;
  },

  function getAllDefinitionsForMember(target: object, memberName: string): PropertyDescriptor[] {
    const definitions = new Array<PropertyDescriptor>();
    let nullableTarget: object | null = target;
    do {
      if (nullableTarget == null || nullableTarget === Object.prototype) break;
      const definition = Reflect.getOwnPropertyDescriptor(nullableTarget, memberName) || null;
      if (definition != null) { definitions.push(definition); }
      nullableTarget = Reflect.getPrototypeOf(nullableTarget);
    } while (true); // eslint-disable-line no-constant-condition
    return definitions;
  },

  function getAllDefinitions(target: object): PropertyDescriptorMap {
    const descriptors: AnyObject = {};
    Reflect.getAllPrototypesOf(target)
      .mapMany(prototype => Object.getOwnPropertyNames(prototype)
        .map(key => ({ key, descriptor: Reflect.getOwnPropertyDescriptor(prototype, key) as PropertyDescriptor }))
        .filter(item => item.descriptor != null))
      .forEach(item => {
        if (descriptors[item.key]) { return; }
        descriptors[item.key] = item.descriptor;
      });
    return descriptors as PropertyDescriptorMap;
  },

  function bindAllMethodsOn(target: unknown): void {
    const prototype = is.instance(target) ? target.constructor.prototype : is.prototype(target) ? target.prototype : undefined;
    if (!prototype) throw new Error('Unable to retrieve prototype from target provided.');
    const definitions = Reflect.getAllDefinitions(target);
    Object.entries(definitions)
      .filter(([, definition]) => typeof (definition.value) === 'function')
      .forEach(([property, definition]) => {
        const fn = definition.value;
        Reflect.defineProperty(prototype, property, {
          get() { return fn.bind(this); },
          configurable: true,
          enumerable: true,
        });
      });
  },

  function getProperty<T>(target: AnyObject, propertyName: string, defaultValue?: T, addIfNotExists = false): T | undefined {
    const [newTarget, newPropertyName] = navigateToProperty(target, propertyName, () => {
      if (!addIfNotExists) { return { value: null, shouldContinue: false }; }
      return { value: {}, shouldContinue: true };
    });
    if (newTarget == null) { return defaultValue; }
    let result = newTarget[newPropertyName];
    if (result === undefined && addIfNotExists) { Reflect.setProperty(newTarget, newPropertyName, defaultValue); result = defaultValue; }
    return result as T;
  },

  function setProperty<T>(target: AnyObject, propertyName: string, value: T): void {
    const [newTarget, newPropertyName] = navigateToProperty(target, propertyName, () => ({ value: {}, shouldContinue: true }));
    if (newTarget == null) { throw new Error('This error should not occur, it means something went wrong within navigateToProperty'); }
    if (newTarget[newPropertyName] === undefined) {
      Reflect.defineProperty(newTarget, newPropertyName, { value, writable: true, configurable: true, enumerable: false });
    } else if (Reflect.checkPropertyAccess(newTarget, newPropertyName, PropertyAccess.CanWrite)) {
      newTarget[newPropertyName] = value;
    } else {
      throw new InternalError('Unable to set property value because the property does not permit write access.', { meta: { target: newTarget, property: newPropertyName } });
    }
  },

  function checkPropertyAccess(target: AnyObject, propertyName: string, access: PropertyAccess): boolean {
    const [newTarget, newPropertyName] = navigateToProperty(target, propertyName);
    if (newTarget == null) { throw new InternalError('Access was requested on a property that does not exist.', { meta: { target, propertyName, access } }); }
    const definition = Reflect.getDefinition(newTarget, newPropertyName);
    if (definition == null) { return false; }
    switch (access) {
      case PropertyAccess.CanWrite:
        return is.function(definition.set) || (definition.writable === true);
      case PropertyAccess.CanRead:
        return is.function(definition.get) || (definition.writable === true);
      default:
        return false;
    }
  },

  function getAllPrototypesOf(target: object | Function): Object[] {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let prototype: any = undefined;
    const prototypes = new Array<unknown>();
    if (is.prototype(target)) prototype = target.prototype;
    else if (is.instance(target)) prototype = Reflect.getPrototypeOf(target);
    else if (is.object(target)) prototype = target;
    if (prototype == null) return [];
    prototypes.push(prototype);
    while ((prototype = Reflect.getPrototypeOf(prototype)) !== Object.prototype) prototypes.push(prototype);
    return prototypes.cast<Object>();
  },

  function invoke(target: object, name: string, ...args: unknown[]): unknown {
    if (typeof (target) !== 'object' || target == null) throw new Error('Invalid target for invocation.');
    let obj: AnyObject = target;
    let func: Function | undefined;
    name.split('.').forEach((propertyName, index, array) => {
      func = obj[propertyName];
      if (typeof (func) === 'object' && func != null && index < array.length - 1) obj = func;
    });
    if (typeof (func) !== 'function') throw new Error(`Unable to find "${name}" on the object provided.`);
    return func.apply(obj, args);
  },

  function invokeAll(target: object, name: string, ...args: unknown[]): unknown[] {
    return Reflect.getAllPrototypesOf(target)
      .map(prototype => {
        const methodDescriptor = Reflect.getOwnPropertyDescriptor(prototype, name);
        if (methodDescriptor == null || !is.function(methodDescriptor.value)) return;
        return methodDescriptor.value;
      })
      .removeNull()
      .map(method => method.apply(target, args));
  },

  function getAndCombineAll<T extends {}>(target: object, propertyName: string): T {
    const results = Reflect.getAllPrototypesOf(target)
      .map(prototype => {
        const propertyDescriptor = Reflect.getOwnPropertyDescriptor(prototype, propertyName);
        if (propertyDescriptor == null || !is.function(propertyDescriptor.get)) return;
        return propertyDescriptor.get;
      })
      .removeNull()
      .map(method => method.call(target))
      .removeNull()
      .reverse();
    return Object.merge<T>({}, ...results);
  },

  function parameterNames(func: Function): string[] {
    return func.toString()
      .replace(/[/][/].*$/mg, '') // strip single-line comments
      .replace(/\s+/g, '') // strip white space
      .replace(/[/][*][^/*]*[*][/]/g, '') // strip multi-line comments
      .split('){', 1)[0]!.replace(/^[^(]*[(]/, '') // extract the parameters
      .replace(/=[^,]+/g, '') // strip any ES6 defaults
      .split(',').filter(Boolean); // split & filter [""]

  },

  function wrapMethod(target: object, method: Function, delegate: (originalMethod: Function, args: unknown[]) => unknown): void {
    Object.defineProperty(target, method.name, {
      value(...args: unknown[]) {
        args.unshift(method.bind(target));
        return delegate.apply(target, args as never);
      },
      configurable: true,
      enumerable: false,
      writable: false,
    });
  },

  function hashesOf(target: unknown): string[] {
    return Reflect.getAllPrototypesOf(target)
      .map(prototype => Object.hash(prototype))
      .removeByFilter(hash => hash === '' || hash == null)
      .distinct();
  },

  function areDeepEqual(source: unknown, target: unknown): boolean {
    return is.deepEqual(source, target);
  },

  function areShallowEqual(source: unknown, target: unknown): boolean {
    return is.shallowEqual(source, target);
  },

  function walk(target: object | Function, onProperty: (property: Reflect.WalkerProperty) => void | false): void {
    const walkFunc = (innerTarget: unknown, parent: Reflect.WalkerProperty | undefined, arrayIndex?: number) => {
      if (innerTarget instanceof DateTime) return;
      if (innerTarget instanceof Date) return;
      Object.entries(Reflect.getAllDefinitions(innerTarget))
        .forEach(([name, descriptor], index) => {
          const property: Reflect.WalkerProperty = {
            name,
            descriptor,
            propertyIndex: index,
            parent,
            get path() {
              if (parent == null) return [name];
              return parent.path.concat([arrayIndex, name].removeNull());
            },
            get: () => {
              if (Reflect.has(descriptor, 'get')) return Reflect.get(innerTarget as object, name);
              if (Reflect.has(descriptor, 'value')) return descriptor.value;
            },
            set: (value: unknown) => {
              if (Reflect.has(descriptor, 'set') || descriptor.writable) Reflect.set(innerTarget as object, name, value);
            },
            rename: (newName: string) => {
              Reflect.deleteProperty(innerTarget as object, name);
              Reflect.defineProperty(innerTarget as object, newName, descriptor);
              name = newName;
            }
          };
          const result = onProperty(property);
          if (result === false) return;
          const value = property.get();
          if (is.array(value)) value.forEach((item, itemIndex) => walkFunc(item, property, itemIndex));
          if (is.plainObject(value)) walkFunc(value, property);
        });
    };
    walkFunc(target, undefined);
  },

  function getByPath<T = unknown>(target: object, propertyKey: string): { wasFound: boolean, value: T; } {
    if (typeof (propertyKey) === 'string') {
      const keys = propertyKey.split(/\.|\[|\]/).filter(v => v.length > 0);
      if (keys.length > 1) {
        const firstKey = keys.shift();
        if (firstKey != null) {
          const { wasFound, value } = getByPath(target, firstKey);
          if (wasFound) {
            if (is.plainObject(value) || is.array(value))
              // it doesn't matter that the keys only get rejoined here as . in between because JS still treats an index as a property, i.e.
              // mydata[0].something === mydata.0.something
              return getByPath(value, keys.join('.'));
          }
        }
        return { wasFound: false, value: undefined as unknown as T };
      }
    }
    if (!Reflect.has(target, propertyKey)) return { wasFound: false, value: undefined as unknown as T };
    return { wasFound: true, value: Reflect.get(target, propertyKey) };
  },

  function setByPath<T = unknown>(target: object, propertyKey: string, value: T, createPathIfNotExists = true): boolean {
    if (typeof (propertyKey) === 'string') {
      const keys = propertyKey.split(/(\.|\[|\])/).filter(v => v.length > 0);
      if (keys.length > 1) {
        // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
        const firstKey = keys.shift()!;
        const separator = keys.shift();
        const isArray = separator === '[';
        let index = 0;
        if (isArray) {
          let indexAsString = '';
          do { indexAsString += keys.shift(); } while (!indexAsString.includes(']') && keys.length > 0);
          index = parseInt(indexAsString.substr(0, indexAsString.length - 1));
          keys.shift(); // remove the .
        }
        let { wasFound, value: innerValue } = Reflect.getByPath(target, firstKey);
        if (innerValue == null) wasFound = false;
        if (wasFound) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          if (isArray && is.array<any>(innerValue)) {
            if (innerValue.length <= index) {
              if (!createPathIfNotExists) return false;
              innerValue.length = index + 1;
            }
            if (keys.length === 0) {
              innerValue[index] = value;
              return true;
            }
            if (innerValue[index] == null) innerValue[index] = {};
            return setByPath(innerValue[index], keys.join(''), value, createPathIfNotExists);
          }
          return setByPath(innerValue as object, keys.join(''), value, createPathIfNotExists);
        } else {
          if (!createPathIfNotExists) return false;
          if (isArray) {
            const array = new Array(index + 1);
            Reflect.set(target, firstKey, array);
            if (keys.length === 0) {
              array[index] = value;
              return true;
            } else {
              array[index] = {};
              return setByPath(array[index], keys.join(''), value, createPathIfNotExists);
            }
          }
          const subObject = {};
          Reflect.set(target, firstKey, subObject);
          return setByPath(subObject, keys.join(''), value, createPathIfNotExists);
        }
      }
    }
    return Reflect.set(target, propertyKey, value);
  },

]);
