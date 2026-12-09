/* eslint-disable @typescript-eslint/no-use-before-define */
/* eslint-disable max-classes-per-file */
import type { ProxyOf } from '../proxy';
import { isProxySymbol } from '../proxy/privateModels';
import type { NotPromise, AnyObject, AnyFunction, ErrorLike, Record } from './global';
import type { IsEqualOptions } from './is.equal';
import { isEqual } from './is.equal';
import type { ListItem } from './ListItem';

export { IsEqualOptions };

function parseArguments<R, T = unknown>(value: T, result: boolean, type?: string, defaultValue?: () => T | R, isIncorrectType?: () => T | R,
  isCorrectType?: (value: T) => T | R): T | R | boolean {
  if (defaultValue === undefined) { return result && (type === undefined || typeof (value) === type); }
  isIncorrectType = isIncorrectType || defaultValue;
  isCorrectType = isCorrectType || (v => v);
  if (result && (type === undefined || typeof (result) === type)) { return isCorrectType(value); }
  return isIncorrectType();
}

const isoDateRegex = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?(([+-]\d\d:\d\d)|Z)?$/i;

/**
 * Runtime type checks, used through the `is` singleton. Negated forms are on `is.not`.
 * `object` and `record` rely on `this`, so call them on `is`: passing them detached (`array.filter(is.object)`) throws.
 */
export class Is {

  /** Negated checks. Only `null`, `array`, `empty`, `blank` and `object` exist here. */
  public get not() { return isNot; } // eslint-disable-line @typescript-eslint/no-use-before-define

  /** True when the value is `null` or `undefined`. */
  public null(value: unknown): value is null | undefined;
  /**
   * Despite the name, returns a value: `defaultValue()` when `value` is `null`/`undefined`, otherwise `value` itself.
   * A numeric `defaultValue` is ignored (so the method can be passed to `array.filter`/`map`).
   */
  public null<T>(value: unknown, defaultValue: () => T): T;
  public null<T>(value: T, defaultValue?: () => T): T | boolean {
    if (typeof (defaultValue) === 'number') { defaultValue = undefined; } // we are being used in a loop
    return parseArguments(value, value == null, undefined, defaultValue, () => value, () => defaultValue ? defaultValue() : true);
  }

  /**
   * True for functions, except those whose source text starts with `class ` (see `is.class`).
   * A class written with no space after `class` (`class{}`) counts as a function.
   */
  public function(value: unknown): value is Function;
  /** True for functions other than classes, keeping the value's declared type. */
  public function<T extends AnyFunction>(value: T): value is T;
  public function(value: unknown): value is AnyFunction {
    return typeof (value) === 'function' && !value.toString().startsWith('class ');
  }

  /** True when the value is a function whose source text starts with `class ` (so not transpiled-to-function classes). */
  public class<T extends Function>(value: T): value is T;
  /** True when the value is a function whose source text starts with `class ` (so not transpiled-to-function classes). */
  public class<T extends Function = Function>(value: unknown): value is T;
  public class<T>(value: unknown): value is T {
    return typeof (value) === 'function' && value.toString().startsWith('class ');
  }

  /** True for a class, or any object with its own `constructor` property that is a function (a prototype object, but also a literal such as `{ constructor: Foo }`). */
  public prototype<T extends Function>(value: T | unknown): value is T {
    if (is.object(value) && typeof (value.constructor) === 'function' && Object.getOwnPropertyNames(value).includes('constructor')) return true;
    if (is.class(value)) return true;
    return false;
  }

  /** True when the value is `instanceof Array` (an array from another realm, such as an iframe, is not). */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public array(value: unknown | unknown[]): value is any[];
  /** True when the value is `instanceof Array`; element types are not checked. */
  public array<T>(value: T | T[]): value is T[];
  /** True when the value is `instanceof Array`; element types are not checked. */
  public array<T>(value: unknown): value is T[];
  public array(value: unknown): value is [] {
    return value instanceof Array;
  }

