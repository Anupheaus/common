import type { AnyObject, StandardDataTypes } from '../extensions';
import { to } from '../extensions';
import { Error } from '../errors';

/** Options for `from.env`. */
interface SettingsFromOptions<T> {
  /**
   * Returned when the variable is not set. Its type also selects how a set value is converted when there is no `transform`:
   * array splits on `|` (empty text gives `['']`), object (or null) parses JSON, number, boolean and date are coerced. Passing `undefined` explicitly makes a set variable throw.
   * Number coercion drops a minus sign and exponent, and gives undefined for non-numeric text. Boolean accepts `true` (any case); `1` and `0` throw.
   */
  defaultValue?: T;
  /** Throw if the variable is not set, even if there is a `defaultValue`. Defaults to true when no `defaultValue` key is given, otherwise false. */
  isRequired?: boolean;
  /** Converts the variable's string value, replacing the default conversion. Not applied to `defaultValue`. */
  transform?(value: string): T;
}

/** The sources of values passed to the `createSettings` delegate. */
interface SettingsFrom {
  /** Returns the environment variable `key`; throws if it is not set or outside Node. An empty value counts as set. */
  env(key: string): string;
  /** Returns the environment variable `key`, typed as `T` but not converted (still a string). Throws if it is not set. */
  env<T>(key: string): T;
  /** Returns the environment variable `key`; throws if it is not set or outside Node. An empty value counts as set. */
  env(key: string): string;
  /** Returns the environment variable `key` as a string, handling a missing value as set by `options`. */
  env(key: string, options: SettingsFromOptions<string>): string;
  /**
   * Returns the environment variable `key` converted by `options.transform`, or by the type of `options.defaultValue`.
   * If not set, returns `defaultValue` (possibly undefined) or throws when required.
   */
  env<T>(key: string, options: SettingsFromOptions<T>): T;
  /** Ready-made settings. */
  preset: {
    /** `development` if `NODE_ENV` is `dev` or `development` (any case), otherwise `production`. Throws if `NODE_ENV` is not set. */
    readonly mode: 'production' | 'development';
  };
}

function createSettingsFrom(): SettingsFrom {
  const from: SettingsFrom = {
    env<T>(key: string, options?: SettingsFromOptions<T>): T {
      const hasDefaultValue = options && 'defaultValue' in options;
      const settings: SettingsFromOptions<T> = {
        defaultValue: undefined,
        isRequired: !hasDefaultValue,
        transform: value => {
          if (!hasDefaultValue) { return value; }
          const valueType = to.type(value);
          const defaultType: StandardDataTypes = to.type(settings.defaultValue);
          if (valueType === defaultType) { return value; }
          if (defaultType === 'array') { return value.split('|') as unknown as T; }
          if (defaultType === 'object') {
            try {
              return JSON.parse(value);
            } catch {
              throw new Error({ message: `The setting "${key}" could not be parsed as JSON: ${value}` });
            }
          }
          return to.type(defaultType, value);
        },
        ...options,
      };

      const { defaultValue, isRequired, transform } = settings;
      if (typeof (process) === 'undefined') throw new Error({ message: 'The settings should not be used outside of a node environment.' });
      if (key in process.env && transform) { return transform(process.env[key] ?? ''); }
      if (isRequired) { throw new Error({ message: `The setting "${key}" was not found in the environment variables, but this is a required setting.` }); }
      return defaultValue as T;
    },
    preset: {
      get mode() {
        return from.env('NODE_ENV', {
          defaultValue: 'production',
          isRequired: true,
          transform: value => ['dev', 'development'].includes((value || '').toLowerCase()) ? 'development' : 'production'
        }) as SettingsFrom['preset']['mode'];
      },
    },
  };

  return from;
}

/** Calls `delegate` once, immediately, with readers for `process.env` and returns what it builds. Node only. */
export const createSettings = <TSettings extends AnyObject>(delegate: (from: SettingsFrom) => TSettings): TSettings => delegate(createSettingsFrom());
