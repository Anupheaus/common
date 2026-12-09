import { pluralize, singularize } from 'inflection';
import { NotImplementedError } from '../../errors/NotImplementedError';
import type { AnyObject, MapOf } from '../global';
import { is } from '../is';
import numeral from 'numeral';
import type { ProxyApi, ProxyOf, ProxyOfApi } from '../../proxy';
import { createProxyOf } from '../../proxy';
import { getProxyApiFrom } from '../../proxy/getProxyApiFrom';
import { Error, InternalError } from '../../errors';
import { deserialise, serialise } from './serialisation';
import type { Operation } from 'just-diff';
import { diff } from 'just-diff';

/** A boolean, or a function returning one. */
export type BooleanOrFunc = boolean | (() => boolean);

/** Type names accepted or returned by `to.type`. A `Date` instance or an array can stand in for `'date'` or `'array'`. */
export type StandardDataTypes = 'string' | 'number' | 'bigint' | 'boolean' | 'symbol' | 'undefined' | 'object' | 'function' | 'date' | 'array' | Date | [];

/** One change reported by `to.differences`. */
export interface Difference {
  /** The kind of change. */
  op: Operation;
  /** Keys and array indexes leading to the changed value. */
  path: (string | number)[];
  /** The new value; absent for `remove`. Typed `any` because it is whatever `just-diff` produced, and callers read it directly. */
  value: any; // eslint-disable-line @typescript-eslint/no-explicit-any
}

/** Converters from unknown values, exposed as `to`. */
class To {

  /** A string as is, a number via `toString()`, a Date as `dd/MM/yyyy hh:mm:ss` (12-hour clock, no am/pm). Anything else, including booleans and `NaN`, gives `''`. */
  public string(value: unknown): string;
  /** As `string(value)`; `allowEmpty` makes no difference to the result here, since the fallback is also `''`. */
  public string(value: unknown, allowEmpty: boolean): string;
  /** Formats a number with a `numeral` format string, e.g. `'#,##0'`. */
  public string(value: number, format: string): string;
  /** Formats a Date with a Luxon format string, e.g. `'dd/MM/yyyy'`. */
  public string(value: Date, format: string): string;
  /**
   * Returns `value` if it is a string (even empty), otherwise `defaultValue`.
   * If `value` is a number or Date, the second argument is used as a format string, not a default.
   */
  public string(value: unknown, defaultValue: string): string;
  /**
   * As above; with `allowEmpty` false (default true) an empty string also gives `defaultValue`.
   * If `value` is a number or Date, the second argument is used as a format string.
   */
  public string(value: unknown, defaultValue: string, allowEmpty: boolean): string;
  public string(this: string, value: unknown, defaultValueOrFormatOrAllowEmpty?: string | boolean, allowEmpty = true): string {
    allowEmpty = typeof (defaultValueOrFormatOrAllowEmpty) === 'boolean' ? defaultValueOrFormatOrAllowEmpty : allowEmpty;
    const defaultValueOrFormat = typeof (defaultValueOrFormatOrAllowEmpty) === 'string' ? defaultValueOrFormatOrAllowEmpty : undefined;
    if (is.number(value)) {
      return is.string(defaultValueOrFormat) ? numeral(value).format(defaultValueOrFormat) : value.toString();
    } else if (is.date(value)) {
      return is.string(defaultValueOrFormat) ? value.format(defaultValueOrFormat) : value.format('dd/MM/yyyy hh:mm:ss');
    }
    if (typeof (value) === 'string' && (allowEmpty || value.length > 0)) { return value; }
    return typeof (defaultValueOrFormat) === 'string' ? defaultValueOrFormat : '';
  }

  /** The boolean itself, or the function's result converted to a boolean. */
  public boolean(value: BooleanOrFunc): boolean;
  /** The boolean itself, or the function's result; `defaultValue` applies if that result cannot be converted. */
  public boolean(value: BooleanOrFunc, defaultValue: boolean): boolean;
  /**
   * Booleans pass through; numbers are true unless `0`; numeric strings are converted as numbers (a minus sign is lost); `'true'` (any case, trimmed) is true.
   * Functions are called and their result converted. Everything else gives `defaultValue`, including `'false'`: `to.boolean('false', true)` is true.
   */
  public boolean(value: unknown, defaultValue: boolean): boolean;
  public boolean(value: unknown, defaultValue?: boolean): boolean {
    if (is.boolean(value)) return value;
    if (is.number(value)) return value !== 0;
    if (is.string(value)) {
      if (is.numeric(value)) return this.boolean(to.number(value, 0), defaultValue ?? false);
      if (value.toLowerCase().trim() === 'true') return true;
    }
    if (is.function(value)) { return defaultValue != null ? this.boolean(value(), defaultValue) : this.boolean(value()); }
    return defaultValue ?? false;
  }