  /** True for a `Promise`, or any non-null value with both `then` and `catch` functions. */
  public promise<T>(value: Promise<T>): value is Promise<T>;
  /** True for a `Promise`, or any non-null value with both `then` and `catch` functions (a `then`-only thenable is false). */
  public promise<T = unknown>(value: unknown): value is Promise<NotPromise<T>>;
  public promise(value: unknown): value is Promise<unknown> {
    if (is.null(value)) { return false; }
    if (value instanceof Promise) { return true; }
    const result = value as Promise<unknown>;
    return is.function(result.catch) && is.function(result.then);
  }

  /**
   * True for 32 hex digits, hyphens optional, with an optional `{}`/`()` wrapper (the two ends need not match). Version and variant are not checked.
   * The match is per line, so a multi-line string with a GUID on any one line passes.
   */
  public guid(value: unknown): value is string {
    if (!is.string(value)) return false;
    return /^[{(]?[0-9A-F]{8}[-]?(?:[0-9A-F]{4}[-]?){3}[0-9A-F]{12}[)}]?$/mi.test(value);
  }

  /** True when `process.env.NODE_ENV` is `'production'`. Throws where `process` is not defined (e.g. an un-shimmed browser). */
  public production() {
    return process.env.NODE_ENV === 'production';
  }

  /** True for an object with its own `key` and `value` properties, whatever they hold. */
  public keyValuePair(value: unknown): value is { key: unknown; value: unknown; } {
    if (!is.object(value)) { return false; }
    return Object.prototype.hasOwnProperty.call(value, 'key') && Object.prototype.hasOwnProperty.call(value, 'value');
  }

  /** True for any `typeof 'object'` value except `null`, arrays and Dates, so class instances, Maps and Sets pass. */
  public object<T extends AnyObject>(value: T): value is T;
  /** True for any `typeof 'object'` value except `null`, arrays and Dates, so class instances, Maps and Sets pass. */
  public object<T extends AnyObject = AnyObject>(value: unknown): value is T;
  public object(value: unknown): value is AnyObject {
    return typeof (value) === 'object' && !this.array(value) && !this.null(value) && !this.date(value);
  }

  /** True only for an object whose prototype is `Object.prototype` or `null` (not class instances, arrays or Dates). */
  public plainObject<T extends AnyObject>(value: T): value is T;
  /** True only for an object whose prototype is `Object.prototype` or `null` (not class instances, arrays or Dates). */
  public plainObject<T extends AnyObject = AnyObject>(value: unknown): value is T;
  public plainObject(value: unknown): value is AnyObject {
    if (typeof (value) !== 'object' || value === null) { return false; }
    if (is.function(Object.getPrototypeOf)) {
      const proto = Object.getPrototypeOf(value);
      return proto === Object.prototype || proto === null;
    }
    return Object.prototype.toString.call(value) === '[object Object]';
  }

  /** True for a plain object that has an `id` key; the id's value is not checked. Class instances are false. */
  public record<T extends Record>(value: T): value is T;
  /** True for a plain object that has an `id` key; the id's value is not checked. Class instances are false. */
  public record(value: unknown): value is Record;
  public record(this: Is, value: unknown): value is Record {
    return this.plainObject(value) && Reflect.has(value, 'id');
  }

  /** True when the value is a `Date`, including an invalid one. Luxon `DateTime`s are false. */
  public date(value: unknown): value is Date;
  /**
   * Returns `value` when it is a `Date` (even an invalid one), otherwise `defaultValue`. A `null`/`undefined` default gives a boolean instead.
   * Do not pass `is.date` straight to `array.filter`: the index is taken as the default.
   */
  public date(value: unknown, defaultValue: Date): Date;
  public date(value: unknown, defaultValue?: unknown): unknown {
    const result = value instanceof Date;
    if (is.null(defaultValue)) { return result; }
    if (result) { return value; }
    return defaultValue;
  }

  /** True for a primitive boolean. */
  public boolean(value: unknown): value is boolean {
    return typeof (value) === 'boolean';
  }

  /** True for a primitive string, including an empty one. */
  public string(value: unknown): value is string {
    return typeof (value) === 'string';
  }

  /**
   * True unless the value is a string with non-whitespace text or a number other than `0`/`NaN`.
   * Every other type (booleans, objects, arrays) counts as empty.
   */
  public empty<T extends string | number | null | void | undefined>(value: T): value is Exclude<T, string | number> {
    return !((typeof (value) === 'string' && value.trim().length > 0) || (typeof (value) === 'number' && !isNaN(value) && value !== 0));
  }

  /**
   * True when the value is not a string, or is a string that is empty or only whitespace.
   * @param value The value to be tested.
   */
  public blank<T extends string | null | void | undefined>(value: T): value is Exclude<T, string> {
    return typeof (value) !== 'string' || value.trim().length === 0;
  }

  /** True for an `Error` instance, or a plain object with a non-blank string `@error` property (a serialised error). */
  public errorLike(value: unknown): value is ErrorLike {
    if (value instanceof Error) { return true; }
    if (!is.plainObject(value)) { return false; }
    return is.not.blank(value['@error']);
  }

  /** True for a primitive number other than `NaN`; `Infinity` passes. */
  public number(value: unknown): value is number {
    return typeof (value) === 'number' && !isNaN(value);
  }

  /** True for a plain decimal string such as `-12`, `3.5` or `5.`. No surrounding spaces, `+`, leading `.`, separators or exponents. */
  public numeric(value: string | undefined): boolean {
    if (value == null || is.blank(value)) return false;
    return /^-?\d+\.?\d*$/.test(value);
  }

  /**
   * True when `value.toString()` is one of the own keys of `enumDefinition`. It checks keys, not values:
   * for a string enum the member names pass and their values do not; a numeric enum accepts both names and numbers.
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public enum(value: any, enumDefinition: object): boolean {
    const keys = Reflect.ownKeys(enumDefinition);
    return value != null && keys.includes(value.toString());
  }

  /** Loose shape check, `something@something.something` with no whitespace; not full address validation. */
  public email(value: unknown): value is string {
    if (!is.string(value)) { return false; }
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  }

  /** True for a UK-format phone number (leading `0` or `+44`/`0044`, optional extension). Other countries' numbers are false. */
  public phoneNumber(value: unknown): value is string {
    if (!is.string(value)) { return false; }
    // eslint-disable-next-line max-len
    return /^(?:(?:\(?(?:0(?:0|11)\)?[\s-]?\(?|\+)44\)?[\s-]?(?:\(?0\)?[\s-]?)?)|(?:\(?0))(?:(?:\d{5}\)?[\s-]?\d{4,5})|(?:\d{4}\)?[\s-]?(?:\d{5}|\d{3}[\s-]?\d{3}))|(?:\d{3}\)?[\s-]?\d{3}[\s-]?\d{3,4})|(?:\d{2}\)?[\s-]?\d{4}[\s-]?\d{4}))(?:[\s-]?(?:x|ext\.?|#)\d{3,4})?$/.test(value);
  }

  /**
   * True for an object whose constructor is not named `Object` (so a class instance, Map, etc.), excluding prototypes, arrays and Dates.
   * Throws for an object with no `constructor`, such as `Object.create(null)`.
   */
  public instance<T extends object>(value: T | unknown): value is T {
    return !is.prototype(value) && is.object(value) && value.constructor.name !== 'Object';
  }

  /** True for any non-null value that `is.object` rejects: strings, numbers and booleans, but also arrays, Dates, functions and symbols. */
  public primitive<T extends string | number | boolean>(value: T | unknown): value is T {
    return is.not.null(value) && !is.object(value);
  }

  /**
   * Deep structural equality, safe with circular references. Dates and Luxon DateTimes compare by instant.
   * Undefined-valued properties are ignored unless `options.ignoreUndefined` is false.
   * Functions held as object properties are equal when their source and name match; elsewhere they compare by identity.
   * React elements and fiber nodes held as properties compare by type name, key and props, and `options` is not applied inside them.
   */
  public deepEqual(value: unknown, other: unknown, options?: IsEqualOptions): boolean {
    return isEqual(value, other, false, options);
  }

  /**
   * Compares one level: nested values by identity, except Dates and Luxon DateTimes, which compare by instant.
   * Function and React element properties are still compared as in `deepEqual`. Undefined-valued properties are ignored by default.
   */
  public shallowEqual(value: unknown, other: unknown, options?: IsEqualOptions): boolean {
    return isEqual(value, other, true, options);
  }

  /** True when `window` and `window.document` are defined. */
  public browser(): boolean {
    return typeof window !== 'undefined' && typeof window.document !== 'undefined';
  }

  /** True when `process.versions.node` is present. */
  public node(): boolean {
    return typeof process !== 'undefined' && process.versions != null && process.versions.node != null;
  }

  /**
   * Determines if the value is a proxy.
   */
  public proxy<T>(value: T | unknown): value is ProxyOf<T> {
    if (value == null) return false;
    return (value as any)[isProxySymbol] === true;
  }

  /**
   * True for a string shaped like `yyyy-MM-ddTHH:mm:ss`, with optional fraction and `Z` or `+hh:mm` offset. Date-only strings are false.
   * Only the shape is checked: out-of-range parts such as month 99 still pass.
   * @param value The value to be tested.
   */
  public isISODateString(value: unknown): value is string {
    if (!is.string(value)) return false;
    return isoDateRegex.test(value);
  }

  /** True for an object with a non-blank string `id` and a `text` key of any type. `ListItems.is` applies different rules. */
  public listItem(item: unknown): item is ListItem {
    if (!is.object(item)) { return false; }
    return is.not.blank(item['id']) && Reflect.has(item, 'text');
  }

}