  /**
   * Returns a Date as is (same instance), a number as epoch ms, a non-blank string via `Date.parse`; otherwise the current time.
   * An unparseable string gives an invalid Date.
   */
  public date(value: unknown): Date;
  /**
   * As above, but returns `defaultValue` instead of the current time for blank or unsupported input.
   * An unparseable non-blank string still gives an invalid Date, not `defaultValue`.
   */
  public date(value: unknown, defaultValue: Date): Date;
  public date(value: unknown, defaultValue?: Date): Date {
    if (!(defaultValue instanceof Date)) { defaultValue = undefined; }
    if (is.date(value)) { return value; }
    if (is.number(value)) { return new Date(value); }
    if (is.not.blank(value)) { return new Date(Date.parse(value)); }
    return defaultValue ?? new Date();
  }

  /**
   * Numbers (including `NaN`) pass through. For a string, parses the first run of digits and dots: `'£12.50'` gives 12.5, `'1,000'` gives 1.
   * Minus signs are ignored (`'-5'` gives 5) and a leading dot (`'.5'`) fails. Returns `undefined` when nothing parses or for other types.
   */
  public number(value: unknown): number | undefined;
  /**
   * Numbers (including `NaN`) pass through. For a string, parses the first run of digits and dots: `'£12.50'` gives 12.5, `'1,000'` gives 1.
   * Minus signs are ignored (`'-5'` gives 5) and a leading dot (`'.5'`) fails. Returns `defaultValue` when nothing parses or for other types.
   */
  public number(value: unknown, defaultValue: number): number;
  public number(value: unknown, defaultValue?: number): number | undefined {
    if (typeof (value) === 'number') { return value; }
    if (typeof (value) === 'string') {
      let numericValueAsString = '';
      for (const char of value) {
        if (['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '.'].includes(char)) {
          numericValueAsString += char;
        } else if (numericValueAsString.length > 0) {
          // we've found a non-numeric character after we have already found some numbers, so we can stop parsing
          break;
        }
      }
      const intValue = parseInt(numericValueAsString, 0);
      if (isNaN(intValue)) { return defaultValue; }
      const floatValue = parseFloat(numericValueAsString);
      if (intValue === floatValue) { return intValue; }
      return floatValue;
    }
    return defaultValue;
  }

  /** Returns the function unchanged. */
  public function<T extends Function>(value: T): T;
  /** Returns `value` if it is a function (or class), otherwise `defaultValue`. */
  public function<T extends Function>(value: T, defaultValue: T): T;
  /** Returns `value` if it is a function (or class), otherwise a no-op function. */
  public function(value: unknown): Function;
  /** Returns `value` if it is a function (or class), otherwise `defaultValue`. */
  public function<T extends Function>(value: unknown, defaultValue: T): T;
  public function<T extends Function>(value: unknown, defaultValue?: T): T {
    if (typeof (value) === 'function') { return value as T; }
    return defaultValue || (() => void 0) as unknown as T;
  }

  /** Returns the object unchanged; `null`/`undefined` give a new `{}`. */
  public object<T extends Object>(value: T): T;
  /** Returns `value` if it is a non-null object (arrays and Dates included), otherwise `defaultValue`. */
  public object<T extends Object>(value: T, defaultValue: T): T;
  /** Returns `value` if it is a non-null object (arrays and Dates included), otherwise a new `{}`. */
  public object(value: unknown): Object;
  /** Returns `value` if it is a non-null object (arrays and Dates included), otherwise `defaultValue`. */
  public object<T extends Object>(value: unknown, defaultValue: T): T;
  public object<T extends Object>(value: unknown, defaultValue?: T): T {
    if (typeof (value) === 'object' && value != null) { return value as T; }
    return defaultValue || {} as T;
  }

  /** Same as `createProxyOf`: returns `{ proxy, get, set, isSet, onGet, onSet, onAfterSet, onDefault }`. `set` writes to `target` itself. */
  public proxy<T extends Object>(target: T): ProxyOfApi<T> {
    return createProxyOf(target);
  }

  /** Returns `{ value, isSet, onSet, set }` for the path a proxy points at; `value` and `isSet` are read at call time. Throws `InternalError` if not a proxy. */
  public proxyApi<T>(target: ProxyOf<T>): ProxyApi<T> {
    const api = getProxyApiFrom(target);
    if (api == null) throw new InternalError('Unable to get proxy api from target');
    return api;
  }

  /** Returns the same array if given one, otherwise a new empty array. */
  public array<T>(value: T[]): T[] {
    return is.array(value) ? value : new Array<T>();
  }

  /** Returns the value's `typeof` name, except `'date'` for Dates and `'array'` for arrays (`null` gives `'object'`). */
  public type(value: unknown): StandardDataTypes;
  /**
   * Converts with the matching `to` method; `bigint` gives a number. `symbol` throws `NotImplementedError`, `undefined` throws a `TypeError`.
   * `boolean` also throws a `TypeError` for a numeric string or function value. `array` ignores any default.
   */
  public type<T>(typeName: StandardDataTypes, value: unknown): T;
  /**
   * Converts with the matching `to` method; `bigint` gives a number. `symbol` throws `NotImplementedError`, `undefined` throws a `TypeError`.
   * `boolean` also throws a `TypeError` for a numeric string or function value. `array` ignores any default.
   */
  public type<T>(typeName: StandardDataTypes, value: unknown, defaultValue: T): T;
  /**
   * Converts with the matching `to` method; `bigint` gives a number. `symbol` throws `NotImplementedError`, `undefined` throws a `TypeError`.
   * `boolean` also throws a `TypeError` for a numeric string or function value. `array` ignores any default.
   */
  public type(typeName: StandardDataTypes, value: unknown): unknown;
  /**
   * Converts with the matching `to` method; `bigint` gives a number. `symbol` throws `NotImplementedError`, `undefined` throws a `TypeError`.
   * `boolean` also throws a `TypeError` for a numeric string or function value. `array` ignores any default.
   */
  public type(typeName: StandardDataTypes, value: unknown, defaultValue: unknown): unknown;
  public type<T>(typeNameOrValue: StandardDataTypes | unknown, value?: unknown, defaultValue?: T): T | StandardDataTypes {
    if (arguments.length === 1) {
      value = typeNameOrValue;
      if (value instanceof Date) { return 'date'; }
      if (value instanceof Array) { return 'array'; }
      return typeof (value);
    } else {
      const typeNameAsString = typeNameOrValue instanceof Date ? 'date' : typeNameOrValue instanceof Array ? 'array' : typeNameOrValue as string;
       
      const mappingFunction: Function = standardDataTypesMapping[typeNameAsString]!;
      return mappingFunction(value, defaultValue);
    }
  }

  /** Returns `map[value]`, falling back to `map['*']` when that entry is `null` or `undefined`. */
  public switchMap<T extends string | number, R>(value: T, map: Partial<Record<T, R>> & { '*': R; }): R {
    return map[value] ?? map['*'];
  }

  /** Returns the singular form of the word when `count` is exactly 1, otherwise the plural form (including for 0). */
  public plural(value: string, count: number): string {
    if (count === 1) return singularize(value);
    return pluralize(value);
  }

  /**
   * Returns a library `Error` as is; wraps a native error or a plain object with `@error` in one (a registered `@error` type is rebuilt as that type).
   * A wrapped native error keeps its message, and its name as `title`, but not its stack or class. Anything else gives `undefined`.
   */
  public error(value: unknown): Error | undefined {
    if (value instanceof Error) return value;
    if (value instanceof globalThis.Error || is.errorLike(value)) return new Error(value);
    return undefined;
  }

  /**
   * `JSON.stringify` that writes nested Dates and DateTimes as UTC ISO strings (a DateTime passed as the root keeps its offset).
   * Errors become a JSON string, not an object, so `deserialise` leaves them as strings; a native error becomes `"{}"`.
   * `replacer` runs first for each key; returning `undefined` means "use the default", so it cannot omit a property.
   */
  public serialise(value: unknown, replacer?: (key: string, value: unknown) => unknown): string {
    return serialise(value, replacer);
  }

  /**
   * A string starting `{` or `[` is parsed as JSON, throwing the library `Error` if invalid. Other input is converted directly, copying arrays and objects.
   * ISO date-time strings and Dates become Luxon `DateTime`s, and objects with `@error` become `Error`s. Class instances passed in directly become plain objects.
   * `reviver` wins when it returns a value other than `undefined`. For non-JSON-string input it is only called once, for the root value.
   */
  public deserialise<T = unknown>(value: unknown, reviver?: (key: string, value: unknown) => unknown): T {
    return deserialise(value, reviver) as T;
  }

  /**
   * Changes that turn `target1` into `target2` (via `just-diff`); neither is mutated.
   * Additions of `null` or `undefined` values are left out; replacing a value with `null` is still reported.
   */
  public differences(target1: AnyObject, target2: AnyObject): Difference[] {
    const results = diff(target1, target2);
    return results.filter(({ op, value }) => {
      if (op === 'add' && value == null) return false;
      return true;
    });
  }

}

/** Shared conversion helper, e.g. `to.number(value, 0)`. */
export const to = new To();

const standardDataTypesMapping: MapOf<Function> = {
  'string': to.string,
  'function': to.function,
  'object': to.object,
  'boolean': to.boolean,
  'date': to.date,
  'array': to.array,
  'number': to.number,
  'bigint': to.number,
  'symbol': () => { throw new NotImplementedError('Unable to convert any value to a symbol type.'); },
};