/** The negated checks reached through `is.not`. */
export class IsNot {

  /** True when the value is neither `null` nor `undefined`. */
  public null<T>(value: T): value is Exclude<T, null | undefined>;
  /**
   * Returns `value` unless it is `null`/`undefined`, otherwise `defaultValue()`: the same result as `is.null(value, defaultValue)`.
   * A numeric `defaultValue` is ignored (so the method can be passed to `array.filter`/`map`).
   */
  public null<T>(value: unknown, defaultValue: () => T): T;
  public null<T>(value: T, defaultValue?: () => T): T | boolean {
    if (typeof (defaultValue) === 'number') { defaultValue = undefined; } // we are being used in a loop
    return parseArguments(value, value != null, undefined, defaultValue, () => defaultValue ? defaultValue() : false, () => value);
  }

  /** True when the value is not `instanceof Array`. */
  public array<T>(value: T | unknown[]): value is T {
    return !(value instanceof Array);
  }

  // public allNull<T>(...values: (() => T)[]): T | undefined {
  //   for (const delegate of values) {
  //     if (!is.function(delegate)) { continue; }
  //     try {
  //       const value = delegate();
  //       if (value == null) { continue; }
  //       return value;
  //     } catch {
  //       // ignore errors
  //     }
  //   }
  //   return undefined;
  // }

  /** The opposite of `is.empty`: true only for a string with non-whitespace text or a number other than `0`/`NaN`. */
  public empty<T extends string | number | null | undefined | void>(value: T): value is Exclude<T, null | undefined | void>;
  public empty<T extends string | number | null | undefined | void>(value: T): value is Exclude<T, null | undefined | void> {
    return !is.empty(value);
  }

  /** True for a string containing non-whitespace text. */
  public blank(value: unknown): value is string;
  /**
   * True when every argument is a string containing non-whitespace text; also true with no arguments.
   * Three arguments shaped like `(value, number, array)` are treated as an `array.filter` call and only the first is checked.
   */
  public blank(...values: unknown[]): boolean;
  public blank(...values: unknown[]): boolean {
    // check if being used in a array.filter (value, index, array)
    if (values.length === 3 && typeof (values[1]) === 'number' && values[2] instanceof Array) { values = [values[0]]; }
    // Mirrors `is.blank`: whitespace-only text is blank, so it is not "not blank" either.
    return values.every(item => typeof (item) === 'string' && item.trim().length > 0);
  }

  /** The opposite of `is.object`: true for primitives, functions, `null`, arrays and Dates. */
  public object(value: unknown): boolean {
    return !is.object(value);
  }

}

const isNot = new IsNot();
/** Shared type-check helper, e.g. `is.string(value)` or `is.not.blank(value)`. */
export const is = new Is();
